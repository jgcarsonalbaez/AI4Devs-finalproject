-- ============================================================
-- MIGRACIÓN 20261201161500_lecturas_de_la_ejecucion — HU-07.3 (tramo 8)
-- Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
-- recurrente» (HU-07.CA-1, CA-15, RNF-3, D-51), «Protección de la ejecución
-- recurrente» (punto E-6, puntos 4 y 5) y «Recuperación tras una caída»
-- (HU-07.CA-11, RNF-4, RA-6).
-- Decisión que la manda: **D-126**, aprobada por la Dirección el 01/12/2026.
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261201161500_lecturas_de_la_ejecucion.sql.
-- Pruebas con datos: tests/base/prueba-lecturas-de-la-ejecucion.py.
--
-- ============================================================
-- QUÉ RESUELVE ESTA MIGRACIÓN, QUE ES LO QUE D-126 DEJÓ ABIERTO
-- ============================================================
-- D-126 fijó el PRINCIPIO —toda lectura de la ejecución recurrente pasa por
-- una operación; la credencial del sistema no recibe lectura de tablas— y dejó
-- escrito que «cuántas operaciones son y qué devuelve cada una» se resolvía al
-- construir. Esta migración lo resuelve así:
--
--   SON CINCO, y el criterio para agruparlas es QUÉ DATOS MUEVE CADA UNA, no
--   cuántas tablas toca. El punto E-6 dice que la respuesta de la ejecución no
--   lleva datos de personas; las operaciones intermedias sí los mueven, así que
--   la frontera útil es la que deja ver, de un vistazo, cuáles.
--
--   1. organizaciones_de_la_ejecucion()        — SIN datos de personas.
--   2. asignaciones_de_la_organizacion(uuid)   — MUEVE datos de personas.
--   3. movimientos_de_la_organizacion(uuid,…)  — identificadores y fechas.
--   4. tomar_turno_de_la_organizacion(uuid,…)  — sin datos.
--   5. soltar_turno_de_la_organizacion(uuid)   — sin datos.
--
-- POR QUÉ NO UNA SOLA, Y POR QUÉ NO UNA POR TABLA
--   Una sola operación que devolviera todo acoplaría la forma de la respuesta
--   al recorrido entero y movería los datos de personas de todas las
--   organizaciones en una llamada, cuando el recorrido las procesa de una en
--   una y una que falla no debe arrastrar a las demás.
--   Una por tabla —cinco lecturas— partiría en tres la lectura de un mismo
--   día de una misma organización (asignaciones, avisos y no reportados), que
--   `clasificarAsignacion` necesita JUNTA: serían tres idas y vueltas por
--   organización, cada una con su validación y sus pruebas, sin que ninguna
--   frontera nueva separara nada. El costo que D-126 aceptó es el de una
--   operación por lectura ÚTIL, no por tabla.
--
-- POR QUÉ LA PRIMERA NO LLEVA ORGANIZACIÓN Y LAS OTRAS SÍ
--   La primera es la que PRODUCE las organizaciones: no puede filtrarse por lo
--   que todavía no se sabe. Es el mismo argumento de `sesion_abierta()` y de
--   `leerMiUsuario` una capa más arriba, y por eso devuelve lo mínimo con lo
--   que se decide a quién le toca —identificador, zona horaria y parámetros—,
--   y ni una columna de persona. Las otras tres llevan la organización como
--   argumento OBLIGATORIO: para esta credencial el filtro es la única capa.
--
-- EL REPARTO CON EL CÓDIGO SIGUE SIENDO EL DE D-124
--   Ninguna de estas operaciones calcula. No eligen el parámetro vigente —eso
--   es `parametroVigente`, que compara contra el hoy de la organización—, no
--   deciden a quién le toca la llamada —eso es `leCorresponde`— y no clasifican
--   —eso es `clasificarAsignacion`—. Devuelven DATO, en bruto y completo, para
--   que el cálculo viva en un solo sitio.
--
-- POR QUÉ TODAS SON SECURITY DEFINER
--   Medido el 01/12/2026: `service_role` tiene `rolbypassrls`, así que para
--   ella las reglas de las tablas no cortan, y lo único que limita lo que
--   puede leer es el privilegio de tabla. Como DEFINER, la credencial recibe
--   `EXECUTE` y nada más: sigue sin poder leer `organizacion`, `asignacion`,
--   `cliente`, `aviso_inicio`, `parametro` ni `no_reportado` por su cuenta.
--   DEFINER es aquí MENOS privilegio que la alternativa, no más.
--   *Es el paso 6 de G6: la propiedad se comprueba en el motor, no se declara
--   de memoria. La migración del no reportado ya pagó esa lección hoy.*
--
-- Y POR QUÉ SON STABLE Y NO IMMUTABLE (las tres de lectura)
--   Leen tablas, así que su resultado depende del estado de la base: `STABLE`
--   es lo que corresponde. Las dos del turno ESCRIBEN, así que son `VOLATILE`.
--
-- RADIO DEL FALLO (control F4)
--   De las tres de lectura: **una organización**. Un argumento que no se
--   entiende detiene ESA lectura, y el recorrido sigue con las demás
--   organizaciones, que es lo que el escenario «una organización falla» pide.
--   La primera es la excepción: su radio es la llamada entera, porque sin la
--   lista de organizaciones no hay nada que recorrer.
--   De las dos del turno: una organización, por lo mismo.
-- ============================================================


