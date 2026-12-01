-- ============================================================
-- MIGRACIÓN 20261201042500_rango_de_anio_en_fechas — D-122 (tramo 7)
-- Origen: hallazgo 3 (ALTO) de la revisión interna del paso 7 sobre las
-- correcciones de la ronda 3 de Thibaut (30/11/2026), y decisión D-122 de
-- Jaime del 30/11/2026, salida (b) de las tres que se le plantearon.
-- Cubre además el hallazgo 11 (MEDIO) de la misma revisión, que señalaba las
-- fechas BC y los infinitos como valores producibles sin límite declarado.
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto con
-- mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261201042500_rango_de_anio_en_fechas.sql.
--
-- QUÉ CREA
--   Un CHECK de rango de año en LAS CINCO columnas `date` del esquema, una por
--   una, con su propio nombre para que el mensaje del motor diga cuál se violó:
--     1. asignacion_inicio_anio_check          — public.asignacion.inicio
--     2. asignacion_fin_anio_check             — public.asignacion.fin (admite nulo)
--     3. aviso_inicio_fecha_anio_check         — public.aviso_inicio.fecha
--     4. parametro_vigente_desde_anio_check    — public.parametro.vigente_desde
--     5. no_reportado_fecha_anio_check         — public.no_reportado.fecha
--
-- POR QUÉ, Y POR QUÉ EN LA BASE Y NO EN EL CÓDIGO
--   `diaBienEscrito` (lib/aviso/regla.ts) rechaza con mensaje propio el año que
--   no cabe en cuatro dígitos, porque en las SIETE comparaciones de texto del
--   producto un año de cinco dígitos ordena AL REVÉS: `'10000-01-01' <
--   '2026-01-01'` es `true` en JavaScript cuando el año 10000 es posterior
--   (medido con Node v26.5.0 el 30/11/2026). Responder con ese orden sería una
--   respuesta equivocada en silencio, así que el rechazo se queda.
--
--   El problema que esta migración cierra es OTRO: ese rechazo lanzaba para un
--   dato que la base SÍ producía, y su radio —declarado en D-110— detiene el
--   cálculo de toda la pantalla, no solo de la fila que trae el dato. Medido
--   contra PostgreSQL 17.6 el 30/11/2026: `DATE '10000-01-01'` y
--   `DATE '32767-12-31'` son válidos, pasan `isfinite` y se serializan con
--   cinco dígitos. Con el CHECK el dato deja de ser traíble, y el `throw` del
--   código pasa de rechazar un dato producible a ser defensa en profundidad.
--
--   No se quita el techo de la puerta de texto para «arreglarlo allá»: eso
--   cambiaría un fallo declarado por una respuesta equivocada en silencio, que
--   es peor. La asimetría con el PISO del año es real y es la razón: un año
--   bajo ordena BIEN como texto (`'0099-12-31' < '2026-01-01'` es `true`, y es
--   correcto), así que el piso sobraba en la puerta de texto y el techo no.
--
-- EL RANGO ES 0001-01-01 .. 9999-12-31, Y NO LLEVA EL PISO DE LOS CÁLCULOS
--   El piso de 0100 vive en `diaParaCalculo`, que es la puerta de las dos
--   funciones que calculan con `Date.UTC`, y NO sube a la base a propósito: el
--   requisito «Parámetro vigente» de openspec/specs/no-reportados/spec.md no
--   excluye ningún año que la base pueda producir, y meter 0100 aquí volvería a
--   romperlo —es el hallazgo 2 (ALTO) de la ronda 3, que esta migración no debe
--   deshacer—. Comprobado en el motor el 30/11/2026: `DATE '0099-12-31'` pasa
--   este rango. El rango es exactamente el dominio que `diaBienEscrito`
--   declara: año de cuatro dígitos.
--
-- EL RANGO ES MÁS FUERTE QUE isfinite, Y ASÍ CIERRA EL HALLAZGO 11
--   Medido en el motor el 30/11/2026, columna «pasa el rango / pasa isfinite»:
--     'infinity'      → no / no        '10000-01-01'   → no / SÍ
--     '-infinity'     → no / no        '32767-12-31'   → no / SÍ
--     '0001-12-31 BC' → no / SÍ        '4713-01-01 BC' → no / SÍ
--     '0001-01-01'    → sí / sí        '0099-12-31'    → sí / sí
--     '9999-12-31'    → sí / sí        '2026-11-30'    → sí / sí
--   Es decir: excluye todo lo que `isfinite` excluye y ADEMÁS los años de cinco
--   dígitos y las fechas BC, que `isfinite` acepta. Las BC son el hallazgo 11:
--   PostgreSQL las serializa con el sufijo ` BC`, que no casa con el patrón de
--   año largo ni con el de forma, así que recibían el mensaje genérico de forma
--   —falso, porque la fecha no está mal escrita: no es del rango que tratamos—.
--
--   TRES DE LAS CINCO COLUMNAS NO TENÍAN NINGÚN CHECK DE FINITUD, y eso no
--   estaba escrito en ninguna parte antes de esta migración (medido el
--   30/11/2026): `asignacion.inicio` y `asignacion.fin` no lo tienen —sus dos
--   CHECK son `fin >= inicio` y el del horario—, y `aviso_inicio.fecha` no
--   tiene NINGÚN CHECK. Las otras dos, `parametro.vigente_desde` y
--   `no_reportado.fecha`, sí lo tienen desde la ronda 1 del tramo 6.
--
-- LÍMITES DECLARADOS
--   - **Los dos CHECK `isfinite` que ya existían NO se quitan**, aunque este
--     rango los haga redundantes. Son defensa en profundidad, tienen nombre
--     propio y las pruebas de tests/base/prueba-no-reportado.py los citan por
--     ese nombre. Quitarlos sería un cambio que nadie pidió, y la corrección
--     mínima manda (paso 4 del control G6 del charter).
--   - **Esto no es el tipo que no se puede construir mal.** Un CHECK por
--     columna hay que acordarse de ponerlo en la columna siguiente; un dominio
--     —`CREATE DOMAIN dia_del_calendario`— lo haría imposible de olvidar. D-110
--     ya deja esa pieza para versiones futuras, y esta migración no la
--     adelanta: toca la definición de cinco columnas y el tramo 7 no tiene otra
--     ronda de revisión. **Queda anotado como característica futura**, que es
--     lo que la regla del riesgo aceptado exige.
--   - **El dueño de la tabla puede quitar un CHECK**: ALTER TABLE es suyo. Ese
--     dueño es el rol de las migraciones, que el sistema en servicio no usa —el
--     mismo límite que ya declararon HU-06.1, HU-02.1 y HU-07.1—. La validación
--     1 a 1 lo detectaría en la corrida siguiente.
--   - **El CHECK no mira el PISO de los cálculos**, a propósito y por el
--     requisito «Parámetro vigente» (arriba). Un año entre 0001 y 0099 sigue
--     llegando al código, y quien calcula con él sigue deteniéndose en
--     `diaParaCalculo`, con su mensaje y su radio ya declarados.
-- ============================================================


