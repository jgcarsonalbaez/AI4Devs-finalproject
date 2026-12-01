-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261129011200_no_reportado.sql
-- HU-07.1 · openspec/specs/no-reportados/spec.md (sección «Datos», tablas
-- `parametro` y `no_reportado`; requisitos «Parámetro vigente», «Un no
-- reportado por asignación y día» y «El no reportado se conserva») y
-- openspec/specs/acceso/spec.md (requisito «Reglas por rol en la base», las
-- dos filas que faltaban).
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- El esperado se copió de la spec, no de la base.
--
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- Lo que no comprueba: que las reglas dejen ver lo que deben con datos, y que
-- los disparadores rechacen lo que deben. Eso se prueba en
-- tests/base/prueba-no-reportado.py. Aquí se comprueba que cada objeto existe
-- y que está hecho como dice la spec.
--
-- De los dos disparadores, aquí se comprueba lo que se puede leer en el cuerpo
-- de su función: que la fecha de vigencia se tome en la zona de la
-- organización y no en la del servidor, y que el control de inmutabilidad
-- nombre las seis columnas que no cambian. Límite declarado, el mismo que la
-- validación de HU-02.1: esto comprueba que la sentencia está escrita, no que
-- el motor se comporte como se espera. Lo segundo lo comprueban los casos P2 y
-- N13 a N16 de tests/base/prueba-no-reportado.py, los dos vistos fallar con un
-- mutante antes de aceptarlos.
--
-- Las expresiones de las reglas se leen con los espacios colapsados: la de
-- `no_reportado_por_rol` lleva un EXISTS y el motor la devuelve en varias
-- líneas, y una fila de esta salida es una línea. Colapsar espacios no cambia
-- la expresión; partir la fila sí esconde la falla.
-- ============================================================
set search_path = pg_catalog;

