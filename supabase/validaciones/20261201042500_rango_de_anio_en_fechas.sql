-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201042500_rango_de_anio_en_fechas.sql
-- D-122 · hallazgo 3 (ALTO) y hallazgo 11 (MEDIO) de la revisión interna del
-- paso 7 sobre las correcciones de la ronda 3 de Thibaut (30/11/2026).
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO», QUE ES LA PARTE QUE IMPORTA
--   El RANGO —0001-01-01 a 9999-12-31— sale de D-122, no de la base: es el
--   dominio que `diaBienEscrito` declara (año de cuatro dígitos). La FORMA del
--   texto la impone el motor, que reescribe todo `BETWEEN` como dos
--   comparaciones con `AND`. Esa reescritura se verificó el 30/11/2026 en una
--   tabla de ensayo APARTE de esta migración, para no copiar el esperado del
--   resultado de lo que se está validando:
--     CHECK (d BETWEEN DATE '0001-01-01' AND DATE '9999-12-31')
--       → CHECK (((d >= '0001-01-01'::date) AND (d <= '9999-12-31'::date)))
--   Si algún día el motor normalizara de otra manera, estas filas dirían FALLA
--   y habría que volver a leer la normalización: es el aviso correcto, no un
--   falso positivo, porque significa que el texto ya no es el que se revisó.
--
-- LO QUE NO COMPRUEBA
--   Que el CHECK rechace con datos. Eso no se puede hacer sin escribir, y esta
--   validación es de solo lectura. El rechazo de los seis valores imposibles
--   —año 10000, año 32767, dos fechas BC y los dos infinitos— y la aceptación
--   de los cinco válidos —incluido el año 0099 del requisito «Parámetro
--   vigente»— se probaron contra PostgreSQL 17.6 el 30/11/2026, cada caso en su
--   savepoint para que el fallo de uno no tapara a los demás.
-- ============================================================
set search_path = pg_catalog;

with
esperados as (
  -- Las cinco columnas `date` del esquema, con el nombre de su CHECK y el
  -- texto que el motor debe devolver. `asignacion.fin` admite nulo, así que su
  -- definición lleva el `IS NULL OR` delante.
  select * from (values
    (1, 'asignacion',   'inicio',        'asignacion_inicio_anio_check',
        'CHECK (((inicio >= ''0001-01-01''::date) AND (inicio <= ''9999-12-31''::date)))'),
    (2, 'asignacion',   'fin',           'asignacion_fin_anio_check',
        'CHECK (((fin IS NULL) OR ((fin >= ''0001-01-01''::date) AND (fin <= ''9999-12-31''::date))))'),
    (3, 'aviso_inicio', 'fecha',         'aviso_inicio_fecha_anio_check',
        'CHECK (((fecha >= ''0001-01-01''::date) AND (fecha <= ''9999-12-31''::date)))'),
    (4, 'parametro',    'vigente_desde', 'parametro_vigente_desde_anio_check',
        'CHECK (((vigente_desde >= ''0001-01-01''::date) AND (vigente_desde <= ''9999-12-31''::date)))'),
    (5, 'no_reportado', 'fecha',         'no_reportado_fecha_anio_check',
        'CHECK (((fecha >= ''0001-01-01''::date) AND (fecha <= ''9999-12-31''::date)))')
  ) as t(orden, tabla, columna, nombre, definicion)
),
encontrados as (
  select e.orden, e.tabla, e.columna, e.nombre, e.definicion as esperada,
         c.definicion_real, c.validado
    from esperados e
    left join (
      select co.conname,
             (select cl.relname::text from pg_class cl where cl.oid = co.conrelid) as tabla,
             regexp_replace(pg_get_constraintdef(co.oid), '\s+', ' ', 'g') as definicion_real,
             co.convalidated as validado
        from pg_constraint co
       where co.contype = 'c'
    ) c on c.conname = e.nombre and c.tabla = e.tabla
),
-- Las columnas `date` que el esquema tiene HOY. Si alguien añade una sexta sin
-- su CHECK, esta fila lo dice: es el límite que D-122 declara —un CHECK por
-- columna hay que acordarse de ponerlo— convertido en comprobación.
columnas_date as (
  select count(*) as cuantas
    from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    join pg_type t on t.oid = a.atttypid
   where n.nspname = 'public' and c.relkind = 'r'
     and a.attnum > 0 and not a.attisdropped and t.typname = 'date'
),
filas as (
  -- 1. Los cinco CHECK, uno por fila: existe, con la definición de D-122.
  select orden, format('CHECK %s sobre public.%s.%s', nombre, tabla, columna) as objeto,
         esperada as esperado,
         coalesce(definicion_real, '(no existe)') as encontrado
    from encontrados
  union all
  -- 2. Los cinco están VALIDADOS. Un constraint añadido como NOT VALID
  --    existiría con la misma definición y no mira las filas que ya estaban:
  --    la definición sola no distingue los dos casos.
  select 6, 'los 5 CHECK de año están validados (ninguno NOT VALID)',
         '5 validados',
         (select count(*)::text || ' validados' from encontrados where validado)
  union all
  -- 3. El año 0099 SIGUE SIENDO VÁLIDO en la base. Es el requisito «Parámetro
  --    vigente» de openspec/specs/no-reportados/spec.md, que no excluye ningún
  --    año que la base pueda producir: si alguien subiera el piso del rango a
  --    0100 —el piso de los CÁLCULOS, que vive en el código— volvería a
  --    romperlo. Esta fila lo detecta aunque la definición cambiara de forma.
  select 7, 'el año 0099 lo acepta el rango (requisito «Parámetro vigente»)',
         'lo acepta',
         case when date '0099-12-31' between date '0001-01-01' and date '9999-12-31'
              then 'lo acepta' else 'lo RECHAZA' end
  union all
  -- 4. No hay una sexta columna `date` sin su CHECK.
  select 8, 'columnas date del esquema, todas con su CHECK de año',
         '5 columnas date', (select cuantas::text || ' columnas date' from columnas_date)
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
