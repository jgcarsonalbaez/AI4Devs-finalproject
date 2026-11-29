-- ============================================================
-- MIGRACIÓN 20261129011200_no_reportado — HU-07.1 (tramo 6)
-- Origen: openspec/specs/no-reportados/spec.md, sección «Datos» (tablas
-- `parametro` y `no_reportado`) y requisitos «Parámetro vigente»
-- (HU-07.CA-13, RF-14, D-81: el disparador que da a toda organización su
-- margen de 60 y su intervalo de 5, con la fecha de hoy DE LA ORGANIZACIÓN),
-- «Un no reportado por asignación y día» (HU-07.CA-6, RF-10) y «El no
-- reportado se conserva» (HU-07.CA-14, RF-13);
-- openspec/specs/acceso/spec.md, requisito «Reglas por rol en la base», las
-- dos filas que faltaban (`parametro` y `no_reportado`; D-62), que iban con
-- estas tablas por la Definition of Done de Migración/DB.
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261129011200_no_reportado.sql.
-- Pruebas con datos: tests/base/prueba-no-reportado.py.
--
-- QUÉ CREA
--   1. public.parametro: el margen y el intervalo de cada organización, con la
--      fecha desde la que rigen. La clave es una de dos, el margen es mayor
--      que 0 y el intervalo es de 5 o más y múltiplo de 5.
--   2. public.no_reportado: uno por asignación y día, con el instante en que se
--      detectó, los minutos de retraso y la marca de notificado.
--   3. Reglas de la base activadas y forzadas en las dos tablas, con su regla
--      restrictiva de separación por organización.
--   4. Las dos reglas permisivas por rol, solo de lectura («Cambia: nadie»):
--        · parametro_por_rol      — los de su organización, si es dirección.
--        · no_reportado_por_rol   — los de las asignaciones que supervisa
--          QUIEN TIENE EL ROL SUPERVISOR, y todos los de su organización si es
--          dirección. EL CONSULTOR NO LOS VE, TAMPOCO LOS SUYOS (D-62). El rol
--          se exige además del vínculo: ver la nota del bloque 5.
--   5. public.crear_parametros_de_organizacion() y su disparador: toda
--      organización nace con su margen de 60 y su intervalo de 5. Así no
--      depende de que la carga se acuerde de crearlos.
--   6. Los parámetros de las organizaciones que YA existían cuando esta
--      migración corre: el disparador solo cubre las que nacen después.
--   7. public.impedir_cambio_de_no_reportado() y sus dos disparadores: la fila
--      no se quita y no cambia, salvo pasar `notificado_en` de nulo a un
--      instante, una sola vez — para CUALQUIER identidad, incluida la
--      credencial del sistema.
--   8. Privilegios: las personas leen las dos tablas y no escriben ninguna;
--      quien no ha entrado no recibe nada; la credencial del sistema lee los
--      parámetros, y crea y marca no reportados, que es lo que la
--      especificación le atribuye.
--
-- POR QUÉ LA REGLA DEL NO REPORTADO NO USA puedo_ver_asignacion
--   Esa función dice sí también al CONSULTOR de la asignación, y aquí el
--   consultor no ve nada: es justo lo que D-62 decidió. La condición se escribe
--   en la propia regla, con un EXISTS sobre public.asignacion, y no en una
--   función nueva con los privilegios de su dueño: así la lista cerrada de
--   supabase/comprobaciones/estructura.sql no crece y no se añade superficie de
--   confianza. El EXISTS lee public.asignacion con los permisos de quien
--   consulta, así que la regla por rol de esa tabla se aplica también aquí, y
--   la restrictiva de separación sigue mandando por encima de las dos.
--   CORREGIDO EN LA RONDA 1 DEL TRAMO 6: esa frase decía que la regla de
--   `asignacion` «ya limita lo que cada quien ve», y se apoyaba en ella. No
--   alcanza: esa regla autoriza por el VÍNCULO (`auth.uid() IN (consultor_id,
--   supervisor_id)`), sin pedir rol, igual que decía esta. Por eso el rol se
--   exige aquí explícitamente y no se delega en el EXISTS.
--
-- DÓNDE SE CALCULA LA FECHA, Y POR QUÉ AQUÍ (control F4 del charter)
--   `vigente_desde` se calcula en el motor, con sus tipos: `now() AT TIME ZONE
--   <zona>` da el instante en la zona de la organización y `::date` su día.
--   No se pasa por el lenguaje anfitrión, que para un día del calendario solo
--   tiene un instante disfrazado de fecha. Y se toma de `now()`, el instante en
--   que empezó la transacción, no del reloj en curso: dentro de una misma
--   transacción la respuesta no cambia a mitad de camino (mismo criterio que
--   D-102).
--
-- LÍMITES DECLARADOS
--   - **`minutos_retraso` no lleva CHECK.** La especificación no lo pide y
--     quien calcula ese número es HU-07.2 (tramo 7). Queda dicho, no olvidado:
--     hoy la base aceptaría un retraso negativo si alguien lo escribiera.
--     *Y no se contradice con los CHECK de finitud añadidos en la ronda 1 del
--     tramo 6: son dos familias distintas. Un retraso negativo es una REGLA DE
--     NEGOCIO, y su dueño es quien calcula el número; un `'infinity'` en una
--     fecha o un instante es un VALOR IMPOSIBLE DEL TIPO, que ninguna regla de
--     negocio puede interpretar y que el control F4 manda no poder construir.*
--   - **El parámetro VIGENTE no se calcula aquí.** Esta migración guarda los
--     valores con su fecha; cuál rige hoy —el de la `vigente_desde` más
--     reciente que no pasa de la fecha de hoy de la organización— es la regla
--     de HU-07.2, y la organización a la que le falte uno no se clasifica.
--   - **El disparador de la organización corre con los permisos de quien
--     escribe.** Si quien inserta la organización no puede escribir en
--     `parametro`, la inserción falla entera: el lado seguro, porque una
--     organización sin parámetros no se clasifica nunca. En esta entrega solo
--     insertan organizaciones las migraciones y los datos de arranque, con el
--     rol de las migraciones; `authenticated` no tiene INSERT sobre
--     `organizacion`.
--   - **Un disparador no impide que el dueño de la tabla lo apague antes de
--     escribir:** ALTER TABLE es suyo. Ese dueño es el rol de las migraciones,
--     que el sistema en servicio no usa (el mismo límite que dejaron escrito
--     HU-06.1 y HU-02.1).
--   - **La credencial del sistema no tiene DELETE sobre `no_reportado`.** Así
--     que un intento suyo de quitar una fila lo corta el privilegio, antes de
--     que el disparador llegue a verlo; el disparador es la red para la
--     identidad que sí podría, que es el dueño. Las dos capas están probadas,
--     cada una nombrando quién la cortó.
--   - **Las nueve celdas de la matriz de permisos** por cada una de estas dos
--     tablas se prueban en tests/base/prueba-no-reportado.py exigiendo
--     `permission denied`, no cualquier error. La ampliación de las 45 celdas
--     de las cinco tablas de los tramos 2 a 4 sigue siendo de HU-02.4 (tramo
--     7) y va después del hallazgo 4 del ticket de deuda del tramo 5 (D-108).
-- ============================================================


