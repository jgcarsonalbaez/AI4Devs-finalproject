-- ============================================================
-- COMPROBACIÓN DE ESTRUCTURA — HU-03.1, de solo lectura
-- Origen: openspec/specs/acceso/spec.md, requisito «Separación por
-- organización en la base» (HU-03.CA-1 a CA-3).
--
-- Recorre TODAS las tablas de negocio y devuelve una fila por cada falla:
--   FALLA <tab> objeto <tab> motivo <tab> explicación <tab> (vacío)
-- y siempre, al final, una fila RESUMEN con lo que recorrió, en números:
--   RESUMEN <tab> esquemas <tab> tablas <tab> vistas u otros <tab> funciones
-- Sin filas FALLA, la estructura cumple. En el nombre del objeto, un
-- tabulador o un salto de línea se escriben «?» (también en la explicación,
-- que puede nombrar un rol): un nombre así no puede
-- partir la fila y esconder la falla. La corre scripts/base/comprobar-estructura.py en la
-- integración continua, en cada cambio; su prueba es
-- tests/base/prueba-comprobacion-estructura.py.
--
-- QUÉ ES UNA TABLA DE NEGOCIO: toda tabla de cualquier esquema, salvo los de
-- la lista cerrada de abajo. Nadie declara una tabla como de negocio: una
-- tabla en un esquema nuevo se recorre igual. Si el proveedor agrega un
-- esquema propio, esta comprobación falla y lo nombra; agregarlo a la lista
-- es un cambio que se revisa.
--
-- LÍMITES DECLARADOS
--   - Prueba que la regla existe y que está escrita como se pide; que no deje
--     pasar datos lo prueban los casos con dos organizaciones (HU-03.3), en
--     tests/base/prueba-separacion-datos.py, que recorre este mismo catálogo
--     con la misma regla de exclusión y exige por cada tabla una fila propia
--     vista y ninguna ajena.
--   - «Puede omitir las reglas» cubre BYPASSRLS y superusuario, en el rol o en
--     cualquier rol que pueda asumir con SET ROLE (directo o en cadena), y el privilegio
--     TRUNCATE, que vacía una tabla sin pasar por ellas. TRIGGER y
--     REFERENCES tienen su propio motivo: no dejan ver filas por sí solos,
--     pero CLAUDE.md §5 pide que ninguna tabla de negocio los dé a las
--     personas, y aquí se vigila igual.
-- ============================================================
SET search_path = pg_catalog;

