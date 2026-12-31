-- Charge a Brand for the Periods of a Contract: attempts, confirmation,
-- failure, pause, retry and transfer of the money to the Creator.
--
-- Classic UGC: one charge when both sides have signed, covering all its video
-- Periods. Canvas: one charge per week, on its first day. The View bonus is
-- out of scope here.

-- ---------------------------------------------------------------------------
-- Contracts remember the unpaid charge
-- ---------------------------------------------------------------------------

ALTER TABLE contracts ADD COLUMN charge_failed_at timestamptz;

COMMENT ON COLUMN contracts.charge_failed_at IS
    'Cuándo falló por primera vez el cobro que sigue sin pagarse. Nulo si no se debe nada. A las 24 horas, pause_unpaid_contracts deja el Contrato paused. A las 72 horas se reintenta; al segundo cobro automático fallido, el Contrato termina.';

-- ---------------------------------------------------------------------------
-- Attempts
-- ---------------------------------------------------------------------------

CREATE TABLE period_charge_attempts (
    id                        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id               uuid NOT NULL REFERENCES contracts (id),
    period_id                 uuid NOT NULL REFERENCES periods (id),
    origin                    text NOT NULL CHECK (origin IN ('automatic', 'brand')),
    status                    text NOT NULL DEFAULT 'open'
                              CHECK (status IN ('open', 'succeeded', 'failed', 'canceled')),
    currency                  text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    amount_cents              bigint NOT NULL,
    mxn_per_usd               numeric(18,10),
    stripe_fx_quote_id        text,
    stripe_payment_intent_id  text UNIQUE,
    failure_code              text,
    created_at                timestamptz NOT NULL DEFAULT now(),
    updated_at                timestamptz NOT NULL DEFAULT now()
);

-- Every attempt points to a Period: the week in Canvas or the first video in
-- Classic UGC (the charge covers every video of the Contract).
COMMENT ON TABLE period_charge_attempts IS
    'Interna. Cada intento de cobrar a la Marca un Periodo o el cobro completo de UGC clásico. Un solo intento abierto o exitoso por Periodo: es el candado de la base contra cobrar dos veces.';
COMMENT ON COLUMN period_charge_attempts.contract_id IS
    'Contrato al que pertenece el Periodo que se cobra.';
COMMENT ON COLUMN period_charge_attempts.period_id IS
    'La semana de Canvas o el primer video de UGC clásico. En UGC clásico el cobro cubre todos los videos del Contrato.';
COMMENT ON COLUMN period_charge_attempts.origin IS
    'automatic: lo abre la plataforma (el cobro al firmar, el día de la semana o el reintento a las 72 horas). brand: lo abre la Marca para pagar un cobro fallido, y nunca cuenta para los cobros fallidos.';
COMMENT ON COLUMN period_charge_attempts.status IS
    'open: se mandó a Stripe y todavía no se sabe el resultado. succeeded: Stripe confirmó el cobro. failed: Stripe lo rechazó. canceled: otro intento del mismo Periodo cobró antes, o el servidor canceló en Stripe uno sin terminar.';
COMMENT ON COLUMN period_charge_attempts.amount_cents IS
    'Suma de los renglones del Desglose del cobro de los Periodos cubiertos, en la moneda de cobro.';
COMMENT ON COLUMN period_charge_attempts.mxn_per_usd IS
    'Solo en Contratos en USD: el tipo de cambio (MXN por 1 USD) de la cotización bloqueada con la que se calculó el monto.';
COMMENT ON COLUMN period_charge_attempts.stripe_fx_quote_id IS
    'Cotización de Stripe que fijó el tipo de cambio, si el cobro es en USD.';
COMMENT ON COLUMN period_charge_attempts.stripe_payment_intent_id IS
    'El PaymentIntent (pi_…) del intento, único. Nulo al abrirlo.';
COMMENT ON COLUMN period_charge_attempts.failure_code IS
    'El código de falla que mandó Stripe o la aplicación al cerrarlo como failed.';

-- One open or succeeded attempt per Period. It is the database guard against
-- charging twice.
CREATE UNIQUE INDEX period_charge_attempts_one_open_or_succeeded
    ON period_charge_attempts (period_id)
    WHERE status IN ('open', 'succeeded');

COMMENT ON INDEX period_charge_attempts_one_open_or_succeeded IS
    'Un solo intento abierto o exitoso por Periodo; los fallidos o cancelados no estorban.';

CREATE INDEX period_charge_attempts_contract_id_idx ON period_charge_attempts (contract_id);
CREATE INDEX period_charge_attempts_period_id_idx ON period_charge_attempts (period_id);

