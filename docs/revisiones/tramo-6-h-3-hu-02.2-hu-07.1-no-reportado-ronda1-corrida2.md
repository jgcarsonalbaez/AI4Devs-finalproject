# Revisión adversarial

- Fecha: 2026-11-29 02:26 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo6-ronda1/encargo-thibaut-tramo6-ronda1-20261129-v1.md` · huella `7f17ed7157c6` · 8662 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo6-ronda1/diff-tramo6-9cfd0b7.diff` · huella `a82f18abfb7a` · 224979 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/no-reportados/spec.md` · huella `ed4ff4dba992` · 30218 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/acceso/spec.md` · huella `04bf8410ddee` · 64352 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — Un antiguo supervisor puede conservar acceso a no reportados aunque ya solo tenga rol de consultor

- **Qué está mal:** La regla autoriza por aparecer como `supervisor_id`, pero no exige conservar el rol `supervisor`, contradiciendo la prohibición absoluta de que un consultor vea no reportados.
- **Evidencia:**
  - `supabase/migrations/20261129011200_no_reportado.sql`, bloque **5**, política `no_reportado_por_rol`:
    > `... OR EXISTS (... a.supervisor_id = (SELECT auth.uid()))`
  - `openspec/specs/acceso/spec.md`, requisito **Reglas por rol en la base**:
    > “El consultor no los ve, tampoco los suyos”
  - Mismo archivo, requisito **Roles**:
    > “que no se les quite mientras la asignación no haya terminado”
    
    Esto solo impide retirar el rol mientras la asignación sigue vigente; una vez terminada, el vínculo histórico `supervisor_id` permanece pero el rol puede desaparecer.
  - `tests/base/prueba-no-reportado.py`, casos P12, P13 y P15: todos los usuarios que figuran como supervisores conservan el rol `supervisor`; no existe el caso posterior a retirarlo.
- **Regla que se rompe y fallo observable:** Tras terminar una asignación, retirar el rol `supervisor` y dejar al usuario solo como `consultor`, una consulta de sus no reportados históricos puede seguir satisfaciendo `a.supervisor_id = auth.uid()`. El consultor recibiría filas pese a D-62.

---

### 2. ALTO — `ErrorSinPermiso` no produce realmente una respuesta HTTP 403 ni garantiza mostrar el mensaje en español

- **Qué está mal:** Se lanza un `Error` ordinario con una propiedad `codigo`, pero no hay ningún mecanismo que convierta esa propiedad en el estado HTTP de la respuesta.
- **Evidencia:**
  - `lib/autorizacion/exigir.ts`, clase `ErrorSinPermiso`:
    > `export class ErrorSinPermiso extends Error { readonly codigo = SIN_PERMISO.codigo; ... }`
  - Mismo archivo, `exigirPermiso`:
    > `if (permiso === SIN_PERMISO) throw new ErrorSinPermiso();`
  - Comentario de la propia clase:
    > “este camino no tiene todavía una pantalla propia [...] el mensaje llega al manejador de errores del marco”
  - `encargo-thibaut-tramo6-ronda1-20261129-v1.md`, HU-02.2:
    > “la operación que su rol no permite responde con mensaje en español y 403”
  - `tests/unit/autorizacion.test.ts`, caso N1: solo comprueba que la constante tiene `codigo = 403`; no ejercita una respuesta real de Next.
- **Regla que se rompe y fallo observable:** En el escenario **“operación no permitida”**, Next tratará el error como un fallo no controlado —normalmente 500 y mensaje genérico en producción—, no como una respuesta 403 con “No tienes permiso para hacer esto”.

---

### 3. ALTO — La batería que debe detectar operaciones sin autorización omite formas válidas de exponer Server Actions

- **Qué está mal:** El recorrido solo inspecciona `app/` y solo reconoce funciones con la forma textual `export async function`, por lo que una acción expuesta desde otro módulo, una función flecha o una acción inline puede quedar fuera del catálogo y de la compuerta con todas las pruebas en verde.
- **Evidencia:**
  - `tests/unit/autorizacion.test.ts`, bloque **matriz de permisos**:
    > `const APP = join(RAIZ, "app");`
    >
    > `const delApp = archivos(APP)...`
  - `lib/autorizacion/permisos.ts`, `accionesDelServidor`:
    > `^export\\s+async\\s+function\\s+...`
  - El propio límite declarado admite:
    > “no ve una acción definida como constante con una función flecha”
  - `openspec/specs/acceso/spec.md`, escenario **operación sin fila**:
    > “existe una ruta o acción del servidor sin fila [...] la batería falla y nombra la operación”
- **Regla que se rompe y fallo observable:** Una acción válida como `export const borrar = async () => ...` en un módulo `"use server"`, o una acción ubicada en `lib/` e importada por una pantalla, no entra en `accionesDelCodigo`; por tanto no tiene fila, no llama a `exigirPermiso` y N10/N11 siguen pasando. Las futuras celdas de HU-02.4 tampoco pueden cerrar este hueco porque una operación no descubierta no genera ninguna celda.

---

### 4. ALTO — La nueva compuerta puede impedir cerrar sesión precisamente cuando falla la base

