-- Invitar Creadoras y responder Candidaturas.

-- Crea la Invitación de una Creadora a una Campaña publicada. Solo la ejecuta
-- el servidor (service_role), que ya comprobó quién llama. outcome: saved,
-- not_published, brand_not_active, subscription_not_current,
-- creator_not_found, below_min_level, exists o limit_reached.
CREATE FUNCTION public.invite_creator(invited_campaign_id uuid, invited_creator_id uuid, inviting_user_id text)
RETURNS TABLE (outcome text, candidacy_id uuid)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    brand public.brands;
    campaign public.campaigns;
    creator_level text;
    subscription_status text;
    daily_limit int;
    new_id uuid;
    levels CONSTANT text[] := ARRAY['bronze', 'silver', 'gold'];
BEGIN
    -- Aparta la Marca: dos Invitaciones a la vez no pasan juntas el límite.
    SELECT b.* INTO brand FROM public.brands b JOIN public.campaigns c ON c.brand_id = b.id
     WHERE c.id = invited_campaign_id FOR UPDATE OF b;
    SELECT * INTO campaign FROM public.campaigns c WHERE c.id = invited_campaign_id AND c.status = 'published';
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_published', NULL::uuid;
        RETURN;
    END IF;
    IF brand.status <> 'active' THEN
        RETURN QUERY SELECT 'brand_not_active', NULL::uuid;
        RETURN;
    END IF;

    -- La Suscripción que no ha terminado o, si no hay, la última.
    SELECT s.status, v.max_daily_invitations INTO subscription_status, daily_limit
      FROM public.subscriptions s JOIN public.plan_versions v ON v.id = s.plan_version_id
     WHERE s.brand_id = brand.id
     ORDER BY s.status = 'ended', s.created_at DESC
     LIMIT 1;
    IF NOT FOUND THEN
        -- Temporal: mientras no se pueda contratar un Plan, vale el límite del Basic.
        SELECT (p.version->>'max_daily_invitations')::int INTO STRICT daily_limit
          FROM public.current_plans() p WHERE p.key = 'basic';
    ELSIF subscription_status NOT IN ('trialing', 'active') THEN
        RETURN QUERY SELECT 'subscription_not_current', NULL::uuid;
        RETURN;
    END IF;

    -- Las mismas Creadoras que la Marca puede elegir en su lista.
    SELECT l.level INTO creator_level FROM public.listed_creators('', invited_creator_id) l;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'creator_not_found', NULL::uuid;
        RETURN;
    END IF;
    IF array_position(levels, creator_level) < array_position(levels, campaign.min_level) THEN
        RETURN QUERY SELECT 'below_min_level', NULL::uuid;
        RETURN;
    END IF;
    IF EXISTS (SELECT FROM public.candidacies k
                WHERE k.campaign_id = campaign.id AND k.creator_id = invited_creator_id) THEN
        RETURN QUERY SELECT 'exists', NULL::uuid;
        RETURN;
    END IF;

    -- Cuentan todas las Invitaciones del día de negocio, también las retiradas.
    IF daily_limit <= (
        SELECT count(*) FROM public.candidacies k JOIN public.campaigns c ON c.id = k.campaign_id
         WHERE c.brand_id = brand.id AND k.origin = 'invitation'
           AND public.business_date(k.created_at) = public.business_date(now())) THEN
        RETURN QUERY SELECT 'limit_reached', NULL::uuid;
        RETURN;
    END IF;

    -- La Creadora pudo postularse mientras tanto.
    INSERT INTO public.candidacies (campaign_id, creator_id, origin, status, initiated_by)
    VALUES (campaign.id, invited_creator_id, 'invitation', 'invited', inviting_user_id)
    ON CONFLICT (campaign_id, creator_id) DO NOTHING
    RETURNING id INTO new_id;
    IF new_id IS NULL THEN
        RETURN QUERY SELECT 'exists', NULL::uuid;
        RETURN;
    END IF;
    RETURN QUERY SELECT 'saved', new_id;
END
$$;

