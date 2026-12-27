-- Guardar las respuestas del onboarding de Marca.
--
-- Una Marca terminó su onboarding cuando onboarding_step es nulo. Las que ya
-- existían cuando se agregó la columna quedaron en nulo sin haberlo hecho:
-- empiezan desde el primer paso. Ninguna pudo terminarlo antes de esto.

ALTER TABLE brands
    ALTER COLUMN onboarding_step SET DEFAULT 'goal',
    ADD COLUMN description text
        CONSTRAINT brands_description_max_500 CHECK (char_length(description) <= 500);
UPDATE brands SET onboarding_step = 'goal', updated_at = now()
 WHERE onboarding_step IS NULL AND status = 'onboarding';

COMMENT ON COLUMN brands.description IS
    'Qué es y qué vende la Marca. Se propone desde su liga en el onboarding y la Marca la confirma.';

GRANT SELECT (description) ON brands TO authenticated;

-- La Campaña que creó el onboarding tiene que ser de la misma Marca.
ALTER TABLE campaigns ADD CONSTRAINT campaigns_id_brand_id_key UNIQUE (id, brand_id);

CREATE TABLE brand_onboarding_answers (
    brand_id           uuid PRIMARY KEY REFERENCES brands (id),
    goal               text CHECK (goal IN ('paid_ads', 'own_channels', 'creator_posts', 'not_sure')),
    experience         text CHECK (experience IN ('none', 'some', 'regular')),
    target_age_ranges  text[]
                       CONSTRAINT brand_onboarding_answers_known_age_ranges
                       CHECK (cardinality(target_age_ranges) > 0
                              AND target_age_ranges <@ ARRAY['18_24', '25_34', '35_44', '45_54', '55_plus']),
    target_description text
                       CONSTRAINT brand_onboarding_answers_target_description_max_300
                       CHECK (char_length(target_description) <= 300),
    campaign_id        uuid,
    created_at         timestamptz NOT NULL DEFAULT now(),
    updated_at         timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT brand_onboarding_answers_own_campaign
        FOREIGN KEY (campaign_id, brand_id) REFERENCES campaigns (id, brand_id)
);

COMMENT ON TABLE brand_onboarding_answers IS
    'Lo que la Marca respondió en su onboarding. Una respuesta es nula mientras falta. Al terminar se conservan, pero ya no se editan.';
COMMENT ON COLUMN brand_onboarding_answers.goal IS
    'Dónde usará los videos.';
COMMENT ON COLUMN brand_onboarding_answers.experience IS
    'Si ya trabajó con Creadoras.';
COMMENT ON COLUMN brand_onboarding_answers.target_age_ranges IS
    'Edades de las personas a las que quiere vender.';
COMMENT ON COLUMN brand_onboarding_answers.target_description IS
    'A quién quiere vender, en sus palabras.';
COMMENT ON COLUMN brand_onboarding_answers.campaign_id IS
    'La primera Campaña, que el onboarding dejó en borrador. Nulo hasta terminar.';

ALTER TABLE brand_onboarding_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_onboarding_answers_read ON brand_onboarding_answers FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_brand_ids()));
CREATE POLICY can_use_app ON brand_onboarding_answers AS RESTRICTIVE FOR ALL TO authenticated
    USING ((SELECT private.can_use_app())) WITH CHECK ((SELECT private.can_use_app()));
GRANT SELECT ON brand_onboarding_answers TO authenticated;

-- Guarda las respuestas que llegan; una nula no cambia la que había. Solo la
-- ejecuta el servidor (service_role), que ya comprobó quién llama y validó cada
-- campo. outcome: saved, con todas las respuestas, u onboarding_finished.
CREATE FUNCTION public.set_brand_onboarding_answers(
    changed_brand_id uuid, new_goal text, new_experience text, new_target_age_ranges text[], new_target_description text)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    answers public.brand_onboarding_answers;
BEGIN
    -- Aparta la Marca: el onboarding no termina mientras se guarda.
    PERFORM 1 FROM public.brands b WHERE b.id = changed_brand_id AND b.onboarding_step IS NOT NULL FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'onboarding_finished', NULL::jsonb;
        RETURN;
    END IF;

    INSERT INTO public.brand_onboarding_answers AS a
           (brand_id, goal, experience, target_age_ranges, target_description)
    VALUES (changed_brand_id, new_goal, new_experience, new_target_age_ranges, new_target_description)
    ON CONFLICT (brand_id) DO UPDATE
       SET goal = COALESCE(EXCLUDED.goal, a.goal),
           experience = COALESCE(EXCLUDED.experience, a.experience),
           target_age_ranges = COALESCE(EXCLUDED.target_age_ranges, a.target_age_ranges),
           target_description = COALESCE(EXCLUDED.target_description, a.target_description),
           updated_at = now()
    RETURNING * INTO answers;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'goal', answers.goal, 'experience', answers.experience, 'target_age_ranges', answers.target_age_ranges,
        'target_description', answers.target_description, 'campaign_id', answers.campaign_id);
END
$$;

REVOKE EXECUTE ON FUNCTION public.set_brand_onboarding_answers(uuid, text, text, text[], text)
    FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.set_brand_onboarding_answers(uuid, text, text, text[], text) TO service_role;

-- La misma función de antes, que ahora también devuelve description.
CREATE OR REPLACE FUNCTION public.create_brand(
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
        'description', created.description, 'logo_file_key', created.logo_file_key,
        'country', created.country, 'charge_currency', created.charge_currency,
        'onboarding_step', created.onboarding_step, 'status', created.status);
END
$$;