-- ------------------------------------------------------------
-- 1. public.parametro — tabla: si ya existe, es anomalía y se aborta.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  IF to_regclass('public.parametro') IS NOT NULL THEN
    RAISE EXCEPTION 'ABORTA: public.parametro ya existe. Anomalía — no se crea sobre datos existentes.';
  END IF;

  BEGIN
    CREATE TABLE public.parametro (
      id              uuid    NOT NULL DEFAULT gen_random_uuid(),
      organizacion_id uuid    NOT NULL,
      clave           text    NOT NULL,
      valor           integer NOT NULL,
      vigente_desde   date    NOT NULL,
      CONSTRAINT parametro_pkey PRIMARY KEY (id),
      CONSTRAINT parametro_organizacion_fkey FOREIGN KEY (organizacion_id)
        REFERENCES public.organizacion (id),
      CONSTRAINT parametro_clave_check
        CHECK (clave IN ('margen_minutos', 'intervalo_minutos')),
      -- Cada clave con su rango. Se escriben por separado, como la spec, para
      -- que el mensaje del motor nombre la que se violó y no «el CHECK».
      CONSTRAINT parametro_margen_check
        CHECK (clave <> 'margen_minutos' OR valor > 0),
      CONSTRAINT parametro_intervalo_check
        CHECK (clave <> 'intervalo_minutos' OR (valor >= 5 AND valor % 5 = 0)),
      -- `date` admite 'infinity' y '-infinity', que no son días del
      -- calendario: con uno de ellos la regla del parámetro vigente no
      -- compara nada real. El tipo no puede construir el valor imposible
      -- (control F4). Hallazgo 8 de la corrida 1 de la ronda 1 del tramo 6.
      CONSTRAINT parametro_vigente_desde_finita_check
        CHECK (pg_catalog.isfinite(vigente_desde)),
      CONSTRAINT parametro_organizacion_id_clave_vigente_desde_key
        UNIQUE (organizacion_id, clave, vigente_desde)
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.parametro. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regclass('public.parametro') IS NOT NULL THEN
    RAISE NOTICE 'OK: public.parametro creada exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación de public.parametro no dio error, pero la tabla no existe.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 2. public.no_reportado — tabla: si ya existe, se aborta. Uno por asignación
--    y día (HU-07.CA-6). `notificado_en` admite nulo: nulo es sin notificar.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  IF to_regclass('public.no_reportado') IS NOT NULL THEN
    RAISE EXCEPTION 'ABORTA: public.no_reportado ya existe. Anomalía — no se crea sobre datos existentes.';
  END IF;

  BEGIN
    CREATE TABLE public.no_reportado (
      id              uuid        NOT NULL DEFAULT gen_random_uuid(),
      organizacion_id uuid        NOT NULL,
      asignacion_id   uuid        NOT NULL,
      fecha           date        NOT NULL,
      detectado_en    timestamptz NOT NULL,
      minutos_retraso integer     NOT NULL,
      notificado_en   timestamptz,
      CONSTRAINT no_reportado_pkey PRIMARY KEY (id),
      CONSTRAINT no_reportado_asignacion_fkey FOREIGN KEY (asignacion_id, organizacion_id)
        REFERENCES public.asignacion (id, organizacion_id),
      -- Los tres instantes y días son reales, no 'infinity'. El contrato habla
      -- del día del no reportado, del instante en que se detectó y del
      -- instante en que el correo se aceptó: con un infinito, el límite de 24
      -- horas de HU-07.2 no se puede calcular y la fila no cae en ninguna
      -- clasificación temporal. Control F4: el tipo no construye el valor
      -- imposible, en vez de descubrirlo tarde. Hallazgo 8 de la corrida 1 de
      -- la ronda 1 del tramo 6.
      CONSTRAINT no_reportado_fecha_finita_check
        CHECK (pg_catalog.isfinite(fecha)),
      CONSTRAINT no_reportado_detectado_en_finito_check
        CHECK (pg_catalog.isfinite(detectado_en)),
      -- Nulo es «sin notificar» y sigue valiendo; lo que no vale es un
      -- infinito haciéndose pasar por el instante de la aceptación.
      CONSTRAINT no_reportado_notificado_en_finito_check
        CHECK (notificado_en IS NULL OR pg_catalog.isfinite(notificado_en)),
      CONSTRAINT no_reportado_asignacion_id_fecha_key UNIQUE (asignacion_id, fecha)
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.no_reportado. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regclass('public.no_reportado') IS NOT NULL THEN
    RAISE NOTICE 'OK: public.no_reportado creada exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación de public.no_reportado no dio error, pero la tabla no existe.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 3. Reglas de las dos tablas: activadas y forzadas también para el dueño.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['parametro', 'no_reportado'] LOOP
    BEGIN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
      EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY', t);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'ERROR: no se pudieron activar y forzar las reglas de public.%. Motivo del motor: % (código %).',
        t, SQLERRM, SQLSTATE;
    END;

    IF EXISTS (SELECT 1 FROM pg_class
               WHERE oid = format('public.%I', t)::regclass
                 AND relrowsecurity AND relforcerowsecurity) THEN
      RAISE NOTICE 'OK: reglas de public.% activadas y forzadas.', t;
    ELSE
      RAISE EXCEPTION 'ERROR: las reglas de public.% no quedaron activadas y forzadas.', t;
    END IF;
  END LOOP;
END
$bloque$;


-- ------------------------------------------------------------
-- 4. Reglas restrictivas de separación — recreables: se eliminan y se crean en
--    el mismo bloque, para que no exista el estado «sin regla».
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  t text;
  regla text;
BEGIN
  FOREACH t IN ARRAY ARRAY['parametro', 'no_reportado'] LOOP
    regla := t || '_separacion';
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_policy
                 WHERE polrelid = format('public.%I', t)::regclass AND polname = regla) THEN
        EXECUTE format('DROP POLICY %I ON public.%I', regla, t);
      END IF;
      EXECUTE format('CREATE POLICY %I ON public.%I AS RESTRICTIVE FOR ALL TO PUBLIC '
                     'USING (public.es_mi_organizacion(organizacion_id)) '
                     'WITH CHECK (public.es_mi_organizacion(organizacion_id))', regla, t);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'ERROR: no se pudo recrear la regla %; quedó como estaba. Motivo del motor: % (código %).',
        regla, SQLERRM, SQLSTATE;
    END;

    IF EXISTS (SELECT 1 FROM pg_policy
               WHERE polrelid = format('public.%I', t)::regclass
                 AND polname = regla AND NOT polpermissive) THEN
      RAISE NOTICE 'OK: regla restrictiva % creada exitosamente.', regla;
    ELSE
      RAISE EXCEPTION 'ERROR: la creación de la regla % no dio error, pero no existe o no es restrictiva.',
        regla;
    END IF;
  END LOOP;
END
$bloque$;


-- ------------------------------------------------------------
-- 5. Las dos reglas permisivas por rol — recreables. Solo de lectura:
--    «Cambia: nadie» en esta entrega, y eso lo cumple el privilegio.
--    En `no_reportado` el consultor NO aparece a propósito: la condición
--    pregunta por el supervisor de la asignación, no por quien la puede ver.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('parametro',    'parametro_por_rol',
       'public.tengo_rol(''direccion''::text)'),
      -- EL ROL SE EXIGE, NO SE DEDUCE DEL VÍNCULO. Aparecer como
      -- `supervisor_id` de una asignación no es tener el rol supervisor: el
      -- candado de HU-02.1 solo impide quitar el rol MIENTRAS la asignación no
      -- haya terminado, así que al terminar se puede quitar y el vínculo
      -- histórico queda. Sin `tengo_rol('supervisor')`, quien quedara solo con
      -- rol consultor seguiría viendo los no reportados de esas asignaciones,
      -- contra D-62 —el consultor no los ve, tampoco los suyos—. Y la regla de
      -- `asignacion` no lo rescata: también autoriza por el vínculo
      -- (`auth.uid() IN (consultor_id, supervisor_id)`), sin pedir el rol.
      -- Hallazgo 1 de la corrida 2 de la ronda 1 del tramo 6; la corrida 1 lo
      -- trajo como sospecha que no podía demostrar con los fragmentos.
      ('no_reportado', 'no_reportado_por_rol',
       'public.tengo_rol(''direccion''::text) OR (public.tengo_rol(''supervisor''::text) '
       'AND EXISTS (SELECT 1 FROM public.asignacion a '
       'WHERE a.id = no_reportado.asignacion_id AND a.supervisor_id = (SELECT auth.uid())))')
    ) AS t(tabla, regla, condicion)
  LOOP
    BEGIN
      IF EXISTS (SELECT 1 FROM pg_policy
                 WHERE polrelid = format('public.%I', r.tabla)::regclass AND polname = r.regla) THEN
        EXECUTE format('DROP POLICY %I ON public.%I', r.regla, r.tabla);
      END IF;
      EXECUTE format('CREATE POLICY %I ON public.%I AS PERMISSIVE FOR SELECT TO authenticated USING (%s)',
                     r.regla, r.tabla, r.condicion);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'ERROR: no se pudo recrear la regla %; quedó como estaba. Motivo del motor: % (código %).',
        r.regla, SQLERRM, SQLSTATE;
    END;

    IF EXISTS (SELECT 1 FROM pg_policy
               WHERE polrelid = format('public.%I', r.tabla)::regclass
                 AND polname = r.regla AND polpermissive AND polcmd = 'r') THEN
      RAISE NOTICE 'OK: regla permisiva % creada exitosamente.', r.regla;
    ELSE
      RAISE EXCEPTION 'ERROR: la creación de la regla % no dio error, pero no existe, no es permisiva o no es solo de lectura.',
        r.regla;
    END IF;
  END LOOP;