-- La Creadora responde una Invitación con su Precio, dentro de la banda de su
-- Nivel en la Tabla de tarifas de la Campaña. En medio tiempo no hay banda: el
-- Precio es la tarifa de medio tiempo del Nivel mínimo de la Campaña. Solo la
-- ejecuta el servidor (service_role), que ya comprobó quién llama. outcome:
-- saved, changed u out_of_band.
CREATE FUNCTION public.answer_invitation(answered_id uuid, amount bigint)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    invitation public.candidacies;
    lowest bigint;
    highest bigint;
BEGIN
    SELECT * INTO invitation FROM public.candidacies k
     WHERE k.id = answered_id AND k.status = 'invited' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'changed';
        RETURN;
    END IF;

    SELECT CASE WHEN c.half_time THEN r.half_time_cents ELSE r.band_min_cents END,
           CASE WHEN c.half_time THEN r.half_time_cents ELSE r.band_max_cents END
      INTO lowest, highest
      FROM public.campaigns c
      JOIN public.creators cr ON cr.id = invitation.creator_id
      JOIN public.rate_card_level_rates r
        ON r.rate_card_id = c.rate_card_id AND r.contract_kind = c.kind
       AND r.level = CASE WHEN c.half_time THEN c.min_level ELSE cr.level END
     WHERE c.id = invitation.campaign_id;
    -- Sin fila o sin límites no hay Precio que valga.
    IF amount BETWEEN lowest AND highest THEN
        UPDATE public.candidacies k
           SET status = 'pending', proposed_amount_cents = amount, responded_at = now(), updated_at = now()
         WHERE k.id = answered_id;
        RETURN QUERY SELECT 'saved';
    ELSE
        RETURN QUERY SELECT 'out_of_band';
    END IF;
END
$$;

-- Rechaza (declined) o retira (withdrawn) una Candidatura que espera respuesta,
-- si sigue en el estado que vio quien llama: de dos respuestas a la vez queda
-- una. Solo la ejecuta el servidor (service_role), que ya comprobó a quién le
-- toca. outcome: saved o changed.
CREATE FUNCTION public.end_candidacy(ended_id uuid, seen_status text, new_status text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    UPDATE public.candidacies k
       SET status = new_status, updated_at = now(),
           responded_at = CASE WHEN new_status = 'declined' THEN now() ELSE k.responded_at END
     WHERE k.id = ended_id AND k.status = seen_status
       AND seen_status IN ('invited', 'pending') AND new_status IN ('declined', 'withdrawn');
    RETURN QUERY SELECT CASE WHEN FOUND THEN 'saved' ELSE 'changed' END;
END
$$;

-- Las Candidaturas de una Campaña con lo que la Marca ve de cada Creadora, la
-- más reciente primero. Solo la ejecuta el servidor (service_role), que ya
-- comprobó que quien llama es de la Marca: las políticas no le dejan leer
-- creators.
CREATE FUNCTION public.campaign_candidacies(listed_campaign_id uuid)
RETURNS TABLE (id uuid, campaign_id uuid, creator_id uuid, origin text, status text, proposed_amount_cents bigint,
               responded_at timestamptz, created_at timestamptz, updated_at timestamptz, creator jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT k.id, k.campaign_id, k.creator_id, k.origin, k.status, k.proposed_amount_cents,
           k.responded_at, k.created_at, k.updated_at,
           jsonb_build_object('id', c.id, 'username', c.username, 'display_name', c.display_name, 'level', c.level)
      FROM public.candidacies k JOIN public.creators c ON c.id = k.creator_id
     WHERE k.campaign_id = listed_campaign_id
     ORDER BY k.created_at DESC, k.id
$$;

REVOKE EXECUTE ON FUNCTION public.invite_creator(uuid, uuid, text), public.answer_invitation(uuid, bigint),
    public.end_candidacy(uuid, text, text), public.campaign_candidacies(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.invite_creator(uuid, uuid, text), public.answer_invitation(uuid, bigint),
    public.end_candidacy(uuid, text, text), public.campaign_candidacies(uuid) TO service_role;
