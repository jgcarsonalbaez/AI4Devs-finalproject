-- ============================================================
-- MIGRACIÓN 20261201231500_marca_de_notificado — corrección del tramo 8
-- Origen: hallazgos 2 (ALTO) y 3 (ALTO) de la corrida 1, y 1 (CRÍTICO) de la
-- corrida 2, de la ronda 1 de la revisión adversarial del tramo 8
-- (01/12/2026). Decisión D-129 (la D-B que aprobó la Dirección el 01/12/2026).
-- Origen de requisito: openspec/specs/no-reportados/spec.md, «El no reportado
-- se conserva» (escenario «la marca de notificado») y «Protección de la
-- ejecución recurrente» (punto E-6); D-126.
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261201231500_marca_de_notificado.sql.
-- Pruebas con datos: tests/base/prueba-no-reportado.py — P8, N10d y N13 a
-- N18, que desde aquí prueban el disparador como dueño de la tabla, y los de
-- la operación y los privilegios, P18, P19 y N28 a N33. Los ocho últimos se
-- vieron en rojo contra la base sin esta migración el 01/12/2026: N30, N31 y
-- N32 con «la base aceptó la orden», que es el hallazgo 2 vivo.
--
-- QUÉ CIERRA
--   D-126 dejó un residuo declarado: la credencial del sistema conservaba
--   `SELECT`, `INSERT` y `UPDATE` sobre `public.no_reportado`. El `SELECT`
--   porque la marca de notificado era un `UPDATE` directo, y el motor exige
--   `SELECT` de las columnas del `WHERE` de un `UPDATE`; el `INSERT`, sin
--   ninguna razón ya, porque `registrar_no_reportado` es DEFINER. La revisión
--   lo cazó por las dos puntas:
--     - con el `INSERT`, esa credencial crea un no reportado SIN el candado y
--       SIN mirar los avisos, que es lo que `registrar_no_reportado` existe
--       para garantizar (condición 3 de «Clasificación de no reportados»);
--     - con el `SELECT` y `rolbypassrls`, lee los no reportados de TODAS las
--       organizaciones. El privilegio no está acotado a su uso declarado.
--   Esta migración le da a la marca su propia operación —la que el tramo 9
--   iba a construir— y con eso le quita a la credencial los TRES privilegios.
--
-- LO QUE LA OPERACIÓN HACE, Y LO QUE NO
--   Hace exactamente lo que hacía el `UPDATE` directo, y nada más (paso 4 de
--   G6, corrección mínima): pasa `notificado_en` de nulo al instante que le
--   dan, en UNA fila de la organización que le dicen. No decide cuándo se
--   aceptó el correo: eso lo sabe quien habló con el servicio de correo. No
--   comprueba que el instante sea razonable más allá de que exista (el
--   `UPDATE` tampoco lo hacía; el CHECK de la tabla ya rechaza el infinito).
--   Si la fila ya tiene marca, NO la cambia y lo dice: es el reintento de D-82,
--   y el disparador de la tabla rechazaría un segundo valor igualmente.
--
-- LO QUE NINGUNA OPERACIÓN PUEDE CERRAR, DICHO
--   La base no sabe si el correo salió. Una clave del sistema filtrada puede
--   marcar como notificado un no reportado cuyo correo nunca se mandó, y ese
--   supervisor no recibiría el aviso. Eso ya lo podía hacer con el `UPDATE`
--   directo; esta migración no lo empeora y no lo resuelve. Está en «Riesgos
--   aceptados» de no-reportados/spec.md.
--
-- RADIO DEL FALLO (control F4)
--   Un argumento fuera de dominio, o una fila que no es de esa organización,
--   detiene ESA llamada con mensaje propio. El mensaje NO repite el
--   identificador que llegó: los mensajes de la base pueden terminar en la
--   respuesta de la ejecución, y la lección del hallazgo 6 de esta misma ronda
--   es que un mensaje que interpola el dato lo saca.
-- ============================================================

