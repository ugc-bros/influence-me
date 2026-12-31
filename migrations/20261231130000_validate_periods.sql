-- Validate funded Periods, issue their settlement and recalculate after an Objection.
--
-- Nothing charges a Period yet, so no real Period reaches funded. Only tests and the
-- local seed put one there, with SQL. When the charges exist, the charge fills funded
-- and creator_had_rfc and then calls validate_period.

-- ---------------------------------------------------------------------------
-- What a Period pays when validated
-- ---------------------------------------------------------------------------

-- The one formula shared by validation and Objection resolution. For a video it is
-- the agreed pay when its Deliverable is valid and 0 when it is not; for a week it
-- spreads the agreed pay over every Deliverable of the Period, counting only valid
-- ones. A bonus has no amount yet.
CREATE FUNCTION public.validated_pay_for(checked_period_id uuid) RETURNS bigint
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT CASE
             WHEN p.period_kind = 'bonus' THEN NULL::bigint
             WHEN count(d.id) = 0 THEN 0::bigint
             ELSE round(p.agreed_pay_cents::numeric
                        * count(d.id) FILTER (WHERE d.validation = 'valid' AND d.status <> 'excused')
                        / count(d.id))::bigint
           END
      FROM public.periods p
      LEFT JOIN public.deliverables d ON d.period_id = p.id
     WHERE p.id = checked_period_id
     GROUP BY p.id
$$;

COMMENT ON FUNCTION public.validated_pay_for(uuid) IS
    'Pago validado de un Periodo según sus Entregas: el pactado por la proporción de Entregas válidas sobre todas las del Periodo. Un video paga el pactado si su Entrega es válida y 0 si no; una semana reparte el pactado entre todas sus Entregas y deja fuera de lo válido las excused. Nulo en un bono.';

COMMENT ON COLUMN periods.validated_pay_cents IS
    'Se llena al validar. Al resolver una Objeción a favor de la Marca en un video o una semana se recalcula en la misma transacción y se emite una Liquidación nueva. En un bono queda nulo porque todavía no se registran vistas.';
COMMENT ON COLUMN deliverables.validation IS
    'Se llena al validar. En UGC clásico queda valid al aprobarse; una Objeción resuelta a favor de la Marca la pasa a invalid. En Canvas la pone la plataforma al validar la semana: valid si la Publicación cayó dentro de la semana, invalid si no llegó o se publicó después.';
COMMENT ON COLUMN deliverables.invalid_reason IS
    'Motivo por el que la Entrega quedó inválida: el reason_code de una Objeción resuelta a favor de la Marca, o not_published o published_late cuando la semana se validó y la Entrega no llegó a tiempo.';

-- ---------------------------------------------------------------------------
-- Validate a Period
-- ---------------------------------------------------------------------------

