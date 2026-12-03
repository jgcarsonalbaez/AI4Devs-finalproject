-- ============================================================
-- MIGRACIÓN 20261203030000_correo_solo_con_el_rol
-- Origen: D-148 (precisa HU-07.4); openspec/specs/no-reportados/spec.md,
-- requisito «Correo agrupado al supervisor», escenarios «supervisor sin el rol»
-- y «asignación terminada, supervisor con el rol».
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261203030000_correo_solo_con_el_rol.sql.
-- Pruebas con datos: tests/base/prueba-lecturas-del-correo.py (P4, N14 y P5).
--
-- EL DEFECTO
--   `no_reportados_por_notificar` solo pedía que el supervisor estuviera activo.
--   A quien ya no tenía el rol le salían por correo los datos de las personas
--   que supervisó, que en la aplicación ya no ve (D-118).
--   Rojo primero: N14 devolvió esa fila contra la función anterior (02/12/2026).
--
-- LA CORRECCIÓN, MÍNIMA
--   Una condición más: que exista su fila de rol «supervisor» en esa
--   organización. Lo demás es igual que en 20261202175100_lecturas_del_correo.
--
-- QUÉ RECIBE Y QUÉ DEVUELVE, EN TODO SU DOMINIO (control F4)
--   Lo mismo que antes, menos las filas cuyo supervisor no tiene el rol. Esas
--   quedan sin notificar, y `vencidos_sin_notificar` las cuenta pasado el tope:
--   esa función no mira al supervisor y no se toca.
--
-- EL OBJETO COMPLETO
--   Misma firma, STABLE, no STRICT, SECURITY DEFINER y search_path vacío.
--   `CREATE OR REPLACE` conserva el dueño y los privilegios; se vuelven a
--   declarar abajo.
--
-- RADIO DEL FALLO: una organización. Solo lee y no toma candados.
-- ============================================================

DO $bloque$
BEGIN
  IF to_regprocedure('public.no_reportados_por_notificar(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar(uuid, timestamptz) no existe y esta migración es la que la corrige. Falta 20261202175100_lecturas_del_correo.';
  END IF;

  BEGIN
    CREATE OR REPLACE FUNCTION public.no_reportados_por_notificar(organizacion uuid, ahora timestamptz)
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
          AND EXISTS (SELECT 1 FROM public.usuario_rol ur
                       WHERE ur.usuario_id = s.id
                         AND ur.organizacion_id = n.organizacion_id
                         AND ur.rol = 'supervisor')
        ORDER BY s.id, n.fecha, n.id;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.no_reportados_por_notificar(uuid, timestamptz) FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.no_reportados_por_notificar(uuid, timestamptz) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo recrear public.no_reportados_por_notificar(uuid, timestamptz) con el rol del supervisor. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.no_reportados_por_notificar(uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la recreación de public.no_reportados_por_notificar no dio error, pero la función no existe.';
  ELSIF pg_get_functiondef('public.no_reportados_por_notificar(uuid,timestamptz)'::regprocedure)
        !~ 'ur\.rol = ''supervisor''' THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar no exige el rol del supervisor (D-148).';
  ELSIF has_function_privilege('anon', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute')
     OR has_function_privilege('authenticated', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar quedó ejecutable por una persona; mueve datos personales y es solo del sistema.';
  ELSIF NOT has_function_privilege('service_role', 'public.no_reportados_por_notificar(uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.no_reportados_por_notificar no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.no_reportados_por_notificar(uuid, timestamptz) recreada exitosamente: exige el rol del supervisor.';
  END IF;
END
$bloque$;
