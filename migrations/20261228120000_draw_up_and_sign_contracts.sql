-- Crear el Contrato al aceptar una Candidatura y firmarlo dentro de la
-- plataforma.

-- ---------------------------------------------------------------------------
-- Evidencia de la firma
-- ---------------------------------------------------------------------------
ALTER TABLE document_signers
    ADD COLUMN user_agent text,
    -- De dos firmas a la vez de la misma parte queda una.
    ADD CONSTRAINT document_signers_document_party_key UNIQUE (signed_document_id, party);

COMMENT ON COLUMN document_signers.user_agent IS
    'Navegador con el que firmó. Nulo si un proveedor externo no lo informa. No se le muestra a la otra parte, igual que la IP.';

-- El índice de la restricción nueva ya empieza por signed_document_id.
DROP INDEX document_signers_signed_document_id_idx;

-- Texto ficticio para antes del lanzamiento. El real se publica como versión 2.
WITH template AS (
    INSERT INTO legal_templates (key, name) VALUES ('contract', 'Contrato entre la Marca y la Creadora')
    RETURNING id
)
INSERT INTO legal_template_versions (template_id, version, file_key, sha256, published_at)
SELECT id, 1, 'contract-1.md', '26e86358ec588ae5930dce99acc4abe33a6f93ef531082b9d8c0d6274181ad1c', now() FROM template;

COMMENT ON COLUMN candidacies.status IS
    'invited: la Marca invitó y la Creadora no ha respondido (le toca a ella). pending: ya tiene Precio (le toca a la Marca). accepted: la Marca aceptó el Precio y el Contrato espera firmas. declined: la rechazó quien tenía el turno. expired: venció sin respuesta. withdrawn: la retiró quien la inició. contracted: su Contrato ya lo firmaron todos.';

-- ---------------------------------------------------------------------------
-- Redactar el Contrato
-- ---------------------------------------------------------------------------

