-- ============================================================
-- DATOS DE ARRANQUE — H-3 (tramo 6), 29/11/2026
-- Origen: docs/trazabilidad/05-Tickets/Tickets-MVP-Controlador-de-Tiempo-20261118-v4.md,
-- ticket H-3 («dos organizaciones, los tres roles, un supervisor con
-- asignación propia, un consultor con dos asignaciones, clientes en la misma
-- zona horaria») y su límite declarado; openspec/specs/acceso/spec.md,
-- requisito «Reglas por rol en la base» (D-109: los escribe el rol de las
-- migraciones) y sección «Datos»; D-88 punto 36 (quien es consultor de una
-- asignación tiene el rol `consultor`); D-86 punto 32 (los datos de arranque
-- NO traen avisos).
-- Parte de openspec/plantillas/migracion-controlada.sql: cada paso en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1 y pruebas con datos: tests/base/prueba-datos-de-arranque.py.
-- *Por qué la validación no va en supabase/validaciones/:* esa carpeta es de
-- las migraciones, y scripts/base/correr-validaciones.py falla si encuentra
-- ahí una validación que no corresponde a ninguna migración. Los datos de
-- arranque no son una migración, así que su validación 1 a 1 —de solo lectura,
-- con esperado / encontrado / estado por fila, como manda el estándar— es la
-- primera sección de esa prueba.
--
-- QUIÉN LO CORRE Y CUÁNDO
--   La herramienta lo aplica al final de `supabase db reset` y del primer
--   `supabase start` de una base nueva, con el rol con el que corren las
--   migraciones (`postgres`). Eso es exactamente lo que pide D-109: ni la
--   `service_role` del servicio —que no tiene INSERT sobre usuario_rol ni
--   sobre asignacion— ni una identidad propia de arranque.
--   Queda declarado en supabase/config.toml, [db.seed], sql_paths.
--   Que se aplique así, automáticamente, y no con un script aparte, es
--   **D-111** (29/11/2026), con su alternativa y su consecuencia escritas.
--
-- QUÉ ESCRIBE (conteos comprobados por el propio fichero)
--   2 organizaciones · 6 cuentas en el servicio de autenticación · 6 usuarios
--   · 7 roles · 3 clientes · 4 asignaciones · 0 avisos.
--
-- QUÉ ES LITERAL AQUÍ, Y QUÉ NO
--   **Los datos de negocio son literales, uno por uno:** los identificadores,
--   los nombres, los correos, las zonas horarias, las horas comprometidas y las
--   fechas de las asignaciones. Ninguno se calcula, así que el escenario que
--   las pruebas miran es el MISMO en cualquier máquina y en cualquier día. Es el
--   control F4 del charter aplicado al dato: si el escenario dependiera de
--   `current_date`, una prueba que hoy pasa podría fallar mañana sin que nadie
--   haya tocado nada. Las asignaciones empiezan en el pasado y no terminan
--   (`fin` nulo), así que están vigentes cualquier día en que se levante la
--   base, sin que la fecha participe en el cálculo.
--
--   **Tres cosas SÍ se calculan, y ninguna es un dato de negocio:**
--     1. Los instantes de las CUENTAS del servicio de autenticación
--        (`created_at`, `updated_at`, `email_confirmed_at`, `confirmed_at`)
--        salen de `now()`. Son la contabilidad interna de ese servicio, que
--        exige esos campos; ninguna prueba los mira.
--     2. El HASH de la contraseña, por `crypt(..., gen_salt('bf', 10))`. La sal
--        es aleatoria por definición de bcrypt: dos cargas dan hashes
--        distintos, y las dos aceptan la MISMA contraseña, que es lo que las
--        pruebas usan.
--     3. La `vigente_desde` de los cuatro parámetros, que no los escribe este
--        fichero: los crea el disparador de HU-07.1 con la fecha de hoy DE LA
--        ORGANIZACIÓN. Rige desde hoy cualquier día en que se cargue, así que
--        el comportamiento tampoco cambia.
--
--   **CORREGIDO EN LA RONDA 1 DEL TRAMO 6** (hallazgo 5 de la corrida 1 y de la
--   corrida 2, en las dos): aquí decía «Ni una fecha, ni una hora, ni un
--   identificador se calculan», y eso era falso para los tres casos de arriba —
--   de los identificadores sí era cierto—. Lo reproducible es el ESCENARIO, no
--   byte a byte la base: dos cargas en días distintos no dan filas idénticas, y
--   sí dan el mismo escenario para toda prueba que lo use. Decirlo como estaba
--   afirmaba más de lo que el fichero hace.
--
-- LÍMITES DECLARADOS
--   - **Todos los clientes están en una sola zona horaria** (America/Panama),
--     y las dos organizaciones también. Es el límite que el propio ticket H-3
--     declara: estos datos NO prueban lo que pasa cerca de la medianoche con
--     clientes en zonas distintas (punto E-2 de los tickets; riesgo aceptado
--     en D-47, D-48 y D-58).
--   - **No traen ningún aviso** (D-86, punto 32). Tampoco traen una asignación
--     terminada: los escenarios que necesitan una los construyen sus propias
--     pruebas (tests/base/prueba-lecturas-del-correo.py, HU-07.4).
--   - **La contraseña es la misma para las seis cuentas y está escrita aquí,
--     en claro.** Vale para la base local, que es desechable, y para la
--     demostración. Esta entrega no se despliega (D-145); en un despliegue
--     estas cuentas NO pueden viajar tal cual: quien despliegue fija otra contraseña o no carga estos
--     datos. Queda dicho aquí porque el fichero es público.
--   - **La carga es ATÓMICA con esta versión de la herramienta, y está MEDIDO,
--     no supuesto.** La ronda 1 del tramo 6 sospechó que un fallo a mitad de
--     fichero podía dejar una carga parcial, porque aquí hay muchos bloques `DO`
--     y ningún `BEGIN` exterior. Se midió metiendo un fallo a propósito después
--     del bloque 4 y corriendo `supabase db reset`: la herramienta manda el
--     fichero como un lote («failed to send batch») y la base quedó con **0
--     organizaciones, 0 usuarios, 0 roles, 0 clientes, 0 parámetros y 0
--     cuentas**. **Ancla del límite: Supabase CLI 2.109.1** —la versión fijada
--     en `.github/workflows/ci.yml`—, medido el 29/11/2026. Si esa versión
--     cambia, esto se vuelve a medir: no se hereda.
--   - **Las cuentas se escriben directamente en las tablas del servicio de
--     autenticación**, que es la única forma de crearlas desde SQL. Eso ata
--     este fichero a la forma interna de ese servicio: **GoTrue v2.192.0**
--     (imagen `public.ecr.aws/supabase/gotrue:v2.192.0`, leída del contenedor
--     el 29/11/2026), donde una cuenta que entra con correo y contraseña
--     necesita `instance_id`, `aud`, `role`, `encrypted_password` con `bcrypt`,
--     `email_confirmed_at` con valor, y su fila en `auth.identities` con
--     `provider = 'email'` y `provider_id` igual al identificador de la cuenta.
--     Comprobado contra el motor: se creó una cuenta por la API de
--     administración y se copió la forma de sus dos filas, no se escribió de
--     memoria. `auth.identities.email` es una columna generada y por eso no se
--     escribe. **Este límite se relee cuando cambie la versión de GoTrue**, no
--     por fecha (paso 8 de G6).
--   - **Y una trampa que solo salió al probarlo:** en esa versión,
--     `confirmation_token`, `recovery_token` y `email_change_token_new` admiten
--     nulo en la base pero el servicio los lee en campos de texto que no
--     admiten nulo, así que una cuenta con nulo ahí **no entra**: responde 500
--     con «Database error querying schema», que no nombra la columna. Van en
--     cadena vacía, que es lo que deja su propia API. Medido el 29/11/2026
--     comparando columna por columna una cuenta creada por la API con una
--     escrita aquí: las tres eran la única diferencia, y con ellas en cadena
--     vacía la cuenta entra (caso P1 de la prueba).
--   - La comprobación de que una cuenta de aquí **de verdad entra** no la hace
--     este fichero, que no puede llamar al servicio: la hace el caso P1 de
--     tests/base/prueba-datos-de-arranque.py.
--   - **Lo que NO está medido, y se dice en vez de suponerlo:** que
--     `supabase start` sobre una base nueva —el camino que corre
--     scripts/base/levantar-base.sh en la integración continua— aplique este
--     fichero. Medido de verdad está `supabase db reset`, corrido dos veces
--     el 29/11/2026 leyendo sus mensajes. Para `supabase start` la evidencia
--     es indirecta: en el tramo 2 quedó escrito que la integración continua
--     procesaba este mismo `sql_paths` y avisaba cuando el fichero no
--     existía. **Se sabrá de verdad en la corrida del pull request del tramo
--     6**; si ahí no se aplicara, el paso de la CI que corre
--     tests/base/prueba-datos-de-arranque.py falla y lo dice, porque sus
--     primeras comprobaciones son los conteos.
-- ============================================================


