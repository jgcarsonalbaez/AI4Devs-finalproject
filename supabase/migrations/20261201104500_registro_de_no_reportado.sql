-- ============================================================
-- MIGRACIÓN 20261201104500_registro_de_no_reportado — HU-07.3 (tramo 8)
-- Origen: openspec/specs/no-reportados/spec.md, requisitos «Clasificación de
-- no reportados» (el candado compartido y la condición 3, HU-07.CA-1 a CA-4 y
-- CA-9), «Un no reportado por asignación y día» (HU-07.CA-6, RF-10) y
-- «Ejecución recurrente» (HU-07.CA-1, CA-15, RNF-3, D-51);
-- openspec/specs/aviso-inicio/spec.md, «Registrar el aviso» (HU-07.CA-20).
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261201104500_registro_de_no_reportado.sql.
-- Pruebas con datos: tests/base/prueba-registro-de-no-reportado.py (17 casos).
--
-- QUÉ CREA, Y NADA MÁS
--   public.registrar_no_reportado(uuid, date, timestamptz, integer). Es
--   recreable (no tiene dato propio), así que el bloque la recrea.
--
-- POR QUÉ EXISTE, QUE NO ES PARA ESCRIBIR
--   La credencial del sistema ya tiene INSERT en public.no_reportado y se
--   salta las reglas de la base (medido el 01/12/2026: `service_role` tiene
--   rolbypassrls), así que podría insertar sin ninguna función. Lo que NO
--   puede hacer desde el cliente oficial es lo que el requisito exige:
--     · cada asignación en su PROPIA TRANSACCIÓN;
--     · con el CANDADO que comparte con el registro del aviso;
--     · y leyendo los avisos DENTRO de esa transacción, porque la condición 3
--       es la excepción al instante único: se comprueba con lo que hay en la
--       base al tomar el candado, no con lo que se leyó antes.
--   Eso solo ocurre dentro del motor. La operación existe por el candado y por
--   la lectura, no por el permiso.
--
-- EL REPARTO ES EL DE D-124, VISTO DESDE EL OTRO LADO
--   El cálculo —margen vencido, día laborable, vigencia, minutos de retraso—
--   vive en lib/no-reportado/regla.ts y la operación lo recibe hecho. Lo que
--   comprueba, ya con el candado, es DATO: que no haya no reportado de esa
--   asignación y ese día, y que no haya aviso de esa asignación y ese día.
--   Es la cara simétrica de public.registrar_aviso_inicio.
--
-- POR QUÉ SECURITY DEFINER, Y POR QUÉ ESO ES MENOS PRIVILEGIO Y NO MÁS
--   ⚠️ Esta función se escribió primero como SECURITY INVOKER, con el
--   argumento de que no necesitaba los privilegios del dueño porque la
--   credencial del sistema ya tiene INSERT en public.no_reportado. **El
--   argumento era falso y lo destapó la prueba**: los siete casos de
--   comportamiento cayeron con `permission denied for table asignacion`.
--   Medido el 01/12/2026, `service_role` tiene SELECT solo en `parametro` y
--   `no_reportado`; NO lo tiene en `organizacion`, `asignacion`, `cliente` ni
--   `aviso_inicio`. Esta función necesita leer dos de ésas —la asignación,
--   para tomar su candado y su organización, y los avisos, para la condición
--   3—, así que como INVOKER no podía funcionar.
--   Y DEFINER es aquí la opción de MENOS privilegio, no la de más: la
--   credencial del sistema recibe EXECUTE sobre esta operación y nada más, de
--   modo que sigue sin poder leer esas tablas por su cuenta. La alternativa
--   —darle SELECT sobre cuatro tablas— le abriría la lectura de los datos de
--   todas las organizaciones, que es exactamente lo que una clave filtrada
--   aprovecharía. Lo mismo vale para la de los avisos, donde además NINGUNA
--   identidad tiene INSERT.
--   *Es el paso 6 del control G6 haciendo su trabajo: antes de escribir un
--   comportamiento se revisan las propiedades declaradas del objeto y se
--   prueba el caso límite en el motor real. Aquí la propiedad se declaró de
--   memoria y el motor dijo lo contrario.*
--
-- EL ORDEN DE LAS DOS COMPROBACIONES ES EL DEL REQUISITO
--   «ya reportado» va antes que «ya avisó», igual que en la lista de motivos
--   de la especificación. Si una persona ya salió en el reporte y después
--   avisó tarde, la fila del reporte SE CONSERVA (HU-06.CA-7) y la respuesta
--   lo dice como «ya-estaba»: decir «ya-aviso» sugeriría que no hay nada
--   escrito, y hay.
--
-- RADIO DEL FALLO (control F4)
--   Una asignación. Un argumento que la función no entiende detiene ESA
--   llamada; la ejecución sigue con las demás asignaciones y con las demás
--   organizaciones, que es lo que el requisito «Ejecución recurrente» pide.
--   No se repara ni se interpreta ningún dato.
--
-- POR QUÉ LOS MINUTOS SÍ SE EXIGEN AQUÍ Y EN EL AVISO NO
--   En public.aviso_inicio un `minutos_retraso` nulo SIGNIFICA «puntual». En
--   public.no_reportado la columna es NOT NULL: un nulo no significa nada, así
--   que es un dato que no se entiende y la operación se detiene.
-- ============================================================

