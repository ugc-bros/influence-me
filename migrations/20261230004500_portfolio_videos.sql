-- Videos del portafolio de la Creadora.
--
-- Solo las ejecuta el servidor (service_role), que ya comprobó quién llama y
-- validó cada campo. Apartan la fila de la Creadora para que dos llamadas a la
-- vez no pasen el límite de 24 videos ni repitan la posición al final.

-- outcome: saved, con el video como quedó; limit_reached; invalid_format_id; o
-- invalid_sector_id si el formato o el sector no existen o están inactivos.
CREATE FUNCTION public.create_portfolio_video(profile_id uuid, new_video jsonb)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    created public.portfolio_videos;
    next_position int;
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    IF NOT EXISTS (SELECT 1 FROM public.formats f
                    WHERE f.id = (new_video->>'format_id')::uuid AND f.is_active) THEN
        RETURN QUERY SELECT 'invalid_format_id', NULL::jsonb;
        RETURN;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM public.sectors s
                    WHERE s.id = (new_video->>'sector_id')::uuid AND s.is_active) THEN
        RETURN QUERY SELECT 'invalid_sector_id', NULL::jsonb;
        RETURN;
    END IF;
    IF (SELECT count(*) FROM public.portfolio_videos v WHERE v.creator_id = profile_id) >= 24 THEN
        RETURN QUERY SELECT 'limit_reached', NULL::jsonb;
        RETURN;
    END IF;
    SELECT coalesce(max(v.position), 0) + 1 INTO next_position
      FROM public.portfolio_videos v WHERE v.creator_id = profile_id;
    INSERT INTO public.portfolio_videos
           (creator_id, brand_name, product_name, format_id, sector_id, language,
            video_asset_id, source_url, verification, is_featured, position)
    VALUES (profile_id, new_video->>'brand_name', new_video->>'product_name',
            (new_video->>'format_id')::uuid, (new_video->>'sector_id')::uuid,
            new_video->>'language', new_video->>'video_asset_id', new_video->>'source_url',
            'declared', false, next_position)
    RETURNING * INTO created;
    RETURN QUERY SELECT 'saved', to_jsonb(created) - 'creator_id';
END
$$;

-- outcome: saved, con el video como quedó; not_found si no existe o es de otra
-- Creadora; no_media si quedaría sin archivo ni enlace; invalid_format_id o
-- invalid_sector_id si el nuevo valor no existe o está inactivo.
CREATE FUNCTION public.update_portfolio_video(profile_id uuid, video_id uuid, changes jsonb)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    edited public.portfolio_videos;
BEGIN
    SELECT * INTO edited FROM public.portfolio_videos v
     WHERE v.id = video_id AND v.creator_id = profile_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found', NULL::jsonb;
        RETURN;
    END IF;

    IF changes ? 'brand_name' THEN edited.brand_name := changes->>'brand_name'; END IF;
    IF changes ? 'product_name' THEN edited.product_name := changes->>'product_name'; END IF;
    IF changes ? 'format_id' THEN
        edited.format_id := (changes->>'format_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.formats f WHERE f.id = edited.format_id AND f.is_active) THEN
            RETURN QUERY SELECT 'invalid_format_id', NULL::jsonb;
            RETURN;
        END IF;
    END IF;
    IF changes ? 'sector_id' THEN
        edited.sector_id := (changes->>'sector_id')::uuid;
        IF NOT EXISTS (SELECT 1 FROM public.sectors s WHERE s.id = edited.sector_id AND s.is_active) THEN
            RETURN QUERY SELECT 'invalid_sector_id', NULL::jsonb;
            RETURN;
        END IF;
    END IF;
    IF changes ? 'language' THEN edited.language := changes->>'language'; END IF;
    IF changes ? 'video_asset_id' THEN edited.video_asset_id := changes->>'video_asset_id'; END IF;
    IF changes ? 'source_url' THEN edited.source_url := changes->>'source_url'; END IF;
    IF changes ? 'is_featured' THEN edited.is_featured := (changes->>'is_featured')::boolean; END IF;
    IF changes ? 'position' THEN edited.position := (changes->>'position')::int; END IF;

    IF edited.video_asset_id IS NULL AND edited.source_url IS NULL THEN
        RETURN QUERY SELECT 'no_media', NULL::jsonb;
        RETURN;
    END IF;

    UPDATE public.portfolio_videos v
       SET brand_name = edited.brand_name, product_name = edited.product_name,
           format_id = edited.format_id, sector_id = edited.sector_id, language = edited.language,
           video_asset_id = edited.video_asset_id, source_url = edited.source_url,
           is_featured = edited.is_featured, position = edited.position, updated_at = now()
     WHERE v.id = video_id
    RETURNING * INTO edited;
    RETURN QUERY SELECT 'saved', to_jsonb(edited) - 'creator_id';
END
$$;

REVOKE EXECUTE ON FUNCTION public.create_portfolio_video(uuid, jsonb),
    public.update_portfolio_video(uuid, uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_portfolio_video(uuid, jsonb),
    public.update_portfolio_video(uuid, uuid, jsonb) TO service_role;
