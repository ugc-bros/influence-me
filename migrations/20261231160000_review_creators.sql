-- Enviar el perfil de la Creadora a revisión, y aprobarlo o rechazarlo.

-- ---------------------------------------------------------------------------
-- Datos nuevos y quién puede verificar
-- ---------------------------------------------------------------------------

ALTER TABLE creators ADD COLUMN submitted_at timestamptz;
COMMENT ON COLUMN creators.submitted_at IS
    'Cuándo envió su perfil a revisión por última vez. Ordena la cola del Admin.';

-- Va aquí y no en creators porque no es público.
ALTER TABLE creator_private_details ADD COLUMN review_note text;
COMMENT ON COLUMN creator_private_details.review_note IS
    'Por qué se rechazó su último envío a revisión; la Creadora la lee. Nula si nunca se rechazó o si ya se aprobó.';
COMMENT ON COLUMN creator_private_details.identity_verified_at IS
    'Cuándo quedó validada su identidad: cuando Stripe activó las transferencias de su Cuenta de pago sin datos pendientes. Es requisito para enviar su perfil a revisión. Desde entonces no cambian su nombre legal ni su fecha de nacimiento.';

INSERT INTO staff_role_permissions (role_id, permission_key)
SELECT id, 'creator.verify' FROM staff_roles WHERE key IN ('support', 'superadmin')
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- La identidad sale de la Cuenta de pago
-- ---------------------------------------------------------------------------

-- Si Stripe ya dio por buena la Cuenta de pago de la Creadora.
CREATE FUNCTION private.payout_account_verified(account public.creator_payout_accounts) RETURNS boolean
LANGUAGE sql IMMUTABLE SET search_path = '' AS $$
    SELECT account.details_submitted AND account.transfers_status = 'active'
       AND cardinality(account.requirements_currently_due) = 0
       AND cardinality(account.requirements_past_due) = 0
$$;
REVOKE EXECUTE ON FUNCTION private.payout_account_verified(public.creator_payout_accounts) FROM PUBLIC;

-- Aparta a la Creadora, como set_creator_private_details: si los datos privados
-- y la Cuenta de pago se guardan a la vez, el segundo ve al primero.
CREATE FUNCTION private.verify_creator_identity() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
    IF private.payout_account_verified(NEW) THEN
        PERFORM 1 FROM public.creators c WHERE c.id = NEW.creator_id FOR UPDATE;
        UPDATE public.creator_private_details d SET identity_verified_at = now(), updated_at = now()
         WHERE d.creator_id = NEW.creator_id AND d.identity_verified_at IS NULL;
    END IF;
    RETURN NULL;
END
$$;
REVOKE EXECUTE ON FUNCTION private.verify_creator_identity() FROM PUBLIC;

CREATE TRIGGER creator_payout_accounts_verify_identity
    AFTER INSERT OR UPDATE ON creator_payout_accounts
    FOR EACH ROW EXECUTE FUNCTION private.verify_creator_identity();
COMMENT ON TRIGGER creator_payout_accounts_verify_identity ON creator_payout_accounts IS
    'Marca validada la identidad de la Creadora cuando su Cuenta de pago queda activa y sin datos pendientes.';

UPDATE creator_private_details d SET identity_verified_at = now(), updated_at = now()
  FROM creator_payout_accounts a
 WHERE a.creator_id = d.creator_id AND d.identity_verified_at IS NULL AND private.payout_account_verified(a);

