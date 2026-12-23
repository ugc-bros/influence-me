-- Obligaciones y sus subtipos: Periodos, Cobros de suscripción y Bonos por
-- referido.
--
-- Todo lo que mueve dinero tiene una fila en obligations. Cada subtipo usa como
-- llave primaria el mismo id, que a la vez es llave foránea a obligations.

CREATE TABLE obligations (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    obligation_kind text NOT NULL
                    CHECK (obligation_kind IN ('period', 'subscription_charge', 'referral_bonus')),
    created_at      timestamptz NOT NULL DEFAULT now(),
    -- Destino de la llave foránea compuesta de cada subtipo.
    UNIQUE (id, obligation_kind)
);

COMMENT ON TABLE obligations IS
    'Tabla madre: todo lo que mueve dinero tiene una fila aquí. Su pareja está en la tabla de subtipo que dice obligation_kind, con el mismo id. Las dos filas se crean con una sola sentencia.';
COMMENT ON COLUMN obligations.obligation_kind IS
    'Origen del dinero: de qué tabla de subtipo es esta Obligación. period = fila en periods; subscription_charge = fila en subscription_charges; referral_bonus = fila en referral_bonuses. No confundir con periods.period_kind.';

-- El id de los subtipos no lleva DEFAULT: es el de su fila en obligations.
-- obligation_kind sí lo lleva, con su único valor posible, para no escribirlo
-- en cada INSERT.

CREATE TABLE periods (
    id                      uuid PRIMARY KEY,
    obligation_kind         text NOT NULL DEFAULT 'period' CHECK (obligation_kind = 'period'),
    contract_id             uuid NOT NULL REFERENCES contracts (id),
    period_kind             text NOT NULL CHECK (period_kind IN ('week', 'bonus', 'video')),
    sequence                int NOT NULL,
    starts_on               date NOT NULL,
    ends_on                 date NOT NULL,
    status                  text NOT NULL DEFAULT 'scheduled'
                            CHECK (status IN ('scheduled', 'charge_failed', 'funded', 'validated',
                                              'objected', 'settled', 'cancelled')),
    agreed_pay_cents        bigint NOT NULL,
    validated_pay_cents     bigint,
    validated_at            timestamptz,
    objection_deadline      timestamptz,
    settled_at              timestamptz,
    holdback_release_due_on date,
    frozen_until_limit      date,
    created_at              timestamptz NOT NULL DEFAULT now(),
    updated_at              timestamptz NOT NULL DEFAULT now(),
    UNIQUE (contract_id, sequence),
    -- Impide que este id sea también un Cobro de suscripción o un Bono por referido.
    FOREIGN KEY (id, obligation_kind) REFERENCES obligations (id, obligation_kind)
);

COMMENT ON TABLE periods IS
    'Subtipo de Obligación: tramo de un Contrato con su propio ciclo de validación y liberación. No se borran: un Periodo que no procede pasa a cancelled.';
COMMENT ON COLUMN periods.obligation_kind IS
    'Siempre ''period''. Existe solo para la llave foránea compuesta hacia obligations, que impide que este id sea también un Cobro de suscripción. No se usa en consultas.';
COMMENT ON COLUMN periods.period_kind IS
    'Tipo de Periodo dentro del Contrato: week (semana de Canvas), bonus (Bono por vistas de Canvas, al cierre) o video (un video de UGC clásico). No confundir con obligations.obligation_kind.';
COMMENT ON COLUMN periods.starts_on IS
    'El mes del Periodo, para el descuento de Embajadora, sale de aquí.';
COMMENT ON COLUMN periods.status IS
    'scheduled: todavía no se cobra. charge_failed: el cobro no pasó. funded: cobrado y congelado en la cuenta de la Creadora. validated: corre la ventana de 48 horas. objected: hay una Objeción abierta. settled: liberado lo validado y devuelto lo demás. cancelled: el Contrato terminó antes de cobrarlo.';
COMMENT ON COLUMN periods.agreed_pay_cents IS
    'Pago pactado de este Periodo, en MXN. Incluye la parte de los Servicios adicionales que le toca.';
COMMENT ON COLUMN periods.validated_pay_cents IS
    'Se llena al validar.';
COMMENT ON COLUMN periods.objection_deadline IS
    'Validación más 48 horas. Aplica a los tres tipos de Periodo.';
COMMENT ON COLUMN periods.holdback_release_due_on IS
    'Cuándo se paga la Reserva.';
COMMENT ON COLUMN periods.frozen_until_limit IS
    'Tope interno de 80 días congelado.';

