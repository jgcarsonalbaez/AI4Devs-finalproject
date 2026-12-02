-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261202013000_reloj_antes_del_candado.sql
-- Hallazgo 2 —ALTO— de la ronda 2 de Thibaut sobre el tramo 8 (01/12/2026):
-- el reloj de la base se lee al entrar, antes del candado, para que la espera
-- no cuente contra la tolerancia de D-127.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py.
--
-- QUÉ VALIDA ESTE FICHERO, Y QUÉ NO
--   Solo lo que esta migración cambió. El resto de la operación lo validan
--   20261201093000_registro_de_aviso.sql, 20261201222500_aviso_con_inicio.sql
--   y 20261202003000_margen_con_el_dia_de_la_organizacion.sql.
--
-- ⚠️ EL LÍMITE DE MIRAR EL CUERPO
--   `pg_get_functiondef` devuelve el cuerpo con sus comentarios, así que una
--   búsqueda de texto no distingue código de prosa. Las filas exigen la forma
--   de una ASIGNACIÓN —`ahora_de_la_base := pg_catalog.clock_timestamp();`—,
--   no el nombre suelto. Que la espera de verdad NO cuente lo prueba N4 de
--   tests/base/prueba-candados-concurrencia.py, visto en rojo contra la función
--   anterior: la segunda petición murió por el reloj tras 30 s de candado.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def
    from pg_proc
   where oid = to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)')
),
filas as (
  -- La corrección misma: la lectura del reloj va antes de la consulta que toma
  -- el candado.
  select 1 as orden,
         'el reloj de la base se lee antes del candado' as objeto,
         'ahora_de_la_base := clock_timestamp() antes de FOR NO KEY UPDATE OF a' as esperado,
         coalesce((select case when def ~* 'ahora_de_la_base\s*:=\s*pg_catalog\.clock_timestamp\(\);.*for no key update of a'
                               then 'ahora_de_la_base := clock_timestamp() antes de FOR NO KEY UPDATE OF a'
                               when def ~* 'for no key update of a.*ahora_de_la_base\s*:=\s*pg_catalog\.clock_timestamp\(\);'
                               then 'LEE EL RELOJ DESPUÉS DEL CANDADO: la espera cuenta contra la tolerancia'
                               else 'SIN lectura del reloj reconocible' end from fn), '(no existe)')
           as encontrado
  union all
  -- Y se lee UNA sola vez: una segunda lectura después del candado volvería a
  -- medir la espera.
  select 2, 'el reloj de la base se lee una sola vez',
         '1 asignación de ahora_de_la_base',
         coalesce((select (select count(*) from regexp_matches(def, 'ahora_de_la_base\s*:=', 'gi'))::text
                          || ' asignación de ahora_de_la_base' from fn), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
