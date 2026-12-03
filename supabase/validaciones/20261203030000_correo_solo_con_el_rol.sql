-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261203030000_correo_solo_con_el_rol.sql
-- D-148: el correo agrupado exige el rol del supervisor, además de que esté
-- activo. Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py.
--
-- Solo lo que esta migración cambió. La firma, las propiedades y los privilegios
-- los valida 20261202175100_lecturas_del_correo.sql.
-- LÍMITE: mira el texto de la función. Que de verdad filtre lo prueban P4 y N14
-- de tests/base/prueba-lecturas-del-correo.py.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def
    from pg_proc
   where oid = to_regprocedure('public.no_reportados_por_notificar(uuid,timestamptz)')
),
filas as (
  select 1 as orden, 'la lectura del correo exige el rol del supervisor' as objeto, 'sí' as esperado,
         coalesce((select case when def ~ 'ur\.usuario_id = s\.id\s+AND ur\.organizacion_id = n\.organizacion_id\s+AND ur\.rol = ''supervisor'''
                               then 'sí' else 'NO' end from fn), '(no existe)') as encontrado
  union all
  select 2, 'y sigue exigiendo que esté activo', 'sí',
         coalesce((select case when def ~ 'AND s\.activo\s' then 'sí' else 'NO' end from fn), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