-- Internal: no grants and no policies, only the server uses it.
ALTER TABLE period_charge_attempts ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------------
-- What is due to be charged
-- ---------------------------------------------------------------------------

-- Periods that the server should charge now: due (a new charge), retry (72
-- hours after the unpaid charge failed) or unfinished (an open attempt older
-- than one minute whose result is unknown). Classic UGC only appears through
-- its first video because its single charge covers every video Period. One
-- row per Period, ordered by contract and sequence. Only the server runs it.
CREATE FUNCTION public.due_period_charges()
RETURNS TABLE (period_id uuid, reason text)
LANGUAGE sql STABLE SET search_path = '' AS $$
    WITH found AS (
        SELECT a.period_id, 'unfinished' AS reason, 1 AS priority
          FROM public.period_charge_attempts a
         WHERE a.status = 'open'
           AND a.created_at < now() - interval '1 minute'
        UNION ALL
        SELECT p.id, 'due', 2
          FROM public.periods p
          JOIN public.contracts c ON c.id = p.contract_id
         WHERE c.status = 'active'
           AND c.charge_failed_at IS NULL
           AND p.status = 'scheduled'
           AND ((c.kind = 'classic' AND p.period_kind = 'video'
                 AND p.sequence = (SELECT min(x.sequence) FROM public.periods x
                                    WHERE x.contract_id = c.id AND x.period_kind = 'video'))
             OR (c.kind = 'canvas' AND p.period_kind = 'week'
                 AND p.starts_on <= public.business_date(now())))
        UNION ALL
        SELECT p.id, 'retry', 3
          FROM public.periods p
          JOIN public.contracts c ON c.id = p.contract_id
         WHERE p.status = 'charge_failed'
           AND c.status IN ('active', 'paused')
           AND c.charge_failed_at IS NOT NULL
           AND c.charge_failed_at <= now() - interval '72 hours'
           AND ((c.kind = 'classic' AND p.period_kind = 'video'
                 AND p.sequence = (SELECT min(x.sequence) FROM public.periods x
                                    WHERE x.contract_id = c.id AND x.period_kind = 'video'))
             OR (c.kind = 'canvas' AND p.period_kind = 'week'))
    ), one AS (
        SELECT DISTINCT ON (f.period_id) f.period_id, f.reason
          FROM found f
         ORDER BY f.period_id, f.priority
    )
    SELECT o.period_id, o.reason
      FROM one o
      JOIN public.periods p ON p.id = o.period_id
     ORDER BY p.contract_id, p.sequence
$$;

COMMENT ON FUNCTION public.due_period_charges() IS
    'Periodos que hay que cobrar ahora: due (cobro nuevo), retry (72 horas después de un cobro fallido) o unfinished (un intento abierto de más de un minuto cuyo resultado se desconoce). En UGC clásico solo devuelve el primer video; una fila por Periodo.';

-- ---------------------------------------------------------------------------
-- Open, confirm and fail a charge
-- ---------------------------------------------------------------------------

-- Opens a charge attempt for a Period, or returns the open one, or says why it
-- cannot be opened. Locks the Contract, its Periods by sequence and then the
-- open attempt. Only the server runs it (service_role). outcome: open (new
-- attempt), unfinished (the one already open, whoever opened it), needs_rate
-- (USD and no positive rate), not_due, paid or not_found. attempt only comes
-- with open and unfinished.
CREATE FUNCTION public.open_period_charge(
    charged_id uuid, attempt_origin text, quoted_rate numeric, quote_id text)
