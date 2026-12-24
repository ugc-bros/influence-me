-- Acceso: la fila de cada cuenta, los términos vigentes y los límites de Admin.
--
-- Las funciones de public solo las ejecuta el servidor (service_role). Las de
-- private son para las políticas.

-- ---------------------------------------------------------------------------
-- Términos vigentes
-- ---------------------------------------------------------------------------

-- La versión más alta que ya se publicó. Sin ninguna, no hay nada que aceptar.
CREATE FUNCTION private.current_terms() RETURNS SETOF public.legal_template_versions
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT v.*
      FROM public.legal_template_versions v
      JOIN public.legal_templates t ON t.id = v.template_id
     WHERE t.key = 'platform_terms' AND v.published_at <= now()
     ORDER BY v.version DESC
     LIMIT 1
$$;

CREATE FUNCTION private.terms_pending(account_id text) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT EXISTS (
        SELECT 1 FROM private.current_terms() v
         WHERE NOT EXISTS (SELECT 1 FROM public.terms_acceptances a
                            WHERE a.user_id = account_id AND a.template_version_id = v.id))
$$;

CREATE FUNCTION public.current_terms()
RETURNS TABLE (id uuid, version int, file_key text, sha256 text, published_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT v.id, v.version, v.file_key, v.sha256, v.published_at FROM private.current_terms() v
$$;

-- outcome: accepted, outdated o not_published. Aceptar otra vez conserva la
-- primera fecha.
CREATE FUNCTION public.accept_terms(account_id text, version_id text, client_ip inet, client_agent text)
RETURNS TABLE (outcome text, template_version_id uuid, accepted_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
    current_id uuid := (SELECT v.id FROM private.current_terms() v);
BEGIN
    IF current_id IS NULL THEN
        RETURN QUERY SELECT 'not_published', NULL::uuid, NULL::timestamptz;
    ELSIF lower(version_id) <> current_id::text THEN
        RETURN QUERY SELECT 'outdated', NULL::uuid, NULL::timestamptz;
    ELSE
        INSERT INTO public.terms_acceptances (user_id, template_version_id, ip, user_agent)
        VALUES (account_id, current_id, client_ip, client_agent)
        ON CONFLICT ON CONSTRAINT terms_acceptances_user_version_brand_key DO NOTHING;
        RETURN QUERY
            SELECT 'accepted', a.template_version_id, a.accepted_at
              FROM public.terms_acceptances a
             WHERE a.user_id = account_id AND a.template_version_id = current_id AND a.brand_id IS NULL;
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- La fila de cada cuenta
-- ---------------------------------------------------------------------------

-- Se llama en cada petición con sesión. La primera vez crea la fila de users
-- con los datos de la cuenta. Sin filas: la cuenta ya no existe.
CREATE FUNCTION public.open_session(account_id text)
RETURNS TABLE (status text, terms_pending boolean, is_admin boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
#variable_conflict use_column
DECLARE
    account_email text;
    account_name  text;
BEGIN
    IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = account_id) THEN
        SELECT a.email, a.name INTO account_email, account_name FROM auth."user" a WHERE a.id = account_id;
        IF NOT FOUND THEN
            RETURN;
        END IF;

        -- El correo pudo ser de otra cuenta. Si esa cuenta ya no existe, su
        -- fila queda dada de baja; si cambió de correo, se pone al día. Una
        -- fila suspendida conserva el correo: borrar la cuenta no la libera.
        UPDATE public.users u
           SET status = 'deleted', updated_at = now()
         WHERE lower(u.email) = lower(account_email) AND u.status = 'active'
           AND NOT EXISTS (SELECT 1 FROM auth."user" a WHERE a.id = u.id);
        UPDATE public.users u
           SET email = a.email, updated_at = now()
          FROM auth."user" a
         WHERE a.id = u.id AND lower(u.email) = lower(account_email) AND lower(a.email) <> lower(account_email);

        INSERT INTO public.users (id, email, display_name)
        VALUES (account_id, account_email,
                COALESCE(NULLIF(btrim(account_name), ''), split_part(account_email, '@', 1)))
        ON CONFLICT DO NOTHING;
        IF NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = account_id) THEN
            RETURN QUERY SELECT 'suspended', false, false;
            RETURN;
        END IF;
    END IF;

    RETURN QUERY
        SELECT u.status, private.terms_pending(u.id),
               EXISTS (SELECT 1 FROM public.staff_members s WHERE s.user_id = u.id AND s.status = 'active')
          FROM public.users u
         WHERE u.id = account_id;
END
$$;

-- ---------------------------------------------------------------------------
-- Límites de la sesión de un Admin
-- ---------------------------------------------------------------------------

CREATE TABLE admin_sessions (
    session_id    text PRIMARY KEY,
    staff_user_id text NOT NULL REFERENCES staff_members (user_id),
    started_at    timestamptz NOT NULL,
    last_used_at  timestamptz NOT NULL,
    created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX admin_sessions_staff_user_id_idx ON admin_sessions (staff_user_id);

COMMENT ON TABLE admin_sessions IS
    'Uso de cada sesión de un Admin, para cerrarla a los 30 minutos sin uso o a las 8 horas. La sesión es de Amplify Auth: aquí no hay tokens y una fila no da acceso.';
COMMENT ON COLUMN admin_sessions.session_id IS
    'El id de la sesión en Amplify Auth, que va en el token como sid.';
COMMENT ON COLUMN admin_sessions.started_at IS
    'Cuándo se abrió la sesión en Amplify Auth. También es la última vez que el Admin se identificó: volver a identificarse abre otra sesión.';
COMMENT ON COLUMN admin_sessions.last_used_at IS
    'Último uso. Se renueva como máximo una vez por minuto.';

-- Interna: sin políticas ni permisos para el navegador.
ALTER TABLE admin_sessions ENABLE ROW LEVEL SECURITY;

-- outcome: active, expired o unknown. Con unknown, el servidor pregunta a
-- Amplify Auth cuándo se abrió la sesión y vuelve a llamar con esa fecha. El
-- primer uso cuenta desde que se abrió, así que quien pasa a ser Admin con una
-- sesión vieja tiene que volver a entrar.
CREATE FUNCTION public.use_admin_session(account_id text, auth_session_id text, auth_started_at timestamptz DEFAULT NULL)
RETURNS TABLE (outcome text, recently_identified boolean)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    used public.admin_sessions;
BEGIN
    IF auth_started_at IS NOT NULL THEN
        DELETE FROM public.admin_sessions s
         WHERE s.staff_user_id = account_id AND s.started_at <= now() - interval '8 hours';
        INSERT INTO public.admin_sessions (session_id, staff_user_id, started_at, last_used_at)
        VALUES (auth_session_id, account_id, auth_started_at, auth_started_at)
        ON CONFLICT DO NOTHING;
    END IF;

    SELECT * INTO used FROM public.admin_sessions s
     WHERE s.session_id = auth_session_id AND s.staff_user_id = account_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'unknown', false;
    ELSIF used.last_used_at <= now() - interval '30 minutes' OR used.started_at <= now() - interval '8 hours' THEN
        RETURN QUERY SELECT 'expired', false;
    ELSE
        UPDATE public.admin_sessions s SET last_used_at = now()
         WHERE s.session_id = auth_session_id AND s.last_used_at < now() - interval '1 minute';
        RETURN QUERY SELECT 'active', used.started_at > now() - interval '10 minutes';
    END IF;
END
$$;

-- ---------------------------------------------------------------------------
-- Bloqueo en las políticas
-- ---------------------------------------------------------------------------

-- Falso para una persona suspendida o dada de baja y para quien no ha aceptado
-- los términos vigentes. Quien aún no tiene fila en users solo pasa si su
-- correo no es el de alguien suspendido.
CREATE FUNCTION private.can_use_app() RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT NOT EXISTS (SELECT 1 FROM public.users u WHERE u.id = (SELECT auth.uid()) AND u.status <> 'active')
       AND NOT EXISTS (SELECT 1 FROM public.users u
                        WHERE u.status = 'suspended' AND lower(u.email) = lower((SELECT auth.jwt()) ->> 'email'))
       AND NOT private.terms_pending((SELECT auth.uid()))
$$;

REVOKE EXECUTE ON FUNCTION private.current_terms(), private.terms_pending(text), private.can_use_app() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.can_use_app() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.current_terms(), public.accept_terms(text, text, inet, text),
    public.open_session(text), public.use_admin_session(text, text, timestamptz) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.current_terms(), public.accept_terms(text, text, inet, text),
    public.open_session(text), public.use_admin_session(text, text, timestamptz) TO service_role;

-- Una política restrictiva se suma a las que ya tiene cada tabla: hay que
-- cumplir las dos. Quedan fuera las tablas que hacen falta para leer y aceptar
-- los términos, y creator_profiles, que tiene perfiles públicos.
-- Una tabla nueva con permisos para authenticated necesita la suya.
DO $$
DECLARE
    name text;
BEGIN
    FOR name IN
        SELECT DISTINCT p.tablename FROM pg_catalog.pg_policies p
         WHERE p.schemaname = 'public'
           AND p.tablename NOT IN ('users', 'legal_templates', 'legal_template_versions', 'terms_acceptances', 'creator_profiles')
    LOOP
        EXECUTE format('CREATE POLICY can_use_app ON public.%I AS RESTRICTIVE FOR ALL TO authenticated
            USING ((SELECT private.can_use_app())) WITH CHECK ((SELECT private.can_use_app()))', name);
    END LOOP;
END
$$;

CREATE POLICY can_use_app_select ON creator_profiles AS RESTRICTIVE FOR SELECT TO authenticated
    USING (is_public OR (SELECT private.can_use_app()));
CREATE POLICY can_use_app_insert ON creator_profiles AS RESTRICTIVE FOR INSERT TO authenticated
    WITH CHECK ((SELECT private.can_use_app()));
CREATE POLICY can_use_app_update ON creator_profiles AS RESTRICTIVE FOR UPDATE TO authenticated
    USING ((SELECT private.can_use_app())) WITH CHECK ((SELECT private.can_use_app()));
CREATE POLICY can_use_app_delete ON creator_profiles AS RESTRICTIVE FOR DELETE TO authenticated
    USING ((SELECT private.can_use_app()));

COMMENT ON TABLE staff_members IS
    'Admins. Un Admin es el mismo Usuario, con el mismo login; no hay bandera is_admin. Entra con los mismos métodos que cualquier Usuario.';
