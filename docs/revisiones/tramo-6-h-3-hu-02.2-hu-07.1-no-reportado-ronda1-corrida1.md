# Revisión adversarial

- Fecha: 2026-11-29 02:23 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo6-ronda1/encargo-thibaut-tramo6-ronda1-20261129-v1.md` · huella `7f17ed7157c6` · 8662 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo6-ronda1/diff-tramo6-9cfd0b7.diff` · huella `a82f18abfb7a` · 224979 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/no-reportados/spec.md` · huella `ed4ff4dba992` · 30218 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/acceso/spec.md` · huella `04bf8410ddee` · 64352 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — La falta de permiso no produce realmente una respuesta HTTP 403 ni garantiza el mensaje en español

**Qué está mal:** lanzar un `Error` con una propiedad `codigo = 403` no hace que Next.js responda con estado 403; normalmente termina como error 500 y, en producción, el mensaje puede quedar oculto por el manejador del marco.

**Evidencia:**

- `lib/autorizacion/exigir.ts`, clase `ErrorSinPermiso`:
  > `readonly codigo = SIN_PERMISO.codigo;`
- `lib/autorizacion/exigir.ts`, `exigirPermiso()`:
  > `if (permiso === SIN_PERMISO) throw new ErrorSinPermiso();`
- El propio comentario admite que no existe tratamiento de la respuesta:
  > “este camino no tiene todavía una pantalla propia [...] el mensaje llega al manejador de errores del marco.”
- `encargo-thibaut-tramo6-ronda1-20261129-v1.md`, HU-02.2:
  > “la operación que su rol no permite responde con mensaje en español y 403.”

**Regla o escenario roto y fallo visible:** rompe `acceso/spec.md`, escenario **«operación no permitida»**, y la afirmación de HU-02.2 sobre el 403. Un supervisor que intente registrar un aviso obtendría una respuesta de error del marco —previsiblemente 500 o mensaje genérico—, no el 403 con “No tienes permiso para hacer esto”.

---

### 2. ALTO — La batería puede omitir por completo acciones del servidor y dejarlas fuera de la autorización

**Qué está mal:** el supuesto recorrido de todas las acciones solo reconoce `export async function`; una acción válida escrita como constante, función flecha, acción inline o reexportación no aparece ni en el catálogo ni en la comprobación de la compuerta.

**Evidencia:**

- `lib/autorizacion/permisos.ts`, `accionesDelServidor()`:
  > `codigo.matchAll(/^export\s+async\s+function\s+([A-Za-z0-9_$]+)/gm)`
- El propio límite declara:
  > “no ve una acción definida como constante con una función flecha”
- `openspec/specs/acceso/spec.md`, requisito **Matriz de permisos**:
  > “toda ruta y toda acción del servidor que la aplicación expone”
  >
  > “La batería falla si una de ellas no tiene fila en la matriz o no pasa por ese lugar.”
- La nota construida afirma que HU-02.4 cerrará el hueco:
  > “lo que cierra el hueco de verdad es la parte de celdas [...] en HU-02.4.”

**Regla o escenario roto y fallo visible:** rompe el escenario **«operación sin fila»**. Una acción como `export const accionDeBorrar = async () => { ... }` podría quedar expuesta sin `exigirPermiso`, sin fila y con todas estas pruebas en verde. HU-02.4 no puede cerrar ese hueco si la acción ni siquiera fue descubierta para generar su fila o sus celdas.

---

### 3. ALTO — Las pruebas no garantizan que solo existan las dos excepciones autorizadas

**Qué está mal:** la prueba acepta dos o más operaciones marcadas como excepción y solo comprueba que reutilicen uno de los dos nombres permitidos; una tercera operación puede saltarse la compuerta.

**Evidencia:**

- `tests/unit/autorizacion.test.ts`, caso `P11`:
  > `expect(excepciones.length).toBeGreaterThanOrEqual(2);`
- Caso `P6`:
  > `if (o.excepcion) expect(EXCEPCIONES).toContain(o.excepcion);`
