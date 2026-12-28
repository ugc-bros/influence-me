-- Crear y editar Campañas en borrador.

-- Un borrador es solo de su Marca, aunque una Creadora ya tenga una Candidatura.
ALTER POLICY campaigns_read ON campaigns
    USING (brand_id IN (SELECT private.my_brand_ids())
           OR (status <> 'draft' AND id IN (SELECT private.my_candidacy_campaign_ids())));

-- La Tabla de tarifas vigente, ahora con su versión, su fecha y los límites de
-- cada Nivel. Sin filas si no hay ninguna vigente. Solo la ejecuta el servidor
-- (service_role).
DROP FUNCTION public.current_rate_card();
CREATE FUNCTION public.current_rate_card()
RETURNS TABLE (id uuid, version int, valid_from date, canvas_campaign_min_cents bigint, level_rates jsonb,
               add_ons jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT rc.id, rc.version, rc.valid_from, rc.canvas_campaign_min_cents,
           (SELECT coalesce(jsonb_agg(jsonb_build_object(
                       'level', r.level, 'contract_kind', r.contract_kind, 'standard_cents', r.standard_cents,
                       'band_min_cents', r.band_min_cents, 'band_max_cents', r.band_max_cents,
                       'floor_cents', r.floor_cents, 'half_time_cents', r.half_time_cents,
                       'brand_fee_rate', r.brand_fee_rate, 'fixed_fee_cents', r.fixed_fee_cents,
                       'fixed_fee_below_videos', r.fixed_fee_below_videos)
                       ORDER BY r.contract_kind DESC, r.standard_cents), '[]')
              FROM public.rate_card_level_rates r WHERE r.rate_card_id = rc.id),
           (SELECT coalesce(jsonb_agg(jsonb_build_object('key', a.add_on_key, 'rate', a.rate)
                       ORDER BY a.add_on_key), '[]')
              FROM public.rate_card_add_ons a WHERE a.rate_card_id = rc.id)
      FROM public.rate_cards rc
     WHERE rc.valid_from <= public.business_date(now())
     ORDER BY rc.valid_from DESC, rc.version DESC
     LIMIT 1
$$;

-- Crea la Campaña en borrador con sus Servicios adicionales, o nada. Solo la
-- ejecuta el servidor (service_role), que ya comprobó quién llama y validó cada
-- campo y la tarifa.
CREATE FUNCTION public.create_campaign(new_campaign jsonb, new_add_on_keys text[])
RETURNS TABLE (saved_id uuid)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    INSERT INTO public.campaigns (brand_id, created_by, kind, title, brief, requirements, min_level, visibility,
                                  slots, rate_card_id, half_time, offered_amount_cents, brand_bonus_cents)
    SELECT n.brand_id, n.created_by, n.kind, n.title, n.brief, n.requirements, n.min_level, n.visibility,
           n.slots, n.rate_card_id, n.half_time, n.offered_amount_cents, n.brand_bonus_cents
      FROM jsonb_populate_record(NULL::public.campaigns, new_campaign) AS n
    RETURNING campaigns.id INTO saved_id;
    INSERT INTO public.campaign_add_ons (campaign_id, add_on_key)
    SELECT saved_id, k FROM unnest(new_add_on_keys) AS k;
    RETURN NEXT;
END
$$;

-- Cambia un borrador: solo los campos que vienen en changes y, si no es nula,
-- la lista completa de Servicios adicionales. Ignora los campos que no se
-- editan, como status. Solo la ejecuta el servidor (service_role), que ya
-- comprobó quién llama y validó cada campo y la tarifa. outcome: saved o
-- not_draft.
CREATE FUNCTION public.update_draft_campaign(edited_id uuid, changes jsonb, new_add_on_keys text[])
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    edited public.campaigns;
BEGIN
    -- Aparta la Campaña: no se edita mientras otra llamada la publica.
    SELECT * INTO edited FROM public.campaigns c WHERE c.id = edited_id AND c.status = 'draft' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_draft';
        RETURN;
    END IF;

    edited := jsonb_populate_record(edited, changes);
    UPDATE public.campaigns c
       SET kind = edited.kind, title = edited.title, brief = edited.brief, requirements = edited.requirements,
           min_level = edited.min_level, visibility = edited.visibility, slots = edited.slots,
           rate_card_id = edited.rate_card_id, half_time = edited.half_time,
           offered_amount_cents = edited.offered_amount_cents, brand_bonus_cents = edited.brand_bonus_cents,
           updated_at = now()
     WHERE c.id = edited_id;
    IF new_add_on_keys IS NOT NULL THEN
        DELETE FROM public.campaign_add_ons a WHERE a.campaign_id = edited_id;
        INSERT INTO public.campaign_add_ons (campaign_id, add_on_key)
        SELECT edited_id, k FROM unnest(new_add_on_keys) AS k;
    END IF;
    RETURN QUERY SELECT 'saved';
END
$$;

REVOKE EXECUTE ON FUNCTION public.current_rate_card(), public.create_campaign(jsonb, text[]),
    public.update_draft_campaign(uuid, jsonb, text[]) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_rate_card(), public.create_campaign(jsonb, text[]),
    public.update_draft_campaign(uuid, jsonb, text[]) TO service_role;
