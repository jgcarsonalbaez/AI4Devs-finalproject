-- ============================================================
-- VALIDACIÓN 1 A 1, DE SOLO LECTURA — 20261127140000_usuario_rol.sql
-- HU-02.1 · openspec/specs/acceso/spec.md (sección «Datos», tabla
-- usuario_rol; requisitos «Roles» y «Reglas por rol en la base») y
-- openspec/specs/aviso-inicio/spec.md (requisito «La asignación es coherente
-- en la base»: los roles del consultor y del supervisor, con sus candados).
--
-- Una fila por comprobación: objeto · esperado · encontrado · estado.
-- El esperado se copió de la spec, no de la base.
--
-- No cambia nada. Se corre con scripts/base/correr-validaciones.py, que falla
-- si alguna fila no dice OK o si el fichero no devuelve ninguna fila.
--
-- Lo que no comprueba: que las reglas dejen ver lo que deben con datos, y que
-- los disparadores rechacen lo que deben. Eso se prueba en
-- tests/base/prueba-usuario-rol.py. Aquí se comprueba que cada objeto existe
-- y que está hecho como dice la spec.
--
-- De los candados, aquí se comprueba lo que se puede leer en el cuerpo de la
-- función: que se tomen, en orden de identificador cuando son dos, y en el
-- modo que no toca la llave (FOR NO KEY UPDATE). El modo es parte del
-- contrato, no un detalle: con FOR UPDATE dos transacciones que tocaran a las
-- mismas personas se bloqueaban en cruz, porque la llave foránea ya había
-- dejado un FOR KEY SHARE sobre esas filas.
-- Límite declarado: esto comprueba que la sentencia está escrita, no que el
-- motor se comporte como se espera. Eso lo comprueba con dos sesiones de
-- verdad tests/base/prueba-candados-concurrencia.py, que es la prueba que
-- antes faltaba y por cuya falta el defecto del modo pasó inadvertido.
-- ============================================================
set search_path = pg_catalog;

