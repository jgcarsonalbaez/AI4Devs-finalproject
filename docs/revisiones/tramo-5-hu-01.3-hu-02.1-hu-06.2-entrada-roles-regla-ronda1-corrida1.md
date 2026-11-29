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

### 1. CRÍTICO — La configuración acepta claves secretas modernas que omiten RLS

**Qué está mal:** La protección contra usar la credencial del sistema solo reconoce un JWT con `role: service_role`; cualquier clave opaca, incluida una `sb_secret_...`, se acepta como pública.

**Evidencia:**
- `lib/sesion/entorno.ts`, `contenidoDeUnPase()` y `leerConfiguracion()`:
  ```ts
  const rol = contenidoDeUnPase(clave)?.role;
  if (rol === "service_role") throw ...
  return { url, clave, direccionPublica };
  ```
  `contenidoDeUnPase()` devuelve `null` para cualquier clave que no tenga tres segmentos JWT.
- `tests/unit/entrada.test.ts`, caso **P2**:
  ```ts
  it("P2 una clave que no tiene la forma de un pase se acepta: no se adivina", ...)
  ```
- `.env.example` afirma:
  > “si se cuela [la credencial del sistema], el sistema no arranca”.

**Regla rota y fallo observable:** Se rompe la decisión del encargo de que una credencial que omite las reglas nunca arranque. Con `CT_SERVICIO_CLAVE_PUBLICA=sb_secret_...`, `leerConfiguracion()` devuelve la clave sin error y el cliente puede efectuar consultas con privilegios elevados, dejando de depender de RLS.

**Corrección mínima:** Rechazar explícitamente los formatos de clave secreta o aceptar únicamente formatos identificados positivamente como públicos.

---

### 2. ALTO — Dos funciones de autorización responden “sí” ante un argumento nulo

**Qué está mal:** `puedo_ver_asignacion(NULL)` y `puedo_ver_cliente(NULL)` devuelven `true` para cualquier usuario con rol dirección.

**Evidencia:**
- Encargo, **HU-02.1**:
  > “Ninguna es `STRICT`: un argumento nulo debe responder «no», no nulo.”
- `supabase/migrations/20261127140000_usuario_rol.sql`, funciones `puedo_ver_asignacion(uuid)` y `puedo_ver_cliente(uuid)`:
  ```sql
  SELECT public.tengo_rol('direccion')
      OR EXISTS (... WHERE a.id = puedo_ver_asignacion.asignacion ...)
  ```
  y:
  ```sql
  SELECT public.tengo_rol('direccion')
      OR EXISTS (... WHERE a.cliente_id = puedo_ver_cliente.cliente ...)
  ```
  Si el argumento es nulo, el `EXISTS` es falso, pero `tengo_rol('direccion')` sigue siendo verdadero.
- `supabase/validaciones/20261127140000_usuario_rol.sql`, filas 15 y 16, solo verifica `no STRICT`; no verifica el resultado con nulo.

**Regla rota y fallo observable:** Una llamada directa:
```sql
select public.puedo_ver_asignacion(null);
```
devuelve `true` para dirección, contradiciendo el contrato cerrado de estas funciones. Si se reutiliza como comprobación de autorización, una petición sin identificador puede quedar autorizada.

**Corrección mínima:** Exigir que el argumento no sea nulo antes de evaluar el rol o la relación, y agregar casos directos con nulo para las cuatro funciones.

---

### 3. ALTO — El esquema de candados puede producir el bloqueo cruzado que afirma evitar

**Qué está mal:** El disparador `AFTER` intenta elevar a `FOR UPDATE` candados sobre filas que las llaves foráneas de la misma inserción ya han bloqueado con `KEY SHARE`, permitiendo un ciclo entre dos inserciones concurrentes.

**Evidencia:**
- `openspec/specs/aviso-inicio/spec.md`, tabla `asignacion`: hay llaves foráneas compuestas desde consultor y supervisor hacia `usuario`.
- `supabase/migrations/20261127140000_usuario_rol.sql`, disparador:
  ```sql
  CREATE TRIGGER asignacion_roles_coherentes
    AFTER INSERT OR UPDATE ON public.asignacion
  ```
- Misma migración, `comprobar_roles_de_asignacion()`:
  ```sql
  PERFORM 1 FROM public.usuario u
   WHERE u.id IN (NEW.consultor_id, NEW.supervisor_id)
   ORDER BY u.id
     FOR UPDATE;
  ```
- La migración afirma:
  > “se toman en orden de identificador, para que dos asignaciones simultáneas [...] no se bloqueen entre sí”.

