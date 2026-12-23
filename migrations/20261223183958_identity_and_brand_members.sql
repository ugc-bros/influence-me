-- Identidad, perfiles y equipo.
--
-- Convenciones: id uuid con gen_random_uuid(), estados en text con
-- CHECK, created_at en toda tabla y updated_at en las editables. Las tablas
-- inmutables (solo INSERT) no llevan updated_at. updated_at lo escribe la
-- aplicación: no hay trigger que lo mantenga.

-- ---------------------------------------------------------------------------
-- Usuarios y acceso
-- ---------------------------------------------------------------------------

CREATE TABLE users (
    id           text PRIMARY KEY,
    email        text NOT NULL,
    display_name text NOT NULL,
    status       text NOT NULL DEFAULT 'active'
                 CHECK (status IN ('active', 'suspended', 'deleted')),
    time_zone    text,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

-- Único sin distinguir mayúsculas. Quien se dio de baja puede volver a
-- registrarse con el mismo correo: entra con otra cuenta y otra fila.
CREATE UNIQUE INDEX users_email_key ON users (lower(email)) WHERE status <> 'deleted';

COMMENT ON TABLE users IS
    'Persona que inicia sesión. Sin columna de rol: es Creadora si tiene fila en creators, opera una Marca si la tiene en brand_members y es Admin si tiene fila activa en staff_members.';
COMMENT ON COLUMN users.id IS
    'El mismo id de su cuenta en auth."user", que es lo que devuelve auth.uid(). Sin llave foránea a propósito: borrar la cuenta no borra esta fila, y esta fila no impide borrar la cuenta.';
COMMENT ON COLUMN users.status IS
    'suspended: bloqueo de acceso por seguridad, distinto de la suspensión de una Creadora o de una Marca. deleted: dado de baja; la fila se conserva porque los documentos legales se guardan 10 años.';
COMMENT ON COLUMN users.time_zone IS
    'Nombre IANA de su zona horaria. Solo sirve para mostrar fechas; nunca decide dinero, plazos ni documentos. Nulo significa la zona del negocio.';

-- ---------------------------------------------------------------------------
-- Creadoras
-- ---------------------------------------------------------------------------

CREATE TABLE creators (
    id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id              text NOT NULL UNIQUE REFERENCES users (id),
    username             text NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]+$'),
    display_name         text NOT NULL,
    level                text NOT NULL DEFAULT 'bronze'
                         CHECK (level IN ('bronze', 'silver', 'gold')),
    status               text NOT NULL DEFAULT 'onboarding'
                         CHECK (status IN ('onboarding', 'in_review', 'active', 'suspended', 'banned')),
    suspended_until      timestamptz,
    state                text,
    languages            text[] NOT NULL DEFAULT '{}',
    tagline              text CHECK (char_length(tagline) <= 90),
    bio                  text CHECK (char_length(bio) <= 300),
    accent_color         text,
    has_rfc              boolean NOT NULL DEFAULT false,
    referral_code        text NOT NULL UNIQUE,
    academy_certified_at timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creators IS
    'Perfil público de la Creadora. Nada de esta tabla es privado.';
COMMENT ON COLUMN creators.username IS
    'Nombre de usuario de su página pública (/@username). El CHECK solo admite minúsculas, así que el UNIQUE no distingue mayúsculas.';
COMMENT ON COLUMN creators.level IS
    'Nivel actual. El historial está en creator_level_changes.';
COMMENT ON COLUMN creators.status IS
    'in_review: envió su perfil a revisión; un Admin la aprueba (active) o la rechaza (onboarding). suspended: Aviso de escalón 4. banned: baja definitiva.';
COMMENT ON COLUMN creators.suspended_until IS
    'Fin de la suspensión de 90 días del Aviso de escalón 4. Nulo si no está suspendida.';
COMMENT ON COLUMN creators.state IS
    'Estado de la república; nunca la ciudad.';
COMMENT ON COLUMN creators.has_rfc IS
    'Copia de conveniencia; la verdad está en creator_tax_profiles.';
COMMENT ON COLUMN creators.referral_code IS
    'Código de su liga de referido. Con él se sabe qué Marcas trajo.';
COMMENT ON COLUMN creators.academy_certified_at IS
    'Cuándo obtuvo el certificado de la academia. Sustituye al video de prueba para enviarse a revisión.';

CREATE TABLE creator_test_videos (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id     uuid NOT NULL REFERENCES creators (id),
    position       int  NOT NULL CHECK (position IN (1, 2)),
    video_asset_id text NOT NULL,
    reviewed_by    text REFERENCES users (id),
    reviewed_at    timestamptz,
    review_note    text,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now(),
    UNIQUE (creator_id, position)
);

COMMENT ON TABLE creator_test_videos IS
    'Videos de prueba que la Creadora graba al registrarse, con un brief de ejemplo.';
COMMENT ON COLUMN creator_test_videos.position IS
    '1 o 2. El primero es obligatorio para enviarse a revisión; el segundo es opcional.';
COMMENT ON COLUMN creator_test_videos.video_asset_id IS
    'Identificador en el servicio de video.';
COMMENT ON COLUMN creator_test_videos.reviewed_by IS
    'El Admin que lo evaluó (permiso creator.verify). Nulo mientras nadie lo evalúa.';

CREATE TABLE creator_private_details (
    creator_id           uuid PRIMARY KEY REFERENCES creators (id),
    legal_first_name     text NOT NULL,
    legal_last_name      text NOT NULL,
    birth_date           date NOT NULL,
    phone                text,
    city                 text,
    identity_verified_at timestamptz,
    created_at           timestamptz NOT NULL DEFAULT now(),
    updated_at           timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creator_private_details IS
    'Datos de la Creadora que nunca salen en público.';
COMMENT ON COLUMN creator_private_details.birth_date IS
    'Para validar los 18 años.';
COMMENT ON COLUMN creator_private_details.identity_verified_at IS
    'Cuándo Stripe dio por validada su identidad. Es requisito para enviar su perfil a revisión.';

CREATE TABLE creator_tax_profiles (
    creator_id   uuid PRIMARY KEY REFERENCES creators (id),
    rfc          text NOT NULL UNIQUE,
    curp         text,
    legal_name   text NOT NULL,
    tax_regime   text NOT NULL,
    zip_code     text NOT NULL,
    consented_at timestamptz NOT NULL,
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creator_tax_profiles IS
    'Datos fiscales de la Creadora. La fila existe solo si dio su RFC.';
COMMENT ON COLUMN creator_tax_profiles.legal_name IS
    'Como aparece en su constancia.';
COMMENT ON COLUMN creator_tax_profiles.consented_at IS
    'Consentimiento aparte para tratar sus Datos fiscales.';

CREATE TABLE creator_payout_accounts (
    creator_id                 uuid PRIMARY KEY REFERENCES creators (id),
    stripe_account_id          text NOT NULL UNIQUE,
    details_submitted          boolean NOT NULL DEFAULT false,
    transfers_status           text NOT NULL
                               CHECK (transfers_status IN ('active', 'inactive', 'pending')),
    payouts_enabled            boolean NOT NULL DEFAULT false,
    disabled_reason            text,
    requirements_currently_due text[] NOT NULL DEFAULT '{}',
    requirements_past_due      text[] NOT NULL DEFAULT '{}',
    requirements_deadline      timestamptz,
    synced_at                  timestamptz NOT NULL,
    created_at                 timestamptz NOT NULL DEFAULT now(),
    updated_at                 timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creator_payout_accounts IS
    'Cuenta de pago de la Creadora: su cuenta conectada de Stripe y una copia de su estado. Solo la escribe el proceso que atiende los avisos de Stripe, sobrescribiendo la fila completa.';
COMMENT ON COLUMN creator_payout_accounts.stripe_account_id IS
    'Cuenta conectada (acct_…); la CLABE vive ahí. Siempre liquida en MXN.';
COMMENT ON COLUMN creator_payout_accounts.details_submitted IS
    'Si ya terminó su alta en Stripe. Falso: hay que mandarla de vuelta a completarla.';
COMMENT ON COLUMN creator_payout_accounts.transfers_status IS
    'Copia de capabilities.transfers. Solo con active se le puede transferir dinero.';
COMMENT ON COLUMN creator_payout_accounts.payouts_enabled IS
    'Si ya se le puede pagar a su banco.';
COMMENT ON COLUMN creator_payout_accounts.disabled_reason IS
    'Por qué Stripe deshabilitó la cuenta. Sin CHECK: la lista es de Stripe y puede crecer.';
COMMENT ON COLUMN creator_payout_accounts.requirements_currently_due IS
    'Nombres de los datos que Stripe todavía le pide. Vacío si no falta nada.';
COMMENT ON COLUMN creator_payout_accounts.requirements_past_due IS
    'Los que ya vencieron y tienen la cuenta deshabilitada.';
COMMENT ON COLUMN creator_payout_accounts.synced_at IS
    'Cuándo se consultó la cuenta a Stripe por última vez.';

-- Inmutable: solo INSERT.
CREATE TABLE creator_level_changes (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id uuid NOT NULL REFERENCES creators (id),
    from_level text CHECK (from_level IN ('bronze', 'silver', 'gold')),
    to_level   text NOT NULL CHECK (to_level IN ('bronze', 'silver', 'gold')),
    reason     text NOT NULL
               CHECK (reason IN ('initial', 'monthly_review', 'fast_track', 'founder_gold',
                                 'warning', 'fraud', 'appeal')),
    -- La llave foránea a warnings se agrega en la migración de cumplimiento,
    -- cuando esa tabla ya existe.
    warning_id uuid,
    decided_by text REFERENCES users (id),
    created_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE creator_level_changes IS
    'Inmutable. Historial de cambios de Nivel. Se inserta en la misma transacción que actualiza creators.level; la última fila de cada Creadora coincide con su Nivel actual.';
COMMENT ON COLUMN creator_level_changes.from_level IS
    'Nulo en la asignación inicial.';
COMMENT ON COLUMN creator_level_changes.warning_id IS
    'El Aviso que causó el cambio, si viene de uno. Sirve para deshacerlo si una Apelación lo anula.';
COMMENT ON COLUMN creator_level_changes.decided_by IS
    'El Admin que lo decidió. Nulo si fue automático.';

-- ---------------------------------------------------------------------------
-- Marcas
-- ---------------------------------------------------------------------------

-- brands ya existía con un solo dueño por fila (owner_id). Ahora el acceso sale
-- de brand_members. Las Marcas que ya había quedan en México y en pesos.
ALTER TABLE brands
    ALTER COLUMN website_url DROP NOT NULL,
    ALTER COLUMN category DROP NOT NULL,
    ALTER COLUMN category DROP DEFAULT,
    ADD COLUMN logo_file_key          text,
    ADD COLUMN country                text NOT NULL DEFAULT 'MX',
    ADD COLUMN charge_currency        text NOT NULL DEFAULT 'MXN' CHECK (charge_currency IN ('MXN', 'USD')),
    ADD COLUMN stripe_customer_id     text UNIQUE,
    ADD COLUMN referred_by_creator_id uuid REFERENCES creators (id),
    ADD COLUMN onboarding_step        text
               CHECK (onboarding_step IN ('goal', 'experience', 'target', 'website',
                                          'research', 'plan', 'build')),
    ADD COLUMN status                 text NOT NULL DEFAULT 'onboarding'
               CHECK (status IN ('onboarding', 'active', 'suspended', 'closed'));
-- Una Marca nueva siempre dice su país y su moneda.
ALTER TABLE brands
    ALTER COLUMN country DROP DEFAULT,
    ALTER COLUMN charge_currency DROP DEFAULT;

COMMENT ON TABLE brands IS
    'Marca que contrata Creadoras.';
COMMENT ON COLUMN brands.category IS
    'Se llena desde su liga en el onboarding.';
COMMENT ON COLUMN brands.logo_file_key IS
    'Llave del logo en el almacenamiento de archivos, p. ej. brands/<id>/logo.png.';
COMMENT ON COLUMN brands.country IS
    'MX o código del país.';
COMMENT ON COLUMN brands.charge_currency IS
    'Moneda de cobro. Se copia a cada Contrato al firmar.';
COMMENT ON COLUMN brands.stripe_customer_id IS
    'Cliente (cus_…) dentro de la cuenta de la plataforma. La tarjeta guardada vive en Stripe.';
COMMENT ON COLUMN brands.referred_by_creator_id IS
    'La Creadora por cuya liga de referido se registró la Marca. Se llena al crear la Marca y no cambia. De aquí sale el Bono por referido.';
COMMENT ON COLUMN brands.onboarding_step IS
    'Paso actual de los 7 del onboarding. Nulo cuando terminó.';

CREATE TABLE brand_roles (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id   uuid REFERENCES brands (id),
    key        text NOT NULL,
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE NULLS NOT DISTINCT (brand_id, key)
);

COMMENT ON TABLE brand_roles IS
    'Roles de los Miembros dentro de una Marca. Separados de los roles de staff a propósito.';
COMMENT ON COLUMN brand_roles.brand_id IS
    'Nulo significa rol de sistema (owner, member), compartido por todas las Marcas.';

CREATE TABLE brand_permissions (
    key         text PRIMARY KEY,
    description text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE brand_permissions IS
    'Permisos que un rol de Marca puede conceder.';

CREATE TABLE brand_role_permissions (
    role_id        uuid NOT NULL REFERENCES brand_roles (id),
    permission_key text NOT NULL REFERENCES brand_permissions (key),
    created_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (role_id, permission_key)
);

COMMENT ON TABLE brand_role_permissions IS
    'Qué permisos concede cada rol de Marca.';

CREATE TABLE brand_members (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id   uuid NOT NULL REFERENCES brands (id),
    user_id    text NOT NULL REFERENCES users (id),
    role_id    uuid NOT NULL REFERENCES brand_roles (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (brand_id, user_id)
);

COMMENT ON TABLE brand_members IS
    'Miembros de una Marca. Toda Marca tiene al menos un Miembro con el rol owner; lo valida la aplicación, no la base.';

CREATE TABLE brand_tax_profiles (
    brand_id   uuid PRIMARY KEY REFERENCES brands (id),
    rfc        text NOT NULL,
    legal_name text NOT NULL,
    tax_regime text NOT NULL,
    zip_code   text NOT NULL,
    cfdi_use   text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE brand_tax_profiles IS
    'Datos fiscales de la Marca, separados de su perfil.';
COMMENT ON COLUMN brand_tax_profiles.rfc IS
    'Genérico para extranjeras.';
COMMENT ON COLUMN brand_tax_profiles.legal_name IS
    'Razón social.';
COMMENT ON COLUMN brand_tax_profiles.tax_regime IS
    'Clave del catálogo del SAT.';
COMMENT ON COLUMN brand_tax_profiles.zip_code IS
    'Domicilio fiscal.';
COMMENT ON COLUMN brand_tax_profiles.cfdi_use IS
    'Clave del catálogo del SAT.';

-- Permisos y roles de sistema con los que arranca toda Marca.
INSERT INTO brand_permissions (key, description) VALUES
    ('subscription.manage', 'Administrar la Suscripción y el Plan de la Marca.'),
    ('members.manage',      'Invitar y quitar Miembros, y cambiar su Rol.'),
    ('campaigns.manage',    'Crear, publicar y cerrar Campañas.'),
    ('contracts.sign',      'Firmar Contratos a nombre de la Marca.');

INSERT INTO brand_roles (brand_id, key, name) VALUES
    (NULL, 'owner',  'Dueño'),
    (NULL, 'member', 'Miembro');

-- Dueño: todos los permisos.
INSERT INTO brand_role_permissions (role_id, permission_key)
SELECT r.id, p.key
  FROM brand_roles r
 CROSS JOIN brand_permissions p
 WHERE r.brand_id IS NULL AND r.key = 'owner';

-- Miembro: maneja Campañas y firma Contratos.
INSERT INTO brand_role_permissions (role_id, permission_key)
SELECT r.id, p.key
  FROM brand_roles r
  JOIN brand_permissions p ON p.key IN ('campaigns.manage', 'contracts.sign')
 WHERE r.brand_id IS NULL AND r.key = 'member';

-- ---------------------------------------------------------------------------
-- Usuarios y dueños que ya existían
-- ---------------------------------------------------------------------------

INSERT INTO users (id, email, display_name, created_at)
SELECT id, email, COALESCE(NULLIF(btrim(name), ''), split_part(email, '@', 1)), "createdAt"
  FROM auth."user";

INSERT INTO brand_members (brand_id, user_id, role_id)
SELECT b.id, b.owner_id, r.id
  FROM brands b
  JOIN brand_roles r ON r.brand_id IS NULL AND r.key = 'owner';

DROP POLICY brands_select_own ON brands;
DROP POLICY brands_insert_own ON brands;
DROP POLICY brands_update_own ON brands;
DROP POLICY brands_delete_own ON brands;
ALTER TABLE brands
    DROP COLUMN owner_id,
    DROP COLUMN plan,
    DROP COLUMN target_audience,
    DROP COLUMN value_proposition,
    DROP COLUMN tone;

-- ---------------------------------------------------------------------------
-- Portafolio
-- ---------------------------------------------------------------------------

CREATE TABLE niches (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE sectors (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE formats (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    is_active  boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE niches  IS 'Catálogo de nichos. Lo mantiene el Admin.';
COMMENT ON TABLE sectors IS 'Catálogo de sectores. Lo mantiene el Admin.';
COMMENT ON TABLE formats IS 'Catálogo de formatos de video. Lo mantiene el Admin.';

CREATE TABLE creator_niches (
    creator_id uuid NOT NULL REFERENCES creators (id),
    niche_id   uuid NOT NULL REFERENCES niches (id),
    created_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (creator_id, niche_id)
);

COMMENT ON TABLE creator_niches IS 'Nichos de cada Creadora.';

CREATE TABLE social_accounts (
    id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id          uuid NOT NULL REFERENCES creators (id),
    platform            text NOT NULL CHECK (platform IN ('tiktok', 'instagram', 'youtube')),
    handle              text NOT NULL,
    url                 text NOT NULL,
    external_account_id text,
    verification        text NOT NULL CHECK (verification IN ('connected', 'declared')),
    created_at          timestamptz NOT NULL DEFAULT now(),
    updated_at          timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE social_accounts IS
    'Cuentas de TikTok, Instagram o YouTube de la Creadora.';
COMMENT ON COLUMN social_accounts.handle IS
    'El @ en esa red.';
COMMENT ON COLUMN social_accounts.verification IS
    'connected: ligada por la API de la red. declared: la Creadora la declaró.';

CREATE TABLE portfolio_videos (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id     uuid NOT NULL REFERENCES creators (id),
    video_asset_id text,
    source_url     text,
    brand_name     text NOT NULL,
    product_name   text NOT NULL,
    format_id      uuid NOT NULL REFERENCES formats (id),
    sector_id      uuid NOT NULL REFERENCES sectors (id),
    language       text NOT NULL,
    verification   text NOT NULL CHECK (verification IN ('verified', 'declared')),
    is_featured    boolean NOT NULL DEFAULT false,
    position       int NOT NULL,
    -- La llave foránea a contracts se agrega en la migración de contratos.
    contract_id    uuid,
    created_at     timestamptz NOT NULL DEFAULT now(),
    updated_at     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE portfolio_videos IS
    'Videos de la galería de la Creadora, hasta 24 (lo valida la aplicación). Las cifras calculables no se guardan.';
COMMENT ON COLUMN portfolio_videos.video_asset_id IS
    'Identificador en el servicio de video.';
COMMENT ON COLUMN portfolio_videos.contract_id IS
    'El Contrato de la plataforma del que salió el video, si salió de uno.';

-- ---------------------------------------------------------------------------
-- Equipo de la plataforma (staff)
-- ---------------------------------------------------------------------------

CREATE TABLE staff_members (
    user_id         text PRIMARY KEY REFERENCES users (id),
    status          text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'disabled')),
    created_by      text NOT NULL REFERENCES users (id),
    disabled_at     timestamptz,
    disabled_reason text,
    created_at      timestamptz NOT NULL DEFAULT now(),
    updated_at      timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE staff_members IS
    'Admins. Un Admin es el mismo Usuario, con el mismo login; no hay bandera is_admin. Solo entra con Google del dominio de la empresa (lo valida la aplicación).';
COMMENT ON COLUMN staff_members.created_by IS
    'Quién lo dio de alta.';

CREATE TABLE staff_roles (
    id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    key        text NOT NULL UNIQUE,
    name       text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE staff_roles IS
    'Roles del staff. Separados de los roles de Marca: un error al asignar un rol de Marca no puede dar permisos de plataforma.';

CREATE TABLE staff_permissions (
    key         text PRIMARY KEY,
    description text NOT NULL,
    created_at  timestamptz NOT NULL DEFAULT now(),
    updated_at  timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE staff_permissions IS
    'Permisos que un rol de staff puede conceder.';

CREATE TABLE staff_role_permissions (
    role_id        uuid NOT NULL REFERENCES staff_roles (id),
    permission_key text NOT NULL REFERENCES staff_permissions (key),
    created_at     timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (role_id, permission_key)
);

COMMENT ON TABLE staff_role_permissions IS
    'Qué permisos concede cada rol de staff.';

CREATE TABLE staff_member_roles (
    staff_user_id text NOT NULL REFERENCES staff_members (user_id),
    role_id       uuid NOT NULL REFERENCES staff_roles (id),
    granted_by    text NOT NULL REFERENCES users (id),
    granted_at    timestamptz NOT NULL DEFAULT now(),
    created_at    timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (staff_user_id, role_id)
);

COMMENT ON TABLE staff_member_roles IS
    'Roles de cada Admin. Cada alta o baja de rol también va a admin_audit_log.';

-- Roles y permisos con los que arranca el staff. Qué permisos lleva cada rol
-- no está definido: staff_role_permissions arranca vacía.
INSERT INTO staff_roles (key, name) VALUES
    ('support',    'Soporte'),
    ('finance',    'Finanzas'),
    ('superadmin', 'Superadmin');

INSERT INTO staff_permissions (key, description) VALUES
    ('creator.verify',       'Verificar Creadoras: aprobar o rechazar su perfil y evaluar su video de prueba.'),
    ('objection.resolve',    'Resolver Objeciones.'),
    ('warning.issue',        'Emitir Avisos.'),
    ('appeal.resolve',       'Resolver Apelaciones.'),
    ('justified_day.review', 'Revisar los Días justificados que llevan comprobante.'),
    ('rate_card.publish',    'Publicar una versión de la Tabla de tarifas.'),
    ('tax_data.read',        'Leer Datos fiscales; cada lectura queda en la bitácora.'),
    ('impersonate',          'Abrir una sesión de Impersonación.'),
    ('staff.manage',         'Dar de alta y de baja Admins, y asignar sus roles.');

-- Solo INSERT, salvo ended_at.
CREATE TABLE impersonation_sessions (
    id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    staff_user_id  text NOT NULL REFERENCES staff_members (user_id),
    target_user_id text NOT NULL REFERENCES users (id),
    reason         text NOT NULL CHECK (btrim(reason) <> ''),
    read_only      boolean NOT NULL,
    started_at     timestamptz NOT NULL DEFAULT now(),
    expires_at     timestamptz NOT NULL,
    ended_at       timestamptz,
    created_at     timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT impersonation_sessions_max_60_minutes
        CHECK (expires_at > started_at AND expires_at <= started_at + interval '60 minutes')
);

COMMENT ON TABLE impersonation_sessions IS
    'Inmutable salvo ended_at. Sesiones en que un Admin actúa como otro Usuario. Durante una Impersonación nunca se muestran los Datos fiscales.';
COMMENT ON COLUMN impersonation_sessions.target_user_id IS
    'La aplicación impide impersonar a otro Admin.';
COMMENT ON COLUMN impersonation_sessions.expires_at IS
    'Como máximo 60 minutos después de started_at.';
COMMENT ON COLUMN impersonation_sessions.ended_at IS
    'Única columna que se actualiza.';

-- Inmutable: solo INSERT. Lo garantiza el trigger de abajo.
CREATE TABLE admin_audit_log (
    id                       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    occurred_at              timestamptz NOT NULL DEFAULT now(),
    actor_user_id            text NOT NULL REFERENCES users (id),
    impersonation_session_id uuid REFERENCES impersonation_sessions (id),
    action                   text NOT NULL,
    target_type              text NOT NULL,
    target_id                text NOT NULL,
    before                   jsonb,
    after                    jsonb,
    reason                   text,
    ip                       inet NOT NULL,
    user_agent               text NOT NULL,
    request_id               text NOT NULL,
    created_at               timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE admin_audit_log IS
    'Inmutable. Bitácora: una fila por cada acción de un Admin, incluidas las lecturas de Datos fiscales.';
COMMENT ON COLUMN admin_audit_log.action IS
    'warning.issued, tax_data.read, objection.resolved, etc.';
COMMENT ON COLUMN admin_audit_log.target_type IS
    'Tipo del objeto afectado. Con target_id es la única referencia polimórfica del esquema.';
COMMENT ON COLUMN admin_audit_log.target_id IS
    'Referencia sin llave foránea: es un log, no una relación. Es texto porque también guarda ids de Usuario.';
COMMENT ON COLUMN admin_audit_log.before IS
    'Sin datos personales en claro. De una lectura de RFC se registra que ocurrió, no el valor.';
COMMENT ON COLUMN admin_audit_log.after IS
    'Sin datos personales en claro.';

-- Regla: la bitácora de admin no se edita ni se borra.
--
-- Por qué en la base: es la evidencia de lo que hizo el staff, y tiene que
-- conservarse aunque el cambio lo intente un script de corrección o alguien
-- desde psql. Revocar UPDATE y DELETE al rol de la aplicación no alcanza: el
-- dueño de la tabla conserva esos permisos.
--
-- Qué hace: rechaza cualquier UPDATE, DELETE o TRUNCATE sobre admin_audit_log.
--
-- Cómo lo ve la aplicación: la sentencia falla con SQLSTATE 23514
-- (check_violation) y el nombre de restricción 'admin_audit_log_immutable'.
CREATE FUNCTION reject_admin_audit_log_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
    RAISE EXCEPTION 'La bitácora de admin no se edita ni se borra (%)', TG_OP
        USING ERRCODE    = 'check_violation',
              CONSTRAINT = 'admin_audit_log_immutable',
              TABLE      = 'admin_audit_log';
END;
$$;

-- Rechaza cada fila que se intente editar o borrar.
CREATE TRIGGER admin_audit_log_immutable
    BEFORE UPDATE OR DELETE ON admin_audit_log
    FOR EACH ROW EXECUTE FUNCTION reject_admin_audit_log_change();

-- TRUNCATE no pasa por las filas: necesita su propio trigger, por sentencia.
CREATE TRIGGER admin_audit_log_no_truncate
    BEFORE TRUNCATE ON admin_audit_log
    FOR EACH STATEMENT EXECUTE FUNCTION reject_admin_audit_log_change();

COMMENT ON FUNCTION reject_admin_audit_log_change() IS
    'Rechaza UPDATE, DELETE y TRUNCATE sobre admin_audit_log.';
COMMENT ON TRIGGER admin_audit_log_immutable ON admin_audit_log IS
    'La bitácora de admin no se edita ni se borra.';
COMMENT ON TRIGGER admin_audit_log_no_truncate ON admin_audit_log IS
    'La bitácora de admin no se vacía con TRUNCATE.';

-- ---------------------------------------------------------------------------
-- Permisos y RLS
-- ---------------------------------------------------------------------------
-- Estas tablas son de solo lectura para quien inició sesión, y cada quien lee lo
-- suyo. Escribir en ellas es del servidor; cada ruta abre lo que necesite. La
-- excepción es brands: su dueño cambia el perfil público de la Marca.
-- Sin GRANT ni política, la tabla queda cerrada para el navegador.

-- Funciones que usan las políticas. Leen brand_members y creators sin pasar por
-- sus políticas, porque si no la de brand_members se llamaría a sí misma.
-- Viven en un esquema que la API de datos no publica, y solo devuelven lo de
-- quien llama.
CREATE SCHEMA private;
GRANT USAGE ON SCHEMA private TO authenticated;

CREATE FUNCTION private.my_brand_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT brand_id FROM public.brand_members WHERE user_id = (SELECT auth.uid())
$$;

CREATE FUNCTION private.my_owned_brand_ids() RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT m.brand_id
      FROM public.brand_members m
      JOIN public.brand_roles r ON r.id = m.role_id
     WHERE m.user_id = (SELECT auth.uid()) AND r.brand_id IS NULL AND r.key = 'owner'
$$;

CREATE FUNCTION private.my_creator_id() RETURNS uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT id FROM public.creators WHERE user_id = (SELECT auth.uid())
$$;

REVOKE EXECUTE ON FUNCTION private.my_brand_ids(), private.my_owned_brand_ids(), private.my_creator_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.my_brand_ids(), private.my_owned_brand_ids(), private.my_creator_id() TO authenticated;
REVOKE EXECUTE ON FUNCTION reject_admin_audit_log_change() FROM PUBLIC;

-- Las columnas por las que filtran las políticas.
CREATE INDEX brand_members_user_id_idx ON brand_members (user_id);
CREATE INDEX social_accounts_creator_id_idx ON social_accounts (creator_id);
CREATE INDEX portfolio_videos_creator_id_idx ON portfolio_videos (creator_id);

REVOKE ALL ON brands FROM authenticated;
CREATE POLICY brands_read ON brands FOR SELECT TO authenticated
    USING (id IN (SELECT private.my_brand_ids()));
CREATE POLICY brands_update ON brands FOR UPDATE TO authenticated
    USING (id IN (SELECT private.my_owned_brand_ids()))
    WITH CHECK (id IN (SELECT private.my_owned_brand_ids()));
GRANT SELECT (id, name, website_url, category, logo_file_key, country, charge_currency,
              onboarding_step, status, created_at, updated_at) ON brands TO authenticated;
GRANT UPDATE (name, website_url, category, updated_at) ON brands TO authenticated;

ALTER TABLE users ENABLE ROW LEVEL SECURITY;
CREATE POLICY users_read ON users FOR SELECT TO authenticated
    USING (id = (SELECT auth.uid()));
GRANT SELECT ON users TO authenticated;

ALTER TABLE creators ENABLE ROW LEVEL SECURITY;
CREATE POLICY creators_read ON creators FOR SELECT TO authenticated
    USING (user_id = (SELECT auth.uid()));
GRANT SELECT ON creators TO authenticated;

ALTER TABLE creator_private_details ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_private_details_read ON creator_private_details FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON creator_private_details TO authenticated;

ALTER TABLE creator_tax_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_tax_profiles_read ON creator_tax_profiles FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON creator_tax_profiles TO authenticated;

ALTER TABLE creator_payout_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_payout_accounts_read ON creator_payout_accounts FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT (creator_id, details_submitted, transfers_status, payouts_enabled,
              requirements_currently_due, requirements_past_due, requirements_deadline, synced_at) ON creator_payout_accounts TO authenticated;

ALTER TABLE creator_test_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_test_videos_read ON creator_test_videos FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT (id, creator_id, position, video_asset_id, reviewed_at, created_at, updated_at) ON creator_test_videos TO authenticated;

ALTER TABLE creator_niches ENABLE ROW LEVEL SECURITY;
CREATE POLICY creator_niches_read ON creator_niches FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON creator_niches TO authenticated;

ALTER TABLE social_accounts ENABLE ROW LEVEL SECURITY;
CREATE POLICY social_accounts_read ON social_accounts FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON social_accounts TO authenticated;

ALTER TABLE portfolio_videos ENABLE ROW LEVEL SECURITY;
CREATE POLICY portfolio_videos_read ON portfolio_videos FOR SELECT TO authenticated
    USING (creator_id = (SELECT private.my_creator_id()));
GRANT SELECT ON portfolio_videos TO authenticated;

ALTER TABLE brand_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_members_read ON brand_members FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_brand_ids()));
GRANT SELECT ON brand_members TO authenticated;

ALTER TABLE brand_tax_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_tax_profiles_read ON brand_tax_profiles FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_owned_brand_ids()));
GRANT SELECT ON brand_tax_profiles TO authenticated;

ALTER TABLE brand_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_roles_read ON brand_roles FOR SELECT TO authenticated
    USING (brand_id IS NULL OR brand_id IN (SELECT private.my_brand_ids()));
GRANT SELECT ON brand_roles TO authenticated;

ALTER TABLE brand_role_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_role_permissions_read ON brand_role_permissions FOR SELECT TO authenticated
    USING (role_id IN (SELECT id FROM brand_roles));
GRANT SELECT ON brand_role_permissions TO authenticated;

-- Catálogos: los lee cualquiera con sesión.
ALTER TABLE brand_permissions ENABLE ROW LEVEL SECURITY;
CREATE POLICY brand_permissions_read ON brand_permissions FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON brand_permissions TO authenticated;

ALTER TABLE niches ENABLE ROW LEVEL SECURITY;
CREATE POLICY niches_read ON niches FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON niches TO authenticated;

ALTER TABLE sectors ENABLE ROW LEVEL SECURITY;
CREATE POLICY sectors_read ON sectors FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON sectors TO authenticated;

ALTER TABLE formats ENABLE ROW LEVEL SECURITY;
CREATE POLICY formats_read ON formats FOR SELECT TO authenticated
    USING (true);
GRANT SELECT ON formats TO authenticated;

-- Internas: solo el servidor.
ALTER TABLE creator_level_changes ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_role_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_member_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE impersonation_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE admin_audit_log ENABLE ROW LEVEL SECURITY;
