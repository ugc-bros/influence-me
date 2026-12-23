-- Campañas, Candidaturas y Contratos.
--
-- Las Entregas y las Objeciones dependen de periods y se crean después de la
-- migración de obligaciones.

-- ---------------------------------------------------------------------------
-- Campañas
-- ---------------------------------------------------------------------------

CREATE TABLE campaigns (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id             uuid NOT NULL REFERENCES brands (id),
    created_by           text NOT NULL REFERENCES users (id),
    kind                 text NOT NULL CHECK (kind IN ('classic', 'canvas')),
    title                text NOT NULL,
    brief                text NOT NULL,
    requirements         jsonb NOT NULL DEFAULT '{}',
    min_level            text NOT NULL CHECK (min_level IN ('bronze', 'silver', 'gold')),
    visibility           text NOT NULL CHECK (visibility IN ('open', 'invite_only')),
    status               text NOT NULL DEFAULT 'draft'
                         CHECK (status IN ('draft', 'published', 'closed', 'archived')),
    slots                int NOT NULL,
    rate_card_id         uuid NOT NULL REFERENCES rate_cards (id),
    half_time            boolean NOT NULL DEFAULT false,
    offered_amount_cents bigint NOT NULL,
    brand_bonus_cents    bigint NOT NULL DEFAULT 0,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT campaigns_half_time_only_canvas
        CHECK (NOT half_time OR kind = 'canvas')
);

COMMENT ON TABLE campaigns IS
    'Campañas de una Marca. Una Campaña abierta es la que tiene visibility = open y status = published.';
COMMENT ON COLUMN campaigns.requirements IS
    'Filtros de casting: nicho, idioma, estado, dispositivo. No alimenta cobros.';
COMMENT ON COLUMN campaigns.min_level IS
    'Nivel mínimo para acceder.';
COMMENT ON COLUMN campaigns.visibility IS
    'open acepta Postulaciones; invite_only solo Invitaciones.';
COMMENT ON COLUMN campaigns.slots IS
    'Cuántas Creadoras busca.';
COMMENT ON COLUMN campaigns.rate_card_id IS
    'Tabla de tarifas con la que se armó la Campaña.';
COMMENT ON COLUMN campaigns.half_time IS
    'Solo Canvas: la Campaña pide medio tiempo, 15 videos al mes en lugar de 30.';
COMMENT ON COLUMN campaigns.offered_amount_cents IS
    'Tarifa de la Campaña, en MXN: por video, o base mensual en Canvas. Es una referencia; lo que se cobra es el Precio de cada Candidatura.';
COMMENT ON COLUMN campaigns.brand_bonus_cents IS
    'Bono de la Marca, en MXN, visible para las Creadoras. Se suma a lo que eligió cada Creadora de la Campaña.';

CREATE TABLE campaign_add_ons (
    campaign_id uuid NOT NULL REFERENCES campaigns (id),
    add_on_key  text NOT NULL REFERENCES add_on_types (key),
    created_at  timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (campaign_id, add_on_key)
);

COMMENT ON TABLE campaign_add_ons IS
    'Servicios adicionales que pide la Campaña. Aplican igual a todas sus Creadoras y se copian al Contrato al firmar.';

CREATE TABLE candidacies (
    id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id           uuid NOT NULL REFERENCES campaigns (id),
    creator_id            uuid NOT NULL REFERENCES creators (id),
    origin                text NOT NULL CHECK (origin IN ('application', 'invitation')),
    status                text NOT NULL
                          CHECK (status IN ('invited', 'pending', 'accepted', 'declined',
                                            'expired', 'withdrawn', 'contracted')),
    initiated_by          text NOT NULL REFERENCES users (id),
    proposed_amount_cents bigint,
    responded_at          timestamptz,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now(),
    UNIQUE (campaign_id, creator_id),
    CONSTRAINT candidacies_invited_only_invitation
        CHECK (status <> 'invited' OR origin = 'invitation')
);

COMMENT ON TABLE candidacies IS
    'Candidatura de una Creadora a una Campaña: una Postulación (application) o una Invitación (invitation).';
