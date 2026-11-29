-- ============================================================
-- MIGRACIÓN 20261127140000_usuario_rol — HU-02.1 (tramo 5)
-- Origen: openspec/specs/acceso/spec.md, sección «Datos» (tabla usuario_rol) y
-- requisitos «Roles» (D-56, HU-02.CA-10) y «Reglas por rol en la base»
-- (HU-02.CA-1 a CA-8 y CA-10; D-62); openspec/specs/aviso-inicio/spec.md,
-- requisito «La asignación es coherente en la base» y su sección «Datos» (los
-- disparadores de los roles de la asignación, con sus candados), que HU-06.1
-- dejó para este ticket porque necesitan usuario_rol.
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261127140000_usuario_rol.sql.
-- Pruebas con datos: tests/base/prueba-usuario-rol.py.
--
-- QUÉ CREA
--   1. public.usuario_rol: qué roles tiene cada persona. Una persona puede
--      tener más de uno (D-56).
--   2. Cuatro funciones auxiliares que responden sí o no sobre quien consulta,
--      y ninguna devuelve filas. Corren con los privilegios de su dueño porque
--      las reglas las necesitan y, sin eso, la regla de usuario_rol se
--      preguntaría por usuario_rol y no terminaría nunca:
--        · public.tengo_rol(text)             — si quien consulta tiene ese rol
--        · public.supervisa_a(uuid)           — si supervisa a ese consultor
--        · public.puedo_ver_asignacion(uuid)  — si puede ver esa asignación
--        · public.puedo_ver_cliente(uuid)     — si puede ver ese cliente
--      Entran en la lista cerrada de supabase/comprobaciones/estructura.sql,
--      que es lo que ese cambio exige (D-74).
--      Ninguna es STRICT, y ante un argumento nulo las cuatro responden «no»,
--      no nulo: la comprobación del argumento va ANTES que la del rol, porque
--      si no la dirección obtenía «sí» preguntando por una asignación o un
--      cliente que no se nombra. Lo fija el caso N7b de
--      tests/base/prueba-usuario-rol.py, con la identidad de la dirección; la
--      validación no lo puede fijar, porque corre sin sesión.
--   3. Reglas de la base activadas y forzadas en usuario_rol, y su regla
--      restrictiva de separación por organización.
--   4. Las cinco reglas permisivas por rol, una por tabla: usuario_rol,
--      usuario, cliente, asignacion y aviso_inicio. Son solo de lectura: la
--      columna «Cambia» de la tabla del requisito dice «nadie» en esta
--      entrega.
--   5. public.comprobar_roles_de_asignacion() y su disparador: no se crea ni
--      se cambia una asignación cuyo supervisor no tenga el rol `supervisor`
--      ni cuyo consultor no tenga el rol `consultor`.
--   6. public.impedir_quitar_rol_en_uso() y su disparador: no se quita, ni se
--      cambia por otro, el rol de quien tiene una asignación que no ha
--      terminado. El día se cuenta en la zona horaria del cliente de esa
--      asignación, no en la del servidor.
--   7. Privilegios: authenticated puede leer las cinco tablas, y solo leer;
--      anon no recibe nada; en usuario_rol las personas no reciben TRUNCATE,
--      TRIGGER ni REFERENCES.
--
-- POR QUÉ LOS CANDADOS
--   Las dos direcciones de la misma regla se comprueban en disparadores
--   distintos: uno al escribir la asignación y otro al tocar el rol. Sin
--   candado, una asignación nueva y un rol quitado a la vez pasarían las dos
--   comprobaciones y dejarían una asignación cuyo supervisor no tiene el rol.
--   Los dos toman primero un candado sobre la fila del usuario en
--   public.usuario, así que uno espera al otro. Cuando hay que tomar dos
--   candados —el del consultor y el del supervisor—, se toman en orden de
--   identificador, para que dos asignaciones simultáneas con las mismas
--   personas no se bloqueen entre sí.
--   El modo es FOR NO KEY UPDATE, y eso importa tanto como el orden: las
--   llaves foráneas de la propia escritura ya dejan un FOR KEY SHARE sobre
--   esas filas de public.usuario, y FOR UPDATE choca con el FOR KEY SHARE de
--   otra transacción. Con FOR UPDATE, dos transacciones que tocaran a las
--   mismas personas se quedaban cada una con su KEY SHARE esperando el
--   FOR UPDATE de la otra, y el motor abortaba una: el orden no lo evitaba,
--   porque el candado en conflicto se toma antes de que el disparador corra.
--   FOR NO KEY UPDATE es compatible con KEY SHARE y sigue excluyendo a los dos
--   disparadores entre sí, que es lo único que este candado tiene que lograr.
--
-- LÍMITES DECLARADOS
--   - `parametro` y `no_reportado` no existen todavía: los crea HU-07.1, y sus
--     reglas por rol van con ellas por la Definition of Done de Migración/DB.
--     Hasta entonces, las dos filas que les corresponden en «Reglas por rol en
--     la base» no tienen regla ni caso de prueba.
--   - Los disparadores corren con los permisos de quien escribe. Si quien
--     escribe no puede leer usuario_rol ni asignacion, la comprobación no ve
--     nada y rechaza: el lado seguro. En esta entrega solo escriben estas
--     tablas los datos de arranque, con el rol de las migraciones.
--   - El día del cliente se toma de la hora de inicio de la transacción
--     (`now()`), no del reloj en curso: dentro de una misma transacción la
--     respuesta no cambia a mitad de camino. Es el mismo criterio de D-102.
--   - Un disparador no impide que el dueño de la tabla lo apague antes de
--     escribir: ALTER TABLE es suyo. Ese dueño es el rol de las migraciones,
--     que el sistema en servicio no usa (el mismo límite que dejó escrito
--     HU-06.1 en el caso P11 de tests/base/prueba-aviso-modelo.py).
-- ============================================================