-- ------------------------------------------------------------
-- 1. La operación de la marca — recreable.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.marcar_no_reportado_notificado(
      organizacion  uuid,
      no_reportado  uuid,
      aceptado      timestamptz
    )
      RETURNS text
      LANGUAGE plpgsql
      VOLATILE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    DECLARE
      encontrado uuid;
      marcada    uuid;
    BEGIN
      -- --- El dominio de cada argumento (F4). Fuera de él, se detiene. ---
      -- `coalesce` va sin esquema: es construcción del lenguaje, no función
      -- del catálogo (ver 20261201222500_aviso_con_inicio).
      IF organizacion IS NULL OR no_reportado IS NULL THEN
        RAISE EXCEPTION
          'La marca de notificado necesita la organización y el no reportado; llegó alguno nulo.';
      END IF;
      IF aceptado IS NULL OR NOT pg_catalog.isfinite(aceptado) THEN
        RAISE EXCEPTION
          'El instante en que el servicio de correo aceptó el mensaje tiene que ser un instante real y llegó «%».',
          coalesce(aceptado::text, 'nulo');
      END IF;

      -- --- La fila, de ESA organización (D-125: la organización es
      -- parámetro explícito; con la credencial del sistema no hay otra capa).
      SELECT n.id INTO encontrado
      FROM public.no_reportado n
      WHERE n.id = no_reportado
        AND n.organizacion_id = organizacion;

      IF encontrado IS NULL THEN
        RAISE EXCEPTION
          'Ese no reportado no existe en esa organización, así que no se marca.';
      END IF;

      -- --- La marca, una sola vez. ---
      UPDATE public.no_reportado n
         SET notificado_en = aceptado
       WHERE n.id = encontrado
         AND n.notificado_en IS NULL
      RETURNING n.id INTO marcada;

      IF marcada IS NULL THEN
        RETURN 'ya-estaba';
      END IF;
      RETURN 'marcado';
    END;
    $fn$;

    -- Solo la credencial del sistema. Ninguna persona marca: la marca la pone
    -- el sistema cuando el servicio de correo acepta el mensaje.
    REVOKE ALL ON FUNCTION public.marcar_no_reportado_notificado(uuid, uuid, timestamptz)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.marcar_no_reportado_notificado(uuid, uuid, timestamptz)
      TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.marcar_no_reportado_notificado(uuid, uuid, timestamptz). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- Post-comprobaciones: no basta que exista.
  IF to_regprocedure('public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.marcar_no_reportado_notificado no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef
             FROM pg_proc p
             WHERE p.oid = 'public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.marcar_no_reportado_notificado no quedó SECURITY DEFINER; como INVOKER no podría marcar, porque la credencial del sistema ya no tiene privilegios sobre public.no_reportado.';
  ELSIF has_function_privilege('authenticated', 'public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.marcar_no_reportado_notificado quedó ejecutable por una persona con sesión.';
  ELSIF has_function_privilege('anon', 'public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.marcar_no_reportado_notificado quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.marcar_no_reportado_notificado no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.marcar_no_reportado_notificado(uuid, uuid, timestamptz) creada exitosamente.';
  END IF;
END
$bloque$;

-- ------------------------------------------------------------
-- 2. La frontera de D-126, completa: la credencial del sistema no tiene
--    NINGÚN privilegio sobre public.no_reportado. Escribe por
--    registrar_no_reportado, lee por movimientos_de_la_organizacion y marca
--    por la operación de arriba.
--    Va DESPUÉS de crear la operación: si esto se aplicara antes y la
--    operación fallara, la marca quedaría sin camino.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    REVOKE SELECT, INSERT, UPDATE ON public.no_reportado FROM service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron quitar los privilegios de public.no_reportado a la credencial del sistema. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF has_table_privilege('service_role', 'public.no_reportado', 'SELECT')
     OR has_table_privilege('service_role', 'public.no_reportado', 'INSERT')
     OR has_table_privilege('service_role', 'public.no_reportado', 'UPDATE')
     OR has_table_privilege('service_role', 'public.no_reportado', 'DELETE')
     OR has_table_privilege('service_role', 'public.no_reportado', 'TRUNCATE') THEN
    RAISE EXCEPTION 'ERROR: la credencial del sistema conserva algún privilegio sobre public.no_reportado; D-126 y D-129 exigen que no tenga ninguno.';
  ELSE
    RAISE NOTICE 'OK: la credencial del sistema no tiene ningún privilegio sobre public.no_reportado; escribe, lee y marca solo por operaciones (D-126, D-129).';
  END IF;
END
$bloque$;