-- ------------------------------------------------------------
-- 0. Nada se escribe sobre datos que ya existan. Los datos de arranque son
--    dato propio: si ya están, es anomalía y se detiene sin tocar nada.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantos bigint;
BEGIN
  SELECT count(*) INTO cuantos FROM public.organizacion
   WHERE id IN ('11111111-1111-4111-8111-111111111111',
                '22222222-2222-4222-8222-222222222222');
  IF cuantos > 0 THEN
    RAISE EXCEPTION 'ABORTA: los datos de arranque ya están cargados (% de 2 organizaciones). Anomalía — no se escribe sobre datos existentes. Para rehacerlos: supabase db reset.', cuantos;
  END IF;

  SELECT count(*) INTO cuantos FROM auth.users
   WHERE id IN ('a0000000-0000-4000-8000-000000000001',
                'a0000000-0000-4000-8000-000000000002',
                'a0000000-0000-4000-8000-000000000003',
                'a0000000-0000-4000-8000-000000000004',
                'b0000000-0000-4000-8000-000000000001',
                'b0000000-0000-4000-8000-000000000002');
  IF cuantos > 0 THEN
    RAISE EXCEPTION 'ABORTA: % de las 6 cuentas de arranque ya existen en el servicio de autenticación, sin sus organizaciones. Estado a medias — se detiene sin tocar nada.', cuantos;
  END IF;

  RAISE NOTICE 'OK: no hay datos de arranque previos; se puede cargar.';
