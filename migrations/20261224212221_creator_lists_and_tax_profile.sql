-- Lo que la Creadora guarda de una sola vez: nichos, cuentas sociales, datos
-- privados y Datos fiscales.
--
-- Solo las ejecuta el servidor (service_role), que ya comprobó quién llama y
-- validó cada campo. Cada función guarda todo o nada, y aparta la fila de la
-- Creadora para que dos cambios a la vez vayan uno después del otro.

-- outcome: saved o invalid, si un nicho no existe o está inactivo.
CREATE FUNCTION public.set_creator_niches(profile_id uuid, chosen uuid[])
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    IF EXISTS (SELECT unnest(chosen) EXCEPT SELECT n.id FROM public.niches n WHERE n.is_active) THEN
        RETURN QUERY SELECT 'invalid';
        RETURN;
    END IF;
    DELETE FROM public.creator_niches c WHERE c.creator_id = profile_id AND c.niche_id <> ALL (chosen);
    INSERT INTO public.creator_niches (creator_id, niche_id)
    SELECT profile_id, unnest(chosen)
    ON CONFLICT DO NOTHING;
    RETURN QUERY SELECT 'saved';
END
$$;

-- accounts es una lista de platform, handle y url, sin repetidas. La cuenta que
-- ya estaba conserva su id. outcome: saved, con las cuentas como quedaron, o
-- in_use, si quita una cuenta con Publicaciones.
CREATE FUNCTION public.set_creator_social_accounts(profile_id uuid, accounts jsonb)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    BEGIN
        DELETE FROM public.social_accounts s
         WHERE s.creator_id = profile_id
           AND NOT EXISTS (SELECT 1 FROM jsonb_to_recordset(accounts) AS w (platform text, handle text)
                            WHERE w.platform = s.platform AND w.handle = s.handle);
    EXCEPTION WHEN foreign_key_violation THEN
        RETURN QUERY SELECT 'in_use', NULL::jsonb;
        RETURN;
    END;
    -- La dirección de una cuenta conectada la comprobó la plataforma.
    UPDATE public.social_accounts s
       SET url = w.url, updated_at = now()
      FROM jsonb_to_recordset(accounts) AS w (platform text, handle text, url text)
     WHERE s.creator_id = profile_id AND s.platform = w.platform AND s.handle = w.handle
       AND s.verification = 'declared' AND s.url <> w.url;
    INSERT INTO public.social_accounts (creator_id, platform, handle, url, verification)
    SELECT profile_id, w.platform, w.handle, w.url, 'declared'
      FROM jsonb_to_recordset(accounts) AS w (platform text, handle text, url text)
     WHERE NOT EXISTS (SELECT 1 FROM public.social_accounts s
                        WHERE s.creator_id = profile_id AND s.platform = w.platform AND s.handle = w.handle);
    RETURN QUERY
        SELECT 'saved', COALESCE(jsonb_agg(jsonb_build_object(
                   'id', s.id, 'platform', s.platform, 'handle', s.handle, 'url', s.url,
                   'verification', s.verification)), '[]')
          FROM public.social_accounts s
         WHERE s.creator_id = profile_id;
END
$$;

-- outcome: saved, underage, o invalid_birth_date si la fecha es futura o de hace
-- más de 120 años. No toca identity_verified_at.
CREATE FUNCTION public.set_creator_private_details(
    profile_id uuid, first_name text, last_name text, born_on date, new_phone text, new_city text)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    -- Con las fechas como AAAAMMDD, la resta entre 10000 son los años cumplidos.
    -- Quien nació un 29 de febrero los cumple el 1 de marzo si no es bisiesto.
    age int := to_char(public.business_date(now()), 'YYYYMMDD')::int - to_char(born_on, 'YYYYMMDD')::int;
BEGIN
    IF age < 0 OR age > 1200000 THEN
        RETURN QUERY SELECT 'invalid_birth_date';
    ELSIF age < 180000 THEN
        RETURN QUERY SELECT 'underage';
    ELSE
        INSERT INTO public.creator_private_details AS d
               (creator_id, legal_first_name, legal_last_name, birth_date, phone, city)
        VALUES (profile_id, first_name, last_name, born_on, new_phone, new_city)
        ON CONFLICT (creator_id) DO UPDATE
           SET legal_first_name = EXCLUDED.legal_first_name, legal_last_name = EXCLUDED.legal_last_name,
               birth_date = EXCLUDED.birth_date, phone = EXCLUDED.phone, city = EXCLUDED.city, updated_at = now();
        RETURN QUERY SELECT 'saved';
    END IF;
END
$$;

-- Conserva la fecha del primer consentimiento. outcome: saved, con los datos como
-- quedaron, o rfc_taken. El error de la base repite el RFC, así que no sale de aquí.
CREATE FUNCTION public.set_creator_tax_profile(
    profile_id uuid, new_rfc text, new_curp text, new_legal_name text, new_tax_regime text, new_zip_code text)
RETURNS TABLE (outcome text, rfc text, curp text, legal_name text, tax_regime text, zip_code text, consented_at timestamptz)
LANGUAGE plpgsql SET search_path = '' AS $$
#variable_conflict use_column
BEGIN
    PERFORM 1 FROM public.creators c WHERE c.id = profile_id FOR UPDATE;
    BEGIN
        INSERT INTO public.creator_tax_profiles
               (creator_id, rfc, curp, legal_name, tax_regime, zip_code, consented_at)
        VALUES (profile_id, new_rfc, new_curp, new_legal_name, new_tax_regime, new_zip_code, now())
        ON CONFLICT (creator_id) DO UPDATE
           SET rfc = EXCLUDED.rfc, curp = EXCLUDED.curp, legal_name = EXCLUDED.legal_name,
               tax_regime = EXCLUDED.tax_regime, zip_code = EXCLUDED.zip_code, updated_at = now();
    EXCEPTION WHEN unique_violation THEN
        RETURN QUERY SELECT 'rfc_taken', NULL::text, NULL::text, NULL::text, NULL::text, NULL::text, NULL::timestamptz;
        RETURN;
    END;
    UPDATE public.creators c SET has_rfc = true, updated_at = now() WHERE c.id = profile_id;
    RETURN QUERY
        SELECT 'saved', t.rfc, t.curp, t.legal_name, t.tax_regime, t.zip_code, t.consented_at
          FROM public.creator_tax_profiles t
         WHERE t.creator_id = profile_id;
END
$$;

REVOKE EXECUTE ON FUNCTION public.set_creator_niches(uuid, uuid[]), public.set_creator_social_accounts(uuid, jsonb),
    public.set_creator_private_details(uuid, text, text, date, text, text),
    public.set_creator_tax_profile(uuid, text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_creator_niches(uuid, uuid[]), public.set_creator_social_accounts(uuid, jsonb),
    public.set_creator_private_details(uuid, text, text, date, text, text),
    public.set_creator_tax_profile(uuid, text, text, text, text, text) TO service_role;
