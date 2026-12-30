-- Invitaciones de Miembro de Marca, lectura de Miembros y bloqueo al crear
-- perfil de Creadora.
--
-- El navegador nunca escribe en brand_member_invitations; solo los Miembros
-- con members.manage pueden leer las de su Marca.
--
-- Orden estricto de bloqueos para evitar interbloqueos entre operaciones
-- concurrentes: users -> brands -> brand_member_invitations.

-- ---------------------------------------------------------------------------
-- Tabla de invitaciones y RLS
-- ---------------------------------------------------------------------------

CREATE TABLE brand_member_invitations (
    id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    brand_id     uuid NOT NULL REFERENCES brands (id),
    email        text NOT NULL CHECK (btrim(email) <> ''),
    role_id      uuid NOT NULL REFERENCES brand_roles (id),
    invited_by   text NOT NULL REFERENCES users (id),
    status       text NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled', 'expired')),
    expires_at   timestamptz NOT NULL,
    responded_at timestamptz,
    responded_by text REFERENCES users (id),
    created_at   timestamptz NOT NULL DEFAULT now(),
    updated_at   timestamptz NOT NULL DEFAULT now(),
    CONSTRAINT brand_member_invitations_expires_after_created
        CHECK (expires_at > created_at),
    CONSTRAINT brand_member_invitations_responded_at_matches_status
        CHECK ((status IN ('pending', 'expired') AND responded_at IS NULL)
            OR (status IN ('accepted', 'declined', 'cancelled') AND responded_at IS NOT NULL))
);

-- Una sola invitación pendiente por correo (sin distinguir mayúsculas) y Marca.
CREATE UNIQUE INDEX brand_member_invitations_one_pending
    ON brand_member_invitations (brand_id, lower(email))
    WHERE status = 'pending';

CREATE INDEX brand_member_invitations_email_pending_idx
    ON brand_member_invitations (lower(email))
    WHERE status = 'pending';

CREATE INDEX brand_member_invitations_brand_id_idx
    ON brand_member_invitations (brand_id);

COMMENT ON TABLE brand_member_invitations IS
    'Invitaciones para sumarse a una Marca con un Rol. Vencen a los 7 días y nunca exponen datos de la Marca a terceros.';
COMMENT ON COLUMN brand_member_invitations.email IS
    'Correo invitado en minúsculas. Al aceptar o listar se compara contra auth."user".email, no contra users.email.';
COMMENT ON COLUMN brand_member_invitations.responded_by IS
    'Quien aceptó, rechazó o canceló la invitación. Nulo mientras sigue pendiente o si venció.';

CREATE FUNCTION private.my_brands_with_permission(required_permission text) RETURNS SETOF uuid
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT m.brand_id
      FROM public.brand_members m
      JOIN public.brand_role_permissions p ON p.role_id = m.role_id
     WHERE m.user_id = (SELECT auth.uid())
       AND p.permission_key = required_permission
$$;