-- ------------------------------------------------------------
-- 1. ANTES DE TOCAR NADA: ¿hay alguna fila que el CHECK rechazaría?
--    Un ALTER TABLE ADD CONSTRAINT sobre datos que lo violan falla con el
--    mensaje del motor, que nombra el constraint pero no cuántas filas ni de
--    qué columna. Se cuenta primero y se aborta con NUESTRO mensaje, que dice
--    exactamente dónde está el dato y cuántos hay. Sobre una base al día no
--    hay ninguno, y el mensaje lo dice en vez de callar.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  r record;
  fuera bigint;
  total bigint := 0;
  detalle text := '';
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('asignacion',   'inicio'),
      ('asignacion',   'fin'),
      ('aviso_inicio', 'fecha'),
      ('parametro',    'vigente_desde'),
      ('no_reportado', 'fecha')
    ) AS t(tabla, columna)
  LOOP
    -- El nulo no viola nada: `asignacion.fin` lo admite y nulo es «sin fecha
    -- de fin». Se excluye con IS NOT NULL y no con un coalesce a una fecha
    -- cualquiera, que sería inventar un dato para poder contarlo.
    EXECUTE format(
      'SELECT count(*) FROM public.%I WHERE %I IS NOT NULL '
      'AND NOT (%I BETWEEN DATE ''0001-01-01'' AND DATE ''9999-12-31'')',
      r.tabla, r.columna, r.columna) INTO fuera;

    IF fuera > 0 THEN
      total := total + fuera;
      detalle := detalle || format(' · public.%s.%s: %s fila(s)', r.tabla, r.columna, fuera);
    END IF;
  END LOOP;

  IF total > 0 THEN
    RAISE EXCEPTION 'ABORTA: hay % fila(s) con una fecha fuera del rango 0001-01-01..9999-12-31 y NO se corrigen aquí: una migración no repara datos que no entiende.%',
      total, detalle;
  END IF;

  RAISE NOTICE 'OK: ninguna fila existente queda fuera del rango; los CHECK se pueden añadir.';