RETURNS TABLE (outcome text, attempt jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    chosen         public.periods;
    contract       public.contracts;
    open_attempt   public.period_charge_attempts;
    created        public.period_charge_attempts;
    covered        uuid[];
    chosen_id      uuid;
    rate           numeric;
    stored_quote   text;
    amount         bigint;
    line_total     bigint;
    customer_id    text;
BEGIN
    SELECT p.* INTO chosen FROM public.periods p WHERE p.id = charged_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found', NULL::jsonb;
        RETURN;
    END IF;
    IF chosen.period_kind = 'bonus' THEN
        RETURN QUERY SELECT 'not_due', NULL::jsonb;
        RETURN;
    END IF;
    IF attempt_origin IS NULL OR attempt_origin NOT IN ('automatic', 'brand') THEN
        RAISE EXCEPTION 'Invalid attempt origin: %', attempt_origin;
    END IF;

    -- Lock order: contract, then Periods by sequence, then the attempt.
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = chosen.contract_id FOR UPDATE;
    PERFORM p.id FROM public.periods p
     WHERE p.contract_id = contract.id
     ORDER BY p.sequence
       FOR UPDATE;
    SELECT p.* INTO chosen FROM public.periods p WHERE p.id = charged_id;

    IF contract.kind = 'classic' THEN
        IF chosen.period_kind <> 'video' THEN
            RETURN QUERY SELECT 'not_due', NULL::jsonb;
            RETURN;
        END IF;
        SELECT p.id INTO chosen_id FROM public.periods p
         WHERE p.contract_id = contract.id AND p.period_kind = 'video'
         ORDER BY p.sequence LIMIT 1;
        IF NOT FOUND THEN
            RETURN QUERY SELECT 'not_due', NULL::jsonb;
            RETURN;
        END IF;
        SELECT array_agg(p.id ORDER BY p.sequence) INTO covered
          FROM public.periods p
         WHERE p.contract_id = contract.id AND p.period_kind = 'video';
    ELSE
        IF chosen.period_kind <> 'week' THEN
            RETURN QUERY SELECT 'not_due', NULL::jsonb;
            RETURN;
        END IF;
        chosen_id := chosen.id;
        covered := ARRAY[chosen.id];
    END IF;
    SELECT p.* INTO chosen FROM public.periods p WHERE p.id = chosen_id;

    IF chosen.status IN ('funded', 'validated', 'objected', 'settled')
       OR EXISTS (SELECT 1 FROM public.period_charge_attempts a
                   WHERE a.period_id = chosen.id AND a.status = 'succeeded') THEN
        RETURN QUERY SELECT 'paid', NULL::jsonb;
        RETURN;
    END IF;

    SELECT a.* INTO open_attempt FROM public.period_charge_attempts a
     WHERE a.period_id = chosen.id AND a.status = 'open'
       FOR UPDATE;
    IF FOUND THEN
        SELECT b.stripe_customer_id INTO customer_id FROM public.brands b WHERE b.id = contract.brand_id;
        RETURN QUERY SELECT 'unfinished',
            to_jsonb(open_attempt) || jsonb_build_object(
                'brand_id', contract.brand_id,
                'stripe_customer_id', customer_id,
                'period_ids', to_jsonb(covered),
                'stale', open_attempt.created_at < now() - interval '1 minute');
        RETURN;
    END IF;

    IF attempt_origin = 'automatic' THEN
        IF NOT (
            (contract.status = 'active' AND contract.charge_failed_at IS NULL
             AND chosen.status = 'scheduled'
             AND (contract.kind = 'classic' OR chosen.starts_on <= public.business_date(now())))
            OR
            (chosen.status = 'charge_failed' AND contract.status IN ('active', 'paused')
             AND contract.charge_failed_at IS NOT NULL
             AND contract.charge_failed_at <= now() - interval '72 hours')
        ) THEN
            RETURN QUERY SELECT 'not_due', NULL::jsonb;
            RETURN;
        END IF;
    ELSE
        IF chosen.status <> 'charge_failed' OR contract.status NOT IN ('active', 'paused') THEN
            RETURN QUERY SELECT 'not_due', NULL::jsonb;
            RETURN;
        END IF;
    END IF;

    IF contract.charge_currency = 'USD' THEN
        IF quoted_rate IS NULL OR quoted_rate <= 0 THEN
            RETURN QUERY SELECT 'needs_rate', NULL::jsonb;
            RETURN;
        END IF;
        rate := quoted_rate;
        stored_quote := quote_id;
    ELSE
        rate := NULL;
        stored_quote := NULL;
    END IF;

    amount := 0;
    FOREACH chosen_id IN ARRAY covered LOOP
        SELECT coalesce(sum(l.amount_cents), 0)::bigint INTO line_total
          FROM public.charge_breakdown_lines(chosen_id, rate) l;
        amount := amount + line_total;
    END LOOP;

    INSERT INTO public.period_charge_attempts
           (contract_id, period_id, origin, status, currency, amount_cents, mxn_per_usd, stripe_fx_quote_id)
    VALUES (contract.id, chosen.id, attempt_origin, 'open', contract.charge_currency, amount, rate, stored_quote)
    RETURNING * INTO created;

    SELECT b.stripe_customer_id INTO customer_id FROM public.brands b WHERE b.id = contract.brand_id;
    RETURN QUERY SELECT 'open',
        to_jsonb(created) || jsonb_build_object(
            'brand_id', contract.brand_id,
            'stripe_customer_id', customer_id,
            'period_ids', to_jsonb(covered),
            'stale', false);
END
$$;

COMMENT ON FUNCTION public.open_period_charge(uuid, text, numeric, text) IS
    'Abre un intento de cobro de un Periodo, o devuelve el que ya está abierto, o dice por qué no se puede: open, unfinished, needs_rate, not_due, paid o not_found. Bloquea Contrato, Periodos por secuencia y el intento.';

-- Confirms a charge that really moved in Stripe. Saves the attempt as
-- succeeded, the charge Movement, the charge Breakdown of each covered Period
-- with its Allocations, funds the Periods with the Creator's RFC and calls
-- validate_period. If the Contract ended or a Period is not chargeable, it
-- still records the Movement and the Allocations and funds nothing
-- (not_fundable). A success is recorded even if the attempt was already failed
-- or canceled, unless another attempt of the same Period already succeeded.
-- Raises when the Movement's amount or currency differ from the attempt. Only
-- the server runs it (service_role). outcome: saved, already_saved,
-- not_fundable or unknown.
CREATE FUNCTION public.confirm_period_charge(confirmed_id uuid, movement jsonb)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    attempt            public.period_charge_attempts;
    contract           public.contracts;
    per                public.periods;
    covered            uuid[];
    moved_periods      uuid[];
    pid                uuid;
    move_amount        bigint := (movement->>'amount_cents')::bigint;
    move_currency      text := movement->>'currency';
    move_object        text := movement->>'stripe_object_id';
    move_intent        text := movement->>'stripe_payment_intent_id';
    move_balance       text := movement->>'stripe_balance_transaction_id';
    move_fee           bigint := (movement->>'stripe_fee_cents')::bigint;
    move_rate          numeric := (movement->>'exchange_rate')::numeric;
    move_settlement    bigint := (movement->>'settlement_amount_cents')::bigint;
    occurred           timestamptz := (movement->>'occurred_at')::timestamptz;
    other_succeeded    boolean;
    fundable           boolean;
    creator_rfc        boolean;
    old_failed_at      timestamptz;
    moved_days         int;
    max_sequence       int;
    moved_id           uuid;
    breakdown_id       uuid;
    charge_total       bigint;
    agreed_currency    bigint;
    charge_fees        bigint;
    processing_amount  bigint;
    third_party        bigint;
    creator_fee        bigint;
    platform_revenue   bigint;
    tax_amount         bigint;
    restored_rfc       boolean;
BEGIN
    SELECT a.* INTO attempt FROM public.period_charge_attempts a WHERE a.id = confirmed_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'unknown';
        RETURN;
    END IF;

    -- Lock order: contract, Periods by sequence, Deliverables, then the attempt.
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = attempt.contract_id FOR UPDATE;
    PERFORM p.id FROM public.periods p
     WHERE p.contract_id = contract.id
     ORDER BY p.sequence
       FOR UPDATE;
    PERFORM d.id FROM public.deliverables d
     WHERE d.contract_id = contract.id
     ORDER BY d.sequence, d.id
       FOR UPDATE;
    SELECT a.* INTO attempt FROM public.period_charge_attempts a WHERE a.id = confirmed_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'unknown';
        RETURN;
    END IF;

    IF move_amount IS DISTINCT FROM attempt.amount_cents
       OR move_currency IS DISTINCT FROM attempt.currency THEN
        RAISE EXCEPTION 'The Movement amount or currency differs from the charge attempt';
    END IF;

    IF EXISTS (SELECT 1 FROM public.money_movements m
                WHERE m.idempotency_key = 'period-charge-' || attempt.id::text) THEN
        RETURN QUERY SELECT 'already_saved';
        RETURN;
    END IF;

    IF contract.kind = 'classic' THEN
        SELECT array_agg(p.id ORDER BY p.sequence) INTO covered
          FROM public.periods p
         WHERE p.contract_id = contract.id AND p.period_kind = 'video';
        covered := coalesce(covered, '{}'::uuid[]);
    ELSE
        covered := ARRAY[attempt.period_id];
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.period_charge_attempts a
         WHERE a.period_id = attempt.period_id AND a.id <> attempt.id AND a.status = 'succeeded'
    ) INTO other_succeeded;

    IF NOT other_succeeded THEN
        -- The unique index allows only one open or succeeded attempt per Period.
        -- A late success closes whatever open attempt was started meanwhile.
        UPDATE public.period_charge_attempts a
           SET status = 'canceled', updated_at = now()
         WHERE a.period_id = attempt.period_id AND a.id <> attempt.id AND a.status = 'open';
        UPDATE public.period_charge_attempts a
           SET status = 'succeeded',
               stripe_payment_intent_id = coalesce(a.stripe_payment_intent_id, move_intent),
               updated_at = now()
         WHERE a.id = attempt.id;
    END IF;

    INSERT INTO public.money_movements
           (kind, amount_cents, currency, settlement_amount_cents, exchange_rate, stripe_fee_cents, status,
            stripe_object_id, stripe_payment_intent_id, stripe_balance_transaction_id, idempotency_key, occurred_at)
    VALUES ('charge', attempt.amount_cents, attempt.currency, move_settlement, move_rate, move_fee, 'succeeded',
            move_object, move_intent, move_balance, 'period-charge-' || attempt.id::text, occurred)
    RETURNING id INTO moved_id;

    fundable := NOT other_succeeded
                AND contract.status IN ('active', 'paused')
                AND NOT EXISTS (
                    SELECT 1 FROM unnest(covered) AS cid
                     JOIN public.periods pp ON pp.id = cid
                    WHERE pp.status NOT IN ('scheduled', 'charge_failed')
                       OR pp.period_kind NOT IN ('week', 'video'))
                AND NOT EXISTS (SELECT 1 FROM public.breakdowns b
                                 WHERE b.period_id = ANY (covered) AND b.kind = 'charge');

    SELECT cr.has_rfc INTO creator_rfc FROM public.creators cr WHERE cr.id = contract.creator_id;
    old_failed_at := contract.charge_failed_at;

    FOREACH pid IN ARRAY covered LOOP
        SELECT p.* INTO per FROM public.periods p WHERE p.id = pid;
        restored_rfc := false;
        IF per.creator_had_rfc IS NULL THEN
            UPDATE public.periods p SET creator_had_rfc = creator_rfc WHERE p.id = pid;
            restored_rfc := true;
        END IF;

        SELECT coalesce(sum(l.amount_cents), 0)::bigint,
               coalesce(sum(l.amount_cents) FILTER (WHERE l.line_type IN ('base_pay', 'add_on')), 0)::bigint,
               coalesce(sum(l.amount_cents) FILTER (WHERE l.line_type IN ('brand_fee', 'fixed_fee')), 0)::bigint,
               coalesce(sum(l.amount_cents) FILTER (WHERE l.line_type = 'processing_fee'), 0)::bigint
          INTO charge_total, agreed_currency, charge_fees, processing_amount
          FROM public.charge_breakdown_lines(pid, attempt.mxn_per_usd) l;

        SELECT coalesce(sum(l.amount_cents) FILTER (WHERE l.line_type <> 'holdback'), 0)::bigint,
               coalesce(-sum(l.amount_cents) FILTER (WHERE l.line_type = 'creator_fee'), 0)::bigint
          INTO third_party, creator_fee
          FROM public.settlement_breakdown_lines(pid, agreed_currency) l;
        platform_revenue := charge_fees + creator_fee;
        tax_amount := charge_total - third_party - platform_revenue - processing_amount;

        IF third_party <> 0 THEN
            INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
            VALUES (moved_id, pid, third_party, 'third_party', 'regular');
        END IF;
        IF platform_revenue <> 0 THEN
            INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
            VALUES (moved_id, pid, platform_revenue, 'platform_revenue', 'regular');
        END IF;
        IF processing_amount <> 0 THEN
            INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
            VALUES (moved_id, pid, processing_amount, 'processing', 'regular');
        END IF;
        IF tax_amount <> 0 THEN
            INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
            VALUES (moved_id, pid, tax_amount, 'tax', 'regular');
        END IF;

        IF fundable THEN
            INSERT INTO public.breakdowns
                   (period_id, kind, currency, total_cents, stripe_exchange_rate, stripe_balance_transaction_id)
            VALUES (pid, 'charge', attempt.currency, charge_total,
                    CASE WHEN attempt.currency = 'USD' THEN move_rate END, move_balance)
            RETURNING id INTO breakdown_id;
            INSERT INTO public.breakdown_lines (breakdown_id, line_type, rate, base_cents, amount_cents, position)
            SELECT breakdown_id, l.line_type, l.rate, l.base_cents, l.amount_cents, l.position
              FROM public.charge_breakdown_lines(pid, attempt.mxn_per_usd) l;
            UPDATE public.periods p
               SET status = 'funded',
                   creator_had_rfc = creator_rfc,
                   frozen_until_limit = public.business_date(occurred) + 80,
                   updated_at = now()
             WHERE p.id = pid;
        ELSIF restored_rfc THEN
            UPDATE public.periods p SET creator_had_rfc = NULL WHERE p.id = pid;
        END IF;
    END LOOP;

    IF NOT fundable THEN
        RETURN QUERY SELECT 'not_fundable';
        RETURN;
    END IF;

    moved_days := 0;
    IF old_failed_at IS NOT NULL THEN
        moved_days := greatest(0, public.business_date(occurred) - public.business_date(old_failed_at));
    END IF;
    UPDATE public.contracts c
       SET charge_failed_at = NULL,
           status = CASE WHEN c.status = 'paused' THEN 'active' ELSE c.status END,
           ends_on = c.ends_on + moved_days,
           updated_at = now()
     WHERE c.id = contract.id;

    IF moved_days > 0 THEN
        SELECT max(p.sequence) INTO max_sequence FROM public.periods p WHERE p.id = ANY (covered);
        SELECT coalesce(array_agg(p.id ORDER BY p.sequence), '{}'::uuid[]) INTO moved_periods
          FROM public.periods p
         WHERE p.contract_id = contract.id
           AND (p.id = ANY (covered)
                OR (p.sequence > max_sequence AND p.status IN ('scheduled', 'charge_failed')));
        UPDATE public.periods p
           SET starts_on = p.starts_on + moved_days,
               ends_on = p.ends_on + moved_days,
               updated_at = now()
         WHERE p.id = ANY (moved_periods);
        UPDATE public.deliverables d
           SET due_at = d.due_at + moved_days * interval '1 day',
               updated_at = now()
         WHERE d.period_id = ANY (moved_periods)
           AND d.status IN ('pending', 'changes_requested');
    END IF;

    FOREACH pid IN ARRAY covered LOOP
        PERFORM public.validate_period(pid);
    END LOOP;

    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.confirm_period_charge(uuid, jsonb) IS
    'Confirma un cobro que sí se movió en Stripe: deja el intento succeeded, guarda el Movimiento charge, el Desglose de cobro de cada Periodo con sus Asignaciones, deja los Periodos funded con creator_had_rfc y llama validate_period. Si el Contrato terminó o un Periodo no es cobrable, guarda Movimiento y Asignaciones y no financia nada (not_fundable). Un éxito se registra aunque el intento ya estuviera failed o canceled, salvo que otro intento del Periodo ya haya tenido éxito.';

