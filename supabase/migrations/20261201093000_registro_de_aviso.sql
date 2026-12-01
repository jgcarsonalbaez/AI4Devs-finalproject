-- ============================================================
-- MIGRACIÓN 20261201093000_registro_de_aviso — HU-06.3 (tramo 8)
-- Origen: openspec/specs/aviso-inicio/spec.md, requisito «Registrar el aviso»
-- (HU-06.CA-2, HU-06.CA-13, D-55, D-86, D-118 y D-124);
-- openspec/specs/no-reportados/spec.md, requisito «Clasificar al vencer el
-- margen» (el candado compartido y HU-07.CA-20).
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261201093000_registro_de_aviso.sql.
-- Pruebas con datos: tests/base/prueba-registro-de-aviso.py (23 casos).
--
-- QUÉ CREA, Y NADA MÁS
--   public.registrar_aviso_inicio(uuid, date, timestamptz, integer) — la
--   única vía por la que nace un aviso. Es recreable (no tiene dato propio),
--   así que el bloque la recrea.
--
-- EL REPARTO QUE FIJA D-124, Y POR QUÉ
--   El CÁLCULO —qué asignación toca, la fecha, la hora y la clasificación—
--   vive en lib/aviso/regla.ts y NO aquí. El motivo está medido: contra
--   PostgreSQL 17.6, `AT TIME ZONE` resuelve el cambio de hora al contrario de
--   lo que decide la especificación, en los dos casos y en las dos
--   direcciones. Calcularlo aquí haría discrepar la base de la pantalla hasta
--   en una hora el día de un cambio de hora.
--   Esta función hace cumplir lo que NO es cálculo:
--     1. usuario activo, sesión vigente y organización, por es_mi_organizacion;
--     2. que la asignación sea del consultor que llama Y que conserve el rol
--        `consultor` (D-118);
--     3. el candado de la asignación, con FOR NO KEY UPDATE, el mismo modo y
--        la misma fila que toma la clasificación;
--     4. un aviso por asignación y día;
--     5. ya con el candado, que un «puntual» no conviva con el no reportado de
--        esa asignación y ese día (HU-07.CA-20). Es la comprobación que
--        sustituye al orden anterior —tomar el instante ya con el candado—, y
--        es comprobación de DATO: la fila existe o no existe, sin aritmética
--        de fechas.
--
-- POR QUÉ ES SECURITY DEFINER, Y QUÉ IMPLICA
--   `authenticated` tiene solo SELECT en public.aviso_inicio y no hay regla
--   permisiva de INSERT, así que ninguna persona puede insertar un aviso por
--   fuera. La función la ejecuta su dueño, `postgres`, que en esta plataforma
--   tiene rolbypassrls VERDADERO (medido en la base local el 01/12/2026). Es
--   decir: DENTRO de esta función las reglas de la base no se aplican, y sus
--   propias comprobaciones son la ÚNICA capa. Por eso están todas escritas
--   aquí y no se delegan en las reglas.
--
-- POR QUÉ NO ES STRICT, Y ES UN REQUISITO
--   `minutos_retraso` nulo SIGNIFICA «puntual», que es el caso normal. Una
--   función STRICT devuelve nulo sin ejecutar el cuerpo cuando cualquier
--   argumento es nulo, así que declarada STRICT perdería TODOS los avisos
--   puntuales en silencio, sin escribir y sin error. Lo fijan P1, P4 y P7 de
--   la prueba con datos.
--
-- RADIO DEL FALLO (control F4)
--   Un argumento que la función no entiende detiene ESA llamada con mensaje
--   propio; no la pantalla del consultor ni la ejecución recurrente. No se
--   repara ni se interpreta ningún dato: reparar es decidir con un dato que no
--   entendemos.
-- ============================================================

