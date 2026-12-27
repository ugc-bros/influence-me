-- Primera versión de cada Plan y la lectura de las versiones vigentes.

WITH versions AS (
    INSERT INTO plan_versions (plan_id, valid_from, max_active_contracts, max_open_campaigns, max_members,
                               max_daily_invitations, report_tier, support_tier)
    SELECT p.id, DATE '2026-11-21', v.contracts, v.campaigns, v.members, v.invitations, v.report, v.support
      FROM (VALUES
          ('basic',     3,    1,    1,  10, 'basic',    'email'),
          ('growth',   10,    3,    3,  50, 'advanced', 'chat'),
          ('scale',  NULL, NULL, NULL, 200, 'custom',   'dedicated')
      ) AS v (key, contracts, campaigns, members, invitations, report, support)
      JOIN plans p ON p.key = v.key
    RETURNING id, plan_id
)
INSERT INTO plan_prices (plan_version_id, currency, term_months, amount_cents, tax_included)
SELECT v.id, a.currency, a.term_months, a.amount_cents, a.currency = 'MXN'
  FROM (VALUES
      ('basic',  'MXN',  1,   29900), ('basic',  'USD',  1,   1900),
      ('basic',  'MXN',  6,  159900), ('basic',  'USD',  6,   9900),
      ('basic',  'MXN', 12,  299000), ('basic',  'USD', 12,  19000),
      ('growth', 'MXN',  1,   79900), ('growth', 'USD',  1,   4900),
      ('growth', 'MXN',  6,  429900), ('growth', 'USD',  6,  26500),
      ('growth', 'MXN', 12,  799000), ('growth', 'USD', 12,  49000),
      ('scale',  'MXN',  1,  199900), ('scale',  'USD',  1,  11900),
      ('scale',  'MXN',  6, 1079900), ('scale',  'USD',  6,  63900),
      ('scale',  'MXN', 12, 1999000), ('scale',  'USD', 12, 119000)
  ) AS a (key, currency, term_months, amount_cents)
  JOIN plans p ON p.key = a.key
  JOIN versions v ON v.plan_id = p.id;

COMMENT ON TABLE plan_versions IS
    'Inmutable. Versiones de un Plan. La vigente es la de valid_from más reciente que no sea futura; con la misma fecha, la última creada. Quien ya pagó conserva su versión hasta renovar.';
COMMENT ON COLUMN plan_prices.tax_included IS
    'Si el precio ya incluye el IVA. Verdadero para MXN y falso para USD.';

-- Los Planes con su versión vigente, del más barato al más caro. Un Plan sin
-- versión vigente no sale. Solo la ejecuta el servidor (service_role): la ruta
-- es pública y las tablas siguen cerradas a quien no tiene sesión.
CREATE FUNCTION public.current_plans()
RETURNS TABLE (id uuid, key text, name text, version jsonb, prices jsonb)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT p.id, p.key, p.name,
           jsonb_build_object(
               'id', v.id, 'valid_from', v.valid_from, 'max_active_contracts', v.max_active_contracts,
               'max_open_campaigns', v.max_open_campaigns, 'max_members', v.max_members,
               'max_daily_invitations', v.max_daily_invitations, 'report_tier', v.report_tier,
               'support_tier', v.support_tier),
           c.prices
      FROM public.plans p
     CROSS JOIN LATERAL (
           SELECT * FROM public.plan_versions pv
            WHERE pv.plan_id = p.id AND pv.valid_from <= public.business_date(now())
            ORDER BY pv.valid_from DESC, pv.created_at DESC
            LIMIT 1) v
     CROSS JOIN LATERAL (
           SELECT coalesce(jsonb_agg(jsonb_build_object(
                      'currency', pp.currency, 'term_months', pp.term_months,
                      'amount_cents', pp.amount_cents, 'tax_included', pp.tax_included)
                      ORDER BY pp.currency, pp.term_months), '[]') AS prices,
                  min(pp.amount_cents) FILTER (WHERE pp.currency = 'MXN' AND pp.term_months = 1) AS monthly
             FROM public.plan_prices pp
            WHERE pp.plan_version_id = v.id) c
     ORDER BY c.monthly, p.key
$$;

REVOKE EXECUTE ON FUNCTION public.current_plans() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_plans() TO service_role;