-- ------------------------------------------------------------
-- 1. public.usuario_rol — tabla: si ya existe, es anomalía y se aborta.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  IF to_regclass('public.usuario_rol') IS NOT NULL THEN
    RAISE EXCEPTION 'ABORTA: public.usuario_rol ya existe. Anomalía — no se crea sobre datos existentes.';
  END IF;

  BEGIN
    CREATE TABLE public.usuario_rol (
      usuario_id      uuid NOT NULL,
      organizacion_id uuid NOT NULL,
      rol             text NOT NULL,
      CONSTRAINT usuario_rol_pkey PRIMARY KEY (usuario_id, rol),
      CONSTRAINT usuario_rol_usuario_fkey FOREIGN KEY (usuario_id, organizacion_id)
        REFERENCES public.usuario (id, organizacion_id),
      CONSTRAINT usuario_rol_rol_check CHECK (rol IN ('consultor', 'supervisor', 'direccion'))
    );
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.usuario_rol. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regclass('public.usuario_rol') IS NOT NULL THEN
    RAISE NOTICE 'OK: public.usuario_rol creada exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación de public.usuario_rol no dio error, pero la tabla no existe.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 2. public.tengo_rol(text) — recreable. Sí si quien consulta tiene ese rol.
--    Con los privilegios de su dueño: la regla de usuario_rol la llama, y si
--    la lectura pasara por las reglas se preguntaría por sí misma.
--    No es STRICT: un rol nulo responde «no», no nulo.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.tengo_rol(rol text)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      SELECT EXISTS (SELECT 1
                       FROM public.usuario_rol r
                      WHERE r.usuario_id = (SELECT auth.uid())
                        AND r.rol = tengo_rol.rol);
    $fn$;
    REVOKE ALL ON FUNCTION public.tengo_rol(text) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.tengo_rol(text) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.tengo_rol(text). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.tengo_rol(text)') IS NOT NULL
     AND has_function_privilege('authenticated', 'public.tengo_rol(text)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.tengo_rol(text)', 'EXECUTE') THEN
    RAISE NOTICE 'OK: función public.tengo_rol(text) creada exitosamente, y solo la ejecuta quien tiene sesión.';
  ELSE
    RAISE EXCEPTION 'ERROR: public.tengo_rol(text) no existe, o la puede ejecutar quien no ha entrado.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 3. public.supervisa_a(uuid) — recreable. Sí si quien consulta supervisa
