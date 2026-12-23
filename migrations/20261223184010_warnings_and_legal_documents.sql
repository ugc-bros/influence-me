-- Avisos, Apelaciones y documentos legales.

-- ---------------------------------------------------------------------------
-- Avisos y Apelaciones
-- ---------------------------------------------------------------------------

CREATE TABLE warnings (
    id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id      uuid NOT NULL REFERENCES creators (id),
    contract_id     uuid REFERENCES contracts (id),
    step            int NOT NULL CHECK (step BETWEEN 1 AND 5),
    reason          text NOT NULL,
    status          text NOT NULL DEFAULT 'active'
                    CHECK (status IN ('active', 'overturned', 'expired')),
    issued_by       text REFERENCES users (id),
    appeal_deadline timestamptz NOT NULL,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE warnings IS
    'Avisos a una Creadora. La consecuencia sale del escalón del Aviso active más alto de la Creadora, no de cuántos Avisos tiene.';
COMMENT ON COLUMN warnings.step IS
    'Escalón, del 1 al 5: 1 baja en las búsquedas; 2 dos semanas sin Contratos nuevos; 3 termina el Contrato y baja un Nivel; 4 suspensión de 90 días; 5 baja definitiva. El de un Aviso nuevo es el del Aviso active más alto de la Creadora, más 1.';
COMMENT ON COLUMN warnings.status IS
    'overturned: lo anuló una Apelación. expired: fue válido pero ya no cuenta en la escalera.';
COMMENT ON COLUMN warnings.issued_by IS
    'Nulo si fue automático.';
COMMENT ON COLUMN warnings.appeal_deadline IS
    'Fin de los 5 días para apelar.';

CREATE TABLE appeals (
    id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    warning_id  uuid NOT NULL UNIQUE REFERENCES warnings (id),
    statement   text NOT NULL,
    status      text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'accepted', 'rejected')),
    resolved_by text REFERENCES users (id),
    resolved_at timestamptz,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE appeals IS
    'Apelación de un Aviso. Una por Aviso.';

-- creator_level_changes se creó en la migración de identidad, antes que warnings.
ALTER TABLE creator_level_changes
    ADD CONSTRAINT creator_level_changes_warning_id_fkey
    FOREIGN KEY (warning_id) REFERENCES warnings (id);

-- ---------------------------------------------------------------------------
-- Documentos legales
-- ---------------------------------------------------------------------------
-- Ninguna de estas tablas se borra: los documentos se conservan 10 años.

