-- Guardar todo lo que pide el onboarding de la Creadora: país, Facebook,
-- objetivo y el plan que le interesa.

ALTER TABLE creators
    ADD COLUMN country text
        CONSTRAINT creators_country_iso CHECK (country ~ '^[A-Z]{2}$');
-- Hasta ahora solo se podía elegir un estado de México.
UPDATE creators SET country = 'MX' WHERE state IS NOT NULL;

COMMENT ON COLUMN creators.country IS
    'País donde vive, con su código ISO 3166-1 alfa-2. state solo aplica en MX.';

ALTER TABLE social_accounts
    DROP CONSTRAINT social_accounts_platform_check,
    ADD CONSTRAINT social_accounts_platform_check
        CHECK (platform IN ('tiktok', 'instagram', 'youtube', 'facebook'));
COMMENT ON TABLE social_accounts IS
    'Cuentas de TikTok, Instagram, YouTube o Facebook de la Creadora.';

-- Va aparte de creators, que es el perfil público.
CREATE TABLE creator_onboarding_answers (
    creator_id  uuid PRIMARY KEY REFERENCES creators (id),
    goal        text CHECK (goal IN ('grow_personal', 'ugc_deals', 'multi_brand')),
    plan        text CHECK (plan IN ('starter', 'pro', 'studio')),
    plan_months int  CHECK (plan_months IN (1, 6, 12)),
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creator_onboarding_answers IS
    'Lo que la Creadora respondió en su onboarding y no es parte de su perfil público. Una respuesta es nula mientras falta.';
COMMENT ON COLUMN creator_onboarding_answers.goal IS
    'Para qué quiere usar la plataforma.';
COMMENT ON COLUMN creator_onboarding_answers.plan IS
    'El plan que le interesa. No es una suscripción: no cobra ni da acceso a nada.';
COMMENT ON COLUMN creator_onboarding_answers.plan_months IS
    'Cada cuántos meses preferiría pagarlo.';

ALTER TABLE creator_onboarding_answers ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_onboarding_answers_read ON creator_onboarding_answers FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
CREATE POLICY can_use_app ON creator_onboarding_answers AS RESTRICTIVE FOR ALL TO authenticated
    USING ((SELECT private.can_use_app())) WITH CHECK ((SELECT private.can_use_app()));
GRANT SELECT ON creator_onboarding_answers TO authenticated;

-- La misma función de antes. Ahora el estado solo hace falta a quien vive en
-- México; sin esto, una Creadora de otro país nunca saldría en la lista.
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
     WHERE c.status NOT IN ('suspended', 'banned')
       AND c.tagline <> '' AND c.bio <> '' AND (c.state <> '' OR c.country <> 'MX') AND cardinality(c.languages) > 0
       AND n.niches IS NOT NULL
       AND (chosen IS NULL OR c.id = chosen)
       AND strpos(translate(lower(c.display_name || ' ' || c.username), 'áéíóúüñ', 'aeiouun'),
                  translate(lower(searched), 'áéíóúüñ', 'aeiouun')) > 0
     ORDER BY c.username
     LIMIT 50
$$;
