-- Registrar la Publicación de una Entrega de Canvas.

-- ---------------------------------------------------------------------------
-- Registrar una Publicación
-- ---------------------------------------------------------------------------

-- Guarda la Publicación de una Entrega de Canvas y la deja submitted, o no guarda
-- nada. Bloquea la Entrega para que dos llamadas a la vez no registren dos, y la
-- cuenta social para que no se borre a la vez. Solo la ejecuta el servidor
-- (service_role), que ya comprobó quién llama. outcome: saved, not_found,
-- invalid_account, invalid_platform, invalid_published_at, already_published,
-- not_open o post_recorded; publication_id solo viene cuando saved.
CREATE FUNCTION public.record_deliverable_publication(
    recorded_id uuid, owner_id uuid, account_id uuid, post_platform text,
    post_url text, post_external_id text, posted_at timestamptz)
RETURNS TABLE (outcome text, publication_id uuid)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    deliverable public.deliverables;
    contract public.contracts;
    account public.social_accounts;
    new_id uuid;
BEGIN
    SELECT d.* INTO deliverable FROM public.deliverables d WHERE d.id = recorded_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found', NULL::uuid;
        RETURN;
    END IF;
    SELECT c.* INTO contract FROM public.contracts c WHERE c.id = deliverable.contract_id;
    IF contract.creator_id <> owner_id THEN
        RETURN QUERY SELECT 'not_found', NULL::uuid;
        RETURN;
    END IF;
    -- Aparta la cuenta para que no se borre mientras se guarda la Publicación.
    SELECT s.* INTO account FROM public.social_accounts s WHERE s.id = account_id FOR SHARE;
    IF NOT FOUND OR account.creator_id <> owner_id THEN
        RETURN QUERY SELECT 'invalid_account', NULL::uuid;
        RETURN;
    END IF;
    IF account.platform <> post_platform THEN
        RETURN QUERY SELECT 'invalid_platform', NULL::uuid;
        RETURN;
    END IF;
    IF posted_at > now() OR public.business_date(posted_at) < contract.starts_on THEN
        RETURN QUERY SELECT 'invalid_published_at', NULL::uuid;
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM public.publications p WHERE p.deliverable_id = deliverable.id) THEN
        RETURN QUERY SELECT 'already_published', NULL::uuid;
        RETURN;
    END IF;
    IF contract.kind <> 'canvas' OR contract.status <> 'active' OR deliverable.status <> 'pending' THEN
        RETURN QUERY SELECT 'not_open', NULL::uuid;
        RETURN;
    END IF;
    BEGIN
        INSERT INTO public.publications
            (deliverable_id, social_account_id, platform, url, external_post_id, published_at)
        VALUES (deliverable.id, account.id, post_platform, post_url, post_external_id, posted_at)
        RETURNING id INTO new_id;
    EXCEPTION WHEN unique_violation THEN
        -- El mismo video ya está registrado, aunque sea en otra Entrega.
        IF EXISTS (SELECT 1 FROM public.publications p WHERE p.deliverable_id = deliverable.id) THEN
            RETURN QUERY SELECT 'already_published', NULL::uuid;
        ELSE
            RETURN QUERY SELECT 'post_recorded', NULL::uuid;
        END IF;
        RETURN;
    END;
    UPDATE public.deliverables d SET status = 'submitted', updated_at = now()
     WHERE d.id = deliverable.id;
    RETURN QUERY SELECT 'saved', new_id;
END
$$;

COMMENT ON FUNCTION public.record_deliverable_publication(uuid, uuid, uuid, text, text, text, timestamptz) IS
    'Registra la Publicación de una Entrega de Canvas y la deja submitted, si la cuenta es de la Creadora, el enlace y la fecha son válidos, la Entrega está pendiente y el video no está en otra.';

REVOKE EXECUTE ON FUNCTION public.record_deliverable_publication(uuid, uuid, uuid, text, text, text, timestamptz)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_deliverable_publication(uuid, uuid, uuid, text, text, text, timestamptz)
    TO service_role;
