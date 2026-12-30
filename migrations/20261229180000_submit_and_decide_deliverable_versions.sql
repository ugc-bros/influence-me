-- Guardar las Versiones de una Entrega y la decisión de la Marca.

-- ---------------------------------------------------------------------------
-- Subir una Versión
-- ---------------------------------------------------------------------------

-- Agrega la siguiente Versión de una Entrega clásica y la deja submitted, o no
-- guarda nada. Bloquea la Entrega para que dos llamadas a la vez no elijan la
-- misma ronda. Solo la ejecuta el servidor (service_role), que ya comprobó quién
-- llama. outcome: saved, not_found, not_open o no_rounds; version_id solo viene
-- cuando saved.
CREATE FUNCTION public.submit_deliverable_version(submitted_id uuid, video_key text)
RETURNS TABLE (outcome text, version_id uuid)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    deliverable public.deliverables;
    contract public.contracts;
    max_rounds int;
    next_round int;
    new_id uuid;
BEGIN
    SELECT d.* INTO deliverable FROM public.deliverables d WHERE d.id = submitted_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found', NULL::uuid;
        RETURN;
    END IF;
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = deliverable.contract_id;
    IF contract.kind <> 'classic' OR contract.status <> 'active'
       OR deliverable.status NOT IN ('pending', 'changes_requested') THEN
        RETURN QUERY SELECT 'not_open', NULL::uuid;
        RETURN;
    END IF;

    SELECT t.max_revision_rounds INTO STRICT max_rounds
      FROM public.contract_classic_terms t WHERE t.contract_id = contract.id;
    SELECT coalesce(max(v.round) + 1, 0) INTO next_round
      FROM public.deliverable_versions v WHERE v.deliverable_id = deliverable.id;
    -- La ronda 0 es la original. Cada cambio pedido gasta una de las rondas del Contrato.
    IF next_round > 3
       OR (deliverable.status = 'pending' AND next_round <> 0)
       OR (deliverable.status = 'changes_requested' AND next_round > max_rounds) THEN
        RETURN QUERY SELECT 'no_rounds', NULL::uuid;
        RETURN;
    END IF;

    INSERT INTO public.deliverable_versions (deliverable_id, round, video_asset_id)
    VALUES (deliverable.id, next_round, video_key)
    RETURNING id INTO new_id;
    UPDATE public.deliverables d SET status = 'submitted', updated_at = now()
     WHERE d.id = deliverable.id;
    RETURN QUERY SELECT 'saved', new_id;
END
$$;

-- ---------------------------------------------------------------------------
-- Decidir una Versión
-- ---------------------------------------------------------------------------

-- Escribe la decisión de la Marca una sola vez y mueve la Entrega: approved la
-- valida y changes_requested espera otra Versión. Solo la ejecuta el servidor
-- (service_role), que ya comprobó quién llama. outcome: saved, not_found,
-- already_decided, not_waiting o no_rounds.
CREATE FUNCTION public.decide_deliverable_version(decided_id uuid, decider_id text, version_decision text,
                                                 version_comment text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    deliverable public.deliverables;
    version public.deliverable_versions;
    contract public.contracts;
    max_rounds int;
BEGIN
    IF version_decision NOT IN ('approved', 'changes_requested') THEN
        RAISE EXCEPTION 'Invalid decision: %', version_decision;
    END IF;
    -- Aparta la Entrega y luego la Versión, en el mismo orden que al subir una Versión.
    SELECT d.* INTO deliverable
      FROM public.deliverables d
      JOIN public.deliverable_versions v ON v.deliverable_id = d.id
     WHERE v.id = decided_id
       FOR UPDATE OF d;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    END IF;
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
    IF contract.kind <> 'classic' OR deliverable.status <> 'submitted'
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
    ELSE
        UPDATE public.deliverables d
           SET status = 'changes_requested', updated_at = now()
         WHERE d.id = deliverable.id;
    END IF;
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.submit_deliverable_version(uuid, text) IS
    'Agrega la siguiente Versión de una Entrega de UGC clásico y la deja submitted, si la Entrega espera un video y quedan rondas.';
COMMENT ON FUNCTION public.decide_deliverable_version(uuid, text, text, text) IS
    'Escribe la decisión de una Versión una sola vez y mueve su Entrega a approved o changes_requested.';

REVOKE EXECUTE ON FUNCTION public.submit_deliverable_version(uuid, text),
    public.decide_deliverable_version(uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_deliverable_version(uuid, text),
    public.decide_deliverable_version(uuid, text, text, text) TO service_role;
