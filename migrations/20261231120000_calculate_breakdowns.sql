-- Calculate the lines of the charge and settlement Breakdowns of a Period.
--
-- Both the validation and the Objection must save a settlement in their own
-- transaction. The future charge will reuse charge_breakdown_lines, and
-- issue_settlement already saves the settlement Breakdown.

-- ---------------------------------------------------------------------------
-- RFC at the time of charging
-- ---------------------------------------------------------------------------

-- Null until the Period is charged. The future charge fills it together with
-- funded. It decides the withholding and which Creator fee rate applies.
ALTER TABLE periods ADD COLUMN creator_had_rfc boolean;

COMMENT ON COLUMN periods.creator_had_rfc IS
    'Si la Creadora tenía RFC al cobrar el Periodo; decide la Retención (50 % con RFC, 100 % sin) y la comisión de la Creadora. Se llena junto con funded. Nulo antes del cobro.';

-- One first Breakdown per Period and kind. Corrections point to the one they
-- replace with supersedes_id.
CREATE UNIQUE INDEX breakdowns_first_per_period_kind_key
    ON breakdowns (period_id, kind) WHERE supersedes_id IS NULL;

COMMENT ON INDEX breakdowns_first_per_period_kind_key IS
    'Un solo primer Desglose por Periodo y tipo; las correcciones llevan supersedes_id.';

-- ---------------------------------------------------------------------------
-- Breakdown lines
-- ---------------------------------------------------------------------------

-- Lines of the charge Breakdown of a Period, in whole cents of the Contract's
-- charge currency. Saves nothing. mxn_per_usd is Stripe's direction (MXN per 1
-- USD): required for a USD Contract and forbidden for an MXN one.
--
-- The Contract's Add-ons and Fixed fee are split among its Periods as
-- accept_candidacy does: accumulated to the end of the Period minus accumulated
-- to its start (videos in Classic UGC, days of the Contract in Canvas, by
-- sequence). With several Add-ons, the partial sums ordered by key are split,
-- so the lines add up to the split of the total.
CREATE FUNCTION public.charge_breakdown_lines(billed_id uuid, mxn_per_usd numeric DEFAULT NULL)
RETURNS TABLE ("position" int, line_type text, rate numeric, base_cents bigint, amount_cents bigint)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
    period public.periods;
    contract public.contracts;
    classic public.contract_classic_terms;
    canvas public.contract_canvas_terms;
    fx numeric;
    start_units bigint;
    end_units bigint;
    total_units bigint;
    fixed_fee_mxn bigint;
    fixed_fee_total bigint;
    base_pay_mxn bigint;
    base_pay_amount bigint;
    fixed_fee_amount bigint;
    fixed_processing_amount bigint;
    agreed_pay_amount bigint;
    brand_fee_amount bigint;
    processing_base bigint;
    processing_amount bigint;
    vat_base bigint;
    vat_amount bigint;
    addon_keys text[];
    addon_rates numeric[];
    addon_shares_mxn bigint[];
    addon_shares bigint[];
    i int;