- `lib/autorizacion/permisos.ts`, `Operacion.excepcion`:
  > `excepcion: Excepcion | null;`
- `openspec/specs/acceso/spec.md`, requisito **Sin sesión no se ve ni se registra nada**:
  > “Hay dos excepciones y no hay más”
- La nota construida afirma:
  > “con el control P11 de que son exactamente esas dos.”

**Regla o escenario roto y fallo visible:** una operación adicional podría declararse falsamente con `excepcion: "la entrada"` y `porLaAutorizacion: false`; `N11` la excluiría de la comprobación y `P11` seguiría verde. Esto rompe tanto **«Hay dos excepciones y no hay más»** como el escenario **«operación sin fila»**.

---

### 4. ALTO — La prueba de la marca de notificado acepta una actualización que no modifique ninguna fila

**Qué está mal:** el caso positivo solo comprueba que el `UPDATE` no dé error, no que `notificado_en` haya quedado escrito.

**Evidencia:**

- `tests/base/prueba-no-reportado.py`, caso `P8`:
  > `r = e.intentar(... set notificado_en = now() ..., "service_role")`
  >
  > `r.returncode == 0`
- No hay una lectura posterior de `notificado_en`.
- `openspec/specs/no-reportados/spec.md`, escenario **«la marca de notificado»**:
  > “la credencial del sistema pasa `notificado_en` de nulo a un instante”
  >
  > “ENTONCES se acepta”
- Requisito **Correo agrupado al supervisor**:
  > “Cuando el servicio de correo acepta el mensaje, esos no reportados quedan marcados con `notificado_en`.”

**Regla o escenario roto y fallo visible:** una mutación del disparador que hiciera `RETURN NULL` solo en la rama permitida cancelaría silenciosamente la actualización y devolvería éxito; P8 seguiría verde y los negativos podrían seguir rechazándose. En servicio, los correos aceptados quedarían sin marcar y volverían a enviarse en cada ejecución.

---

### 5. MEDIO — Los datos de arranque no son “todo literal” ni producen el mismo estado cada día

**Qué está mal:** la documentación afirma que no se calcula ninguna fecha ni hora, pero el seed usa `now()`, genera una sal aleatoria y dispara la creación de parámetros con la fecha actual de la organización.

**Evidencia:**

- `encargo-thibaut-tramo6-ronda1-20261129-v1.md`, H-3:
  > “Todo literal: ni una fecha ni una hora se calculan.”
- `supabase/seed.sql`, sección **POR QUÉ TODO ES LITERAL**:
  > “Ni una fecha, ni una hora, ni un identificador se calculan”
  >
  > “el MISMO escenario en cualquier máquina y en cualquier día.”
- Sin embargo, en el mismo archivo:
  > `cifrada := extensions.crypt(clave_de_arranque, extensions.gen_salt('bf', 10));`
  >
  > `email_confirmed_at ... now()`
  >
  > `created_at ... now(), updated_at ... now()`
- `supabase/migrations/20261129011200_no_reportado.sql`, disparador de organización:
  > `hoy_de_la_organizacion date := (now() AT TIME ZONE NEW.zona_horaria)::date;`
- `readme.md` reconoce:
  > “el disparador le crea [...] con la fecha de hoy de la organización.”

**Regla o escenario roto y fallo visible:** contradice la justificación de reproducibilidad de H-3. Dos resets en fechas distintas producen distintos `vigente_desde`, marcas de autenticación y hashes; por tanto, el estado no es literalmente el mismo aunque los datos funcionales principales sí lo sean.

---

### 6. MEDIO — `permisos.ts` no es un módulo puro como afirman los documentos

**Qué está mal:** el mismo archivo presentado como puro contiene y ejecuta la consulta de roles contra la base.

**Evidencia:**

- `openspec/specs/acceso/spec.md`, nota de HU-02.2:
  > “`lib/autorizacion/permisos.ts` es ese único lugar, y es puro —no importa nada de Next ni toca la base—”
- `prompts.md`, HU-02.2:
  > “`permisos.ts` decide y es puro”
