-- ============================================================
-- MIGRACIÓN 20261202175100_lecturas_del_correo
-- Origen: HU-07.4 (tramo 9); openspec/specs/no-reportados/spec.md, requisitos
-- «Correo agrupado al supervisor» y «Contenido mínimo del correo» (HU-07.CA-2,
-- CA-5 a CA-8, CA-10, CA-17; D-47, D-82, D-84), y «Protección de la ejecución
-- recurrente» (D-125, D-126).
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261202175100_lecturas_del_correo.sql.
-- Pruebas con datos: tests/base/prueba-lecturas-del-correo.py.
--
-- QUÉ RECIBEN Y QUÉ DEVUELVEN, EN TODO SU DOMINIO (control F4)
--   Las dos reciben la organización y el instante de la ejecución, y miran solo
--   los no reportados de ESA organización con `notificado_en` nulo.
--   · no_reportados_por_notificar: los detectados desde 24 horas antes de ese
--     instante —el borde entra— con el supervisor de la asignación activo. De
--     cada uno, los seis datos del correo, el identificador de la fila y a quién
--     se envía. Ninguna fila si no hay. En orden fijo.
--   · vencidos_sin_notificar: cuántos se detectaron antes de ese borde.
--   Se detienen con mensaje propio si la organización es nula o el instante es
--   nulo, infinito o no está entre 0001-01-02 00:00Z (entra) y 9999-12-31 00:00Z
--   (no entra). Una organización que no existe no da ninguna fila y cuenta 0.
--   Las 24 horas son un intervalo exacto entre instantes: no dependen de zonas.
--
-- RADIO DEL FALLO: una organización. Solo leen y no toman candados.
--
-- EL OBJETO COMPLETO (paso 6 de G6)
--   STABLE, no STRICT, SECURITY DEFINER con search_path vacío: la credencial del
--   sistema no lee tablas (D-126) y el filtro de organización es la única capa.
-- ============================================================

DO $bloque$
BEGIN
  IF to_regprocedure('public.no_reportados_por_notificar(uuid,timestamptz)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar(uuid, timestamptz) ya existe y esta migración es la que la crea. No se toca.';
  END IF;

  BEGIN
    CREATE FUNCTION public.no_reportados_por_notificar(organizacion uuid, ahora timestamptz)
      RETURNS TABLE (no_reportado_id uuid, fecha date, minutos_retraso integer,
                     nombre text, telefono text, alias_del_cliente text,
                     hora_comprometida time, supervisor_id uuid, supervisor_correo text)
      LANGUAGE plpgsql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'La lectura de lo que falta notificar necesita la organización, y llegó nula.';
      END IF;
      IF ahora IS NULL
         OR ahora <  timestamptz '0001-01-02 00:00:00+00'
         OR ahora >= timestamptz '9999-12-31 00:00:00+00' THEN
        RAISE EXCEPTION 'El instante de la ejecución tiene que ser un instante real, entre los años 1 y 9999, y llegó «%».',
          coalesce(ahora::text, 'nulo');
      END IF;

      RETURN QUERY
        SELECT n.id, n.fecha, n.minutos_retraso, c.nombre, c.telefono, k.alias, a.hora_inicio, s.id, s.correo
        FROM public.no_reportado n
        JOIN public.asignacion a ON a.id = n.asignacion_id AND a.organizacion_id = n.organizacion_id
        JOIN public.cliente k    ON k.id = a.cliente_id    AND k.organizacion_id = n.organizacion_id
        JOIN public.usuario c    ON c.id = a.consultor_id  AND c.organizacion_id = n.organizacion_id
        JOIN public.usuario s    ON s.id = a.supervisor_id AND s.organizacion_id = n.organizacion_id
        WHERE n.organizacion_id = no_reportados_por_notificar.organizacion
          AND n.notificado_en IS NULL
          AND n.detectado_en >= ahora - interval '24 hours'
          AND s.activo
        ORDER BY s.id, n.fecha, n.id;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.no_reportados_por_notificar(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.no_reportados_por_notificar(uuid, timestamptz) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.no_reportados_por_notificar(uuid, timestamptz). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.no_reportados_por_notificar(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.no_reportados_por_notificar no dio error, pero la función no existe.';
  ELSIF has_function_privilege('anon', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute')
     OR has_function_privilege('authenticated', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar quedó ejecutable por una persona; mueve datos personales y es solo del sistema.';
  ELSIF NOT has_function_privilege('service_role', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.no_reportados_por_notificar(uuid, timestamptz) creada exitosamente.';
  END IF;
END
$bloque$;

DO $bloque$
BEGIN
  IF to_regprocedure('public.vencidos_sin_notificar(uuid,timestamptz)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: public.vencidos_sin_notificar(uuid, timestamptz) ya existe y esta migración es la que la crea. No se toca.';
  END IF;

  BEGIN
    CREATE FUNCTION public.vencidos_sin_notificar(organizacion uuid, ahora timestamptz)
      RETURNS integer
      LANGUAGE plpgsql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'El conteo de vencidos sin notificar necesita la organización, y llegó nula.';
      END IF;
      IF ahora IS NULL
         OR ahora <  timestamptz '0001-01-02 00:00:00+00'
         OR ahora >= timestamptz '9999-12-31 00:00:00+00' THEN
        RAISE EXCEPTION 'El instante de la ejecución tiene que ser un instante real, entre los años 1 y 9999, y llegó «%».',
          coalesce(ahora::text, 'nulo');
      END IF;

      RETURN (SELECT pg_catalog.count(*)::integer
              FROM public.no_reportado n
              WHERE n.organizacion_id = vencidos_sin_notificar.organizacion
                AND n.notificado_en IS NULL
                AND n.detectado_en < ahora - interval '24 hours');
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.vencidos_sin_notificar(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.vencidos_sin_notificar(uuid, timestamptz) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.vencidos_sin_notificar(uuid, timestamptz). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.vencidos_sin_notificar(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.vencidos_sin_notificar no dio error, pero la función no existe.';
  ELSIF has_function_privilege('anon', 'public.vencidos_sin_notificar(uuid,timestamptz)', 'execute')
     OR has_function_privilege('authenticated', 'public.vencidos_sin_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.vencidos_sin_notificar quedó ejecutable por una persona; es solo del sistema.';
  ELSIF NOT has_function_privilege('service_role', 'public.vencidos_sin_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.vencidos_sin_notificar no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.vencidos_sin_notificar(uuid, timestamptz) creada exitosamente.';
  END IF;
END
$bloque$;