COMMENT ON COLUMN candidacies.status IS
    'invited: la Marca invitó y la Creadora no ha respondido (le toca a ella). pending: ya tiene Precio (le toca a la Marca). accepted: la Marca aceptó el Precio. declined: la rechazó quien tenía el turno. expired: venció sin respuesta. withdrawn: la retiró quien la inició. contracted: ya tiene Contrato.';
COMMENT ON COLUMN candidacies.proposed_amount_cents IS
    'Precio: lo que la Creadora eligió dentro de la banda de su Nivel. Es lo que cobra si la Marca la acepta; no hay contraoferta. Nulo mientras no responde una Invitación.';

-- ---------------------------------------------------------------------------
-- Contratos
-- ---------------------------------------------------------------------------

CREATE TABLE contracts (
    id                           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    candidacy_id                 uuid NOT NULL UNIQUE REFERENCES candidacies (id),
    campaign_id                  uuid NOT NULL REFERENCES campaigns (id),
    brand_id                     uuid NOT NULL REFERENCES brands (id),
    creator_id                   uuid NOT NULL REFERENCES creators (id),
    kind                         text NOT NULL CHECK (kind IN ('classic', 'canvas')),
    status                       text NOT NULL DEFAULT 'pending_signature'
                                 CHECK (status IN ('pending_signature', 'active', 'paused',
                                                   'completed', 'terminated', 'cancelled')),
    charge_currency              text NOT NULL CHECK (charge_currency IN ('MXN', 'USD')),
    rate_card_id                 uuid NOT NULL REFERENCES rate_cards (id),
    creator_level_at_signing     text NOT NULL
                                 CHECK (creator_level_at_signing IN ('bronze', 'silver', 'gold')),
    brand_fee_rate               numeric(9,6) NOT NULL,
    creator_fee_rate             numeric(9,6) NOT NULL,
    creator_fee_rate_without_rfc numeric(9,6) NOT NULL,
    processing_fee_rate          numeric(9,6) NOT NULL,
    processing_fee_fixed_cents   bigint NOT NULL,
    vat_rate                     numeric(9,6) NOT NULL,
    holdback_rate                numeric(9,6) NOT NULL,
    starts_on                    date NOT NULL,
    ends_on                      date NOT NULL,
    signed_at                    timestamptz,
    replaces_contract_id         uuid REFERENCES contracts (id),
    failed_charge_count          int NOT NULL DEFAULT 0,
    termination_reason           text
                                 CHECK (termination_reason IN ('brand_charge_failed', 'brand_cancelled',
                                                               'creator_warning', 'creator_abandoned',
                                                               'justified_days_exceeded', 'fraud')),
    created_at                   timestamptz NOT NULL DEFAULT now(),
    updated_at                   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT contracts_termination_reason_only_terminated
        CHECK (termination_reason IS NULL OR status = 'terminated')
);

COMMENT ON TABLE contracts IS
    'Lo común a los dos tipos de Contrato. Los valores pactados se copian aquí al firmar y no se vuelven a leer de la Tabla de tarifas. El detalle por tipo está en contract_classic_terms o contract_canvas_terms.';
COMMENT ON COLUMN contracts.campaign_id IS
    'Copia de la Candidatura, para consultar sin uniones.';
COMMENT ON COLUMN contracts.brand_id IS
    'Copia de la Candidatura, para consultar sin uniones.';
COMMENT ON COLUMN contracts.creator_id IS
    'Copia de la Candidatura, para consultar sin uniones.';
COMMENT ON COLUMN contracts.status IS
    'pending_signature: falta alguna firma. paused: un cobro a la Marca falló y pasaron 24 horas; la Creadora queda libre. completed: llegó a su fin. terminated: empezó y acabó antes de tiempo (ver termination_reason). cancelled: nunca empezó.';
COMMENT ON COLUMN contracts.charge_currency IS
    'Moneda de cobro (MXN o USD). Lo de la Creadora siempre va en MXN.';