END
$bloque$;


-- ------------------------------------------------------------
-- 6. Toda organización nace con su margen y su intervalo — recreable.
--    AFTER INSERT: la fila de la organización ya existe, así que la llave
--    foránea del parámetro resuelve. La fecha es la de hoy DE LA ORGANIZACIÓN
--    (control F4: el cálculo va en el motor, con sus tipos).
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.crear_parametros_de_organizacion()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path = ''
    AS $fn$
    DECLARE
      hoy_de_la_organizacion date := (now() AT TIME ZONE NEW.zona_horaria)::date;
    BEGIN
      INSERT INTO public.parametro (organizacion_id, clave, valor, vigente_desde)
      VALUES (NEW.id, 'margen_minutos',    60, hoy_de_la_organizacion),
             (NEW.id, 'intervalo_minutos',  5, hoy_de_la_organizacion);
      RETURN NULL;
    END;
    $fn$;
    REVOKE ALL ON FUNCTION public.crear_parametros_de_organizacion() FROM PUBLIC, anon, authenticated;

    IF EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.organizacion'::regclass
                 AND tgname = 'organizacion_parametros_de_arranque') THEN
      DROP TRIGGER organizacion_parametros_de_arranque ON public.organizacion;
    END IF;
    CREATE TRIGGER organizacion_parametros_de_arranque
      AFTER INSERT ON public.organizacion
      FOR EACH ROW EXECUTE FUNCTION public.crear_parametros_de_organizacion();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear el disparador de los parámetros de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_trigger
             WHERE tgrelid = 'public.organizacion'::regclass
               AND tgname = 'organizacion_parametros_de_arranque' AND tgenabled = 'O') THEN
    RAISE NOTICE 'OK: disparador organizacion_parametros_de_arranque creado exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación del disparador organizacion_parametros_de_arranque no dio error, pero no existe o no está activo.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 7. Las organizaciones que YA existían. El disparador de arriba solo cubre