with
col as (
  select a.attname, format_type(a.atttypid, a.atttypmod) as tipo, a.attnotnull
  from pg_attribute a
  where a.attrelid = to_regclass('public.usuario_rol') and a.attnum > 0 and not a.attisdropped
),
con as (
  select conname, pg_get_constraintdef(oid) as definicion
  from pg_constraint where conrelid = to_regclass('public.usuario_rol')
),
pol as (
  select (select c.relname::text from pg_class c where c.oid = polrelid) as tabla, polname,
         case when polpermissive then 'permisiva' else 'restrictiva' end as clase,
         case polcmd when 'r' then 'SELECT' when 'a' then 'INSERT' when 'w' then 'UPDATE'
                     when 'd' then 'DELETE' else 'ALL' end as orden,
         (select string_agg(case when r = 0 then 'public' else pg_get_userbyid(r)::text end, ',' order by r)
            from unnest(polroles) r) as roles,
         pg_get_expr(polqual, polrelid) as usando,
         coalesce(pg_get_expr(polwithcheck, polrelid), '(nada)') as al_escribir
  from pg_policy
  where polrelid in (to_regclass('public.usuario_rol'), to_regclass('public.usuario'),
                     to_regclass('public.cliente'), to_regclass('public.asignacion'),
                     to_regclass('public.aviso_inicio'), to_regclass('public.organizacion'))
),
fn as (
  select p.oid, p.oid::regprocedure::text as firma,
         case p.provolatile when 'i' then 'IMMUTABLE' when 's' then 'STABLE' else 'VOLATILE' end as volatilidad,
         case when p.prosecdef then 'con privilegios de su dueño' else 'con los de quien la llama' end as quien,
         case when p.proisstrict then 'STRICT' else 'no STRICT' end as estricta,
         coalesce(array_to_string(p.proconfig, ','), '(sin search_path)') as config,
         case when has_function_privilege('authenticated', p.oid, 'EXECUTE')
                   and not has_function_privilege('anon', p.oid, 'EXECUTE')
              then 'la ejecuta authenticated y no anon'
              when has_function_privilege('anon', p.oid, 'EXECUTE') then 'la ejecuta también anon'
              else 'no la ejecuta authenticated' end as permiso
  from pg_proc p
  where p.oid in (to_regprocedure('public.tengo_rol(text)'), to_regprocedure('public.supervisa_a(uuid)'),
                  to_regprocedure('public.puedo_ver_asignacion(uuid)'),
                  to_regprocedure('public.puedo_ver_cliente(uuid)'))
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
  where t.tgname in ('asignacion_roles_coherentes', 'usuario_rol_en_uso') and not t.tgisinternal
),
cuerpo as (
  select
    coalesce((select case when p.prosrc ~* 'in \(new\.consultor_id, new\.supervisor_id\)[^;]*order by u\.id[^;]*for no key update'
                     then 'asignacion: los dos candados, en orden de identificador y sin tocar la llave'
                     else 'asignacion: no toma los dos candados en orden de identificador y sin tocar la llave' end
              from pg_proc p where p.oid = to_regprocedure('public.comprobar_roles_de_asignacion()')),
             'asignacion: la función no existe') as asignacion,
    coalesce((select case when p.prosrc ~* 'where u\.id = old\.usuario_id[^;]*for no key update'
                     then 'usuario_rol: el candado del usuario, sin tocar la llave'
                     else 'usuario_rol: no toma el candado del usuario sin tocar la llave' end
              from pg_proc p where p.oid = to_regprocedure('public.impedir_quitar_rol_en_uso()')),
             'usuario_rol: la función no existe') as rol
),
priv as (
  select r.rol, t.tabla,
         coalesce((select string_agg(p.priv, ',' order by p.priv)
                   from (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'), ('TRUNCATE'), ('TRIGGER'),
                                ('REFERENCES')) p(priv)
                   where to_regclass(t.tabla) is not null
                     and has_table_privilege(r.rol, t.tabla, p.priv)), 'ninguno') as tiene
  from (values ('anon'), ('authenticated'), ('service_role')) r(rol),
       (values ('public.usuario'), ('public.usuario_rol'), ('public.cliente'), ('public.asignacion'),
               ('public.aviso_inicio')) t(tabla)
),
filas(orden, objeto, esperado, encontrado) as (
  -- 1. La tabla y sus restricciones (sección «Datos»).
  select 1, 'tabla usuario_rol',
         'organizacion_id uuid NOT NULL · rol text NOT NULL · usuario_id uuid NOT NULL',
         coalesce((select string_agg(attname || ' ' || tipo || case when attnotnull then ' NOT NULL'
                                                                   else ' ADMITE NULO' end,
                                     ' · ' order by attname) from col), '(no existe)')
  union all
  select 2, 'llave primaria de usuario_rol', 'PRIMARY KEY (usuario_id, rol)',
         coalesce((select definicion from con where conname = 'usuario_rol_pkey'), '(no existe)')
  union all
  select 3, 'llave foránea de usuario_rol a usuario',
         'FOREIGN KEY (usuario_id, organizacion_id) REFERENCES public.usuario(id, organizacion_id)',
         coalesce((select definicion from con where conname = 'usuario_rol_usuario_fkey'), '(no existe)')
  union all
  select 4, 'CHECK del rol de usuario_rol',
         'CHECK ((rol = ANY (ARRAY[''consultor''::text, ''supervisor''::text, ''direccion''::text])))',
         coalesce((select definicion from con where conname = 'usuario_rol_rol_check'), '(no existe)')
  union all
  -- 2. Reglas de la base y separación por organización.
  select 5, 'reglas de usuario_rol activadas y forzadas', 'activadas y forzadas',
         coalesce((select case when relrowsecurity and relforcerowsecurity then 'activadas y forzadas'
                               when relrowsecurity then 'activadas, sin forzar'
                               else 'apagadas' end
                   from pg_class where oid = to_regclass('public.usuario_rol')), '(no existe)')
  union all
  select 6, 'regla restrictiva usuario_rol_separacion',
         'restrictiva · ALL · public · public.es_mi_organizacion(organizacion_id) · public.es_mi_organizacion(organizacion_id)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'usuario_rol' and polname = 'usuario_rol_separacion'), '(no existe)')
  union all
  -- 3. Las cinco reglas por rol, solo de lectura («Cambia: nadie»).
  select 7, 'regla permisiva usuario_rol_propio_o_direccion',
         'permisiva · SELECT · authenticated · ((usuario_id = ( SELECT auth.uid() AS uid)) OR public.tengo_rol(''direccion''::text)) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'usuario_rol' and polname = 'usuario_rol_propio_o_direccion'),
                  '(no existe)')
  union all
  select 8, 'regla permisiva usuario_por_rol',
         'permisiva · SELECT · authenticated · (public.supervisa_a(id) OR public.tengo_rol(''direccion''::text)) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'usuario' and polname = 'usuario_por_rol'), '(no existe)')
  union all
  select 9, 'regla permisiva cliente_por_rol',
         'permisiva · SELECT · authenticated · public.puedo_ver_cliente(id) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'cliente' and polname = 'cliente_por_rol'), '(no existe)')
  union all
  -- EL ESPERADO DE ESTA FILA CAMBIÓ CON D-118 (01/12/2026), y hay que decir de
  -- dónde sale el texto nuevo. La condición ya no autoriza por el vínculo
  -- solo: pide el rol de cada lado, y la recrea la migración
  -- 20261201070000_rol_en_la_asignacion. Esta fila se mantiene fijando el
  -- TEXTO COMPLETO, como las otras cuatro de este bloque, y no se estrecha a
  -- propiedades: el caso N16 de tests/base/prueba-validacion-usuario-rol.py es
  -- un desvío que afloja esta regla para que deje ver las de los compañeros, y
  -- lo que lo caza es justo la comparación del texto. Estrecharla habría
  -- movido esa cobertura a otro fichero, que cuesta más de lo que aclara.
  --   CÓMO SE OBTUVO EL ESPERADO, sin copiarlo de la salida de lo que se
  --   valida: el motor reescribe lo que se le da —añade paréntesis en cada
  --   comparación— y con `search_path = pg_catalog`, el de esta validación,
  --   cualifica las funciones con su esquema. Las dos reglas se comprobaron el
  --   01/12/2026 creando una política de la MISMA forma sobre una tabla de
  --   ensayo APARTE, dentro de una transacción deshecha, y leyendo su
  --   rendering. Si algún día el motor normalizara de otro modo, esta fila
  --   diría FALLA: es el aviso correcto, porque significa que el texto ya no es
  --   el que se revisó.
  --   Las propiedades que D-118 exige además —que la forma vieja ya NO esté y
  --   que haya tres roles y dos lados— las fija la validación de su propia
  --   migración, con cuatro filas. Las dos esperan el mismo estado: si
  --   discreparan, una se pondría roja, que es la señal y no el defecto.
  select 10, 'regla permisiva asignacion_por_rol',
         'permisiva · SELECT · authenticated · (public.tengo_rol(''direccion''::text) OR '
         '(public.tengo_rol(''consultor''::text) AND (consultor_id = ( SELECT auth.uid() AS uid))) OR '
         '(public.tengo_rol(''supervisor''::text) AND (supervisor_id = ( SELECT auth.uid() AS uid)))) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'asignacion' and polname = 'asignacion_por_rol'), '(no existe)')
  union all
  select 11, 'regla permisiva aviso_inicio_por_rol',
         'permisiva · SELECT · authenticated · public.puedo_ver_asignacion(asignacion_id) · (nada)',
         coalesce((select clase || ' · ' || orden || ' · ' || roles || ' · ' || usando || ' · ' || al_escribir
                   from pol where tabla = 'aviso_inicio' and polname = 'aviso_inicio_por_rol'), '(no existe)')
  union all
  -- Ninguna regla permisiva de más: una de más abre filas que las de arriba cierran.
  select 12, 'reglas permisivas de las cinco tablas (lista cerrada)',
         'asignacion: asignacion_por_rol · aviso_inicio: aviso_inicio_por_rol · cliente: cliente_por_rol · '
         'organizacion: organizacion_propia · usuario: usuario_por_rol · usuario: usuario_propio · '
         'usuario_rol: usuario_rol_propio_o_direccion',
         coalesce((select string_agg(tabla || ': ' || polname, ' · ' order by tabla, polname)
                   from pol where clase = 'permisiva'), '(ninguna)')
  union all
  -- 4. Las cuatro funciones auxiliares de la lista cerrada de estructura.sql.
  select 13, 'función public.tengo_rol(text)',
         'STABLE · con privilegios de su dueño · no STRICT · search_path="" · la ejecuta authenticated y no anon',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || estricta || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.tengo_rol(text)'), '(no existe)')
  union all
  select 14, 'función public.supervisa_a(uuid)',
         'STABLE · con privilegios de su dueño · no STRICT · search_path="" · la ejecuta authenticated y no anon',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || estricta || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.supervisa_a(uuid)'), '(no existe)')
  union all
  select 15, 'función public.puedo_ver_asignacion(uuid)',
         'STABLE · con privilegios de su dueño · no STRICT · search_path="" · la ejecuta authenticated y no anon',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || estricta || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.puedo_ver_asignacion(uuid)'), '(no existe)')
  union all
  select 16, 'función public.puedo_ver_cliente(uuid)',
         'STABLE · con privilegios de su dueño · no STRICT · search_path="" · la ejecuta authenticated y no anon',
         coalesce((select volatilidad || ' · ' || quien || ' · ' || estricta || ' · ' || config || ' · ' || permiso
                   from fn where firma = 'public.puedo_ver_cliente(uuid)'), '(no existe)')
  union all
  -- 5. Los dos disparadores, en las dos direcciones de la misma regla.
  select 17, 'disparador asignacion_roles_coherentes',
         'AFTER INSERT OR UPDATE · FOR EACH ROW · public.comprobar_roles_de_asignacion() · activo',
         coalesce((select como from disp where tgname = 'asignacion_roles_coherentes'), '(no existe)')
  union all
  select 18, 'disparador usuario_rol_en_uso',
         'BEFORE DELETE OR UPDATE · FOR EACH ROW · public.impedir_quitar_rol_en_uso() · activo',
         coalesce((select como from disp where tgname = 'usuario_rol_en_uso'), '(no existe)')
  union all
  select 19, 'los candados se toman en orden de identificador y sin tocar la llave',
         'asignacion: los dos candados, en orden de identificador y sin tocar la llave · '
         'usuario_rol: el candado del usuario, sin tocar la llave',
         (select asignacion || ' · ' || rol from cuerpo)
  union all
  -- 6. Privilegios: leer, y solo leer.
  select 20, 'privilegios de authenticated (solo leer)',
         'public.asignacion: SELECT · public.aviso_inicio: SELECT · public.cliente: SELECT · '
         'public.usuario: SELECT · public.usuario_rol: SELECT',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv where rol = 'authenticated')
  union all
  select 21, 'privilegios de anon (ninguno)',
         'public.asignacion: ninguno · public.aviso_inicio: ninguno · public.cliente: ninguno · '
         'public.usuario: ninguno · public.usuario_rol: ninguno',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv where rol = 'anon')
  union all
  -- La credencial del sistema conserva lo que tenía, y esta migración no le da
  -- nada: sigue sin poder tocar aviso_inicio (HU-06.CA-13, «por cualquier
  -- vía»), y sobre usuario_rol conserva lo que la plataforma le da por defecto,
  -- igual que sobre usuario, cliente y asignacion. Vive dentro del límite de
  -- confianza —la usan los datos de arranque y la ejecución recurrente—, y la
  -- spec solo singulariza aviso_inicio. Que no pueda leer ni escribir filas de
  -- usuario_rol no lo pide ningún requisito de esta entrega.
  select 22, 'privilegios de service_role (sin tocar aviso_inicio)',
         'public.aviso_inicio: ninguno · public.usuario_rol: REFERENCES,TRIGGER,TRUNCATE',
         (select string_agg(tabla || ': ' || tiene, ' · ' order by tabla) from priv
          where rol = 'service_role' and tabla in ('public.aviso_inicio', 'public.usuario_rol'))
)
select objeto, esperado, encontrado,
       case when esperado = encontrado then 'OK' else 'FALLA' end as estado
from filas order by orden;
