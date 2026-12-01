-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201104500_registro_de_no_reportado.sql
-- HU-07.3, tramo 8. Reparto de D-124 visto desde el lado del reporte.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO»
--   Del requisito «Clasificación de no reportados» —el candado compartido y la
--   condición 3 leída con el candado puesto—, del de unicidad y del de
--   protección de la ejecución. No de la base.
--
-- LA FILA 2 ES LA QUE MÁS VALE, Y SE GANÓ MIDIENDO
--   Que la función sea SECURITY DEFINER no es un detalle: como INVOKER no
--   puede leer la asignación ni los avisos, porque la credencial del sistema
--   NO tiene SELECT en esas tablas (medido el 01/12/2026). La función se
--   escribió primero como INVOKER y los siete casos de comportamiento de la
--   prueba con datos cayeron con `permission denied for table asignacion`.
--   Esta fila existe para que ese error no pueda volver en silencio.
--
-- LA FILA 7 ES LA FRONTERA, Y HAY QUE LEERLA JUNTO A LA 2
--   DEFINER aquí es MENOS privilegio, no más: la credencial recibe EXECUTE
--   sobre la operación y sigue sin poder leer esas tablas por su cuenta. La
--   fila 7 fija justamente eso — que no se le haya dado SELECT a cambio—, así
--   que si alguien «arreglara» un permiso dándole lectura a cuatro tablas,
--   esta validación lo diría.
--
-- LO QUE NO COMPRUEBA
--   Que con dos sesiones a la vez el candado de verdad excluya: eso pide
--   concurrencia (tests/base/prueba-candados-concurrencia.py). Ni el cálculo
--   —margen, vigencia, día laborable, minutos—, que vive en
--   lib/no-reportado/regla.ts y se prueba en tests/unit/no-reportado.test.ts.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def, provolatile, prosecdef, proisstrict, proconfig
    from pg_proc
   where oid = to_regprocedure('public.registrar_no_reportado(uuid,date,timestamptz,integer)')
),
filas as (
  select 1 as orden,
         'public.registrar_no_reportado(uuid,date,timestamptz,integer) existe' as objeto,
         'existe' as esperado,
         case when exists (select 1 from fn) then 'existe' else '(no existe)' end as encontrado
  union all
  select 2, 'volatilidad, seguridad y search_path',
         'volatile · security definer · search_path vacío',
         coalesce((select case when provolatile = 'v' then 'volatile'
                               else 'volatilidad ' || provolatile::text end
                          || case when prosecdef then ' · security definer'
                                  else ' · SECURITY INVOKER: no podría leer la asignación ni los avisos' end
                          || case when proconfig @> array['search_path=""'] then ' · search_path vacío'
                                  else ' · search_path ' || coalesce(array_to_string(proconfig, ','), '(sin fijar)') end
                   from fn), '(no existe)')
  union all
  select 3, 'NO es STRICT',
         'no es strict',
         coalesce((select case when proisstrict then 'ES STRICT' else 'no es strict' end from fn), '(no existe)')
  union all
  select 4, 'el cuerpo toma el candado de la asignación en el modo compartido',
         'for no key update',
         coalesce((select case when def ~* 'for no key update' then 'for no key update'
                               when def ~* 'for update' then 'FOR UPDATE: modo equivocado'
                               else 'SIN CANDADO' end from fn), '(no existe)')
  union all
  -- La condición 3 se lee DENTRO de la transacción, con el candado puesto: si
  -- la función no mirara los avisos, un aviso que llegó mientras la llamada
  -- procesaba otras asignaciones no salvaría a nadie del reporte.
  select 5, 'el cuerpo lee los avisos y los no reportados ya con el candado',
         'lee aviso_inicio · lee no_reportado',
         coalesce((select case when def ~ 'aviso_inicio' then 'lee aviso_inicio'
                               else 'NO lee aviso_inicio' end
                          || case when def ~ 'no_reportado n' then ' · lee no_reportado'
                                  else ' · NO lee no_reportado' end
                   from fn), '(no existe)')
  union all
  select 6, 'el cuerpo comprueba el dominio de los tres argumentos',
         'dia · detectado · retraso',
         coalesce((select case when def ~ 'isfinite\(dia\)' then 'dia' else 'SIN dia' end
                          || case when def ~ 'isfinite\(detectado\)' then ' · detectado'
                                  else ' · SIN detectado' end
                          || case when def ~ 'retraso < 0' then ' · retraso'
                                  else ' · SIN retraso' end
                   from fn), '(no existe)')
  union all
  select 7, 'la credencial del sistema NO recibió lectura de las tablas a cambio',
         'sin select en organizacion, asignacion, cliente ni aviso_inicio',
         case when has_table_privilege('service_role', 'public.organizacion', 'select')
                or has_table_privilege('service_role', 'public.asignacion', 'select')
                or has_table_privilege('service_role', 'public.cliente', 'select')
                or has_table_privilege('service_role', 'public.aviso_inicio', 'select')
              then 'TIENE select en alguna: la frontera se movió'
              else 'sin select en organizacion, asignacion, cliente ni aviso_inicio' end
  union all
  select 8, 'solo la credencial del sistema la ejecuta',
         'service_role sí · authenticated no · anon no',
         case when to_regprocedure('public.registrar_no_reportado(uuid,date,timestamptz,integer)') is null
                then '(no existe)'
              else case when has_function_privilege('service_role',
                          'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute')
                          then 'service_role sí' else 'service_role NO' end
                   || case when has_function_privilege('authenticated',
                          'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute')
                          then ' · authenticated SÍ' else ' · authenticated no' end
                   || case when has_function_privilege('anon',
                          'public.registrar_no_reportado(uuid,date,timestamptz,integer)', 'execute')
                          then ' · anon SÍ' else ' · anon no' end
         end
  union all
  select 9, 'la unicidad por asignación y día sigue en la base',
         'existe',
         case when exists (select 1 from pg_constraint
                            where conrelid = to_regclass('public.no_reportado')
                              and conname = 'no_reportado_asignacion_id_fecha_key')
              then 'existe' else '(no existe)' end
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