COMMENT ON COLUMN contracts.creator_fee_rate_without_rfc IS
    'Cuál de las dos comisiones de la Creadora se aplica se decide en cada Periodo.';
COMMENT ON COLUMN contracts.holdback_rate IS
    'Tasa de la Reserva: 0.10 en los primeros 3 Contratos de la Creadora; 0 después.';
COMMENT ON COLUMN contracts.ends_on IS
    'Se recorre con los Días justificados.';
COMMENT ON COLUMN contracts.replaces_contract_id IS
    'El Contrato al que sustituye. Lo llena un Reemplazo.';
COMMENT ON COLUMN contracts.failed_charge_count IS
    'Al segundo cobro fallido, el Contrato termina.';
COMMENT ON COLUMN contracts.termination_reason IS
    'Solo con status = terminated.';

CREATE TABLE contract_classic_terms (
    contract_id           uuid PRIMARY KEY REFERENCES contracts (id),
    video_count           int NOT NULL,
    price_per_video_cents bigint NOT NULL,
    delivery_days         int NOT NULL,
    max_revision_rounds   int NOT NULL CHECK (max_revision_rounds BETWEEN 0 AND 3),
    usage_license_months  int NOT NULL,
    fixed_fee_cents       bigint NOT NULL DEFAULT 0,
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE contract_classic_terms IS
    'Términos de un Contrato de UGC clásico. Existe solo si contracts.kind = classic; lo valida la aplicación.';
COMMENT ON COLUMN contract_classic_terms.video_count IS
    'Se crea un Periodo por video.';
COMMENT ON COLUMN contract_classic_terms.price_per_video_cents IS
    'Pago base de un video: el Precio de la Creadora más el Bono de la Marca.';
COMMENT ON COLUMN contract_classic_terms.fixed_fee_cents IS
    'Cargo fijo copiado de la Tabla de tarifas; 0 si no aplica.';

CREATE TABLE contract_canvas_terms (
    contract_id           uuid PRIMARY KEY REFERENCES contracts (id),
    months                int NOT NULL,
    monthly_base_cents    bigint NOT NULL,
    videos_per_month      int NOT NULL,
    cpm_cents             bigint NOT NULL,
    bonus_cap_cents       bigint NOT NULL,
    bonus_validation_days int NOT NULL CHECK (bonus_validation_days BETWEEN 7 AND 14),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE contract_canvas_terms IS
    'Términos de un Contrato de Canvas. Existe solo si contracts.kind = canvas; lo valida la aplicación.';
COMMENT ON COLUMN contract_canvas_terms.months IS
    'Duración en meses de Canvas, de 30 días cada uno: 4 semanas completas y una de 2 días.';
COMMENT ON COLUMN contract_canvas_terms.monthly_base_cents IS
    'Pago base de un mes: el Precio de la Creadora más el Bono de la Marca; en medio tiempo, half_time_cents.';
COMMENT ON COLUMN contract_canvas_terms.videos_per_month IS
    '30, o 15 en medio tiempo.';
COMMENT ON COLUMN contract_canvas_terms.bonus_cap_cents IS
    'Tope del Bono por vistas, ya calculado.';

CREATE TABLE contract_add_ons (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id  uuid NOT NULL REFERENCES contracts (id),
    add_on_key   text NOT NULL REFERENCES add_on_types (key),
    rate         numeric(9,6) NOT NULL,
    amount_cents bigint NOT NULL,
    expires_on   date,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (contract_id, add_on_key)
);

COMMENT ON TABLE contract_add_ons IS
    'Servicios adicionales pactados en un Contrato.';
COMMENT ON COLUMN contract_add_ons.rate IS
    'Porcentaje pactado.';
COMMENT ON COLUMN contract_add_ons.amount_cents IS
    'Monto ya calculado: rate por el Pago base total del Contrato. Es pago a la Creadora, no ingreso de la plataforma.';
COMMENT ON COLUMN contract_add_ons.expires_on IS
    'Fin de la licencia o de la exclusividad.';

CREATE TABLE justified_days (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id       uuid NOT NULL REFERENCES contracts (id),
    day               date NOT NULL,
    reason            text NOT NULL,
    evidence_file_key text,
    status            text NOT NULL DEFAULT 'reported'
                      CHECK (status IN ('reported', 'accepted', 'rejected')),
    reviewed_by       text REFERENCES users (id),
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    UNIQUE (contract_id, day)
);

COMMENT ON TABLE justified_days IS
    'Días justificados de un Contrato. Se aceptan solos si no son más de 2 seguidos y el Contrato no pasa de 7.';
COMMENT ON COLUMN justified_days.evidence_file_key IS
    'Obligatorio con más de 2 días seguidos.';
COMMENT ON COLUMN justified_days.reviewed_by IS
    'El Admin que lo revisó (permiso justified_day.review). Nulo si se aceptó solo.';

-- portfolio_videos se creó en la migración de identidad, antes que contracts.
ALTER TABLE portfolio_videos
    ADD CONSTRAINT portfolio_videos_contract_id_fkey
    FOREIGN KEY (contract_id) REFERENCES contracts (id);

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
-- La Marca ve sus Campañas y sus Contratos; la Creadora, aquellos en los que
-- participa.

-- Evita que las políticas de campaigns y candidacies se llamen entre sí.
CREATE FUNCTION private.my_candidacy_campaign_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT campaign_id FROM public.candidacies WHERE creator_id = private.my_creator_id()
$$;
REVOKE EXECUTE ON FUNCTION private.my_candidacy_campaign_ids() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.my_candidacy_campaign_ids() TO authenticated;

CREATE INDEX campaigns_brand_id_idx ON campaigns (brand_id);
CREATE INDEX candidacies_creator_id_idx ON candidacies (creator_id);
CREATE INDEX contracts_brand_id_idx ON contracts (brand_id);
CREATE INDEX contracts_creator_id_idx ON contracts (creator_id);

ALTER TABLE campaigns ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaigns_read ON campaigns FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_brand_ids())
           OR id IN (SELECT private.my_candidacy_campaign_ids()));
