-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261202003000_margen_con_el_dia_de_la_organizacion.sql
-- Hallazgo ALTO-1 de la revisión interna del tramo 8 (01/12/2026): el margen
-- vigente se elige con la fecha de hoy de la ORGANIZACIÓN (D-81), no con el
-- día del cliente.
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py.
--
-- QUÉ VALIDA ESTE FICHERO, Y QUÉ NO
--   Solo lo que esta migración cambió. El resto de la operación lo validan
--   20261201093000_registro_de_aviso.sql y 20261201222500_aviso_con_inicio.sql
--   (cuya fila 7 se puso al día con esta corrección).
--
-- ⚠️ EL LÍMITE DE MIRAR EL CUERPO
--   `pg_get_functiondef` devuelve el cuerpo con sus comentarios, así que una
--   búsqueda de texto no distingue código de prosa. Las filas exigen la forma
--   de una ASIGNACIÓN o de una COMPARACIÓN, no un nombre suelto. Que la
--   elección se EJECUTE con la fecha de la organización lo prueban P10, N24 y P11 de
--   tests/base/prueba-registro-de-aviso.py, vistos en rojo contra la función
--   sin corregir y contra el mutante que vuelve a usar `dia`.
-- ============================================================
set search_path = pg_catalog;

with
fn as (
  select pg_get_functiondef(oid) as def
    from pg_proc
   where oid = to_regprocedure('public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)')
),
filas as (
  -- La corrección misma: el margen se filtra con la fecha de la organización,
  -- y la comparación vieja con el día del cliente no sigue ahí.
  select 1 as orden,
         'el margen vigente se elige con la fecha de hoy de la organización' as objeto,
         'vigente_desde <= hoy_de_la_organizacion, y no <= dia' as esperado,
         coalesce((select case when def ~* 'vigente_desde\s*<=\s*hoy_de_la_organizacion'
                                 and def !~* 'vigente_desde\s*<=\s*dia\M'
                               then 'vigente_desde <= hoy_de_la_organizacion, y no <= dia'
                               when def ~* 'vigente_desde\s*<=\s*dia\M'
                               then 'ELIGE EL MARGEN CON EL DÍA DEL CLIENTE (contra D-81)'
                               else 'SIN elección del margen reconocible' end from fn), '(no existe)')
           as encontrado
  union all
  -- Esa fecha sale del instante del toque en la zona de la ORGANIZACIÓN.
  -- Dirección NO ambigua de AT TIME ZONE: de instante a hora local.
  select 2, 'la fecha de hoy de la organización sale del instante en su zona',
         'hoy_de_la_organizacion := (recibido at time zone zona_de_la_organizacion)::date',
         coalesce((select case when def ~* 'hoy_de_la_organizacion\s*:=\s*\(recibido AT TIME ZONE zona_de_la_organizacion\)::date'
                               then 'hoy_de_la_organizacion := (recibido at time zone zona_de_la_organizacion)::date'
                               else 'NO se deriva del instante en la zona de la organización' end from fn), '(no existe)')
  union all
  -- La zona de la organización se lee en la consulta que toma el candado.
  select 3, 'la zona de la organización se lee en la consulta del candado',
         'une public.organizacion por la organización de la asignación',
         coalesce((select case when def ~* 'JOIN public\.organizacion o ON o\.id = a\.organizacion_id'
                                 and def ~* 'o\.zona_horaria'
                               then 'une public.organizacion por la organización de la asignación'
                               else 'NO lee la zona de la organización' end from fn), '(no existe)')
  union all
  -- Y al unir la organización el candado sigue acotado a la asignación: sin
  -- `OF a` también bloquearía la fila de la organización.
  select 4, 'el candado sigue limitado a la asignación aunque la consulta una la organización',
         'for no key update of a',
         coalesce((select case when def ~* 'for no key update of a' then 'for no key update of a'
                               when def ~* 'for no key update' then 'CANDADO SIN ACOTAR: bloquearía la organización'
                               else 'SIN CANDADO' end from fn), '(no existe)')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