-- Marks an open attempt as failed. Only acts on an open attempt, so repeating
-- never counts twice. An automatic failure sets its covered Periods to
-- charge_failed and increments failed_charge_count; at the second automatic
-- failure the Contract ends (terminated, brand_charge_failed) and its uncharged
-- video/week Periods are cancelled. A failure opened by the Brand never counts.
-- Only the server runs it (service_role). outcome: saved, terminated,
-- already_closed or unknown.
CREATE FUNCTION public.fail_period_charge(failed_id uuid, seen_failure_code text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    attempt        public.period_charge_attempts;
    contract       public.contracts;
    covered        uuid[];
    new_count      int;
BEGIN
    SELECT a.* INTO attempt FROM public.period_charge_attempts a WHERE a.id = failed_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'unknown';
        RETURN;
    END IF;

    -- Lock order: contract, then Periods by sequence, then the attempt.
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = attempt.contract_id FOR UPDATE;
    PERFORM p.id FROM public.periods p
     WHERE p.contract_id = contract.id
     ORDER BY p.sequence
       FOR UPDATE;
    SELECT a.* INTO attempt FROM public.period_charge_attempts a WHERE a.id = failed_id FOR UPDATE;
    IF attempt.status <> 'open' THEN
        RETURN QUERY SELECT 'already_closed';
        RETURN;
    END IF;

    UPDATE public.period_charge_attempts a
       SET status = 'failed', failure_code = seen_failure_code, updated_at = now()
     WHERE a.id = attempt.id;

    IF attempt.origin <> 'automatic' OR contract.status NOT IN ('active', 'paused') THEN
        RETURN QUERY SELECT 'saved';
        RETURN;
    END IF;

    IF contract.kind = 'classic' THEN
        SELECT array_agg(p.id ORDER BY p.sequence) INTO covered
          FROM public.periods p
         WHERE p.contract_id = contract.id AND p.period_kind = 'video';
        covered := coalesce(covered, '{}'::uuid[]);
    ELSE
        covered := ARRAY[attempt.period_id];
    END IF;

    new_count := contract.failed_charge_count + 1;
    IF new_count >= 2 THEN
        UPDATE public.contracts c
           SET status = 'terminated',
               termination_reason = 'brand_charge_failed',
               failed_charge_count = new_count,
               charge_failed_at = NULL,
               updated_at = now()
         WHERE c.id = contract.id;
        UPDATE public.periods p
           SET status = 'cancelled', updated_at = now()
         WHERE p.contract_id = contract.id
           AND p.period_kind IN ('week', 'video')
           AND p.status IN ('scheduled', 'charge_failed');
        -- A View bonus is undefined on a Contract that already charged a week:
        -- leave it. It is cancelled only if no week was ever charged.
        IF contract.kind = 'canvas' AND NOT EXISTS (
            SELECT 1 FROM public.periods w
             WHERE w.contract_id = contract.id AND w.period_kind = 'week'
               AND w.status IN ('funded', 'validated', 'objected', 'settled')
        ) THEN
            UPDATE public.periods p
               SET status = 'cancelled', updated_at = now()
             WHERE p.contract_id = contract.id
               AND p.period_kind = 'bonus'
               AND p.status = 'scheduled';
        END IF;
        RETURN QUERY SELECT 'terminated';
        RETURN;
    END IF;

    UPDATE public.contracts c
       SET failed_charge_count = new_count,
           charge_failed_at = coalesce(c.charge_failed_at, now()),
           updated_at = now()
     WHERE c.id = contract.id;
    UPDATE public.periods p
       SET status = 'charge_failed', updated_at = now()
     WHERE p.id = ANY (covered) AND p.status IN ('scheduled', 'charge_failed');
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.fail_period_charge(uuid, text) IS
    'Marca failed un intento abierto y nunca cuenta dos veces. Un fallo automático deja cobrables fallidos sus Periodos y suma failed_charge_count; al segundo fallo automático termina el Contrato (brand_charge_failed) y cancela sus Periodos semanales o de video sin cobrar. Un fallo abierto por la Marca no cuenta.';

-- ---------------------------------------------------------------------------
-- Pause Contracts whose unpaid charge is 24 hours old
-- ---------------------------------------------------------------------------

-- Moves active Contracts whose charge_failed_at is 24 hours old to paused and
-- returns how many it paused. Only the server runs it (service_role).
CREATE FUNCTION public.pause_unpaid_contracts()
RETURNS int
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    paused_count int;
BEGIN
    UPDATE public.contracts c
       SET status = 'paused', updated_at = now()
     WHERE c.status = 'active'
       AND c.charge_failed_at IS NOT NULL
       AND c.charge_failed_at <= now() - interval '24 hours';
    GET DIAGNOSTICS paused_count = ROW_COUNT;
    RETURN paused_count;
END
$$;

COMMENT ON FUNCTION public.pause_unpaid_contracts() IS
    'Deja paused los Contratos active cuyo cobro fallido tiene 24 horas y devuelve cuántos pausó.';

-- ---------------------------------------------------------------------------
-- Transfer to the Creator
-- ---------------------------------------------------------------------------

-- Charged Periods whose money has not been transferred to the Creator's
-- account yet. The amount, in MXN, is the settlement of the full agreed pay
-- without subtracting the Holdback (which stays frozen in that account).
-- charge_id is the Stripe Charge (ch_…) that funded the Period. Only the
-- server runs it (service_role).
CREATE FUNCTION public.due_period_transfers()
RETURNS TABLE (period_id uuid, amount_cents bigint, stripe_account_id text, charge_id text)
LANGUAGE sql STABLE SET search_path = '' AS $$
    WITH eligible AS MATERIALIZED (
        SELECT p.id, p.agreed_pay_cents, p.sequence, c.id AS contract_id,
               a.stripe_account_id, m.stripe_object_id AS charge_id
          FROM public.periods p
          JOIN public.contracts c ON c.id = p.contract_id
          JOIN public.creator_payout_accounts a
            ON a.creator_id = c.creator_id AND a.transfers_status = 'active'
          JOIN LATERAL (
              SELECT mm.stripe_object_id
                FROM public.movement_allocations ma
                JOIN public.money_movements mm ON mm.id = ma.movement_id
               WHERE ma.obligation_id = p.id AND mm.kind = 'charge'
               ORDER BY mm.created_at, mm.id
               LIMIT 1
          ) m ON true
         WHERE p.period_kind <> 'bonus'
           AND p.status IN ('funded', 'validated', 'objected', 'settled')
           AND p.creator_had_rfc IS NOT NULL
           AND NOT EXISTS (
               SELECT 1
                 FROM public.movement_allocations ta
                 JOIN public.money_movements tm ON tm.id = ta.movement_id
                WHERE ta.obligation_id = p.id AND tm.kind = 'transfer'
           )
    )
    SELECT e.id,
           (SELECT coalesce(sum(l.amount_cents), 0)::bigint
              FROM public.settlement_breakdown_lines(e.id, e.agreed_pay_cents) l
             WHERE l.line_type <> 'holdback') AS amount_cents,
           e.stripe_account_id,
           e.charge_id
      FROM eligible e
     ORDER BY e.contract_id, e.sequence
$$;

COMMENT ON FUNCTION public.due_period_transfers() IS
    'Periodos cobrados cuyo dinero todavía no se transfiere a la cuenta de la Creadora. El monto, en MXN, es la liquidación del Pago pactado completo sin restar la Reserva, que se queda congelada en esa cuenta. charge_id es el Charge de Stripe que lo cobró.';

-- Records the transfer of a charged Period to the Creator's account. One
-- transfer Movement with stripe_account_id set, keyed period-transfer-<period
-- id>, and one third_party/regular Allocation. Only the server runs it
-- (service_role). outcome: saved or already_saved.
CREATE FUNCTION public.record_period_transfer(transferred_id uuid, movement jsonb)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    per             public.periods;
    contract        public.contracts;
    account_id      text;
    amount          bigint;
    move_amount     bigint := (movement->>'amount_cents')::bigint;
    move_currency   text := movement->>'currency';
    move_object     text := movement->>'stripe_object_id';
    move_balance    text := movement->>'stripe_balance_transaction_id';
    move_fee        bigint := (movement->>'stripe_fee_cents')::bigint;
    move_rate       numeric := (movement->>'exchange_rate')::numeric;
    move_settlement bigint := (movement->>'settlement_amount_cents')::bigint;
    occurred        timestamptz := (movement->>'occurred_at')::timestamptz;
    moved_id        uuid;
BEGIN
    SELECT p.* INTO per FROM public.periods p WHERE p.id = transferred_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'Period % does not exist', transferred_id;
    END IF;
    -- Lock order: contract, then Period.
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = per.contract_id FOR UPDATE;
    SELECT p.* INTO per FROM public.periods p WHERE p.id = transferred_id FOR UPDATE;

    IF EXISTS (SELECT 1 FROM public.money_movements m
                WHERE m.idempotency_key = 'period-transfer-' || transferred_id::text) THEN
        RETURN QUERY SELECT 'already_saved';
        RETURN;
    END IF;

    -- The account is saved even if it was deactivated after the transfer: the
    -- money moved and must not be lost.
    SELECT a.stripe_account_id INTO account_id
      FROM public.creator_payout_accounts a
     WHERE a.creator_id = contract.creator_id;
    IF account_id IS NULL THEN
        RAISE EXCEPTION 'Creator of Period % has no payout account', transferred_id;
    END IF;

    SELECT coalesce(sum(l.amount_cents), 0)::bigint INTO amount
      FROM public.settlement_breakdown_lines(transferred_id, per.agreed_pay_cents) l
     WHERE l.line_type <> 'holdback';
    IF move_amount IS DISTINCT FROM amount OR move_currency IS DISTINCT FROM 'MXN' THEN
        RAISE EXCEPTION 'The transfer amount or currency differs from the Period settlement';
    END IF;

    INSERT INTO public.money_movements
           (kind, amount_cents, currency, settlement_amount_cents, exchange_rate, stripe_fee_cents,
            stripe_account_id, status, stripe_object_id, stripe_payment_intent_id,
            stripe_balance_transaction_id, idempotency_key, occurred_at)
    VALUES ('transfer', amount, 'MXN', move_settlement, move_rate, move_fee,
            account_id, 'succeeded', move_object, NULL,
            move_balance, 'period-transfer-' || transferred_id::text, occurred)
    RETURNING id INTO moved_id;

    INSERT INTO public.movement_allocations (movement_id, obligation_id, amount_cents, category, purpose)
    VALUES (moved_id, transferred_id, amount, 'third_party', 'regular');
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.record_period_transfer(uuid, jsonb) IS
    'Registra una sola vez la transferencia de un Periodo cobrado a la cuenta de la Creadora: un Movimiento transfer con stripe_account_id y una Asignación third_party/regular.';

-- ---------------------------------------------------------------------------
-- Permissions
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION
    public.due_period_charges(),
    public.open_period_charge(uuid, text, numeric, text),
    public.confirm_period_charge(uuid, jsonb),
    public.fail_period_charge(uuid, text),
    public.pause_unpaid_contracts(),
    public.due_period_transfers(),
    public.record_period_transfer(uuid, jsonb)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.due_period_charges(),
    public.open_period_charge(uuid, text, numeric, text),
    public.confirm_period_charge(uuid, jsonb),
    public.fail_period_charge(uuid, text),
    public.pause_unpaid_contracts(),
    public.due_period_transfers(),
    public.record_period_transfer(uuid, jsonb)
    TO service_role;