-- ------------------------------------------------------------
-- 1. La operación que escribe el no reportado — recreable.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.registrar_no_reportado(
      asignacion uuid,
      dia        date,
      detectado  timestamptz,
      retraso    integer
    )
      RETURNS TABLE (resultado text, no_reportado_id uuid)
      LANGUAGE plpgsql
      VOLATILE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    DECLARE
      org  uuid;
      ya   uuid;
    BEGIN
      -- --- El dominio de cada argumento (F4). Fuera de él, se detiene. ---
      -- `coalesce` va sin esquema: es construcción del lenguaje, no función
      -- del catálogo (ver la migración de los avisos, donde el esquema delante
      -- mataba la llamada con el mensaje del motor en vez del nuestro).
      IF dia IS NULL OR NOT pg_catalog.isfinite(dia) THEN
        RAISE EXCEPTION
          'El día de la asignación tiene que ser una fecha real y llegó «%».',
          coalesce(dia::text, 'nulo');
      END IF;
      IF detectado IS NULL OR NOT pg_catalog.isfinite(detectado) THEN
        RAISE EXCEPTION
          'El instante de la ejecución que detecta tiene que ser un instante real y llegó «%».',
          coalesce(detectado::text, 'nulo');
      END IF;
      IF retraso IS NULL OR retraso < 0 THEN
        RAISE EXCEPTION
          'Los minutos de retraso tienen que ser un entero no negativo y llegaron «%». Aquí un nulo no significa «puntual»: la columna es obligatoria.',
          coalesce(retraso::text, 'nulo');
      END IF;

      -- --- EL CANDADO, sobre la misma fila y en el mismo modo que toma el
      -- registro del aviso: uno espera a que el otro termine.
      SELECT a.organizacion_id INTO org
      FROM public.asignacion a
      WHERE a.id = asignacion
      FOR NO KEY UPDATE;

      IF org IS NULL THEN
        RAISE EXCEPTION
          'Esa asignación no existe, así que no se puede clasificar: «%».',
          coalesce(asignacion::text, 'nulo');
      END IF;

      -- --- Ya con el candado: lo que es dato y no cálculo. ---
      -- 1) ¿Ya está reportada? La fila de antes se conserva con su hora y sus
      --    minutos originales (escenario «ejecuciones siguientes»).
      SELECT n.id INTO ya
      FROM public.no_reportado n
      WHERE n.asignacion_id = asignacion
        AND n.fecha = dia;
      IF ya IS NOT NULL THEN
        RETURN QUERY SELECT 'ya-estaba'::text, ya;
        RETURN;
      END IF;

      -- 2) ¿Avisó? Es la condición 3, y se lee AQUÍ a propósito: si el
      --    consultor avisó mientras la llamada procesaba otras asignaciones,
      --    su aviso gana y no se reporta. Es uno de los dos resultados que
      --    admite HU-07.CA-20.
      IF EXISTS (SELECT 1
                 FROM public.aviso_inicio v
                 WHERE v.asignacion_id = asignacion
                   AND v.fecha = dia) THEN
        RETURN QUERY SELECT 'ya-aviso'::text, NULL::uuid;
        RETURN;
      END IF;

      RETURN QUERY
        INSERT INTO public.no_reportado AS n
                    (organizacion_id, asignacion_id, fecha, detectado_en, minutos_retraso)
        VALUES (org, asignacion, dia, detectado, retraso)
        RETURNING 'creado'::text, n.id;
    END;
    $fn$;

    -- Solo la credencial del sistema. Ninguna persona la ejecuta: el reporte
    -- no se crea usando la aplicación.
    REVOKE ALL ON FUNCTION public.registrar_no_reportado(uuid, date, timestamptz, integer)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.registrar_no_reportado(uuid, date, timestamptz, integer)
      TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.registrar_no_reportado(uuid, date, timestamptz, integer). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- Post-comprobaciones: no basta que exista.
  IF to_regprocedure('public.registrar_no_reportado(uuid,date,timestamptz,integer)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.registrar_no_reportado no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef
             FROM pg_proc p
             WHERE p.oid = 'public.registrar_no_reportado(uuid,date,timestamptz,integer)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado no quedó SECURITY DEFINER; como INVOKER no puede leer la asignación ni los avisos, porque la credencial del sistema no tiene SELECT en esas tablas.';
  ELSIF pg_get_functiondef('public.registrar_no_reportado(uuid,date,timestamptz,integer)'::regprocedure)
        !~* 'for no key update' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado no toma el candado con FOR NO KEY UPDATE; sin él no excluye al registro del aviso.';
  ELSIF pg_get_functiondef('public.registrar_no_reportado(uuid,date,timestamptz,integer)'::regprocedure)
        !~* 'aviso_inicio' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado no lee los avisos; la condición 3 se comprueba con el candado puesto, no antes.';
  ELSIF has_function_privilege('authenticated', 'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado quedó ejecutable por una persona con sesión.';
  ELSIF has_function_privilege('anon', 'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_no_reportado no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.registrar_no_reportado(uuid, date, timestamptz, integer) creada exitosamente.';
  END IF;
END
$bloque$;
