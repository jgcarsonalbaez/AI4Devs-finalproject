-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201161500_lecturas_de_la_ejecucion.sql
-- HU-07.3, tramo 8. Las cinco operaciones de D-126 y el turno del punto 5.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO»
--   De D-126 —la credencial del sistema no lee tablas, lee por operaciones— y
--   de los requisitos «Ejecución recurrente» y «Protección de la ejecución
--   recurrente», punto 5. No de la base.
--
-- LA FILA 13 ES LA QUE DA SENTIDO A TODAS LAS DEMÁS
--   Las cinco operaciones existen para que la credencial del sistema NO tenga
--   lectura de tablas. Si alguien le devolviera el `SELECT` —porque algo
--   «falla» y darle permiso lo arregla—, las operaciones seguirían existiendo
--   y pasando sus comprobaciones, y la frontera habría desaparecido sin que
--   nada lo dijera. Esa fila es la que lo dice.
--
-- POR QUÉ SE COMPRUEBA «NO ES STRICT» EN LAS CUATRO CON ARGUMENTOS
--   Con STRICT, un argumento nulo hace que el motor devuelva nulo SIN ENTRAR
--   en la función, así que el mensaje nuestro no se emite nunca: una lectura
--   sin organización respondería en silencio en vez de detenerse, y quien
--   llama leería ese nulo como «no hay nada». Es la familia de falla que el
--   tramo 2 ya pagó con `STRICT` rompiendo dieciséis casos.
--
-- LO QUE NO COMPRUEBA
--   Que con dos llamadas a la vez el turno de verdad excluya: eso pide
--   concurrencia (tests/base/prueba-candados-concurrencia.py). Ni que las
--   operaciones devuelvan las filas correctas, que es la prueba con datos
--   tests/base/prueba-lecturas-de-la-ejecucion.py. Ni el recorrido ni el
--   cálculo, que viven en lib/ y se prueban en tests/unit/.
-- ============================================================
set search_path = pg_catalog;

