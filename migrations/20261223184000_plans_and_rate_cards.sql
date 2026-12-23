-- Planes, Suscripción y Tabla de tarifas.
--
-- Todo lo de esta zona son precios, y los precios se versionan: un cambio
-- publica una versión nueva y nunca edita la anterior.
--
-- subscription_charges no está aquí: es un subtipo de Obligación y se crea en
-- la migración de obligaciones.

-- ---------------------------------------------------------------------------
-- Planes y Suscripción
-- ---------------------------------------------------------------------------

CREATE TABLE plans (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE plans IS
    'Planes de la Marca. Lo que incluye y lo que cuesta cada uno está en plan_versions y plan_prices.';

INSERT INTO plans (key, name) VALUES
    ('basic',  'Básico'),
    ('growth', 'Crecimiento'),
    ('scale',  'Escala');

-- Inmutable: solo INSERT.
CREATE TABLE plan_versions (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id               uuid NOT NULL REFERENCES plans (id),
    valid_from            date NOT NULL,
    max_active_contracts  int,
    max_open_campaigns    int,
    max_members           int,
    max_daily_invitations int NOT NULL,
    report_tier           text NOT NULL CHECK (report_tier IN ('basic', 'advanced', 'custom')),
    support_tier          text NOT NULL CHECK (support_tier IN ('email', 'chat', 'dedicated')),
    created_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE plan_versions IS
    'Inmutable. Versiones de un Plan. Quien ya pagó conserva su versión hasta renovar.';
COMMENT ON COLUMN plan_versions.max_active_contracts IS
    'Las "campañas activas" del Plan. Nulo significa ilimitado. Cuentan los Contratos active y paused de la Marca.';
COMMENT ON COLUMN plan_versions.max_open_campaigns IS
    'Nulo significa ilimitado.';
COMMENT ON COLUMN plan_versions.max_members IS
    'Nulo significa ilimitado.';

-- Inmutable: solo INSERT.
CREATE TABLE plan_prices (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_version_id uuid NOT NULL REFERENCES plan_versions (id),
    currency        text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    term_months     int NOT NULL CHECK (term_months IN (1, 6, 12)),
    amount_cents    bigint NOT NULL,
    tax_included    boolean NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    UNIQUE (plan_version_id, currency, term_months)
);

COMMENT ON TABLE plan_prices IS
    'Inmutable. Precio de una versión de Plan por moneda y plazo.';
COMMENT ON COLUMN plan_prices.tax_included IS
    'Verdadero para MXN.';

CREATE TABLE subscriptions (
    id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id               uuid NOT NULL REFERENCES brands (id),
    plan_version_id        uuid NOT NULL REFERENCES plan_versions (id),
    term_months            int NOT NULL CHECK (term_months IN (1, 6, 12)),
    currency               text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    status                 text NOT NULL
                           CHECK (status IN ('trialing', 'active', 'paused', 'past_due', 'ended')),
    current_term_starts_on date NOT NULL,
    paid_through           date NOT NULL,
    stripe_subscription_id text UNIQUE,
    created_at             timestamptz NOT NULL DEFAULT now(),
    updated_at             timestamptz NOT NULL DEFAULT now()
);

-- Solo una Suscripción no terminada por Marca.
CREATE UNIQUE INDEX subscriptions_one_open_per_brand
    ON subscriptions (brand_id) WHERE status <> 'ended';

COMMENT ON TABLE subscriptions IS
    'Suscripción de una Marca a una versión de Plan.';
COMMENT ON COLUMN subscriptions.status IS
    'trialing: prueba gratis de 1 mes. paused: solo la mensual y sin Contratos activos. past_due: el cobro falló y pasaron 24 horas; la Marca no publica Campañas ni firma Contratos nuevos. ended: terminó y no se renovó.';
COMMENT ON COLUMN subscriptions.paid_through IS
    'Ningún Contrato puede terminar después de esta fecha. Un mes sin cobro se registra recorriéndola un mes, sin crear un Cobro de suscripción.';
COMMENT ON INDEX subscriptions_one_open_per_brand IS
    'Solo una Suscripción no terminada por Marca.';

-- ---------------------------------------------------------------------------
-- Tabla de tarifas
-- ---------------------------------------------------------------------------

-- Inmutable: solo INSERT.
CREATE TABLE rate_cards (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    version                       int NOT NULL UNIQUE,
    valid_from                    date NOT NULL,
    ambassador_discount_cap_cents bigint NOT NULL,
    referral_bonus_cents          bigint NOT NULL,
    canvas_campaign_min_cents     bigint NOT NULL,
    published_by                  text NOT NULL REFERENCES users (id),
    notes                         text,
    created_at                    timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE rate_cards IS
    'Inmutable. Versiones de la Tabla de tarifas. La vigente es la de valid_from más reciente que no sea futura.';
COMMENT ON COLUMN rate_cards.version IS
    'Consecutivo.';
COMMENT ON COLUMN rate_cards.ambassador_discount_cap_cents IS
    'Tope mensual del descuento de Embajadora, en MXN.';
COMMENT ON COLUMN rate_cards.referral_bonus_cents IS
    'Bono por Marca referida, en MXN, una sola vez por Marca. Se copia a referral_bonuses.amount_cents.';
COMMENT ON COLUMN rate_cards.canvas_campaign_min_cents IS
    'Mínimo de una Campaña de Canvas, en MXN: tarifa mensual por Creadora por cuántas busca. Se revisa solo al publicar la Campaña; en medio tiempo se compara contra la mitad. No es un piso por Creadora.';
COMMENT ON COLUMN rate_cards.notes IS
    'Motivo de la revisión.';

-- Inmutable: solo INSERT.
CREATE TABLE rate_card_level_rates (
    id                           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    rate_card_id                 uuid NOT NULL REFERENCES rate_cards (id),
    level                        text NOT NULL CHECK (level IN ('bronze', 'silver', 'gold')),
    contract_kind                text NOT NULL CHECK (contract_kind IN ('classic', 'canvas')),
    standard_cents               bigint NOT NULL,
    band_min_cents               bigint NOT NULL,
    band_max_cents               bigint NOT NULL,
    floor_cents                  bigint,
    half_time_cents              bigint,
    cpm_cents                    bigint,
    bonus_cap_multiplier         numeric(9,6),
    brand_fee_rate               numeric(9,6) NOT NULL,
    creator_fee_rate             numeric(9,6) NOT NULL,
    creator_fee_rate_without_rfc numeric(9,6) NOT NULL,
    fixed_fee_cents              bigint,
    fixed_fee_below_videos       int,
    max_concurrent_contracts     int,
    max_concurrent_total         int,
    created_at                   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (rate_card_id, level, contract_kind),
    CONSTRAINT rate_card_level_rates_band_order
        CHECK (band_min_cents <= band_max_cents),
    -- Columnas que solo lleva la fila de Canvas.
    CONSTRAINT rate_card_level_rates_canvas_only
        CHECK (contract_kind = 'canvas'
               OR (half_time_cents IS NULL AND cpm_cents IS NULL
                   AND bonus_cap_multiplier IS NULL AND max_concurrent_contracts IS NULL)),
    -- Columnas que solo lleva la fila de UGC clásico.
    CONSTRAINT rate_card_level_rates_classic_only
        CHECK (contract_kind = 'classic'
               OR (floor_cents IS NULL AND fixed_fee_cents IS NULL
                   AND fixed_fee_below_videos IS NULL))
);

COMMENT ON TABLE rate_card_level_rates IS
    'Inmutable. Una fila por Nivel y tipo de Contrato en cada Tabla de tarifas. Montos en MXN sin IVA.';
COMMENT ON COLUMN rate_card_level_rates.standard_cents IS
    'Precio estándar del Nivel: por video, o base mensual en Canvas. Se precarga como tarifa de la Campaña.';
COMMENT ON COLUMN rate_card_level_rates.band_min_cents IS
    'Punto más bajo de la banda donde la Creadora elige su Precio.';
COMMENT ON COLUMN rate_card_level_rates.band_max_cents IS
    'Punto más alto de la banda. En Oro deja de aplicar con precio verificado: 3 Contratos cerrados a ese precio.';
COMMENT ON COLUMN rate_card_level_rates.floor_cents IS
    'Piso de UGC clásico: la Marca no baja de aquí. En Canvas va nulo; el límite de abajo es band_min_cents.';
COMMENT ON COLUMN rate_card_level_rates.half_time_cents IS
    'Solo Canvas: base mensual del medio tiempo (15 videos al mes). Nulo si el Nivel no tiene medio tiempo.';
COMMENT ON COLUMN rate_card_level_rates.cpm_cents IS
    'Solo Canvas.';
COMMENT ON COLUMN rate_card_level_rates.bonus_cap_multiplier IS
    'Solo Canvas: tope del Bono por vistas en veces la base (1 o 1.5).';
COMMENT ON COLUMN rate_card_level_rates.fixed_fee_cents IS
    'Solo UGC clásico: cargo fijo por Contrato chico. Es ingreso de la plataforma. Nulo si el Nivel no lo cobra.';
COMMENT ON COLUMN rate_card_level_rates.fixed_fee_below_videos IS
    'El cargo fijo se cobra si el Contrato tiene menos videos que este número.';
COMMENT ON COLUMN rate_card_level_rates.max_concurrent_contracts IS
    'Cuántos Contratos de este tipo puede tener a la vez una Creadora del Nivel. Cuentan solo los active. En la fila classic va nulo.';
COMMENT ON COLUMN rate_card_level_rates.max_concurrent_total IS
    'Cuántos Contratos puede tener a la vez sumando los dos tipos. Nulo: sin tope. Se repite en las dos filas del Nivel.';

CREATE TABLE add_on_types (
    key        text PRIMARY KEY,
    name       text NOT NULL,
    has_expiry boolean NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE add_on_types IS
    'Catálogo de Servicios adicionales.';
COMMENT ON COLUMN add_on_types.has_expiry IS
    'Si el Servicio adicional tiene fin (contract_add_ons.expires_on): una licencia o una exclusividad con plazo.';

INSERT INTO add_on_types (key, name, has_expiry) VALUES
    ('paid_ads_3m',        'Anuncios pagados por 3 meses', true),
    ('paid_ads_perpetual', 'Anuncios pagados perpetuos',   false),
    ('raw_footage',        'Material en bruto',            false),
    ('rush_72h',           'Entrega en 72 horas',          false),
    ('exclusivity_30d',    'Exclusividad de 30 días',      true),
    ('scarce_niche',       'Nicho escaso',                 false);

-- Inmutable: solo INSERT.
CREATE TABLE rate_card_add_ons (
    rate_card_id uuid NOT NULL REFERENCES rate_cards (id),
    add_on_key   text NOT NULL REFERENCES add_on_types (key),
    rate         numeric(9,6) NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (rate_card_id, add_on_key)
);

COMMENT ON TABLE rate_card_add_ons IS
    'Inmutable. El porcentaje de cada Servicio adicional en una versión de la Tabla de tarifas. Lo que suma es pago a la Creadora.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
-- Planes y tarifas: los lee cualquiera con sesión, sin las notas internas.
ALTER TABLE plans ENABLE ROW LEVEL SECURITY;
CREATE POLICY plans_read ON plans FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON plans TO authenticated;

ALTER TABLE plan_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_versions_read ON plan_versions FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON plan_versions TO authenticated;

ALTER TABLE plan_prices ENABLE ROW LEVEL SECURITY;
CREATE POLICY plan_prices_read ON plan_prices FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON plan_prices TO authenticated;

ALTER TABLE rate_cards ENABLE ROW LEVEL SECURITY;
CREATE POLICY rate_cards_read ON rate_cards FOR SELECT TO authenticated
    USING (true);
GRANT SELECT (id, version, valid_from, ambassador_discount_cap_cents, referral_bonus_cents,
              canvas_campaign_min_cents, created_at) ON rate_cards TO authenticated;

ALTER TABLE rate_card_level_rates ENABLE ROW LEVEL SECURITY;
CREATE POLICY rate_card_level_rates_read ON rate_card_level_rates FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON rate_card_level_rates TO authenticated;

ALTER TABLE add_on_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY add_on_types_read ON add_on_types FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON add_on_types TO authenticated;

ALTER TABLE rate_card_add_ons ENABLE ROW LEVEL SECURITY;
CREATE POLICY rate_card_add_ons_read ON rate_card_add_ons FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON rate_card_add_ons TO authenticated;

CREATE INDEX subscriptions_brand_id_idx ON subscriptions (brand_id);
ALTER TABLE subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY subscriptions_read ON subscriptions FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_brand_ids()));
GRANT SELECT ON subscriptions TO authenticated;
