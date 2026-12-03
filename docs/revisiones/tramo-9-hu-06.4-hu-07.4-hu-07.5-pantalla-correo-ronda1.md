# Revisión adversarial

- Fecha: 2026-12-03 09:15 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo9-ronda1/encargo-thibaut-tramo9-ronda1-20261203-v1.md` · huella `86c20198dce3` · 8971 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo9-ronda1/diff-tramo9-codigo-y-pruebas-5bf8d98.diff` · huella `8b07f0d90029` · 190118 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo9-ronda1/diff-tramo9-specs-y-decisiones-5bf8d98.diff` · huella `d0e065dfcfe0` · 33537 caracteres
- Archivo: `<repositorio>/openspec/specs/no-reportados/spec.md` · huella `55f8b41b3df2` · 56950 caracteres
- Archivo: `<repositorio>/openspec/specs/aviso-inicio/spec.md` · huella `85191374278c` · 85593 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — La autorización del supervisor se comprueba al leer, pero puede desaparecer antes de enviar el correo

**Qué está mal:** un supervisor puede perder el rol o quedar inactivo después de la consulta y aun así recibir el correo con datos personales.

**Evidencia:**

- `supabase/migrations/20261203030000_correo_solo_con_el_rol.sql`, función `public.no_reportados_por_notificar`:

  > `AND s.activo`  
  > `AND EXISTS (... ur.rol = 'supervisor')`

- `lib/no-reportado/orquestacion.ts`, `notificarOrganizacion`:

  > `const pendientes = await noReportadosPorNotificar(...)`  
  > `const correos = armarCorreos(...)`  
  > `await canal.enviar(correo);`

  No hay candado ni segunda comprobación de actividad y rol antes de `canal.enviar`.

- `tests/base/prueba-lecturas-del-correo.py`, caso `N14`, solo quita el rol **antes** de leer; no prueba la revocación concurrente entre lectura y envío.

**Regla que se rompe y fallo observable:** D-148 y el escenario «supervisor sin el rol» ordenan que no se le envíe el correo. Si la consulta lo encuentra autorizado, otra transacción le quita el rol y después SMTP envía, el antiguo supervisor recibe nombre, teléfono y cliente pese a que ya no puede ver esos datos en la aplicación.

---

### 2. MEDIO — La ventana de “últimas 24 horas” no tiene límite superior

**Qué está mal:** la lectura incluye no reportados detectados en el futuro respecto del instante de la ejecución.

**Evidencia:**

- `supabase/migrations/20261203030000_correo_solo_con_el_rol.sql`, `public.no_reportados_por_notificar`:

  > `AND n.detectado_en >= ahora - interval '24 hours'`

  Falta una condición equivalente a `n.detectado_en <= ahora`.

- `openspec/specs/no-reportados/spec.md`, requisito «Correo agrupado al supervisor»:

  > “se hayan detectado en las últimas 24 horas”

- `tests/base/prueba-lecturas-del-correo.py` prueba el borde inferior y un microsegundo anterior (`P1`, `N1`), pero no una fila posterior a `AHORA`.

**Regla que se rompe y fallo observable:** un no reportado con `detectado_en` posterior a `ahora`, por desfase de relojes, datos anómalos o un reloj controlado, sale y queda marcado antes de haber sido detectado según esa ejecución. Esto también agrava el riesgo de la prueba de punta a punta, que ejecuta con fechas de 2025 sobre una base actual.

---

### 3. MEDIO — El mismo instante no garantiza que las dos operaciones elijan el mismo margen

**Qué está mal:** D-146 atribuye la igualdad únicamente al instante, pero la lectura y el registro ocurren en RPC y transacciones distintas, sin bloquear el parámetro.

**Evidencia:**

- D-146, en `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`:

  > “Con el mismo instante eligen el mismo margen.”

- `lib/aviso/avisar.ts`, `avisar`:

  > `margenVigente(cliente, recibidoEn)`

  y posteriormente:

  > `const registro = await registrarAviso(cliente, decision);`

- `supabase/migrations/20261202170700_margen_para_el_consultor.sql` declara `margen_vigente` como lectura `STABLE` y afirma:

  > “Solo lee y no toma candados.”

**Regla que se rompe y fallo observable:** si una migración o carga inserta o cambia el margen vigente entre ambas RPC, el servidor clasifica con el valor anterior y `registrar_aviso_inicio` recomprueba con el nuevo. El aviso legítimo es rechazado aunque ambas operaciones hayan recibido exactamente el mismo instante. No queda un dato incorrecto, pero la promesa absoluta de D-146 es falsa.

---

### 4. MEDIO — Una persona con 1.000 asignaciones válidas pierde toda la pantalla

**Qué está mal:** la pantalla lee todas las asignaciones históricas y convierte alcanzar el límite de la API en un fallo total, aunque el modelo no limita cuántas puede tener una persona.

**Evidencia:**

- `lib/datos/separacion.ts`, `misAsignaciones`:

  > `if (data.length >= TOPE_DE_FILAS) { throw new Error(... "puede venir cortada."); }`

- `lib/datos/separacion.ts`, `asignacionesDelConsultor`:

  > “vigentes o no: el motivo «ya terminó» necesita también las pasadas.”

- `tests/unit/pantalla-del-consultor.test.ts`, caso `N3`, fija deliberadamente que 1.000 filas lancen.

- `openspec/specs/aviso-inicio/spec.md`, tabla `asignacion`, no establece un máximo por consultor.

**Regla que se rompe y fallo observable:** los escenarios «botón», «sin ninguna asignación» y «motivo» exigen una vista, pero con 1.000 asignaciones —aunque solo una esté vigente— `page.tsx` falla y la persona no ve botón, confirmación ni motivo. El límite declarado de 1.000 filas en el encargo solo habla de los no reportados del correo, no de esta pantalla.

---

### 5. MEDIO — La prueba denominada “punta a punta” no demuestra que la ruta sea accesible por HTTP real

**Qué está mal:** la prueba invoca manualmente las funciones de middleware y ruta, por lo que omite el enrutamiento y la selección real del middleware por Next.js.

**Evidencia:**

- `tests/integration/clasificacion.test.ts`, `llamar`:

  > `const puerta = middleware(peticion);`  
  > `if (...) return puerta;`  
  > `return POST(peticion);`

  No levanta un servidor Next ni hace `fetch` a la aplicación.

- El mismo archivo afirma:

  > “de la ruta que llama el disparador a la base real y al buzón de prueba”

- `openspec/specs/acceso/spec.md` afirma que la prueba:

  > “pasa primero por `middleware.ts`”

- El defecto que motivó el cambio era precisamente que:

  > “la ejecución no se podía llamar por HTTP.”

**Regla que se rompe y fallo observable:** una configuración `matcher`, una normalización de ruta, una redirección del marco o un comportamiento distinto del runtime podría seguir impidiendo la llamada HTTP y la suite permanecer verde. La prueba demuestra la composición manual de dos funciones, no el recorrido HTTP que el disparador utilizará.

---

### 6. MEDIO — La integración puede modificar organizaciones ajenas y su limpieza no lo detecta

**Qué está mal:** la suite ejecuta la ruta global contra todas las organizaciones basándose en que ninguna otra tiene parámetros vigentes en 2025, pero solo limpia y cuenta las organizaciones creadas por ella.

**Evidencia:**

- `tests/integration/clasificacion.test.ts`, cabecera:

  > “La ejecución recorre TODAS las organizaciones.”  
  > “en 2025 solo los tienen las de esta suite”

- `ejecutarA` llama a la ruta completa, no a una organización aislada.

- `afterAll` recorre únicamente:

  > `for (const org of organizaciones)`

- El caso `I1` comprueba la suposición después de que la ejecución ya pudo escribir y enviar.

**Regla que se rompe y fallo observable:** si la base local contiene otra organización con parámetros vigentes en 2025, la prueba puede crearle no reportados, enviar correos y marcarlos. El fallo posterior de `I1` no revierte esas operaciones, y la limpieza no cuenta ni elimina esas filas ajenas. Debido además al hallazgo 2, un no reportado de 2026 sin notificar puede entrar en la lectura hecha con `ahora` de 2025.

---

### 7. MEDIO — Las funciones rechazan instantes válidos del último día del año 9999, contra su contrato declarado

**Qué está mal:** el límite superior excluye todo instante desde `9999-12-31 00:00:00Z`, aunque parte de ese intervalo sigue produciendo una fecha válida del año 9999.

**Evidencia:**

- `supabase/migrations/20261202170700_margen_para_el_consultor.sql`, `margen_vigente`:

  > `recibido >= timestamptz '9999-12-31 00:00:00+00'`

- `supabase/migrations/20261202175100_lecturas_del_correo.sql`, ambas funciones:

  > `ahora >= timestamptz '9999-12-31 00:00:00+00'`

- La cabecera de `margen_vigente` promete detenerse si:

  > “su fecha puede salir del rango de años que admite el esquema, 0001 a 9999”

- `tests/base/prueba-margen-vigente.py`, `N9`, solo prueba un instante del año 294276, no el borde válido rechazado.

**Regla que se rompe y fallo observable:** por ejemplo, `9999-12-31 00:00:00Z` todavía es 30 o 31 de diciembre de 9999 en las zonas horarias reales, pero las tres operaciones se detienen. Por tanto, la afirmación «en todo su dominio» es más amplia que el comportamiento implementado.

---

### 8. MEDIO — La comprobación de menos de cinco segundos no tiene cobertura verificable en el material recibido

**Qué está mal:** D-147 y la especificación dicen que la medida se comprueba, pero ninguna prueba suministrada mide desde que se abre la página hasta que aparece la confirmación.

**Evidencia:**

- D-147:

  > “`H-4` conserva dos comprobaciones [...] que avisar tome menos de 5 segundos”

- `openspec/specs/aviso-inicio/spec.md`, requisito «Pantalla del consultor»:

  > “se comprueba por observación en local”

- `tests/unit/aviso-accion.test.ts` usa módulos falsos y reloj simulado.
- `tests/integration/separacion.test.ts` prueba lecturas aisladas.
- `tests/integration/clasificacion.test.ts` prueba la ejecución recurrente, no el recorrido de la pantalla del consultor.

**Regla que se rompe y fallo observable:** una regresión que haga tardar diez segundos la carga, el registro o la confirmación dejaría toda la integración continua en verde. Si la observación existe únicamente en el video o en otro artefacto excluido, el tramo recibido no permite verificar la afirmación de cobertura.

---

### 9. MEDIO — La configuración SMTP altera silenciosamente credenciales válidas

**Qué está mal:** se aplica `trim()` también al usuario y a la contraseña SMTP.

**Evidencia:**

- `lib/no-reportado/canal-smtp.ts`, `leerConfiguracionDelCorreo`:

  > `const leer = (nombre: string): string => (entorno[nombre] ?? "").trim();`

- Después usa esa función para:

  > `const usuario = leer(V.usuario);`  
  > `const credencial = leer(V.credencial);`

- `tests/unit/correo.test.ts`, `P4` y `N4`, no cubre credenciales con espacios iniciales o finales.

**Regla que se rompe y fallo observable:** una contraseña SMTP válida que empiece o termine en espacio se cambia antes de autenticar. Todos los correos fallan y se reintentan hasta vencer las 24 horas, pese a que el servidor estaba correctamente configurado según sus credenciales reales.

---

### 10. MEDIO — La especificación conserva un inventario contradictorio de operaciones privilegiadas

**Qué está mal:** afirma que son cinco y, en la misma sección, añade una sexta y dos más.

**Evidencia:**

- `openspec/specs/no-reportados/spec.md`, requisito «Protección de la ejecución recurrente»:

  > “Son **cinco**”

  seguido de una tabla de cinco operaciones, y después:

  > “**Y una sexta**, que no lee”

  y:

  > “**Y dos más, para el correo**”

- `.env.example` corrige precisamente la frase anterior:

  > de “sus cinco operaciones”  
  > a “sus operaciones”.

**Regla que se rompe y fallo observable:** el inventario gobernado por D-126 queda internamente inconsistente: la propia prosa suma al menos ocho operaciones mientras mantiene el total cinco. Esto puede hacer que una revisión de privilegios o una matriz de trazabilidad considere completo un conjunto incompleto.

---

## Sospechas que requieren material adicional

1. **Igualdad estática del margen con `registrar_aviso_inicio`.** No se recibió la migración de esa función. El hallazgo 3 demuestra que la igualdad no vale bajo cambio concurrente, pero para comprobar que ambas consultas usan exactamente clave, orden, fecha y límites iguales en datos estables hace falta `public.registrar_aviso_inicio`.

2. **Posible fuga en el registro de errores SMTP.** El encargo pide comprobar que el registro no lleve datos personales, pero el fragmento recibido no muestra la implementación completa de `registrarFalloEnElServidor`. Hace falta esa función para verificar cómo trata errores reales de Nodemailer, que pueden incluir destinatarios rechazados o respuestas del servidor.

3. **Dirección del destinatario insuficientemente validada.** `noReportadosPorNotificar` acepta `supervisor_correo` con solo `/@/`, mientras nombre, alias y teléfono sí tienen tratamiento explícito. No afirmo inyección de cabeceras sin revisar el comportamiento exacto de Nodemailer 10.6.0, pero falta una prueba con CR/LF, comas y direcciones múltiples en `supervisor_correo`.

4. **Controles Unicode de formato.** `enUnRenglon` elimina `Cc`, `Zl` y `Zp`, pero no caracteres `Cf`, como controles bidireccionales. Pueden alterar la presentación visual del texto plano. Hace falta fijar si la promesa se limita a impedir renglones nuevos o también pretende impedir texto visualmente engañoso.

5. **Configuración real del middleware.** Para determinar si el defecto del hallazgo 5 existe efectivamente en ejecución, y no solo si la prueba es insuficiente, hace falta el `middleware.ts` completo con su `config.matcher` y una llamada contra un servidor Next levantado.

## Revisión explícita de los seis sitios de riesgo

- **4.1 Margen:** hallazgo 3; además falta la operación anterior para comparar su SQL completo.
- **4.2 Pantalla:** hallazgo 4. No encontré un camino que produzca una confirmación sin haber leído una fila existente o una respuesta de registro.
- **4.3 Correo y datos:** hallazgos 1 y 2; quedan las sospechas sobre destinatarios, registros y controles Unicode.
- **4.4 Enviar, marcar y turno:** no encontré un defecto adicional demostrable fuera de la caducidad, la repetición y el bloqueo secuencial ya declarados.
- **4.5 Puerta de la ejecución:** hallazgo 5. La comparación exacta rechaza correctamente las rutas parecidas probadas, pero no se prueba el recorrido HTTP real.
- **4.6 Punta a punta:** hallazgos 5 y 6. La limitación de sembrar el aviso está declarada; el defecto adicional es que tampoco se atraviesa un servidor HTTP real y la prueba no está aislada de otras organizaciones.