--    las que nacen después de él; sin este paso, una base con datos quedaría
--    con organizaciones sin parámetros, y esas no se clasifican nunca.
--    Sobre una base nueva no hay ninguna, y el mensaje lo dice en vez de
--    callar.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  pendientes integer;
  quedan integer;
BEGIN
  SELECT count(*) INTO pendientes
    FROM public.organizacion o
   WHERE NOT EXISTS (SELECT 1 FROM public.parametro p WHERE p.organizacion_id = o.id);

  BEGIN
    INSERT INTO public.parametro (organizacion_id, clave, valor, vigente_desde)
    SELECT o.id, c.clave, c.valor, (now() AT TIME ZONE o.zona_horaria)::date
      FROM public.organizacion o
      CROSS JOIN (VALUES ('margen_minutos', 60), ('intervalo_minutos', 5)) AS c(clave, valor)
     WHERE NOT EXISTS (SELECT 1 FROM public.parametro p WHERE p.organizacion_id = o.id);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear los parámetros de las % organizaciones que ya existían. Motivo del motor: % (código %).',
      pendientes, SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO quedan
    FROM public.organizacion o
   WHERE NOT EXISTS (SELECT 1 FROM public.parametro p WHERE p.organizacion_id = o.id);

  IF quedan > 0 THEN
    RAISE EXCEPTION 'ERROR: la carga no dio error, pero % organizaciones siguen sin parámetros.', quedan;
  ELSIF pendientes = 0 THEN
    RAISE NOTICE 'OK: ninguna organización existía todavía; sus parámetros los pondrá el disparador.';
  ELSE
    RAISE NOTICE 'OK: % organizaciones que ya existían recibieron su margen y su intervalo.', pendientes;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 8. El no reportado se conserva — recreable. La fila no se quita y no cambia,
