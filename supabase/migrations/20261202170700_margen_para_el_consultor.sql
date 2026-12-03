-- ============================================================
-- MIGRACIÓN 20261202170700_margen_para_el_consultor
-- Origen: D-143 y D-146, HU-06.4 (tramo 9).
-- Origen de requisito: openspec/specs/aviso-inicio/spec.md, requisito
-- «Registrar el aviso», y openspec/specs/no-reportados/spec.md, requisito
-- «Parámetro vigente» (D-81).
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261202170700_margen_para_el_consultor.sql.
-- Pruebas con datos: tests/base/prueba-margen-vigente.py.
--
-- POR QUÉ EXISTE
--   El servidor clasifica el aviso con la sesión del consultor y necesita el
--   margen. La regla `parametro_por_rol` solo deja leer `parametro` a la
--   dirección. Esta operación entrega UN número, no la tabla.
--
-- QUÉ RECIBE Y QUÉ DEVUELVE, EN TODO SU DOMINIO (control F4)
--   Recibe el instante en que el servidor tomó el toque. Devuelve el valor de
--   `margen_minutos` vigente en la fecha que ese instante es en la zona de la
--   organización de quien llama: la misma elección, con el mismo instante, que
--   hace `public.registrar_aviso_inicio`. Es un entero mayor que 0, nunca nulo.
--   Se detiene, con mensaje propio:
--     - si el instante es nulo, infinito, o no está entre 0001-01-02 00:00Z
--       (entra) y 9999-12-31 00:00Z (no entra). Es un día menos por cada lado
--       que los años que admite el esquema (D-122): la holgura para cualquier
--       zona rechaza también instantes de esos dos días que darían fecha válida;
--     - si quien llama no es un consultor activo, con su rol y su sesión
--       vigente. Un solo mensaje para todos esos casos;
--     - si la organización no tiene margen vigente en esa fecha. No supone uno.
--   No mira el reloj: con el mismo instante y los mismos datos da lo mismo.
--
-- LO QUE CUESTA, DICHO (D-146)
--   Quien la llame directamente puede pedir el margen de otra fecha, solo el de
--   su organización.
--
-- RADIO DEL FALLO
--   Una llamada. Solo lee y no toma candados.
--
-- EL OBJETO COMPLETO (paso 6 de G6)
--   STABLE: solo lee. No STRICT: con un instante nulo devolvería nulo en
--   silencio. SECURITY DEFINER con search_path vacío: dentro no se aplican las
--   reglas de la base, así que `tengo_rol` y `es_mi_organizacion` son la única
--   capa, y por eso cada una tiene su caso.
-- ============================================================

DO $bloque$
BEGIN
  IF to_regprocedure('public.margen_vigente(timestamptz)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: public.margen_vigente(timestamptz) ya existe y esta migración es la que la crea. No se toca: hay que averiguar de dónde salió.';
  END IF;

  BEGIN
    CREATE FUNCTION public.margen_vigente(recibido timestamptz)
      RETURNS integer
      LANGUAGE plpgsql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    DECLARE
      org    uuid;
      zona   text;
      hoy_de_la_organizacion date;
      margen integer;
    BEGIN
      -- Un día de holgura a cada lado: ninguna zona se aparta tanto de UTC, así
      -- que la fecha que sale de aquí está siempre entre 0001 y 9999.
      IF recibido IS NULL
         OR NOT pg_catalog.isfinite(recibido)
         OR recibido <  timestamptz '0001-01-02 00:00:00+00'
         OR recibido >= timestamptz '9999-12-31 00:00:00+00' THEN
        RAISE EXCEPTION
          'El instante con que se elige el margen tiene que ser un instante real, entre los años 1 y 9999, y llegó «%».',
          coalesce(recibido::text, 'nulo');
      END IF;

      SELECT u.organizacion_id, o.zona_horaria
        INTO org, zona
      FROM public.usuario u
      JOIN public.organizacion o ON o.id = u.organizacion_id
      WHERE u.id = (SELECT auth.uid())
        AND public.tengo_rol('consultor')
        AND public.es_mi_organizacion(u.organizacion_id);

      IF org IS NULL THEN
        RAISE EXCEPTION
          'El margen de la organización lo pide un consultor activo, con su rol y su sesión vigente.';
      END IF;

      -- La misma elección que public.registrar_aviso_inicio (D-81): la fecha
      -- que ese instante es en la zona de la organización. Dirección NO
      -- ambigua, de instante a hora local.
      hoy_de_la_organizacion := (recibido AT TIME ZONE zona)::date;

      SELECT p.valor INTO margen
      FROM public.parametro p
      WHERE p.organizacion_id = org
        AND p.clave = 'margen_minutos'
        AND p.vigente_desde <= hoy_de_la_organizacion
      ORDER BY p.vigente_desde DESC
      LIMIT 1;

      IF margen IS NULL THEN
        RAISE EXCEPTION
          'La organización no tiene margen vigente al % —su fecha en ese instante—. No se supone uno: suponerlo sería decidir la clasificación con un dato que no tenemos.',
          hoy_de_la_organizacion::text;
      END IF;

      RETURN margen;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.margen_vigente(timestamptz) FROM PUBLIC, anon, service_role;
    GRANT EXECUTE ON FUNCTION public.margen_vigente(timestamptz) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.margen_vigente(timestamptz). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.margen_vigente(timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.margen_vigente no dio error, pero la función no existe.';
  ELSIF (SELECT p.proisstrict FROM pg_proc p
         WHERE p.oid = 'public.margen_vigente(timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.margen_vigente quedó STRICT; con un instante nulo devolvería nulo en silencio.';
  ELSIF has_function_privilege('anon', 'public.margen_vigente(timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.margen_vigente quedó ejecutable sin sesión (rol anon).';
  ELSIF has_function_privilege('service_role', 'public.margen_vigente(timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.margen_vigente quedó ejecutable por la credencial del sistema.';
  ELSIF NOT has_function_privilege('authenticated', 'public.margen_vigente(timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.margen_vigente no quedó ejecutable por quien tiene sesión (rol authenticated).';
  ELSE
    RAISE NOTICE 'OK: función public.margen_vigente(timestamptz) creada exitosamente.';
  END IF;
END
$bloque$;