-- Validates one funded video or week Period, fills its validated fields and issues
-- its settlement, or returns why it could not. Locks the Period first and then its
-- Deliverables, the same order as the other writers, so it cannot deadlock and never
-- marks a Deliverable missed while record_deliverable_publication accepts one. Only
-- the server runs it (service_role). outcome: saved, not_found, already_validated,
-- not_funded, not_ready or not_supported.
CREATE FUNCTION public.validate_period(validated_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    period public.periods;
    checked_at timestamptz := now();
    pay bigint;
BEGIN
    SELECT p.* INTO period FROM public.periods p WHERE p.id = validated_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    END IF;
    IF period.period_kind = 'bonus' THEN
        RETURN QUERY SELECT 'not_supported';
        RETURN;
    END IF;
    IF period.status IN ('validated', 'objected', 'settled') THEN
        RETURN QUERY SELECT 'already_validated';
        RETURN;
    END IF;
    IF period.status <> 'funded' THEN
        RETURN QUERY SELECT 'not_funded';
        RETURN;
    END IF;

    -- Lock in sequence order so two calls agree and a concurrent Publication blocks here.
    PERFORM d.id FROM public.deliverables d
     WHERE d.period_id = period.id
     ORDER BY d.sequence, d.id
       FOR UPDATE;

    IF period.period_kind = 'video' THEN
        IF NOT EXISTS (
            SELECT 1 FROM public.deliverables d
             WHERE d.period_id = period.id AND d.status = 'approved' AND d.validation = 'valid')
           OR EXISTS (
            SELECT 1 FROM public.deliverables d
             WHERE d.period_id = period.id
               AND (d.status <> 'approved' OR d.validation IS DISTINCT FROM 'valid')) THEN
            RETURN QUERY SELECT 'not_ready';
            RETURN;
        END IF;
    ELSE
        -- The week ends when its last business day is over.
        IF public.business_date(checked_at) <= period.ends_on THEN
            RETURN QUERY SELECT 'not_ready';
            RETURN;
        END IF;
        -- A Publication inside the week counts even if it arrived after due_at. The
        -- rest become missed and invalid; excused stays as it is and pays nothing here.
        UPDATE public.deliverables d
           SET status = CASE WHEN w.on_time THEN d.status ELSE 'missed' END,
               validation = CASE WHEN w.on_time THEN 'valid' ELSE 'invalid' END,
               validated_by = NULL,
               invalid_reason = CASE WHEN w.on_time THEN NULL
                                     WHEN w.published THEN 'published_late'
                                     ELSE 'not_published' END,
               updated_at = checked_at
          FROM (SELECT x.id, u.id IS NOT NULL AS published,
                       coalesce(x.status = 'submitted'
                                AND public.business_date(u.published_at) <= period.ends_on, false) AS on_time
                  FROM public.deliverables x
                  LEFT JOIN public.publications u ON u.deliverable_id = x.id
                 WHERE x.period_id = period.id AND x.status <> 'excused') w
         WHERE d.id = w.id;
    END IF;

    pay := public.validated_pay_for(period.id);
    UPDATE public.periods p
       SET status = 'validated', validated_at = checked_at, validated_pay_cents = pay,
           objection_deadline = checked_at + interval '48 hours', updated_at = checked_at
     WHERE p.id = period.id;
    PERFORM public.issue_settlement(period.id);
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.validate_period(uuid) IS
    'Valida un Periodo funded de video o de semana: lo deja validated, llena validated_at, validated_pay_cents y objection_deadline (48 horas después) y emite su Liquidación. Un video necesita su Entrega approved y valid; una semana, que ya haya pasado y sus Publicaciones registradas. No hace nada con un bono.';

-- ---------------------------------------------------------------------------
-- Validate every ended week
-- ---------------------------------------------------------------------------

-- What a scheduled task would call. Nothing calls it yet: there is no schedule or
-- route. Each Period runs in its own block: one broken Period does not stop the rest
-- and leaves a WARNING with its id and error in the server log. Rows locked by another
-- run are skipped. Returns how many it validated and how many failed, so that the
-- caller can raise an alarm. Only the server runs it.
CREATE FUNCTION public.validate_ended_weeks()
RETURNS TABLE (validated int, failed int)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    checked_id uuid;
    result text;
BEGIN
    validated := 0;
    failed := 0;
    FOR checked_id IN
        SELECT p.id
          FROM public.periods p
         WHERE p.period_kind = 'week'
           AND p.status = 'funded'
           AND public.business_date(now()) > p.ends_on
         ORDER BY p.id
           FOR UPDATE SKIP LOCKED
    LOOP
        BEGIN
            SELECT v.outcome INTO STRICT result FROM public.validate_period(checked_id) v;
            IF result = 'saved' THEN
                validated := validated + 1;
            END IF;
        EXCEPTION WHEN OTHERS THEN
            failed := failed + 1;
            RAISE WARNING 'validate_ended_weeks: Period % could not be validated: %', checked_id, SQLERRM;
        END;
    END LOOP;
    RETURN NEXT;
END
$$;

COMMENT ON FUNCTION public.validate_ended_weeks() IS
    'Valida todas las semanas funded cuyo último día ya pasó, una por una, y devuelve cuántas validó y cuántas fallaron. Omite las que otra ejecución tiene bloqueadas y deja un WARNING por cada fallo. Todavía nada la llama: no hay tarea programada ni ruta.';

-- ---------------------------------------------------------------------------
-- Approving a video validates its funded Period
-- ---------------------------------------------------------------------------

-- The latest body of decide_deliverable_version, now locking the Period before the
-- Deliverable and Version (the same order as raise_objection and resolve_objection)
-- and validating its Period after an approval. A Period that is not funded stays as
-- it is; the future charge calls validate_period after marking it funded.
CREATE OR REPLACE FUNCTION public.decide_deliverable_version(decided_id uuid, decider_id text, version_decision text,
                                                 version_comment text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    deliverable public.deliverables;
    version public.deliverable_versions;
    contract public.contracts;
    max_rounds int;
    found_deliverable_id uuid;
    found_period_id uuid;
BEGIN
    IF version_decision NOT IN ('approved', 'changes_requested') THEN
        RAISE EXCEPTION 'Invalid decision: %', version_decision;
    END IF;
    -- Find the rows without locking, then lock Period, Deliverable and Version in that order.
    SELECT d.id, d.period_id INTO found_deliverable_id, found_period_id
      FROM public.deliverable_versions v
      JOIN public.deliverables d ON d.id = v.deliverable_id
     WHERE v.id = decided_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    END IF;
    PERFORM p.id FROM public.periods p WHERE p.id = found_period_id FOR UPDATE;
    SELECT d.* INTO deliverable FROM public.deliverables d WHERE d.id = found_deliverable_id FOR UPDATE;
    SELECT v.* INTO version FROM public.deliverable_versions v WHERE v.id = decided_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    END IF;
    IF version.decision IS NOT NULL THEN
        RETURN QUERY SELECT 'already_decided';
        RETURN;
    END IF;
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = deliverable.contract_id;
    IF contract.kind <> 'classic' OR contract.status NOT IN ('active', 'paused')
       OR deliverable.status <> 'submitted'
       OR version.round IS DISTINCT FROM (
           SELECT max(v.round) FROM public.deliverable_versions v WHERE v.deliverable_id = deliverable.id) THEN
        RETURN QUERY SELECT 'not_waiting';
        RETURN;
    END IF;
    IF version_decision = 'changes_requested' THEN
        SELECT t.max_revision_rounds INTO STRICT max_rounds
          FROM public.contract_classic_terms t WHERE t.contract_id = contract.id;
        IF version.round >= max_rounds THEN
            RETURN QUERY SELECT 'no_rounds';
            RETURN;
        END IF;
    END IF;

    UPDATE public.deliverable_versions v
       SET decision = version_decision, decision_comment = version_comment,
           decided_by = decider_id, decided_at = now()
     WHERE v.id = decided_id;
    IF version_decision = 'approved' THEN
        UPDATE public.deliverables d
           SET status = 'approved', validation = 'valid', validated_by = decider_id, updated_at = now()
         WHERE d.id = deliverable.id;
        PERFORM public.validate_period(deliverable.period_id);
    ELSE
        UPDATE public.deliverables d
           SET status = 'changes_requested', updated_at = now()
         WHERE d.id = deliverable.id;
    END IF;
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.decide_deliverable_version(uuid, text, text, text) IS
    'Escribe la decisión de una Versión una sola vez, mueve su Entrega a approved o changes_requested y, si se aprueba, valida en la misma transacción el Periodo si está funded.';

-- ---------------------------------------------------------------------------
-- Resolving an Objection recalculates and replaces the settlement
-- ---------------------------------------------------------------------------

-- The latest body of resolve_objection. If the Brand wins in a video or week, it
-- recalculates validated_pay_cents with validated_pay_for and issues a new settlement
-- through issue_settlement; the deadline stays. A bonus keeps validated_pay_cents null
-- because no views are recorded yet. A rejection changes no amount and issues nothing.
-- Only the server runs it (service_role).
CREATE OR REPLACE FUNCTION public.resolve_objection(
    resolved_id uuid, admin_id text, decisions jsonb, note text,
    client_ip inet, client_agent text, call_id text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    period public.periods;
    objection public.objections;
    result text;
    new_pay bigint;
BEGIN
    -- Lock the Period first, as raise_objection and decide_deliverable_version do.
    SELECT p.* INTO period FROM public.periods p
     WHERE p.id = (SELECT o.period_id FROM public.objections o WHERE o.id = resolved_id)
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    END IF;
    SELECT o.* INTO STRICT objection FROM public.objections o WHERE o.id = resolved_id FOR UPDATE;
    IF objection.status <> 'open' THEN
        RETURN QUERY SELECT 'already_resolved';
        RETURN;
    END IF;
    IF period.status <> 'objected' THEN
        RAISE EXCEPTION 'Objection % is open but its period is %', objection.id, period.status;
    END IF;
    -- One decision per objected Deliverable: no fewer, no stranger, no repeat.
    IF EXISTS (
        SELECT 1
          FROM (SELECT x.deliverable_id FROM public.objection_deliverables x WHERE x.objection_id = objection.id) o
          FULL JOIN (SELECT j.deliverable_id, count(j.upheld) AS decided
                       FROM jsonb_to_recordset(decisions) AS j(deliverable_id uuid, upheld boolean)
                      GROUP BY j.deliverable_id) d ON d.deliverable_id = o.deliverable_id
         WHERE o.deliverable_id IS NULL OR d.decided IS DISTINCT FROM 1) THEN
        RETURN QUERY SELECT 'invalid_deliverables';
        RETURN;
    END IF;

    UPDATE public.objection_deliverables x
       SET upheld = j.upheld, updated_at = now()
      FROM jsonb_to_recordset(decisions) AS j(deliverable_id uuid, upheld boolean)
     WHERE x.objection_id = objection.id AND x.deliverable_id = j.deliverable_id;
    SELECT CASE WHEN bool_or(x.upheld) THEN 'upheld' ELSE 'rejected' END INTO result
      FROM public.objection_deliverables x WHERE x.objection_id = objection.id;
    UPDATE public.objections o
       SET status = result, resolved_by = admin_id, resolved_at = now(), resolution_note = note, updated_at = now()
     WHERE o.id = objection.id;
    -- In a bonus the Deliverable stays valid: upheld says which views do not count.
    IF period.period_kind <> 'bonus' THEN
        UPDATE public.deliverables d
           SET validation = 'invalid', validated_by = admin_id, invalid_reason = objection.reason_code, updated_at = now()
          FROM public.objection_deliverables x
         WHERE x.objection_id = objection.id AND x.upheld AND d.id = x.deliverable_id;
    END IF;
    IF result = 'upheld' THEN
        IF period.period_kind = 'bonus' THEN
            UPDATE public.periods p
               SET status = 'validated', validated_pay_cents = NULL, updated_at = now()
             WHERE p.id = period.id;
        ELSE
            new_pay := public.validated_pay_for(period.id);
            UPDATE public.periods p
               SET status = 'validated', validated_pay_cents = new_pay, updated_at = now()
             WHERE p.id = period.id;
            PERFORM public.issue_settlement(period.id);
        END IF;
    ELSE
        UPDATE public.periods p
           SET status = 'validated', updated_at = now()
         WHERE p.id = period.id;
    END IF;
    INSERT INTO public.admin_audit_log
        (actor_user_id, action, target_type, target_id, before, after, reason, ip, user_agent, request_id)
    VALUES (admin_id, 'objection.resolved', 'objection', objection.id::text,
            jsonb_build_object('status', objection.status),
            jsonb_build_object('status', result, 'deliverables', (
                SELECT jsonb_object_agg(x.deliverable_id, x.upheld)
                  FROM public.objection_deliverables x WHERE x.objection_id = objection.id)),
            note, client_ip, client_agent, call_id);
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.resolve_objection(uuid, text, jsonb, text, inet, text, text) IS
    'Resuelve una Objeción una sola vez, devuelve su Periodo a validated y lo anota en admin_audit_log. Si la Marca gana en un video o una semana, recalcula validated_pay_cents y emite una Liquidación nueva; en un bono lo deja nulo.';

REVOKE EXECUTE ON FUNCTION public.validated_pay_for(uuid), public.validate_period(uuid),
    public.validate_ended_weeks(), public.decide_deliverable_version(uuid, text, text, text),
    public.resolve_objection(uuid, text, jsonb, text, inet, text, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validated_pay_for(uuid), public.validate_period(uuid),
    public.validate_ended_weeks(), public.decide_deliverable_version(uuid, text, text, text),
    public.resolve_objection(uuid, text, jsonb, text, inet, text, text)
    TO service_role;