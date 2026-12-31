-- La Marca solo decide mientras el Contrato está active o paused: en uno cerrado, el
-- video ya no espera nada. Lo demás de la función no cambia.
CREATE OR REPLACE FUNCTION public.decide_deliverable_version(decided_id uuid, decider_id text, version_decision text,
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
    ELSE
        UPDATE public.deliverables d
           SET status = 'changes_requested', updated_at = now()
         WHERE d.id = deliverable.id;
    END IF;
    RETURN QUERY SELECT 'saved';
END
$$;