END
$bloque$;


-- ------------------------------------------------------------
-- 2. Los cinco CHECK — recreables, sin dato propio: si existen se eliminan y
--    se crean en el mismo bloque, para que no exista el estado «sin CHECK».
--    Uno por columna, con su nombre, para que el mensaje del motor diga cuál
--    se violó y no «el CHECK de la tabla».
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  r record;
  condicion text;
BEGIN
  FOR r IN
    SELECT * FROM (VALUES
      ('asignacion',   'inicio',        'asignacion_inicio_anio_check',        false),
      -- `fin` admite nulo, y nulo es «sin fecha de fin»: el CHECK tiene que
      -- dejarlo pasar o rompería toda asignación abierta.
      ('asignacion',   'fin',           'asignacion_fin_anio_check',           true),
      ('aviso_inicio', 'fecha',         'aviso_inicio_fecha_anio_check',       false),
      ('parametro',    'vigente_desde', 'parametro_vigente_desde_anio_check',  false),
      ('no_reportado', 'fecha',         'no_reportado_fecha_anio_check',       false)
    ) AS t(tabla, columna, constraint_nombre, admite_nulo)
  LOOP
    condicion := format('%I BETWEEN DATE ''0001-01-01'' AND DATE ''9999-12-31''', r.columna);
    IF r.admite_nulo THEN
      condicion := format('%I IS NULL OR %s', r.columna, condicion);
    END IF;

    BEGIN
      IF EXISTS (SELECT 1 FROM pg_constraint
                  WHERE conrelid = format('public.%I', r.tabla)::regclass
                    AND conname = r.constraint_nombre) THEN
        EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', r.tabla, r.constraint_nombre);
      END IF;
      EXECUTE format('ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (%s)',
                     r.tabla, r.constraint_nombre, condicion);
    EXCEPTION WHEN OTHERS THEN
      RAISE EXCEPTION 'ERROR: no se pudo recrear el CHECK % de public.%; quedó como estaba. Motivo del motor: % (código %).',
        r.constraint_nombre, r.tabla, SQLERRM, SQLSTATE;
    END;

    -- Se comprueba que existe, que es un CHECK y que está VALIDADO: un
    -- constraint añadido como NOT VALID existiría igual y no miraría las filas
    -- que ya están. No se añade NOT VALID en ningún caso; esto lo verifica.
    IF EXISTS (SELECT 1 FROM pg_constraint
                WHERE conrelid = format('public.%I', r.tabla)::regclass
                  AND conname = r.constraint_nombre
                  AND contype = 'c' AND convalidated) THEN
      RAISE NOTICE 'OK: CHECK % creado exitosamente sobre public.%.%.',
        r.constraint_nombre, r.tabla, r.columna;
    ELSE
      RAISE EXCEPTION 'ERROR: la creación del CHECK % no dio error, pero no existe, no es un CHECK o no está validado.',
        r.constraint_nombre;
    END IF;
  END LOOP;
END
$bloque$;


-- ------------------------------------------------------------
-- 3. Cierre: los cinco están puestos. Se cuenta una sola vez, para que la
--    salida diga el total y no haya que sumar cinco NOTICE a ojo — es la regla
--    de verificación de totales del charter aplicada a la propia migración.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  puestos integer;
BEGIN
  SELECT count(*) INTO puestos
    FROM pg_constraint
   WHERE contype = 'c' AND convalidated
     AND conname IN ('asignacion_inicio_anio_check', 'asignacion_fin_anio_check',
                     'aviso_inicio_fecha_anio_check', 'parametro_vigente_desde_anio_check',
                     'no_reportado_fecha_anio_check');

  IF puestos = 5 THEN
    RAISE NOTICE 'OK: los 5 CHECK de rango de año están puestos y validados (D-122).';
  ELSE
    RAISE EXCEPTION 'ERROR: se esperaban 5 CHECK de rango de año y hay %.', puestos;
  END IF;
END
$bloque$;