BEGIN
    SELECT p.* INTO period FROM public.periods p WHERE p.id = billed_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Period % does not exist', billed_id;
    END IF;
    -- A View bonus depends on views that nobody records yet.
    IF period.period_kind = 'bonus' THEN
        RAISE EXCEPTION 'Period % is a view bonus: its amount needs validated views', billed_id;
    END IF;

    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = period.contract_id;
    IF contract.charge_currency = 'USD' THEN
        IF mxn_per_usd IS NULL OR mxn_per_usd <= 0 THEN
            RAISE EXCEPTION 'A USD Contract needs a positive MXN per USD rate';
        END IF;
        fx := mxn_per_usd;
    ELSIF contract.charge_currency = 'MXN' THEN
        IF mxn_per_usd IS NOT NULL THEN
            RAISE EXCEPTION 'An MXN Contract does not take an exchange rate';
        END IF;
        fx := 1;
    ELSE
        RAISE EXCEPTION 'Unknown charge currency %', contract.charge_currency;
    END IF;

    -- Start and end units of this Period inside the Contract, by sequence.
    IF contract.kind = 'classic' THEN
        SELECT t.* INTO STRICT classic FROM public.contract_classic_terms t WHERE t.contract_id = contract.id;
        total_units := classic.video_count;
        start_units := period.sequence - 1;
        end_units := period.sequence;
        fixed_fee_mxn := classic.fixed_fee_cents;
    ELSE
        SELECT t.* INTO STRICT canvas FROM public.contract_canvas_terms t WHERE t.contract_id = contract.id;
        total_units := canvas.months * 30;
        start_units := ((period.sequence - 1) / 5) * 30 + ((period.sequence - 1) % 5) * 7;
        end_units := ((period.sequence - 1) / 5) * 30 + least(((period.sequence - 1) % 5) * 7 + 6, 29) + 1;
        fixed_fee_mxn := 0;
    END IF;

    -- Each Add-on's share: difference of the split of its prefix sum by key.
    SELECT array_agg(s.add_on_key ORDER BY s.add_on_key),
           array_agg(s.rate ORDER BY s.add_on_key),
           array_agg(s.share_mxn ORDER BY s.add_on_key)
      INTO addon_keys, addon_rates, addon_shares_mxn
      FROM (
        SELECT a.add_on_key, a.rate,
               (round(a.upto::numeric * end_units / total_units)
                - round(a.before::numeric * end_units / total_units)
                - round(a.upto::numeric * start_units / total_units)
                + round(a.before::numeric * start_units / total_units))::bigint AS share_mxn
          FROM (
            SELECT a.add_on_key, a.rate,
                   sum(a.amount_cents) OVER (ORDER BY a.add_on_key ROWS UNBOUNDED PRECEDING) AS upto,
                   sum(a.amount_cents) OVER (ORDER BY a.add_on_key ROWS UNBOUNDED PRECEDING) - a.amount_cents AS before
              FROM public.contract_add_ons a
             WHERE a.contract_id = contract.id
          ) a
      ) s;

    -- base_pay + Add-ons equal the Period's agreed pay exactly.
    base_pay_mxn := period.agreed_pay_cents
                    - coalesce((SELECT sum(x) FROM unnest(addon_shares_mxn) AS x), 0);
    fixed_fee_total := (round(fixed_fee_mxn::numeric * end_units / total_units)
                        - round(fixed_fee_mxn::numeric * start_units / total_units))::bigint;

    -- An MXN amount divided by 1 stays the same, rounded.
    base_pay_amount := round(base_pay_mxn::numeric / fx)::bigint;
    fixed_fee_amount := round(fixed_fee_total::numeric / fx)::bigint;
    fixed_processing_amount := round(contract.processing_fee_fixed_cents::numeric / fx)::bigint;

    addon_shares := '{}';
    FOR i IN 1..coalesce(array_length(addon_shares_mxn, 1), 0) LOOP
        addon_shares := array_append(addon_shares, round(addon_shares_mxn[i]::numeric / fx)::bigint);
    END LOOP;

    agreed_pay_amount := base_pay_amount
                         + coalesce((SELECT sum(x) FROM unnest(addon_shares) AS x), 0);
    brand_fee_amount := round(contract.brand_fee_rate * agreed_pay_amount)::bigint;
    processing_base := agreed_pay_amount + fixed_fee_amount + brand_fee_amount;
    processing_amount := round(contract.processing_fee_rate * processing_base)::bigint + fixed_processing_amount;
    vat_base := processing_base + processing_amount;
    vat_amount := round(contract.vat_rate * vat_base)::bigint;

    -- Lines are rounded on their own. Zero lines are omitted, except base_pay.
    "position" := 1;
    line_type := 'base_pay';
    rate := NULL;
    base_cents := NULL;
    amount_cents := base_pay_amount;
    RETURN NEXT;
    "position" := "position" + 1;

    FOR i IN 1..coalesce(array_length(addon_keys, 1), 0) LOOP
        IF addon_shares[i] <> 0 THEN
            line_type := 'add_on';
            rate := addon_rates[i];
            base_cents := base_pay_amount;
            amount_cents := addon_shares[i];
            RETURN NEXT;
            "position" := "position" + 1;
        END IF;
    END LOOP;

    IF fixed_fee_amount <> 0 THEN
        line_type := 'fixed_fee';
        rate := NULL;
        base_cents := NULL;
        amount_cents := fixed_fee_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF brand_fee_amount <> 0 THEN
        line_type := 'brand_fee';
        rate := contract.brand_fee_rate;
        base_cents := agreed_pay_amount;
        amount_cents := brand_fee_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF processing_amount <> 0 THEN
        line_type := 'processing_fee';
        rate := contract.processing_fee_rate;
        base_cents := processing_base;
        amount_cents := processing_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF vat_amount <> 0 THEN
        line_type := 'vat';
        rate := contract.vat_rate;
        base_cents := vat_base;
        amount_cents := vat_amount;
        RETURN NEXT;
    END IF;
    RETURN;
END
$$;

COMMENT ON FUNCTION public.charge_breakdown_lines(uuid, numeric) IS
    'Renglones del Desglose del cobro de un Periodo, en centavos enteros. No guarda nada. El Bono por vistas no se puede calcular todavía.';

-- Lines of the settlement Breakdown of a Period, always in MXN. Saves nothing.
-- Deductions are negative and base_cents is positive.
CREATE FUNCTION public.settlement_breakdown_lines(settled_id uuid, pay_cents bigint)
RETURNS TABLE ("position" int, line_type text, rate numeric, base_cents bigint, amount_cents bigint)
LANGUAGE plpgsql STABLE SET search_path = '' AS $$
DECLARE
    period public.periods;
    contract public.contracts;
    fee_rate numeric;
    withheld_rate numeric;
    vat_amount bigint;
    withheld_amount bigint;
    fee_amount bigint;
    fee_vat_amount bigint;
    holdback_amount bigint;