--    salvo pasar `notificado_en` de nulo a un instante, una sola vez. Corre con
--    los permisos de quien escribe y rechaza siempre que corresponde: no
--    depende de quién, así que cubre también la credencial del sistema.
--    Uno por fila (editar o quitar) y uno por sentencia (vaciar la tabla), que
--    es el camino que no dispara el de fila.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.impedir_cambio_de_no_reportado()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path = ''
    AS $fn$
    BEGIN
      -- Primero, y antes de mirar OLD o NEW: en un disparador de sentencia
      -- (TRUNCATE) no existen.
      IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
        RAISE EXCEPTION 'El no reportado no se quita: es el registro de que, al vencer el margen, nadie avisó (HU-07.CA-14). Orden rechazada: %.',
          TG_OP;
      END IF;

      IF NEW.id IS DISTINCT FROM OLD.id
         OR NEW.organizacion_id IS DISTINCT FROM OLD.organizacion_id
         OR NEW.asignacion_id IS DISTINCT FROM OLD.asignacion_id
         OR NEW.fecha IS DISTINCT FROM OLD.fecha
         OR NEW.detectado_en IS DISTINCT FROM OLD.detectado_en
         OR NEW.minutos_retraso IS DISTINCT FROM OLD.minutos_retraso THEN
        RAISE EXCEPTION 'El no reportado no cambia: su asignación, su fecha, su detectado_en y sus minutos_retraso se conservan (HU-07.CA-14). Lo único que cambia es notificado_en.';
      END IF;

      IF OLD.notificado_en IS NOT NULL THEN
        RAISE EXCEPTION 'notificado_en ya tiene valor (%) y no se cambia: la marca de notificado se pone una sola vez.',
          OLD.notificado_en;
      END IF;

      IF NEW.notificado_en IS NULL THEN
        RAISE EXCEPTION 'El único cambio que se acepta es pasar notificado_en de nulo a un instante, y esta orden no lo cambia.';
      END IF;

      RETURN NEW;
    END;
    $fn$;
    REVOKE ALL ON FUNCTION public.impedir_cambio_de_no_reportado() FROM PUBLIC, anon, authenticated;

    IF EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.no_reportado'::regclass
                 AND tgname = 'no_reportado_se_conserva') THEN
      DROP TRIGGER no_reportado_se_conserva ON public.no_reportado;
    END IF;
    CREATE TRIGGER no_reportado_se_conserva
      BEFORE UPDATE OR DELETE ON public.no_reportado
      FOR EACH ROW EXECUTE FUNCTION public.impedir_cambio_de_no_reportado();

    IF EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.no_reportado'::regclass
                 AND tgname = 'no_reportado_no_se_vacia') THEN
      DROP TRIGGER no_reportado_no_se_vacia ON public.no_reportado;
    END IF;
    CREATE TRIGGER no_reportado_no_se_vacia
      BEFORE TRUNCATE ON public.no_reportado
      FOR EACH STATEMENT EXECUTE FUNCTION public.impedir_cambio_de_no_reportado();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear el bloqueo de cambios del no reportado. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF (SELECT count(*) FROM pg_trigger
      WHERE tgrelid = 'public.no_reportado'::regclass
        AND tgname IN ('no_reportado_se_conserva', 'no_reportado_no_se_vacia')
        AND tgenabled = 'O') = 2 THEN
    RAISE NOTICE 'OK: disparadores no_reportado_se_conserva y no_reportado_no_se_vacia creados exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación del bloqueo de cambios del no reportado no dio error, pero falta un disparador o no está activo.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 9. Privilegios. Se parte de cero a propósito: la plataforma da por omisión
