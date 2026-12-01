-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201093000_registro_de_aviso.sql
-- D-124 (01/12/2026). HU-06.3, tramo 8.
--
-- ⚠️ LA FIRMA QUE VALIDA ES LA DE CINCO ARGUMENTOS, Y NO ES UN DESCUIDO.
--   Esta validación nació con la operación de CUATRO argumentos que creó su
--   migración. La migración 20261201222500_aviso_con_inicio la eliminó y creó
--   la de CINCO, agregando `inicio` (D-127 y D-128), así que las trece filas
--   se movieron a la firma viva: una validación es una afirmación sobre la
--   base de AHORA, no el registro de lo que un día se creó. La migración, que
--   sí es registro, no se reescribió — y no podría, porque está empujada.
--   Lo que esta validación comprueba sigue siendo lo de D-124: identidad,
--   rol, organización, candado, no reportado, dominio, SQLSTATE y privilegios.
--   Las comprobaciones que D-127 y D-128 agregaron se validan en su propio
--   fichero, supabase/validaciones/20261201222500_aviso_con_inicio.sql.
--   Es el mismo caso que el 30/11/2026, cuando D-126 quitó un `SELECT` que la
--   validación anterior seguía exigiendo: el texto viejo de un control
--   ejecutable da rojo, y el rojo es correcto hasta que se corrige.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- DE DÓNDE SALE EL «ESPERADO»
--   De D-124 y del requisito «Registrar el aviso», no de la base. La decisión
--   dice qué hace cumplir la operación, y cada una de esas cosas es una fila.
--
-- POR QUÉ ESTA VALIDACIÓN COMPRUEBA EL CUERPO Y NO SOLO LA FIRMA
--   La función es la única vía por la que nace un aviso y es SECURITY DEFINER
--   con un dueño que tiene rolbypassrls, así que sus comprobaciones son la
--   única capa. Una fila que solo dijera «la función existe» pasaría con el
--   cuerpo vacío. Por eso se fija la PRESENCIA de cada comprobación en el
--   cuerpo, no su texto completo: el motor reescribe lo que se le da —quita el
--   esquema, añade paréntesis—, y fijar el texto entero obligaría a copiar el
--   «esperado» de la salida de lo que se valida.
--
-- LAS DOS FILAS QUE MÁS VALEN
--   La 7 y la 8. La 7 fija que el candado está, porque sin él la operación no
--   excluye a la clasificación y la garantía de HU-07.CA-20 se cae en
--   silencio. La 8 fija que la comprobación del no reportado está, porque es
--   lo ÚNICO que conserva esa garantía ahora que D-124 toma el instante antes
--   del candado: si alguien la quitara, nada avisaría.
--
-- LA FILA 3 NO ES ESTÉTICA
--   Que la función NO sea STRICT es un requisito: `minutos_retraso` nulo
--   significa «puntual». Declarada STRICT, la función devolvería nulo sin
--   ejecutar el cuerpo y TODOS los avisos puntuales se perderían sin escribir
--   y sin error. Medido con el mutante M5: tumba 16 de los 23 casos de
--   tests/base/prueba-registro-de-aviso.py.
--
-- LO QUE NO COMPRUEBA
--   Que con dos sesiones a la vez el candado de verdad excluya. Eso pide
--   concurrencia; lo observa tests/base/prueba-candados-concurrencia.py (P2,
--   desde H-5). Aquí se comprueba que el candado esté declarado, que es lo que
--   una lectura puede afirmar.
--   Tampoco comprueba el CÁLCULO —cuál asignación toca, los minutos de
--   retraso—, que por D-124 no vive aquí sino en lib/aviso/regla.ts y se
--   prueba en tests/unit/aviso.test.ts.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def, provolatile, prosecdef, proisstrict, proconfig
    from pg_proc
   where oid = to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)')
),
filas as (
  select 1 as orden,
         'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz) existe' as objeto,
         'existe' as esperado,
         case when exists (select 1 from fn) then 'existe' else '(no existe)' end as encontrado
  union all
  select 2, 'volatilidad, seguridad y search_path',
         'volatile · security definer · search_path vacío',
         coalesce((select case when provolatile = 'v' then 'volatile'
                               else 'volatilidad ' || provolatile::text end
                          || case when prosecdef then ' · security definer'
                                  else ' · security invoker' end
                          || case when proconfig @> array['search_path=""'] then ' · search_path vacío'
                                  else ' · search_path ' || coalesce(array_to_string(proconfig, ','), '(sin fijar)') end
                   from fn), '(no existe)')
  union all
  select 3, 'NO es STRICT (minutos_retraso nulo significa «puntual»)',
         'no es strict',
         coalesce((select case when proisstrict then 'ES STRICT: perdería los avisos puntuales'
                               else 'no es strict' end from fn), '(no existe)')
  union all
  select 4, 'la ejecuta quien tiene sesión y no quien no entró',
         'authenticated sí · anon no',
         case when to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)') is null
                then '(no existe)'
              else case when has_function_privilege('authenticated',
                          'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')
                          then 'authenticated sí' else 'authenticated NO' end
                   || case when has_function_privilege('anon',
                          'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')
                          then ' · anon SÍ' else ' · anon no' end
         end
  union all
  -- La credencial del sistema se salta las reglas, así que su único freno es
  -- el privilegio. Un defecto en la ejecución recurrente no puede crear un
  -- aviso que evite un no reportado.
  select 5, 'la credencial del sistema NO la puede ejecutar',
         'service_role no',
         case when to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)') is null
                then '(no existe)'
              when has_function_privilege('service_role',
                     'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')
                then 'service_role SÍ'
              else 'service_role no' end
  union all
  select 6, 'el cuerpo exige identidad, rol y organización',
         'consultor_id · tengo_rol(consultor) · es_mi_organizacion',
         coalesce((select case when def ~ 'consultor_id' then 'consultor_id' else 'SIN consultor_id' end
                          || case when def ~ 'tengo_rol\(''consultor''' then ' · tengo_rol(consultor)'
                                  else ' · SIN tengo_rol(consultor)' end
                          || case when def ~ 'es_mi_organizacion' then ' · es_mi_organizacion'
                                  else ' · SIN es_mi_organizacion' end
                   from fn), '(no existe)')
  union all
  select 7, 'el cuerpo toma el candado de la asignación en el modo compartido',
         'for no key update',
         coalesce((select case when def ~* 'for no key update' then 'for no key update'
                               when def ~* 'for update' then 'FOR UPDATE: modo equivocado'
                               else 'SIN CANDADO' end from fn), '(no existe)')
  union all
  select 8, 'el cuerpo comprueba el no reportado del día cuando la clasificación dice «puntual»',
         'comprueba no_reportado',
         coalesce((select case when def ~ 'no_reportado' then 'comprueba no_reportado'
                               else 'NO comprueba no_reportado' end from fn), '(no existe)')
  union all
  select 9, 'el cuerpo comprueba el dominio de los tres argumentos que puede rechazar',
         'dia · recibido · retraso',
         coalesce((select case when def ~ 'isfinite\(dia\)' then 'dia' else 'SIN dia' end
                          || case when def ~ 'isfinite\(recibido\)' then ' · recibido'
                                  else ' · SIN recibido' end
                          || case when def ~ 'retraso < 0' then ' · retraso'
                                  else ' · SIN retraso' end
                   from fn), '(no existe)')
  union all
  -- `coalesce` sin esquema es deliberado: es construcción del lenguaje, no
  -- función del catálogo, y con el esquema delante la llamada muere con el
  -- mensaje del motor en vez del nuestro (medido el 01/12/2026). Esta fila
  -- impide que vuelva a entrar.
  --
  -- ⚠️ LÍMITE DE ESTA FILA, y lo aprendió a su costa: `pg_get_functiondef`
  -- devuelve el cuerpo CON SUS COMENTARIOS, así que una búsqueda de texto no
  -- distingue código de prosa. Escrita como `def ~ 'pg_catalog\.coalesce'`
  -- esta fila dio FALLA con las dos llamadas ya corregidas, porque el
  -- comentario que explica el defecto nombra el defecto. Por eso exige la
  -- forma de una LLAMADA —el paréntesis pegado—, que es lo que de verdad
  -- rompe. Sigue sin poder distinguir una llamada de un comentario que
  -- contenga una llamada; eso una lectura de texto no lo puede hacer, y se
  -- dice en vez de aparentar que sí.
  select 10, 'los mensajes propios no llaman al coalesce del catálogo',
         'sin llamada a pg_catalog.coalesce',
         coalesce((select case when def ~ 'pg_catalog\.coalesce\s*\('
                               then 'LLAMA a pg_catalog.coalesce'
                               else 'sin llamada a pg_catalog.coalesce' end from fn), '(no existe)')
  union all
  -- Ninguna persona puede insertar un aviso por fuera de la operación: la
  -- función existe justamente porque authenticated no tiene INSERT y no hay
  -- regla permisiva de INSERT en la tabla.
  select 11, 'nadie con sesión puede insertar en aviso_inicio por fuera',
         'authenticated sin insert · sin regla permisiva de insert',
         case when has_table_privilege('authenticated', 'public.aviso_inicio', 'insert')
                then 'authenticated CON insert' else 'authenticated sin insert' end
         || case when exists (select 1 from pg_policy
                               where polrelid = to_regclass('public.aviso_inicio')
                                 and polpermissive and polcmd in ('a', '*'))
                 then ' · CON regla permisiva de insert'
                 else ' · sin regla permisiva de insert' end
  union all
  -- El servidor distingue esa respuesta por el CÓDIGO, no por el texto del
  -- mensaje: es la única de las siete que decide la base, y atarla al idioma
  -- sería atarla a la redacción. Si el ERRCODE desapareciera, el servidor
  -- respondería «no se pudo» donde debe responder «vuelve a pedirlo».
  select 13, 'el rechazo del «puntual» lleva su SQLSTATE propio',
         'errcode CT001',
         coalesce((select case when def ~ 'ERRCODE\s*=\s*''CT001''' then 'errcode CT001'
                               else 'SIN errcode propio' end from fn), '(no existe)')
  union all
  select 12, 'la regla restrictiva de separación de aviso_inicio sigue puesta',
         'existe · restrictiva · toda orden',
         coalesce((select 'existe'
                          || case when not polpermissive then ' · restrictiva' else ' · PERMISIVA' end
                          || case when polcmd = '*' then ' · toda orden'
                                  else ' · orden ' || polcmd::text end
                   from pg_policy
                  where polrelid = to_regclass('public.aviso_inicio')
                    and polname = 'aviso_inicio_separacion'), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
