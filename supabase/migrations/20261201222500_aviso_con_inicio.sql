-- ============================================================
-- MIGRACIÓN 20261201222500_aviso_con_inicio — corrección del tramo 8
-- Origen: hallazgo 1 (CRÍTICO) de la ronda 1 de la revisión adversarial del
-- tramo 8, corrida 1 (01/12/2026). Decisiones D-127 y D-128.
--
-- ES UNA SOLA MIGRACIÓN PARA LAS DOS DECISIONES, A PROPÓSITO
--   D-127 (recomprobar el instante y el día) y D-128 (recomprobar la
--   clasificación) se tomaron en dos momentos de la misma sesión, y hubo una
--   migración intermedia que solo hacía lo primero. La segunda la deshacía por
--   completo —creaba una función de cuatro argumentos para eliminarla acto
--   seguido—, así que se fundieron en esta con el OK de la Dirección, antes de
--   commitear ninguna de las dos. La intermedia quedó respaldada en
--   RespaldoCarson/BackUpTemp/20261201-M2-migracion-intermedia-aviso/.
--   Las dos decisiones siguen separadas donde importa: en la tabla de
--   decisiones del spec, con su fundamento cada una.
-- Origen de requisito: openspec/specs/aviso-inicio/spec.md, requisito
-- «Registrar el aviso» y «Puntual o llegada tardía» (HU-06.CA-5, CA-6).
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261201222500_aviso_con_inicio.sql.
-- Pruebas con datos: tests/base/prueba-registro-de-aviso.py (N17 y N18).
--
-- QUÉ CAMBIA
--   La operación pasa a recibir un argumento más —`inicio`, el instante del
--   inicio comprometido que calculó el servidor— y con él comprueba la
--   CLASIFICACIÓN. Con D-127 ya no se podía falsificar la hora ni el día;
--   esto cierra el tercio que faltaba.
--   La versión de CUATRO argumentos SE ELIMINA. No es limpieza: dejarla viva
--   dejaría el agujero abierto, porque quien llama elige la sobrecarga.
--
-- EL AGUJERO QUE CIERRA, MEDIDO — LOS CUATRO CASOS
--   La operación está concedida a `authenticated`, así que un consultor con
--   sesión puede llamarla DIRECTAMENTE por REST sin pasar por el servidor. La
--   función recibía `dia`, `recibido` y `retraso` y los creía. Medido el
--   01/12/2026 contra la función de cuatro argumentos, con los casos N15 a N18
--   de tests/base/prueba-registro-de-aviso.py. Los cuatro se escribieron ANTES
--   de esta migración y se vieron en rojo: es el paso 5 del control G6.
--     - N15, `recibido = now() - interval '3 hours'`: NO se detuvo, devolvió
--       «false|-|true». Un consultor podía declarar que su toque llegó a
--       cualquier hora.
--     - N16, `dia = current_date + 1`: NO se detuvo, devolvió «false|-|false»
--       —el tercer campo es `aviso_fecha = current_date`—, así que el aviso
--       quedó escrito PARA MAÑANA. Mañana `clasificarAsignacion` vería «ya
--       avisó» y no crearía el no reportado. Es el peor de los cuatro.
--     - N17, `retraso = null` («puntual») con el margen vencido: NO se detuvo,
--       devolvió «false|-|true». Un consultor tardío podía quedar como
--       puntual, y además impedir el no reportado del día.
--     - N18, `retraso = 1` con el atraso real muy por encima: NO se detuvo,
--       devolvió «false|1|true». El sub-reporte no tenía ningún tope.
--   La siembra de esos casos pone el inicio comprometido `ATRASO_TARDIO` (90)
--   minutos atrás. El margen NO lo siembra la suite: son los 60 minutos que
--   pone `organizacion_parametros_de_arranque` al crear la organización, y
--   sembrar una fila propia con fecha anterior no sirve —pierde el
--   `ORDER BY vigente_desde DESC` de abajo—, lo que costó una corrida el
--   01/12/2026.
--
-- POR QUÉ EL SERVIDOR MANDA EL INICIO EN VEZ DE QUE LA BASE LO CALCULE
--   `AT TIME ZONE` tiene dos direcciones y no son iguales:
--     - `timestamptz AT TIME ZONE zona` → hora local. Un instante tiene UNA
--       sola hora local en una zona. NO es ambigua.
--     - `timestamp AT TIME ZONE zona` → instante. Una hora local puede
--       corresponder a dos instantes, o a ninguno, el día de un cambio de
--       hora. AMBIGUA.
--   Calcular el inicio comprometido aquí necesitaría la ambigua, y por esa
--   dirección está medido que el motor y la especificación discrepan
--   (PostgreSQL 17.6, 01/12/2026; es el fundamento de D-124). Recibirlo ya
--   calculado y comprobarlo con la dirección NO ambigua da el mismo resultado
--   sin tocar esa discrepancia: la base confirma que ese instante, leído como
--   hora local del cliente, es exactamente el día y la hora de inicio de la
--   asignación.
--   D-124 sigue intacta: la base no DECIDE la clasificación, la VERIFICA. El
--   único lugar que decide es lib/aviso/regla.ts, y una discrepancia entre los
--   dos ya no pasa en silencio.
--
-- EL RESIDUO, DECLARADO
--   La hora que no existe el día del salto de primavera: ahí ningún instante
--   tiene esa hora local, así que el ida y vuelta no puede dar exactamente
--   `hora_inicio` y la comprobación rechazaría un aviso legítimo. Las zonas de
--   los datos de esta entrega no tienen cambio de hora. Queda en «Riesgos
--   aceptados» de aviso-inicio/spec.md y en versiones futuras.
--
-- RADIO DEL FALLO (control F4)
--   Un argumento fuera de dominio, o una clasificación que no cuadra, detiene
--   ESA llamada con mensaje propio. No la pantalla ni la ejecución recurrente.
--   MODO DE FALLO NUEVO: si la organización no tiene margen vigente, la
--   operación SE DETIENE en vez de suponer uno. Radio: las peticiones de aviso
--   de esa organización, hasta que el parámetro exista. No se inventa un
--   margen porque inventarlo es decidir la clasificación con un dato que no
--   tenemos.
--   Las comprobaciones nuevas van DESPUÉS de la de identidad, para que quien
--   pregunta por una asignación ajena siga recibiendo el mensaje uniforme.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Fuera la versión de cuatro argumentos.
--    Va en su propio bloque y ANTES de crear la nueva: si esto falla, la
--    migración se detiene con nuestro mensaje y no queda media corrección.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  IF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') IS NOT NULL THEN
    BEGIN
      DROP FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'ERROR: no se pudo eliminar la versión de cuatro argumentos de public.registrar_aviso_inicio. Mientras exista, quien llama puede elegirla y saltarse la comprobación de la clasificación. Motivo del motor: % (código %).',
        SQLERRM, SQLSTATE;
    END;
  END IF;

  IF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: la eliminación de public.registrar_aviso_inicio(uuid, date, timestamptz, integer) no dio error, pero la función sigue existiendo.';
  ELSE
    RAISE NOTICE 'OK: la versión de cuatro argumentos de public.registrar_aviso_inicio quedó eliminada.';
  END IF;
