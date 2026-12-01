-- ============================================================
-- MIGRACIÓN 20261201070000_rol_en_la_asignacion — HU-06.3 (tramo 8), ajuste D-118
-- Origen: D-118 (30/11/2026), que responde el candidato 7 de la ficha de deuda
-- de la revisión interna del paso 7 sobre el tramo 5
-- (docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261130-v3.md);
-- openspec/specs/acceso/spec.md, requisito «Reglas por rol en la base» (D-62).
-- Parte de openspec/plantillas/migracion-controlada.sql: cada objeto en su
-- bloque, con mensajes nuestros de éxito y de error.
-- Validación 1 a 1: supabase/validaciones/20261201070000_rol_en_la_asignacion.sql.
-- Pruebas con datos: tests/base/prueba-usuario-rol.py (N31, P26, N32, P27).
--
-- QUÉ CAMBIA, Y NADA MÁS
--   En las DOS condiciones que D-118 nombra, el ROL se exige además del
--   vínculo. Antes las dos decían `auth.uid() IN (consultor_id, supervisor_id)`
--   sin pedir ningún rol de aplicación; ahora cada lado del vínculo pide el
--   suyo:
--     1. public.puedo_ver_asignacion(uuid) — recreada.
--     2. La regla permisiva asignacion_por_rol sobre public.asignacion —
--        recreada.
--   La dirección no cambia: sigue viendo las asignaciones de su organización,
--   y la regla restrictiva de separación por organización sigue mandando por
--   encima de las dos.
--
-- POR QUÉ UNA MIGRACIÓN NUEVA Y NO UNA EDICIÓN
--   Los dos objetos nacieron en 20261127140000_usuario_rol (HU-02.1), que ya
--   está unida a la rama de la entrega. Una migración unida no se edita
--   (CLAUDE.md, sección 7): los objetos son recreables, así que se recrean
--   aquí.
--
-- QUÉ NO HACE FALTA RECREAR, Y POR QUÉ SE DICE
--   La regla aviso_inicio_por_rol es `public.puedo_ver_asignacion(asignacion_id)`.
--   Al reemplazar el CUERPO de la función, esa regla pasa a exigir el rol sin
--   tocarla: no se recrea, y no es un olvido. Lo comprueban N31 y N32, que
--   miran la asignación Y el aviso.
--
-- EL AGUJERO QUE CIERRA, MEDIDO Y NO SUPUESTO
--   El candado de HU-02.1 (public.impedir_quitar_rol_en_uso) solo impide quitar
--   el rol MIENTRAS la asignación no haya terminado. Al terminar, el rol se
--   puede quitar y el vínculo histórico queda en la fila, así que quien quedara
--   solo con rol consultor seguía viendo lo que supervisó. Es la misma forma
--   que la ronda 1 del tramo 6 cazó en no_reportado_por_rol y que allí se
--   corrigió exigiendo el rol en la propia regla; dejarla en pie aquí era
--   tener dos criterios distintos sobre el mismo dato.
--
-- CÓMO SE ARGUMENTA QUE LA CONDICIÓN ES EXACTA, y no por el orden
--   `public.tengo_rol('supervisor') AND a.supervisor_id = (SELECT auth.uid())`
--   da un solo valor para un estado dado, porque las dos entradas son dato
--   duro: la fila de usuario_rol existe o no existe, y la columna de la
--   asignación tiene el valor que tiene. PostgreSQL no garantiza en qué ORDEN
--   evalúa los operandos de un AND, y eso no hace falta para nada: lo que hace
--   correcta la condición es que `FALSE AND …` es FALSE, sea cual sea el otro
--   lado y se evalúe cuando se evalúe. Lo mismo vale para la guarda del
--   argumento nulo: `NULL IS NOT NULL` es FALSE, y `FALSE AND …` es FALSE, así
--   que una pregunta sin sujeto se responde «no» aunque quien pregunte sea la
--   dirección (caso N7b de tests/base/prueba-usuario-rol.py).
--
-- LÍMITES DECLARADOS
--   - Esta migración NO toca public.supervisa_a(uuid) ni
--     public.puedo_ver_cliente(uuid), que autorizan por el vínculo sin pedir
--     rol igual que las dos de aquí (20261127140000_usuario_rol.sql, bloques 3
--     y 5). D-118 nombra dos objetos y se corrigen esos dos: el paso 4 del
--     control G6 manda corrección mínima, y ampliarla sería decidir por la
--     Dirección en vez de preguntarle. Los dos quedan anotados como candidato
--     para su decisión.
--   - Que un rol quitado deje de dar acceso lo prueban N31 y N32 con su
--     control (P26 y P27). Que NADIE pueda quitarse un rol para ganar acceso
--     no es cosa de esta regla: «Cambia: nadie» en usuario_rol lo corta el
--     privilegio, y eso ya lo fija la matriz de HU-02.4.
-- ============================================================


