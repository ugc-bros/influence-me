-- La lista en la que una Marca elige a una Creadora.
--
-- Salen las que tienen el perfil completo y pueden recibir trabajo. Falta la
-- Verificación: cuando exista, solo deben salir las que tengan status = active.
--
-- Solo la ejecuta el servidor (service_role), que no debe devolver creator_code:
-- con él se puede asignar trabajo. searched busca en el nombre y el username,
-- sin distinguir acentos; chosen trae a una sola.
CREATE FUNCTION public.listed_creators(searched text, chosen uuid DEFAULT NULL)
RETURNS TABLE (id uuid, username text, display_name text, level text, niches jsonb, creator_code uuid)
LANGUAGE sql STABLE SET search_path = '' AS $$
    SELECT c.id, c.username, c.display_name, c.level, n.niches, p.creator_code
      FROM public.creators c
      JOIN public.users u ON u.id = c.user_id AND u.status = 'active'
      JOIN public.profiles p ON p.id = c.user_id AND p.role = 'creator'
     CROSS JOIN LATERAL (
           SELECT jsonb_agg(jsonb_build_object('id', x.id, 'key', x.key, 'name', x.name) ORDER BY x.key) AS niches
             FROM public.creator_niches cn
             JOIN public.niches x ON x.id = cn.niche_id AND x.is_active
            WHERE cn.creator_id = c.id) n
     WHERE c.status NOT IN ('suspended', 'banned')
       AND c.tagline <> '' AND c.bio <> '' AND c.state <> '' AND cardinality(c.languages) > 0
       AND n.niches IS NOT NULL
       AND (chosen IS NULL OR c.id = chosen)
       AND strpos(translate(lower(c.display_name || ' ' || c.username), 'áéíóúüñ', 'aeiouun'),
                  translate(lower(searched), 'áéíóúüñ', 'aeiouun')) > 0
     ORDER BY c.username
     LIMIT 50
$$;

REVOKE EXECUTE ON FUNCTION public.listed_creators(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.listed_creators(text, uuid) TO service_role;
