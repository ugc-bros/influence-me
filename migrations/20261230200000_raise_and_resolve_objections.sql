-- Objetar un Periodo validado y resolver la Objeción.
--
-- Todavía nada pasa un Periodo a validated: eso llega con el cobro. Hasta
-- entonces raise_objection responde not_validated a cualquier Periodo real.

-- ---------------------------------------------------------------------------
-- Una sola Objeción por Periodo, con un motivo del Contrato
-- ---------------------------------------------------------------------------

DROP INDEX objections_period_id_idx;
ALTER TABLE objections
    ADD CONSTRAINT objections_period_id_key UNIQUE (period_id),
    ADD CONSTRAINT objections_reason_code_check CHECK (reason_code IN
        ('brief_not_met', 'late', 'add_on_missing', 'post_removed', 'invalid_views'));

COMMENT ON COLUMN objections.reason_code IS
    'Motivo del Contrato; "no me gustó" no existe como opción. Cuáles admite cada tipo de Periodo lo revisa raise_objection.';
COMMENT ON COLUMN periods.validated_pay_cents IS
    'Se llena al validar. Vuelve a nulo cuando una Objeción se resuelve a favor de la Marca: hay que recalcularlo antes de liberar o cobrar el Periodo.';

-- ---------------------------------------------------------------------------
-- Quién puede resolver
-- ---------------------------------------------------------------------------

INSERT INTO staff_role_permissions (role_id, permission_key)
SELECT id, 'objection.resolve' FROM staff_roles WHERE key IN ('support', 'superadmin')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- Objetar
-- ---------------------------------------------------------------------------

-- Guarda la Objeción con sus Entregas y pasa el Periodo a objected, o no guarda
-- nada. Bloquea el Periodo para que dos llamadas a la vez creen una sola. Solo la
-- ejecuta el servidor (service_role), que ya comprobó que quien llama es de la
-- Marca. outcome: saved, not_found, already_objected, not_validated,
-- window_closed, invalid_reason o invalid_deliverables; objection_id solo viene
-- cuando saved.
CREATE FUNCTION public.raise_objection(
    objected_id uuid, raiser_id text, objection_reason text, objection_description text, delivery_ids uuid[])
RETURNS TABLE (outcome text, objection_id uuid)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    period public.periods;
    new_id uuid;
BEGIN
    SELECT p.* INTO period FROM public.periods p WHERE p.id = objected_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found', NULL::uuid;
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM public.objections o WHERE o.period_id = period.id) THEN
        RETURN QUERY SELECT 'already_objected', NULL::uuid;
        RETURN;
    END IF;
    IF period.status <> 'validated' THEN
        RETURN QUERY SELECT 'not_validated', NULL::uuid;
        RETURN;
    END IF;
    -- clock_timestamp y no now(): el plazo pudo vencer mientras esperaba el bloqueo.
    IF period.objection_deadline IS NULL OR clock_timestamp() >= period.objection_deadline THEN
        RETURN QUERY SELECT 'window_closed', NULL::uuid;
        RETURN;
    END IF;
    IF NOT coalesce(objection_reason = ANY (CASE period.period_kind
           WHEN 'video' THEN ARRAY['brief_not_met', 'late', 'add_on_missing']
           WHEN 'week' THEN ARRAY['brief_not_met', 'late', 'add_on_missing', 'post_removed']
           WHEN 'bonus' THEN ARRAY['post_removed', 'invalid_views'] END), false) THEN
        RETURN QUERY SELECT 'invalid_reason', NULL::uuid;
        RETURN;
    END IF;
    -- Solo Entregas válidas y sin repetir. Las de un bonus no son suyas, sino de las
    -- semanas del mismo Contrato: ahí se objeta su Publicación.
    IF coalesce(cardinality(delivery_ids), 0) = 0 OR cardinality(delivery_ids) <> (
        SELECT count(*) FROM public.deliverables d
         WHERE d.id = ANY (delivery_ids) AND d.validation = 'valid'
           AND CASE WHEN period.period_kind = 'bonus'
                    THEN d.contract_id = period.contract_id
                         AND EXISTS (SELECT 1 FROM public.publications u WHERE u.deliverable_id = d.id)
                    ELSE d.period_id = period.id END) THEN
        RETURN QUERY SELECT 'invalid_deliverables', NULL::uuid;
        RETURN;
    END IF;

    INSERT INTO public.objections (period_id, raised_by, reason_code, description)
    VALUES (period.id, raiser_id, objection_reason, objection_description)
    RETURNING id INTO new_id;
    INSERT INTO public.objection_deliverables (objection_id, deliverable_id)
    SELECT new_id, unnest(delivery_ids);
    UPDATE public.periods p SET status = 'objected', updated_at = now() WHERE p.id = period.id;
    RETURN QUERY SELECT 'saved', new_id;
END
$$;

-- ---------------------------------------------------------------------------
-- Resolver
-- ---------------------------------------------------------------------------

-- Escribe el resultado de cada Entrega objetada, devuelve el Periodo a validated
-- con el mismo plazo y lo anota en la bitácora, o no guarda nada. decisions es
-- [{"deliverable_id", "upheld"}], una por cada Entrega objetada. No calcula dinero:
-- si la Marca gana algo, validated_pay_cents queda en nulo hasta que se recalcule.
-- Solo la ejecuta el servidor (service_role), que ya comprobó el permiso
-- objection.resolve y la identificación reciente. outcome: saved, not_found,
-- already_resolved o invalid_deliverables.
CREATE FUNCTION public.resolve_objection(
    resolved_id uuid, admin_id text, decisions jsonb, note text,
    client_ip inet, client_agent text, call_id text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    period public.periods;
    objection public.objections;
    result text;
BEGIN
    -- Aparta primero el Periodo, como al objetar.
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
    -- Una decisión por cada Entrega objetada: ni una de menos, ni una ajena o repetida.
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
    -- En un bonus la Entrega sigue válida: upheld dice qué vistas no cuentan.
    IF period.period_kind <> 'bonus' THEN
        UPDATE public.deliverables d
           SET validation = 'invalid', validated_by = admin_id, invalid_reason = objection.reason_code, updated_at = now()
          FROM public.objection_deliverables x
         WHERE x.objection_id = objection.id AND x.upheld AND d.id = x.deliverable_id;
    END IF;
    UPDATE public.periods p
       SET status = 'validated', updated_at = now(),
           validated_pay_cents = CASE WHEN result = 'rejected' THEN p.validated_pay_cents END
     WHERE p.id = period.id;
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

COMMENT ON FUNCTION public.raise_objection(uuid, text, text, text, uuid[]) IS
    'Objeta un Periodo validado dentro de su plazo, una sola vez, y lo deja objected, si el motivo es de su tipo y las Entregas son suyas y válidas.';
COMMENT ON FUNCTION public.resolve_objection(uuid, text, jsonb, text, inet, text, text) IS
    'Resuelve una Objeción una sola vez, devuelve su Periodo a validated y lo anota en admin_audit_log. No calcula dinero.';

REVOKE EXECUTE ON FUNCTION public.raise_objection(uuid, text, text, text, uuid[]),
    public.resolve_objection(uuid, text, jsonb, text, inet, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.raise_objection(uuid, text, text, text, uuid[]),
    public.resolve_objection(uuid, text, jsonb, text, inet, text, text) TO service_role;