--    alguna asignación de ese consultor. La usa la regla de usuario: un
--    supervisor ve a los consultores que supervisa.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.supervisa_a(consultor uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      SELECT EXISTS (SELECT 1
                       FROM public.asignacion a
                      WHERE a.supervisor_id = (SELECT auth.uid())
                        AND a.consultor_id = supervisa_a.consultor);
    $fn$;
    REVOKE ALL ON FUNCTION public.supervisa_a(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.supervisa_a(uuid) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.supervisa_a(uuid). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.supervisa_a(uuid)') IS NOT NULL
     AND has_function_privilege('authenticated', 'public.supervisa_a(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.supervisa_a(uuid)', 'EXECUTE') THEN
    RAISE NOTICE 'OK: función public.supervisa_a(uuid) creada exitosamente, y solo la ejecuta quien tiene sesión.';
  ELSE
    RAISE EXCEPTION 'ERROR: public.supervisa_a(uuid) no existe, o la puede ejecutar quien no ha entrado.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 4. public.puedo_ver_asignacion(uuid) — recreable. Sí si quien consulta es
--    su consultor, su supervisor, o tiene el rol dirección. La organización
--    la sigue exigiendo la regla restrictiva de separación, que se suma a
--    esta: la dirección ve «todas las de su organización», no más.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.puedo_ver_asignacion(asignacion uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      -- El argumento primero: sin asignación por la que preguntar, la
      -- respuesta es «no» aunque quien pregunte sea la dirección. Una función
      -- de autorización no puede decir «sí» a una pregunta sin sujeto.
      SELECT puedo_ver_asignacion.asignacion IS NOT NULL
         AND (public.tengo_rol('direccion')
          OR EXISTS (SELECT 1
                       FROM public.asignacion a
                      WHERE a.id = puedo_ver_asignacion.asignacion
                        AND (SELECT auth.uid()) IN (a.consultor_id, a.supervisor_id)));
    $fn$;
    REVOKE ALL ON FUNCTION public.puedo_ver_asignacion(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.puedo_ver_asignacion(uuid) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.puedo_ver_asignacion(uuid). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.puedo_ver_asignacion(uuid)') IS NOT NULL
     AND has_function_privilege('authenticated', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE') THEN
    RAISE NOTICE 'OK: función public.puedo_ver_asignacion(uuid) creada exitosamente, y solo la ejecuta quien tiene sesión.';
  ELSE
    RAISE EXCEPTION 'ERROR: public.puedo_ver_asignacion(uuid) no existe, o la puede ejecutar quien no ha entrado.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 5. public.puedo_ver_cliente(uuid) — recreable. Sí si quien consulta tiene
--    alguna asignación de ese cliente como consultor o como supervisor, o
--    tiene el rol dirección.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.puedo_ver_cliente(cliente uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      -- El argumento primero, por lo mismo que en puedo_ver_asignacion.
      SELECT puedo_ver_cliente.cliente IS NOT NULL
         AND (public.tengo_rol('direccion')
          OR EXISTS (SELECT 1
                       FROM public.asignacion a
                      WHERE a.cliente_id = puedo_ver_cliente.cliente
                        AND (SELECT auth.uid()) IN (a.consultor_id, a.supervisor_id)));
    $fn$;
    REVOKE ALL ON FUNCTION public.puedo_ver_cliente(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.puedo_ver_cliente(uuid) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.puedo_ver_cliente(uuid). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.puedo_ver_cliente(uuid)') IS NOT NULL
     AND has_function_privilege('authenticated', 'public.puedo_ver_cliente(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.puedo_ver_cliente(uuid)', 'EXECUTE') THEN
    RAISE NOTICE 'OK: función public.puedo_ver_cliente(uuid) creada exitosamente, y solo la ejecuta quien tiene sesión.';
  ELSE
    RAISE EXCEPTION 'ERROR: public.puedo_ver_cliente(uuid) no existe, o la puede ejecutar quien no ha entrado.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 6. Reglas de usuario_rol: activadas y forzadas también para el dueño.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    ALTER TABLE public.usuario_rol ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.usuario_rol FORCE ROW LEVEL SECURITY;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron activar y forzar las reglas de public.usuario_rol. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_class
             WHERE oid = 'public.usuario_rol'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
    RAISE NOTICE 'OK: reglas de public.usuario_rol activadas y forzadas.';
  ELSE
    RAISE EXCEPTION 'ERROR: las reglas de public.usuario_rol no quedaron activadas y forzadas.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 7. Regla restrictiva de separación en usuario_rol — recreable: se elimina
--    y se crea en el mismo bloque, para que no exista el estado «sin regla».
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM pg_policy
               WHERE polrelid = 'public.usuario_rol'::regclass AND polname = 'usuario_rol_separacion') THEN
      DROP POLICY usuario_rol_separacion ON public.usuario_rol;
    END IF;
    CREATE POLICY usuario_rol_separacion ON public.usuario_rol
      AS RESTRICTIVE
      FOR ALL
      TO PUBLIC
      USING (public.es_mi_organizacion(organizacion_id))
      WITH CHECK (public.es_mi_organizacion(organizacion_id));
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo recrear la regla usuario_rol_separacion; quedó como estaba. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_policy
             WHERE polrelid = 'public.usuario_rol'::regclass
               AND polname = 'usuario_rol_separacion' AND NOT polpermissive) THEN
    RAISE NOTICE 'OK: regla restrictiva usuario_rol_separacion creada exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación de la regla usuario_rol_separacion no dio error, pero no existe o no es restrictiva.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 8. Las cinco reglas permisivas por rol, una por tabla — recreables. Solo
--    de lectura: «Cambia: nadie» en esta entrega.
--    La fila «la propia» de usuario y de organizacion la pusieron
--    usuario_propio y organizacion_propia (HU-01.2); aquí se agrega lo que
--    cada rol ve además de lo propio, en una regla aparte, porque una
--    migración ya unida no se edita.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  r record;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('usuario_rol',  'usuario_rol_propio_o_direccion',
       '(usuario_id = ( SELECT auth.uid() AS uid)) OR public.tengo_rol(''direccion''::text)'),
      ('usuario',      'usuario_por_rol',
       'public.supervisa_a(id) OR public.tengo_rol(''direccion''::text)'),
      ('cliente',      'cliente_por_rol',
       'public.puedo_ver_cliente(id)'),
      ('asignacion',   'asignacion_por_rol',
       '(( SELECT auth.uid() AS uid) IN (consultor_id, supervisor_id)) OR public.tengo_rol(''direccion''::text)'),
      ('aviso_inicio', 'aviso_inicio_por_rol',
       'public.puedo_ver_asignacion(asignacion_id)')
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
-- 9. Los roles de la asignación, al escribirla — recreable. Corre con los
--    permisos de quien escribe: si no puede leer los roles, rechaza.
--    Toma primero los candados de las dos filas de usuario, en orden de
--    identificador, para que una asignación nueva y un rol quitado a la vez
--    no pasen las dos comprobaciones.
--
--    Va DESPUÉS de escribir, no antes, a propósito: un disparador BEFORE se
--    adelanta a las restricciones propias de la tabla —el NOT NULL de
--    consultor_id y supervisor_id, y el CHECK de que sean distintos— y una
--    asignación con un nulo, o con la misma persona en los dos papeles, se
--    rechazaba con el mensaje del rol en vez de con el suyo. El candado
--    protege igual la carrera: se toma antes de comprobar, y la otra
--    transacción espera (lo mismo vale al revés, porque el otro disparador
--    toma el candado antes de mirar las asignaciones).
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.comprobar_roles_de_asignacion()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path = ''
    AS $fn$
    BEGIN
      -- Los dos candados, en una sola sentencia y en orden de identificador.
      -- FOR NO KEY UPDATE, no FOR UPDATE: la llave foránea de esta misma
      -- inserción ya dejó un FOR KEY SHARE sobre estas filas, y FOR UPDATE
      -- choca con el FOR KEY SHARE de OTRA transacción. Dos transacciones que
      -- tocaran a las mismas personas se quedaban cada una con su KEY SHARE
      -- esperando el FOR UPDATE de la otra: el bloqueo cruzado que el orden de
      -- identificador pretendía evitar, y que el orden no puede evitar porque
      -- el candado en conflicto se tomó antes del disparador. FOR NO KEY
      -- UPDATE es compatible con KEY SHARE y sigue siendo exclusivo entre los
      -- dos disparadores, que es lo único que hace falta.
      -- QUIÉN FIJA ESTE MODO: la validación 1 a 1 (fila 19), que lee el
      -- cuerpo de las dos funciones; comprobado recreándolas con FOR UPDATE.
      -- tests/base/prueba-candados-concurrencia.py NO lo fija: toma los
      -- candados a mano, así que demuestra la propiedad del motor que justifica
      -- la elección, no qué modo usa este código.
      PERFORM 1 FROM public.usuario u
       WHERE u.id IN (NEW.consultor_id, NEW.supervisor_id)
       ORDER BY u.id
         FOR NO KEY UPDATE;

      IF NOT EXISTS (SELECT 1 FROM public.usuario_rol r
                      WHERE r.usuario_id = NEW.consultor_id AND r.rol = 'consultor') THEN
        RAISE EXCEPTION 'La asignación no se puede guardar: el consultor % no tiene el rol consultor. Dáselo antes, o cambia el consultor.',
          NEW.consultor_id;
      END IF;
      IF NOT EXISTS (SELECT 1 FROM public.usuario_rol r
                      WHERE r.usuario_id = NEW.supervisor_id AND r.rol = 'supervisor') THEN
        RAISE EXCEPTION 'La asignación no se puede guardar: el supervisor % no tiene el rol supervisor. Dáselo antes, o cambia el supervisor.',
          NEW.supervisor_id;
      END IF;
      RETURN NEW;
    END;
    $fn$;
    REVOKE ALL ON FUNCTION public.comprobar_roles_de_asignacion() FROM PUBLIC, anon, authenticated;

    IF EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.asignacion'::regclass AND tgname = 'asignacion_roles_coherentes') THEN
      DROP TRIGGER asignacion_roles_coherentes ON public.asignacion;
    END IF;
    CREATE TRIGGER asignacion_roles_coherentes
      AFTER INSERT OR UPDATE ON public.asignacion
      FOR EACH ROW EXECUTE FUNCTION public.comprobar_roles_de_asignacion();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear la comprobación de los roles de la asignación. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_trigger
             WHERE tgrelid = 'public.asignacion'::regclass
               AND tgname = 'asignacion_roles_coherentes' AND tgenabled = 'O') THEN
    RAISE NOTICE 'OK: disparador asignacion_roles_coherentes creado exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación del disparador asignacion_roles_coherentes no dio error, pero no existe o no está activo.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 10. El rol que está en uso no se quita — recreable. «No ha terminado»
--     quiere decir vigente o que todavía no empieza: `fin` nulo, o no
--     anterior al día de la asignación, que es la fecha en la zona horaria
--     de su cliente (Vocabulario de la especificación aviso-inicio).
--     También cubre cambiar el rol por otro: para quien tenía el rol, eso es
--     quitárselo.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.impedir_quitar_rol_en_uso()
      RETURNS trigger
      LANGUAGE plpgsql
      SET search_path = ''
    AS $fn$
    DECLARE
      sigue boolean;
    BEGIN
      -- Editar sin tocar a quién ni qué rol no quita nada.
      IF TG_OP = 'UPDATE' AND NEW.usuario_id = OLD.usuario_id AND NEW.rol = OLD.rol THEN
        RETURN NEW;
      END IF;

      -- El candado de la fila del usuario, antes de mirar sus asignaciones.
      -- FOR NO KEY UPDATE por lo mismo que en comprobar_roles_de_asignacion:
      -- exclusivo frente al otro disparador, compatible con el FOR KEY SHARE
      -- que dejan las llaves foráneas.
      PERFORM 1 FROM public.usuario u WHERE u.id = OLD.usuario_id FOR NO KEY UPDATE;

      IF OLD.rol = 'supervisor' THEN
        SELECT EXISTS (SELECT 1
                         FROM public.asignacion a
                         JOIN public.cliente c ON c.id = a.cliente_id
                        WHERE a.supervisor_id = OLD.usuario_id
                          AND (a.fin IS NULL
                               OR a.fin >= (now() AT TIME ZONE c.zona_horaria)::date))
          INTO sigue;
        IF sigue THEN
          RAISE EXCEPTION 'El rol supervisor no se le quita a % mientras supervise una asignación que no ha terminado. Cambia antes el supervisor de esas asignaciones.',
            OLD.usuario_id;
        END IF;
      ELSIF OLD.rol = 'consultor' THEN
        SELECT EXISTS (SELECT 1
                         FROM public.asignacion a
                         JOIN public.cliente c ON c.id = a.cliente_id
                        WHERE a.consultor_id = OLD.usuario_id
                          AND (a.fin IS NULL
                               OR a.fin >= (now() AT TIME ZONE c.zona_horaria)::date))
          INTO sigue;
        IF sigue THEN
          RAISE EXCEPTION 'El rol consultor no se le quita a % mientras tenga una asignación que no ha terminado. Así nadie avisa sin tener un rol que se lo permita.',
            OLD.usuario_id;
        END IF;
      END IF;

      RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
    END;
    $fn$;
    REVOKE ALL ON FUNCTION public.impedir_quitar_rol_en_uso() FROM PUBLIC, anon, authenticated;

    IF EXISTS (SELECT 1 FROM pg_trigger
               WHERE tgrelid = 'public.usuario_rol'::regclass AND tgname = 'usuario_rol_en_uso') THEN
      DROP TRIGGER usuario_rol_en_uso ON public.usuario_rol;
    END IF;
    CREATE TRIGGER usuario_rol_en_uso
      BEFORE UPDATE OR DELETE ON public.usuario_rol
      FOR EACH ROW EXECUTE FUNCTION public.impedir_quitar_rol_en_uso();
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear el bloqueo del rol en uso. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_trigger
             WHERE tgrelid = 'public.usuario_rol'::regclass
               AND tgname = 'usuario_rol_en_uso' AND tgenabled = 'O') THEN
    RAISE NOTICE 'OK: disparador usuario_rol_en_uso creado exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: la creación del disparador usuario_rol_en_uso no dio error, pero no existe o no está activo.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 11. Privilegios: leer, y solo leer, las cinco tablas; nada para quien no
--     ha entrado; y en usuario_rol, fuera lo que no pasa por las reglas.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    GRANT SELECT ON public.usuario_rol, public.cliente, public.asignacion, public.aviso_inicio
      TO authenticated;
    REVOKE TRUNCATE, TRIGGER, REFERENCES ON public.usuario_rol FROM anon, authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron ajustar los privilegios de las cinco tablas. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1
             FROM (VALUES ('public.usuario'), ('public.usuario_rol'), ('public.cliente'),
                          ('public.asignacion'), ('public.aviso_inicio')) AS t(tabla)
             WHERE NOT has_table_privilege('authenticated', t.tabla, 'SELECT')) THEN
    RAISE EXCEPTION 'ERROR: a authenticated le falta leer alguna de las cinco tablas con reglas por rol.';
  ELSIF EXISTS (SELECT 1
                FROM (VALUES ('public.usuario'), ('public.usuario_rol'), ('public.cliente'),
                             ('public.asignacion'), ('public.aviso_inicio')) AS t(tabla),
                     (VALUES ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                             ('REFERENCES')) AS p(priv)
                WHERE has_table_privilege('authenticated', t.tabla, p.priv)) THEN
    RAISE EXCEPTION 'ERROR: authenticated tiene algún privilegio de escritura sobre las tablas con reglas por rol.';
  ELSIF EXISTS (SELECT 1
                FROM (VALUES ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                             ('REFERENCES')) AS p(priv)
                WHERE has_table_privilege('anon', 'public.usuario_rol', p.priv)) THEN
    RAISE EXCEPTION 'ERROR: quien no ha entrado tiene algún privilegio sobre public.usuario_rol.';
  ELSE
    RAISE NOTICE 'OK: authenticated lee las cinco tablas y no escribe ninguna; anon no toca usuario_rol.';
  END IF;
END
$bloque$;