REVOKE EXECUTE ON FUNCTION private.my_brands_with_permission(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION private.my_brands_with_permission(text) TO authenticated;

ALTER TABLE brand_member_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY can_use_app ON brand_member_invitations AS RESTRICTIVE FOR ALL TO authenticated
    USING ((SELECT private.can_use_app()))
    WITH CHECK ((SELECT private.can_use_app()));

CREATE POLICY brand_member_invitations_read ON brand_member_invitations FOR SELECT TO authenticated
    USING (brand_id IN (SELECT private.my_brands_with_permission('members.manage')));

GRANT SELECT ON brand_member_invitations TO authenticated;

-- ---------------------------------------------------------------------------
-- Crear perfil de Creadora con bloqueo de Usuario
-- ---------------------------------------------------------------------------

-- Aparta la fila de users antes de revisar brand_members, con el mismo bloqueo
-- que usan create_brand y accept_brand_member_invitation. Solo la ejecuta el
-- servidor (service_role). outcome: saved, already_creator,
-- already_brand_member o username_taken.
CREATE FUNCTION public.create_creator(
    account_id text,
    new_username text,
    new_display_name text,
    new_country text,
    new_state text,
    new_languages text[],
    new_tagline text,
    new_bio text,
    new_referral_code text)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SET search_path = '' AS $$
DECLARE
    created  public.creators;
    violated text;
BEGIN
    PERFORM 1 FROM public.users u WHERE u.id = account_id FOR UPDATE;
    IF EXISTS (SELECT 1 FROM public.creators c WHERE c.user_id = account_id) THEN
        RETURN QUERY SELECT 'already_creator', NULL::jsonb;
        RETURN;
    END IF;
    IF EXISTS (SELECT 1 FROM public.brand_members m WHERE m.user_id = account_id) THEN
        RETURN QUERY SELECT 'already_brand_member', NULL::jsonb;
        RETURN;
    END IF;

    BEGIN
        INSERT INTO public.creators
               (user_id, username, display_name, country, state, languages, tagline, bio, referral_code)
        VALUES (account_id, new_username, new_display_name, new_country, new_state,
                COALESCE(new_languages, '{}'), new_tagline, new_bio, new_referral_code)
        RETURNING * INTO created;
    EXCEPTION WHEN unique_violation THEN
        GET STACKED DIAGNOSTICS violated = CONSTRAINT_NAME;
        IF violated = 'creators_username_key' THEN
            RETURN QUERY SELECT 'username_taken', NULL::jsonb;
            RETURN;
        ELSIF violated = 'creators_user_id_key' THEN
            RETURN QUERY SELECT 'already_creator', NULL::jsonb;
            RETURN;
        END IF;
        RAISE;
    END;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'id', created.id,
        'username', created.username,
        'display_name', created.display_name,
        'country', created.country,
        'state', created.state,
        'languages', to_jsonb(created.languages),
        'tagline', created.tagline,
        'bio', created.bio,
        'niches', '[]'::jsonb,
        'social_accounts', '[]'::jsonb,
        'status', created.status,
        'level', created.level,
        'referral_code', created.referral_code,
        'has_rfc', created.has_rfc,
        'academy_certified_at', created.academy_certified_at);
END
$$;

-- ---------------------------------------------------------------------------
-- Miembros e invitaciones de una Marca
-- ---------------------------------------------------------------------------

-- Miembros vigentes de una Marca. Quien borró su cuenta (users.status = deleted
-- o cuenta activa cuya fila en auth."user" ya no existe) no aparece; un Usuario
-- suspendido sí.
CREATE FUNCTION public.list_brand_members(target_brand_id uuid)
RETURNS TABLE (user_id text, display_name text, email text, role jsonb)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT u.id AS user_id,
           u.display_name,
           COALESCE(a.email, u.email) AS email,
           jsonb_build_object('key', r.key, 'name', r.name) AS role
      FROM public.brand_members m
      JOIN public.users u ON u.id = m.user_id
      JOIN public.brand_roles r ON r.id = m.role_id
      LEFT JOIN auth."user" a ON a.id = u.id
     WHERE m.brand_id = target_brand_id
       AND (u.status = 'suspended' OR (u.status = 'active' AND a.id IS NOT NULL))
$$;

