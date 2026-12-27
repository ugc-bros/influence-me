-- Crear y editar la Marca.
--
-- El navegador deja de escribir en brands: se saltaba las validaciones de la
-- API. Leer la Marca no cambia.

DROP POLICY brands_update ON brands;
REVOKE UPDATE ON brands FROM authenticated;

-- También frena dos cambios a la vez que por separado son válidos.
ALTER TABLE brands ADD CONSTRAINT brands_currency_matches_country
    CHECK ((country = 'MX') = (charge_currency = 'MXN'));

INSERT INTO brand_permissions (key, description) VALUES
    ('brand.manage',       'Editar los datos de la Marca.'),
    ('tax_profile.manage', 'Leer y guardar los Datos fiscales de la Marca.');

INSERT INTO brand_role_permissions (role_id, permission_key)
SELECT r.id, p.key
  FROM brand_roles r
  JOIN brand_permissions p ON p.key IN ('brand.manage', 'tax_profile.manage')
 WHERE r.brand_id IS NULL AND r.key = 'owner';

-- Crea la Marca con su dueño, o nada. Solo la ejecuta el servidor
-- (service_role), que ya comprobó quién llama y validó cada campo. outcome:
-- saved, con la Marca, already_creator, already_brand_owner o
-- invalid_referral_code.
CREATE FUNCTION public.create_brand(
    account_id text, brand_name text, brand_country text, brand_currency text, used_referral_code text)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    referrer uuid;
    created  public.brands;
BEGIN
    -- Aparta al Usuario: dos altas a la vez no le dejan dos Marcas.
    PERFORM 1 FROM public.users u WHERE u.id = account_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.creators c WHERE c.user_id = account_id) THEN
        RETURN QUERY SELECT 'already_creator', NULL::jsonb;
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM public.brand_members m JOIN public.brand_roles r ON r.id = m.role_id
                WHERE m.user_id = account_id AND r.brand_id IS NULL AND r.key = 'owner') THEN
        RETURN QUERY SELECT 'already_brand_owner', NULL::jsonb;
        RETURN;
    END IF;
    IF used_referral_code IS NOT NULL THEN
        SELECT c.id INTO referrer
          FROM public.creators c JOIN public.users u ON u.id = c.user_id
         WHERE c.referral_code = used_referral_code AND u.status = 'active'
           AND c.status IN ('onboarding', 'in_review', 'active');
        IF referrer IS NULL THEN
            RETURN QUERY SELECT 'invalid_referral_code', NULL::jsonb;
            RETURN;
        END IF;
    END IF;

    INSERT INTO public.brands (name, country, charge_currency, referred_by_creator_id, onboarding_step)
    VALUES (brand_name, brand_country, brand_currency, referrer, 'goal')
    RETURNING * INTO created;
    INSERT INTO public.brand_members (brand_id, user_id, role_id)
    SELECT created.id, account_id, r.id FROM public.brand_roles r WHERE r.brand_id IS NULL AND r.key = 'owner';

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'id', created.id, 'name', created.name, 'website_url', created.website_url, 'category', created.category,
        'logo_file_key', created.logo_file_key, 'country', created.country, 'charge_currency', created.charge_currency,
        'onboarding_step', created.onboarding_step, 'status', created.status);
END
$$;

REVOKE EXECUTE ON FUNCTION public.create_brand(text, text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_brand(text, text, text, text, text) TO service_role;
