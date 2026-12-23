-- Entregas, validación y Objeciones.

CREATE TABLE deliverables (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id    uuid NOT NULL REFERENCES contracts (id),
    period_id      uuid NOT NULL REFERENCES periods (id),
    sequence       int NOT NULL,
    due_at         timestamptz NOT NULL,
    status         text NOT NULL DEFAULT 'pending'
                   CHECK (status IN ('pending', 'submitted', 'changes_requested',
                                     'approved', 'missed', 'excused')),
    validation     text CHECK (validation IN ('valid', 'invalid')),
    validated_by   text REFERENCES users (id),
    invalid_reason text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (contract_id, sequence)
);

COMMENT ON TABLE deliverables IS
    'Entregas de un Contrato. En UGC clásico, cada Entrega tiene su propio Periodo.';
COMMENT ON COLUMN deliverables.status IS
    'UGC clásico usa pending, submitted, changes_requested y approved. Canvas solo pending y submitted: la Marca no aprueba. En los dos, missed es una Entrega que no llegó a tiempo y excused una que cayó en un Día justificado.';
COMMENT ON COLUMN deliverables.validation IS
    'Se llena al validar. En UGC clásico queda valid al aprobarse; solo una Objeción resuelta a favor de la Marca la pasa a invalid. En Canvas la pone la plataforma al validar la semana.';
COMMENT ON COLUMN deliverables.validated_by IS
    'Nulo si la validación fue automática.';

-- Solo INSERT, salvo la decisión, que se escribe una sola vez.
CREATE TABLE deliverable_versions (
    id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    deliverable_id   uuid NOT NULL REFERENCES deliverables (id),
    round            int NOT NULL CHECK (round BETWEEN 0 AND 3),
    video_asset_id   text NOT NULL,
    submitted_at     timestamptz NOT NULL DEFAULT now(),
    decision         text CHECK (decision IN ('approved', 'changes_requested', 'auto_approved')),
    decision_comment text,
    decided_by       text REFERENCES users (id),
    decided_at       timestamptz,
    created_at       timestamptz NOT NULL DEFAULT now(),
    UNIQUE (deliverable_id, round)
);

COMMENT ON TABLE deliverable_versions IS
    'Inmutable salvo la decisión, que se escribe una sola vez. Solo UGC clásico: una fila por ronda de un video.';
COMMENT ON COLUMN deliverable_versions.round IS
    'La ronda 0 es la original.';
COMMENT ON COLUMN deliverable_versions.video_asset_id IS
    'Identificador en el servicio de video.';

CREATE TABLE publications (
    id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    deliverable_id    uuid NOT NULL UNIQUE REFERENCES deliverables (id),
    social_account_id uuid NOT NULL REFERENCES social_accounts (id),
    platform          text NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube')),
    url               text NOT NULL,
    external_post_id  text NOT NULL,
    published_at      timestamptz NOT NULL,
    created_at        timestamptz NOT NULL DEFAULT now(),
    updated_at        timestamptz NOT NULL DEFAULT now(),
    -- El mismo video no se registra dos veces.
    UNIQUE (platform, external_post_id)
);

COMMENT ON TABLE publications IS
    'Solo Canvas: la Publicación en redes de una Entrega. Una por Entrega.';

-- Inmutable: solo INSERT.
CREATE TABLE view_readings (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    publication_id uuid NOT NULL REFERENCES publications (id),
    read_at        timestamptz NOT NULL,
    views          bigint NOT NULL,
    likes          bigint NOT NULL,
    comments       bigint NOT NULL,
    shares         bigint NOT NULL,
    source         text NOT NULL CHECK (source IN ('public_scrape', 'connected_api')),
    created_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE view_readings IS
    'Inmutable. Lecturas de vistas de una Publicación. Es la tabla que más va a crecer: unas 2 a 4 filas al día por Publicación.';

CREATE TABLE objections (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    period_id       uuid NOT NULL REFERENCES periods (id),
    raised_by       text NOT NULL REFERENCES users (id),
    reason_code     text NOT NULL,
    description     text NOT NULL,
    status          text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'upheld', 'rejected')),
    resolved_by     text REFERENCES users (id),
    resolved_at     timestamptz,
    resolution_note text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE objections IS
    'Objeción de la Marca a un Periodo validado, dentro de sus 48 horas.';
COMMENT ON COLUMN objections.reason_code IS
    'Motivo del Contrato; "no me gustó" no existe como opción.';
COMMENT ON COLUMN objections.status IS
    'upheld si al menos una de sus Entregas lo está; rejected si ninguna.';

CREATE TABLE objection_deliverables (
    objection_id   uuid NOT NULL REFERENCES objections (id),
    deliverable_id uuid NOT NULL REFERENCES deliverables (id),
    upheld         boolean,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (objection_id, deliverable_id)
);

COMMENT ON TABLE objection_deliverables IS
    'Entregas objetadas y el resultado de cada una. En un Periodo bonus lo objetado es la Publicación de esa Entrega: sus vistas dejan de contar y la Entrega sigue válida.';
COMMENT ON COLUMN objection_deliverables.upheld IS
    'Nulo mientras la Objeción está abierta; verdadero si el Admin le dio la razón a la Marca en esa Entrega; falso si no.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
-- Las ven las dos partes del Contrato, sin los ids de los Admins.

CREATE INDEX view_readings_publication_id_idx ON view_readings (publication_id);
CREATE INDEX objections_period_id_idx ON objections (period_id);

ALTER TABLE deliverables ENABLE ROW LEVEL SECURITY;
CREATE POLICY deliverables_read ON deliverables FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT (id, contract_id, period_id, sequence, due_at, status, validation, invalid_reason,
              created_at, updated_at) ON deliverables TO authenticated;

ALTER TABLE deliverable_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY deliverable_versions_read ON deliverable_versions FOR SELECT TO authenticated
    USING (deliverable_id IN (SELECT id FROM deliverables));
GRANT SELECT ON deliverable_versions TO authenticated;

ALTER TABLE publications ENABLE ROW LEVEL SECURITY;
CREATE POLICY publications_read ON publications FOR SELECT TO authenticated
    USING (deliverable_id IN (SELECT id FROM deliverables));
GRANT SELECT ON publications TO authenticated;

ALTER TABLE view_readings ENABLE ROW LEVEL SECURITY;
CREATE POLICY view_readings_read ON view_readings FOR SELECT TO authenticated
    USING (publication_id IN (SELECT id FROM publications));
GRANT SELECT ON view_readings TO authenticated;

ALTER TABLE objections ENABLE ROW LEVEL SECURITY;
CREATE POLICY objections_read ON objections FOR SELECT TO authenticated
    USING (period_id IN (SELECT id FROM periods));
GRANT SELECT (id, period_id, raised_by, reason_code, description, status, resolved_at,
              resolution_note, created_at, updated_at) ON objections TO authenticated;

ALTER TABLE objection_deliverables ENABLE ROW LEVEL SECURITY;
CREATE POLICY objection_deliverables_read ON objection_deliverables FOR SELECT TO authenticated
    USING (objection_id IN (SELECT id FROM objections));
GRANT SELECT ON objection_deliverables TO authenticated;