--    TRUNCATE, TRIGGER y REFERENCES sobre una tabla nueva a anon,
--    authenticated y service_role (medido en la base local el 29/11/2026), y
--    TRUNCATE vacía una tabla sin pasar por las reglas. Después se da solo lo
--    que cada identidad necesita.
--    La credencial del sistema lee los parámetros y crea y marca no
--    reportados, que es lo que la especificación le atribuye («los crea el
--    sistema», requisito «El no reportado se conserva»); no recibe DELETE,
--    así que quitar una fila se lo corta el privilegio antes del disparador.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    REVOKE ALL ON public.parametro, public.no_reportado
      FROM PUBLIC, anon, authenticated, service_role;
    GRANT SELECT ON public.parametro, public.no_reportado TO authenticated;
    GRANT SELECT ON public.parametro TO service_role;
    GRANT SELECT, INSERT, UPDATE ON public.no_reportado TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron ajustar los privilegios de public.parametro y public.no_reportado. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1
             FROM (VALUES ('public.parametro'), ('public.no_reportado')) AS t(tabla)
             WHERE NOT has_table_privilege('authenticated', t.tabla, 'SELECT')) THEN
    RAISE EXCEPTION 'ERROR: a authenticated le falta leer alguna de las dos tablas nuevas.';
  ELSIF EXISTS (SELECT 1
                FROM (VALUES ('public.parametro'), ('public.no_reportado')) AS t(tabla),
                     (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                             ('REFERENCES')) AS p(priv)
                WHERE has_table_privilege('authenticated', t.tabla, p.priv)) THEN
    RAISE EXCEPTION 'ERROR: authenticated tiene algún privilegio de escritura sobre parametro o no_reportado.';
  ELSIF EXISTS (SELECT 1
                FROM (VALUES ('public.parametro'), ('public.no_reportado')) AS t(tabla),
                     (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                             ('REFERENCES')) AS p(priv)
                WHERE has_table_privilege('anon', t.tabla, p.priv)) THEN
    RAISE EXCEPTION 'ERROR: quien no ha entrado tiene algún privilegio sobre parametro o no_reportado.';
  ELSIF NOT (has_table_privilege('service_role', 'public.parametro', 'SELECT')
             AND has_table_privilege('service_role', 'public.no_reportado', 'SELECT')
             AND has_table_privilege('service_role', 'public.no_reportado', 'INSERT')
             AND has_table_privilege('service_role', 'public.no_reportado', 'UPDATE')) THEN
    RAISE EXCEPTION 'ERROR: a la credencial del sistema le falta leer los parámetros, o crear y marcar no reportados.';
  ELSIF has_table_privilege('service_role', 'public.no_reportado', 'DELETE')
        OR has_table_privilege('service_role', 'public.parametro', 'INSERT')
        OR has_table_privilege('service_role', 'public.parametro', 'UPDATE')
        OR has_table_privilege('service_role', 'public.parametro', 'DELETE')
        OR has_table_privilege('service_role', 'public.parametro', 'TRUNCATE')
        OR has_table_privilege('service_role', 'public.no_reportado', 'TRUNCATE') THEN
    RAISE EXCEPTION 'ERROR: la credencial del sistema tiene más de lo que la especificación le atribuye.';
  ELSE
    RAISE NOTICE 'OK: las personas leen las dos tablas y no escriben ninguna; quien no ha entrado no toca nada; la credencial del sistema lee parámetros y crea y marca no reportados.';
  END IF;
END
$bloque$;