-- La misma función de antes. Ahora valida la identidad si la Cuenta de pago ya
-- estaba lista, y no cambia lo que Stripe validó. outcome: saved, underage,
-- invalid_birth_date o identity_verified.
CREATE OR REPLACE FUNCTION public.set_creator_private_details(
    profile_id uuid, first_name text, last_name text, born_on date, new_phone text, new_city text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    -- Con las fechas como AAAAMMDD, la resta entre 10000 son los años cumplidos.
    -- Quien nació un 29 de febrero los cumple el 1 de marzo si no es bisiesto.
    age int := to_char(public.business_date(now()), 'YYYYMMDD')::int - to_char(born_on, 'YYYYMMDD')::int;
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    IF age < 0 OR age > 1200000 THEN
        RETURN QUERY SELECT 'invalid_birth_date';
    ELSIF age < 180000 THEN
        RETURN QUERY SELECT 'underage';
    ELSIF EXISTS (
        SELECT FROM public.creator_private_details d
         WHERE d.creator_id = profile_id AND d.identity_verified_at IS NOT NULL
           AND (d.legal_first_name, d.legal_last_name, d.birth_date) IS DISTINCT FROM (first_name, last_name, born_on)) THEN
        RETURN QUERY SELECT 'identity_verified';
    ELSE
        INSERT INTO public.creator_private_details AS d
               (creator_id, legal_first_name, legal_last_name, birth_date, phone, city, identity_verified_at)
        VALUES (profile_id, first_name, last_name, born_on, new_phone, new_city,
                (SELECT now() FROM public.creator_payout_accounts a
                  WHERE a.creator_id = profile_id AND private.payout_account_verified(a)))
        ON CONFLICT (creator_id) DO UPDATE
           SET legal_first_name = EXCLUDED.legal_first_name, legal_last_name = EXCLUDED.legal_last_name,
               birth_date = EXCLUDED.birth_date, phone = EXCLUDED.phone, city = EXCLUDED.city, updated_at = now();
        RETURN QUERY SELECT 'saved';
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Video de prueba, envío y decisión
-- ---------------------------------------------------------------------------

-- Las tres funciones apartan a la Creadora: una decisión y un envío a la vez no
-- se pisan. Solo las ejecuta el servidor (service_role), que ya comprobó quién
-- llama.

-- Guarda o reemplaza un video de prueba, que queda sin evaluar. outcome: saved o
-- not_onboarding: mientras se revisa, el Admin decide sobre el video que vio.
CREATE FUNCTION public.save_creator_test_video(profile_id uuid, video_position int, video_key text)
RETURNS TABLE (outcome text, saved_position int, saved_at timestamptz)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id AND c.status = 'onboarding' FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_onboarding', NULL::int, NULL::timestamptz;
        RETURN;
    END IF;
    RETURN QUERY
        INSERT INTO public.creator_test_videos AS v (creator_id, position, video_asset_id)
        VALUES (profile_id, video_position, video_key)
        ON CONFLICT (creator_id, position) DO UPDATE
           SET video_asset_id = EXCLUDED.video_asset_id, reviewed_by = NULL, reviewed_at = NULL,
               review_note = NULL, updated_at = now()
        RETURNING 'saved', v.position, v.updated_at;
END
$$;

-- Pasa el perfil a in_review si está completo: todo lo que pide el onboarding
-- menos los Datos fiscales, la identidad validada y el video 1 o el certificado
-- de la academia. outcome: saved, not_onboarding, profile_incomplete,
-- identity_not_verified o test_video_missing.
CREATE FUNCTION public.submit_creator_for_review(profile_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    creator public.creators;
    details public.creator_private_details;
BEGIN
    SELECT * INTO STRICT creator FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    SELECT * INTO details FROM public.creator_private_details d WHERE d.creator_id = profile_id;
    IF creator.status <> 'onboarding' THEN
        RETURN QUERY SELECT 'not_onboarding';
    ELSIF details.creator_id IS NULL
       OR coalesce(creator.country, '') = '' OR (creator.country = 'MX' AND coalesce(creator.state, '') = '')
       OR coalesce(creator.tagline, '') = '' OR coalesce(creator.bio, '') = '' OR cardinality(creator.languages) = 0
       OR NOT EXISTS (SELECT FROM public.creator_niches cn JOIN public.niches n ON n.id = cn.niche_id AND n.is_active
                       WHERE cn.creator_id = profile_id)
       OR NOT EXISTS (SELECT FROM public.social_accounts s WHERE s.creator_id = profile_id)
       OR NOT EXISTS (SELECT FROM public.creator_onboarding_answers a
                       WHERE a.creator_id = profile_id AND a.goal IS NOT NULL AND a.plan IS NOT NULL) THEN
        RETURN QUERY SELECT 'profile_incomplete';
    ELSIF details.identity_verified_at IS NULL THEN
        RETURN QUERY SELECT 'identity_not_verified';
    ELSIF creator.academy_certified_at IS NULL AND NOT EXISTS (
        SELECT FROM public.creator_test_videos v WHERE v.creator_id = profile_id AND v.position = 1) THEN
        RETURN QUERY SELECT 'test_video_missing';
    ELSE
        UPDATE public.creators c SET status = 'in_review', submitted_at = now(), updated_at = now() WHERE c.id = profile_id;
        RETURN QUERY SELECT 'saved';
    END IF;
END
$$;

-- Aprueba (active, en Bronce) o rechaza (onboarding, con la nota que lee la
-- Creadora) un perfil en revisión, evalúa sus videos y lo anota en la bitácora.
-- Nadie decide sobre su propio perfil. outcome: saved, not_found, own_profile o
-- not_in_review.
CREATE FUNCTION public.review_creator(
    reviewed_id uuid, admin_id text, approved boolean, note text,
    client_ip inet, client_agent text, call_id text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    creator public.creators;
    new_status CONSTANT text := CASE WHEN approved THEN 'active' ELSE 'onboarding' END;
BEGIN
    SELECT * INTO creator FROM public.creators c WHERE c.id = reviewed_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'not_found';
        RETURN;
    ELSIF creator.user_id = admin_id THEN
        RETURN QUERY SELECT 'own_profile';
        RETURN;
    ELSIF creator.status <> 'in_review' THEN
        RETURN QUERY SELECT 'not_in_review';
        RETURN;
    END IF;

    UPDATE public.creators c
       SET status = new_status, level = CASE WHEN approved THEN 'bronze' ELSE c.level END, updated_at = now()
     WHERE c.id = reviewed_id;
    IF approved THEN
        INSERT INTO public.creator_level_changes (creator_id, to_level, reason, decided_by)
        VALUES (reviewed_id, 'bronze', 'initial', admin_id);
    END IF;
    UPDATE public.creator_private_details d
       SET review_note = CASE WHEN approved THEN NULL ELSE note END, updated_at = now()
     WHERE d.creator_id = reviewed_id;
    UPDATE public.creator_test_videos v
       SET reviewed_by = admin_id, reviewed_at = now(), review_note = note, updated_at = now()
     WHERE v.creator_id = reviewed_id;
    INSERT INTO public.admin_audit_log
        (actor_user_id, action, target_type, target_id, before, after, reason, ip, user_agent, request_id)
    VALUES (admin_id, CASE WHEN approved THEN 'creator.approved' ELSE 'creator.rejected' END, 'creator', reviewed_id::text,
            jsonb_build_object('status', creator.status), jsonb_build_object('status', new_status),
            note, client_ip, client_agent, call_id);
    RETURN QUERY SELECT 'saved';
END
$$;

COMMENT ON FUNCTION public.save_creator_test_video(uuid, int, text) IS
    'Guarda o reemplaza un video de prueba mientras la Creadora está en onboarding.';
COMMENT ON FUNCTION public.submit_creator_for_review(uuid) IS
    'Envía a revisión el perfil de una Creadora si cumple todos los requisitos.';
COMMENT ON FUNCTION public.review_creator(uuid, text, boolean, text, inet, text, text) IS
    'Aprueba o rechaza una sola vez un perfil en revisión y lo anota en admin_audit_log. Nadie decide sobre el suyo.';

REVOKE EXECUTE ON FUNCTION public.save_creator_test_video(uuid, int, text), public.submit_creator_for_review(uuid),
    public.review_creator(uuid, text, boolean, text, inet, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_creator_test_video(uuid, int, text), public.submit_creator_for_review(uuid),
    public.review_creator(uuid, text, boolean, text, inet, text, text) TO service_role;
-- set_creator_private_details corre como service_role.
GRANT USAGE ON SCHEMA private TO service_role;
GRANT EXECUTE ON FUNCTION private.payout_account_verified(public.creator_payout_accounts) TO service_role;

-- ---------------------------------------------------------------------------
-- Ya existe la Verificación: solo busca trabajo quien está active
-- ---------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION private.my_reachable_levels() RETURNS text[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT (ARRAY['bronze', 'silver', 'gold'])[:array_position(ARRAY['bronze', 'silver', 'gold'], c.level)]
      FROM public.creators c
     WHERE c.user_id = (SELECT auth.uid()) AND c.status = 'active'
$$;

-- La misma función de antes, con un outcome más: not_active.
CREATE OR REPLACE FUNCTION public.apply_to_campaign(applicant_id uuid, applied_id uuid, amount bigint)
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
    ELSIF applicant.status <> 'active' THEN
        outcome := 'not_active';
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

-- La misma función de antes, solo con las que están active.
CREATE OR REPLACE FUNCTION public.listed_creators(searched text, chosen uuid DEFAULT NULL)
RETURNS TABLE (id uuid, username text, display_name text, level text, niches jsonb, creator_code uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT c.id, c.username, c.display_name, c.level, n.niches, p.creator_code
      FROM public.creators c
      JOIN public.users u ON u.id = c.user_id AND u.status = 'active'
      JOIN public.profiles p ON p.id = c.user_id AND p.role = 'creator'
     CROSS JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object('id', x.id, 'key', x.key, 'name', x.name) ORDER BY x.key) AS niches
             FROM public.creator_niches cn
             JOIN public.niches x ON x.id = cn.niche_id AND x.is_active
            WHERE cn.creator_id = c.id) n
     WHERE c.status = 'active'
       AND c.tagline <> '' AND c.bio <> '' AND (c.state <> '' OR c.country <> 'MX') AND cardinality(c.languages) > 0
       AND n.niches IS NOT NULL
       AND (chosen IS NULL OR c.id = chosen)
       AND strpos(translate(lower(c.display_name || ' ' || c.username), 'áéíóúüñ', 'aeiouun'),
                  translate(lower(searched), 'áéíóúüñ', 'aeiouun')) > 0
     ORDER BY c.username
     LIMIT 50
$$;
