-- Leer la Tabla de tarifas vigente y crear la primera Campaña del onboarding.

-- La Tabla de tarifas vigente, con sus tarifas por Nivel y sus Servicios
-- adicionales. Sin filas si no hay ninguna vigente. Solo la ejecuta el servidor
-- (service_role).
CREATE FUNCTION public.current_rate_card()
RETURNS TABLE (id uuid, canvas_campaign_min_cents bigint, level_rates jsonb, add_ons jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT rc.id, rc.canvas_campaign_min_cents,
           (SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'level', r.level, 'contract_kind', r.contract_kind, 'standard_cents', r.standard_cents,
                       'brand_fee_rate', r.brand_fee_rate, 'fixed_fee_cents', r.fixed_fee_cents,
                       'fixed_fee_below_videos', r.fixed_fee_below_videos)), '[]')
              FROM public.rate_card_level_rates r WHERE r.rate_card_id = rc.id),
           (SELECT coalesce(jsonb_agg(jsonb_build_object('key', a.add_on_key, 'rate', a.rate)
                       ORDER BY a.add_on_key), '[]')
              FROM public.rate_card_add_ons a WHERE a.rate_card_id = rc.id)
      FROM public.rate_cards rc
     WHERE rc.valid_from <= public.business_date(now())
     ORDER BY rc.valid_from DESC, rc.version DESC
     LIMIT 1
$$;

-- Termina el onboarding: crea la Campaña en borrador, la guarda con las
-- respuestas y activa la Marca, todo junto o nada. Solo la ejecuta el servidor
-- (service_role), que ya comprobó quién llama, validó cada campo y calculó la
-- tarifa. outcome: saved, con la Campaña, u onboarding_finished.
CREATE FUNCTION public.build_first_campaign(
    built_brand_id uuid, account_id text, new_kind text, new_slots int, new_min_level text, new_add_on_keys text[],
    used_rate_card_id uuid, new_offered_amount_cents bigint, new_title text, new_brief text)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    created public.campaigns;
BEGIN
    -- Aparta la Marca: de dos llamadas a la vez, la segunda ya la encuentra terminada.
    PERFORM 1 FROM public.brands b WHERE b.id = built_brand_id AND b.onboarding_step IS NOT NULL FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'onboarding_finished', NULL::jsonb;
        RETURN;
    END IF;

    INSERT INTO public.campaigns (brand_id, created_by, kind, title, brief, min_level, visibility, slots,
                                  rate_card_id, offered_amount_cents)
    VALUES (built_brand_id, account_id, new_kind, new_title, new_brief, new_min_level, 'open', new_slots,
            used_rate_card_id, new_offered_amount_cents)
    RETURNING * INTO created;
    INSERT INTO public.campaign_add_ons (campaign_id, add_on_key)
    SELECT created.id, k FROM unnest(new_add_on_keys) AS k;

    UPDATE public.brand_onboarding_answers a
       SET campaign_id = created.id, updated_at = now()
     WHERE a.brand_id = built_brand_id;
    IF NOT FOUND THEN
        RAISE EXCEPTION 'The Brand has no onboarding answers.';
    END IF;
    -- Una Marca suspendida o cerrada termina su onboarding, pero no se reactiva.
    UPDATE public.brands b
       SET onboarding_step = NULL, updated_at = now(),
           status = CASE b.status WHEN 'onboarding' THEN 'active' ELSE b.status END
     WHERE b.id = built_brand_id;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'id', created.id, 'kind', created.kind, 'title', created.title, 'brief', created.brief,
        'min_level', created.min_level, 'visibility', created.visibility, 'status', created.status,
        'slots', created.slots, 'add_on_keys', new_add_on_keys, 'rate_card_id', created.rate_card_id,
        'offered_amount_cents', created.offered_amount_cents);
END
$$;

REVOKE EXECUTE ON FUNCTION public.current_rate_card(),
    public.build_first_campaign(uuid, text, text, int, text, text[], uuid, bigint, text, text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_rate_card(),
    public.build_first_campaign(uuid, text, text, int, text, text[], uuid, bigint, text, text) TO service_role;
