-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261201222500_aviso_con_inicio.sql
-- D-127 y D-128 (01/12/2026). Corrección del hallazgo 1 (CRÍTICO) de la
-- ronda 1 de la revisión adversarial del tramo 8, corrida 1.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- QUÉ VALIDA ESTE FICHERO, Y QUÉ NO
--   Solo lo que D-127 y D-128 agregaron: que la operación no se crea nada de
--   lo que le mandan sobre la hora, el día y la clasificación. Lo que ya
--   comprobaba D-124 —identidad, rol, organización, candado, no reportado,
--   dominio, SQLSTATE y privilegios— se valida en
--   supabase/validaciones/20261201093000_registro_de_aviso.sql, que se movió
--   a esta misma firma de cinco argumentos.
--
-- DE DÓNDE SALE EL «ESPERADO»
--   De las dos decisiones, no de la base. Cada cosa que la operación tiene
--   que dejar de creer es una fila.
--
-- LA FILA QUE MÁS VALE ES LA 1, Y ES LA MENOS OBVIA
--   Que la versión de CUATRO argumentos no exista. Mientras existiera, todo
--   lo demás sería decorativo: quien llama elige la sobrecarga, así que un
--   consultor podría pedir la vieja y saltarse las cuatro comprobaciones de
--   golpe. Una validación que solo mirara la función nueva daría OK con el
--   agujero abierto de par en par.
--
-- POR QUÉ ESTAS FILAS MIRAN EL CUERPO
--   La operación es SECURITY DEFINER con un dueño que tiene rolbypassrls, así
--   que sus comprobaciones son la única capa. Una fila que dijera «la función
--   existe» pasaría con el cuerpo vacío. Se fija la PRESENCIA de cada
--   comprobación, no su texto completo: el motor reescribe lo que se le da.
--
-- ⚠️ EL LÍMITE DE MIRAR EL CUERPO, DICHO Y NO DISIMULADO
--   `pg_get_functiondef` devuelve el cuerpo CON SUS COMENTARIOS, así que una
--   búsqueda de texto no distingue código de prosa: un comentario que nombre
--   `clock_timestamp` haría pasar la fila 2 con la comparación quitada. Es el
--   mismo límite que ya se aprendió en la fila 10 de la validación hermana.
--   Donde se puede, la fila exige la forma de una LLAMADA o de una
--   COMPARACIÓN —no solo el nombre—, que es lo que de verdad actúa. Lo que una
--   lectura de texto no puede hacer es demostrar que la comprobación se
--   EJECUTA: eso lo hacen N15 a N18 de tests/base/prueba-registro-de-aviso.py,
--   que se vieron en rojo contra la función sin corregir.
--
-- LO QUE NO COMPRUEBA
--   La tolerancia de cinco minutos en sí: que el valor sea cinco y no otro es
--   una elección declarada en la migración, no una propiedad que una lectura
--   pueda juzgar. Lo que esta validación fija es que la comparación con el
--   reloj EXISTA.
--   Tampoco el residuo declarado: la hora que no existe el día del salto de
--   primavera. Las zonas de esta entrega no tienen cambio de hora, así que no
--   hay nada que leer en la base; vive en «Riesgos aceptados» del spec.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def
    from pg_proc
   where oid = to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)')
),
filas as (
  -- La más importante: la sobrecarga vieja no puede seguir ahí.
  select 1 as orden,
         'la operación de CUATRO argumentos ya no existe' as objeto,
         'no existe' as esperado,
         case when to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer)') is null
                then 'no existe'
              else 'EXISTE: quien llama puede elegirla y saltarse las comprobaciones' end as encontrado
  union all
  select 2, 'la de CINCO argumentos existe, con `inicio` al final',
         'existe',
         case when exists (select 1 from fn) then 'existe' else '(no existe)' end
  union all
  -- El instante del toque se compara con el reloj de la base. `clock_timestamp`
  -- y no `now()`: `now()` es el instante en que empezó la transacción, el
  -- mismo para toda ella, así que compararlo consigo mismo no comprobaría
  -- nada. La fila exige la forma de una LLAMADA, no el nombre suelto.
  select 3, 'el cuerpo compara el instante recibido con el reloj de la base',
         'llama a clock_timestamp()',
         coalesce((select case when def ~ 'clock_timestamp\s*\(' then 'llama a clock_timestamp()'
                               when def ~* 'clock_timestamp' then 'NOMBRA clock_timestamp sin llamarlo'
                               else 'SIN comparación con el reloj' end from fn), '(no existe)')
  union all
  -- Y la comparación tiene que ser por los DOS lados: solo con el límite
  -- inferior, un instante del futuro pasaría, que es el ataque del día de
  -- mañana. Se exige que la tolerancia se use sumando y restando.
  select 4, 'la comparación del instante acota por arriba y por abajo',
         'tolerancia restada y sumada',
         coalesce((select case when def ~ '-\s*tolerancia' and def ~ '\+\s*tolerancia'
                               then 'tolerancia restada y sumada'
                               when def ~ 'tolerancia' then 'TOLERANCIA usada por un solo lado'
                               else 'SIN tolerancia' end from fn), '(no existe)')
  union all
  -- El día se deriva del instante en la zona del cliente. Dirección NO
  -- ambigua de AT TIME ZONE: de instante a hora local.
  select 5, 'el cuerpo deriva el día del instante en la zona del cliente',
         'compara dia con (recibido at time zone zona)::date',
         coalesce((select case when def ~* 'dia\s*<>\s*\(recibido AT TIME ZONE zona\)::date'
                               then 'compara dia con (recibido at time zone zona)::date'
                               when def ~* 'at time zone' then 'USA at time zone, pero no para comparar el día'
                               else 'SIN comprobación del día' end from fn), '(no existe)')
  union all
  -- El inicio comprometido que manda el servidor se comprueba por ida y
  -- vuelta: leído como hora local tiene que dar el día del aviso y la hora de
  -- inicio de la asignación. Sin esto, mover el inicio fabrica otra
  -- clasificación.
  select 6, 'el cuerpo comprueba el inicio comprometido contra el día y la hora de inicio',
         'compara date y time del inicio en hora local',
         coalesce((select case when def ~* 'local_del_inicio::date\s*<>\s*dia'
                                 and def ~* 'local_del_inicio::time\s*<>\s*hora_del_inicio'
                               then 'compara date y time del inicio en hora local'
                               when def ~* 'local_del_inicio' then 'LEE el inicio en hora local sin comparar las dos partes'
                               else 'SIN comprobación del inicio' end from fn), '(no existe)')
  union all
  -- El margen sale de `parametro`, con la regla del vigente: el mayor
  -- `vigente_desde` que no pase de la fecha de hoy de la ORGANIZACIÓN. Sin el
  -- orden, la fila elegida es cualquiera.
  -- *Decía `vigente_desde <= dia` —el día del CLIENTE—, que contradecía D-81.
  -- Lo corrigió 20261202003000_margen_con_el_dia_de_la_organizacion (ALTO-1 de
  -- la revisión interna del tramo 8, 01/12/2026), y esta fila se puso al día
  -- con ella: valida la función VIVA, no la de esta migración.*
  select 7, 'el cuerpo lee el margen vigente de parametro, con su orden',
         'margen_minutos · vigente_desde <= hoy_de_la_organizacion · orden descendente',
         coalesce((select case when def ~ 'margen_minutos' then 'margen_minutos' else 'SIN margen_minutos' end
                          || case when def ~* 'vigente_desde\s*<=\s*hoy_de_la_organizacion'
                                  then ' · vigente_desde <= hoy_de_la_organizacion'
                                  else ' · SIN vigente_desde <= hoy_de_la_organizacion' end
                          || case when def ~* 'order by\s+p\.vigente_desde\s+desc' then ' · orden descendente'
                                  else ' · SIN orden descendente' end
                   from fn), '(no existe)')
  union all
  -- Si no hay margen vigente la operación SE DETIENE. No supone uno: suponerlo
  -- sería decidir la clasificación con un dato que no tenemos. Es el modo de
  -- fallo nuevo que la migración declara.
  select 8, 'sin margen vigente la operación se detiene, no supone uno',
         'se detiene si el margen es nulo',
         coalesce((select case when def ~* 'IF margen IS NULL THEN' then 'se detiene si el margen es nulo'
                               else 'NO se detiene: podría suponer un margen' end from fn), '(no existe)')
  union all
  -- La clasificación recibida se compara con la que dan el inicio y el margen.
  -- `IS DISTINCT FROM` y no `<>`: con `<>` un nulo —que es «puntual», el caso
  -- normal— daría nulo en vez de falso y la comparación no rechazaría nada.
  -- Esta fila es la que impide que vuelva el defecto exacto que N17 cazó.
  select 9, 'el cuerpo compara la clasificación recibida con la calculada',
         'retraso is distinct from esperado',
         coalesce((select case when def ~* 'retraso\s+IS DISTINCT FROM\s+esperado'
                               then 'retraso is distinct from esperado'
                               when def ~* 'retraso\s*<>\s*esperado'
                               then 'USA <>: un «puntual» nulo no se rechazaría'
                               else 'SIN comparación de la clasificación' end from fn), '(no existe)')
  union all
  -- El umbral de «puntual» es hasta el vencimiento INCLUSIVE, igual que
  -- `clasificar`. Con `<` en vez de `<=`, el aviso del instante exacto del
  -- vencimiento se clasificaría tarde y la base rechazaría al servidor.
  select 10, 'el umbral de «puntual» incluye el instante del vencimiento',
         'recibido <= inicio + margen',
         coalesce((select case when def ~* 'recibido\s*<=\s*inicio\s*\+' then 'recibido <= inicio + margen'
                               when def ~* 'recibido\s*<\s*inicio\s*\+'
                               then 'USA <: el instante exacto del vencimiento saldría tarde'
                               else 'SIN umbral' end from fn), '(no existe)')
  union all
  -- Los minutos se cuentan desde el INICIO COMPROMETIDO, no desde el
  -- vencimiento. Es el error que la medición del 01/12 corrigió —declaramos
  -- 120 donde el requisito dice 150— y aquí queda fijado contra el motor.
  select 11, 'los minutos se cuentan desde el inicio comprometido',
         'piso de (recibido - inicio) en minutos',
         coalesce((select case when def ~* 'floor\s*\(\s*extract\(epoch FROM \(recibido - inicio\)\)\s*/\s*60'
                               then 'piso de (recibido - inicio) en minutos'
                               else 'NO cuenta desde el inicio comprometido' end from fn), '(no existe)')
  union all
  -- Las dos comprobaciones nuevas van DESPUÉS de la de identidad, para que
  -- quien pregunta por una asignación ajena reciba el mensaje uniforme y no
  -- pueda distinguir «no es tuya» de «la hora está mal». La fila mira el
  -- ORDEN en el cuerpo, que es lo que una lectura sí puede afirmar.
  -- *Corregida el 01/12/2026 (20261202013000, hallazgo 2 —ALTO— de la ronda 2
  -- de Thibaut del tramo 8):* miraba la posición de `clock_timestamp()`, que
  -- era la de la comparación mientras las dos iban juntas. Desde esa migración
  -- el reloj se LEE al entrar, antes del candado, y se COMPARA después de la
  -- identidad; lo que delataría la asignación ajena es la comparación, así que
  -- la fila mira la comparación.
  select 12, 'el mensaje uniforme de «no existe o no es suya» va antes de las comprobaciones nuevas',
         'identidad primero',
         coalesce((select case when strpos(def, 'no existe o no es suya')
                                    < strpos(def, 'recibido < ahora_de_la_base')
                               then 'identidad primero'
                               else 'LAS COMPROBACIONES NUEVAS VAN ANTES: delatarían la asignación ajena' end
                   from fn), '(no existe)')
  union all
  -- La zona y la hora de inicio salen de la MISMA consulta que toma el
  -- candado, y el candado se limita a la asignación. Sin `OF a` caería también
  -- sobre public.cliente, que esta operación no tiene por qué bloquear.
  select 13, 'el candado se limita a la asignación aunque la consulta una al cliente',
         'for no key update of a',
         coalesce((select case when def ~* 'for no key update of a' then 'for no key update of a'
                               when def ~* 'for no key update' then 'CANDADO SIN ACOTAR: bloquearía también al cliente'
                               else 'SIN CANDADO' end from fn), '(no existe)')
)
-- `orden` ordena pero NO sale: el corredor espera cuatro columnas —objeto,
-- esperado, encontrado, estado— y con cinco declara todas las filas mal
-- formadas, aunque cada una diga OK. Medido el 01/12/2026: las trece pasaban
-- y las trece se reportaron como falla.
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
