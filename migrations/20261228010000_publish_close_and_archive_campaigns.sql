-- Publicar, cerrar y archivar Campañas.

-- Publica un borrador. Solo la ejecuta el servidor (service_role), que ya
-- comprobó quién llama y revisó la tarifa, los Servicios adicionales y el
-- mínimo de Canvas del borrador que leyó (seen_updated_at) contra la Tabla de
-- tarifas used_rate_card_id. outcome: saved, brand_not_active,
-- subscription_not_current, not_draft, changed o limit_reached.
CREATE FUNCTION public.publish_campaign(published_id uuid, seen_updated_at timestamptz, used_rate_card_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    brand public.brands;
    draft public.campaigns;
    subscription_status text;
    open_limit int;
BEGIN
    -- Aparta la Marca: dos publicaciones a la vez no pasan juntas el límite.
    SELECT b.* INTO brand FROM public.brands b JOIN public.campaigns c ON c.brand_id = b.id
     WHERE c.id = published_id FOR UPDATE OF b;
    SELECT * INTO draft FROM public.campaigns c WHERE c.id = published_id AND c.status = 'draft' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_draft';
        RETURN;
    END IF;
    IF draft.updated_at <> seen_updated_at THEN
        RETURN QUERY SELECT 'changed';
        RETURN;
    END IF;
    IF brand.status <> 'active' THEN
        RETURN QUERY SELECT 'brand_not_active';
        RETURN;
    END IF;

    -- La Suscripción que no ha terminado o, si no hay, la última.
    SELECT s.status, v.max_open_campaigns INTO subscription_status, open_limit
      FROM public.subscriptions s JOIN public.plan_versions v ON v.id = s.plan_version_id
     WHERE s.brand_id = brand.id
     ORDER BY s.status = 'ended', s.created_at DESC
     LIMIT 1;
    IF NOT FOUND THEN
        -- Temporal: mientras no se pueda contratar un Plan, vale el límite del Basic.
        SELECT (p.version->>'max_open_campaigns')::int INTO STRICT open_limit
          FROM public.current_plans() p WHERE p.key = 'basic';
    ELSIF subscription_status NOT IN ('trialing', 'active') THEN
        RETURN QUERY SELECT 'subscription_not_current';
        RETURN;
    END IF;

    -- Un límite nulo es sin límite. Solo cuentan las Campañas abiertas.
    IF draft.visibility = 'open' AND open_limit <= (
        SELECT count(*) FROM public.campaigns c
         WHERE c.brand_id = brand.id AND c.visibility = 'open' AND c.status = 'published') THEN
        RETURN QUERY SELECT 'limit_reached';
        RETURN;
    END IF;

    UPDATE public.campaigns c
       SET status = 'published', rate_card_id = used_rate_card_id, updated_at = now()
     WHERE c.id = published_id;
    RETURN QUERY SELECT 'saved';
END
$$;

-- Cierra una Campaña publicada. No toca sus Candidaturas. Solo la ejecuta el
-- servidor (service_role), que ya comprobó quién llama. outcome: saved o
-- not_published.
CREATE FUNCTION public.close_campaign(closed_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE public.campaigns c SET status = 'closed', updated_at = now()
     WHERE c.id = closed_id AND c.status = 'published';
    RETURN QUERY SELECT CASE WHEN FOUND THEN 'saved' ELSE 'not_published' END;
END
$$;

-- Archiva un borrador o una Campaña cerrada, y vence las Candidaturas que aún
-- esperan respuesta. Solo la ejecuta el servidor (service_role), que ya
-- comprobó quién llama. outcome: saved o not_archivable.
CREATE FUNCTION public.archive_campaign(archived_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE public.campaigns c SET status = 'archived', updated_at = now()
     WHERE c.id = archived_id AND c.status IN ('draft', 'closed');
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_archivable';
        RETURN;
    END IF;
    UPDATE public.candidacies k SET status = 'expired', updated_at = now()
     WHERE k.campaign_id = archived_id AND k.status IN ('invited', 'pending');
    RETURN QUERY SELECT 'saved';
END
$$;

REVOKE EXECUTE ON FUNCTION public.publish_campaign(uuid, timestamptz, uuid), public.close_campaign(uuid),
    public.archive_campaign(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.publish_campaign(uuid, timestamptz, uuid), public.close_campaign(uuid),
    public.archive_campaign(uuid) TO service_role;