END
$bloque$;

-- ------------------------------------------------------------
-- 2. La operación de registro, con el inicio comprometido.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.registrar_aviso_inicio(
      asignacion uuid,
      dia        date,
      recibido   timestamptz,
      retraso    integer,
      inicio     timestamptz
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
      org             uuid;
      zona            text;
      hora_del_inicio time;
      margen          integer;
      esperado        integer;
      local_del_inicio timestamp;
      -- Cuánto puede separarse el instante que manda el servidor del reloj de
      -- la base. El servidor toma su instante al recibir la petición, LUEGO
      -- lee los datos del consultor y solo después llama a esta operación, así
      -- que un instante legítimo siempre llega con algún retraso; y en el
      -- sistema desplegado el servidor y la base son máquinas distintas.
      -- Cinco minutos es ancho para no rechazar nunca una petición legítima, y
      -- estrecho frente a lo que cierra: el ataque medido movía el instante
      -- tres horas, y el del día entero, veinticuatro.
      tolerancia CONSTANT interval := interval '5 minutes';
      ahora_de_la_base timestamptz;
    BEGIN
      -- --- El dominio de cada argumento (F4). Fuera de él, se detiene. ---
      -- `coalesce` va SIN esquema a propósito: es una construcción del
      -- lenguaje SQL, no una función del catálogo, así que `pg_catalog.`
      -- delante la convierte en una búsqueda de función que no existe y la
      -- llamada muere con el mensaje del motor en vez del nuestro. Medido el
      -- 01/12/2026: N11, N12 y N13 cayeron con «function pg_catalog.coalesce
      -- (text, unknown) does not exist». Lo mismo valdría para `greatest` y
      -- `least`, que tampoco se pueden cualificar.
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

      -- --- Identidad, rol, organización, la zona y la hora de inicio del
      -- cliente, y EL CANDADO, en una sola consulta.
      -- El candado se toma sobre la fila de la asignación, en el mismo modo
      -- que la clasificación: dos FOR NO KEY UPDATE sobre la misma fila
      -- entran en conflicto, y ese conflicto es la exclusión que hace falta.
      -- `OF a` NO es decorativo: sin él el candado caería también sobre
      -- `public.cliente`, que esta operación no tiene por qué bloquear.
      SELECT a.organizacion_id, c.zona_horaria, a.hora_inicio
        INTO org, zona, hora_del_inicio
      FROM public.asignacion a
      JOIN public.cliente c ON c.id = a.cliente_id
      WHERE a.id = asignacion
        AND a.consultor_id = (SELECT auth.uid())
        AND public.tengo_rol('consultor')
        AND public.es_mi_organizacion(a.organizacion_id)
      FOR NO KEY UPDATE OF a;

      -- UN SOLO MENSAJE para «no existe», «es nula», «no es suya», «perdió el
      -- rol» y «el usuario no está activo». Es deliberado: el requisito manda
      -- responder a una asignación ajena «igual que si no existiera», así que
      -- distinguirlas diría a quien pregunta si la asignación existe.
      -- Va ANTES de las comprobaciones de abajo por eso mismo: el dominio de
      -- `inicio` no se comprueba antes, porque un `inicio` nulo derivado de
      -- una asignación ajena delataría que la asignación no es suya.
      IF org IS NULL THEN
        RAISE EXCEPTION
          'Esa asignación no existe o no es suya: el aviso lo registra el consultor de la asignación, con su rol de consultor y su sesión vigente.';
      END IF;

      IF inicio IS NULL OR NOT pg_catalog.isfinite(inicio) THEN
        RAISE EXCEPTION
          'El instante del inicio comprometido tiene que ser un instante real y llegó «%».',
          coalesce(inicio::text, 'nulo');
      END IF;

      -- --- QUIEN LLAMA NO ES NECESARIAMENTE EL SERVIDOR (D-127, D-128). ---

      -- 1. El instante del toque tiene que ser el del servidor.
      --    `clock_timestamp()` y no `now()`: `now()` es el instante en que
      --    empezó la transacción, el mismo para toda ella, así que compararlo
      --    consigo mismo no comprobaría nada.
      ahora_de_la_base := pg_catalog.clock_timestamp();
      IF recibido < ahora_de_la_base - tolerancia
         OR recibido > ahora_de_la_base + tolerancia THEN
        -- El mensaje nombra los DOS instantes y no la diferencia: `greatest` y
        -- `least` son construcciones del lenguaje y no se pueden cualificar
        -- con `search_path` vacío.
        RAISE EXCEPTION
          'El instante del toque tiene que ser el que tomó el servidor al recibir la petición. Llegó «%» y el reloj de la base dice «%». El aviso se registra con la hora del servidor: la del teléfono no cuenta.',
          recibido::text,
          ahora_de_la_base::text;
      END IF;

      -- 2. El día tiene que ser el día de la asignación en la zona de su
      --    cliente, en ese instante — la definición del Vocabulario, que es
      --    lo que `diaDeLaAsignacion` calcula. Dirección NO ambigua.
      IF dia <> (recibido AT TIME ZONE zona)::date THEN
        RAISE EXCEPTION
          'El día del aviso tiene que ser el día de la asignación en la zona de su cliente, que en ese instante es «%», y llegó «%». La pantalla quedó vieja: hay que volver a abrirla.',
          (recibido AT TIME ZONE zona)::date::text,
          dia::text;
      END IF;

      -- 3. El inicio comprometido que manda el servidor tiene que SER el de
      --    esta asignación: leído como hora local del cliente —dirección NO
      --    ambigua— da exactamente el día del aviso y su hora de inicio. Con
      --    eso el servidor no puede mover el inicio para fabricar otra
      --    clasificación.
      local_del_inicio := inicio AT TIME ZONE zona;
      IF local_del_inicio::date <> dia OR local_del_inicio::time <> hora_del_inicio THEN
        RAISE EXCEPTION
          'El inicio comprometido tiene que ser el día del aviso a la hora de inicio de la asignación —«% %» en la zona de su cliente—, y el instante que llegó es ahí «%».',
          dia::text, hora_del_inicio::text, local_del_inicio::text;
      END IF;

      -- 4. Y la clasificación tiene que ser la que dan ese inicio y el margen
      --    vigente. Es la MISMA aritmética que `clasificar`: puntual hasta el
      --    vencimiento inclusive, y si no, el piso de los minutos completos
      --    desde el inicio comprometido. Solo instantes: ninguna conversión de
      --    zona entra en esta cuenta.
      SELECT p.valor INTO margen
      FROM public.parametro p
      WHERE p.organizacion_id = org
        AND p.clave = 'margen_minutos'
        AND p.vigente_desde <= dia
      ORDER BY p.vigente_desde DESC
      LIMIT 1;

      IF margen IS NULL THEN
        RAISE EXCEPTION
          'La organización de esa asignación no tiene margen vigente al % , así que la clasificación del aviso no se puede comprobar. No se supone un margen: suponerlo sería decidir la clasificación con un dato que no tenemos.',
          dia::text;
      END IF;

      IF recibido <= inicio + pg_catalog.make_interval(mins => margen) THEN
        esperado := NULL;
      ELSE
        esperado := pg_catalog.floor(
          extract(epoch FROM (recibido - inicio)) / 60)::integer;
      END IF;

      IF retraso IS DISTINCT FROM esperado THEN
        RAISE EXCEPTION
          'La clasificación del aviso no es la que dan el inicio comprometido y el margen vigente: llegó «%» y corresponde «%». La decide el servidor y la base la comprueba; no se acepta otra.',
          coalesce(retraso::text, 'puntual'),
          coalesce(esperado::text, 'puntual');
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
        -- CON SU PROPIO SQLSTATE: esta es la ÚNICA de las siete respuestas que
        -- decide la base, así que el servidor tiene que distinguirla de un
        -- fallo cualquiera para responder «vuelve a pedirlo» en vez de «no se
        -- pudo». Distinguirla por el TEXTO ataría la decisión al idioma; el
        -- código es un dato. `CT001` es nuestro: el motor no asigna esa clase.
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
    -- ejecución recurrente no puede crear un aviso que evite un no reportado.
    REVOKE ALL ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz)
      FROM PUBLIC, anon, service_role;
    GRANT EXECUTE ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz)
      TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- Post-comprobaciones: no basta que exista; tiene que tener las propiedades
  -- de las que depende su corrección.
  IF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.registrar_aviso_inicio de cinco argumentos no dio error, pero la función no existe.';
  ELSIF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: volvió a existir la versión de cuatro argumentos de public.registrar_aviso_inicio; quien llama podría elegirla y saltarse la comprobación de la clasificación.';
  ELSIF (SELECT p.proisstrict
         FROM pg_proc p
         WHERE p.oid = 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó STRICT; así perdería en silencio todos los avisos puntuales, que llegan con minutos_retraso nulo.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'for no key update' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no toma el candado con FOR NO KEY UPDATE; sin él no excluye a la clasificación.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'no_reportado' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no comprueba el no reportado del día; es la comprobación con la que D-124 conserva HU-07.CA-20.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'clock_timestamp' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no compara el instante recibido con el reloj de la base; sin eso quien llama puede declarar cualquier hora (D-127).';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'margen_minutos' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no lee el margen vigente; sin él no puede comprobar la clasificación (D-128).';
  ELSIF has_function_privilege('anon', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable sin sesión (rol anon).';
  ELSIF has_function_privilege('service_role', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable por la credencial del sistema.';
  ELSIF NOT has_function_privilege('authenticated', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no quedó ejecutable por quien tiene sesión (rol authenticated).';
  ELSE
    RAISE NOTICE 'OK: función public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz) creada exitosamente, con la comprobación del inicio comprometido y de la clasificación.';
  END IF;
END
$bloque$;