**Regla rota y fallo observable:** Dos transacciones pueden insertar asignaciones que referencien las mismas personas. Ambas completan primero las comprobaciones de FK y conservan `KEY SHARE`; después cada una intenta obtener `FOR UPDATE`, incompatible con el `KEY SHARE` de la otra. PostgreSQL detectará un deadlock y abortará una transacción. El orden explícito no resuelve un ciclo originado por candados adquiridos antes del disparador.

Esto es peor que el límite declarado de “no hay prueba de concurrencia”: el diseño leído está expuesto al bloqueo que dice impedir.

**Corrección mínima:** Ajustar el modo o el punto de adquisición del candado para que no requiera una elevación incompatible después de las FK; la prueba de cuerpo actual no basta para validar esta propiedad.

---

### 4. ALTO — El cierre fallido siempre lleva a la entrada y oculta que la sesión sigue abierta

**Qué está mal:** La acción de cierre ignora completamente el resultado de `cerrar()` y redirige a `/entrar` incluso cuando el cierre falló y la sesión continúa vigente.

**Evidencia:**
- `app/entrar/acciones.ts`, `accionDeCerrar()`:
  ```ts
  await cerrar(await clienteDeLaPeticion(), origen, direccionPublica);
  redirect(RUTA_DE_ENTRADA);
  ```
- `app/entrar/page.tsx` no comprueba una sesión existente ni muestra el resultado del cierre.
- `openspec/specs/acceso/spec.md`, escenario **“el cierre falla y la sesión sigue abierta”**:
  > “no se le dice que quedó cerrada: ve un aviso nuestro para intentarlo de nuevo”.

**Regla rota y fallo observable:** Si el servicio rechaza el cierre y la cookie permanece, la persona termina viendo la pantalla de entrada sin ningún aviso, aunque la sesión anterior siga abierta. Además, el comentario de `accionDeCerrar()` afirma que la siguiente petición comprobará la sesión, pero `/entrar` está fuera del layout que llama a `exigirSesion()`.

**Corrección mínima:** Examinar el resultado de `cerrar()` y mostrar `NO_SE_CERRO` cuando la sesión siga abierta, en lugar de redirigir incondicionalmente.

---

### 5. ALTO — En zonas con desfase positivo se elige la segunda aparición de una hora repetida

**Qué está mal:** El algoritmo de `instanteDe()` no encuentra necesariamente las dos apariciones de una hora ambigua y, en zonas europeas, puede devolver la segunda cuando la especificación exige la primera.

**Evidencia:**
- `openspec/specs/aviso-inicio/spec.md`, Vocabulario:
  > “si existe dos veces, la primera”.
- `lib/aviso/regla.ts`, `instanteDe()`:
  ```ts
  const primerIntento = new Date(deseado - desfase(new Date(deseado), zona) * MINUTO_MS);
  const segundoIntento = new Date(deseado - desfase(primerIntento, zona) * MINUTO_MS);
  ```
- `tests/unit/aviso.test.ts`, caso **P6**, solo prueba Santiago, una zona de desfase negativo.

**Regla rota y fallo observable:** En `Europe/Madrid`, el 25/10/2026 a las 02:30:
- primera aparición: `00:30Z`;
- segunda aparición: `01:30Z`.

El algoritmo consulta inicialmente el desfase en `02:30Z`, cuando Madrid ya está en UTC+1, y obtiene `01:30Z`. Al volver a consultar conserva UTC+1, por lo que nunca genera `00:30Z` y devuelve la segunda aparición. El inicio, fin y clasificación pueden desplazarse una hora.

**Corrección mínima:** Resolver explícitamente todos los instantes que representan la hora local ambigua y escoger el menor; agregar un caso de repetición en una zona de desfase positivo.

---

### 6. ALTO — La aplicación sí puede arrancar y servir páginas con la configuración incompleta

**Qué está mal:** La validación de variables es diferida hasta que una petición crea el cliente; no impide que el servidor arranque “a medias”.

**Evidencia:**
- Encargo, **HU-01.3**:
  > “Configuración del entorno que no arranca a medias: o están todas las variables o falla.”
- `lib/sesion/peticion.ts`:
  ```ts
  export function configuracionDelServidor() {
    return leerConfiguracion(process.env ...);
  }
  ```
  Solo se invoca desde `clienteDeLaPeticion()` o desde las acciones.
- `app/entrar/page.tsx` renderiza la página sin llamar a la configuración.
- `tests/unit/entrada.test.ts`, caso **N1**, llama directamente a `leerConfiguracion()`; no prueba el arranque de la aplicación.