END
$bloque$;


-- ------------------------------------------------------------
-- 1. Las dos organizaciones. Las dos en America/Panama (límite declarado).
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantas bigint;
BEGIN
  BEGIN
    INSERT INTO public.organizacion (id, nombre, sesion_dias, zona_horaria) VALUES
      ('11111111-1111-4111-8111-111111111111', 'Consultora Alfa', 30, 'America/Panama'),
      ('22222222-2222-4222-8222-222222222222', 'Consultora Beta', 30, 'America/Panama');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear las 2 organizaciones de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO cuantas FROM public.organizacion
   WHERE id IN ('11111111-1111-4111-8111-111111111111',
                '22222222-2222-4222-8222-222222222222');
  IF cuantas = 2 THEN
    RAISE NOTICE 'OK: 2 organizaciones de arranque creadas exitosamente.';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 2 organizaciones de arranque y hay %.', cuantas;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 2. Las seis cuentas del servicio de autenticación, con la contraseña ya
--    fijada (HU-01.4: las cuentas de esta entrega nacen aquí). La forma de
--    las dos filas se copió de una cuenta creada por la API de
--    administración de GoTrue v2.192.0; ver el límite declarado arriba.
--    `email_change` va en cadena vacía, no nula: es lo que deja el servicio,
--    y el disparador de D-103 compara contra ese campo. Las otras tres
--    cadenas vacías —`confirmation_token`, `recovery_token` y
--    `email_change_token_new`— no son adorno: con nulo, el servicio no deja
--    entrar a la cuenta (límite declarado arriba).
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  clave_de_arranque constant text := 'Arranque-2026';
  cifrada           text;
  cuantas           bigint;