GRANT SELECT ON campaigns TO authenticated;

ALTER TABLE campaign_add_ons ENABLE ROW LEVEL SECURITY;
CREATE POLICY campaign_add_ons_read ON campaign_add_ons FOR SELECT TO authenticated
    USING (campaign_id IN (SELECT id FROM campaigns));
GRANT SELECT ON campaign_add_ons TO authenticated;

ALTER TABLE candidacies ENABLE ROW LEVEL SECURITY;
CREATE POLICY candidacies_read ON candidacies FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id())
           OR campaign_id IN (SELECT id FROM campaigns WHERE brand_id IN (SELECT private.my_brand_ids())));
GRANT SELECT ON candidacies TO authenticated;

ALTER TABLE contracts ENABLE ROW LEVEL SECURITY;
CREATE POLICY contracts_read ON contracts FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()) OR brand_id IN (SELECT private.my_brand_ids()));
GRANT SELECT ON contracts TO authenticated;

ALTER TABLE contract_classic_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY contract_classic_terms_read ON contract_classic_terms FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT ON contract_classic_terms TO authenticated;

ALTER TABLE contract_canvas_terms ENABLE ROW LEVEL SECURITY;
CREATE POLICY contract_canvas_terms_read ON contract_canvas_terms FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT ON contract_canvas_terms TO authenticated;

ALTER TABLE contract_add_ons ENABLE ROW LEVEL SECURITY;
CREATE POLICY contract_add_ons_read ON contract_add_ons FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT ON contract_add_ons TO authenticated;

-- Solo la Creadora: el motivo y el comprobante pueden ser datos de salud.
ALTER TABLE justified_days ENABLE ROW LEVEL SECURITY;
CREATE POLICY justified_days_read ON justified_days FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts WHERE creator_id = (SELECT private.my_creator_id())));
GRANT SELECT (id, contract_id, day, reason, evidence_file_key, status, created_at, updated_at) ON justified_days TO authenticated;
