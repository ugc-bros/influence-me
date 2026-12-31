-- The Brand's Tax data: saved, and deleted atomically when the country changes.
--
-- Both functions lock the brands row with FOR UPDATE, so saving the Tax data and
-- changing the country at once never leaves data of another country.

CREATE FUNCTION public.set_brand_tax_profile(
    target_brand_id uuid,
    expect_mx boolean,
    new_rfc text,
    new_legal_name text,
    new_tax_regime text,
    new_zip_code text,
    new_cfdi_use text)
RETURNS TABLE (
    outcome text,
    country text,
    rfc text,
    legal_name text,
    tax_regime text,
    zip_code text,
    cfdi_use text)
LANGUAGE plpgsql SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
    current_country text;
BEGIN
    SELECT b.country INTO current_country
      FROM public.brands b
     WHERE b.id = target_brand_id
       FOR UPDATE;

    IF current_country IS NULL THEN
        RETURN QUERY SELECT 'brand_not_found', NULL::text, NULL::text, NULL::text, NULL::text, NULL::text, NULL::text;
        RETURN;
    END IF;

    IF (current_country = 'MX') <> expect_mx THEN
        RETURN QUERY SELECT 'country_changed', current_country, NULL::text, NULL::text, NULL::text, NULL::text, NULL::text;
        RETURN;
    END IF;

    INSERT INTO public.brand_tax_profiles
           (brand_id, rfc, legal_name, tax_regime, zip_code, cfdi_use)
    VALUES (target_brand_id, new_rfc, new_legal_name, new_tax_regime, new_zip_code, new_cfdi_use)
    ON CONFLICT (brand_id) DO UPDATE
       SET rfc        = EXCLUDED.rfc,
           legal_name = EXCLUDED.legal_name,
           tax_regime = EXCLUDED.tax_regime,
           zip_code   = EXCLUDED.zip_code,
           cfdi_use   = EXCLUDED.cfdi_use,
           updated_at = now();

    RETURN QUERY
        SELECT 'saved', current_country, t.rfc, t.legal_name, t.tax_regime, t.zip_code, t.cfdi_use
          FROM public.brand_tax_profiles t
         WHERE t.brand_id = target_brand_id;
END
$$;

-- Edits the Brand and, if it changes between Mexico and another country, deletes its
-- Tax data in the same transaction. Between two foreign countries it keeps them.
CREATE FUNCTION public.update_brand(target_brand_id uuid, changes jsonb)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    current_brand public.brands;
    updated       public.brands;
    violated      text;
BEGIN
    SELECT * INTO current_brand
      FROM public.brands b
     WHERE b.id = target_brand_id
       FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT 'brand_not_found', NULL::jsonb;
        RETURN;
    END IF;

    IF changes ? 'onboarding_step' AND current_brand.onboarding_step IS NULL THEN
        RETURN QUERY SELECT 'onboarding_finished', NULL::jsonb;
        RETURN;
    END IF;

    BEGIN
        UPDATE public.brands b
           SET name            = CASE WHEN changes ? 'name'            THEN changes->>'name'            ELSE b.name END,
               website_url     = CASE WHEN changes ? 'website_url'     THEN changes->>'website_url'     ELSE b.website_url END,
               category        = CASE WHEN changes ? 'category'        THEN changes->>'category'        ELSE b.category END,
               description     = CASE WHEN changes ? 'description'     THEN changes->>'description'     ELSE b.description END,
               logo_file_key   = CASE WHEN changes ? 'logo_file_key'   THEN changes->>'logo_file_key'   ELSE b.logo_file_key END,
               country         = CASE WHEN changes ? 'country'         THEN changes->>'country'         ELSE b.country END,
               charge_currency = CASE WHEN changes ? 'charge_currency' THEN changes->>'charge_currency' ELSE b.charge_currency END,
               onboarding_step = CASE WHEN changes ? 'onboarding_step' THEN changes->>'onboarding_step' ELSE b.onboarding_step END,
               updated_at      = now()
         WHERE b.id = target_brand_id
        RETURNING * INTO updated;
    EXCEPTION WHEN check_violation THEN
        GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
        IF violated = 'brands_currency_matches_country' THEN
            RETURN QUERY SELECT 'invalid_charge_currency', NULL::jsonb;
            RETURN;
        END IF;
        RAISE;
    END;

    IF (current_brand.country = 'MX') IS DISTINCT FROM (updated.country = 'MX') THEN
        DELETE FROM public.brand_tax_profiles WHERE brand_id = target_brand_id;
    END IF;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'id', updated.id, 'name', updated.name, 'website_url', updated.website_url,
        'category', updated.category, 'description', updated.description,
        'logo_file_key', updated.logo_file_key, 'country', updated.country,
        'charge_currency', updated.charge_currency, 'onboarding_step', updated.onboarding_step,
        'status', updated.status);
END
$$;

REVOKE EXECUTE ON FUNCTION public.set_brand_tax_profile(uuid, boolean, text, text, text, text, text),
    public.update_brand(uuid, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_brand_tax_profile(uuid, boolean, text, text, text, text, text),
    public.update_brand(uuid, jsonb) TO service_role;