BEGIN
  -- Un solo cifrado para las seis: `bcrypt` con el mismo coste que usa el
  -- servicio (10). El valor cifrado cambia en cada carga porque la sal es
  -- aleatoria; lo que no cambia es la contraseña con la que se entra.
  cifrada := extensions.crypt(clave_de_arranque, extensions.gen_salt('bf', 10));

  BEGIN
    INSERT INTO auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      email_change, confirmation_token, recovery_token, email_change_token_new
    )
    SELECT '00000000-0000-0000-0000-000000000000', g.id, 'authenticated', 'authenticated',
           g.correo, cifrada, now(),
           '{"provider": "email", "providers": ["email"]}'::jsonb,
           '{"email_verified": true}'::jsonb,
           now(), now(), '', '', '', ''
      FROM (VALUES
        ('a0000000-0000-4000-8000-000000000001'::uuid, 'direccion.alfa@example.com'),
        ('a0000000-0000-4000-8000-000000000002'::uuid, 'supervision.alfa@example.com'),
        ('a0000000-0000-4000-8000-000000000003'::uuid, 'supervision.con.asignacion.alfa@example.com'),
        ('a0000000-0000-4000-8000-000000000004'::uuid, 'consultoria.alfa@example.com'),
        ('b0000000-0000-4000-8000-000000000001'::uuid, 'supervision.beta@example.com'),
        ('b0000000-0000-4000-8000-000000000002'::uuid, 'consultoria.beta@example.com')
      ) AS g(id, correo);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear las 6 cuentas de arranque en auth.users. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  BEGIN
    INSERT INTO auth.identities (provider_id, user_id, identity_data, provider,
                                 last_sign_in_at, created_at, updated_at)
    SELECT u.id::text, u.id,
           jsonb_build_object('sub', u.id::text, 'email', u.email,
                              'email_verified', true, 'phone_verified', false),
           'email', NULL, now(), now()
      FROM auth.users u
     WHERE u.id IN ('a0000000-0000-4000-8000-000000000001',
                    'a0000000-0000-4000-8000-000000000002',
                    'a0000000-0000-4000-8000-000000000003',
                    'a0000000-0000-4000-8000-000000000004',
                    'b0000000-0000-4000-8000-000000000001',
                    'b0000000-0000-4000-8000-000000000002');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear las 6 identidades de correo de las cuentas de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO cuantas
    FROM auth.users u
    JOIN auth.identities i ON i.user_id = u.id AND i.provider = 'email'
   WHERE u.id IN ('a0000000-0000-4000-8000-000000000001',
                  'a0000000-0000-4000-8000-000000000002',
                  'a0000000-0000-4000-8000-000000000003',
                  'a0000000-0000-4000-8000-000000000004',
                  'b0000000-0000-4000-8000-000000000001',
                  'b0000000-0000-4000-8000-000000000002')
     AND u.encrypted_password IS NOT NULL
     AND u.email_confirmed_at IS NOT NULL
     -- Las tres que dejan a la cuenta sin poder entrar si quedan en nulo. Se
     -- comprueban aquí, y no solo en la prueba, porque el síntoma del servicio
     -- («Database error querying schema») no nombra la columna: el mensaje que
     -- señala la causa tiene que ser el nuestro.
     AND u.confirmation_token IS NOT NULL
     AND u.recovery_token IS NOT NULL
     AND u.email_change_token_new IS NOT NULL;
  IF cuantas = 6 THEN
    RAISE NOTICE 'OK: 6 cuentas de arranque creadas exitosamente, con contraseña, correo confirmado y los tres campos de token sin nulo.';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 6 cuentas de arranque completas (cuenta + identidad de correo + contraseña + correo confirmado + confirmation_token, recovery_token y email_change_token_new sin nulo) y hay %. Con uno de esos tres en nulo la cuenta no puede entrar: el servicio responde 500 «Database error querying schema».', cuantas;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 3. Los seis usuarios. `usuario.id` ES el identificador de la cuenta en el