with
col as (
  select (select c.relname::text from pg_class c where c.oid = a.attrelid) as tabla,
         a.attname, format_type(a.atttypid, a.atttypmod) as tipo, a.attnotnull
  from pg_attribute a
  where a.attrelid in (to_regclass('public.parametro'), to_regclass('public.no_reportado'))
    and a.attnum > 0 and not a.attisdropped
),
con as (
  select conname, pg_get_constraintdef(oid) as definicion
  from pg_constraint
  where conrelid in (to_regclass('public.parametro'), to_regclass('public.no_reportado'))
),
pol as (
  select (select c.relname::text from pg_class c where c.oid = polrelid) as tabla, polname,
         case when polpermissive then 'permisiva' else 'restrictiva' end as clase,
         case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE'
                     when 'd' then 'DELETE' else 'ALL' end as orden,
         (select string_agg(case when r = 0 then 'public' else pg_get_userbyid(r)::text end, ',' order by r)
            from unnest(polroles) r) as roles,
         regexp_replace(pg_get_expr(polqual, polrelid), '\s+', ' ', 'g') as usando,
         coalesce(regexp_replace(pg_get_expr(polwithcheck, polrelid), '\s+', ' ', 'g'), '(nada)') as al_escribir
  from pg_policy
  where polrelid in (to_regclass('public.parametro'), to_regclass('public.no_reportado'))
),
fn as (
  select p.oid::regprocedure::text as firma,
         case p.provolatile when 'i' then 'IMMUTABLE' when 's' then 'STABLE' else 'VOLATILE' end as volatilidad,
         case when p.prosecdef then 'con privilegios de su dueño' else 'con los de quien la llama' end as quien,
         coalesce(array_to_string(p.proconfig, ','), '(sin search_path)') as config,
         case when has_function_privilege('anon', p.oid, 'EXECUTE')
                or has_function_privilege('authenticated', p.oid, 'EXECUTE')
              then 'la ejecutan las personas' else 'no la ejecutan las personas' end as permiso
  from pg_proc p
  where p.oid in (to_regprocedure('public.crear_parametros_de_organizacion()'),
                  to_regprocedure('public.impedir_cambio_de_no_reportado()'))
),
disp as (
  select t.tgname,
         case when (t.tgtype & 2) = 2 then 'BEFORE' else 'AFTER' end || ' ' ||
         array_to_string(array_remove(array[
           case when (t.tgtype & 4) = 4 then 'INSERT' end,
           case when (t.tgtype & 8) = 8 then 'DELETE' end,
           case when (t.tgtype & 16) = 16 then 'UPDATE' end,
           case when (t.tgtype & 32) = 32 then 'TRUNCATE' end], null), ' OR ') ||
         ' · ' || case when (t.tgtype & 1) = 1 then 'FOR EACH ROW' else 'FOR EACH STATEMENT' end ||
         ' · ' || t.tgfoid::regprocedure::text ||
         ' · ' || case when t.tgenabled = 'O' then 'activo' else 'apagado' end as como
  from pg_trigger t
  where t.tgname in ('organizacion_parametros_de_arranque', 'no_reportado_se_conserva',
                     'no_reportado_no_se_vacia')
    and not t.tgisinternal
),
cuerpo as (
  select
    -- La fecha de vigencia se toma en la zona de la organización. Si se tomara
    -- del servidor (`current_date`), una organización de América cambiaría de
    -- día por la tarde. Control F4 del charter: el cálculo va donde es exacto.
    coalesce((select case when p.prosrc ~* 'now\(\) at time zone new\.zona_horaria'
                            and p.prosrc !~* 'current_date'
                          then 'la fecha se toma en la zona de la organización'
                          else 'la fecha NO se toma en la zona de la organización' end
              from pg_proc p where p.oid = to_regprocedure('public.crear_parametros_de_organizacion()')),
             'la función no existe') as fecha,
    -- Las seis columnas que no cambian nunca, nombradas una por una.
    coalesce((select case when (select count(*)
                                  from unnest(array['id', 'organizacion_id', 'asignacion_id', 'fecha',
                                                    'detectado_en', 'minutos_retraso']) as c
                                 where p.prosrc ~* ('new\.' || c || '\s+is distinct from\s+old\.' || c)) = 6
                          then 'las seis columnas que no cambian están nombradas'
                          else 'faltan columnas en el control de inmutabilidad' end
              from pg_proc p where p.oid = to_regprocedure('public.impedir_cambio_de_no_reportado()')),
             'la función no existe') as inmutables
),
priv as (
  select r.rol, t.tabla,
         coalesce((select string_agg(p.priv, ',' order by p.priv)
                   from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                                ('REFERENCES')) p(priv)
                   where to_regclass(t.tabla) is not null
                     and has_table_privilege(r.rol, t.tabla, p.priv)), 'ninguno') as tiene
  from (values ('anon'), ('authenticated'), ('service_role')) r(rol),
       (values ('public.no_reportado'), ('public.parametro')) t(tabla)
),
filas(orden, objeto, esperado, encontrado) as (
  -- 1. public.parametro y sus restricciones (sección «Datos»).
  select 1, 'tabla parametro',
         'clave text NOT NULL · id uuid NOT NULL · organizacion_id uuid NOT NULL · '
         'valor integer NOT NULL · vigente_desde date NOT NULL',
         coalesce((select string_agg(attname || ' ' || tipo || case when attnotnull then ' NOT NULL'
                                                                   else ' ADMITE NULO' end,
                                     ' · ' order by attname) from col where tabla = 'parametro'),
                  '(no existe)')
  union all
  select 2, 'llave primaria de parametro', 'PRIMARY KEY (id)',
         coalesce((select definicion from con where conname = 'parametro_pkey'), '(no existe)')
  union all
  select 3, 'llave foránea de parametro a organizacion',
         'FOREIGN KEY (organizacion_id) REFERENCES public.organizacion(id)',
         coalesce((select definicion from con where conname = 'parametro_organizacion_fkey'), '(no existe)')
  union all
  select 4, 'CHECK de la clave de parametro (una de dos)',
         'CHECK ((clave = ANY (ARRAY[''margen_minutos''::text, ''intervalo_minutos''::text])))',
         coalesce((select definicion from con where conname = 'parametro_clave_check'), '(no existe)')
  union all
  select 5, 'CHECK del margen (mayor que 0)',
         'CHECK (((clave <> ''margen_minutos''::text) OR (valor > 0)))',
         coalesce((select definicion from con where conname = 'parametro_margen_check'), '(no existe)')
  union all
  select 6, 'CHECK del intervalo (5 o más, y múltiplo de 5)',
         'CHECK (((clave <> ''intervalo_minutos''::text) OR ((valor >= 5) AND ((valor % 5) = 0))))',
         coalesce((select definicion from con where conname = 'parametro_intervalo_check'), '(no existe)')
  union all
  -- La fecha de vigencia es un día del calendario, no 'infinity': con un
  -- infinito la regla del parámetro vigente no compara nada real. Ronda 1 del
  -- tramo 6, hallazgo 8 (corrida 1).
  select 7, 'CHECK de la fecha de vigencia del parámetro (finita)',
         'CHECK (isfinite(vigente_desde))',
         coalesce((select definicion from con where conname = 'parametro_vigente_desde_finita_check'),
                  '(no existe)')
  union all
  select 8, 'UNIQUE de parametro (organización, clave y fecha de vigencia)',
         'UNIQUE (organizacion_id, clave, vigente_desde)',
         coalesce((select definicion from con
                   where conname = 'parametro_organizacion_id_clave_vigente_desde_key'), '(no existe)')
  union all
  -- 2. public.no_reportado y sus restricciones.
  select 9, 'tabla no_reportado',
         'asignacion_id uuid NOT NULL · detectado_en timestamp with time zone NOT NULL · '
         'fecha date NOT NULL · id uuid NOT NULL · minutos_retraso integer NOT NULL · '
         'notificado_en timestamp with time zone ADMITE NULO · organizacion_id uuid NOT NULL',
         coalesce((select string_agg(attname || ' ' || tipo || case when attnotnull then ' NOT NULL'
                                                                   else ' ADMITE NULO' end,
                                     ' · ' order by attname) from col where tabla = 'no_reportado'),
                  '(no existe)')
  union all
  select 10, 'llave primaria de no_reportado', 'PRIMARY KEY (id)',
         coalesce((select definicion from con where conname = 'no_reportado_pkey'), '(no existe)')
  union all
  select 11, 'llave foránea de no_reportado a asignacion (compuesta)',
         'FOREIGN KEY (asignacion_id, organizacion_id) REFERENCES public.asignacion(id, organizacion_id)',
         coalesce((select definicion from con where conname = 'no_reportado_asignacion_fkey'), '(no existe)')
  union all
  -- Los tres CHECK de finitud: 'infinity' y '-infinity' son valores del tipo,
  -- no días ni instantes reales. Ronda 1 del tramo 6, hallazgo 8 (corrida 1).
  select 12, 'CHECK de la fecha del no reportado (finita)',
         'CHECK (isfinite(fecha))',
         coalesce((select definicion from con where conname = 'no_reportado_fecha_finita_check'),
                  '(no existe)')
  union all
  select 13, 'CHECK del instante de detección (finito)',
         'CHECK (isfinite(detectado_en))',
         coalesce((select definicion from con where conname = 'no_reportado_detectado_en_finito_check'),
                  '(no existe)')
  union all
  select 14, 'CHECK de la marca de notificado (nula o finita)',
         'CHECK (((notificado_en IS NULL) OR isfinite(notificado_en)))',
         coalesce((select definicion from con where conname = 'no_reportado_notificado_en_finito_check'),
                  '(no existe)')
  union all
  select 15, 'UNIQUE de no_reportado (uno por asignación y día)',
         'UNIQUE (asignacion_id, fecha)',
         coalesce((select definicion from con where conname = 'no_reportado_asignacion_id_fecha_key'),
                  '(no existe)')
  union all
  -- 3. Reglas de la base y separación por organización.
  select 16, 'reglas de parametro activadas y forzadas', 'activadas y forzadas',
         coalesce((select case when relrowsecurity and relforcerowsecurity then 'activadas y forzadas'
                               when relrowsecurity then 'activadas, sin forzar'
                               else 'apagadas' end
                   from pg_class where oid = to_regclass('public.parametro')), '(no existe)')
  union all
  select 17, 'reglas de no_reportado activadas y forzadas', 'activadas y forzadas',
         coalesce((select case when relrowsecurity and relforcerowsecurity then 'activadas y forzadas'
                               when relrowsecurity then 'activadas, sin forzar'
                               else 'apagadas' end
                   from pg_class where oid = to_regclass('public.no_reportado')), '(no existe)')
  union all
  select 18, 'regla restrictiva parametro_separacion',
         'restrictiva · ALL · public · public.es_mi_organizacion(organizacion_id) · '
         'public.es_mi_organizacion(organizacion_id)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where polname = 'parametro_separacion'), '(no existe)')
  union all
  select 19, 'regla restrictiva no_reportado_separacion',
         'restrictiva · ALL · public · public.es_mi_organizacion(organizacion_id) · '
         'public.es_mi_organizacion(organizacion_id)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where polname = 'no_reportado_separacion'), '(no existe)')
  union all
  -- 4. Las dos reglas por rol, solo de lectura («Cambia: nadie»).
  --    parametro: los de su organización, SI ES DIRECCIÓN.
  select 20, 'regla permisiva parametro_por_rol',
         'permisiva · SELECT · authenticated · public.tengo_rol(''direccion''::text) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where polname = 'parametro_por_rol'), '(no existe)')
  union all
  --    no_reportado: la dirección, o quien TIENE EL ROL SUPERVISOR y además es
  --    el supervisor de la asignación. El consultor no aparece a propósito: no
  --    los ve, tampoco los suyos (D-62). Por eso la condición no usa
  --    public.puedo_ver_asignacion, que dice sí también al consultor de la
  --    asignación —al que CONSERVA su rol consultor, desde D-118 (migración
  --    20261201070000_rol_en_la_asignacion); antes lo decía a cualquiera que
  --    figurara en el vínculo, con rol o sin él—. En las dos redacciones la
  --    razón de no usarla es la misma: aquí el consultor no ve nada.
  --    Y el rol se exige además del vínculo: sin eso, quien dejara de ser
  --    supervisor al terminar la asignación seguiría viendo los históricos con
  --    solo rol consultor (ronda 1 del tramo 6, hallazgo 1 de la corrida 2).
  --    Esa misma forma vivía en otros dos sitios hasta D-118, que la cerró.
  select 21, 'regla permisiva no_reportado_por_rol',
         'permisiva · SELECT · authenticated · (public.tengo_rol(''direccion''::text) OR '
         '(public.tengo_rol(''supervisor''::text) AND (EXISTS ( SELECT 1 '
         'FROM public.asignacion a WHERE ((a.id = no_reportado.asignacion_id) AND (a.supervisor_id = '
         '( SELECT auth.uid() AS uid))))))) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where polname = 'no_reportado_por_rol'), '(no existe)')
  union all
  -- Ninguna regla de más: una permisiva de más abre filas que las otras cierran.
  select 22, 'reglas de las dos tablas nuevas (lista cerrada)',
         'no_reportado: no_reportado_por_rol (permisiva) · no_reportado: no_reportado_separacion '
         '(restrictiva) · parametro: parametro_por_rol (permisiva) · parametro: parametro_separacion '
         '(restrictiva)',
         coalesce((select string_agg(tabla || ': ' || polname || ' (' || clase || ')', ' · '
                                     order by tabla, polname) from pol), '(ninguna)')
  union all
  -- 5. Las dos funciones de los disparadores. Ninguna corre con los
  --    privilegios de su dueño: no hacen falta, y así no entran en la lista
  --    cerrada de supabase/comprobaciones/estructura.sql.
  select 23, 'función public.crear_parametros_de_organizacion()',
         'VOLATILE · con los de quien la llama · search_path="" · no la ejecutan las personas',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.crear_parametros_de_organizacion()'), '(no existe)')
  union all
  select 24, 'función public.impedir_cambio_de_no_reportado()',
         'VOLATILE · con los de quien la llama · search_path="" · no la ejecutan las personas',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.impedir_cambio_de_no_reportado()'), '(no existe)')
  union all
  select 25, 'la fecha de vigencia se toma en la zona de la organización, no en la del servidor',
         'la fecha se toma en la zona de la organización',
         (select fecha from cuerpo)
  union all
  select 26, 'el control de inmutabilidad nombra las seis columnas que no cambian',
         'las seis columnas que no cambian están nombradas',
         (select inmutables from cuerpo)
  union all
  -- 6. Los tres disparadores.
  select 27, 'disparador organizacion_parametros_de_arranque',
         'AFTER INSERT · FOR EACH ROW · public.crear_parametros_de_organizacion() · activo',
         coalesce((select como from disp where tgname = 'organizacion_parametros_de_arranque'),
                  '(no existe)')
  union all
  select 28, 'disparador no_reportado_se_conserva',
         'BEFORE DELETE OR UPDATE · FOR EACH ROW · public.impedir_cambio_de_no_reportado() · activo',
         coalesce((select como from disp where tgname = 'no_reportado_se_conserva'), '(no existe)')
  union all
  -- TRUNCATE no dispara el control por fila: por eso hay uno de sentencia.
  select 29, 'disparador no_reportado_no_se_vacia',
         'BEFORE TRUNCATE · FOR EACH STATEMENT · public.impedir_cambio_de_no_reportado() · activo',
         coalesce((select como from disp where tgname = 'no_reportado_no_se_vacia'), '(no existe)')
  union all
  -- 7. Privilegios: las personas leen y no escriben; quien no ha entrado, nada.
  select 30, 'privilegios de authenticated (solo leer)',
         'public.no_reportado: SELECT · public.parametro: SELECT',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv
          where rol = 'authenticated')
  union all
  select 31, 'privilegios de anon (ninguno)',
         'public.no_reportado: ninguno · public.parametro: ninguno',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv where rol = 'anon')
  union all
  -- La credencial del sistema: crea y marca no reportados («los crea el
  -- sistema»), y NO LEE NINGUNA DE LAS DOS TABLAS. NO tiene DELETE ni
  -- TRUNCATE, así que quitar una fila se lo corta el privilegio antes del
  -- disparador.
  --
  -- ⚠️ ESTA FILA ESPERABA `SELECT` EN LAS DOS Y SE PUSO AL DÍA POR D-126
  -- (01/12/2026), que le quitó a la credencial del sistema la lectura de
  -- tablas: los parámetros los lee ahora por
  -- `public.organizaciones_de_la_ejecucion()`, no por `SELECT`. Lo cazó esta
  -- misma validación al correr después de esa migración, que es lo que tenía
  -- que pasar: una validación que afirma el estado viejo FALLA, no calla.
  -- *El valor esperado no se «arregló» para que coincidiera: se cambió porque
  -- lo que debe ser cierto cambió, y queda dicho cuál era antes y por qué.*
  --
  -- ⚠️ EL `SELECT` DE `no_reportado` SE CONSERVA, Y ES UN RESIDUO DECLARADO:
  -- la marca de notificado lo necesita, porque el motor exige `SELECT` de las
  -- columnas del `WHERE` de un `UPDATE`. Medido el 01/12/2026: quitándolo
  -- caen los casos P8 y N13 a N17 de tests/base/prueba-no-reportado.py con
  -- `permission denied`. Se cierra en el tramo 9, cuando esa marca tenga su
  -- propia operación; ahí se van también el `INSERT` —que ya no hace falta,
  -- porque `registrar_no_reportado` es DEFINER— y el `UPDATE`.
  --
  -- ⚠️ Y SE CERRÓ ANTES DEL TRAMO 9, POR D-129 (01/12/2026): la marca tiene su
  -- operación, `marcar_no_reportado_notificado`, y la migración
  -- 20261201231500_marca_de_notificado le quitó a la credencial los TRES
  -- privilegios. Esta fila esperaba `INSERT,SELECT,UPDATE` y se puso al día
  -- por lo mismo que la vez anterior: lo que debe ser cierto cambió. El
  -- `INSERT` dejaba crear un no reportado sin el candado ni la condición 3, y
  -- el `SELECT` leer los de todas las organizaciones (hallazgos 2 y 3 de la
  -- corrida 1, ronda 1 del tramo 8).
  select 32, 'privilegios de service_role (ninguno: crea, lee y marca por operaciones, D-126 y D-129)',
         'public.no_reportado: ninguno · public.parametro: ninguno',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv
          where rol = 'service_role')
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
