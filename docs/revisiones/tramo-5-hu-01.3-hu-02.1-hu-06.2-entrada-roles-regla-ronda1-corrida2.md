# Revisión adversarial

- Fecha: 2026-11-27 16:57 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/private/tmp/claude-501/-Users-JaimeGuillermo-1-Library-Mobile-Documents-com-apple-CloudDocs-Documents-RespaldoCarson-CAMASA-Claude-TrabajoJC1/0d4eca2f-9738-4b1c-baac-1174ad2994e0/scratchpad/encargo-tramo5-ronda1.md` · huella `c1234bcfde6f` · 6583 caracteres
- Archivo: `/private/tmp/claude-501/-Users-JaimeGuillermo-1-Library-Mobile-Documents-com-apple-CloudDocs-Documents-RespaldoCarson-CAMASA-Claude-TrabajoJC1/0d4eca2f-9738-4b1c-baac-1174ad2994e0/scratchpad/diff-tramo5-946c1d8.diff` · huella `f41cd248f13c` · 192345 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/acceso/spec.md` · huella `688c1fe02c84` · 50585 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/aviso-inicio/spec.md` · huella `b32ad611b783` · 31659 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — La hora repetida puede resolverse a la segunda ocurrencia, contra la especificación

- **Qué está mal:** `instanteDe` no encuentra necesariamente las dos ocurrencias de una hora ambigua y, en zonas con desfase positivo, puede devolver la segunda en vez de la primera.
- **Evidencia:** `lib/aviso/regla.ts`, función `instanteDe`:
  ```ts
  const primerIntento = new Date(deseado - desfase(new Date(deseado), zona) * MINUTO_MS);
  const segundoIntento = new Date(deseado - desfase(primerIntento, zona) * MINUTO_MS);
  ```
  La prueba `tests/unit/aviso.test.ts`, caso **P6**, solo usa `America/Santiago`, donde ese algoritmo converge por casualidad en la primera ocurrencia.
- **Regla que se rompe y fallo visible:** `openspec/specs/aviso-inicio/spec.md`, Vocabulario, exige: “si existe dos veces, la primera”. En `Europe/Madrid`, el 25/10/2026 a las 02:30 ocurre primero a `00:30Z` y luego a `01:30Z`; el algoritmo parte de un instante posterior al cambio y devuelve `01:30Z`. El inicio, fin, orden de asignaciones y clasificación pueden desplazarse una hora.
- **Corrección mínima:** hacer que la resolución de una hora ambigua busque explícitamente todas las coincidencias alrededor de la transición y escoja el menor instante; agregar un caso de hora repetida en una zona de desfase positivo.

### 2. ALTO — Dos funciones auxiliares responden “sí” ante un argumento nulo para dirección

- **Qué está mal:** `puedo_ver_asignacion(NULL)` y `puedo_ver_cliente(NULL)` devuelven verdadero cuando quien consulta tiene rol `direccion`.
- **Evidencia:** `supabase/migrations/20261127140000_usuario_rol.sql`, funciones:
  ```sql
  SELECT public.tengo_rol('direccion')
      OR EXISTS (... WHERE a.id = puedo_ver_asignacion.asignacion ...)
  ```
  y:
  ```sql
  SELECT public.tengo_rol('direccion')
      OR EXISTS (... WHERE a.cliente_id = puedo_ver_cliente.cliente ...)
  ```
- **Regla que se rompe y fallo visible:** `encargo-tramo5-ronda1.md`, HU-02.1: “Ninguna es `STRICT`: un argumento nulo debe responder «no», no nulo”. Una dirección puede ejecutar:
  ```sql
  select public.puedo_ver_asignacion(null);
  select public.puedo_ver_cliente(null);
  ```
  y obtiene `true`.
- **Prueba insuficiente:** `supabase/validaciones/20261127140000_usuario_rol.sql`, filas 15 y 16, solo comprueba la propiedad `no STRICT`; nunca comprueba el resultado ante `NULL`. Por eso la validación queda verde con el defecto presente.
- **Corrección mínima:** anteponer una condición explícita de argumento no nulo, y probar el valor `false` con una identidad de dirección.

### 3. ALTO — El cierre fallido se presenta como cierre realizado y oculta que la sesión sigue abierta

- **Qué está mal:** la acción ignora completamente el resultado de `cerrar` y siempre redirige a la pantalla de entrada.
- **Evidencia:** `app/entrar/acciones.ts`, `accionDeCerrar`:
  ```ts
  await cerrar(await clienteDeLaPeticion(), origen, direccionPublica);
  redirect(RUTA_DE_ENTRADA);
  ```
  `app/entrar/page.tsx` tampoco comprueba si ya existe una sesión ni muestra `NO_SE_CERRO`.
- **Regla que se rompe y fallo visible:** `openspec/specs/acceso/spec.md`, escenario **“el cierre falla y la sesión sigue abierta”**: debe verse un aviso y no afirmarse que cerró. Si el servicio rechaza el cierre y la cookie permanece, la persona llega a `/entrar` sin aviso, pero sigue autenticada y puede volver a `/inicio`.
- **Corrección mínima:** conservar y evaluar el resultado de `cerrar`; solo redirigir cuando el cierre quedó efectivo y mostrar `NO_SE_CERRO` cuando la sesión siga abierta.

### 4. ALTO — La protección contra usar una credencial del sistema solo reconoce el formato JWT

- **Qué está mal:** cualquier clave que no tenga exactamente tres segmentos JWT se acepta sin determinar si es una credencial privilegiada.
- **Evidencia:** `lib/sesion/entorno.ts`:
  ```ts
  if (partes.length !== 3) return null;
  ...
  const rol = contenidoDeUnPase(clave)?.role;
  if (rol === "service_role") throw ...
  ```
  y `tests/unit/entrada.test.ts`, caso **P2**:
  ```ts
  const otra = { ...BUENO, CT_SERVICIO_CLAVE_PUBLICA: "sb_publishable_abc123" };
  expect(leerConfiguracion(otra).clave).toBe("sb_publishable_abc123");
  ```
  El comentario de producción confirma la decisión: “Una clave que no tiene la forma de un pase se acepta tal cual”.
- **Regla que se rompe y fallo visible:** `.env.example` y `encargo-tramo5-ronda1.md` afirman que, si se cuela la credencial del sistema que omite RLS, “el sistema no arranca”. Una credencial privilegiada de formato opaco —por ejemplo, una clave secreta no JWT— supera esta comprobación y se entrega a `crearCliente`.
- **Corrección mínima:** rechazar explícitamente los formatos/prefijos de claves secretas admitidos por el servicio, no solo el `role` de un JWT.

### 5. MEDIO — Las variables ausentes no impiden arrancar “a medias”

- **Qué está mal:** la configuración no se valida al arrancar; se lee de forma perezosa durante determinadas peticiones.
- **Evidencia:** `lib/sesion/peticion.ts`:
  ```ts
  export function configuracionDelServidor() {
    return leerConfiguracion(process.env ...);
  }
  ```
  Solo se invoca desde `clienteDeLaPeticion` o las acciones. `app/entrar/page.tsx` puede renderizarse sin llamar a esa función, y `middleware.ts` tampoco valida el entorno.
- **Regla que se rompe y fallo visible:** `encargo-tramo5-ronda1.md`, HU-01.3: “Configuración del entorno que no arranca a medias: o están todas las variables o falla”. Con las tres variables ausentes, el proceso puede arrancar y mostrar `/entrar`; el error aparece recién al intentar entrar o cargar una ruta protegida.
- **Prueba insuficiente:** `tests/unit/entrada.test.ts`, N1, solo llama directamente a `leerConfiguracion`; no comprueba el arranque ni que la pantalla de entrada falle antes de quedar disponible.
- **Corrección mínima:** ejecutar la validación durante la inicialización del servidor, antes de servir rutas.

### 6. MEDIO — El orden de motivos no se respeta cuando una misma asignación cumple “ya avisó” y una condición de vigencia

- **Qué está mal:** `motivoDe` decide “todavía no empieza” o “ya terminó” antes de comprobar si existe un aviso de hoy.
- **Evidencia:** `lib/aviso/regla.ts`, `motivoDe`:
  ```ts
  if (hoy < asignacion.inicio) return "todavia-no-empieza";
  if (asignacion.fin !== null && hoy > asignacion.fin) return "ya-termino";
  if (avisoDeHoy(asignacion, avisos, ahora)) return "ya-aviso";
  ```
  Mientras que `ORDEN_DE_MOTIVOS` pone `"ya-aviso"` primero.
- **Regla que se rompe y fallo visible:** `openspec/specs/aviso-inicio/spec.md`, requisito **“Motivo cuando no hay botón”**, fija que “ya avisó” tiene prioridad. Si una asignación conserva un aviso de hoy y después se modifica su vigencia, `cualToca` informa “ya terminó” o “todavía no empieza” y omite la hora del aviso.
- **Prueba insuficiente:** `tests/unit/aviso.test.ts`, N17, combina motivos en asignaciones distintas, pero no hace que una misma asignación satisfaga simultáneamente “ya avisó” y otro motivo.
- **Corrección mínima:** aplicar la prioridad definida también dentro de cada asignación, o establecer y probar una regla distinta para superposiciones.

### 7. MEDIO — La batería de escritura no cumple la matriz exigida por la especificación

- **Qué está mal:** la prueba citada como cobertura de “Cambia: nadie” no intenta insertar, editar y quitar en cada tabla con cada rol.
- **Evidencia:** `tests/base/prueba-usuario-rol.py`:
  - **N9** prueba únicamente insertar `aviso_inicio` con consultor, supervisor y dirección.
  - `cambios` prueba combinaciones aisladas: roles con dirección/consultor, asignaciones con consultor/dirección y clientes con consultor/dirección.
  - No contiene la matriz completa por operación y situación; en particular no hay intentos de escritura sobre `usuario` en esta prueba ni edición/eliminación de avisos por cada rol.
- **Regla que se rompe y fallo visible:** `openspec/specs/acceso/spec.md`, requisito **“Reglas por rol en la base”**: exige “un intento rechazado de insertar, uno de editar y uno de quitar, con cada rol”, y **“Matriz de permisos”** exige que una tabla sin esos casos haga fallar la batería. La suite puede declararse completa con 62 casos aunque falten celdas obligatorias.
- **Corrección mínima:** completar las celdas ausentes y hacer que la prueba enumere automáticamente tablas, operaciones y situaciones esperadas, de modo que una ausencia haga fallar la suite.