--    servicio, y la base comprueba que el correo sea el de esa cuenta
--    (D-66, D-103): por eso este bloque va después del 2.
--    Los nombres son de personas inventadas (D-157): el correo al supervisor
--    muestra el nombre de quien no avisó, y un nombre de cargo ahí parecía el
--    de la empresa. Son nombres de relleno a propósito, para que estos datos no
--    parezcan un registro real de nadie; el papel lo dice el correo de la cuenta.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantos bigint;
BEGIN
  BEGIN
    INSERT INTO public.usuario (id, organizacion_id, nombre, correo, telefono, activo) VALUES
      ('a0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
       'Mengana Díaz', 'direccion.alfa@example.com', '+507-0000-0001', true),
      ('a0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
       'Mengano Pérez', 'supervision.alfa@example.com', '+507-0000-0002', true),
      ('a0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
       'Zutana Escobilla', 'supervision.con.asignacion.alfa@example.com', '+507-0000-0003', true),
      ('a0000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111',
       'Sisebuto Gómez', 'consultoria.alfa@example.com', '+507-0000-0004', true),
      ('b0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222',
       'Perengano Ruiz', 'supervision.beta@example.com', '+507-0000-0005', true),
      ('b0000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222',
       'Fulano de Tal', 'consultoria.beta@example.com', '+507-0000-0006', true);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear los 6 usuarios de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO cuantos FROM public.usuario
   WHERE organizacion_id IN ('11111111-1111-4111-8111-111111111111',
                             '22222222-2222-4222-8222-222222222222');
  IF cuantos = 6 THEN
    RAISE NOTICE 'OK: 6 usuarios de arranque creados exitosamente (4 en Alfa, 2 en Beta).';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 6 usuarios de arranque y hay %.', cuantos;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 4. Los siete roles. Los TRES roles existen en Alfa, y quien supervisa y
--    además tiene asignación propia lleva los dos (HU-02.CA-10, D-88 punto
--    36). Va antes de las asignaciones: el disparador
--    comprobar_roles_de_asignacion exige que el consultor tenga el rol
--    `consultor` y el supervisor el rol `supervisor`.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantos bigint;
  cuantos_en_alfa bigint;
BEGIN
  BEGIN
    INSERT INTO public.usuario_rol (usuario_id, organizacion_id, rol) VALUES
      ('a0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111', 'direccion'),
      ('a0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111', 'supervisor'),
      ('a0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'supervisor'),
      ('a0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111', 'consultor'),
      ('a0000000-0000-4000-8000-000000000004', '11111111-1111-4111-8111-111111111111', 'consultor'),
      ('b0000000-0000-4000-8000-000000000001', '22222222-2222-4222-8222-222222222222', 'supervisor'),
      ('b0000000-0000-4000-8000-000000000002', '22222222-2222-4222-8222-222222222222', 'consultor');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear los 7 roles de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO cuantos FROM public.usuario_rol
   WHERE organizacion_id IN ('11111111-1111-4111-8111-111111111111',
                             '22222222-2222-4222-8222-222222222222');
  SELECT count(DISTINCT rol) INTO cuantos_en_alfa FROM public.usuario_rol
   WHERE organizacion_id = '11111111-1111-4111-8111-111111111111';
  IF cuantos = 7 AND cuantos_en_alfa = 3 THEN
    RAISE NOTICE 'OK: 7 roles de arranque creados exitosamente, y los 3 roles distintos existen en Alfa.';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 7 roles de arranque con los 3 roles distintos en Alfa; hay % roles y % distintos en Alfa.',
      cuantos, cuantos_en_alfa;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 5. Los tres clientes, TODOS en America/Panama (límite declarado de H-3).
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantos bigint;
  cuantas_zonas bigint;
BEGIN
  BEGIN
    INSERT INTO public.cliente (id, organizacion_id, alias, zona_horaria) VALUES
      ('c0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
       'Cliente Norte', 'America/Panama'),
      ('c0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
       'Cliente Sur', 'America/Panama'),
      ('c0000000-0000-4000-8000-000000000003', '22222222-2222-4222-8222-222222222222',
       'Cliente Beta', 'America/Panama');
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear los 3 clientes de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*), count(DISTINCT zona_horaria) INTO cuantos, cuantas_zonas
    FROM public.cliente
   WHERE organizacion_id IN ('11111111-1111-4111-8111-111111111111',
                             '22222222-2222-4222-8222-222222222222');
  IF cuantos = 3 AND cuantas_zonas = 1 THEN
    RAISE NOTICE 'OK: 3 clientes de arranque creados exitosamente, todos en una sola zona horaria.';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 3 clientes de arranque en 1 sola zona horaria; hay % clientes en % zonas.',
      cuantos, cuantas_zonas;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 6. Las cuatro asignaciones. Todas empiezan en el pasado y NO terminan