-- Invitaciones pendientes y no vencidas de una Marca, las más recientes primero.
CREATE FUNCTION public.list_brand_member_invitations(target_brand_id uuid)
RETURNS TABLE (
    id uuid,
    email text,
    role jsonb,
    invited_by jsonb,
    expires_at timestamptz,
    created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT i.id,
           i.email,
           jsonb_build_object('key', r.key, 'name', r.name) AS role,
           jsonb_build_object('user_id', inviter.id, 'display_name', inviter.display_name) AS invited_by,
           i.expires_at,
           i.created_at
      FROM public.brand_member_invitations i
      JOIN public.brand_roles r ON r.id = i.role_id
      JOIN public.users inviter ON inviter.id = i.invited_by
     WHERE i.brand_id = target_brand_id
       AND i.status = 'pending'
       AND i.expires_at > now()
     ORDER BY i.created_at DESC, i.id
$$;

-- Crea una invitación de Miembro. Aparta la Marca con FOR UPDATE para que dos
-- peticiones simultáneas no rebasen el límite ni dupliquen el mismo correo.
-- Sin Suscripción abierta el límite es 1 (solo el dueño); una terminada cuenta
-- como no tener.
-- outcome: saved, brand_not_found, permission_required, invalid_role_key,
-- role_not_allowed, already_member, invitation_exists o member_limit_reached.
CREATE FUNCTION public.create_brand_member_invitation(
    target_brand_id uuid,
    actor_user_id text,
    target_email text,
    target_role_key text)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor_role_id uuid;
    offered_role  public.brand_roles;
    member_limit  int;
    used_slots    bigint;
    issued_at     timestamptz := now();
    normalized    text := lower(target_email);
    created       public.brand_member_invitations;
    inviter_name  text;
BEGIN
    PERFORM 1 FROM public.brands b WHERE b.id = target_brand_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'brand_not_found', NULL::jsonb;
        RETURN;
    END IF;

    SELECT m.role_id INTO actor_role_id
      FROM public.brand_members m
     WHERE m.brand_id = target_brand_id AND m.user_id = actor_user_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'brand_not_found', NULL::jsonb;
        RETURN;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.brand_role_permissions p
         WHERE p.role_id = actor_role_id AND p.permission_key = 'members.manage'
    ) THEN
        RETURN QUERY SELECT 'permission_required', NULL::jsonb;
        RETURN;
    END IF;

    -- El Rol debe existir en la Marca o ser de sistema (el de sistema prevalece).
    SELECT r.* INTO offered_role
      FROM public.brand_roles r
     WHERE r.key = target_role_key
       AND (r.brand_id IS NULL OR r.brand_id = target_brand_id)
     ORDER BY r.brand_id IS NOT NULL
     LIMIT 1;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invalid_role_key', NULL::jsonb;
        RETURN;
    END IF;

    -- Nadie puede invitar con un Rol que tenga permisos que quien llama no tiene.
    IF EXISTS (
        SELECT 1
          FROM public.brand_role_permissions target_p
         WHERE target_p.role_id = offered_role.id
           AND NOT EXISTS (
               SELECT 1
                 FROM public.brand_role_permissions actor_p
                WHERE actor_p.role_id = actor_role_id
                  AND actor_p.permission_key = target_p.permission_key
           )
    ) THEN
        RETURN QUERY SELECT 'role_not_allowed', NULL::jsonb;
        RETURN;
    END IF;

    -- Vence las pendientes expiradas para liberar su lugar y permitir re-invitar.
    UPDATE public.brand_member_invitations i
       SET status = 'expired', updated_at = issued_at
     WHERE i.brand_id = target_brand_id
       AND i.status = 'pending'
       AND i.expires_at <= issued_at;

    IF EXISTS (
        SELECT 1
          FROM public.brand_members m
          JOIN public.users u ON u.id = m.user_id
          LEFT JOIN auth."user" a ON a.id = u.id
         WHERE m.brand_id = target_brand_id
           AND (u.status = 'suspended' OR (u.status = 'active' AND a.id IS NOT NULL))
           AND lower(COALESCE(a.email, u.email)) = normalized
    ) THEN
        RETURN QUERY SELECT 'already_member', NULL::jsonb;
        RETURN;
    END IF;

    IF EXISTS (
        SELECT 1
          FROM public.brand_member_invitations i
         WHERE i.brand_id = target_brand_id
           AND i.status = 'pending'
           AND lower(i.email) = normalized
    ) THEN
        RETURN QUERY SELECT 'invitation_exists', NULL::jsonb;
        RETURN;
    END IF;

    SELECT v.max_members INTO member_limit
      FROM public.subscriptions s
      JOIN public.plan_versions v ON v.id = s.plan_version_id
     WHERE s.brand_id = target_brand_id
       AND s.status <> 'ended'
     LIMIT 1;
    IF NOT FOUND THEN
        member_limit := 1;
    END IF;

    IF member_limit IS NOT NULL THEN
        SELECT (
            SELECT count(*)
              FROM public.brand_members m
              JOIN public.users u ON u.id = m.user_id
              LEFT JOIN auth."user" a ON a.id = u.id
             WHERE m.brand_id = target_brand_id
               AND (u.status = 'suspended' OR (u.status = 'active' AND a.id IS NOT NULL))
        ) + (
            SELECT count(*)
              FROM public.brand_member_invitations i
             WHERE i.brand_id = target_brand_id
               AND i.status = 'pending'
               AND i.expires_at > issued_at
        ) INTO used_slots;

        IF used_slots >= member_limit THEN
            RETURN QUERY SELECT 'member_limit_reached', NULL::jsonb;
            RETURN;
        END IF;
    END IF;

    INSERT INTO public.brand_member_invitations
           (brand_id, email, role_id, invited_by, status, expires_at, created_at, updated_at)
    VALUES (target_brand_id, normalized, offered_role.id, actor_user_id, 'pending',
            issued_at + interval '7 days', issued_at, issued_at)
    RETURNING * INTO created;

    SELECT u.display_name INTO inviter_name FROM public.users u WHERE u.id = actor_user_id;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'id', created.id,
        'email', created.email,
        'role', jsonb_build_object('key', offered_role.key, 'name', offered_role.name),
        'invited_by', jsonb_build_object('user_id', actor_user_id, 'display_name', inviter_name),
        'expires_at', created.expires_at,
        'created_at', created.created_at);