-- ------------------------------------------------------------
-- 1. public.puedo_ver_asignacion(uuid) — recreable. Sí si quien consulta es
--    su consultor CON el rol consultor, su supervisor CON el rol supervisor,
--    o tiene el rol dirección. La organización la sigue exigiendo la regla
--    restrictiva de separación, que se suma a esta: la dirección ve «todas las
--    de su organización», no más.
--    Sigue siendo SECURITY DEFINER y STABLE, como nació: lee public.asignacion
--    con los privilegios de su dueño porque las reglas que la llaman no pueden
--    depender de que quien consulta pueda leer esa tabla.
-- ------------------------------------------------------------
DO $bloque$
BEGIN
  BEGIN
    CREATE OR REPLACE FUNCTION public.puedo_ver_asignacion(asignacion uuid)
      RETURNS boolean
      LANGUAGE sql
      STABLE
      SECURITY DEFINER
      SET search_path = ''
    AS $fn$
      -- Sin asignación por la que preguntar la respuesta es «no», aunque quien
      -- pregunte sea la dirección: una función de autorización no puede decir
      -- «sí» a una pregunta sin sujeto, y `FALSE AND …` es FALSE.
      SELECT puedo_ver_asignacion.asignacion IS NOT NULL
         AND (public.tengo_rol('direccion')
          OR EXISTS (SELECT 1
                       FROM public.asignacion a
                      WHERE a.id = puedo_ver_asignacion.asignacion
                        AND ((public.tengo_rol('consultor')
                              AND a.consultor_id = (SELECT auth.uid()))
                          OR (public.tengo_rol('supervisor')
                              AND a.supervisor_id = (SELECT auth.uid())))));
    $fn$;
    REVOKE ALL ON FUNCTION public.puedo_ver_asignacion(uuid) FROM PUBLIC, anon;
    GRANT EXECUTE ON FUNCTION public.puedo_ver_asignacion(uuid) TO authenticated;
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo recrear public.puedo_ver_asignacion(uuid); quedó como estaba. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  -- El post-chequeo no se conforma con que la función exista: la de antes
  -- también existía. Comprueba que su cuerpo pide los DOS roles del vínculo,
  -- que es lo que esta migración vino a cambiar.
  IF to_regprocedure('public.puedo_ver_asignacion(uuid)') IS NOT NULL
     AND has_function_privilege('authenticated', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE')
     AND NOT has_function_privilege('anon', 'public.puedo_ver_asignacion(uuid)', 'EXECUTE')
     AND pg_get_functiondef('public.puedo_ver_asignacion(uuid)'::regprocedure) ~ 'tengo_rol\(''consultor'''
     AND pg_get_functiondef('public.puedo_ver_asignacion(uuid)'::regprocedure) ~ 'tengo_rol\(''supervisor''' THEN
    RAISE NOTICE 'OK: función public.puedo_ver_asignacion(uuid) recreada exitosamente, exigiendo el rol de cada lado del vínculo, y solo la ejecuta quien tiene sesión.';
  ELSE
    RAISE EXCEPTION 'ERROR: public.puedo_ver_asignacion(uuid) no existe, no exige el rol consultor y el rol supervisor, o la puede ejecutar quien no ha entrado.';
  END IF;
END
$bloque$;


-- ------------------------------------------------------------
-- 2. La regla permisiva asignacion_por_rol — recreable. Se elimina y se crea
--    en el MISMO bloque, para que no exista el estado «borrada y sin
--    recrear», en el que la asignación dejaría de verse para todos salvo la
--    dirección.
--    Sigue siendo PERMISSIVE y solo de lectura: «Cambia: nadie» en esta
--    entrega.
-- ------------------------------------------------------------
DO $bloque$
DECLARE
  condicion constant text :=
    'public.tengo_rol(''direccion''::text) '
    'OR (public.tengo_rol(''consultor''::text) AND consultor_id = ( SELECT auth.uid() AS uid)) '
    'OR (public.tengo_rol(''supervisor''::text) AND supervisor_id = ( SELECT auth.uid() AS uid))';
BEGIN
  BEGIN
    IF EXISTS (SELECT 1 FROM pg_policy
               WHERE polrelid = 'public.asignacion'::regclass AND polname = 'asignacion_por_rol') THEN
      DROP POLICY asignacion_por_rol ON public.asignacion;
    END IF;
    EXECUTE format('CREATE POLICY asignacion_por_rol ON public.asignacion '
                   'AS PERMISSIVE FOR SELECT TO authenticated USING (%s)', condicion);
  EXCEPTION WHEN OTHERS THEN
    RAISE EXCEPTION 'ERROR: no se pudo recrear la regla asignacion_por_rol. Motivo del motor: % (código %).',
      SQLERRM, SQLSTATE;
  END;

  IF EXISTS (SELECT 1 FROM pg_policy p
             WHERE p.polrelid = 'public.asignacion'::regclass
               AND p.polname = 'asignacion_por_rol'
               AND p.polpermissive AND p.polcmd = 'r'
               AND pg_get_expr(p.polqual, p.polrelid) ~ 'tengo_rol\(''consultor'''
               AND pg_get_expr(p.polqual, p.polrelid) ~ 'tengo_rol\(''supervisor''') THEN
    RAISE NOTICE 'OK: regla permisiva asignacion_por_rol recreada exitosamente, exigiendo el rol de cada lado del vínculo.';
  ELSE
    RAISE EXCEPTION 'ERROR: la recreación de asignacion_por_rol no dio error, pero no existe, no es permisiva, no es solo de lectura, o no exige el rol consultor y el rol supervisor.';
  END IF;
END
$bloque$;
