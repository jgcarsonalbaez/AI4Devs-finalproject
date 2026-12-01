-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201231500_marca_de_notificado.sql
-- D-129 (01/12/2026). Corrección de los hallazgos 2 y 3 de la corrida 1 y 1 de
-- la corrida 2, ronda 1 de la revisión adversarial del tramo 8.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO»
--   De D-126 —la credencial del sistema no toca tablas, usa operaciones— y de
--   D-129, que le da a la marca de notificado la suya. No de la base.
--
-- LA FILA QUE MÁS VALE ES LA 6
--   Que la credencial del sistema no tenga NINGÚN privilegio sobre
--   public.no_reportado. La operación podría existir y estar bien hecha con
--   el `INSERT` y el `SELECT` todavía puestos, y entonces no cerraría nada.
--
-- ⚠️ EL LÍMITE DE MIRAR EL CUERPO (filas 4 y 5)
--   `pg_get_functiondef` devuelve el cuerpo con sus comentarios, así que una
--   búsqueda de texto no distingue código de prosa. Las filas exigen la forma
--   de la comparación, no solo el nombre de la columna. Que la comprobación
--   se EJECUTE lo prueban N28 y P19 de tests/base/prueba-no-reportado.py.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select p.oid,
         pg_get_functiondef(p.oid) as def,
         p.prosecdef, p.proisstrict, p.provolatile,
         coalesce(array_to_string(p.proconfig, ','), 'sin search_path') as config
    from pg_proc p
   where p.oid = to_regprocedure('public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)')
),
filas(orden, objeto, esperado, encontrado) as (
  select 1, 'existe public.marcar_no_reportado_notificado(uuid, uuid, timestamptz)',
         'existe',
         case when to_regprocedure('public.marcar_no_reportado_notificado(uuid,uuid,timestamptz)') is not null
              then 'existe' else '(no existe)' end
  union all
  select 2, 'SECURITY DEFINER · VOLATILE · no STRICT · search_path vacío',
         'definer · v · no strict · search_path=""',
         coalesce((select case when prosecdef then 'definer' else 'invoker' end || ' · '
                          || provolatile::text || ' · '
                          || case when proisstrict then 'STRICT' else 'no strict' end || ' · '
                          || config
                     from fn), '(no existe)')
  union all
  select 3, 'quién la ejecuta: solo la credencial del sistema',
         'service_role sí · authenticated no · anon no',
         coalesce((select case when has_function_privilege('service_role', oid, 'execute') then 'service_role sí' else 'service_role no' end
                          || ' · ' || case when has_function_privilege('authenticated', oid, 'execute') then 'authenticated sí' else 'authenticated no' end
                          || ' · ' || case when has_function_privilege('anon', oid, 'execute') then 'anon sí' else 'anon no' end
                     from fn), '(no existe)')
  union all
  select 4, 'busca la fila DENTRO de la organización que le dicen (D-125)',
         'filtra por organizacion_id = organizacion',
         coalesce((select case when def ~* 'organizacion_id\s*=\s*organizacion'
                               then 'filtra por organizacion_id = organizacion'
                               else 'NO filtra por la organización' end from fn), '(no existe)')
  union all
  select 5, 'marca solo una fila sin marca (la marca se pone una vez)',
         'actualiza donde notificado_en is null',
         coalesce((select case when def ~* 'notificado_en\s+is\s+null'
                               then 'actualiza donde notificado_en is null'
                               else 'NO exige que la fila esté sin marca' end from fn), '(no existe)')
  union all
  select 6, 'service_role sin ningún privilegio sobre public.no_reportado (D-126, D-129)',
         'ninguno',
         coalesce(nullif(concat_ws(',',
                  case when has_table_privilege('service_role', 'public.no_reportado', 'select')   then 'SELECT' end,
                  case when has_table_privilege('service_role', 'public.no_reportado', 'insert')   then 'INSERT' end,
                  case when has_table_privilege('service_role', 'public.no_reportado', 'update')   then 'UPDATE' end,
                  case when has_table_privilege('service_role', 'public.no_reportado', 'delete')   then 'DELETE' end,
                  case when has_table_privilege('service_role', 'public.no_reportado', 'truncate') then 'TRUNCATE' end),
                  ''), 'ninguno')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