CREATE TABLE legal_templates (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE legal_templates IS
    'Las plantillas de documentos legales.';

-- Inmutable: solo INSERT.
CREATE TABLE legal_template_versions (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    template_id  uuid NOT NULL REFERENCES legal_templates (id),
    version      int NOT NULL,
    file_key     text NOT NULL,
    sha256       text NOT NULL,
    published_at timestamptz NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    UNIQUE (template_id, version)
);

COMMENT ON TABLE legal_template_versions IS
    'Inmutable. Cada versión del texto de una plantilla.';

-- Inmutable: solo INSERT.
CREATE TABLE terms_acceptances (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id             text NOT NULL REFERENCES users (id),
    template_version_id uuid NOT NULL REFERENCES legal_template_versions (id),
    brand_id            uuid REFERENCES brands (id),
    ip                  inet NOT NULL,
    user_agent          text NOT NULL,
    accepted_at         timestamptz NOT NULL DEFAULT now(),
    created_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE terms_acceptances IS
    'Inmutable. Aceptación con casilla de una versión de plantilla.';
COMMENT ON COLUMN terms_acceptances.brand_id IS
    'La Marca a cuyo nombre aceptó, si aplica.';

CREATE TABLE signed_documents (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    contract_id          uuid NOT NULL REFERENCES contracts (id),
    template_version_id  uuid NOT NULL REFERENCES legal_template_versions (id),
    provider             text NOT NULL,
    provider_document_id text NOT NULL,
    file_key             text NOT NULL,
    sha256               text NOT NULL,
    status               text NOT NULL DEFAULT 'pending'
                         CHECK (status IN ('pending', 'completed', 'voided', 'expired')),
    completed_at         timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE signed_documents IS
    'Documento firmado de un Contrato. Independiente del proveedor de firma.';
COMMENT ON COLUMN signed_documents.provider IS
    'Proveedor de firma. Un Contrato aceptado con un clic dentro de la plataforma lleva internal.';
COMMENT ON COLUMN signed_documents.status IS
    'pending: faltan firmas. completed: firmaron todos; se llena completed_at. voided: se anuló antes de completarse. expired: venció el plazo para firmar.';

-- Inmutable: solo INSERT.
CREATE TABLE document_signers (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    signed_document_id uuid NOT NULL REFERENCES signed_documents (id),
    user_id            text NOT NULL REFERENCES users (id),
    party              text NOT NULL CHECK (party IN ('brand', 'creator', 'platform')),
    method             text NOT NULL,
    ip                 inet NOT NULL,
    signed_at          timestamptz NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE document_signers IS
    'Inmutable. Una fila por firmante de un documento.';

-- Inmutable: solo INSERT.
CREATE TABLE document_evidences (
    id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    signed_document_id uuid NOT NULL REFERENCES signed_documents (id),
    type               text NOT NULL,
    file_key           text NOT NULL,
    sha256             text NOT NULL,
    issued_at          timestamptz NOT NULL,
    created_at         timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE document_evidences IS
    'Inmutable. Respaldos de un documento firmado: constancia de conservación, certificado del proveedor.';

-- Términos de la plataforma.

-- Sus versiones se publican en migraciones aparte.
INSERT INTO legal_templates (key, name) VALUES ('platform_terms', 'Términos de la plataforma');

-- Aceptar dos veces lo mismo no crea otra fila. También sirve para revisar en
-- cada petición si el Usuario ya aceptó.
ALTER TABLE terms_acceptances
    ADD CONSTRAINT terms_acceptances_user_version_brand_key
    UNIQUE NULLS NOT DISTINCT (user_id, template_version_id, brand_id);

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
CREATE INDEX warnings_creator_id_idx ON warnings (creator_id);
CREATE INDEX signed_documents_contract_id_idx ON signed_documents (contract_id);
CREATE INDEX document_signers_signed_document_id_idx ON document_signers (signed_document_id);
CREATE INDEX document_evidences_signed_document_id_idx ON document_evidences (signed_document_id);

ALTER TABLE warnings ENABLE ROW LEVEL SECURITY;
CREATE POLICY warnings_read ON warnings FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT (id, creator_id, contract_id, step, reason, status, appeal_deadline, created_at, updated_at) ON warnings TO authenticated;

ALTER TABLE appeals ENABLE ROW LEVEL SECURITY;
CREATE POLICY appeals_read ON appeals FOR SELECT TO authenticated
    USING (warning_id IN (SELECT id FROM warnings));
GRANT SELECT (id, warning_id, statement, status, resolved_at, created_at, updated_at) ON appeals TO authenticated;

ALTER TABLE legal_templates ENABLE ROW LEVEL SECURITY;
CREATE POLICY legal_templates_read ON legal_templates FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON legal_templates TO authenticated;

ALTER TABLE legal_template_versions ENABLE ROW LEVEL SECURITY;
CREATE POLICY legal_template_versions_read ON legal_template_versions FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON legal_template_versions TO authenticated;

ALTER TABLE terms_acceptances ENABLE ROW LEVEL SECURITY;
CREATE POLICY terms_acceptances_read ON terms_acceptances FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));
GRANT SELECT ON terms_acceptances TO authenticated;

ALTER TABLE signed_documents ENABLE ROW LEVEL SECURITY;
CREATE POLICY signed_documents_read ON signed_documents FOR SELECT TO authenticated
    USING (contract_id IN (SELECT id FROM contracts));
GRANT SELECT ON signed_documents TO authenticated;

-- Sin la IP: la otra parte del Contrato también lee estas filas.
ALTER TABLE document_signers ENABLE ROW LEVEL SECURITY;
CREATE POLICY document_signers_read ON document_signers FOR SELECT TO authenticated
    USING (signed_document_id IN (SELECT id FROM signed_documents));
GRANT SELECT (id, signed_document_id, user_id, party, method, signed_at, created_at) ON document_signers TO authenticated;

ALTER TABLE document_evidences ENABLE ROW LEVEL SECURITY;
CREATE POLICY document_evidences_read ON document_evidences FOR SELECT TO authenticated
    USING (signed_document_id IN (SELECT id FROM signed_documents));
GRANT SELECT ON document_evidences TO authenticated;