- **Qué está mal:** `accionDeCerrar` ahora exige primero una sesión vigente y una lectura de roles, de modo que un error de base impide llegar al cierre y deja la sesión abierta.
- **Evidencia:**
  - `app/entrar/acciones.ts`, `accionDeCerrar`:
    > `await exigirPermiso("cerrar la sesión");`
    >
    > `const resultado = await cerrar(...)`
  - `lib/autorizacion/exigir.ts`, `exigirPermiso`:
    > `const identidad = await exigirSesion();`
    >
    > `roles: await misRoles(cliente, identidad)`
  - `lib/autorizacion/permisos.ts`, `misRoles`:
    > `if (error) { throw new Error("No se pudieron leer tus permisos...") }`
  - `openspec/specs/acceso/spec.md`, requisito **Sesión vigente**:
    > “un error de la base al leer el usuario no cierra la sesión; la petición falla”
  - Mismo archivo, requisito **Cerrar la sesión**:
    > “El sistema DEBE permitir a la persona cerrar su sesión”
  - `tests/unit/cierre-accion.test.ts`: la compuerta está completamente simulada; no se prueba el fallo real de `exigirSesion` ni de `misRoles`.
- **Regla que se rompe y fallo observable:** Si la base no responde al comprobar el usuario o leer `usuario_rol`, el botón de cierre devuelve un error antes de llamar a `cerrar`; la cookie y la sesión permanecen. Además, leer roles es innecesario para una operación declarada `roles: "cualquiera"`.

---

### 5. MEDIO — La afirmación de que los datos de arranque son completamente literales es falsa

- **Qué está mal:** El seed y los disparadores que provoca calculan fechas, horas, hashes e identificadores, pese a afirmar que nada de eso se calcula.
- **Evidencia:**
  - `encargo-thibaut-tramo6-ronda1-20261129-v1.md`, H-3:
    > “Todo literal: ni una fecha ni una hora se calculan”
  - `prompts.md`, H-3:
    > “Ni una fecha, ni una hora, ni un identificador se calculan”
  - `supabase/seed.sql`, bloque 2:
    > `cifrada := extensions.crypt(... extensions.gen_salt(...))`
    >
    > `email_confirmed_at ... now()`
    >
    > `created_at ... now(), updated_at ... now()`
  - `supabase/migrations/20261129011200_no_reportado.sql`, función `crear_parametros_de_organizacion` activada por las organizaciones del seed:
    > `(now() AT TIME ZONE NEW.zona_horaria)::date`
  - `readme.md`, datos de arranque:
    > el disparador crea cuatro parámetros “con la fecha de hoy de la organización”.
- **Regla que se rompe y fallo observable:** Dos reinicios no producen datos idénticos: cambian los timestamps de autenticación, el hash bcrypt y la fecha e identificadores de los parámetros. Por tanto, la justificación de que el escenario completo es idéntico “en cualquier máquina y cualquier día” afirma más de lo que hace el código.

---

### 6. MEDIO — La prueba de zonas horarias tiene una carrera temporal y puede fallar con código correcto

- **Qué está mal:** Calcula las fechas esperadas en una transacción y crea después las organizaciones en transacciones distintas, por lo que una medianoche entre ambas operaciones deja el esperado obsoleto.
- **Evidencia:**
  - `tests/base/prueba-no-reportado.py`, caso P2:
    > `fechas = psql_ok("select (now() at time zone ...), ..., current_date;")`
  - Después, dentro del bucle, abre otra ejecución:
    > `leido = psql("begin; insert into public.organizacion ...")`
  - La función probada usa `now()` del inicio de esa segunda transacción:
    > `hoy_de_la_organizacion date := (now() AT TIME ZONE NEW.zona_horaria)::date`
  - El comentario de la prueba también afirma:
    > “A cualquier hora, exactamente una de las dos está en una fecha distinta”
    
    Esto tampoco es cierto entre las 10:00 y las 11:00 UTC: `Pacific/Kiritimati` ya está en el día siguiente y `Pacific/Niue` todavía está en el anterior, por lo que ambas difieren de UTC.
- **Regla que se rompe y fallo observable:** Si la prueba cruza la medianoche de Kiritimati, Niue o UTC entre la consulta de referencia y el `INSERT`, P2 —y también comparaciones posteriores que reutilizan `hoy["servidor"]`— puede ponerse en rojo aunque el disparador calcule correctamente la fecha.

---

### 7. MEDIO — Varias limpiezas nuevas pueden fallar en silencio y contaminar las pruebas siguientes

- **Qué está mal:** Se añadieron borrados de `parametro` sin comprobar su resultado; si fallan, también puede fallar el borrado posterior de la organización y el proceso aun así terminar con éxito.
- **Evidencia:**
  - `tests/base/prueba-sesion.py`, `finally`:
    > `psql("delete from public.parametro ...")`
    >
    > `psql("delete from public.organizacion ...")`
  - `tests/base/prueba-usuario.py`, limpieza final: mismo patrón sin comprobar `returncode`.
  - `tests/base/prueba-aviso-modelo.py`, limpieza final: mismo patrón.
  - `tests/base/prueba-candados-concurrencia.py`: se comprueba el borrado de la organización, pero no el nuevo borrado de parámetros:
    > `psql(f"delete from public.parametro ...")`
- **Regla que se rompe y fallo observable:** Una regresión que impida borrar parámetros puede dejar organizaciones y datos de prueba persistentes sin volver roja la prueba que los creó. Las pruebas posteriores corren sobre una base contaminada y pueden fallar por duplicados o, peor, pasar usando filas residuales.

## Sospecha no demostrable con los archivos aportados

- **Aplicación automática del seed en `supabase start`:** D-111 y las especificaciones lo presentan como construido, pero el propio `supabase/seed.sql` declara que solo se midió `supabase db reset`, y el diff no contiene `supabase/config.toml`. Puede existir ya la configuración en la revisión base, por lo que no hay evidencia suficiente para afirmarlo como hallazgo; sí hay una afirmación documental todavía pendiente del resultado de CI.