-- ------------------------------------------------------------
-- 1. La operación de registro — recreable, sin dato propio.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.registrar_aviso_inicio(
      asignacion uuid,
      dia        date,
      recibido   timestamptz,
      retraso    integer
    )
      RETURNS TABLE (aviso_id              uuid,
                     aviso_fecha           date,
                     aviso_recibido_en     timestamptz,
                     aviso_minutos_retraso integer,
                     ya_existia            boolean)
      LANGUAGE plpgsql
      VOLATILE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    DECLARE
      org uuid;
    BEGIN
      -- --- El dominio de cada argumento (F4). Fuera de él, se detiene. ---
      -- `coalesce` va SIN esquema a propósito: es una construcción del
      -- lenguaje SQL, no una función del catálogo, así que `pg_catalog.`
      -- delante la convierte en una búsqueda de función que no existe y la
      -- llamada muere con el mensaje del motor en vez del nuestro. Medido el
      -- 01/12/2026: N11, N12 y N13 cayeron con «function pg_catalog.coalesce
      -- (text, unknown) does not exist». Sin esquema funciona igual con
      -- search_path vacío, justamente porque no se resuelve por search_path.
      IF dia IS NULL OR NOT pg_catalog.isfinite(dia) THEN
        RAISE EXCEPTION
          'El día de la asignación tiene que ser una fecha real y llegó «%». La pantalla nombra el día que ofreció.',
          coalesce(dia::text, 'nulo');
      END IF;
      IF recibido IS NULL OR NOT pg_catalog.isfinite(recibido) THEN
        RAISE EXCEPTION
          'El instante en que se recibió el toque tiene que ser un instante real y llegó «%».',
          coalesce(recibido::text, 'nulo');
      END IF;
      IF retraso IS NOT NULL AND retraso < 0 THEN
        RAISE EXCEPTION
          'Los minutos de retraso no pueden ser negativos y llegaron %. Nulo significa «puntual»; un número, los minutos de la llegada tardía.',
          retraso;
      END IF;

      -- --- Identidad, rol, organización y EL CANDADO, en una sola consulta.
      -- El candado se toma sobre la fila de la asignación, en el mismo modo
      -- que la clasificación: dos FOR NO KEY UPDATE sobre la misma fila
      -- entran en conflicto, y ese conflicto es la exclusión que hace falta.
      -- Si la asignación no es de quien llama, no se toma ningún candado y
      -- `org` queda nulo.
      SELECT a.organizacion_id INTO org
      FROM public.asignacion a
      WHERE a.id = asignacion
        AND a.consultor_id = (SELECT auth.uid())
        AND public.tengo_rol('consultor')
        AND public.es_mi_organizacion(a.organizacion_id)
      FOR NO KEY UPDATE;

      -- UN SOLO MENSAJE para «no existe», «es nula», «no es suya», «perdió el
      -- rol» y «el usuario no está activo». Es deliberado: el requisito manda
      -- responder a una asignación ajena «igual que si no existiera», así que
      -- distinguirlas diría a quien pregunta si la asignación existe.
      IF org IS NULL THEN
        RAISE EXCEPTION
          'Esa asignación no existe o no es suya: el aviso lo registra el consultor de la asignación, con su rol de consultor y su sesión vigente.';
      END IF;

      -- --- Un aviso por asignación y día: si ya está, se devuelve ese. ---
      RETURN QUERY
        SELECT v.id, v.fecha, v.recibido_en, v.minutos_retraso, true
        FROM public.aviso_inicio v
        WHERE v.asignacion_id = asignacion
          AND v.fecha = dia;
      IF FOUND THEN
        RETURN;
      END IF;

      -- --- La comprobación de D-124, ya con el candado. ---
      IF retraso IS NULL
         AND EXISTS (SELECT 1
                     FROM public.no_reportado n
                     WHERE n.asignacion_id = asignacion
                       AND n.fecha = dia) THEN
        -- CON SU PROPIO SQLSTATE, y es la razón de que esta rama lo lleve y
        -- las otras no: esta es la ÚNICA de las siete respuestas que decide la
        -- base, así que el servidor tiene que distinguirla de un fallo
        -- cualquiera para responder «vuelve a pedirlo» en vez de «no se pudo».
        -- Distinguirla por el TEXTO del mensaje sería atarla al idioma y a la
        -- redacción; el código es un dato. `CT001` es nuestro: el motor no
        -- asigna esa clase, y los SQLSTATE propios de cinco caracteres son el
        -- mecanismo previsto para esto.
        RAISE EXCEPTION
          'El aviso llega como puntual, pero ya existe el no reportado de esa asignación y ese día: la pantalla quedó vieja. Hay que volver a pedirlo, y se registrará como llegada tardía.'
          USING ERRCODE = 'CT001';
      END IF;

      RETURN QUERY
        INSERT INTO public.aviso_inicio AS v
                    (organizacion_id, asignacion_id, fecha, recibido_en, minutos_retraso)
        VALUES (org, asignacion, dia, recibido, retraso)
        RETURNING v.id, v.fecha, v.recibido_en, v.minutos_retraso, false;
    END;
    $fn$;

    -- Solo quien tiene sesión. La credencial del sistema NO: un defecto en la
    -- ejecución recurrente no puede crear un aviso que evite un no reportado
    -- (especificación aviso-inicio, «Registrar el aviso»).
    REVOKE ALL ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer)
      FROM PUBLIC, anon, service_role;
    GRANT EXECUTE ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer)
      TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.registrar_aviso_inicio(uuid, date, timestamptz, integer). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- Post-comprobaciones: no basta que exista; tiene que tener las propiedades
  -- de las que depende su corrección.
  IF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.registrar_aviso_inicio no dio error, pero la función no existe.';
  ELSIF (SELECT p.proisstrict
         FROM pg_proc p
         WHERE p.oid = 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó STRICT; así perdería en silencio todos los avisos puntuales, que llegan con minutos_retraso nulo.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)'::regprocedure)
        !~* 'for no key update' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no toma el candado con FOR NO KEY UPDATE; sin él no excluye a la clasificación.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)'::regprocedure)
        !~* 'no_reportado' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no comprueba el no reportado del día; es la comprobación con la que D-124 conserva HU-07.CA-20.';
  ELSIF has_function_privilege('anon', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable sin sesión (rol anon).';
  ELSIF has_function_privilege('service_role', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable por la credencial del sistema.';
  ELSIF NOT has_function_privilege('authenticated', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no quedó ejecutable por quien tiene sesión (rol authenticated).';
  ELSE
    RAISE NOTICE 'OK: función public.registrar_aviso_inicio(uuid, date, timestamptz, integer) creada exitosamente.';
  END IF;
END
$bloque$;
