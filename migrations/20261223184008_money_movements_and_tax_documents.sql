-- Desgloses, Movimientos, Asignaciones, Comprobantes fiscales y Embajadoras.
--

-- ---------------------------------------------------------------------------
-- Desglose
-- ---------------------------------------------------------------------------

CREATE TABLE breakdown_line_types (
    key                   text PRIMARY KEY,
    name                  text NOT NULL,
    beneficiary           text NOT NULL
                          CHECK (beneficiary IN ('creator', 'platform', 'processor', 'tax', 'brand')),
    platform_revenue_sign smallint NOT NULL CHECK (platform_revenue_sign IN (-1, 0, 1)),
    created_at            timestamptz NOT NULL DEFAULT now(),
    updated_at            timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE breakdown_line_types IS
    'Catálogo de los tipos de renglón de un Desglose: de quién es ese dinero y si cuenta como ingreso de la plataforma. Las filas se dan de alta en una migración, no desde el panel de admin.';
COMMENT ON COLUMN breakdown_line_types.name IS
    'Nombre que se muestra en pantalla y en la factura.';
COMMENT ON COLUMN breakdown_line_types.beneficiary IS
    'De quién es el dinero: creator, platform, processor (Stripe), tax (SAT) o brand.';
COMMENT ON COLUMN breakdown_line_types.platform_revenue_sign IS
    '1 suma al ingreso de la plataforma, -1 lo suma con el signo invertido, 0 no es ingreso. Cambiarlo en una fila cambia los reportes de ingresos hacia atrás.';

INSERT INTO breakdown_line_types (key, name, beneficiary, platform_revenue_sign) VALUES
    ('base_pay',                   'Pago base',                   'creator',   0),
    ('add_on',                     'Servicio adicional',          'creator',   0),
    ('fixed_fee',                  'Cargo fijo',                  'platform',  1),
    ('brand_fee',                  'Comisión a la Marca',         'platform',  1),
    ('processing_fee',             'Procesamiento',               'processor', 0),
    ('vat',                        'IVA',                         'tax',       0),
    ('validated_pay',              'Pago validado',               'creator',   0),
    ('vat_withheld',               'IVA retenido',                'tax',       0),
    ('creator_fee',                'Comisión a la Creadora',      'platform', -1),
    ('creator_fee_vat',            'IVA de la comisión',          'tax',       0),
    ('creator_fee_discount',       'Descuento de Embajadora',     'platform', -1),
    ('holdback',                   'Reserva del 10 %',            'creator',   0),
    ('unrecovered_processing_fee', 'Procesamiento no recuperado', 'processor', 0),
    ('refund_to_brand',            'Reembolso a la Marca',        'brand',     0),
    ('holdback_discount',          'Descuento por Reserva',       'brand',     0);

-- Inmutable: solo INSERT. Una corrección es una fila nueva con supersedes_id.
CREATE TABLE breakdowns (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id                     uuid NOT NULL REFERENCES periods (id),
    kind                          text NOT NULL CHECK (kind IN ('charge', 'settlement')),
    currency                      text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    total_cents                   bigint NOT NULL,
    stripe_exchange_rate          numeric(18,10),
    stripe_balance_transaction_id text,
    fix_rate                      numeric(18,10),
    fix_published_on              date,
    supersedes_id                 uuid REFERENCES breakdowns (id),
    created_at                    timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT breakdowns_settlement_in_mxn
        CHECK (kind <> 'settlement' OR currency = 'MXN')
);

COMMENT ON TABLE breakdowns IS
    'Inmutable. Cuánto debía ser y cómo se compone. Cada Periodo tiene dos: el del cobro a la Marca (charge) y el de la liquidación a la Creadora (settlement). Los reportes leen de current_breakdowns, nunca de aquí.';
COMMENT ON COLUMN breakdowns.currency IS
    'charge: la Moneda de cobro del Contrato. settlement: siempre MXN.';
COMMENT ON COLUMN breakdowns.total_cents IS
    'Lo que paga la Marca, o lo que recibe la Creadora. Debe coincidir con la suma de sus renglones; la base no lo garantiza.';
COMMENT ON COLUMN breakdowns.stripe_exchange_rate IS
    'Si el cobro fue en USD: el tipo de cambio que aplicó Stripe (balance_transaction.exchange_rate).';
COMMENT ON COLUMN breakdowns.stripe_balance_transaction_id IS
    'De dónde salió ese tipo de cambio.';
COMMENT ON COLUMN breakdowns.fix_rate IS
    'FIX del DOF, por si el contador lo prefiere para los Comprobantes fiscales.';
COMMENT ON COLUMN breakdowns.supersedes_id IS
    'El Desglose al que sustituye. Lo llena una corrección, por ejemplo tras una Objeción.';

-- Cada Desglose se sustituye como máximo una vez. Sin esto, dos correcciones
-- del mismo Desglose dejarían dos "vigentes".
CREATE UNIQUE INDEX breakdowns_supersedes_id_key
    ON breakdowns (supersedes_id) WHERE supersedes_id IS NOT NULL;

-- Desgloses vigentes: los que ninguna corrección ha sustituido.
-- Los reportes leen de aquí y no de breakdowns, para no contar dos veces
-- un Desglose corregido.
CREATE VIEW current_breakdowns WITH (security_invoker = true) AS
SELECT b.*
  FROM breakdowns b
 WHERE NOT EXISTS (
           SELECT 1 FROM breakdowns newer WHERE newer.supersedes_id = b.id
       );

COMMENT ON VIEW current_breakdowns IS
    'Desgloses vigentes: excluye los que una corrección sustituyó (supersedes_id).';

-- Inmutable: solo INSERT.
CREATE TABLE breakdown_lines (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    breakdown_id uuid NOT NULL REFERENCES breakdowns (id),
    line_type    text NOT NULL REFERENCES breakdown_line_types (key),
    rate         numeric(9,6),
    base_cents   bigint,
    amount_cents bigint NOT NULL,
    position     int NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE breakdown_lines IS
    'Inmutable. Una fila por renglón del Desglose, con la tasa que lo produjo y el resultado ya redondeado.';
COMMENT ON COLUMN breakdown_lines.rate IS
    'Tasa aplicada.';
COMMENT ON COLUMN breakdown_lines.base_cents IS
    'Monto sobre el que se aplicó la tasa.';
COMMENT ON COLUMN breakdown_lines.amount_cents IS
    'Con signo: positivo suma al total, negativo resta.';
COMMENT ON COLUMN breakdown_lines.position IS
    'Orden en pantalla y en la factura.';

-- ---------------------------------------------------------------------------
-- Movimientos y Asignaciones
-- ---------------------------------------------------------------------------

CREATE TABLE money_movements (
    id                            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind                          text NOT NULL
                                  CHECK (kind IN ('charge', 'transfer', 'transfer_reversal',
                                                  'refund', 'payout', 'chargeback')),
    amount_cents                  bigint NOT NULL CHECK (amount_cents > 0),
    currency                      text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    settlement_amount_cents       bigint,
    exchange_rate                 numeric(18,10),
    stripe_fee_cents              bigint,
    stripe_account_id             text,
    status                        text NOT NULL DEFAULT 'pending'
                                  CHECK (status IN ('pending', 'succeeded', 'failed')),
    stripe_object_id              text NOT NULL UNIQUE,
    stripe_payment_intent_id      text,
    stripe_balance_transaction_id text,
    idempotency_key               text NOT NULL UNIQUE,
    reverses_movement_id          uuid REFERENCES money_movements (id),
    occurred_at                   timestamptz,
    occurred_on                   date GENERATED ALWAYS AS (business_date(occurred_at)) STORED,
    created_at                    timestamptz NOT NULL DEFAULT now(),
    updated_at                    timestamptz NOT NULL DEFAULT now(),
    -- Sin fecha, un Movimiento desaparecería de cualquier reporte por mes.
    CONSTRAINT money_movements_succeeded_has_date
        CHECK (status <> 'succeeded' OR occurred_at IS NOT NULL),
    CONSTRAINT money_movements_payment_intent_only_charge
        CHECK (stripe_payment_intent_id IS NULL OR kind = 'charge')
);

-- Los reportes por mes filtran por esta columna:
-- occurred_on >= '2026-11-01' AND occurred_on < '2026-12-01'.
CREATE INDEX money_movements_occurred_on_idx ON money_movements (occurred_on);

COMMENT ON TABLE money_movements IS
    'Espejo 1 a 1 de los objetos de Stripe. No apunta a ninguna Obligación: el reparto va en movement_allocations. Montos y referencias no se editan; la única columna que cambia es status.';
COMMENT ON COLUMN money_movements.amount_cents IS
    'Siempre positivo; kind dice hacia dónde va.';
COMMENT ON COLUMN money_movements.currency IS
    'Moneda del objeto de Stripe.';
COMMENT ON COLUMN money_movements.settlement_amount_cents IS
    'Si Stripe convirtió: el monto en MXN que quedó en el saldo.';
COMMENT ON COLUMN money_movements.exchange_rate IS
    'El de la transacción de saldo de Stripe.';
COMMENT ON COLUMN money_movements.stripe_fee_cents IS
    'Comisión de Stripe de ese movimiento.';
COMMENT ON COLUMN money_movements.stripe_account_id IS
    'Cuenta conectada donde ocurrió; nulo si fue en la cuenta de la plataforma.';
COMMENT ON COLUMN money_movements.stripe_object_id IS
    'Identificador del objeto de Stripe: el Charge (ch_…) en un cobro, el Transfer (tr_…) en una transferencia, etc.';
COMMENT ON COLUMN money_movements.stripe_payment_intent_id IS
    'Solo en kind = charge: el PaymentIntent (pi_…) que originó el cobro.';
COMMENT ON COLUMN money_movements.stripe_balance_transaction_id IS
    'Para conciliar fila a fila.';
COMMENT ON COLUMN money_movements.idempotency_key IS
    'Stripe purga las suyas a las 24 horas.';
COMMENT ON COLUMN money_movements.reverses_movement_id IS
    'El Movimiento original, en un reembolso, una reversión o una corrección.';
COMMENT ON COLUMN money_movements.occurred_at IS
    'Instante en que ocurrió: el created del objeto de Stripe, no la hora en que llegó el aviso.';
COMMENT ON COLUMN money_movements.occurred_on IS
    'Día en que ocurrió, en la zona del negocio. Generada con business_date(occurred_at); nadie la escribe. "El mes de un Movimiento" es el mes de esta columna.';

-- Inmutable: solo INSERT.
CREATE TABLE movement_allocations (
    id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    movement_id   uuid NOT NULL REFERENCES money_movements (id),
    obligation_id uuid NOT NULL REFERENCES obligations (id),
    amount_cents  bigint NOT NULL,
    category      text NOT NULL
                  CHECK (category IN ('third_party', 'platform_revenue', 'processing',
                                      'tax', 'platform_expense')),
    purpose       text NOT NULL CHECK (purpose IN ('regular', 'holdback')),
    created_at    timestamptz NOT NULL DEFAULT now(),
    UNIQUE (movement_id, obligation_id, category, purpose)
);

COMMENT ON TABLE movement_allocations IS
    'Inmutable. Asignación: la parte de un Movimiento que corresponde a una Obligación.';
COMMENT ON COLUMN movement_allocations.amount_cents IS
    'En la moneda del Movimiento.';
COMMENT ON COLUMN movement_allocations.category IS
    'De quién es esa parte: third_party (dinero de la Creadora, con sus Servicios adicionales), platform_revenue (comisiones, cargo fijo y suscripción), processing (cubre la comisión de Stripe), tax (IVA que se entera al SAT) o platform_expense (dinero de la plataforma que sale: el Bono por referido). Solo platform_revenue es ingreso de la plataforma.';
COMMENT ON COLUMN movement_allocations.purpose IS
    'regular o holdback. Distingue el pago de la Reserva.';

-- Regla: las Asignaciones de un Movimiento nunca suman más que el Movimiento.
--
-- Por qué es un trigger y no un CHECK: un CHECK solo ve la fila que se está
-- insertando, y esta regla necesita sumar todas las filas del mismo Movimiento.
--
-- Qué hace, en orden:
--   1. Bloquea la fila del Movimiento (FOR UPDATE). Si dos transacciones
--      insertan Asignaciones del mismo Movimiento al mismo tiempo, la segunda
--      espera a que termine la primera y ya ve sus filas al sumar.
--   2. Suma lo ya asignado a ese Movimiento.
--   3. Si lo ya asignado más la fila nueva supera el monto del Movimiento,
--      rechaza la fila con un error.
--
-- Cómo lo ve la aplicación: el INSERT falla con SQLSTATE 23514
-- (check_violation) y el nombre de restricción
-- 'movement_allocations_within_movement'.
CREATE FUNCTION enforce_allocations_within_movement() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    movement_amount   bigint;
    already_allocated bigint;
BEGIN
    SELECT amount_cents INTO movement_amount
      FROM public.money_movements
     WHERE id = NEW.movement_id
       FOR UPDATE;

    SELECT COALESCE(SUM(amount_cents), 0) INTO already_allocated
      FROM public.movement_allocations
     WHERE movement_id = NEW.movement_id;

    IF already_allocated + NEW.amount_cents > movement_amount THEN
        RAISE EXCEPTION
            'Las Asignaciones del Movimiento % suman % centavos y su monto es %',
            NEW.movement_id, already_allocated + NEW.amount_cents, movement_amount
            USING ERRCODE    = 'check_violation',
                  CONSTRAINT = 'movement_allocations_within_movement',
                  TABLE      = 'movement_allocations';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER movement_allocations_within_movement
    BEFORE INSERT ON movement_allocations
    FOR EACH ROW EXECUTE FUNCTION enforce_allocations_within_movement();

COMMENT ON FUNCTION enforce_allocations_within_movement() IS
    'Rechaza una Asignación si, sumada a las demás del mismo Movimiento, supera money_movements.amount_cents.';
COMMENT ON TRIGGER movement_allocations_within_movement ON movement_allocations IS
    'Las Asignaciones de un Movimiento nunca suman más que el Movimiento.';

-- Solo INSERT, salvo processed_at.
CREATE TABLE stripe_webhook_events (
    stripe_event_id text PRIMARY KEY,
    type            text NOT NULL,
    payload         jsonb NOT NULL,
    received_at     timestamptz NOT NULL DEFAULT now(),
    processed_at    timestamptz,
    created_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE stripe_webhook_events IS
    'Inmutable salvo processed_at. Avisos recibidos de Stripe; guarda el historial de estados de cada objeto.';
COMMENT ON COLUMN stripe_webhook_events.stripe_event_id IS
    'Evita procesar dos veces el mismo aviso.';
COMMENT ON COLUMN stripe_webhook_events.processed_at IS
    'Única columna que se actualiza.';

-- ---------------------------------------------------------------------------
-- Comprobantes fiscales
-- ---------------------------------------------------------------------------

CREATE TABLE tax_documents (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    kind                     text NOT NULL
                             CHECK (kind IN ('brand_fee_invoice', 'third_party_invoice',
                                             'subscription_invoice', 'withholding_certificate')),
    obligation_id            uuid REFERENCES obligations (id),
    creator_id               uuid REFERENCES creators (id),
    fiscal_year              int,
    fiscal_month             int CHECK (fiscal_month BETWEEN 1 AND 12),
    brand_id                 uuid REFERENCES brands (id),
    fiscal_folio             text NOT NULL UNIQUE,
    provider                 text NOT NULL,
    provider_document_id     text NOT NULL,
    xml_file_key             text NOT NULL,
    pdf_file_key             text NOT NULL,
    total_cents              bigint NOT NULL,
    currency                 text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    fx_rate                  numeric(18,10),
    status                   text NOT NULL DEFAULT 'issued'
                             CHECK (status IN ('issued', 'cancellation_requested', 'cancelled')),
    replaces_tax_document_id uuid REFERENCES tax_documents (id),
    relation_type            text,
    issued_at                timestamptz NOT NULL,
    created_at               timestamptz NOT NULL DEFAULT now(),
    updated_at               timestamptz NOT NULL DEFAULT now(),
    -- El Comprobante de retención lleva Creadora, año y mes, y no lleva
    -- Obligación. Los demás llevan Obligación, y no llevan año ni mes.
    CONSTRAINT tax_documents_fields_by_kind
        CHECK (CASE WHEN kind = 'withholding_certificate'
                    THEN creator_id IS NOT NULL AND fiscal_year IS NOT NULL
                         AND fiscal_month IS NOT NULL AND obligation_id IS NULL
                    ELSE obligation_id IS NOT NULL
                         AND fiscal_year IS NULL AND fiscal_month IS NULL
               END),
    -- El formato del Comprobante de retención no tiene campo de moneda.
    CONSTRAINT tax_documents_withholding_in_mxn
        CHECK (kind <> 'withholding_certificate' OR currency = 'MXN')
);

-- Un solo Comprobante de retención vigente por Creadora y mes.
CREATE UNIQUE INDEX tax_documents_one_withholding_per_creator_month
    ON tax_documents (creator_id, fiscal_year, fiscal_month)
    WHERE kind = 'withholding_certificate' AND status <> 'cancelled';

COMMENT ON TABLE tax_documents IS
    'Comprobantes fiscales: facturas a la Marca, facturas a cuenta de terceros y el Comprobante de retención mensual de cada Creadora.';
COMMENT ON COLUMN tax_documents.obligation_id IS
    'Para las facturas: el Periodo o el Cobro de suscripción.';
COMMENT ON COLUMN tax_documents.creator_id IS
    'Receptor del Comprobante de retención, o emisor en la factura a cuenta de terceros.';
COMMENT ON COLUMN tax_documents.fiscal_year IS
    'Solo en el Comprobante de retención: el año de service_paid_on de sus líneas.';
COMMENT ON COLUMN tax_documents.fiscal_month IS
    'Solo en el Comprobante de retención: el mes de service_paid_on de sus líneas.';
COMMENT ON COLUMN tax_documents.brand_id IS
    'Receptor de las facturas a la Marca.';
COMMENT ON COLUMN tax_documents.fiscal_folio IS
    'Folio fiscal del SAT.';
COMMENT ON COLUMN tax_documents.currency IS
    'El Comprobante de retención siempre es MXN.';
COMMENT ON COLUMN tax_documents.fx_rate IS
    'En facturas que no sean en MXN.';
COMMENT ON COLUMN tax_documents.status IS
    'cancellation_requested: se pidió cancelar ante el SAT y falta que el receptor acepte.';
COMMENT ON COLUMN tax_documents.relation_type IS
    'Clave de relación del SAT cuando sustituye a otro.';
COMMENT ON COLUMN tax_documents.issued_at IS
    'Instante de emisión. La hora local que pide el CFDI se calcula al emitir y queda en el XML.';
COMMENT ON INDEX tax_documents_one_withholding_per_creator_month IS
    'Un solo Comprobante de retención vigente (no cancelado) por Creadora y mes.';

-- Inmutable: solo INSERT.
CREATE TABLE tax_document_lines (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    tax_document_id    uuid NOT NULL REFERENCES tax_documents (id),
    period_id          uuid NOT NULL REFERENCES periods (id),
    service_paid_on    date NOT NULL,
    service_type       text NOT NULL,
    payment_method     text NOT NULL,
    price_ex_vat_cents bigint NOT NULL,
    vat_rate           numeric(9,6) NOT NULL,
    vat_cents          bigint NOT NULL,
    commission_rate    numeric(9,6) NOT NULL,
    commission_cents   bigint NOT NULL,
    vat_withheld_rate  numeric(9,6) NOT NULL,
    vat_withheld_cents bigint NOT NULL,
    creator_had_rfc    boolean NOT NULL,
    foreign_account    boolean NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE tax_document_lines IS
    'Inmutable. Una fila por operación dentro del Comprobante de retención. Los totales del comprobante son la suma de sus líneas y no se recalculan.';
COMMENT ON COLUMN tax_document_lines.service_paid_on IS
    'Día en que pagó la Marca: el occurred_on del Movimiento charge, copiado al emitir. Define el mes del comprobante.';
COMMENT ON COLUMN tax_document_lines.service_type IS
    'Clave del catálogo del SAT.';
COMMENT ON COLUMN tax_document_lines.payment_method IS
    'Clave del catálogo del SAT.';
COMMENT ON COLUMN tax_document_lines.commission_rate IS
    'El SAT lo pide con 3 decimales: 0.070.';
COMMENT ON COLUMN tax_document_lines.vat_withheld_rate IS
    '0.500000 con RFC o 1.000000 sin RFC.';
COMMENT ON COLUMN tax_document_lines.vat_withheld_cents IS
    'Calculado por línea, no sobre el total del mes.';
COMMENT ON COLUMN tax_document_lines.creator_had_rfc IS
    'Cómo estaba al cobrar; decide si se retiene el 50 % o el 100 %.';
COMMENT ON COLUMN tax_document_lines.foreign_account IS
    'Si el pago fue a una cuenta en el extranjero (retención del 100 %).';

-- ---------------------------------------------------------------------------
-- Embajadoras
-- ---------------------------------------------------------------------------

CREATE TABLE ambassador_videos (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id     uuid NOT NULL REFERENCES creators (id),
    month          date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    video_asset_id text NOT NULL,
    published_url  text,
    status         text NOT NULL DEFAULT 'submitted'
                   CHECK (status IN ('submitted', 'approved', 'rejected')),
    reviewed_by    text REFERENCES users (id),
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE ambassador_videos IS
    'Videos de una Creadora que promocionan la plataforma.';
COMMENT ON COLUMN ambassador_videos.month IS
    'Primer día del mes. Sale de business_date() del instante en que se aprobó el video.';

CREATE TABLE ambassador_months (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id   uuid NOT NULL REFERENCES creators (id),
    month        date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
    rate_card_id uuid NOT NULL REFERENCES rate_cards (id),
    cap_cents    bigint NOT NULL,
    earned_at    timestamptz NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (creator_id, month)
);

COMMENT ON TABLE ambassador_months IS
    'El descuento de Embajadora ganado en un mes. La fila nace cuando la Creadora llega a 2 videos aprobados en el mes.';
COMMENT ON COLUMN ambassador_months.month IS
    'Primer día del mes.';
COMMENT ON COLUMN ambassador_months.cap_cents IS
    'Tope del descuento, en MXN, copiado de la Tabla de tarifas.';

-- Inmutable: solo INSERT.
CREATE TABLE ambassador_discount_uses (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ambassador_month_id uuid NOT NULL REFERENCES ambassador_months (id),
    breakdown_id        uuid NOT NULL REFERENCES breakdowns (id),
    amount_cents        bigint NOT NULL,
    created_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE ambassador_discount_uses IS
    'Inmutable. Cada vez que el descuento de Embajadora se aplicó a un Desglose de liquidación (renglón creator_fee_discount). La suma de usos nunca supera el tope ni la comisión del mes; lo valida la aplicación.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION enforce_allocations_within_movement() FROM PUBLIC;

CREATE INDEX breakdowns_period_id_idx ON breakdowns (period_id);
CREATE INDEX breakdown_lines_breakdown_id_idx ON breakdown_lines (breakdown_id);
CREATE INDEX tax_documents_creator_id_idx ON tax_documents (creator_id);
CREATE INDEX tax_documents_brand_id_idx ON tax_documents (brand_id);
CREATE INDEX tax_document_lines_tax_document_id_idx ON tax_document_lines (tax_document_id);
CREATE INDEX ambassador_videos_creator_id_idx ON ambassador_videos (creator_id);
CREATE INDEX ambassador_discount_uses_month_id_idx ON ambassador_discount_uses (ambassador_month_id);

-- Internas: solo el servidor.
ALTER TABLE money_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE movement_allocations ENABLE ROW LEVEL SECURITY;
ALTER TABLE stripe_webhook_events ENABLE ROW LEVEL SECURITY;

-- El cobro lo ve la Marca y la liquidación la Creadora.
ALTER TABLE breakdowns ENABLE ROW LEVEL SECURITY;
CREATE POLICY breakdowns_read ON breakdowns FOR SELECT TO authenticated
    USING (period_id IN (
        SELECT p.id FROM periods p JOIN contracts c ON c.id = p.contract_id
         WHERE (breakdowns.kind = 'charge' AND c.brand_id IN (SELECT private.my_brand_ids()))
            OR (breakdowns.kind = 'settlement' AND c.creator_id = (SELECT private.my_creator_id()))));
GRANT SELECT ON breakdowns TO authenticated;

ALTER TABLE breakdown_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY breakdown_lines_read ON breakdown_lines FOR SELECT TO authenticated
    USING (breakdown_id IN (SELECT id FROM breakdowns));
GRANT SELECT ON breakdown_lines TO authenticated;
GRANT SELECT ON current_breakdowns TO authenticated;

ALTER TABLE breakdown_line_types ENABLE ROW LEVEL SECURITY;
CREATE POLICY breakdown_line_types_read ON breakdown_line_types FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON breakdown_line_types TO authenticated;

ALTER TABLE tax_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY tax_documents_read ON tax_documents FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()) OR brand_id IN (SELECT private.my_brand_ids()));
GRANT SELECT ON tax_documents TO authenticated;

ALTER TABLE tax_document_lines ENABLE ROW LEVEL SECURITY;
CREATE POLICY tax_document_lines_read ON tax_document_lines FOR SELECT TO authenticated
    USING (tax_document_id IN (SELECT id FROM tax_documents));
GRANT SELECT ON tax_document_lines TO authenticated;

ALTER TABLE ambassador_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY ambassador_videos_read ON ambassador_videos FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT (id, creator_id, month, video_asset_id, published_url, status, created_at, updated_at) ON ambassador_videos TO authenticated;

ALTER TABLE ambassador_months ENABLE ROW LEVEL SECURITY;
CREATE POLICY ambassador_months_read ON ambassador_months FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON ambassador_months TO authenticated;

ALTER TABLE ambassador_discount_uses ENABLE ROW LEVEL SECURITY;
CREATE POLICY ambassador_discount_uses_read ON ambassador_discount_uses FOR SELECT TO authenticated
    USING (ambassador_month_id IN (SELECT id FROM ambassador_months));
GRANT SELECT ON ambassador_discount_uses TO authenticated;