with
esperadas(firma, volatilidad, strict_esperado) as (values
  ('public.organizaciones_de_la_ejecucion()',                    's', false),
  ('public.asignaciones_de_la_organizacion(uuid)',               's', false),
  ('public.movimientos_de_la_organizacion(uuid,date,date)',      's', false),
  ('public.tomar_turno_de_la_organizacion(uuid,integer)',        'v', false),
  ('public.soltar_turno_de_la_organizacion(uuid)',               'v', false)
),
-- ⚠️ LA DEFINICIÓN SE SACA POR ESTE `left join`, NO CON UN LITERAL
-- `'…'::regprocedure`. Un literal con ese molde lo resuelve el motor al
-- PLANIFICAR, antes de ejecutar nada, así que un `case` que lo proteja con
-- `to_regprocedure(…) is null` no lo salva: la consulta entera falla con
-- «function … does not exist» y la validación no puede decir «(no existe)»,
-- que es justo lo que tiene que poder decir. Medido el 01/12/2026, corriendo
-- esta validación contra una base donde la migración todavía no se había
-- aplicado. `to_regprocedure` devuelve nulo en vez de fallar, y el `left join`
-- deja las columnas en nulo, que es lo que cada fila sabe leer.
reales as (
  select e.firma, e.volatilidad, e.strict_esperado,
         p.provolatile, p.prosecdef, p.proisstrict, p.proconfig,
         case when p.oid is null then null else pg_get_functiondef(p.oid) end as def
    from esperadas e
    left join pg_proc p on p.oid = to_regprocedure(e.firma)
),
filas as (
  -- 1 a 5: cada operación existe, con su volatilidad, DEFINER y search_path vacío.
  select row_number() over (order by firma) as orden,
         firma || ' — volatilidad, seguridad y search_path' as objeto,
         volatilidad || ' · definer · search_path vacío' as esperado,
         case when provolatile is null then '(no existe)'
              else provolatile::text
                   || case when prosecdef then ' · definer' else ' · INVOKER: no podría leer las tablas' end
                   || case when proconfig @> array['search_path=""'] then ' · search_path vacío'
                           else ' · search_path ' || coalesce(array_to_string(proconfig, ','), '(sin fijar)') end
         end as encontrado
  from reales

  union all
  -- 6 a 9: las cuatro con argumentos NO son STRICT.
  select 5 + row_number() over (order by firma),
         firma || ' — NO es STRICT',
         'no es strict',
         case when proisstrict is null then '(no existe)'
              when proisstrict then 'ES STRICT: un nulo devolvería nulo sin emitir nuestro mensaje'
              else 'no es strict' end
  from reales where firma <> 'public.organizaciones_de_la_ejecucion()'

  union all
  -- 10 a 14: solo la credencial del sistema las ejecuta.
  select 9 + row_number() over (order by firma),
         firma || ' — solo la credencial del sistema la ejecuta',
         'service_role sí · authenticated no · anon no',
         case when to_regprocedure(firma) is null then '(no existe)'
              else case when has_function_privilege('service_role', firma, 'execute')
                        then 'service_role sí' else 'service_role NO' end
                   || case when has_function_privilege('authenticated', firma, 'execute')
                        then ' · authenticated SÍ' else ' · authenticated no' end
                   || case when has_function_privilege('anon', firma, 'execute')
                        then ' · anon SÍ' else ' · anon no' end
         end
  from reales

  union all
  select 15, 'public.turno_de_ejecucion existe, con llave primaria por organización',
         'existe · pkey por organizacion_id',
         case when to_regclass('public.turno_de_ejecucion') is null then '(no existe)'
              else 'existe'
                   || case when exists (
                             select 1 from pg_constraint c
                              where c.conrelid = to_regclass('public.turno_de_ejecucion')
                                and c.contype = 'p'
                                and c.conkey = array[(select a.attnum from pg_attribute a
                                                       where a.attrelid = c.conrelid
                                                         and a.attname = 'organizacion_id')]::int2[])
                           then ' · pkey por organizacion_id'
                           else ' · SIN pkey por organizacion_id: dos filas de la misma organización podrían coexistir y el turno no excluiría nada' end
         end

  union all
  select 16, 'public.turno_de_ejecucion lleva el trato de tabla de negocio',
         'reglas activadas · reglas forzadas · regla restrictiva',
         case when to_regclass('public.turno_de_ejecucion') is null then '(no existe)'
              else case when (select c.relrowsecurity from pg_class c
                               where c.oid = to_regclass('public.turno_de_ejecucion'))
                        then 'reglas activadas' else 'reglas NO activadas' end
                   || case when (select c.relforcerowsecurity from pg_class c
                                  where c.oid = to_regclass('public.turno_de_ejecucion'))
                        then ' · reglas forzadas' else ' · reglas NO forzadas' end
                   || case when exists (select 1 from pg_policy p
                                         where p.polrelid = to_regclass('public.turno_de_ejecucion')
                                           and not p.polpermissive and p.polcmd = '*')
                        then ' · regla restrictiva' else ' · SIN regla restrictiva' end
         end

  union all
  select 17, 'nadie entra a public.turno_de_ejecucion sin pasar por las operaciones',
         'service_role no · authenticated no · anon no',
         case when to_regclass('public.turno_de_ejecucion') is null then '(no existe)'
              else case when has_table_privilege('service_role', 'public.turno_de_ejecucion', 'select')
                        then 'service_role SÍ' else 'service_role no' end
                   || case when has_table_privilege('authenticated', 'public.turno_de_ejecucion', 'select')
                        then ' · authenticated SÍ' else ' · authenticated no' end
                   || case when has_table_privilege('anon', 'public.turno_de_ejecucion', 'select')
                        then ' · anon SÍ' else ' · anon no' end
         end

  union all
  select 18, 'el turno se toma en UNA instrucción (sin ventana entre mirar y quedarse)',
         'resuelve el conflicto en la propia inserción',
         coalesce((select case when r.def is null then '(no existe)'
                               when r.def ~* 'on conflict'
                                 then 'resuelve el conflicto en la propia inserción'
                               else 'NO: separado en leer y escribir, deja la ventana que el punto 5 cierra' end
                     from reales r
                    where r.firma = 'public.tomar_turno_de_la_organizacion(uuid,integer)'),
                  '(no existe)')

  union all
  -- LA FILA QUE DA SENTIDO A TODAS LAS DEMÁS (D-126).
  --
  -- ⚠️ SON CINCO TABLAS Y NO SEIS, Y LA QUE FALTA ESTÁ DICHA: `no_reportado`
  -- tiene su propia fila, la 20. ~~Conservaba el `SELECT` porque la marca de
  -- notificado lo necesitaba hasta tener su operación, en el tramo 9, y la
  -- fila 20 esperaba «lo tiene».~~ **La marca tuvo su operación el mismo
  -- 01/12/2026 (D-129, 20261201231500_marca_de_notificado), y la fila 20
  -- espera ahora «no lo tiene».** Se queda aparte y no se suma a esta porque
  -- cuenta otra historia: la de un residuo declarado que se cerró a propósito.
  -- (Revisión interna de las correcciones del tramo 8, MEDIO-3.)
  select 19, 'LA FRONTERA: la credencial del sistema no lee las tablas de las demás organizaciones',
         'sin select en organizacion, parametro, asignacion, cliente ni aviso_inicio',
         case when has_table_privilege('service_role', 'public.organizacion', 'select')
                or has_table_privilege('service_role', 'public.parametro', 'select')
                or has_table_privilege('service_role', 'public.asignacion', 'select')
                or has_table_privilege('service_role', 'public.cliente', 'select')
                or has_table_privilege('service_role', 'public.aviso_inicio', 'select')
              then 'TIENE select en alguna: la frontera de D-126 se movió'
              else 'sin select en organizacion, parametro, asignacion, cliente ni aviso_inicio' end

  union all
  -- Esta fila esperaba «lo tiene, y es a propósito»: era el residuo de D-126,
  -- que dejaba el `SELECT` de no_reportado hasta que la marca de notificado
  -- tuviera su operación. La tuvo antes de lo previsto, por D-129
  -- (migración 20261201231500_marca_de_notificado, 01/12/2026), y el residuo
  -- se cerró. Una validación es una afirmación sobre la base de ahora.
  select 20, 'EL RESIDUO DE D-126, CERRADO POR D-129: sin select de no_reportado',
         'no lo tiene: marca por marcar_no_reportado_notificado',
         case when has_table_privilege('service_role', 'public.no_reportado', 'select')
              then 'LO TIENE: la credencial del sistema vuelve a leer los no reportados de todas las organizaciones'
              else 'no lo tiene: marca por marcar_no_reportado_notificado' end
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
