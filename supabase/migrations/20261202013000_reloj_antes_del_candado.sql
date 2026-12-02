-- ============================================================
-- MIGRACIÓN 20261202013000_reloj_antes_del_candado
-- Origen: hallazgo 2 —ALTO— de la ronda 2 de Thibaut sobre el tramo 8,
-- 01/12/2026. NACE DE UNA CORRECCIÓN NUESTRA: D-127, en
-- 20261201222500_aviso_con_inicio, que puso la comparación con el reloj
-- después del candado.
-- Origen de requisito: openspec/specs/aviso-inicio/spec.md, requisito
-- «Registrar el aviso» (D-127) y su escenario «dos peticiones a la vez».
-- Parte de openspec/plantillas/migracion-controlada.sql.
-- Validación 1 a 1: supabase/validaciones/20261202013000_reloj_antes_del_candado.sql.
-- Pruebas con datos: tests/base/prueba-candados-concurrencia.py (P7 y N4).
--
-- EL DEFECTO
--   `public.registrar_aviso_inicio` leía `clock_timestamp()` DESPUÉS de
--   esperar el candado de la asignación, y comparaba con él el instante del
--   toque. La espera contaba contra los cinco minutos de tolerancia: una
--   petición legítima que esperaba a otra lo bastante moría por «antigua»
--   antes de llegar a la búsqueda del aviso existente. El escenario «dos
--   peticiones a la vez» exige que las dos respuestas traigan el mismo aviso,
--   y la segunda recibía un error. Y una petición puntual que muriera así
--   podía acabar en un no reportado falso, si el consultor no reintentaba a
--   tiempo.
--
-- MEDIDO ANTES DE CORREGIR (rojo primero, paso 5 de G6), 01/12/2026:
--   N4 —la segunda petición con su instante a 4 min 45 s, y la primera
--   reteniendo el candado 30 s— murió con «El instante del toque tiene que ser
--   el que tomó el servidor…» en vez de devolver el aviso de la primera.
--
-- LA CORRECCIÓN, MÍNIMA (paso 4 de G6)
--   Lo único que cambia es CUÁNDO se lee el reloj: `ahora_de_la_base` se toma
--   al entrar, ANTES del candado. La comparación sigue donde estaba, después
--   del mensaje único de «no existe o no es suya», así que el orden de las
--   respuestas no cambia. Con el reloj leído al entrar, la tolerancia mide lo
--   que D-127 quiere medir —cuánto separa el instante del servidor del de la
--   base al llegar la petición— y no lo que tardó otra petición en soltar el
--   candado.
--   Lo demás, igual que 20261202003000: el margen con la fecha de hoy de la
--   organización (D-81), el día del aviso con la del cliente (D-127). Las dos
--   fechas siguen siendo distintas a propósito.
--
-- EL OBJETO COMPLETO (paso 6 de G6)
--   Misma firma, mismo VOLATILE —lo exige `clock_timestamp()`—, mismo
--   SECURITY DEFINER, mismo search_path vacío y nada STRICT. `CREATE OR
--   REPLACE` conserva el dueño y los privilegios; aun así se vuelven a declarar
--   abajo. Las post-comprobaciones verifican que exista, que no sea STRICT, el
--   candado, la elección del margen, la lectura del reloj y los privilegios;
--   VOLATILE, SECURITY DEFINER y el search_path no los miran ellas: los fija
--   P7 (LÍMITE) de tests/base/prueba-registro-de-aviso.py.
--
-- RADIO DEL FALLO (control F4)
--   El de antes: una llamada. La espera en el candado ya no lo agranda.
--   ⚠️ Por la API la espera tiene además un tope de 8 s (`lock_timeout` de
--   `authenticator`, D-102): pasado ese tope la base cancela con 55P03 y
--   esta operación no escribe nada (aviso-inicio/spec.md, «Registrar el aviso»).
-- ============================================================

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
      zona_de_la_organizacion text;
      hoy_de_la_organizacion  date;
      hora_del_inicio time;
      margen          integer;
      esperado        integer;
      local_del_inicio timestamp;
      -- Cuánto puede separarse el instante que manda el servidor del reloj de
      -- la base (D-127). Ver 20261201222500_aviso_con_inicio.
      tolerancia CONSTANT interval := interval '5 minutes';
      ahora_de_la_base timestamptz;
    BEGIN
      -- --- El dominio de cada argumento (F4). Fuera de él, se detiene. ---
      -- `coalesce` va SIN esquema a propósito: es una construcción del
      -- lenguaje SQL, no una función del catálogo (ver 20261201222500).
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

      -- --- El reloj de la base, AL ENTRAR y antes del candado (hallazgo 2
      -- —ALTO— de la ronda 2 de Thibaut del tramo 8). Si se leyera después,
      -- la espera en el candado contaría contra la tolerancia de D-127 y una
      -- petición legítima que esperó a otra moriría por «antigua». Se compara
      -- más abajo, en la comprobación 1.
      ahora_de_la_base := pg_catalog.clock_timestamp();

      -- --- Identidad, rol, organización, la zona del cliente Y LA DE LA
      -- ORGANIZACIÓN, la hora de inicio, y EL CANDADO, en una sola consulta.
      -- `OF a` NO es decorativo: sin él el candado caería también sobre
      -- `public.cliente` y `public.organizacion`, que esta operación no tiene
      -- por qué bloquear.
      SELECT a.organizacion_id, c.zona_horaria, o.zona_horaria, a.hora_inicio
        INTO org, zona, zona_de_la_organizacion, hora_del_inicio
      FROM public.asignacion a
      JOIN public.cliente c ON c.id = a.cliente_id
      JOIN public.organizacion o ON o.id = a.organizacion_id
      WHERE a.id = asignacion
        AND a.consultor_id = (SELECT auth.uid())
        AND public.tengo_rol('consultor')
        AND public.es_mi_organizacion(a.organizacion_id)
      FOR NO KEY UPDATE OF a;

      -- UN SOLO MENSAJE para «no existe», «es nula», «no es suya», «perdió el
      -- rol» y «el usuario no está activo»: el requisito manda responder a una
      -- asignación ajena «igual que si no existiera». Va ANTES de todas las
      -- comprobaciones de abajo por eso mismo.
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
      --    empezó la transacción, el mismo para toda ella. Se leyó al entrar,
      --    antes del candado (arriba).
      IF recibido < ahora_de_la_base - tolerancia
         OR recibido > ahora_de_la_base + tolerancia THEN
        RAISE EXCEPTION
          'El instante del toque tiene que ser el que tomó el servidor al recibir la petición. Llegó «%» y el reloj de la base dice «%». El aviso se registra con la hora del servidor: la del teléfono no cuenta.',
          recibido::text,
          ahora_de_la_base::text;
      END IF;

      -- 2. El día tiene que ser el día de la asignación en la zona de su
      --    CLIENTE, en ese instante (Vocabulario). Dirección NO ambigua.
      IF dia <> (recibido AT TIME ZONE zona)::date THEN
        RAISE EXCEPTION
          'El día del aviso tiene que ser el día de la asignación en la zona de su cliente, que en ese instante es «%», y llegó «%». La pantalla quedó vieja: hay que volver a abrirla.',
          (recibido AT TIME ZONE zona)::date::text,
          dia::text;
      END IF;

      -- 3. El inicio comprometido que manda el servidor tiene que SER el de
      --    esta asignación: leído como hora local del cliente —dirección NO
      --    ambigua— da exactamente el día del aviso y su hora de inicio.
      local_del_inicio := inicio AT TIME ZONE zona;
      IF local_del_inicio::date <> dia OR local_del_inicio::time <> hora_del_inicio THEN
        RAISE EXCEPTION
          'El inicio comprometido tiene que ser el día del aviso a la hora de inicio de la asignación —«% %» en la zona de su cliente—, y el instante que llegó es ahí «%».',
          dia::text, hora_del_inicio::text, local_del_inicio::text;
      END IF;

      -- 4. Y la clasificación tiene que ser la que dan ese inicio y el margen
      --    vigente.
      --    EL MARGEN SE ELIGE CON LA FECHA DE HOY DE LA ORGANIZACIÓN, no con el
      --    día del cliente (D-81, requisito «Parámetro vigente»): es la fecha
      --    con la que lo elige `parametroVigente`, en el mismo instante. Antes
      --    se elegía con `dia` y era el defecto que corrige esta migración.
      --    Dirección NO ambigua: de instante a hora local.
      hoy_de_la_organizacion := (recibido AT TIME ZONE zona_de_la_organizacion)::date;

      SELECT p.valor INTO margen
      FROM public.parametro p
      WHERE p.organizacion_id = org
        AND p.clave = 'margen_minutos'
        AND p.vigente_desde <= hoy_de_la_organizacion
      ORDER BY p.vigente_desde DESC
      LIMIT 1;

      IF margen IS NULL THEN
        RAISE EXCEPTION
          'La organización de esa asignación no tiene margen vigente al % —su fecha de hoy—, así que la clasificación del aviso no se puede comprobar. No se supone un margen: suponerlo sería decidir la clasificación con un dato que no tenemos.',
          hoy_de_la_organizacion::text;
      END IF;

      --    La cuenta es la de `clasificar`: puntual hasta el vencimiento
      --    inclusive, y si no, el piso de los minutos completos desde el inicio
      --    comprometido. Solo instantes.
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
        -- CON SU PROPIO SQLSTATE: es la única de las siete respuestas que
        -- decide la base. `CT001` es nuestro: el motor no asigna esa clase.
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

    -- Solo quien tiene sesión. La credencial del sistema NO.
    REVOKE ALL ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz)
      FROM PUBLIC, anon, service_role;
    GRANT EXECUTE ON FUNCTION public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz)
      TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo recrear public.registrar_aviso_inicio(uuid, date, timestamptz, integer, timestamptz) con el reloj leído antes del candado. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- Post-comprobaciones: las propiedades de las que depende su corrección,
  -- y la que esta migración agrega.
  IF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la recreación de public.registrar_aviso_inicio no dio error, pero la función no existe.';
  ELSIF to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: existe la versión de cuatro argumentos de public.registrar_aviso_inicio; quien llama podría elegirla y saltarse las comprobaciones.';
  ELSIF (SELECT p.proisstrict
         FROM pg_proc p
         WHERE p.oid = 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó STRICT; así perdería en silencio todos los avisos puntuales, que llegan con minutos_retraso nulo.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'for no key update of a' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no toma el candado con FOR NO KEY UPDATE OF a; sin él no excluye a la clasificación, o bloquea también al cliente y a la organización.';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'vigente_desde\s*<=\s*hoy_de_la_organizacion' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no elige el margen con la fecha de hoy de la organización (D-81).';
  ELSIF pg_get_functiondef('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure)
        !~* 'ahora_de_la_base\s*:=\s*pg_catalog\.clock_timestamp\(\);.*FOR NO KEY UPDATE OF a' THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no lee el reloj de la base antes del candado; la espera contaría contra la tolerancia de D-127.';
  ELSIF has_function_privilege('anon', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable sin sesión (rol anon).';
  ELSIF has_function_privilege('service_role', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio quedó ejecutable por la credencial del sistema.';
  ELSIF NOT has_function_privilege('authenticated', 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.registrar_aviso_inicio no quedó ejecutable por quien tiene sesión (rol authenticated).';
  ELSE
    RAISE NOTICE 'OK: función public.registrar_aviso_inicio recreada exitosamente: el reloj de la base se lee antes del candado.';
  END IF;
END
$bloque$;