-- ------------------------------------------------------------
-- 1. public.turno_de_ejecucion — TIENE DATO PROPIO, así que si ya existe
--    es anomalía y el bloque se detiene sin tocar nada (patrón de tablas).
--
--    POR QUÉ UNA TABLA Y NO UN CANDADO DEL MOTOR
--    El punto 5 de «Protección de la ejecución recurrente» exige que una
--    organización no se procese dos veces a la vez y que la segunda llamada
--    LO DIGA. El candado de consejo del motor no sirve aquí: el de transacción
--    (`pg_try_advisory_xact_lock`) se suelta al terminar la transacción, y cada
--    llamada del cliente oficial es su propia transacción, así que el candado
--    moriría antes de que empezara a procesarse la organización; el de sesión
--    (`pg_try_advisory_lock`) sobrevive a la transacción pero vive en la
--    CONEXIÓN, y la conexión viene de un repartidor que no garantiza que la
--    siguiente llamada caiga en la misma. Un candado que no se puede soltar
--    desde donde se tomó es peor que no tenerlo.
--    El turno en una tabla no tiene ninguno de los dos problemas: lo toma una
--    llamada y lo suelta otra, y mientras tanto se ve quién lo tiene.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  IF to_regclass('public.turno_de_ejecucion') IS NOT NULL THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion ya existe. No se toca: tiene dato propio (qué organización está siendo procesada ahora). Revisa si esta migración ya corrió.';
  END IF;

  BEGIN
    CREATE TABLE public.turno_de_ejecucion (
      organizacion_id uuid        NOT NULL,
      tomado_en       timestamptz NOT NULL,
      CONSTRAINT turno_de_ejecucion_pkey PRIMARY KEY (organizacion_id),
      CONSTRAINT turno_de_ejecucion_organizacion_fkey
        FOREIGN KEY (organizacion_id) REFERENCES public.organizacion (id) ON DELETE CASCADE
    );

    -- La fila del turno no es dato de ninguna persona, pero la tabla lleva el
    -- MISMO trato que cualquier tabla de negocio: tiene `organizacion_id`,
    -- reglas activadas, reglas FORZADAS y la regla restrictiva por
    -- organización. No es ceremonia: `supabase/comprobaciones/estructura.sql`
    -- recorre TODAS las tablas de todos los esquemas y no tiene lista de
    -- excepciones a propósito, así que una tabla nueva cumple o la
    -- integración continua la nombra. Es el control haciendo su trabajo.
    -- Encima de eso, nadie la lee ni la escribe directamente: las dos
    -- operaciones son DEFINER y entran con los privilegios del dueño, que es
    -- quien omite las reglas — igual que `registrar_no_reportado` escribe en
    -- `public.no_reportado`, que también las tiene forzadas.
    ALTER TABLE public.turno_de_ejecucion ENABLE ROW LEVEL SECURITY;
    ALTER TABLE public.turno_de_ejecucion FORCE ROW LEVEL SECURITY;
    CREATE POLICY turno_de_ejecucion_por_organizacion ON public.turno_de_ejecucion
      AS RESTRICTIVE FOR ALL TO PUBLIC
      USING (public.es_mi_organizacion(organizacion_id))
      WITH CHECK (public.es_mi_organizacion(organizacion_id));
    REVOKE ALL ON public.turno_de_ejecucion FROM PUBLIC, anon, authenticated, service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.turno_de_ejecucion. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regclass('public.turno_de_ejecucion') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.turno_de_ejecucion no dio error, pero la tabla no existe.';
  ELSIF NOT (SELECT c.relrowsecurity FROM pg_class c WHERE c.oid = 'public.turno_de_ejecucion'::regclass) THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion quedó sin seguridad por fila.';
  ELSIF NOT (SELECT c.relforcerowsecurity FROM pg_class c WHERE c.oid = 'public.turno_de_ejecucion'::regclass) THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion no quedó con las reglas FORZADAS; sin eso el dueño de la tabla no las cumple y la comprobación de estructura la nombra.';
  ELSIF NOT EXISTS (SELECT 1 FROM pg_policy p
                    WHERE p.polrelid = 'public.turno_de_ejecucion'::regclass
                      AND NOT p.polpermissive AND p.polcmd = '*') THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion quedó sin la regla restrictiva por organización, para toda orden y todo rol.';
  ELSIF has_table_privilege('service_role', 'public.turno_de_ejecucion', 'SELECT') THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion quedó legible por la credencial del sistema; el turno se toma por la operación, no leyendo la tabla.';
  ELSIF has_table_privilege('authenticated', 'public.turno_de_ejecucion', 'SELECT') THEN
    RAISE EXCEPTION 'ERROR: public.turno_de_ejecucion quedó legible por una persona con sesión.';
  ELSE
    RAISE NOTICE 'OK: tabla public.turno_de_ejecucion creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 2. public.organizaciones_de_la_ejecucion() — recreable.