-- Inmutable: solo INSERT.
CREATE TABLE subscription_charges (
    id                uuid PRIMARY KEY,
    obligation_kind   text NOT NULL DEFAULT 'subscription_charge'
                      CHECK (obligation_kind = 'subscription_charge'),
    subscription_id   uuid NOT NULL REFERENCES subscriptions (id),
    amount_cents      bigint NOT NULL,
    tax_cents         bigint NOT NULL,
    currency          text NOT NULL CHECK (currency IN ('MXN', 'USD')),
    covers_from       date NOT NULL,
    covers_to         date NOT NULL,
    stripe_invoice_id text NOT NULL UNIQUE,
    created_at        timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (id, obligation_kind) REFERENCES obligations (id, obligation_kind)
);

COMMENT ON TABLE subscription_charges IS
    'Inmutable. Subtipo de Obligación: el Cobro de suscripción. Guarda lo facturado; el dinero que de verdad se movió está en money_movements.';
COMMENT ON COLUMN subscription_charges.obligation_kind IS
    'Siempre ''subscription_charge''. Existe solo para la llave foránea compuesta hacia obligations, que impide que este id sea también un Periodo. No se usa en consultas.';
COMMENT ON COLUMN subscription_charges.amount_cents IS
    'Total facturado.';
COMMENT ON COLUMN subscription_charges.tax_cents IS
    'IVA incluido en el total.';

CREATE TABLE referral_bonuses (
    id                   uuid PRIMARY KEY,
    obligation_kind      text NOT NULL DEFAULT 'referral_bonus'
                         CHECK (obligation_kind = 'referral_bonus'),
    creator_id           uuid NOT NULL REFERENCES creators (id),
    brand_id             uuid NOT NULL UNIQUE REFERENCES brands (id),
    qualifying_period_id uuid NOT NULL REFERENCES periods (id),
    amount_cents         bigint NOT NULL,
    status               text NOT NULL DEFAULT 'pending_review'
                         CHECK (status IN ('pending_review', 'approved', 'rejected')),
    reviewed_by          text REFERENCES users (id),
    reviewed_at          timestamptz,
    rejection_reason     text,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now(),
    FOREIGN KEY (id, obligation_kind) REFERENCES obligations (id, obligation_kind),
    CONSTRAINT referral_bonuses_rejection_reason_only_rejected
        CHECK (rejection_reason IS NULL OR status = 'rejected')
);

COMMENT ON TABLE referral_bonuses IS
    'Subtipo de Obligación: el Bono por referido. Nace cuando la Marca referida paga su primer Periodo validado; un Admin lo aprueba o lo rechaza. No lleva Desglose.';
COMMENT ON COLUMN referral_bonuses.obligation_kind IS
    'Siempre ''referral_bonus''. Existe solo para la llave foránea compuesta hacia obligations, que impide que este id sea también un Periodo. No se usa en consultas.';
COMMENT ON COLUMN referral_bonuses.creator_id IS
    'Quien refirió.';
COMMENT ON COLUMN referral_bonuses.brand_id IS
    'Único: una Marca da un solo bono, una sola vez.';
COMMENT ON COLUMN referral_bonuses.qualifying_period_id IS
    'El primer Periodo validado y pagado de esa Marca, que es lo que hace nacer el bono.';
COMMENT ON COLUMN referral_bonuses.amount_cents IS
    'En MXN. Copiado de rate_cards.referral_bonus_cents al nacer.';
COMMENT ON COLUMN referral_bonuses.rejection_reason IS
    'Solo con rejected.';

-- Regla: toda Obligación tiene su fila de subtipo. (La llave foránea compuesta
-- ya impide que tenga más de una.)
--
-- Por qué es un trigger diferido y no un CHECK: la fila de obligations tiene
-- que existir antes que la del subtipo, por la llave foránea, así que la regla
-- no se puede revisar al insertar. Se revisa al terminar la transacción.
--
-- Cuándo corre: al COMMIT de cualquier transacción que inserte en obligations,
-- o que borre o cambie el id de una fila de subtipo.
--
-- Qué hace, en orden:
--   1. Toma el id de la Obligación afectada: el de la fila nueva si el cambio
--      fue en obligations, o el de la fila anterior si fue en un subtipo.
--   2. Lee de qué origen es. Si la Obligación ya no existe (se borró en la
--      misma transacción), no hay nada que revisar.
--   3. Busca su pareja en la tabla de ese origen.
--   4. Si no la encuentra, rechaza la transacción completa con un error.
--
-- Cómo lo ve la aplicación: el COMMIT (no el INSERT) falla con SQLSTATE 23514
-- (check_violation) y el nombre de restricción 'obligations_has_subtype'.
CREATE FUNCTION enforce_obligation_has_subtype() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    checked_id  uuid;
    found_kind  text;
    has_subtype boolean;