END
$$;

-- Cancela una invitación pendiente de la Marca y libera su lugar.
-- outcome: saved, brand_not_found, permission_required, invitation_not_found,
-- invitation_expired o invitation_not_pending.
CREATE FUNCTION public.cancel_brand_member_invitation(
    target_brand_id uuid,
    actor_user_id text,
    target_invitation_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    actor_role_id uuid;
    inv           public.brand_member_invitations;
BEGIN
    PERFORM 1 FROM public.brands b WHERE b.id = target_brand_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'brand_not_found';
        RETURN;
    END IF;

    SELECT m.role_id INTO actor_role_id
      FROM public.brand_members m
     WHERE m.brand_id = target_brand_id AND m.user_id = actor_user_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'brand_not_found';
        RETURN;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM public.brand_role_permissions p
         WHERE p.role_id = actor_role_id AND p.permission_key = 'members.manage'
    ) THEN
        RETURN QUERY SELECT 'permission_required';
        RETURN;
    END IF;

    SELECT * INTO inv
      FROM public.brand_member_invitations i
     WHERE i.id = target_invitation_id AND i.brand_id = target_brand_id
       FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found';
        RETURN;
    END IF;

    IF inv.status = 'expired' THEN
        RETURN QUERY SELECT 'invitation_expired';
        RETURN;
    END IF;
    IF inv.status <> 'pending' THEN
        RETURN QUERY SELECT 'invitation_not_pending';
        RETURN;
    END IF;
    IF inv.expires_at <= now() THEN
        UPDATE public.brand_member_invitations i
           SET status = 'expired', updated_at = now()
         WHERE i.id = target_invitation_id;
        RETURN QUERY SELECT 'invitation_expired';
        RETURN;
    END IF;

    UPDATE public.brand_member_invitations i
       SET status = 'cancelled',
           responded_at = now(),
           responded_by = actor_user_id,
           updated_at = now()
     WHERE i.id = target_invitation_id;

    RETURN QUERY SELECT 'saved';
END
$$;

-- ---------------------------------------------------------------------------
-- Invitaciones vistas y respondidas por la persona invitada
-- ---------------------------------------------------------------------------

-- Solo las invitaciones pendientes y vigentes cuyo correo coincide con el
-- correo actual de la cuenta en auth."user". No devuelve brand_id ni otros
-- datos de la Marca.
CREATE FUNCTION public.list_my_member_invitations(account_id text)
RETURNS TABLE (
    id uuid,
    brand_name text,
    role jsonb,
    invited_by_name text,
    expires_at timestamptz,
    created_at timestamptz)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
    SELECT i.id,
           b.name AS brand_name,
           jsonb_build_object('key', r.key, 'name', r.name) AS role,
           inviter.display_name AS invited_by_name,
           i.expires_at,
           i.created_at
      FROM auth."user" a
      JOIN public.brand_member_invitations i
        ON lower(i.email) = lower(a.email)
       AND i.status = 'pending'
       AND i.expires_at > now()
      JOIN public.brands b ON b.id = i.brand_id
      JOIN public.brand_roles r ON r.id = i.role_id
      JOIN public.users inviter ON inviter.id = i.invited_by
     WHERE a.id = account_id
     ORDER BY i.created_at DESC, i.id
$$;

-- Acepta una invitación dirigida al correo actual de la cuenta en auth."user".
-- Bloquea primero users y luego brands para evitar carreras con create_creator,
-- create_brand y otras aceptaciones/invitaciones simultáneas sin interbloqueo.
-- outcome: saved, invitation_not_found, invitation_expired,
-- invitation_not_pending, already_creator, already_member, already_brand_owner
-- o member_limit_reached.
CREATE FUNCTION public.accept_brand_member_invitation(
    account_id text,
    target_invitation_id uuid)