--
--    QUÉ DEVUELVE EN TODO SU DOMINIO
--      Una fila por cada par (organización, parámetro): el identificador de la
--      organización, su zona horaria, y la clave, el valor y la vigencia de
--      cada parámetro suyo. Sin argumentos y sin filtro: es la lectura que
--      produce las organizaciones.
--      Una organización SIN NINGÚN PARÁMETRO aparece igual, con las tres
--      columnas del parámetro en nulo. Eso es a propósito y no es un hueco: el
--      requisito manda que una organización sin parámetro vigente no se
--      clasifique, que las demás sí, y que la respuesta DIGA cuál falló y por
--      qué. Si la operación la omitiera, el recorrido no podría nombrarla, y
--      una organización desaparecida en silencio es justo lo que no queremos.
--      Sin organizaciones: cero filas. No es un error.
--
--    NO LLEVA DATOS DE PERSONAS. Ni nombres, ni correos, ni alias de cliente.
--    Es la única que corre sin saber de qué organización se habla, así que es
--    la que menos tiene que mover.
--
--    EL ORDEN ESTÁ FIJADO, y no es cosmético (control F4): sin `ORDER BY` el
--    motor puede devolver las filas en cualquier orden, y aunque el resultado
--    del recorrido no dependa de él —cada organización se procesa aparte—, el
--    ORDEN EN QUE SE PROCESAN sí cambia cuánto tarda cada una en ser atendida,
--    que es lo que el límite declarado del plazo obliga a poder explicar.
--    Con orden fijo, dos llamadas iguales atienden en la misma secuencia.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.organizaciones_de_la_ejecucion()
      RETURNS TABLE (
        organizacion_id uuid,
        zona_horaria    text,
        clave           text,
        valor           integer,
        vigente_desde   date
      )
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      SELECT o.id, o.zona_horaria, p.clave, p.valor, p.vigente_desde
      FROM public.organizacion o
      LEFT JOIN public.parametro p ON p.organizacion_id = o.id
      ORDER BY o.id, p.clave, p.vigente_desde;
    $fn$;

    REVOKE ALL ON FUNCTION public.organizaciones_de_la_ejecucion()
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.organizaciones_de_la_ejecucion() TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.organizaciones_de_la_ejecucion(). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.organizaciones_de_la_ejecucion()') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.organizaciones_de_la_ejecucion no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef FROM pg_proc p
             WHERE p.oid = 'public.organizaciones_de_la_ejecucion()'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.organizaciones_de_la_ejecucion no quedó SECURITY DEFINER; como INVOKER no podría leer organizacion, porque la credencial del sistema no tiene SELECT ahí.';
  ELSIF (SELECT p.provolatile FROM pg_proc p
         WHERE p.oid = 'public.organizaciones_de_la_ejecucion()'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ERROR: public.organizaciones_de_la_ejecucion no quedó STABLE; lee tablas, así que ni IMMUTABLE ni VOLATILE la describen.';
  ELSIF has_function_privilege('authenticated', 'public.organizaciones_de_la_ejecucion()', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.organizaciones_de_la_ejecucion quedó ejecutable por una persona con sesión; es una lectura sin filtro de organización.';
  ELSIF has_function_privilege('anon', 'public.organizaciones_de_la_ejecucion()', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.organizaciones_de_la_ejecucion quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.organizaciones_de_la_ejecucion()', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.organizaciones_de_la_ejecucion no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.organizaciones_de_la_ejecucion() creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 3. public.asignaciones_de_la_organizacion(uuid) — recreable.
--
--    QUÉ DEVUELVE EN TODO SU DOMINIO
--      Una fila por asignación de esa organización, con lo que la regla
--      necesita: su identificador, su cliente con el alias y la zona horaria
--      del cliente, el rango de vigencia, las dos horas y los días laborables.
--      Una organización sin asignaciones: cero filas. No es un error.
--      Un identificador que no es de ninguna organización: cero filas. Tampoco
--      es un error, y es lo mismo que devuelve una organización vacía: es D-67
--      —lo ajeno y lo inexistente responden igual— aplicado aquí.
--      Un identificador NULO: **se detiene**. Un nulo no es «todas»: una
--      lectura sin organización vería las asignaciones de todas, y para esta
--      credencial nadie la cortaría después.
--
--    ⚠️ ESTA ES LA QUE MUEVE DATOS DE PERSONAS, y es el punto que E-6 pide
--    cuidar. Mueve el ALIAS DEL CLIENTE, que la pantalla necesita (HU-06.CA-9)
--    y el correo también. NO mueve el consultor ni el supervisor: la
--    orquestación de este ticket no los usa —clasifica asignaciones, no
--    personas—, y el correo agrupado los pedirá en el tramo 9, por su propia
--    operación y declarando lo que mueve. Un privilegio que no hace falta hoy
--    es superficie, y una columna que no hace falta hoy también.
--    La RESPUESTA de la ejecución no lleva nada de esto: solo conteos.
--
--    EL ORDEN ESTÁ FIJADO por `id`, por lo mismo que en la anterior: el
--    recorrido de asignaciones es determinista y la medición del tiempo se
--    puede explicar.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.asignaciones_de_la_organizacion(organizacion uuid)
      RETURNS TABLE (
        asignacion_id            uuid,
        cliente_id               uuid,
        alias_del_cliente        text,
        zona_horaria_del_cliente text,
        inicio                   date,
        fin                      date,
        hora_inicio              time,
        hora_fin                 time,
        dias_laborables          smallint[]
      )
      LANGUAGE plpgsql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'No se leen las asignaciones sin nombrar la organización: un nulo no significa «todas», y para la credencial del sistema el filtro de esta operación es la única capa que separa las organizaciones.';
      END IF;

      RETURN QUERY
        SELECT a.id, a.cliente_id, c.alias, c.zona_horaria,
               a.inicio, a.fin, a.hora_inicio, a.hora_fin, a.dias_laborables
        FROM public.asignacion a
        JOIN public.cliente c ON c.id = a.cliente_id
        WHERE a.organizacion_id = organizacion
        ORDER BY a.id;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.asignaciones_de_la_organizacion(uuid)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.asignaciones_de_la_organizacion(uuid) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.asignaciones_de_la_organizacion(uuid). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.asignaciones_de_la_organizacion(uuid)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.asignaciones_de_la_organizacion no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef FROM pg_proc p
             WHERE p.oid = 'public.asignaciones_de_la_organizacion(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion no quedó SECURITY DEFINER; como INVOKER no podría leer asignacion ni cliente.';
  ELSIF (SELECT p.provolatile FROM pg_proc p
         WHERE p.oid = 'public.asignaciones_de_la_organizacion(uuid)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion no quedó STABLE.';
  ELSIF (SELECT p.proisstrict FROM pg_proc p
         WHERE p.oid = 'public.asignaciones_de_la_organizacion(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion quedó STRICT; con STRICT un argumento nulo devuelve nulo sin entrar en la función, y el nulo tiene que DETENERSE con nuestro mensaje, no responder en silencio.';
  ELSIF has_function_privilege('authenticated', 'public.asignaciones_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion quedó ejecutable por una persona con sesión; devolvería las asignaciones de la organización que le pidan, saltándose las reglas de la base.';
  ELSIF has_function_privilege('anon', 'public.asignaciones_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.asignaciones_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.asignaciones_de_la_organizacion no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.asignaciones_de_la_organizacion(uuid) creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 4. public.movimientos_de_la_organizacion(uuid, date, date) — recreable.
--
--    QUÉ DEVUELVE EN TODO SU DOMINIO
--      Los avisos y los no reportados de esa organización cuya `fecha` cae en
--      el rango [desde, hasta], ambos extremos incluidos, en una sola lista
--      con una columna que dice de cuál de los dos se trata.
--      `tipo` es 'aviso' o 'no-reportado', y nada más. El código los separa
--      por ahí; un `tipo` que no conozca lo detiene en vez de adivinar.
--      `recibido_en` trae el instante del aviso y es NULO en los no
--      reportados: ahí el nulo SIGNIFICA «esta fila no es un aviso», no «no se
--      sabe». La regla no mira ese campo —compara identificador y fecha—, pero
--      el correo del tramo 9 sí, y traerlo ahora no cuesta una lectura más.
--      Sin movimientos en el rango: cero filas. No es un error.
--      Organización desconocida: cero filas, por D-67, igual que la anterior.
--      Un nulo en cualquiera de los tres argumentos: **se detiene**.
--      `desde` posterior a `hasta`: **se detiene**. No se reordenan los
--      extremos ni se devuelve vacío: un rango al revés es un dato que no se
--      entiende, y repararlo sería decidir por quien llama. Devolver vacío
--      sería peor, porque «no hay avisos» hace que se reporte a quien avisó.
--
--    POR QUÉ UN RANGO Y NO UN DÍA
--      El día de una asignación se calcula en la zona del CLIENTE, no en la de
--      la organización (D-48, D-58), así que dos asignaciones de la misma
--      organización pueden estar en días distintos en el mismo instante. Un
--      solo día obligaría a una lectura por asignación. El rango cubre todas
--      en una, y `clasificarAsignacion` ya filtra por identificador y fecha
--      cada fila que recibe, así que traer de más no cambia ninguna decisión.
--
--    MUEVE identificadores y fechas. Ningún nombre, ningún alias.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.movimientos_de_la_organizacion(
      organizacion uuid,
      desde        date,
      hasta        date
    )
      RETURNS TABLE (
        tipo          text,
        asignacion_id uuid,
        fecha         date,
        recibido_en   timestamptz
      )
      LANGUAGE plpgsql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'No se leen los movimientos sin nombrar la organización: un nulo no significa «todas».';
      END IF;
      IF desde IS NULL OR NOT pg_catalog.isfinite(desde) THEN
        RAISE EXCEPTION
          'El primer día del rango tiene que ser una fecha real y llegó «%».',
          coalesce(desde::text, 'nulo');
      END IF;
      IF hasta IS NULL OR NOT pg_catalog.isfinite(hasta) THEN
        RAISE EXCEPTION
          'El último día del rango tiene que ser una fecha real y llegó «%».',
          coalesce(hasta::text, 'nulo');
      END IF;
      IF desde > hasta THEN
        RAISE EXCEPTION
          'El rango está al revés: «%» es posterior a «%». No se reordena ni se devuelve vacío, porque un vacío haría que se reporte a quien sí avisó.',
          desde::text, hasta::text;
      END IF;

      RETURN QUERY
        SELECT 'aviso'::text, v.asignacion_id, v.fecha, v.recibido_en
        FROM public.aviso_inicio v
        WHERE v.organizacion_id = organizacion
          AND v.fecha BETWEEN desde AND hasta
        UNION ALL
        SELECT 'no-reportado'::text, n.asignacion_id, n.fecha, NULL::timestamptz
        FROM public.no_reportado n
        WHERE n.organizacion_id = organizacion
          AND n.fecha BETWEEN desde AND hasta
        ORDER BY 1, 2, 3;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.movimientos_de_la_organizacion(uuid, date, date)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.movimientos_de_la_organizacion(uuid, date, date) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.movimientos_de_la_organizacion(uuid, date, date). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.movimientos_de_la_organizacion(uuid,date,date)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.movimientos_de_la_organizacion no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef FROM pg_proc p
             WHERE p.oid = 'public.movimientos_de_la_organizacion(uuid,date,date)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion no quedó SECURITY DEFINER; como INVOKER no podría leer aviso_inicio, donde NINGUNA identidad tiene SELECT salvo por regla.';
  ELSIF (SELECT p.provolatile FROM pg_proc p
         WHERE p.oid = 'public.movimientos_de_la_organizacion(uuid,date,date)'::regprocedure) <> 's' THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion no quedó STABLE.';
  ELSIF (SELECT p.proisstrict FROM pg_proc p
         WHERE p.oid = 'public.movimientos_de_la_organizacion(uuid,date,date)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion quedó STRICT; un argumento nulo tiene que detenerse con nuestro mensaje, no devolver nulo en silencio.';
  ELSIF has_function_privilege('authenticated', 'public.movimientos_de_la_organizacion(uuid,date,date)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion quedó ejecutable por una persona con sesión.';
  ELSIF has_function_privilege('anon', 'public.movimientos_de_la_organizacion(uuid,date,date)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.movimientos_de_la_organizacion(uuid,date,date)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.movimientos_de_la_organizacion no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.movimientos_de_la_organizacion(uuid, date, date) creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 5. public.tomar_turno_de_la_organizacion(uuid, integer) — recreable.
--
--    QUÉ DEVUELVE EN TODO SU DOMINIO
--      `true` si esta llamada se queda con el turno de esa organización;
--      `false` si otra lo tiene y todavía no ha caducado.
--      Nunca devuelve nulo: quien llama decide con un sí o un no.
--      Organización desconocida: **se detiene**, porque la llave ajena de la
--      tabla lo rechaza. Y eso es lo correcto: tomar el turno de algo que no
--      existe no es «no», es un dato que no se entiende.
--      Un nulo en cualquiera de los dos argumentos: **se detiene**.
--      `caducidad_minutos` que no sea entero positivo: **se detiene**. Con
--      cero o negativo el turno estaría caducado al nacer y dos llamadas
--      procesarían a la vez creyendo cada una que tiene el turno — que es
--      exactamente lo que esta operación existe para impedir.
--
--    POR QUÉ EL TURNO CADUCA, Y POR QUÉ LA CADUCIDAD ES UN ARGUMENTO
--      Si una llamada se cae entre tomar el turno y soltarlo —el servidor se
--      reinicia, la función se queda sin tiempo—, el turno quedaría tomado
--      para siempre y esa organización no se procesaría nunca más. Un candado
--      que no se puede soltar es peor que una doble pasada, sobre todo porque
--      la doble pasada ya es inofensiva para el dato: la unicidad de
--      `no_reportado` impide duplicarlo.
--      Por eso caduca. Y el plazo entra como ARGUMENTO, no clavado aquí: es el
--      código quien conoce el paso de la rejilla, y así la relación entre el
--      intervalo y la caducidad se declara en un solo sitio (control F4).
--      ⚠️ **Cuánto vale ese plazo es una decisión que este ticket toma y que
--      la especificación no fija.** Queda declarada en el código, en
--      `CADUCIDAD_DEL_TURNO_EN_MINUTOS`, con su consecuencia a los dos lados.
--
--    LA CONDICIÓN DE CARRERA LA RESUELVE EL MOTOR, NO EL ORDEN DE LAS LÍNEAS
--      `INSERT … ON CONFLICT DO UPDATE … WHERE` es una sola instrucción: el
--      motor toma el candado de la fila y la segunda llamada espera a que la
--      primera acabe, así que no hay ventana entre «miro si está libre» y
--      «me lo quedo». Dos llamadas simultáneas no pueden ganar las dos.
--      *No se explica por la secuencia —eso es el hallazgo 9 del tramo 5—:
--      se explica porque la unicidad de la llave primaria y el candado de fila
--      hacen que una de las dos vea el conflicto.*
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.tomar_turno_de_la_organizacion(
      organizacion      uuid,
      caducidad_minutos integer
    )
      RETURNS boolean
      LANGUAGE plpgsql
      VOLATILE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    DECLARE
      tomado boolean;
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'No se toma el turno sin nombrar la organización.';
      END IF;
      IF caducidad_minutos IS NULL OR caducidad_minutos <= 0 THEN
        RAISE EXCEPTION
          'La caducidad del turno tiene que ser un entero positivo de minutos y llegó «%». Con cero o menos el turno nacería caducado y dos ejecuciones procesarían la misma organización a la vez.',
          coalesce(caducidad_minutos::text, 'nulo');
      END IF;

      INSERT INTO public.turno_de_ejecucion AS t (organizacion_id, tomado_en)
      VALUES (organizacion, pg_catalog.clock_timestamp())
      ON CONFLICT (organizacion_id) DO UPDATE
        SET tomado_en = pg_catalog.clock_timestamp()
        WHERE t.tomado_en
              < pg_catalog.clock_timestamp() - pg_catalog.make_interval(mins => caducidad_minutos)
      RETURNING true INTO tomado;

      -- Sin fila devuelta, el `WHERE` del conflicto no se cumplió: alguien lo
      -- tiene y está vigente. `coalesce` va sin esquema a propósito: es
      -- construcción del lenguaje, no función del catálogo.
      RETURN coalesce(tomado, false);
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.tomar_turno_de_la_organizacion(uuid, integer)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.tomar_turno_de_la_organizacion(uuid, integer) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.tomar_turno_de_la_organizacion(uuid, integer). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.tomar_turno_de_la_organizacion(uuid,integer)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.tomar_turno_de_la_organizacion no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef FROM pg_proc p
             WHERE p.oid = 'public.tomar_turno_de_la_organizacion(uuid,integer)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion no quedó SECURITY DEFINER; la tabla del turno no es accesible para la credencial del sistema.';
  ELSIF (SELECT p.provolatile FROM pg_proc p
         WHERE p.oid = 'public.tomar_turno_de_la_organizacion(uuid,integer)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion no quedó VOLATILE; escribe, y en una función no volátil el motor puede no ejecutarla cuando se la pide.';
  ELSIF (SELECT p.proisstrict FROM pg_proc p
         WHERE p.oid = 'public.tomar_turno_de_la_organizacion(uuid,integer)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion quedó STRICT; un nulo devolvería nulo, y quien llama leería ese nulo como «no me lo quedé» en vez de ver el error.';
  ELSIF pg_get_functiondef('public.tomar_turno_de_la_organizacion(uuid,integer)'::regprocedure)
        !~* 'on conflict' THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion no resuelve el conflicto en una sola instrucción; separado en leer y escribir deja la ventana que el punto 5 cierra.';
  ELSIF has_function_privilege('authenticated', 'public.tomar_turno_de_la_organizacion(uuid,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion quedó ejecutable por una persona con sesión; podría bloquear la ejecución de una organización.';
  ELSIF has_function_privilege('anon', 'public.tomar_turno_de_la_organizacion(uuid,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.tomar_turno_de_la_organizacion(uuid,integer)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.tomar_turno_de_la_organizacion no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.tomar_turno_de_la_organizacion(uuid, integer) creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 6. public.soltar_turno_de_la_organizacion(uuid) — recreable.
--
--    QUÉ DEVUELVE EN TODO SU DOMINIO
--      Nada que quien llama tenga que interpretar: suelta el turno de esa
--      organización si lo había, y si no lo había tampoco es un error.
--      Soltar lo que ya está soltado es la misma situación final, y ESA es la
--      razón de que no se queje: el que suelta es el mismo que terminó de
--      procesar, y si fallara al soltar por un turno ya caducado y retomado
--      por otro, el fallo no arreglaría nada y perdería el registro del
--      trabajo que sí hizo.
--      Un nulo: **se detiene**. Un nulo aquí borraría el turno de ninguna
--      organización, que parece inofensivo, pero esconde al que llama con un
--      dato roto.
--
--    ⚠️ LÍMITE DECLARADO, y es el que importa: esta operación suelta el turno
--    SIN COMPROBAR QUIÉN LO TIENE, porque el turno no guarda quién lo tomó.
--    Si una llamada se pasa de la caducidad, otra retoma el turno y luego la
--    primera llega a soltarlo, suelta el de la segunda — y una tercera podría
--    entrar mientras la segunda sigue trabajando. Para cerrarlo haría falta
--    que el turno llevara una marca de quién lo tiene y que soltar la exija.
--    No se cierra en este ticket: la doble pasada que esto permite no duplica
--    ningún dato (la unicidad de `no_reportado` lo impide) y solo puede
--    repetir un correo, que es el caso que D-82 ya acepta. Queda ANOTADO como
--    riesgo aceptado, con su cobertura dicha, y entra en la lista de versiones
--    futuras.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.soltar_turno_de_la_organizacion(organizacion uuid)
      RETURNS void
      LANGUAGE plpgsql
      VOLATILE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
    BEGIN
      IF organizacion IS NULL THEN
        RAISE EXCEPTION 'No se suelta el turno sin nombrar la organización.';
      END IF;
      DELETE FROM public.turno_de_ejecucion t WHERE t.organizacion_id = organizacion;
    END;
    $fn$;

    REVOKE ALL ON FUNCTION public.soltar_turno_de_la_organizacion(uuid)
      FROM PUBLIC, anon, authenticated;
    GRANT EXECUTE ON FUNCTION public.soltar_turno_de_la_organizacion(uuid) TO service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo crear public.soltar_turno_de_la_organizacion(uuid). Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF to_regprocedure('public.soltar_turno_de_la_organizacion(uuid)') IS NULL THEN
    RAISE EXCEPTION 'ERROR: la creación de public.soltar_turno_de_la_organizacion no dio error, pero la función no existe.';
  ELSIF NOT (SELECT p.prosecdef FROM pg_proc p
             WHERE p.oid = 'public.soltar_turno_de_la_organizacion(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion no quedó SECURITY DEFINER.';
  ELSIF (SELECT p.provolatile FROM pg_proc p
         WHERE p.oid = 'public.soltar_turno_de_la_organizacion(uuid)'::regprocedure) <> 'v' THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion no quedó VOLATILE; borra una fila.';
  ELSIF (SELECT p.proisstrict FROM pg_proc p
         WHERE p.oid = 'public.soltar_turno_de_la_organizacion(uuid)'::regprocedure) THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion quedó STRICT; un nulo tiene que detenerse con nuestro mensaje.';
  ELSIF has_function_privilege('authenticated', 'public.soltar_turno_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion quedó ejecutable por una persona con sesión; podría soltar el turno de una ejecución en curso y permitir una doble pasada.';
  ELSIF has_function_privilege('anon', 'public.soltar_turno_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion quedó ejecutable sin sesión (rol anon).';
  ELSIF NOT has_function_privilege('service_role', 'public.soltar_turno_de_la_organizacion(uuid)', 'execute') THEN
    RAISE EXCEPTION 'ERROR: public.soltar_turno_de_la_organizacion no quedó ejecutable por la credencial del sistema.';
  ELSE
    RAISE NOTICE 'OK: función public.soltar_turno_de_la_organizacion(uuid) creada exitosamente.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 7. LA FRONTERA DE D-126, HECHA CUMPLIR: se le quita a la credencial del
--    sistema la lectura de tablas que la migración 20261129011200 le había
--    dado. Con las cinco operaciones de arriba ya no le hace falta ninguna.
--
--    QUÉ SE QUITA HOY
--      El `SELECT` de `public.parametro`. Era la única tabla cuya lectura la
--      ejecución usaba de verdad por privilegio, y ahora la cubre
--      `organizaciones_de_la_ejecucion`. Las otras cuatro que D-126 nombra
--      —`organizacion`, `asignacion`, `cliente`, `aviso_inicio`— nunca se le
--      dieron, y el post-check de abajo comprueba que siga así.
--
--    ⚠️ QUÉ NO SE QUITA, Y ES UN RESIDUO DECLARADO DE D-126, NO UN DESCUIDO
--      El `SELECT` de `public.no_reportado` **se queda**, y hay que decir por
--      qué con todas las letras: la ejecución ya no lo usa para leer —de eso
--      se encarga `movimientos_de_la_organizacion`—, pero la **marca de
--      notificado** sí lo necesita, porque el motor exige `SELECT` de las
--      columnas del `WHERE` de un `UPDATE`. Esa marca existe, está construida
--      y está probada (casos P8 y N13 a N17 de
--      tests/base/prueba-no-reportado.py), y es del requisito «Correo agrupado
--      al supervisor», que es **tramo 9 (HU-07.4)**.
--      **Esto se MIDIÓ, no se supuso:** esta migración se escribió quitando
--      los dos `SELECT`, y los seis casos de esa prueba cayeron con
--      `permission denied for table no_reportado` (01/12/2026). *El efecto
--      estaba declarado por escrito en esta misma cabecera antes de medirlo,
--      y medirlo es lo que convirtió la nota en una decisión.*
--      Quitarlo hoy exigiría construir la operación de la marca, que es
--      trabajo del tramo 9 y no de este ticket (regla de corrección mínima).
--      Romper un comportamiento construido y probado para honrar una decisión
--      que no lo reemplaza sería peor que dejar el privilegio un tramo más.
--      **Cuándo se cierra:** con la operación de la marca, en el tramo 9. Ahí
--      se quita este `SELECT` y, con él, el `INSERT` y el `UPDATE`, que para
--      entonces ya no harán falta. Entra en la lista de versiones futuras
--      junto a su cobertura: mientras tanto, lo único que esa credencial puede
--      leer es la tabla que ella misma escribe, y de ninguna otra organización
--      puede sacar nada que no devuelvan las cinco operaciones.
--      El `INSERT` tampoco hace falta ya —`registrar_no_reportado` es DEFINER—
--      y se va con los otros dos: **queda dicho, no hecho.**
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    REVOKE SELECT ON public.parametro FROM service_role;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo quitar la lectura de public.parametro a la credencial del sistema. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF has_table_privilege('service_role', 'public.parametro', 'SELECT') THEN
    RAISE EXCEPTION 'ERROR: la credencial del sistema sigue pudiendo leer public.parametro; D-126 exige que no lea tablas y ya la cubre organizaciones_de_la_ejecucion().';
  ELSIF NOT has_table_privilege('service_role', 'public.no_reportado', 'SELECT') THEN
    -- Sí: se comprueba que SIGA puesto. El residuo es deliberado y acotado al
    -- tramo 9, así que quitarlo por fuera de esa operación rompería la marca
    -- de notificado en silencio. El día que la operación exista, este bloque
    -- cambia a la vez que el privilegio, y no antes.
    RAISE EXCEPTION 'ERROR: a la credencial del sistema le falta el SELECT de public.no_reportado, que la marca de notificado necesita hasta que exista su operación (tramo 9). Si se quitó a propósito, esta migración y los casos P8 y N13 a N17 de tests/base/prueba-no-reportado.py se cambian en el mismo paso.';
  ELSIF has_table_privilege('service_role', 'public.organizacion', 'SELECT')
        OR has_table_privilege('service_role', 'public.asignacion', 'SELECT')
        OR has_table_privilege('service_role', 'public.cliente', 'SELECT')
        OR has_table_privilege('service_role', 'public.aviso_inicio', 'SELECT') THEN
    RAISE EXCEPTION 'ERROR: la credencial del sistema puede leer alguna de las cuatro tablas que D-126 nombra (organizacion, asignacion, cliente, aviso_inicio). Nunca se le dieron: si las tiene, algo se las dio.';
  ELSE
    RAISE NOTICE 'OK: la credencial del sistema lee por las cinco operaciones (D-126). Residuo declarado: conserva el SELECT de no_reportado hasta que la marca de notificado tenga su operación (tramo 9).';
  END IF;
END
$bloque$;