BEGIN
    IF TG_TABLE_NAME = 'obligations' THEN
        checked_id := NEW.id;
    ELSE
        checked_id := OLD.id;
    END IF;

    SELECT o.obligation_kind INTO found_kind
      FROM public.obligations o
     WHERE o.id = checked_id;
    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    -- Un origen nuevo agrega aquí su WHEN. Sin él, el ELSE lo rechaza.
    CASE found_kind
        WHEN 'period' THEN
            has_subtype := EXISTS (SELECT 1 FROM public.periods WHERE id = checked_id);
        WHEN 'subscription_charge' THEN
            has_subtype := EXISTS (SELECT 1 FROM public.subscription_charges WHERE id = checked_id);
        WHEN 'referral_bonus' THEN
            has_subtype := EXISTS (SELECT 1 FROM public.referral_bonuses WHERE id = checked_id);
        ELSE
            has_subtype := false;
    END CASE;

    IF NOT has_subtype THEN
        RAISE EXCEPTION 'La Obligación % (%) no tiene fila de subtipo', checked_id, found_kind
            USING ERRCODE    = 'check_violation',
                  CONSTRAINT = 'obligations_has_subtype',
                  TABLE      = 'obligations';
    END IF;

    RETURN NULL;
END;
$$;

-- Revisa cada Obligación nueva.
CREATE CONSTRAINT TRIGGER obligations_has_subtype
    AFTER INSERT ON obligations
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION enforce_obligation_has_subtype();

-- Revisa la Obligación de un Periodo que se borra o cambia de id.
CREATE CONSTRAINT TRIGGER periods_keep_obligation_subtype
    AFTER DELETE OR UPDATE OF id ON periods
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION enforce_obligation_has_subtype();

-- Lo mismo para un Cobro de suscripción.
CREATE CONSTRAINT TRIGGER subscription_charges_keep_obligation_subtype
    AFTER DELETE OR UPDATE OF id ON subscription_charges
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION enforce_obligation_has_subtype();

-- Lo mismo para un Bono por referido.
CREATE CONSTRAINT TRIGGER referral_bonuses_keep_obligation_subtype
    AFTER DELETE OR UPDATE OF id ON referral_bonuses
    DEFERRABLE INITIALLY DEFERRED
    FOR EACH ROW EXECUTE FUNCTION enforce_obligation_has_subtype();

COMMENT ON FUNCTION enforce_obligation_has_subtype() IS
    'Rechaza al COMMIT una Obligación sin fila de subtipo.';
COMMENT ON TRIGGER obligations_has_subtype ON obligations IS
    'Toda Obligación tiene su fila de subtipo; se revisa al COMMIT.';
COMMENT ON TRIGGER periods_keep_obligation_subtype ON periods IS
    'Borrar un Periodo o cambiar su id no puede dejar su Obligación sin subtipo; se revisa al COMMIT.';
COMMENT ON TRIGGER subscription_charges_keep_obligation_subtype ON subscription_charges IS
    'Borrar un Cobro de suscripción o cambiar su id no puede dejar su Obligación sin subtipo; se revisa al COMMIT.';
COMMENT ON TRIGGER referral_bonuses_keep_obligation_subtype ON referral_bonuses IS
    'Borrar un Bono por referido o cambiar su id no puede dejar su Obligación sin subtipo; se revisa al COMMIT.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
REVOKE EXECUTE ON FUNCTION enforce_obligation_has_subtype() FROM PUBLIC;

CREATE INDEX subscription_charges_subscription_id_idx ON subscription_charges (subscription_id);
CREATE INDEX referral_bonuses_creator_id_idx ON referral_bonuses (creator_id);

-- Interna: solo el servidor.
ALTER TABLE obligations ENABLE ROW LEVEL SECURITY;

ALTER TABLE periods ENABLE ROW LEVEL SECURITY;
CREATE POLICY periods_read ON periods FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT ON periods TO authenticated;

ALTER TABLE subscription_charges ENABLE ROW LEVEL SECURITY;
CREATE POLICY subscription_charges_read ON subscription_charges FOR SELECT TO authenticated
    USING (subscription_id IN (SELECT id FROM subscriptions));
GRANT SELECT ON subscription_charges TO authenticated;

ALTER TABLE referral_bonuses ENABLE ROW LEVEL SECURITY;
CREATE POLICY referral_bonuses_read ON referral_bonuses FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT (id, creator_id, brand_id, qualifying_period_id, amount_cents, status, reviewed_at,
              rejection_reason, created_at, updated_at) ON referral_bonuses TO authenticated;
