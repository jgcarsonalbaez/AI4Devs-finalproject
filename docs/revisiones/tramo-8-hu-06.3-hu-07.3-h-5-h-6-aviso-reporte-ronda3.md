# Revisión adversarial

- Fecha: 2026-12-01 22:23 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo8-ronda3/encargo-thibaut-tramo8-ronda3-20261201-v1.md` · huella `eff8c333e676` · 10217 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo8-ronda3/diff-correcciones-ronda2-724777f.diff` · huella `5ceb1cdbdee7` · 81058 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo8-ronda2/revision-thibaut-tramo8-ronda2-20261201.md` · huella `a9630f2b22ce` · 12199 caracteres
- Archivo: `<repositorio>/docs/revisiones/tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda1-respuesta.md` · huella `af7dba7a13d5` · 10078 caracteres
- Archivo: `<repositorio>/docs/revisiones/tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda2-respuesta.md` · huella `03695d7775bb` · 10751 caracteres
- Archivo: `<repositorio>/openspec/specs/aviso-inicio/spec.md` · huella `d1c2eceda7aa` · 79726 caracteres
- Archivo: `<repositorio>/openspec/specs/no-reportados/spec.md` · huella `10614c1f665b` · 51110 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

# Hallazgos

## 1. ALTO — El escenario de dos avisos simultáneos sigue siendo incompatible con el límite real de 8 segundos

- **Qué está mal:** La especificación exige que las dos peticiones simultáneas devuelvan el mismo aviso, pero el texto nuevo admite que una de ellas devuelve un error si espera más de 8 segundos.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, requisito **«Un aviso por asignación y día»**, escenario **«dos peticiones a la vez»**: «queda un solo aviso y **las dos respuestas traen la misma hora**».
  - Mismo archivo, requisito **«Registrar el aviso»**, párrafo nuevo que empieza «⚠️ **Por la vía real la espera tiene un tope que llega antes: 8 segundos**»: «La operación no escribe nada y el servidor responde con su mensaje de error» y «el escenario “dos peticiones a la vez” se cumple **mientras la espera no pase de 8 s**».
  - `tests/base/prueba-candados-concurrencia.py`, P7/N4: declara que corre como `postgres`, sin ese límite, y retiene el candado durante 30 segundos.
- **Regla que se rompe y fallo observable:** Si una petición de aviso conserva el candado más de 8 segundos y otra petición de la misma asignación llega durante ese intervalo, la segunda termina con `57014`; no devuelve la hora del aviso como exige el escenario. N4 queda verde precisamente porque omite el entorno en el que el escenario falla.
- **Origen:** Nace de la corrección de este `diff`: el párrafo nuevo reconoce el límite, pero no convierte la desviación del escenario en una excepción o riesgo aceptado del contrato.

## 2. MEDIO — El registro del servidor ya no puede cumplir el escenario que exige identificar qué parámetro falta

- **Qué está mal:** Una parte del contrato exige que el registro del servidor diga qué parámetro falta, mientras la corrección limita ese registro a organización, paso y código del motor.
- **Evidencia:**
  - `openspec/specs/no-reportados/spec.md`, requisito **«Parámetro vigente»**, escenario **«organización sin parámetro vigente»**: «la respuesta **y el registro de la ejecución** dicen, con un mensaje propio, qué organización se saltó y **qué parámetro le falta**».
  - Mismo archivo, requisito **«Ejecución recurrente»**, texto modificado: el registro del servidor recibe, por organización, únicamente «la organización, el paso y el código del motor».
  - Mismo archivo, tabla **«Decisiones de diseño»**, fila **«Registro de la ejecución»**: repite que el servidor lleva solo «la organización, el paso y el código del motor».
  - `lib/no-reportado/orquestacion.ts`, `registrarFalloEnElServidor`: registra esos tres datos y omite deliberadamente el mensaje del error.
- **Regla que se rompe y fallo observable:** Si falta `margen_minutos` o `intervalo_minutos`, la respuesta puede distinguirlo, pero el registro del servidor solo deja un paso genérico y un código. Mirando posteriormente el registro no puede saberse qué parámetro faltaba, contra el escenario.
- **Origen:** Nace de la corrección textual de este `diff`, que aclaró el contenido real del registro pero no propagó el cambio al escenario anterior.

## 3. MEDIO — La especificación afirma simultáneamente que la espera del candado tiene y no tiene tope propio

- **Qué está mal:** El contrato mantiene una afirmación absoluta de ausencia de tope aunque el texto nuevo declara un `lock_timeout` de 8 segundos.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, requisito **«Pantalla del consultor»**: «La espera del candado [...] **no tiene tope propio**».
  - Mismo archivo, requisito **«Registrar el aviso»**, párrafo nuevo del límite real: `authenticator` tiene «`statement_timeout` y **`lock_timeout` de 8 s**».
  - El mismo párrafo aclara que normalmente gana `statement_timeout`, pero eso no elimina la existencia del `lock_timeout`.
- **Regla que se rompe y fallo observable:** Una observación de H-4 no está midiendo una espera sin límite: por la vía descrita, la sentencia se cancela a los 8 segundos y además existe un límite específico de espera. El resultado observable es un error antes de una confirmación, no una latencia de candado sin tope.
- **Origen:** La contradicción nace de la precisión añadida por este `diff`; la frase de «Pantalla del consultor» no fue actualizada.

## 4. MEDIO — D-133 y D-134 confunden la ausencia de HU-11 con la imposibilidad de que cambie el margen vigente

- **Qué está mal:** Un margen puede cambiar automáticamente al avanzar la fecha si ya existe una fila futura, sin ningún `INSERT` ni `UPDATE` en ese momento.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, riesgo **D-133**: «**Hoy no se alcanza** [...] cambiar un margen es HU-11, que no existe —`authenticated` y la credencial del sistema no tienen `INSERT` ni `UPDATE` en `parametro`—».
  - Mismo archivo, riesgo **D-134**: «Hoy no se alcanza: **sin HU-11 ningún margen cambia**».
  - `openspec/specs/no-reportados/spec.md`, requisito **«Parámetro vigente»**, escenarios **«cambio que rige mañana»** y **«al día siguiente»**: una fila con `vigente_desde` de mañana pasa de no regir a regir 30 al cambiar la fecha, sin escritura adicional.
  - Mismo archivo, tabla `parametro`: permite varias filas por clave y organización, diferenciadas por `vigente_desde`.
- **Regla que se rompe y fallo observable:** Si una migración o carga autorizada deja hoy un margen futuro —estado expresamente contemplado por «Parámetro vigente»—, mañana cambia el margen efectivo aunque HU-11 no exista. Con organización y cliente en fechas distintas, también permitidas por el contrato, puede aparecer la trampa de `CT001` de D-133 o la discrepancia de D-134 sin que ninguna identidad del servicio haya modificado la tabla ese día.
- **Origen:** Nace de las filas D-133/D-134 añadidas por este `diff`. La afirmación puede coincidir con los datos de demostración actuales en Panamá, pero el fundamento general «sin HU-11 no cambia» es falso.

# Afirmaciones no comprobables con el material suministrado

No las elevo a hallazgo porque no hay salida cruda ni mutantes incluidos:

- Los rojos previos atribuidos a N4, N15, P12, P13, N25, N26, P14 y N27.
- Los resultados `36/36`, `44/44`, `11/11`, `39/39` y los 33 mutantes.
- La comprobación de P14/N27 durante las 24 horas UTC (`24/24`).
- La medición local de qué timeout gana realmente con ambos configurados a 8 segundos.
- Que las dos organizaciones y todos sus clientes actuales estén en `America/Panama`.
- Que cada comprobación de `registrar_aviso_inicio` haya sido «vista en rojo»; la propia respuesta a la ronda 2 reconoce que N16, N19 y N20 no aparecen en la tabla de mutantes.

# Revisión de las cuatro zonas de riesgo

- **6.1 — Reloj antes del candado:** No encontré un defecto nuevo en la posición de `clock_timestamp()` dentro de la función. Sí queda la contradicción contractual del hallazgo 1: la corrección funciona en N4 porque evita el límite real de la API.
- **6.2 — Pruebas nuevas:** Por lectura, N15 sí puede fallar si `console.error` vuelve a propagarse. P7/N4 sí discriminan la posición del reloj en su entorno, pero no el camino real limitado a 8 segundos. Los rojos y mutantes citados no son verificables con estos archivos.
- **6.3 — Respuestas escritas:** Encontré la contradicción del registro de parámetros del hallazgo 2 y varias cifras no verificables enumeradas arriba.
- **6.4 — Riesgos aceptados:** D-133 y D-134 se apoyan en el supuesto falso del hallazgo 4. No encontré otra contradicción nueva demostrable en D-131 o D-132; sus limitaciones están declaradas.