WITH
-- Lista cerrada de esquemas ajenos, por categoría de la spec.
ajenos(esquema, categoria) AS (VALUES
  ('auth',               'servicio de autenticación'),
  ('pg_catalog',         'propio motor'),
  ('information_schema', 'propio motor'),
  ('pg_toast',           'propio motor'),
  ('storage',            'propio motor: servicio de archivos de la plataforma, sin uso en este proyecto'),
  ('realtime',           'propio motor: servicio de tiempo real de la plataforma, sin uso en este proyecto'),
  ('_realtime',          'propio motor: servicio de tiempo real de la plataforma, sin uso en este proyecto'),
  ('supabase_functions', 'propio motor: ganchos de la plataforma, sin uso en este proyecto'),
  ('extensions',         'extensiones del motor'),
  ('graphql',            'extensiones del motor'),
  ('graphql_public',     'extensiones del motor'),
  ('net',                'extensiones del motor'),
  ('vault',              'extensiones del motor'),
  ('pgbouncer',          'extensiones del motor'),
  ('supabase_migrations','registro de migraciones')
),
negocio AS (
  SELECT n.oid, n.nspname
  FROM pg_namespace n
  WHERE n.nspname NOT IN (SELECT esquema FROM ajenos)
    -- Esquemas temporales del propio motor, uno por sesión.
    AND n.nspname !~ '^pg_(toast_)?temp_[0-9]+$'
),
-- Los roles con los que consultan las personas: con sesión y sin ella.
personas(rol) AS (VALUES ('authenticated'), ('anon')),
objetos AS (
  SELECT c.oid, c.relkind, c.relowner, c.relrowsecurity, c.relforcerowsecurity, c.reloptions,
         n.nspname || '.' || c.relname AS objeto,
         (n.nspname = 'public' AND c.relname = 'organizacion') AS es_organizacion
  FROM pg_class c JOIN negocio n ON n.oid = c.relnamespace
  WHERE c.relkind IN ('r', 'p', 'v', 'm', 'f')
),
tablas AS (SELECT * FROM objetos WHERE relkind IN ('r', 'p')),
columna_org AS (
  SELECT t.oid, a.attnotnull
  FROM tablas t JOIN pg_attribute a
    ON a.attrelid = t.oid AND a.attname = 'organizacion_id' AND a.attnum > 0 AND NOT a.attisdropped
),
-- La regla que se pide: restrictiva, para toda orden y todo rol, que compara
-- la organización de la fila con la de quien consulta, al leer y al escribir.
regla_buena AS (
  SELECT t.oid
  FROM tablas t JOIN pg_policy p ON p.polrelid = t.oid
  WHERE NOT p.polpermissive
    AND p.polcmd = '*'
    AND p.polroles = '{0}'::oid[]
    AND pg_get_expr(p.polqual, p.polrelid)
        = CASE WHEN t.es_organizacion THEN 'public.es_mi_organizacion(id)'
               ELSE 'public.es_mi_organizacion(organizacion_id)' END
    AND pg_get_expr(p.polwithcheck, p.polrelid)
        = CASE WHEN t.es_organizacion THEN 'public.es_mi_organizacion(id)'
               ELSE 'public.es_mi_organizacion(organizacion_id)' END
),
-- Lista cerrada de funciones con los privilegios de su dueño (D-74). Solo
-- auxiliares que responden sí o no sobre quien consulta, y las operaciones que
-- una decisión aprobó, cada una con su motivo escrito aquí al lado.
funciones_permitidas(firma) AS (VALUES
  ('public.sesion_abierta()'),
  ('public.es_mi_organizacion(uuid)'),
  -- HU-02.1: las reglas por rol las necesitan, responden sí o no sobre quien
  -- consulta y no devuelven filas. Sin privilegios de su dueño, la regla de
  -- usuario_rol se preguntaría por usuario_rol y no terminaría nunca.
  ('public.tengo_rol(text)'),
  ('public.supervisa_a(uuid)'),
  ('public.puedo_ver_asignacion(uuid)'),
  ('public.puedo_ver_cliente(uuid)'),
  -- HU-06.3: la operación de registro del aviso, que es la que el comentario
  -- de arriba anticipaba desde el principio. Es DEFINER porque NINGUNA
  -- identidad tiene INSERT en public.aviso_inicio —ni las personas ni la
  -- credencial del sistema— y sin eso no habría forma de escribir un aviso.
  -- Exige ella misma usuario activo, sesión vigente, la asignación del
  -- consultor con su rol y el candado: dentro de una función DEFINER cuyo
  -- dueño tiene rolbypassrls las reglas de la base no corren, así que sus
  -- comprobaciones son la única capa (D-124).
  -- El quinto argumento es `inicio`, el inicio comprometido que calculó el
  -- servidor: la operación lo comprueba contra el día y la hora de inicio de
  -- la asignación, y con él comprueba la clasificación (D-127 y D-128). La
  -- firma de CUATRO argumentos se eliminó a propósito y no vuelve a esta
  -- lista: mientras existiera, quien llama podría elegirla y saltarse las
  -- cuatro comprobaciones.
  ('public.registrar_aviso_inicio(uuid,date,timestamp with time zone,integer,timestamp with time zone)'),
  -- HU-07.3: la operación que escribe el no reportado. Es DEFINER porque la
  -- credencial del sistema NO tiene SELECT en asignacion ni en aviso_inicio
  -- (medido el 01/12/2026), y la operación necesita leer las dos: la
  -- asignación para tomar su candado, y los avisos para la condición 3.
  -- DEFINER es aquí MENOS privilegio que la alternativa: la credencial recibe
  -- EXECUTE sobre la operación y sigue sin poder leer esas tablas por su
  -- cuenta. Solo la ejecuta service_role.
  ('public.registrar_no_reportado(uuid,date,timestamp with time zone,integer)'),
  -- HU-07.3 · D-126: las cinco operaciones por las que la ejecución recurrente
  -- lee, porque la credencial del sistema NO tiene lectura de tablas. Son
  -- DEFINER por el mismo motivo que la de arriba, y DEFINER es aquí MENOS
  -- privilegio: la credencial recibe EXECUTE sobre estas cinco y sigue sin
  -- poder leer organizacion, parametro, asignacion, cliente, aviso_inicio ni
  -- no_reportado por su cuenta. Ninguna la ejecuta una persona.
  --   · la primera es la única sin filtro de organización: es la que las
  --     produce, y no devuelve ninguna columna de persona;
  --   · la segunda es la que mueve datos de personas (el alias del cliente);
  --   · la tercera mueve identificadores y fechas;
  --   · las dos del turno no mueven datos: cierran el punto 5 de «Protección
  --     de la ejecución recurrente» (una organización no se procesa dos veces
  --     a la vez), y son las únicas que entran a public.turno_de_ejecucion.
  ('public.organizaciones_de_la_ejecucion()'),
  ('public.asignaciones_de_la_organizacion(uuid)'),
  ('public.movimientos_de_la_organizacion(uuid,date,date)'),
  ('public.tomar_turno_de_la_organizacion(uuid,integer)'),
  ('public.soltar_turno_de_la_organizacion(uuid)'),
  -- D-129: la marca de notificado. Es DEFINER porque la credencial del
  -- sistema ya no tiene NINGÚN privilegio sobre public.no_reportado —ni
  -- SELECT, ni INSERT, ni UPDATE— y la marca es un UPDATE. Mismo argumento
  -- que las de arriba: la credencial recibe EXECUTE sobre la operación, que
  -- marca una fila de la organización que se le dice, y nada más. Solo la
  -- ejecuta service_role.
  ('public.marcar_no_reportado_notificado(uuid,uuid,timestamp with time zone)'),
  -- HU-06.4 · D-143, D-146: el margen para la pantalla del consultor. Es
  -- DEFINER porque solo la dirección lee public.parametro, y así la persona
  -- recibe UN número y no la tabla. Solo lee, exige ella misma consultor
  -- activo con su rol y su sesión, y la ejecuta solo authenticated.
  ('public.margen_vigente(timestamp with time zone)'),
  -- HU-07.4: lo que falta notificar y cuántos vencieron. DEFINER por D-126,
  -- como las demás lecturas del sistema: la credencial las ejecuta y sigue sin
  -- leer tablas. La primera es la que más datos de personas mueve, y solo los
  -- del correo. Solo las ejecuta service_role.
  ('public.no_reportados_por_notificar(uuid,timestamp with time zone)'),
  ('public.vencidos_sin_notificar(uuid,timestamp with time zone)')
),
definer AS (
  SELECT p.oid::regprocedure::text AS firma
  FROM pg_proc p JOIN negocio n ON n.oid = p.pronamespace
  WHERE p.prosecdef
),
fallas(objeto, motivo, explicacion) AS (
  SELECT objeto, 'sin-organizacion_id', 'la tabla no tiene la columna organizacion_id'
  FROM tablas t WHERE NOT t.es_organizacion AND t.oid NOT IN (SELECT oid FROM columna_org)
  UNION ALL
  SELECT objeto, 'organizacion_id-admite-nulo', 'organizacion_id admite nulo: la base no comprobaría la organización'
  FROM tablas t JOIN columna_org c ON c.oid = t.oid WHERE NOT t.es_organizacion AND NOT c.attnotnull
  UNION ALL
  SELECT objeto, 'reglas-no-activadas', 'las reglas de la base no están activadas'
  FROM tablas WHERE NOT relrowsecurity
  UNION ALL
  SELECT objeto, 'reglas-no-forzadas', 'las reglas no están forzadas para el dueño de la tabla'
  FROM tablas WHERE NOT relforcerowsecurity
  UNION ALL
  SELECT objeto, 'sin-regla-restrictiva',
         'no tiene la regla restrictiva por organización, para toda orden y todo rol, al leer y al escribir'
  FROM tablas WHERE oid NOT IN (SELECT oid FROM regla_buena)
  UNION ALL
  SELECT t.objeto, 'rol-de-personas-es-dueno', 'el rol ' || p.rol || ' es dueño de la tabla, o miembro de su dueño'
  FROM tablas t CROSS JOIN personas p WHERE pg_has_role(p.rol, t.relowner, 'MEMBER')
  UNION ALL
  -- El rol mismo, o cualquier rol que pueda asumir con SET ROLE, directo o en
  -- cadena. BYPASSRLS y superusuario no se heredan: solo valen asumiendo el
  -- rol, así que se pregunta 'SET' y no 'MEMBER' (una pertenencia WITH SET
  -- FALSE no los da). pg_has_role(x, x, 'SET') es cierto, así que esta misma
  -- consulta cubre el caso directo. Comprobado en PostgreSQL 17.
  SELECT p.rol::text, 'rol-de-personas-omite-reglas',
         CASE WHEN r.rolname = p.rol THEN 'el rol puede omitir las reglas de la base'
              ELSE 'el rol puede asumir ' || r.rolname || ', que puede omitir las reglas de la base' END
  FROM personas p JOIN pg_roles r ON pg_has_role(p.rol, r.oid, 'SET')
  WHERE r.rolbypassrls OR r.rolsuper
  UNION ALL
  -- TRUNCATE vacía la tabla sin pasar por las reglas: tenerlo es omitirlas.
  SELECT t.objeto, 'rol-de-personas-omite-reglas',
         'el rol ' || p.rol || ' puede vaciar la tabla (TRUNCATE no pasa por las reglas)'
  FROM tablas t CROSS JOIN personas p WHERE has_table_privilege(p.rol, t.oid, 'TRUNCATE')
  UNION ALL
  SELECT t.objeto, 'rol-de-personas-con-trigger-o-references',
         'el rol ' || p.rol || ' tiene ' || pr.priv || ' sobre la tabla; CLAUDE.md §5 pide quitárselo'
  FROM tablas t CROSS JOIN personas p CROSS JOIN (VALUES ('TRIGGER'), ('REFERENCES')) pr(priv)
  WHERE has_table_privilege(p.rol, t.oid, pr.priv)
  UNION ALL
  SELECT objeto, 'vista-sin-permisos-de-quien-consulta', 'la vista no consulta con los permisos de quien la usa'
  FROM objetos o
  WHERE relkind = 'v'
    AND NOT EXISTS (SELECT 1 FROM unnest(coalesce(o.reloptions, '{}'::text[])) opcion
                    WHERE lower(opcion) IN ('security_invoker=true', 'security_invoker=on',
                                            'security_invoker=1', 'security_invoker=yes'))
  UNION ALL
  SELECT objeto, 'vista-materializada', 'una vista materializada guarda filas que no pasan por las reglas'
  FROM objetos WHERE relkind = 'm'
  UNION ALL
  SELECT objeto, 'tabla-foranea', 'una tabla foránea lee filas de fuera sin pasar por las reglas'
  FROM objetos WHERE relkind = 'f'
  UNION ALL
  SELECT firma, 'funcion-con-privilegios-del-dueno-fuera-de-lista',
         'corre con los privilegios de su dueño y no está en la lista cerrada'
  FROM definer WHERE firma NOT IN (SELECT firma FROM funciones_permitidas)
)
SELECT 'FALLA', translate(objeto, E'\t\n\r', '???'), motivo, translate(explicacion, E'\t\n\r', '???'), NULL FROM fallas
UNION ALL
SELECT 'RESUMEN',
       (SELECT count(*) FROM negocio)::text,
       (SELECT count(*) FROM tablas)::text,
       (SELECT count(*) FROM objetos WHERE relkind <> 'r' AND relkind <> 'p')::text,
       (SELECT count(*) FROM definer)::text
ORDER BY 1, 2, 3;