- `lib/autorizacion/permisos.ts`, función `misRoles()`:
  > `await consultar(cliente, identidad, "usuario_rol", "rol")`
  >
  > `.eq("usuario_id", identidad.usuarioId)`

**Regla o escenario roto y fallo visible:** no rompe por sí solo una decisión de permiso, pero sí contradice la arquitectura y el alcance de las pruebas declarados. El archivo tiene una frontera de E/S y puede fallar por la base; no toda su conducta puede caracterizarse como una decisión pura sin levantar o simular acceso a datos.

---

### 7. MEDIO — La prueba de zonas horarias tiene una afirmación falsa y una carrera alrededor de medianoche

**Qué está mal:** no es cierto que exactamente una de `Pacific/Kiritimati` y `Pacific/Niue` esté en otra fecha respecto de UTC en todo momento, y la fecha esperada se obtiene en una transacción distinta de la que crea cada organización.

**Evidencia:**

- `tests/base/prueba-no-reportado.py`, comentario de `ADELANTE` y `ATRAS`:
  > “A cualquier hora, exactamente una de las dos está en una fecha distinta de la del servidor”
- `openspec/specs/no-reportados/spec.md`, nota construida:
  > “a cualquier hora exactamente una de las dos está en otra fecha que el servidor.”
- La prueba calcula primero:
  > `select (now() at time zone ...), ..., current_date`
- Después, en llamadas separadas a `psql`, inserta cada organización y lee `vigente_desde`.

**Regla o escenario roto y fallo visible:** aproximadamente entre las 10:00 y 10:59 UTC ambas zonas están en fechas distintas de UTC, una en el día siguiente y otra en el anterior. Además, si cambia el día local entre la consulta de expectativas y el `INSERT`, `P2.adelante` o `P2.atras` falla sin cambio de código. Esto contradice el objetivo de pruebas deterministas del control F4.

---

### 8. MEDIO — La base acepta valores infinitos donde el contrato habla de fechas e instantes reales

**Qué está mal:** `date` y `timestamptz` de PostgreSQL admiten `infinity` y `-infinity`, y ni las restricciones ni el disparador los rechazan.

**Evidencia:**

- `supabase/migrations/20261129011200_no_reportado.sql`, columnas:
  > `vigente_desde date NOT NULL`
  >
  > `fecha date NOT NULL`
  >
  > `detectado_en timestamptz NOT NULL`
  >
  > `notificado_en timestamptz`
- `impedir_cambio_de_no_reportado()` solo exige:
  > `IF NEW.notificado_en IS NULL THEN ...`
- `openspec/specs/no-reportados/spec.md`, requisito **El no reportado se conserva**:
  > “pasar `notificado_en` de nulo al instante en que el servicio de correo aceptó el mensaje”
- Control F4:
  > “toda función declara qué recibe y qué devuelve en todo su dominio.”

**Regla o escenario roto y fallo visible:** la credencial del sistema puede aceptar `notificado_en = 'infinity'` como el único cambio permitido, aunque no represente el instante de aceptación. También puede insertar `detectado_en = 'infinity'`, lo que rompe los cálculos del límite de 24 horas y puede dejar una fila fuera de cualquier clasificación temporal coherente.

## Sospechas que no pueden demostrarse con los fragmentos entregados

- **Acceso histórico de un antiguo supervisor:** `no_reportado_por_rol` comprueba `a.supervisor_id = auth.uid()` pero no exige directamente `tengo_rol('supervisor')`. Una persona a la que se le quite ese rol después de terminar la asignación podría seguir viendo no reportados históricos. No puede afirmarse como hallazgo sin el cuerpo exacto de la política o función de `asignacion`, porque el `EXISTS` también queda sometido a esa RLS.
- **Atomicidad del seed:** `supabase/seed.sql` está dividido en muchos bloques `DO` y no muestra un `BEGIN` exterior. Si la herramienta no envuelve todo el archivo en una transacción, un fallo intermedio dejaría una carga parcial y la siguiente ejecución abortaría al detectar las organizaciones ya creadas. El material no permite confirmar cómo transacciona esa versión de Supabase CLI.