--    (`fin` nulo), así que están vigentes cualquier día en que se levante la
--    base: el escenario no depende de la fecha de hoy.
--      · `consultoria.alfa` (Sisebuto Gómez) tiene DOS, en clientes distintos
--        y en horarios que no se solapan (08:00-12:00 y 13:00-17:00): una
--        persona no puede estar en dos sitios a la vez.
--      · `supervision.con.asignacion.alfa` (Zutana Escobilla) tiene la suya, y la
--        supervisa `supervision.alfa` (Mengano Pérez): la base exige que el
--        supervisor no sea el consultor de la misma asignación.
--      · Beta tiene la suya, que es la que deja ver la separación entre
--        organizaciones con datos a los dos lados.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantas bigint;
  con_dos bigint;
BEGIN
  BEGIN
    INSERT INTO public.asignacion (id, organizacion_id, consultor_id, supervisor_id, cliente_id,
                                   inicio, fin, hora_inicio, hora_fin, dias_laborables) VALUES
      ('d0000000-0000-4000-8000-000000000001', '11111111-1111-4111-8111-111111111111',
       'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002',
       'c0000000-0000-4000-8000-000000000001',
       DATE '2026-01-05', NULL, TIME '08:00', TIME '12:00', '{1,2,3,4,5}'::smallint[]),
      ('d0000000-0000-4000-8000-000000000002', '11111111-1111-4111-8111-111111111111',
       'a0000000-0000-4000-8000-000000000004', 'a0000000-0000-4000-8000-000000000002',
       'c0000000-0000-4000-8000-000000000002',
       DATE '2026-01-05', NULL, TIME '13:00', TIME '17:00', '{1,2,3,4,5}'::smallint[]),
      ('d0000000-0000-4000-8000-000000000003', '11111111-1111-4111-8111-111111111111',
       'a0000000-0000-4000-8000-000000000003', 'a0000000-0000-4000-8000-000000000002',
       'c0000000-0000-4000-8000-000000000001',
       DATE '2026-02-02', NULL, TIME '09:00', TIME '13:00', '{1,2,3,4,5}'::smallint[]),
      ('d0000000-0000-4000-8000-000000000004', '22222222-2222-4222-8222-222222222222',
       'b0000000-0000-4000-8000-000000000002', 'b0000000-0000-4000-8000-000000000001',
       'c0000000-0000-4000-8000-000000000003',
       DATE '2026-03-02', NULL, TIME '08:00', TIME '17:00', '{1,2,3,4,5}'::smallint[]);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudieron crear las 4 asignaciones de arranque. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  SELECT count(*) INTO cuantas FROM public.asignacion
   WHERE organizacion_id IN ('11111111-1111-4111-8111-111111111111',
                             '22222222-2222-4222-8222-222222222222');
  SELECT count(*) INTO con_dos FROM (
    SELECT consultor_id FROM public.asignacion
     WHERE organizacion_id = '11111111-1111-4111-8111-111111111111'
     GROUP BY consultor_id HAVING count(*) = 2) AS q;
  IF cuantas = 4 AND con_dos = 1 THEN
    RAISE NOTICE 'OK: 4 asignaciones de arranque creadas exitosamente, una de ellas con un consultor que tiene dos.';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 4 asignaciones de arranque y exactamente 1 consultor con dos; hay % asignaciones y % consultores con dos.',
      cuantas, con_dos;
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 7. Ningún aviso (D-86, punto 32). Se comprueba la ausencia, no se escribe
--    nada: un dato que no debe estar también se verifica.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  cuantos bigint;
BEGIN
  SELECT count(*) INTO cuantos FROM public.aviso_inicio
   WHERE organizacion_id IN ('11111111-1111-4111-8111-111111111111',
                             '22222222-2222-4222-8222-222222222222');
  IF cuantos = 0 THEN
    RAISE NOTICE 'OK: los datos de arranque no traen ningún aviso, como exige D-86 punto 32.';
  ELSE
    RAISE EXCEPTION 'ERROR: los datos de arranque no deben traer avisos y hay % (D-86, punto 32).', cuantos;
  END IF;

  RAISE NOTICE 'OK: datos de arranque cargados — 2 organizaciones, 6 cuentas, 6 usuarios, 7 roles, 3 clientes, 4 asignaciones, 0 avisos.';
END
$bloque$;
