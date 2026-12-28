-- Ver Campañas abiertas y postularse.

-- Los Niveles mínimos que alcanza la Creadora que llama: el suyo y los de
-- abajo. Nulo si no es Creadora o está suspendida o dada de baja. Falta la
-- Verificación: cuando exista, solo deben buscar trabajo las que tengan
-- status = active.
CREATE FUNCTION private.my_reachable_levels() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (ARRAY['bronze', 'silver', 'gold'])[:array_position(ARRAY['bronze', 'silver', 'gold'], c.level)]
      FROM public.creators c
     WHERE c.user_id = (SELECT auth.uid()) AND c.status NOT IN ('suspended', 'banned')
$$;
REVOKE EXECUTE ON FUNCTION private.my_reachable_levels() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.my_reachable_levels() TO authenticated;

-- La Creadora también lee las Campañas abiertas cuyo Nivel mínimo alcanza.
ALTER POLICY campaigns_read ON campaigns
    USING (brand_id IN (SELECT private.my_brand_ids())
           OR (status <> 'draft' AND id IN (SELECT private.my_candidacy_campaign_ids()))
           OR (status = 'published' AND visibility = 'open'
               AND min_level = ANY ((SELECT private.my_reachable_levels())::text[])));

-- Postula a una Creadora a una Campaña abierta con su Precio. Solo la ejecuta
-- el servidor (service_role), que ya comprobó quién llama. La banda es la del
-- Nivel de la Creadora en la Tabla de tarifas de la Campaña. En medio tiempo no
-- hay banda: el Precio es la tarifa de medio tiempo del Nivel mínimo de la
-- Campaña, como en answer_invitation. outcome: saved, suspended, not_open,
-- level_not_met, out_of_band (con la banda) o exists.
CREATE FUNCTION public.apply_to_campaign(applicant_id uuid, applied_id uuid, amount bigint)
RETURNS TABLE (outcome text, saved_id uuid, band_min_cents bigint, band_max_cents bigint)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    levels CONSTANT text[] := ARRAY['bronze', 'silver', 'gold'];
    applicant public.creators;
    campaign public.campaigns;
    rates public.rate_card_level_rates;
BEGIN
    SELECT * INTO STRICT applicant FROM public.creators c WHERE c.id = applicant_id;
    -- Aparta la Campaña: no se cierra mientras entra la Postulación.
    SELECT * INTO campaign FROM public.campaigns c WHERE c.id = applied_id FOR SHARE;
    IF NOT FOUND OR campaign.status <> 'published' OR campaign.visibility <> 'open' THEN
        outcome := 'not_open';
    ELSIF applicant.status IN ('suspended', 'banned') THEN
        outcome := 'suspended';
    ELSIF array_position(levels, applicant.level) < array_position(levels, campaign.min_level) THEN
        outcome := 'level_not_met';
    ELSE
        SELECT * INTO STRICT rates FROM public.rate_card_level_rates r
         WHERE r.rate_card_id = campaign.rate_card_id AND r.contract_kind = campaign.kind
           AND r.level = CASE WHEN campaign.half_time THEN campaign.min_level ELSE applicant.level END;
        IF campaign.half_time THEN
            band_min_cents := rates.half_time_cents;
            band_max_cents := rates.half_time_cents;
        ELSE
            band_min_cents := rates.band_min_cents;
            -- shortcut: una Gold con precio verificado todavía no pasa de band_max_cents; quitar el tope cuando haya Contratos cerrados que contar.
            band_max_cents := rates.band_max_cents;
        END IF;
        IF band_min_cents IS NULL THEN
            RAISE EXCEPTION 'La Campaña % es de medio tiempo y su Nivel mínimo no lo tiene', applied_id;
        ELSIF amount IS NULL OR amount NOT BETWEEN band_min_cents AND band_max_cents THEN
            outcome := 'out_of_band';
        ELSE
            INSERT INTO public.candidacies (campaign_id, creator_id, origin, status, initiated_by,
                                            proposed_amount_cents)
            VALUES (applied_id, applicant_id, 'application', 'pending', applicant.user_id, amount)
            ON CONFLICT (campaign_id, creator_id) DO NOTHING
            RETURNING id INTO saved_id;
            outcome := CASE WHEN saved_id IS NULL THEN 'exists' ELSE 'saved' END;
        END IF;
    END IF;
    RETURN NEXT;
END
$$;

REVOKE EXECUTE ON FUNCTION public.apply_to_campaign(uuid, uuid, bigint) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.apply_to_campaign(uuid, uuid, bigint) TO service_role;
