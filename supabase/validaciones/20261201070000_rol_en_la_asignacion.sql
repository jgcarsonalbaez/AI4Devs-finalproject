-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201070000_rol_en_la_asignacion.sql
-- D-118 · candidato 7 de la ficha de deuda de la revisión interna del paso 7
-- sobre el tramo 5 (30/11/2026). HU-06.3, tramo 8.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO», QUE ES LA PARTE QUE IMPORTA
--   De D-118, no de la base. La decisión dice tres cosas comprobables sin
--   datos: que cada lado del vínculo pide su rol, que la dirección sigue
--   entrando por su rol, y que la forma anterior —el vínculo SIN rol— ya no
--   está en ninguno de los dos objetos. Las filas son esas tres, por objeto.
--
-- POR QUÉ NO SE FIJA EL TEXTO COMPLETO DE LA CONDICIÓN
--   El motor reescribe lo que se le da: añade paréntesis y quita el esquema
--   (`public.tengo_rol('consultor'::text)` se guarda como
--   `tengo_rol('consultor'::text)`). Fijar el texto entero obligaría a copiar
--   el «esperado» DE LA SALIDA de lo que se está validando, que es justo lo
--   que no se hace. En su lugar se fijan propiedades que salen de la decisión:
--   los dos roles del vínculo exigidos, el rol dirección presente, la forma
--   vieja ausente, y DOS CUENTAS —tres llamadas a tengo_rol y dos usos de
--   auth.uid()— que son el número de roles y el número de lados del vínculo
--   que D-118 nombra. Una condición que gane o pierda un rol mueve la cuenta.
--
-- LAS DOS FILAS QUE MÁS VALEN SON LAS DE «LA FORMA VIEJA YA NO ESTÁ»
--   Una fila que solo dijera «exige el rol consultor» pasaría también con una
--   condición que exigiera el rol Y ADEMÁS conservara la rama antigua
--   `auth.uid() IN (consultor_id, supervisor_id)`, que vuelve a abrir el
--   agujero entero. Fijar la ausencia de esa rama es lo que cierra el hueco.
--
-- LO QUE NO COMPRUEBA
--   Que con datos un antiguo supervisor deje de ver lo que supervisó. Eso pide
--   sesiones y filas, y esta validación es de solo lectura: lo prueban N31,
--   P26, N32 y P27 de tests/base/prueba-usuario-rol.py, cada uno con su
--   control —con el rol intacto, el caso se pone verde— para que no pasen por
--   una razón distinta de la que miden.
--   Tampoco comprueba public.supervisa_a(uuid) ni public.puedo_ver_cliente(uuid),
--   que autorizan por el vínculo sin pedir rol: D-118 no los nombra y el paso 4
--   del control G6 manda corrección mínima. Quedan anotados como candidato.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def, provolatile, prosecdef, proconfig
    from pg_proc
   where oid = to_regprocedure('public.puedo_ver_asignacion(uuid)')
),
regla as (
  select pg_get_expr(p.polqual, p.polrelid) as expr, p.polpermissive, p.polcmd
    from pg_policy p
   where p.polrelid = to_regclass('public.asignacion')
     and p.polname = 'asignacion_por_rol'
),
aviso as (
  select pg_get_expr(p.polqual, p.polrelid) as expr
    from pg_policy p
   where p.polrelid = to_regclass('public.aviso_inicio')
     and p.polname = 'aviso_inicio_por_rol'
),
filas as (
  -- ---- public.puedo_ver_asignacion(uuid) ----
  select 1 as orden,
         'public.puedo_ver_asignacion(uuid) existe' as objeto,
         'existe' as esperado,
         case when exists (select 1 from fn) then 'existe' else '(no existe)' end as encontrado
  union all
  select 2, 'public.puedo_ver_asignacion(uuid): volatilidad, seguridad y search_path',
         'stable · security definer · search_path vacío',
         coalesce((select case when provolatile = 's' then 'stable' else 'volatilidad ' || provolatile::text end
                          || case when prosecdef then ' · security definer' else ' · security invoker' end
                          || case when proconfig @> array['search_path=""'] then ' · search_path vacío'
                                  else ' · search_path ' || coalesce(array_to_string(proconfig, ','), '(sin fijar)') end
                   from fn), '(no existe)')
  union all
  select 3, 'public.puedo_ver_asignacion(uuid): la ejecuta quien entró y no quien no entró',
         'authenticated sí · anon no',
         case when to_regprocedure('public.puedo_ver_asignacion(uuid)') is null then '(no existe)'
              else case when has_function_privilege('authenticated', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE')
                        then 'authenticated sí' else 'authenticated NO' end
                   || case when has_function_privilege('anon', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE')
                        then ' · anon SÍ' else ' · anon no' end
         end
  union all
  select 4, 'public.puedo_ver_asignacion(uuid): exige el rol de cada lado del vínculo y el de dirección',
         'consultor sí · supervisor sí · direccion sí',
         coalesce((select case when def ~ 'tengo_rol\(''consultor''' then 'consultor sí' else 'consultor NO' end
                          || case when def ~ 'tengo_rol\(''supervisor''' then ' · supervisor sí' else ' · supervisor NO' end
                          || case when def ~ 'tengo_rol\(''direccion''' then ' · direccion sí' else ' · direccion NO' end
                   from fn), '(no existe)')
  union all
  select 5, 'public.puedo_ver_asignacion(uuid): la forma vieja —vínculo sin rol— ya no está',
         'ya no está',
         coalesce((select case when def ~ 'IN \(a\.consultor_id, a\.supervisor_id\)'
                            then 'SIGUE ESTANDO' else 'ya no está' end from fn), '(no existe)')
  union all
  select 6, 'public.puedo_ver_asignacion(uuid): tres roles y dos lados del vínculo',
         '3 tengo_rol · 2 auth.uid()',
         coalesce((select (select count(*) from regexp_matches(def, 'tengo_rol\(', 'g'))::text || ' tengo_rol · '
                          || (select count(*) from regexp_matches(def, 'auth\.uid\(\)', 'g'))::text || ' auth.uid()'
                   from fn), '(no existe)')
  union all
  -- ---- la regla asignacion_por_rol ----
  select 7, 'regla asignacion_por_rol sobre public.asignacion: existe, permisiva y solo de lectura',
         'existe · permisiva · solo lectura',
         coalesce((select 'existe'
                          || case when polpermissive then ' · permisiva' else ' · RESTRICTIVA' end
                          || case when polcmd = 'r' then ' · solo lectura' else ' · orden ' || polcmd::text end
                   from regla), '(no existe)')
  union all
  select 8, 'regla asignacion_por_rol: exige el rol de cada lado del vínculo y el de dirección',
         'consultor sí · supervisor sí · direccion sí',
         coalesce((select case when expr ~ 'tengo_rol\(''consultor''' then 'consultor sí' else 'consultor NO' end
                          || case when expr ~ 'tengo_rol\(''supervisor''' then ' · supervisor sí' else ' · supervisor NO' end
                          || case when expr ~ 'tengo_rol\(''direccion''' then ' · direccion sí' else ' · direccion NO' end
                   from regla), '(no existe)')
  union all
  select 9, 'regla asignacion_por_rol: la forma vieja —vínculo sin rol— ya no está',
         'ya no está',
         coalesce((select case when expr ~ 'IN \(consultor_id, supervisor_id\)'
                            then 'SIGUE ESTANDO' else 'ya no está' end from regla), '(no existe)')
  union all
  select 10, 'regla asignacion_por_rol: tres roles y dos lados del vínculo',
         '3 tengo_rol · 2 auth.uid()',
         coalesce((select (select count(*) from regexp_matches(expr, 'tengo_rol\(', 'g'))::text || ' tengo_rol · '
                          || (select count(*) from regexp_matches(expr, 'auth\.uid\(\)', 'g'))::text || ' auth.uid()'
                   from regla), '(no existe)')
  union all
  -- ---- lo que NO se tocó, y que por eso hay que comprobar que sigue ahí ----
  -- La regla del aviso delega en la función: es la razón por la que esta
  -- migración no la recrea. Si dejara de delegar, el endurecimiento de D-118
  -- no llegaría al aviso y nada más lo diría.
  select 11, 'regla aviso_inicio_por_rol sigue delegando en puedo_ver_asignacion',
         'delega',
         coalesce((select case when expr ~ 'puedo_ver_asignacion\(asignacion_id\)'
                            then 'delega' else 'NO delega: ' || expr end from aviso), '(no existe)')
  union all
  -- La restrictiva de separación por organización manda por encima de la
  -- permisiva. Recrear la permisiva no la toca; comprobarlo es barato y su
  -- ausencia sería grave.
  select 12, 'regla restrictiva asignacion_separacion sigue puesta',
         'existe · restrictiva · toda orden',
         coalesce((select 'existe'
                          || case when not polpermissive then ' · restrictiva' else ' · PERMISIVA' end
                          || case when polcmd = '*' then ' · toda orden' else ' · orden ' || polcmd::text end
                   from pg_policy
                  where polrelid = to_regclass('public.asignacion')
                    and polname = 'asignacion_separacion'), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
