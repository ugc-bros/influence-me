-- Zona horaria. La sesión de la base va en UTC, pero cualquier cliente la puede
-- cambiar. Lo que decide el día de negocio es business_date().

-- La zona del negocio, escrita en un solo lugar de la base.
-- Convierte un instante en su día de calendario en America/Mexico_City.
-- Es IMMUTABLE para poder usarse en columnas generadas y en índices.
CREATE FUNCTION business_date(timestamptz) RETURNS date
  LANGUAGE sql IMMUTABLE PARALLEL SAFE
  RETURN ($1 AT TIME ZONE 'America/Mexico_City')::date;

COMMENT ON FUNCTION business_date(timestamptz) IS
  'Día de calendario de un instante en la zona del negocio (America/Mexico_City). Único lugar de la base donde se escribe la zona.';