RETURNS TABLE (outcome text, saved jsonb)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    account_email text;
    inv_brand_id  uuid;
    brand_row     public.brands;
    inv           public.brand_member_invitations;
    offered_role  public.brand_roles;
    member_limit  int;
    used_slots    bigint;
    decided_at    timestamptz := now();
BEGIN
    -- Orden de bloqueo: users -> brands -> brand_member_invitations.
    PERFORM 1 FROM public.users u WHERE u.id = account_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found', NULL::jsonb;
        RETURN;
    END IF;

    SELECT a.email INTO account_email FROM auth."user" a WHERE a.id = account_id;
    IF account_email IS NULL THEN
        RETURN QUERY SELECT 'invitation_not_found', NULL::jsonb;
        RETURN;
    END IF;

    SELECT i.brand_id INTO inv_brand_id
      FROM public.brand_member_invitations i
     WHERE i.id = target_invitation_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found', NULL::jsonb;
        RETURN;
    END IF;

    SELECT * INTO brand_row FROM public.brands b WHERE b.id = inv_brand_id FOR UPDATE;
    SELECT * INTO inv FROM public.brand_member_invitations i WHERE i.id = target_invitation_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found', NULL::jsonb;
        RETURN;
    END IF;

    -- Para cualquier otra persona es como si no existiera, incluso vencida o respondida.
    IF lower(inv.email) <> lower(account_email) THEN
        RETURN QUERY SELECT 'invitation_not_found', NULL::jsonb;
        RETURN;
    END IF;

    IF inv.status = 'expired' THEN
        RETURN QUERY SELECT 'invitation_expired', NULL::jsonb;
        RETURN;
    END IF;
    IF inv.status <> 'pending' THEN
        RETURN QUERY SELECT 'invitation_not_pending', NULL::jsonb;
        RETURN;
    END IF;
    IF inv.expires_at <= decided_at THEN
        UPDATE public.brand_member_invitations i
           SET status = 'expired', updated_at = decided_at
         WHERE i.id = target_invitation_id;
        RETURN QUERY SELECT 'invitation_expired', NULL::jsonb;
        RETURN;
    END IF;

    IF EXISTS (SELECT 1 FROM public.creators c WHERE c.user_id = account_id) THEN
        RETURN QUERY SELECT 'already_creator', NULL::jsonb;
        RETURN;
    END IF;

    IF EXISTS (
        SELECT 1 FROM public.brand_members m
         WHERE m.brand_id = inv.brand_id AND m.user_id = account_id
    ) THEN
        RETURN QUERY SELECT 'already_member', NULL::jsonb;
        RETURN;
    END IF;

    SELECT * INTO offered_role FROM public.brand_roles r WHERE r.id = inv.role_id;
    IF offered_role.brand_id IS NULL AND offered_role.key = 'owner'
       AND EXISTS (
           SELECT 1
             FROM public.brand_members m
             JOIN public.brand_roles r ON r.id = m.role_id
            WHERE m.user_id = account_id
              AND r.brand_id IS NULL
              AND r.key = 'owner'
       ) THEN
        RETURN QUERY SELECT 'already_brand_owner', NULL::jsonb;
        RETURN;
    END IF;

    -- Vence otras invitaciones expiradas de la Marca antes de contar lugares.
    UPDATE public.brand_member_invitations i
       SET status = 'expired', updated_at = decided_at
     WHERE i.brand_id = inv.brand_id
       AND i.status = 'pending'
       AND i.expires_at <= decided_at;

    SELECT v.max_members INTO member_limit
      FROM public.subscriptions s
      JOIN public.plan_versions v ON v.id = s.plan_version_id
     WHERE s.brand_id = inv.brand_id
       AND s.status <> 'ended'
     LIMIT 1;
    IF NOT FOUND THEN
        member_limit := 1;
    END IF;

    IF member_limit IS NOT NULL THEN
        -- La invitación que se acepta no se cuenta dos veces.
        SELECT (
            SELECT count(*)
              FROM public.brand_members m
              JOIN public.users u ON u.id = m.user_id
              LEFT JOIN auth."user" a ON a.id = u.id
             WHERE m.brand_id = inv.brand_id
               AND (u.status = 'suspended' OR (u.status = 'active' AND a.id IS NOT NULL))
        ) + (
            SELECT count(*)
              FROM public.brand_member_invitations i
             WHERE i.brand_id = inv.brand_id
               AND i.status = 'pending'
               AND i.expires_at > decided_at
               AND i.id <> target_invitation_id
        ) INTO used_slots;

        IF used_slots >= member_limit THEN
            RETURN QUERY SELECT 'member_limit_reached', NULL::jsonb;
            RETURN;
        END IF;
    END IF;

    INSERT INTO public.brand_members (brand_id, user_id, role_id)
    VALUES (inv.brand_id, account_id, inv.role_id);

    UPDATE public.brand_member_invitations i
       SET status = 'accepted',
           responded_at = decided_at,
           responded_by = account_id,
           updated_at = decided_at
     WHERE i.id = target_invitation_id;

    RETURN QUERY SELECT 'saved', jsonb_build_object(
        'brand_id', brand_row.id,
        'brand_name', brand_row.name,
        'user_id', u.id,
        'display_name', u.display_name,
        'email', account_email,
        'role', jsonb_build_object('key', offered_role.key, 'name', offered_role.name))
      FROM public.users u
     WHERE u.id = account_id;