**Regla rota y fallo observable:** Sin `CT_SERVICIO_URL`, `pnpm start` puede iniciar y `/entrar` puede renderizarse. El error aparece recién al enviar el formulario o abrir una página protegida. Eso es exactamente un arranque parcial.

**Corrección mínima:** Ejecutar la validación durante la inicialización efectiva del servidor y agregar una prueba que arranque la aplicación con una variable ausente.

---

### 7. MEDIO — La clasificación puede usar un día distinto del instante real del aviso

**Qué está mal:** `clasificar()` recibe por separado `recibidoEn` y `ahora`, pero deriva el inicio comprometido desde `ahora`, aunque la especificación ordena clasificar con la hora del aviso.

**Evidencia:**
- `lib/aviso/regla.ts`, `clasificar()`:
  ```ts
  const inicio = inicioComprometido(asignacion, ahora);
  ...
  if (recibidoEn.getTime() <= vence) ...
  ```
- `openspec/specs/aviso-inicio/spec.md`, requisito **“Puntual o llegada tardía”**:
  > “clasificar el aviso [...] con la hora del aviso”.
- Requisito **“Registrar el aviso”**:
  > “Toma un solo instante [...] y con él comprueba [...] la clasificación”.

**Regla rota y fallo observable:** Si `recibidoEn` corresponde al martes a las 23:59 del cliente y `ahora` al miércoles a las 00:01, la función compara el aviso del martes contra el inicio del miércoles. Un aviso tardío puede quedar como puntual o con minutos incorrectos. Actualmente se confía en que el futuro llamador pase dos valores idénticos, pero la API no lo garantiza.

**Corrección mínima:** Derivar el día desde `recibidoEn` o rechazar valores inconsistentes.

---

### 8. MEDIO — La batería de permisos no prueba todas las escrituras con cada rol como exige la especificación

**Qué está mal:** Los casos de escritura son una muestra dispersa, no la matriz completa de insertar, editar y quitar por cada rol.

**Evidencia:**
- `openspec/specs/acceso/spec.md`, requisito **“Reglas por rol en la base”**:
  > “un intento rechazado de insertar, uno de editar y uno de quitar, con cada rol”.
- Mismo archivo, requisito **“Matriz de permisos”**, escenario **“tabla sin sus casos de consulta directa”**.
- `tests/base/prueba-usuario-rol.py`, bloque `cambios`:
  - `usuario_rol`: dirección inserta y quita; consultor edita.
  - `asignacion`: consultor edita; dirección inserta y quita.
  - `cliente`: consultor edita; dirección inserta y quita.
  - No hay la combinación completa por consultor, supervisor y dirección.
  - Para la nueva tabla `usuario_rol`, no hay ningún intento de escritura como supervisor.
  - No hay intentos de escritura sobre `usuario` en este bloque.

**Regla rota y fallo observable:** Una desviación dependiente del rol o de una vía concreta puede quedar con la suite verde. La validación estructural de privilegios para `authenticated` no sustituye los casos exigidos con datos y cada situación.

**Corrección mínima:** Completar las celdas ausentes de la matriz, especialmente las tres operaciones sobre `usuario_rol` para los tres roles.

---

### 9. MEDIO — La credencial prevista para los datos de arranque no puede insertar los nuevos roles

**Qué está mal:** La especificación dice que los datos de arranque usan la credencial del sistema, pero la validación fija que esa credencial no tiene `INSERT` sobre `usuario_rol`.

**Evidencia:**
- `openspec/specs/acceso/spec.md`, requisito **“Reglas por rol en la base”**:
  > “La ejecución recurrente y los datos de arranque usan una credencial del sistema”.
- `supabase/validaciones/20261127140000_usuario_rol.sql`, fila 22:
  ```sql
  'public.usuario_rol: REFERENCES,TRIGGER,TRUNCATE'
  ```
  No incluye `INSERT`.
- `supabase/migrations/20261127140000_usuario_rol.sql`, límites:
  > “En esta entrega solo escriben estas tablas los datos de arranque, con el rol de las migraciones.”

**Regla rota y fallo observable:** Hay dos decisiones incompatibles sobre la identidad de los datos de arranque. Si H-3 usa la credencial del sistema como manda la especificación, no podrá cargar ningún rol; si usa el rol de migraciones, contradice la identidad declarada y amplía el límite de confianza.

**Corrección mínima:** Resolver cuál identidad rige antes de construir H-3 y hacer coincidir privilegios, validación y especificación.
