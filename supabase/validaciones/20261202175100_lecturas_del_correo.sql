-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261202175100_lecturas_del_correo.sql
-- HU-07.4: las dos operaciones por las que la ejecución lee lo que falta
-- notificar. Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py.
-- Que filtren bien lo prueba tests/base/prueba-lecturas-del-correo.py.
-- ============================================================
set search_path = pg_catalog;

with
objetos(orden, firma, devuelve) as (values
  (1, 'public.no_reportados_por_notificar(uuid,timestamptz)',
      'TABLE(no_reportado_id uuid, fecha date, minutos_retraso integer, nombre text, telefono text, alias_del_cliente text, hora_comprometida time without time zone, supervisor_id uuid, supervisor_correo text)'),
  (2, 'public.vencidos_sin_notificar(uuid,timestamptz)', 'integer')
),
fn as (
  select o.*, p.oid, p.provolatile, p.prosecdef, p.proisstrict, p.proconfig
    from objetos o left join pg_proc p on p.oid = to_regprocedure(o.firma)
),
filas as (
  select orden * 10 as orden, firma || ' devuelve exactamente' as objeto, devuelve as esperado,
         coalesce(pg_get_function_result(oid), '(no existe)') as encontrado from fn
  union all
  select orden * 10 + 1, firma || ': STABLE, SECURITY DEFINER, no STRICT y search_path vacío',
         's|true|false|search_path=""',
         coalesce(provolatile::text || '|' || prosecdef::text || '|' || proisstrict::text || '|'
                  || coalesce(array_to_string(proconfig, ','), 'sin search_path'), '(no existe)') from fn
  union all
  select orden * 10 + 2, firma || ': la ejecuta service_role; no anon ni authenticated', 'true|false|false',
         coalesce(has_function_privilege('service_role', oid, 'execute')::text || '|'
                  || has_function_privilege('anon', oid, 'execute')::text || '|'
                  || has_function_privilege('authenticated', oid, 'execute')::text, '(no existe)') from fn
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