END
$$;

-- Rechaza una invitación dirigida al correo actual de la cuenta en auth."user"
-- y libera su lugar.
-- outcome: saved, invitation_not_found, invitation_expired o invitation_not_pending.
CREATE FUNCTION public.decline_brand_member_invitation(
    account_id text,
    target_invitation_id uuid)
RETURNS TABLE (outcome text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
    account_email text;
    inv_brand_id  uuid;
    inv           public.brand_member_invitations;
BEGIN
    SELECT a.email INTO account_email FROM auth."user" a WHERE a.id = account_id;
    IF account_email IS NULL THEN
        RETURN QUERY SELECT 'invitation_not_found';
        RETURN;
    END IF;

    SELECT i.brand_id INTO inv_brand_id
      FROM public.brand_member_invitations i
     WHERE i.id = target_invitation_id;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found';
        RETURN;
    END IF;

    PERFORM 1 FROM public.brands b WHERE b.id = inv_brand_id FOR UPDATE;
    SELECT * INTO inv FROM public.brand_member_invitations i WHERE i.id = target_invitation_id FOR UPDATE;
    IF NOT FOUND THEN
        RETURN QUERY SELECT 'invitation_not_found';
        RETURN;
    END IF;

    IF lower(inv.email) <> lower(account_email) THEN
        RETURN QUERY SELECT 'invitation_not_found';
        RETURN;
    END IF;

    IF inv.status = 'expired' THEN
        RETURN QUERY SELECT 'invitation_expired';
        RETURN;
    END IF;
    IF inv.status <> 'pending' THEN
        RETURN QUERY SELECT 'invitation_not_pending';
        RETURN;
    END IF;
    IF inv.expires_at <= now() THEN
        UPDATE public.brand_member_invitations i
           SET status = 'expired', updated_at = now()
         WHERE i.id = target_invitation_id;
        RETURN QUERY SELECT 'invitation_expired';
        RETURN;
    END IF;

    UPDATE public.brand_member_invitations i
       SET status = 'declined',
           responded_at = now(),
           responded_by = account_id,
           updated_at = now()
     WHERE i.id = target_invitation_id;

    RETURN QUERY SELECT 'saved';
END
$$;

REVOKE EXECUTE ON FUNCTION
    public.create_creator(text, text, text, text, text, text[], text, text, text),
    public.list_brand_members(uuid),
    public.list_brand_member_invitations(uuid),
    public.create_brand_member_invitation(uuid, text, text, text),
    public.cancel_brand_member_invitation(uuid, text, uuid),
    public.list_my_member_invitations(text),
    public.accept_brand_member_invitation(text, uuid),
    public.decline_brand_member_invitation(text, uuid)
    FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
    public.create_creator(text, text, text, text, text, text[], text, text, text),
    public.list_brand_members(uuid),
    public.list_brand_member_invitations(uuid),
    public.create_brand_member_invitation(uuid, text, text, text),
    public.cancel_brand_member_invitation(uuid, text, uuid),
    public.list_my_member_invitations(text),
    public.accept_brand_member_invitation(text, uuid),
    public.decline_brand_member_invitation(text, uuid)
    TO service_role;
