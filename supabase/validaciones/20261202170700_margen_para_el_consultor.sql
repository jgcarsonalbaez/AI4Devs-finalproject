-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261202170700_margen_para_el_consultor.sql
-- D-143 y D-146, HU-06.4: la operación que entrega el margen al consultor.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py.
--
-- EL LÍMITE DE MIRAR EL CUERPO: una búsqueda de texto no distingue código de
-- prosa. Que elija bien el margen lo prueban P2 y P3 de
-- tests/base/prueba-margen-vigente.py; aquí se fija cómo está declarada.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select p.*, pg_get_functiondef(p.oid) as def
    from pg_proc p
   where p.oid = to_regprocedure('public.margen_vigente(timestamptz)')
),
filas as (
  select 1 as orden,
         'public.margen_vigente(timestamptz) existe y devuelve un entero' as objeto,
         'integer' as esperado,
         coalesce((select prorettype::regtype::text from fn), '(no existe)') as encontrado
  union all
  select 2, 'hay una sola función con ese nombre', '1',
         (select count(*)::text from pg_proc
           where proname = 'margen_vigente' and pronamespace = 'public'::regnamespace)
  union all
  select 3, 'STABLE, SECURITY DEFINER, no STRICT y con search_path vacío',
         's|true|false|search_path=""',
         coalesce((select provolatile::text || '|' || prosecdef::text || '|' || proisstrict::text
                          || '|' || coalesce(array_to_string(proconfig, ','), 'sin search_path')
                     from fn), '(no existe)')
  union all
  select 4, 'la ejecuta authenticated; no anon ni service_role', 'true|false|false',
         coalesce((select has_function_privilege('authenticated', oid, 'execute')::text || '|'
                          || has_function_privilege('anon', oid, 'execute')::text || '|'
                          || has_function_privilege('service_role', oid, 'execute')::text
                     from fn), '(no existe)')
  union all
  select 5, 'elige el margen con la fecha de la organización en el instante recibido',
         'hoy_de_la_organizacion sale de recibido y acota vigente_desde',
         coalesce((select case when def ~* 'hoy_de_la_organizacion\s*:=\s*\(recibido at time zone zona\)::date;'
                                and def ~* 'vigente_desde\s*<=\s*hoy_de_la_organizacion'
                               then 'hoy_de_la_organizacion sale de recibido y acota vigente_desde'
                               else 'NO se reconoce esa elección' end from fn), '(no existe)')
  union all
  select 6, 'no lee ningún reloj', 'sin reloj',
         coalesce((select case when def ~* '(clock_timestamp|statement_timestamp|now)\s*\(|current_(date|timestamp)'
                               then 'LEE UN RELOJ' else 'sin reloj' end from fn), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