BEGIN
    SELECT p.* INTO period FROM public.periods p WHERE p.id = settled_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Period % does not exist', settled_id;
    END IF;
    IF period.creator_had_rfc IS NULL THEN
        RAISE EXCEPTION 'Period % does not say whether the Creator had an RFC', settled_id;
    END IF;
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = period.contract_id;

    withheld_rate := CASE WHEN period.creator_had_rfc THEN 0.5 ELSE 1 END;
    fee_rate := CASE WHEN period.creator_had_rfc
                     THEN contract.creator_fee_rate
                     ELSE contract.creator_fee_rate_without_rfc END;

    vat_amount := round(contract.vat_rate * pay_cents)::bigint;
    withheld_amount := -round(withheld_rate * vat_amount)::bigint;
    fee_amount := round(fee_rate * pay_cents)::bigint;
    fee_vat_amount := -round(contract.vat_rate * fee_amount)::bigint;
    holdback_amount := -round(contract.holdback_rate * pay_cents)::bigint;

    -- validated_pay always stays, also with 0.
    "position" := 1;
    line_type := 'validated_pay';
    rate := NULL;
    base_cents := NULL;
    amount_cents := pay_cents;
    RETURN NEXT;
    "position" := "position" + 1;

    IF vat_amount <> 0 THEN
        line_type := 'vat';
        rate := contract.vat_rate;
        base_cents := pay_cents;
        amount_cents := vat_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF withheld_amount <> 0 THEN
        line_type := 'vat_withheld';
        rate := withheld_rate;
        base_cents := vat_amount;
        amount_cents := withheld_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF fee_amount <> 0 THEN
        line_type := 'creator_fee';
        rate := fee_rate;
        base_cents := pay_cents;
        amount_cents := -fee_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF fee_vat_amount <> 0 THEN
        line_type := 'creator_fee_vat';
        rate := contract.vat_rate;
        base_cents := fee_amount;
        amount_cents := fee_vat_amount;
        RETURN NEXT;
        "position" := "position" + 1;
    END IF;
    IF holdback_amount <> 0 THEN
        line_type := 'holdback';
        rate := contract.holdback_rate;
        base_cents := pay_cents;
        amount_cents := holdback_amount;
        RETURN NEXT;
    END IF;
    RETURN;
END
$$;

COMMENT ON FUNCTION public.settlement_breakdown_lines(uuid, bigint) IS
    'Renglones del Desglose de la liquidación de un Periodo, siempre en MXN. No guarda nada.';

-- Issue the current settlement Breakdown of a Period from its validated pay,
-- or return the current one if it already has the same validated_pay amount.
-- Locks the Period so two simultaneous calls issue only once. Never touches the
-- charge.
CREATE FUNCTION public.issue_settlement(settled_id uuid) RETURNS uuid
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    period public.periods;
    pay_cents bigint;
    current_id uuid;
    new_id uuid;
    total_cents bigint;
BEGIN
    SELECT p.* INTO period FROM public.periods p WHERE p.id = settled_id FOR UPDATE;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Period % does not exist', settled_id;
    END IF;
    pay_cents := period.validated_pay_cents;
    IF pay_cents IS NULL THEN
        RAISE EXCEPTION 'Period % has no validated pay yet', settled_id;
    END IF;

    SELECT b.id INTO current_id
      FROM public.breakdowns b
     WHERE b.period_id = settled_id AND b.kind = 'settlement'
       AND NOT EXISTS (SELECT 1 FROM public.breakdowns newer WHERE newer.supersedes_id = b.id)
     ORDER BY b.created_at DESC
     LIMIT 1;
    IF FOUND AND EXISTS (
        SELECT 1 FROM public.breakdown_lines l
         WHERE l.breakdown_id = current_id AND l.line_type = 'validated_pay' AND l.amount_cents = pay_cents
    ) THEN
        RETURN current_id;
    END IF;

    SELECT coalesce(sum(l.amount_cents), 0)::bigint INTO total_cents
      FROM public.settlement_breakdown_lines(settled_id, pay_cents) l;
    INSERT INTO public.breakdowns (period_id, kind, currency, total_cents, supersedes_id)
    VALUES (settled_id, 'settlement', 'MXN', total_cents, current_id)
    RETURNING id INTO new_id;
    INSERT INTO public.breakdown_lines (breakdown_id, line_type, rate, base_cents, amount_cents, position)
    SELECT new_id, l.line_type, l.rate, l.base_cents, l.amount_cents, l.position
      FROM public.settlement_breakdown_lines(settled_id, pay_cents) l;

    RETURN new_id;
END
$$;

COMMENT ON FUNCTION public.issue_settlement(uuid) IS
    'Emite el Desglose vigente de la liquidación de un Periodo a partir de validated_pay_cents; repite la llamada sin duplicar y lo sustituye si el monto cambió.';

REVOKE EXECUTE ON FUNCTION public.charge_breakdown_lines(uuid, numeric),
    public.settlement_breakdown_lines(uuid, bigint),
    public.issue_settlement(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.charge_breakdown_lines(uuid, numeric),
    public.settlement_breakdown_lines(uuid, bigint),
    public.issue_settlement(uuid) TO service_role;