-- Lo que se pacta si la Marca acepta esta Candidatura, y la versión vigente de
-- la plantilla. No guarda nada: el servidor escribe con esto el documento que
-- se firma. Solo la ejecuta el servidor (service_role). Sin fila si la
-- Candidatura no espera a la Marca.
CREATE FUNCTION public.contract_draft(drafted_id uuid)
RETURNS TABLE (draft jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
    WITH agreed AS (
        SELECT k.id AS candidacy_id, k.creator_id, c.id AS campaign_id, c.brand_id, c.kind, c.half_time, c.rate_card_id,
               c.title, b.name AS brand_name, b.charge_currency, cr.display_name AS creator_name, cr.username, cr.level,
               k.proposed_amount_cents + c.brand_bonus_cents AS unit_cents, r.*,
               -- La Campaña no dice cuántos videos ni cuántos meses: uno por
               -- Creadora, como en el presupuesto del onboarding.
               1 AS units
          FROM public.candidacies k
          JOIN public.campaigns c ON c.id = k.campaign_id
          JOIN public.brands b ON b.id = c.brand_id
          JOIN public.creators cr ON cr.id = k.creator_id
          CROSS JOIN LATERAL (
              SELECT l.brand_fee_rate, l.creator_fee_rate, l.creator_fee_rate_without_rfc, l.cpm_cents,
                     l.bonus_cap_multiplier, l.fixed_fee_cents, l.fixed_fee_below_videos
                FROM public.rate_card_level_rates l
               WHERE l.rate_card_id = c.rate_card_id AND l.level = cr.level AND l.contract_kind = c.kind) r
         WHERE k.id = drafted_id AND k.status = 'pending'
    ), add_ons AS (
        SELECT a.add_on_key, t.name, p.rate, round(p.rate * g.unit_cents * g.units)::bigint AS amount_cents
          FROM agreed g
          JOIN public.campaign_add_ons a ON a.campaign_id = g.campaign_id
          JOIN public.add_on_types t ON t.key = a.add_on_key
          JOIN public.rate_card_add_ons p ON p.rate_card_id = g.rate_card_id AND p.add_on_key = a.add_on_key
    )
    SELECT jsonb_build_object(
        'template', (SELECT jsonb_build_object('id', v.id, 'file_key', v.file_key, 'sha256', v.sha256)
                       FROM public.legal_template_versions v JOIN public.legal_templates t ON t.id = v.template_id
                      WHERE t.key = 'contract' AND v.published_at <= now()
                      ORDER BY v.version DESC LIMIT 1),
        'brand_name', g.brand_name, 'creator_name', g.creator_name, 'creator_username', g.username,
        'campaign_title', g.title,
        'contract', jsonb_build_object(
            'candidacy_id', g.candidacy_id, 'campaign_id', g.campaign_id, 'brand_id', g.brand_id,
            'creator_id', g.creator_id, 'kind', g.kind, 'charge_currency', g.charge_currency,
            'rate_card_id', g.rate_card_id, 'creator_level_at_signing', g.level, 'brand_fee_rate', g.brand_fee_rate,
            'creator_fee_rate', g.creator_fee_rate, 'creator_fee_rate_without_rfc', g.creator_fee_rate_without_rfc,
            'processing_fee_rate', 0.045, 'processing_fee_fixed_cents', 300, 'vat_rate', 0.16,
            -- Los primeros 3 Contratos, sin contar los que nunca empezaron.
            'holdback_rate', CASE WHEN 3 > (SELECT count(*) FROM public.contracts o
                                             WHERE o.creator_id = g.creator_id AND o.status <> 'cancelled')
                                  THEN 0.10 ELSE 0 END),
        'classic', CASE WHEN g.kind = 'classic' THEN jsonb_build_object(
            'video_count', g.units, 'price_per_video_cents', g.unit_cents,
            'delivery_days', CASE WHEN EXISTS (SELECT FROM add_ons WHERE add_on_key = 'rush_72h') THEN 3 ELSE 7 END,
            'max_revision_rounds', 1, 'usage_license_months', 12,
            'fixed_fee_cents', CASE WHEN g.units < g.fixed_fee_below_videos THEN g.fixed_fee_cents ELSE 0 END) END,
        'canvas', CASE WHEN g.kind = 'canvas' THEN jsonb_build_object(
            'months', g.units, 'monthly_base_cents', g.unit_cents,
            'videos_per_month', CASE WHEN g.half_time THEN 15 ELSE 30 END, 'cpm_cents', g.cpm_cents,
            'bonus_cap_cents', round(g.unit_cents * g.bonus_cap_multiplier)::bigint, 'bonus_validation_days', 7) END,
        'add_ons', (SELECT coalesce(jsonb_agg(to_jsonb(a) ORDER BY a.add_on_key), '[]') FROM add_ons a),
        'agreed_pay_cents', g.unit_cents * g.units + (SELECT coalesce(sum(a.amount_cents), 0) FROM add_ons a))
      FROM agreed g
$$;

-- La Marca acepta el Precio: crea el Contrato, sus Periodos, sus Entregas y el
-- documento por firmar, o nada. seen_draft es lo que dice el documento; si ya
-- no es lo que se pactaría, no guarda. Las fechas cuentan desde hoy y se
-- recorren al completar las firmas. Solo la ejecuta el servidor (service_role),
-- que ya comprobó quién llama. outcome: saved, brand_not_active,
-- creator_suspended o changed.
CREATE FUNCTION public.accept_candidacy(accepted_id uuid, seen_draft jsonb, new_contract_id uuid,
                                        document_id uuid, document_key text, document_sha256 text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    brand_status text;
    creator_status text;
    agreed public.contracts;
    classic public.contract_classic_terms;
    canvas public.contract_canvas_terms;
    pay CONSTANT bigint := (seen_draft->>'agreed_pay_cents')::bigint;
    days int;
BEGIN
    -- Aparta a la Marca y luego a la Creadora, en el mismo orden que sign_contract.
    SELECT b.status INTO brand_status
      FROM public.brands b JOIN public.campaigns c ON c.brand_id = b.id JOIN public.candidacies k ON k.campaign_id = c.id
     WHERE k.id = accepted_id FOR UPDATE OF b;
    SELECT cr.status INTO creator_status
      FROM public.creators cr JOIN public.candidacies k ON k.creator_id = cr.id
     WHERE k.id = accepted_id FOR UPDATE OF cr;
    PERFORM FROM public.candidacies k WHERE k.id = accepted_id FOR UPDATE;
    IF seen_draft IS DISTINCT FROM (SELECT d.draft FROM public.contract_draft(accepted_id) d) THEN
        RETURN QUERY SELECT 'changed';
        RETURN;
    END IF;
    IF brand_status <> 'active' THEN
        RETURN QUERY SELECT 'brand_not_active';
        RETURN;
    END IF;
    IF creator_status IN ('suspended', 'banned') THEN
        RETURN QUERY SELECT 'creator_suspended';
        RETURN;
    END IF;

    agreed := jsonb_populate_record(NULL::public.contracts, seen_draft->'contract');
    classic := jsonb_populate_record(NULL::public.contract_classic_terms, nullif(seen_draft->'classic', 'null'));
    canvas := jsonb_populate_record(NULL::public.contract_canvas_terms, nullif(seen_draft->'canvas', 'null'));
    days := CASE agreed.kind WHEN 'canvas' THEN canvas.months * 30 - 1 ELSE classic.delivery_days END;

    INSERT INTO public.contracts (id, candidacy_id, campaign_id, brand_id, creator_id, kind, charge_currency, rate_card_id,
                                  creator_level_at_signing, brand_fee_rate, creator_fee_rate, creator_fee_rate_without_rfc,
                                  processing_fee_rate, processing_fee_fixed_cents, vat_rate, holdback_rate, starts_on, ends_on)
    VALUES (new_contract_id, agreed.candidacy_id, agreed.campaign_id, agreed.brand_id, agreed.creator_id, agreed.kind,
            agreed.charge_currency, agreed.rate_card_id, agreed.creator_level_at_signing, agreed.brand_fee_rate,
            agreed.creator_fee_rate, agreed.creator_fee_rate_without_rfc, agreed.processing_fee_rate,
            agreed.processing_fee_fixed_cents, agreed.vat_rate, agreed.holdback_rate,
            public.business_date(now()), public.business_date(now()) + days);
    INSERT INTO public.contract_add_ons (contract_id, add_on_key, rate, amount_cents)
    SELECT new_contract_id, a.add_on_key, a.rate, a.amount_cents
      FROM jsonb_to_recordset(seen_draft->'add_ons') AS a (add_on_key text, rate numeric, amount_cents bigint);

    -- El pago de cada Periodo es lo acumulado a su fin menos lo acumulado a su
    -- inicio, así que la suma cuadra al centavo.
    IF agreed.kind = 'classic' THEN
        INSERT INTO public.contract_classic_terms (contract_id, video_count, price_per_video_cents, delivery_days,
                                                   max_revision_rounds, usage_license_months, fixed_fee_cents)
        VALUES (new_contract_id, classic.video_count, classic.price_per_video_cents, classic.delivery_days,
                classic.max_revision_rounds, classic.usage_license_months, classic.fixed_fee_cents);
        WITH new AS MATERIALIZED (
            SELECT gen_random_uuid() AS id, n FROM generate_series(1, classic.video_count) AS n
        ), o AS (
            INSERT INTO public.obligations (id, obligation_kind) SELECT id, 'period' FROM new
        )
        INSERT INTO public.periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
        SELECT id, new_contract_id, 'video', n, public.business_date(now()), public.business_date(now()) + days,
               round(pay::numeric * n / classic.video_count) - round(pay::numeric * (n - 1) / classic.video_count)
          FROM new;
        INSERT INTO public.deliverables (contract_id, period_id, sequence, due_at)
        SELECT new_contract_id, p.id, p.sequence, now() + days * interval '1 day'
          FROM public.periods p WHERE p.contract_id = new_contract_id;
    ELSE
        INSERT INTO public.contract_canvas_terms (contract_id, months, monthly_base_cents, videos_per_month, cpm_cents,
                                                  bonus_cap_cents, bonus_validation_days)
        VALUES (new_contract_id, canvas.months, canvas.monthly_base_cents, canvas.videos_per_month, canvas.cpm_cents,
                canvas.bonus_cap_cents, canvas.bonus_validation_days);
        -- Cada mes tiene 4 semanas completas y una de 2 días. Al final va el
        -- Bono por vistas, en 0 hasta que se validen las vistas.
        WITH new AS MATERIALIZED (
            SELECT gen_random_uuid() AS id, 'week' AS period_kind, i + 1 AS sequence, i / 5 * 30 + i % 5 * 7 AS first_day,
                   i / 5 * 30 + least(i % 5 * 7 + 6, 29) AS last_day
              FROM generate_series(0, canvas.months * 5 - 1) AS i
            UNION ALL
            SELECT gen_random_uuid(), 'bonus', canvas.months * 5 + 1, days + 1, days + canvas.bonus_validation_days
        ), o AS (
            INSERT INTO public.obligations (id, obligation_kind) SELECT id, 'period' FROM new
        )
        INSERT INTO public.periods (id, contract_id, period_kind, sequence, starts_on, ends_on, agreed_pay_cents)
        SELECT id, new_contract_id, period_kind, sequence, public.business_date(now()) + first_day,
               public.business_date(now()) + last_day,
               CASE period_kind WHEN 'bonus' THEN 0
                    ELSE round(pay::numeric * (last_day + 1) / (days + 1)) - round(pay::numeric * first_day / (days + 1)) END
          FROM new;
        -- Un video al día, o uno cada dos días en medio tiempo. nth_day es el
        -- día del Contrato en que toca, desde 1.
        INSERT INTO public.deliverables (contract_id, period_id, sequence, due_at)
        SELECT new_contract_id, p.id, n, now() + nth_day * interval '1 day'
          FROM generate_series(1, canvas.months * canvas.videos_per_month) AS n
         CROSS JOIN LATERAL (SELECT n * 30 / canvas.videos_per_month AS nth_day) d
          JOIN public.periods p ON p.contract_id = new_contract_id AND p.period_kind = 'week'
           AND public.business_date(now()) + nth_day - 1 BETWEEN p.starts_on AND p.ends_on;
    END IF;

    INSERT INTO public.signed_documents (id, contract_id, template_version_id, provider, provider_document_id, file_key, sha256)
    VALUES (document_id, new_contract_id, (seen_draft#>>'{template,id}')::uuid, 'internal', document_id::text,
            document_key, document_sha256);
    UPDATE public.candidacies k SET status = 'accepted', updated_at = now()
     WHERE k.id = accepted_id;
    RETURN QUERY SELECT 'saved';
END
$$;

-- ---------------------------------------------------------------------------
-- Firmar
-- ---------------------------------------------------------------------------

-- Firma el Contrato por una de sus partes. Cuando ya firmaron la Marca y la
-- Creadora, queda active y sus Periodos, scheduled: el cobro está pendiente.
-- Los límites se revisan en cada firma, para que nadie firme un Contrato que no
-- puede empezar. Solo la ejecuta el servidor (service_role), que ya comprobó
-- quién llama. outcome: saved, not_pending, already_signed, brand_not_active,
-- subscription_not_current, contract_after_subscription, brand_limit_reached,
-- creator_suspended, creator_limit_reached o creator_not_ready.
CREATE FUNCTION public.sign_contract(signed_id uuid, signer_id text, signer_party text, signer_method text,
                                     client_ip inet, client_agent text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    brand public.brands;
    creator public.creators;
    contract public.contracts;
    document_id uuid;
    subscription_status text;
    paid_until date;
    contract_limit int;
    moved_days int;
BEGIN
    -- Aparta a las dos partes: dos firmas a la vez no pasan juntas un límite, y
    -- la segunda ve la primera.
    SELECT b.* INTO brand FROM public.brands b JOIN public.contracts c ON c.brand_id = b.id
     WHERE c.id = signed_id FOR UPDATE OF b;
    SELECT cr.* INTO creator FROM public.creators cr JOIN public.contracts c ON c.creator_id = cr.id
     WHERE c.id = signed_id FOR UPDATE OF cr;
    SELECT * INTO contract FROM public.contracts c WHERE c.id = signed_id AND c.status = 'pending_signature' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_pending';
        RETURN;
    END IF;
    SELECT d.id INTO STRICT document_id FROM public.signed_documents d
     WHERE d.contract_id = signed_id AND d.status = 'pending';
    IF EXISTS (SELECT FROM public.document_signers s WHERE s.signed_document_id = document_id AND s.party = signer_party) THEN
        RETURN QUERY SELECT 'already_signed';
        RETURN;
    END IF;
    -- Empieza hoy; en Canvas, mañana, para que el primer video tenga un día.
    moved_days := public.business_date(now()) + CASE contract.kind WHEN 'canvas' THEN 1 ELSE 0 END - contract.starts_on;

    IF brand.status <> 'active' THEN
        RETURN QUERY SELECT 'brand_not_active';
        RETURN;
    END IF;
    -- La Suscripción que no ha terminado o, si no hay, la última.
    SELECT s.status, s.paid_through, v.max_active_contracts INTO subscription_status, paid_until, contract_limit
      FROM public.subscriptions s JOIN public.plan_versions v ON v.id = s.plan_version_id
     WHERE s.brand_id = brand.id
     ORDER BY s.status = 'ended', s.created_at DESC
     LIMIT 1;
    IF NOT FOUND THEN
        -- Temporal: mientras no se pueda contratar un Plan, vale el límite del Basic.
        SELECT (p.version->>'max_active_contracts')::int INTO STRICT contract_limit
          FROM public.current_plans() p WHERE p.key = 'basic';
    ELSIF subscription_status NOT IN ('trialing', 'active') THEN
        RETURN QUERY SELECT 'subscription_not_current';
        RETURN;
    ELSIF contract.ends_on + moved_days > paid_until THEN
        RETURN QUERY SELECT 'contract_after_subscription';
        RETURN;
    END IF;
    IF contract_limit <= (SELECT count(*) FROM public.contracts c
                           WHERE c.brand_id = brand.id AND c.status IN ('active', 'paused')) THEN
        RETURN QUERY SELECT 'brand_limit_reached';
        RETURN;
    END IF;

    -- Suspendida, dada de baja o en las dos semanas sin Contratos nuevos del
    -- segundo Aviso.
    IF creator.status IN ('suspended', 'banned') OR EXISTS (
        SELECT FROM (SELECT w.step, w.created_at FROM public.warnings w
                      WHERE w.creator_id = creator.id AND w.status = 'active' ORDER BY w.step DESC LIMIT 1) w
         WHERE w.step = 2 AND w.created_at > now() - interval '14 days') THEN
        RETURN QUERY SELECT 'creator_suspended';
        RETURN;
    END IF;
    -- Los topes están repartidos: el del tipo solo va en la fila de Canvas. Un
    -- tope nulo es sin tope.
    IF EXISTS (
        SELECT FROM public.rate_card_level_rates r
         CROSS JOIN (SELECT count(*) AS total, count(*) FILTER (WHERE c.kind = contract.kind) AS same_kind
                       FROM public.contracts c WHERE c.creator_id = creator.id AND c.status = 'active') n
         WHERE r.rate_card_id = contract.rate_card_id AND r.level = creator.level AND r.contract_kind = contract.kind
           AND (r.max_concurrent_total <= n.total OR r.max_concurrent_contracts <= n.same_kind)) THEN
        RETURN QUERY SELECT 'creator_limit_reached';
        RETURN;
    END IF;
    -- La Creadora firma ya verificada y con una Cuenta de pago que puede cobrar.
    IF signer_party = 'creator' AND (creator.status <> 'active' OR NOT EXISTS (
        SELECT FROM public.creator_payout_accounts a
         WHERE a.creator_id = creator.id AND a.transfers_status = 'active' AND a.payouts_enabled)) THEN
        RETURN QUERY SELECT 'creator_not_ready';
        RETURN;
    END IF;

    INSERT INTO public.document_signers (signed_document_id, user_id, party, method, ip, user_agent, signed_at)
    VALUES (document_id, signer_id, signer_party, signer_method, client_ip, client_agent, now());
    IF 2 = (SELECT count(*) FROM public.document_signers s
             WHERE s.signed_document_id = document_id AND s.party IN ('brand', 'creator')) THEN
        UPDATE public.signed_documents d SET status = 'completed', completed_at = now(), updated_at = now()
         WHERE d.id = document_id;
        UPDATE public.contracts c
           SET status = 'active', signed_at = now(), starts_on = c.starts_on + moved_days, ends_on = c.ends_on + moved_days,
               updated_at = now()
         WHERE c.id = signed_id;
        UPDATE public.periods p
           SET starts_on = p.starts_on + moved_days, ends_on = p.ends_on + moved_days, updated_at = now()
         WHERE p.contract_id = signed_id;
        -- El plazo de cada video cuenta desde este instante.
        UPDATE public.deliverables d SET due_at = d.due_at + (now() - contract.created_at), updated_at = now()
         WHERE d.contract_id = signed_id;
        UPDATE public.candidacies k SET status = 'contracted', updated_at = now() WHERE k.id = contract.candidacy_id;
    END IF;
    RETURN QUERY SELECT 'saved';
END
$$;

REVOKE EXECUTE ON FUNCTION public.contract_draft(uuid), public.accept_candidacy(uuid, jsonb, uuid, uuid, text, text),
    public.sign_contract(uuid, text, text, text, inet, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.contract_draft(uuid), public.accept_candidacy(uuid, jsonb, uuid, uuid, text, text),
    public.sign_contract(uuid, text, text, text, inet, text) TO service_role;
