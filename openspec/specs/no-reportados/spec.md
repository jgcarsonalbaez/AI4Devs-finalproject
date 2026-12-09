# Especificación · no-reportados

> **Estado: aprobada por la Dirección el 19/11/2026 (D-89), tras siete rondas de revisión
> adversarial.** Ticket H-1. Queda una comprobación «por comprobar al construir», con su salida
> escrita: HU-07.3 (el disparador programado con su secreto).
> Cubre la historia HU-07 (recibir la lista de no reportados al vencer el margen). Cada requisito
> cita el criterio del backlog del que sale o la decisión de la Dirección que lo origina.
> Quién puede ver un no reportado está en la especificación `acceso`. El vocabulario de fechas
> (día de una asignación, inicio comprometido, vencimiento del margen) está en `aviso-inicio`.

## Propósito

Que el supervisor se entere, al vencer el margen, de quién sigue sin avisar, sin tener que ir a
mirar: la llamada que sigue es para saber si la persona está bien.

## Alcance de esta entrega

**Entra:** el modelo del no reportado y de los parámetros · la regla de clasificación · la
ejecución recurrente · el correo agrupado al supervisor.

**No entra, o entra solo en parte (decisión D-73):**

| Qué | Criterios | Qué pasa mientras tanto |
|---|---|---|
| Suplencia de la dirección cuando el supervisor está desactivado | HU-07.CA-12, punto E-9 | A un usuario inactivo no se le envía correo; su no reportado queda generado y sin notificar. Nadie más lo recibe |
| El correo que no salió, **en parte** | HU-07.CA-10 | Entra la regla: lo que quedó sin notificar sale en la ejecución siguiente **mientras no pasen 24 horas desde que se detectó**; pasado ese tope deja de intentarse y se cuenta en la respuesta de la ejecución (requisito «Correo agrupado»), con sus pruebas de regla. El tope es una decisión de esta especificación, no del backlog. No entran los escenarios de punta a punta que capturan el correo (HU-07.8), ni que «mientras tanto» el reporte se pueda consultar en pantalla (HU-10) |
| El reporte consultable en la aplicación, **en parte** | HU-07.CA-15 | Entra que el reporte quede generado en el sistema, que es lo que el criterio dice que se mide, **con el límite declarado del plazo** (requisito «Ejecución recurrente», D-86): `detectado_en` queda dentro de un intervalo si el disparador llama a su hora, y la fila aparece después, lo que tarde la llamada en llegar a esa organización. Ese retraso no se acota; se anota. Que una persona pueda consultarlo en pantalla espera a HU-10 |
| Bordes: dos asignaciones el mismo día, aviso que llega junto con la ejecución | HU-07.CA-16, CA-20 | Los datos de demostración no traen esos casos. CA-20 está además en «Riesgos aceptados»: no se prueba en esta entrega |
| El aviso después de haber sido reportado | HU-07.CA-14 | **Sí entra la regla:** la garantiza la base (requisito «El no reportado se conserva», y en `aviso-inicio` «El aviso después de haber sido reportado») y se prueba ahí. Lo que se difiere con HU-07.6 es solo la prueba de punta a punta de ese borde |
| Resumen final a la dirección | HU-07.CA-18, HU-09 | La dirección no recibe correos |
| Consulta en pantalla | HU-10 | El supervisor se entera por el correo |

**Operaciones que todavía no existen:** cambiar un parámetro (HU-11) y desactivar una cuenta
(HU-04). Esta especificación fija cómo se leen los datos; que la operación los deje así es de su
historia.

## Datos

| Tabla | Columnas | Restricciones |
|---|---|---|
| `parametro` | `id` uuid · `organizacion_id` uuid · `clave` text · `valor` integer · `vigente_desde` date | PK `id` · FK a `organizacion` · CHECK `clave` en `margen_minutos`, `intervalo_minutos` · UNIQUE (`organizacion_id`, `clave`, `vigente_desde`) · CHECK margen mayor que 0 · CHECK intervalo de 5 o más y múltiplo de 5 |
| `no_reportado` | `id` uuid · `organizacion_id` uuid · `asignacion_id` uuid · `fecha` date · `detectado_en` timestamptz · `minutos_retraso` integer · `notificado_en` timestamptz | PK `id` · FK compuesta (`asignacion_id`, `organizacion_id`) a `asignacion` · **UNIQUE (`asignacion_id`, `fecha`)** · `detectado_en` y `minutos_retraso` NOT NULL · `notificado_en` admite nulo: nulo es sin notificar; dentro de las 24 horas desde `detectado_en` se intenta en cada ejecución y después deja de intentarse · un disparador rechaza quitar la fila y rechaza cualquier cambio que no sea pasar `notificado_en` de nulo a un instante, **para cualquier identidad, incluida la credencial del sistema** · **la credencial del sistema no tiene ningún privilegio sobre la tabla** (D-126, D-129): la escribe por `registrar_no_reportado`, la lee por `movimientos_de_la_organizacion` y la marca por `marcar_no_reportado_notificado` |

Toda organización tiene desde su creación un margen de 60 y un intervalo de 5: **un disparador de
`organizacion` los crea al insertarla**, con `vigente_desde` en la fecha de hoy de la organización.
Así no depende de que la carga se acuerde de crearlos.

`fecha` es el día de la asignación. Las columnas del motivo son de HU-08 y nacen con ella. La
regla general de las tres especificaciones aplica aquí: toda columna es NOT NULL salvo las que
dicen «admite nulo».

*Construido en HU-07.1 (29/11/2026):* las dos tablas con sus restricciones, el disparador de
`organizacion` que crea el margen y el intervalo de arranque, el disparador que conserva el no
reportado y las dos reglas por rol de la especificación `acceso`, todo en la misma migración
(`20261129011200_no_reportado`), con su validación 1 a 1 de 28 filas y
`tests/base/prueba-no-reportado.py`, **70 casos** *(decía 62: el número quedó viejo cuando la propia
ronda 1 del tramo 6 sumó casos, y la revisión interna del tramo 7 lo cazó el 30/11/2026. Importa más
que un número suelto, porque este documento manda sobre el readme cuando difieren)*. La fecha de
`vigente_desde` se calcula **en el
motor**, con sus tipos (`now() AT TIME ZONE <zona>` y `::date`), no en el lenguaje anfitrión: es el
control F4 del charter, y el caso que lo fija compara dos organizaciones en zonas de los extremos
del mundo, porque a cualquier hora exactamente una de las dos está en otra fecha que el servidor.
**Lo que este ticket NO construye, y está declarado:** cuál es el parámetro *vigente* —el de la
`vigente_desde` más reciente que no pasa de hoy— es el cálculo de HU-07.2; y `minutos_retraso` no
lleva CHECK porque la especificación no lo pide y quien calcula ese número es ese mismo ticket.
*Las dos cosas se construyeron en HU-07.2 el 30/11/2026, en `lib/no-reportado/regla.ts`.*

## Requisitos

### Requirement: Parámetro vigente

El sistema DEBE usar, para cada organización, el valor de margen y de intervalo cuya fecha
`vigente_desde` es la más reciente que no pasa de la fecha de hoy de la organización. Un valor con
`vigente_desde` de mañana no afecta a ninguna ejecución de hoy. Si a una organización le falta el
margen o el intervalo vigente, la ejecución no la clasifica y lo dice con un mensaje propio: no
usa un valor supuesto.

Origen: HU-07.CA-13, RF-14, D-81.

**Fecha de hoy de la organización (punto E-1, D-81).** Es la fecha en la zona horaria propia de
la organización (`organizacion.zona_horaria`, especificación `acceso`), no la del servidor, que
corre en UTC y para una organización de América cambia de día por la tarde. Una asignación cuyo
cliente esté en otra zona puede ver el cambio unas horas antes o después de su propia medianoche:
es el riesgo ya aceptado en D-48 y D-58.

#### Scenario: cambio que rige mañana
- **DADO** una organización con margen 60 desde hace un mes y margen 30 con `vigente_desde` de mañana
- **CUANDO** corren las ejecuciones de hoy
- **ENTONCES** usan 60

#### Scenario: al día siguiente
- **CUANDO** corren las ejecuciones del día siguiente
- **ENTONCES** usan 30

#### Scenario: cada organización con lo suyo
- **DADO** dos organizaciones con márgenes distintos
- **CUANDO** corre una ejecución
- **ENTONCES** cada una se clasifica con su margen

#### Scenario: la fecha es la de la organización, no la del servidor
- **DADO** una organización con zona `America/Panama`, margen 60 vigente y margen 30 con `vigente_desde` de mañana en esa zona
- **CUANDO** corre una ejecución a las 19:30 de hoy en Panamá, cuando en UTC ya es mañana
- **ENTONCES** usa 60

#### Scenario: organización nueva
- **CUANDO** se crea una organización
- **ENTONCES** tiene desde ese momento un margen vigente de 60 y un intervalo vigente de 5

#### Scenario: organización sin parámetro vigente
- **DADO** una organización a la que, por un error de datos, le falta el margen o el intervalo vigente
- **CUANDO** corre una ejecución
- **ENTONCES** esa organización no se clasifica, las demás sí, y la respuesta y el registro de la ejecución dicen, con un mensaje propio, qué organización se saltó y qué parámetro le falta
- **SALVO (D-141)** que le falten los dos, y entonces se nombra solo el intervalo; o que le falte solo el margen y en esa llamada no le toque, y entonces la respuesta dice «no le toca» y el registro no recibe nada. En los dos casos tampoco se clasifica («Riesgos aceptados»)

*Construido en HU-07.2 (30/11/2026):* `parametroVigente` y `hoyDeLaOrganizacion` en
`lib/no-reportado/regla.ts`, con sus casos en `tests/unit/no-reportado.test.ts`. La fecha de hoy
sale de la zona de la organización y no del servidor, y el caso que lo fija corre a las 19:30 de
Panamá, cuando en UTC ya es el día siguiente: con la fecha del servidor regiría el parámetro de
mañana. **Lo que falta un parámetro NO lanza, a propósito:** devuelve un resultado con su mensaje,
porque el escenario de arriba exige que las demás organizaciones sí se clasifiquen, y lanzar
pondría el radio del fallo en toda la llamada en vez de en una organización (control F4). Una
`vigente_desde` imposible sí lanza —es un dato que la base no puede producir, la columna es
`date`—, **y desde el 30/11/2026 lanza de verdad**: hasta entonces `diaBienEscrito` comprobaba solo
la **forma**, así que `2026-02-31` pasaba y el 1 de marzo, frente a `2026-02-28`, la comparación de
texto hacía **ganar a la fecha que no existe**; esta frase era falsa y la cazó el hallazgo 2 (ALTO)
de la ronda 1 de Thibaut sobre el tramo 7. Hoy el calendario se comprueba con aritmética —días por
mes y regla bisiesta, sin `Date`, que repara en silencio— y el caso **N22** de
`tests/unit/no-reportado.test.ts` es ese escenario exacto, visto fallar primero. Su radio es la
organización que la trae **si quien ejecuta la aísla**, como le exige el
escenario «una organización falla» de «Ejecución recurrente»; desde esta función no se ve si lo
hizo, y por eso queda dicho. El escenario «organización nueva» no lo cumple este código sino el
disparador de HU-07.1, y se prueba en `tests/base/prueba-no-reportado.py`.

### Requirement: Clasificación de no reportados

El sistema DEBE crear, en cada ejecución y para cada asignación, un no reportado cuando en el
instante de la ejecución se cumplen todas estas condiciones, evaluadas en el día de la asignación:

1. El día está dentro de la vigencia de la asignación y es uno de sus días laborables.
2. El instante de la ejecución es **posterior** al vencimiento del margen. En el instante exacto
   del vencimiento todavía no (D-68).
3. No hay aviso de esa asignación para ese día.
4. No hay ya un no reportado de esa asignación para ese día.

**Qué día se evalúa.** Solo el día en curso de la asignación.

**Cuando NO se reporta, el sistema DEBE decir por qué, con uno de estos seis motivos y en este
orden** (D-115, 30/11/2026):

| # | Motivo | Cuándo | De qué condición sale |
|---|---|---|---|
| 1 | `todavia-no-empieza` | El día evaluado es anterior al inicio de la asignación | Condición 1, vigencia |
| 2 | `ya-termino` | El día evaluado es posterior a su fin | Condición 1, vigencia |
| 3 | `no-es-dia-laborable` | El día no es uno de sus días laborables | Condición 1, días |
| 4 | `ya-reportado` | Ya hay un no reportado de esa asignación para ese día | Condición 4 |
| 5 | `ya-aviso` | Hay aviso de esa asignación para ese día | Condición 3 |
| 6 | `margen-no-vencido` | El instante de la ejecución no es posterior al vencimiento | Condición 2 |

**El orden es parte de la regla, no del código.** Una asignación puede cumplir varias a la vez —un
sábado fuera de vigencia cae en 2 y en 3—, y el motivo que se registra es el **primero** de la
lista. Va de lo más estructural a lo más circunstancial: primero lo que dice que esa asignación no
tenía nada que hacer ese día, después lo que dice que ya está resuelto, y al final lo que dice que
todavía es pronto. Así el mismo estado produce siempre el mismo motivo, y quien lea el registro
puede razonar hacia atrás sin conocer el código.

**Fundamento.** Hasta el 30/11/2026 estos seis valores y su orden vivían solo en el tipo
`MotivoDeNoReportar` del código, y la cabecera que los justificaba citaba **D-107**, que es una
decisión del requisito «Motivo cuando no hay botón» de la capability `aviso-inicio` — otra
capability y otro motivo. Es decir: comportamiento probado que ninguna especificación gobernaba, y
el día que HU-07.3 o HU-08 decidieran otro orden no habría dónde mirar quién tiene razón. Lo
destapó el hallazgo **C1** de la revisión interna del tramo 7, que verificó cero apariciones en
`openspec/`. La alternativa considerada era la contraria —que el módulo no devolviera motivo, solo
si entra o no—, y se descartó porque hay que quitar cuatro casos probados y dejar sin explicación
el registro de la ejecución, que es justo lo que hace auditable el proceso.

**Riesgo aceptado (D-79):** una asignación cuyo margen vence pasada su medianoche —inicio a las
23:30 con margen de 60 minutos— no se reporta, porque cuando vence ya es otro día. No hay turnos
nocturnos en esta entrega. La solución definitiva calculará con la fecha y hora completas del
inicio y del vencimiento, sin depender del día; está en la lista de versiones futuras.

**El instante de la ejecución es el de la llamada:** uno solo para todas las organizaciones y
asignaciones que esa llamada procesa, aunque terminar le tome más. Con él se evalúan las
condiciones, se cuentan los minutos y se escribe `detectado_en`.

Los minutos de retraso se cuentan desde el inicio comprometido hasta el instante de la ejecución,
sin fracción. La regla vive en un solo lugar del código y recibe el instante como dato, para
poder probarla con reloj controlado.

Clasificar una asignación y registrar su aviso (especificación `aviso-inicio`) **toman el mismo
candado sobre la asignación**. **Cada asignación se clasifica en su propia transacción:** el candado
dura lo que tarda esa asignación, no lo que tarda la organización, y así el aviso que espera ese
candado solo espera eso. Si el proceso de una organización falla a mitad, lo ya clasificado queda,
esa organización no envía correo en esa llamada, y la siguiente completa el resto sin duplicar,
por la unicidad del no reportado. **La condición 3 es la excepción al instante único:** se comprueba
con lo que hay en la base al tomar el candado, no en el instante de la llamada. Si el consultor
avisó mientras la llamada procesaba otras asignaciones, su aviso gana y no se reporta: es uno de
los dos resultados que admite HU-07.CA-20 (llegada tardía sin reporte). Las demás condiciones y
los minutos usan el instante de la llamada.

Origen: HU-07.CA-1, CA-2, CA-3, CA-4, CA-9; RF-9, D-35, D-68.

Ejemplo de todos los escenarios: inicio a las 08:00, margen de 60 minutos, intervalo de 5.

#### Scenario: sin aviso
- **CUANDO** corre la ejecución de las 09:05 y el consultor no ha avisado
- **ENTONCES** se crea su no reportado con 65 minutos de retraso

#### Scenario: en el instante del vencimiento
- **CUANDO** corre la ejecución de las 09:00 y el consultor no ha avisado
- **ENTONCES** no se crea nada todavía

#### Scenario: avisó dentro del margen
- **DADO** un aviso a las 08:59
- **CUANDO** corre la ejecución de las 09:05
- **ENTONCES** no se crea no reportado

#### Scenario: avisó después del margen y antes de la ejecución
- **DADO** un aviso a las 09:02
- **CUANDO** corre la ejecución de las 09:05
- **ENTONCES** no se crea no reportado; el aviso es llegada tardía con 62 minutos

#### Scenario: día no laborable
- **DADO** una asignación de lunes a viernes
- **CUANDO** corre una ejecución en sábado, en la zona horaria del cliente
- **ENTONCES** no se crea no reportado

#### Scenario: asignación no vigente
- **DADO** una asignación que empieza mañana, o que terminó ayer
- **CUANDO** corre una ejecución hoy
- **ENTONCES** no se crea no reportado

*Construido en HU-07.2 (30/11/2026):* `clasificarAsignacion` en `lib/no-reportado/regla.ts`, con
sus casos en `tests/unit/no-reportado.test.ts`. Los seis escenarios de arriba están, y además el
primer segundo después del vencimiento, los minutos sin fracción, los dos bordes de la vigencia
—el primer día y el último sí se reportan— y la fila cuya fecha es el día del cliente cuando en el
servidor ya es otro día.

**La condición 2 y los minutos no se escriben aquí: son el mismo cálculo que «puntual o llegada
tardía» de `aviso-inicio` y se toman de allí.** Es el mismo umbral de D-68 visto por sus dos
caras, y un solo lugar decide dónde está. Por lo mismo, la condición 1 usa las piezas de
`lib/aviso/regla.ts` —el día en una zona, la vigencia, el día laborable, la fecha comprobada antes
de compararla como texto—, que se exportaron en este ticket para no tener la aritmética de fechas
en dos sitios. **El módulo de HU-06.2 sí cambió de comportamiento al hacerlo, y se declara**
*(corregido el 30/11/2026 por el hallazgo 8 de la ronda 1 de Thibaut: aquí decía que no cambió, y
daba como prueba sus 58 casos en verde)*: `partesEnZona` comprueba el instante antes de
formatearlo, así que un `Date` inválido se detiene nombrando el instante en vez de informarse como
«la zona no existe». Los 58 casos siguieron en verde porque ninguno cubría esa entrada, de modo que
ese verde no probaba equivalencia. La regresión es el caso **N28** de `tests/unit/aviso.test.ts`,
que fue el caso **59** de esa suite; desde este lado la cubre N21. *(La suite está hoy en **65**:
cuatro posteriores a N28 son los del calendario —P28, N29, N30 y N31— y dos, el piso del año
—N32 y P29—. El «59» que esta frase decía como total describía el estado intermedio entre los dos
primeros cambios; corregido el 30/11/2026 por el hallazgo del conteo de la ronda 2 de Thibaut.)*

**Límite declarado:** la excepción al instante único —la condición 3 se comprueba con lo que hay
en la base al tomar el candado, no en el instante de la llamada— **no se puede cumplir ni
incumplir desde aquí**: esta regla recibe los avisos como lista ya leída y no sabe cuándo se
leyeron. Quien ejecuta (HU-07.3) tiene que leerlos dentro de la transacción de esa asignación. Lo
mismo con «cada asignación en su propia transacción» y con el candado compartido: esta regla
clasifica una asignación y nada más. Lo que esos límites cubren es parte de HU-07.3 y de la
concurrencia de HU-07.6, no de este ticket.

**Rojo primero, medido 1 a 1:** las 41 pruebas pasaron a la primera, así que se rompieron quince
controles del producto, uno por uno, declarando antes qué casos debían ponerse en rojo. Los quince
se cazaron. La tabla y las dos cosas que la medición enseñó están en la cabecera de la suite.

### Requirement: Un no reportado por asignación y día

El sistema DEBE garantizar en la base que hay como máximo un no reportado por asignación y día.
Una persona ya reportada hoy por una asignación no vuelve a clasificarse por ella ese día.

Origen: HU-07.CA-6, RF-10.

#### Scenario: ejecuciones siguientes
- **DADO** un no reportado creado a las 09:05
- **CUANDO** corren las ejecuciones de las 09:10 y las 09:15
- **ENTONCES** sigue habiendo una sola fila, con su hora y sus minutos originales

#### Scenario: intento de duplicar en la base
- **CUANDO** se intenta insertar otro no reportado de la misma asignación y fecha
- **ENTONCES** la base lo rechaza

### Requirement: Ejecución recurrente

El sistema DEBE correr la clasificación de forma recurrente, sin que nadie la pida:

- Un disparador programado llama cada 5 minutos a una operación interna del sistema.
- En cada llamada se procesa cada organización cuyo intervalo corresponde. Se toman los minutos
  transcurridos desde las 00:00 del 01/01/1970 en tiempo universal hasta el instante de la
  llamada, bajados al múltiplo de 5; la organización se procesa si ese número es múltiplo de su
  intervalo. La referencia es una sola y no depende de la hora del día ni de ninguna zona, de modo
  que vale igual para un intervalo de 15 que para uno de 90.
- Las organizaciones se procesan una por una, cada una con sus parámetros. Si el proceso de una
  falla, las demás se procesan igual, y la respuesta dice cuál falló y por qué.
- Con el sistema en servicio y el disparador llamando a su hora, `detectado_en` —el instante de la
  llamada que lo detecta— queda como máximo un intervalo después del vencimiento del margen.

**Límite declarado del plazo (decisión 11, aprobada en D-84; ampliado por la decisión 35, aprobada en D-86).** El
plazo de un intervalo lo cumple `detectado_en` **solo si el disparador llama a su hora**. A él se
suman dos tiempos que el sistema no acota:

1. **El retraso del disparador:** si llama tarde, `detectado_en` se corre lo mismo.
2. **Lo que tarda la llamada en llegar a esa organización:** la fila aparece en la base después
   de `detectado_en`, lo que tarden en procesarse, una por una, las organizaciones anteriores de
   esa llamada y la propia. Ese tiempo es acumulado, no el de cada organización por separado.

Si una llamada tarda más que un intervalo, además, la siguiente salta las organizaciones que esa
todavía procesa (requisito «Protección de la ejecución recurrente», punto 5) y la detección se
retrasa más — **salvo que la siguiente llegue cuando el turno ya caducó** (15 minutos, D-130):
entonces no la salta, la retoma, y las dos la procesan a la vez. Es la excepción declarada en
«Riesgos aceptados». *Corregido el 01/12/2026 (hallazgo 6 —MEDIO— de la ronda 2 de Thibaut sobre
el tramo 8): la frase decía que la siguiente siempre la salta, y D-130 no se había propagado aquí.*
Esta entrega tiene dos organizaciones y pocas decenas de asignaciones, y no se fija
un tope de tiempo. **Para que no pase en silencio:** la respuesta de la llamada anota cuánto pasó
desde el minuto de la rejilla en que cae la llamada, cuánto tardó cada organización y cuánto había
pasado desde el inicio de la llamada al terminarla, y cada vez que una llamada salta una
organización porque su turno está tomado. **Solo la respuesta:** el registro del servidor recibe
únicamente los fallos —de cada organización, la organización, el paso y el código del motor; si lo
que falla es que le falta un parámetro vigente, la organización, qué parámetro y a qué fecha (caso
N16 de `tests/unit/orquestacion.test.ts`); y de la ruta, cuando la llamada no arranca o se detiene entera, el error completo, que solo puede ser de
configuración (nombra la variable, nunca su valor), del instante o de la lectura de organizaciones
(sin columnas de personas); comprobado leyendo el código el 01/12/2026, sin prueba que lo fije—, y no hay registro
persistente (más abajo, «Lo que la respuesta anota y lo que NO queda guardado»). *Corregido el
01/12/2026 (revisión interna de las correcciones de la ronda 2 de Thibaut del tramo 8, MEDIO-5):
decía «la respuesta y el registro de la ejecución anotan», y el código solo registra los fallos.*
*Corregido otra vez el 01/12/2026 (hallazgo 2 —MEDIO— de la ronda 3 de Thibaut sobre el tramo 8): la
falta de un parámetro vigente no dejaba nada en el registro del servidor, contra el escenario
«organización sin parámetro vigente»; se corrigió el código, no el escenario.*

*Corregido el 01/12/2026 (hallazgo 9 —MEDIO— de la ronda 1 de Thibaut sobre el tramo 8).* Decía que
se anotaba «con cuánto retraso llamó el disparador respecto de su minuto», y **eso no se puede
medir con lo que la ruta recibe:** no le llega el instante en que el disparador **debía** llamar,
así que lo anotado es la distancia al múltiplo de cinco inmediatamente anterior
(`desfaseEnLaRejillaEnMs`). **Mide bien un retraso menor que un paso de la rejilla, y no distingue
uno mayor:** una llamada de las 09:05 que llega a las 09:11 anota un minuto, no seis. Lo fija como
límite el caso P23 de `tests/unit/orquestacion.test.ts`. Para versiones futuras (D-48): que el
disparador mande en la petición el instante programado de esa llamada, y la ruta anote la resta.
Lo mismo con el salto: decía «porque otra la está procesando», y un turno tomado puede ser también
el de una llamada anterior que no lo pudo soltar (hallazgo 10); ese caso ahora se anota en la
respuesta de la llamada que no pudo soltarlo.

**Intervalo sin tope (riesgo aceptado en D-58, RA-8 del PRD).** El intervalo no tiene máximo. Con
uno largo, una organización puede no procesarse entre el vencimiento del margen y el fin del día de
la asignación; como solo se evalúa el día en curso, ese no reportado no se crea nunca. Lo cubre
mientras tanto que en esta entrega el intervalo es 5, no hay ninguno con fecha futura y nadie en
servicio puede escribir otro (medido en la base local el 02/12/2026); una migración o carga que lo
cambie tiene que mirar este riesgo. *Corregido el 02/12/2026 (revisión interna de las correcciones de
la ronda 3, M3): daba como razón que no existe la operación para cambiarlo (HU-11), y no basta.*

Origen: HU-07.CA-1, HU-07.CA-15, RNF-3, D-51; excepción de la Definition of Done para HU-07.3.

#### Scenario: plazo
- **CUANDO** vence el margen de una asignación sin aviso, el sistema está en servicio y el disparador llama a su hora
- **ENTONCES** `detectado_en` es el instante de la llamada que lo detectó, y la diferencia con el vencimiento no pasa de un intervalo aunque el proceso de esa llamada tarde

#### Scenario: dos organizaciones con parámetros distintos
- **DADO** una organización con intervalo 5 y otra con intervalo 15
- **CUANDO** corre la llamada de las 09:05
- **ENTONCES** se procesa la primera y no la segunda; en la de las 09:15 se procesan las dos

#### Scenario: intervalo mayor que una hora
- **DADO** una organización con intervalo 90
- **CUANDO** corren las llamadas de un día completo
- **ENTONCES** se procesa 16 veces, cada 90 minutos exactos, sin importar a qué hora empezó el día

#### Scenario: una organización falla
- **DADO** dos organizaciones, y el proceso de la primera falla
- **CUANDO** corre la llamada
- **ENTONCES** la segunda queda procesada y la respuesta nombra a la que falló

#### Scenario: una organización con 1.000 asignaciones o más
- **DADO** dos organizaciones a las que les toca, y la primera tiene 1.000 asignaciones o más, contando las terminadas
- **CUANDO** corre la llamada
- **ENTONCES** la primera sale como fallo sin clasificar a nadie, y la segunda queda procesada (D-154)

### Requirement: Protección de la ejecución recurrente

El sistema DEBE proteger la operación interna así (punto E-6):

1. **Credencial propia.** Solo se ejecuta si la llamada trae un secreto del sistema, que no es la
   credencial de ninguna persona. La comparación no depende de cuántos caracteres coinciden.
2. **Dónde vive.** En las variables del servidor y en el almacén de secretos del disparador. Nunca
   en el repositorio ni en el navegador.
3. **Cómo se cambia.** Reemplazándolo en los dos lugares; no hace falta tocar el código.
4. **Qué alcance tiene.** Solo dispara la clasificación y el correo. Para armar el correo el
   sistema lee datos de personas; **la respuesta de la operación no devuelve ninguno**: trae
   conteos por organización.
5. **Ejecuciones repetidas o simultáneas.** Una organización no se procesa dos veces a la vez: si
   una ejecución la está procesando, la otra la salta y lo dice. **Con una excepción declarada
   (D-130):** si una ejecución pasa de 15 minutos, su turno caduca y otra puede retomarlo; está en
   «Riesgos aceptados», con lo que la cubre. Una llamada repetida no duplica
   ningún no reportado ni ninguna marca, por la unicidad del no reportado y por la marca de
   notificado. **Un correo sí puede repetirse:** el caso de D-82, cuando el servicio de correo lo
   aceptó y la marca no llegó a guardarse (requisito «Correo agrupado al supervisor»).

Origen: excepción de la Definition of Done para HU-07.3; punto E-6.

**Por comprobar al construir HU-07.3:** que el disparador programado del servicio de base de datos
puede llamar a la operación con un secreto guardado en su almacén. No se ha probado. Si no puede,
se usa otro disparador y esta especificación se corrige antes de escribir el código.

⚠️ **ESTO SIGUE SIN COMPROBAR, Y EL CÓDIGO YA SE ESCRIBIÓ (01/12/2026).** Se dice aquí en vez de
dejarlo pasar: la frase de arriba pedía comprobarlo *antes*, y el orden no se cumplió. La
comprobación pide entrar al panel del servicio, que es acceso de la Dirección. **Desde D-145
(02/12/2026) es riesgo aceptado en esta entrega:** no hay despliegue, y se comprueba antes de que el
producto opere con datos reales. **Qué se apoya en ella y qué no:** la ruta y el recorrido no dependen de
qué disparador llame —la compuerta es el secreto en una cabecera, y eso lo puede mandar cualquier
disparador que sepa hacer una petición—, así que lo que cambiaría si el disparador del servicio no
sirve es **quién llama**, no lo construido. Por eso no se detuvo la construcción; pero el requisito
no se puede declarar cerrado hasta comprobarlo, y mientras no se compruebe **nada dispara la
ejecución en el sistema desplegado**.

**Lo que se construyó, y qué resolvió de lo que D-126 dejó abierto.** La decisión fijó que toda
lectura pasa por una operación y dejó para la construcción «cuántas operaciones son y qué devuelve
cada una». Las que ese ticket construyó para **leer lo que clasifica y manejar el turno** son cinco, agrupadas por **qué datos mueve cada una** y no
por cuántas tablas toca, porque el punto E-6 es sobre los datos. **En total son nueve** las que ejecuta
la credencial del sistema y ninguna persona: estas cinco, `registrar_no_reportado`, la de la marca y
las dos del correo, que siguen abajo. *(Medido en el catálogo el 03/12/2026. Corregido ese día,
hallazgo 10 —MEDIO— de la ronda 1 de Thibaut sobre el tramo 9: decía «Son cinco» y la misma sección
sumaba más.)*

| Operación | Qué devuelve | Qué datos mueve |
|---|---|---|
| `organizaciones_de_la_ejecucion()` | Las organizaciones con su zona y sus parámetros, sin elegir el vigente | Ninguno de personas |
| `asignaciones_de_la_organizacion(uuid)` | Las asignaciones con horario y la zona y el alias de su cliente | **Sí: el alias del cliente** |
| `movimientos_de_la_organizacion(uuid,date,date)` | Avisos y no reportados del rango, con una etiqueta de tipo | Identificadores y fechas |
| `tomar_turno_de_la_organizacion(uuid,integer)` | Sí o no (punto 5) | Ninguno |
| `soltar_turno_de_la_organizacion(uuid)` | Nada | Ninguno |

**Y otra, que no lee: escribe la marca de notificado** (D-129, 01/12/2026).
`marcar_no_reportado_notificado(uuid,uuid,timestamptz)` recibe la organización, el no reportado y
el instante en que el servicio de correo aceptó el mensaje, y pasa `notificado_en` de nulo a ese
instante en **esa** fila de **esa** organización. Responde `marcado`, o `ya-estaba` si la fila ya
tenía marca, sin cambiarla: es el reintento de D-82. Hace exactamente lo que hacía el `UPDATE`
directo y nada más. No mueve datos de personas, y sus mensajes de error no repiten el identificador
que les llegó.

**Y dos más, para el correo** (HU-07.4, 02/12/2026), con la misma regla de D-126: la credencial las
ejecuta y sigue sin leer ninguna tabla. `no_reportados_por_notificar(uuid,timestamptz)` recibe la
organización y el instante de la ejecución, y devuelve los no reportados de **esa** organización sin
notificar, detectados desde 24 horas antes de ese instante —el borde entra— y cuyo supervisor está
activo y conserva el rol de supervisor (D-148). **Es la que más datos de personas mueve:** de cada uno, los seis del correo, más el
identificador de la fila y el correo del supervisor, que son para enviarlo y marcarlo. Nada más del
usuario. `vencidos_sin_notificar(uuid,timestamptz)` devuelve solo **cuántos** pasaron ese tope sin
notificar. Las dos se detienen con mensaje propio si falta la organización, o si el instante no está
entre 0001-01-02 00:00Z, que entra, y 9999-12-31 00:00Z, que no entra (D-153).

**El tope de 1.000 filas de la API** (D-154, 03/12/2026). La API corta toda lista en 1.000 filas sin decirlo
(`max_rows`, en `supabase/config.toml`), y `asignaciones_de_la_organizacion` devuelve también las
terminadas. Si esa lista llega a 1.000, la lectura se detiene: la organización sale como fallo, sin
clasificar a nadie, y las demás siguen. Antes, las que faltaran no se clasificaban y la organización salía
«procesada». Un corte en los movimientos no altera lo que se escribe: la base vuelve a mirar al registrar.
**Límite declarado:** la lista de organizaciones no se comprueba. Casos N25 y N26 de
`tests/unit/separacion-sistema.test.ts` y N18 de `tests/unit/orquestacion.test.ts`. N26 exige que el tope
escrito en el código sea el `max_rows` de la sección `[api]` de la configuración —no una clave con ese
nombre en otra sección: hallazgo 1 de la ronda 2 del tramo 10, visto fallar el 09/12/2026 con
`max_rows` movido a `[db]`—: con uno menor, una lista cortada quedaría por
debajo del tope y pasaría por completa, y N25 y N18 seguirían en verde porque usan un cliente falso
(hallazgo 1 de la ronda 1 del tramo 10, visto fallar el 08/12/2026 con `max_rows = 500`). El corte de la
API se lee en la configuración; no se reprodujo contra la base, y la de un proyecto desplegado se fija en
su panel, que N26 no ve.

El turno vive en `public.turno_de_ejecucion` y **no** en un candado de consejo del motor: el de
transacción muere al terminar la transacción —y cada llamada del cliente oficial es la suya—, y el
de sesión vive en una conexión que el repartidor no garantiza. **Cuánto dura el turno antes de que
otra ejecución lo retome es una decisión de este ticket y no del requisito:** son tres pasos de la
rejilla (15 minutos), declarados en `CADUCIDAD_DEL_TURNO_EN_MINUTOS`. ~~y **esperan confirmación de
la Dirección**.~~ **Aprobados por la Dirección el 01/12/2026 (D-130), con la excepción al punto 5
que eso trae, declarada en «Riesgos aceptados».**

**Riesgo aceptado nuevo, con su cobertura dicha:** soltar el turno no comprueba quién lo tiene,
porque el turno no guarda quién lo tomó. Si una llamada se pasa de la caducidad, otra retoma el
turno y la primera lo suelta después, suelta el de la segunda. Lo cubre mientras tanto que una
doble pasada **no duplica ningún no reportado** —lo impide la unicidad por asignación y día— y a lo
sumo repite un correo, que es el caso que D-82 ya acepta. Cerrarlo pide que el turno lleve marca de
quién lo tiene; entra en la lista de versiones futuras.

~~**Residuo declarado de D-126:** la credencial del sistema conserva el `SELECT` de `no_reportado`,
que la marca de notificado necesita hasta que tenga su propia operación (tramo 9). Medido el
01/12/2026: quitándolo caen los casos P8 y N13 a N17 de `tests/base/prueba-no-reportado.py`.~~
**Cerrado por D-129 el mismo 01/12/2026, antes del tramo 9.** La revisión adversarial del tramo 8
mostró que el residuo no estaba acotado: con `rolbypassrls`, ese `SELECT` leía los no reportados de
**todas** las organizaciones, y el `INSERT` que seguía puesto creaba uno sin el candado ni la
condición 3. La marca tiene ahora su operación (arriba), y la credencial del sistema perdió los tres
privilegios (migración `20261201231500_marca_de_notificado`). Los casos P8, N10d y N13 a N18 prueban
desde entonces el disparador como dueño de la tabla, y P18, P19 y N28 a N33 la operación y los
privilegios.

**Lo que la respuesta anota y lo que NO queda guardado.** La respuesta trae la distancia de la
llamada al minuto de la rejilla en que cae (`desfaseEnLaRejillaEnMs`), cuánto tardó cada
organización y cuánto la llamada entera, como pide el límite del plazo. ⚠️ La distancia **no es el
retraso del disparador** cuando pasa de un paso de la rejilla: una llamada de las 09:05 que llega a
las 09:11 anota un minuto, no seis (límite del plazo, arriba; caso P23). *Corregido el 01/12/2026
(hallazgo 5 —MEDIO— de la ronda 2 de Thibaut sobre el tramo 8): decía «el retraso del disparador
respecto de su minuto», la frase que el hallazgo 9 de la ronda 1 había corregido más arriba sin
corregirla aquí.* ⚠️ Pero **no hay registro persistente**: esos números viven en la
respuesta que recibe quien llamó, y un fallo solo se escribe en el registro del servidor. Si el
requisito quiere poder mirar hacia atrás —«cada vez que una llamada salta una organización»—, hace
falta una tabla, y no está en este ticket: es un riesgo aceptado (D-138).

#### Scenario: sin credencial
- **CUANDO** llega una llamada sin el secreto, o con uno incorrecto
- **ENTONCES** se rechaza, no se clasifica nada y no se envía ningún correo

#### Scenario: con la sesión de una persona
- **CUANDO** una persona con sesión, de cualquier rol, llama a la operación sin el secreto
- **ENTONCES** se rechaza

#### Scenario: llamada repetida
- **DADO** que el servicio de correo aceptó y confirmó los mensajes de la primera llamada, y sus no reportados ya quedaron marcados con `notificado_en`
- **CUANDO** la misma llamada llega otra vez
- **ENTONCES** hay los mismos no reportados y los mismos correos que con una sola

#### Scenario: dos a la vez
- **CUANDO** dos llamadas procesan la misma organización al mismo tiempo
- **ENTONCES** solo una la procesa y la otra informa que la saltó

### Requirement: Recuperación tras una caída

El sistema DEBE, cuando vuelve después de haber estado fuera de servicio, reportar en la primera
ejecución que procese cada organización —la primera llamada que coincide con su intervalo— lo que
quedó pendiente de ese día: la clasificación mira el día en curso de cada
asignación completo, no solo el último intervalo.

Origen: HU-07.CA-11, RNF-4, RA-6.

**Límite que el backlog ya acepta:** puede aparecer quien no pudo avisar porque la aplicación no
estaba disponible, y puede repetirse un correo.

*Probado de punta a punta en HU-07.5 (02/12/2026), con reloj controlado:*
`tests/integration/clasificacion.test.ts` recorre el ejemplo de inicio 08:00, margen 60 e intervalo 5
(08:59, 09:00, 09:02 y sin aviso), la caída de 08:55 a 10:30 y que lo de ayer no se recupera. Pasa por
`middleware.ts`, la ruta, la base real y el buzón de prueba. **Límites declarados:** el aviso se
siembra, porque la operación que lo registra exige un instante cercano al reloj de la base (D-127);
quedan fuera el aviso posterior y la concurrencia (recorte v6); y la prueba llama a las dos funciones
sin levantar el servidor, así que no prueba el `matcher` ni el enrutado de Next. *(Este último,
agregado el 03/12/2026: hallazgo 5 —MEDIO— de la ronda 1 de Thibaut sobre el tramo 9.)* Por HTTP, con el
servidor en marcha, se llamó a mano el 02/12/2026 (`readme.md`, sección 2.6).

#### Scenario: caída durante el vencimiento
- **DADO** que el sistema no corrió ninguna ejecución entre las 08:55 y las 10:30
- **CUANDO** corre la de las 10:30 y el consultor no ha avisado
- **ENTONCES** se crea su no reportado, con 150 minutos de retraso

#### Scenario: lo de ayer no se recupera
- **DADO** que el sistema estuvo caído todo el día de ayer
- **CUANDO** corre la primera ejecución de hoy
- **ENTONCES** no se crea ningún no reportado con fecha de ayer

### Requirement: Correo agrupado al supervisor

El sistema DEBE, al terminar la clasificación de una organización, enviar a cada supervisor **un
solo correo** con los no reportados de las asignaciones que él supervisa que estén sin notificar y
se hayan detectado desde 24 horas antes del instante de la ejecución.

**Decidido aquí:** el tope de 24 horas. Sin tope, un no reportado que nunca pudo notificarse
saldría semanas después; con el día en curso como tope, uno rechazado cerca de la medianoche no
saldría nunca. **Hacia adelante no hay tope (D-150):** uno con detección posterior al instante de la
ejecución también sale, porque callarlo hasta esa hora sería un silencio. **El tope incluye su borde:** un no reportado detectado exactamente 24 horas antes
del instante de la ejecución todavía se envía; uno detectado antes de ese instante, no. Los que
pasan el tope sin notificar no se envían y se cuentan aparte en la respuesta de la ejecución.

- Si un supervisor no tiene ninguno, no recibe correo.

**Decidido aquí: «ningún no reportado nuevo» de HU-07.CA-7 se lee como «ninguno sin notificar
dentro del tope».** Así no chocan CA-7 y CA-10: un correo que falló sale en la ejecución siguiente
aunque esa no clasifique a nadie nuevo (CA-10), y nunca sale un correo vacío ni uno con no
reportados ya notificados, que es lo que CA-7 protege.

- El correo trae solo a sus supervisados, y solo de su organización. Como la ejecución usa la
  credencial del sistema, que no pasa por las reglas de la base, **la separación aquí la pone el
  código**: cada organización se procesa por separado, y toda lectura de esa vía lleva el filtro
  de la organización que se está procesando, en un solo lugar.
- Cuando el servicio de correo acepta el mensaje, esos no reportados quedan marcados con
  `notificado_en`. Si no lo acepta, quedan sin marcar y entran en el correo de la ejecución
  siguiente.
- A un usuario inactivo no se le envía correo.
- **Al supervisor que ya no tiene el rol de supervisor tampoco se le envía (D-148)**, aunque siga
  activo y conserve otro rol. Su no reportado queda generado y sin notificar, y pasado el tope cuenta
  como vencido. El rol solo se puede quitar cuando las asignaciones que supervisa ya terminaron, así
  que esto alcanza a los no reportados de una asignación terminada que sigan sin notificar.
- **Excepción a las dos reglas anteriores (D-149):** el rol y la actividad se miran una vez, al leer lo
  que falta notificar. Quien los pierda entre esa lectura y el envío recibe el correo de esa llamada.
- La dirección no recibe este correo.
- El proceso no sabe por dónde viaja el reporte: usa un canal de salida con una sola
  implementación, el correo.

Origen: HU-07.CA-5, CA-6, CA-7, CA-8; HU-03.CA-4; RF-10, D-47, D-82.

**Correo aceptado sin confirmación (punto E-5, D-82).** Si el servicio de correo acepta el mensaje
y su confirmación no llega al sistema, **o llega pero el sistema cae antes de guardar la marca**,
los no reportados quedan sin marcar y el correo sale otra vez en la ejecución siguiente: se
prefiere un correo repetido a un silencio. Es una excepción a
HU-07.CA-6, que solo admitía la repetición tras una caída (HU-07.CA-11).

*Construido en HU-07.4 (02/12/2026):* el tope de 24 horas y el supervisor activo y con su rol (D-148)
los decide la operación `no_reportados_por_notificar`; qué dice cada correo, `lib/no-reportado/correo.ts`; el canal,
`lib/no-reportado/canal-smtp.ts` (SMTP configurable, D-144); y el enganche,
`lib/no-reportado/orquestacion.ts`, después de clasificar y antes de soltar el turno. El asunto lleva
la fecha de hoy de la organización. Una organización cuyo estado es «fallo» no envía correo en esa
llamada. Un canal mal configurado no detiene la clasificación: sus correos cuentan como fallidos. La
respuesta agrega cuatro conteos: enviados, fallidos, marcas que no se guardaron y vencidos sin
notificar. Pruebas: `tests/base/prueba-lecturas-del-correo.py` (22 casos), `tests/unit/correo.test.ts`
(23) y, contra el buzón de prueba, `tests/integration/correo.test.ts`. **Límites declarados:** no se
probó la entrega por un proveedor real ni el cifrado; y la API corta una lista en 1.000 filas, así
que con más de 1.000 sin notificar en una organización los demás saldrían en la llamada siguiente.

#### Scenario: varios supervisados en una ejecución
- **DADO** tres supervisados del mismo supervisor sin aviso
- **CUANDO** corre la ejecución que los clasifica
- **ENTONCES** el supervisor recibe un correo con los tres

#### Scenario: nada nuevo
- **DADO** un supervisor cuyos no reportados de hoy ya están notificados
- **CUANDO** corre la ejecución siguiente
- **ENTONCES** no recibe ningún correo

#### Scenario: solo los suyos
- **DADO** dos supervisores de la misma organización, cada uno con un supervisado sin aviso
- **CUANDO** corre la ejecución
- **ENTONCES** cada uno recibe un correo con su supervisado y no con el del otro

#### Scenario: dos organizaciones en la misma ejecución
- **DADO** dos organizaciones, cada una con un supervisor y un supervisado sin aviso, con clientes, nombres y teléfonos distintos
- **CUANDO** corre una ejecución que procesa las dos
- **ENTONCES** cada supervisor recibe un correo con su supervisado y ningún nombre, cliente ni teléfono de la otra organización

#### Scenario: el servicio de correo rechaza
- **CUANDO** el servicio de correo no acepta el mensaje
- **ENTONCES** los no reportados quedan creados y con `notificado_en` nulo

#### Scenario: aceptado, pero la confirmación se pierde
- **DADO** que el servicio de correo aceptó el mensaje de un supervisor y su confirmación no llegó al sistema
- **CUANDO** corre la ejecución siguiente
- **ENTONCES** esos no reportados siguen con `notificado_en` nulo y salen otra vez en el correo de ese supervisor

#### Scenario: el correo que falló sale aunque no haya nada nuevo
- **DADO** un no reportado cuyo correo fue rechazado, y ningún otro supervisado del mismo supervisor sin aviso
- **CUANDO** corre la ejecución siguiente y no clasifica a nadie nuevo
- **ENTONCES** el supervisor recibe un correo con ese no reportado

#### Scenario: rechazado cerca de la medianoche
- **DADO** un no reportado cuyo correo fue rechazado en la ejecución de las 23:55 en la zona del cliente
- **CUANDO** corre la ejecución de las 00:00 del día siguiente
- **ENTONCES** ese no reportado sale en el correo de esa ejecución

#### Scenario: pasó el tope
- **DADO** un no reportado sin notificar detectado hace más de 24 horas
- **CUANDO** corre una ejecución
- **ENTONCES** no se envía, y la respuesta de la ejecución lo cuenta como vencido sin notificar

#### Scenario: en el borde exacto del tope
- **DADO** un no reportado sin notificar detectado a las 09:05 del martes
- **CUANDO** corre la ejecución de las 09:05 del miércoles
- **ENTONCES** todavía sale en el correo

#### Scenario: detectado después del instante de la ejecución
- **DADO** un no reportado sin notificar con `detectado_en` posterior al instante de la ejecución
- **CUANDO** corre esa ejecución
- **ENTONCES** sale en el correo, y no cuenta como vencido (D-150)

#### Scenario: supervisor inactivo
- **DADO** un supervisor con `activo` en falso cuando se lee lo que falta notificar
- **CUANDO** su supervisado es clasificado
- **ENTONCES** no se le envía correo y el no reportado queda sin notificar

#### Scenario: supervisor sin el rol
- **DADO** un no reportado sin notificar de una asignación que ya terminó, cuyo supervisor sigue activo y, cuando se lee lo que falta notificar, ya no tiene el rol de supervisor y conserva el de consultor
- **CUANDO** corre una ejecución dentro de las 24 horas
- **ENTONCES** no se le envía correo y el no reportado queda sin notificar

#### Scenario: asignación terminada, supervisor con el rol
- **DADO** el mismo no reportado, con su supervisor activo y con el rol de supervisor
- **CUANDO** corre una ejecución dentro de las 24 horas
- **ENTONCES** recibe el correo con ese no reportado

### Requirement: Contenido mínimo del correo

El sistema DEBE incluir de cada no reportado solo estos seis datos: fecha, nombre, cliente, hora
comprometida en la zona horaria del cliente, minutos de retraso y teléfono de contacto. No lleva
documento de identidad, datos de salud ni ningún otro dato de la persona. Los textos que vienen de
los datos —nombre, cliente, teléfono— se escriben en el correo como texto: nada de lo que
contengan se interpreta como formato ni como enlace.

**Decidido aquí: el correo se envía solo como texto sin formato**, sin ninguna parte con formato.
Así ninguna marca de los datos —enlace, imagen, estilo o cualquier otra— puede cargar contenido
remoto ni cambiar cómo se ve el correo: no hay dónde interpretarla. **Límite declarado:** algunos
lectores de correo convierten en enlace un texto que parece una dirección web o un teléfono; eso lo
hace el lector, no el sistema.

Origen: HU-07.CA-2, HU-07.CA-17, RNF-6.

**Excepción a HU-07.CA-17, aprobada por la Dirección (D-84):** la fecha se suma a los cinco datos
de HU-07.CA-2 porque, con el reintento de 24 horas, un correo puede traer no reportados de dos días
distintos. La fecha no es un dato de la persona.

#### Scenario: los seis datos
- **CUANDO** se arma el correo de un no reportado
- **ENTONCES** trae los seis datos, con la fecha y la hora en la zona del cliente

#### Scenario: nada más
- **CUANDO** se arma el correo
- **ENTONCES** no contiene el correo electrónico del consultor ni ningún otro campo del usuario

#### Scenario: textos con marcas de formato
- **DADO** un consultor cuyo nombre, el alias de su cliente y su teléfono guardados contienen etiquetas de enlace, de imagen y de estilo
- **CUANDO** se arma el correo
- **ENTONCES** el correo no tiene ninguna parte con formato, y las etiquetas aparecen tal cual, como texto

### Requirement: El no reportado se conserva

El sistema DEBE conservar el no reportado aunque la persona avise después. No se borra, y sus
datos —asignación, fecha, `detectado_en` y `minutos_retraso`— no cambian nunca. Lo único que
cambia en la fila es `notificado_en`, una sola vez, de nulo al instante en que el servicio de
correo aceptó el mensaje, y lo cambia el sistema.

Origen: HU-07.CA-14, RF-13. El escenario está en `aviso-inicio`, requisito «El aviso después de
haber sido reportado».

#### Scenario: aviso posterior
- **DADO** un no reportado de hoy
- **CUANDO** el consultor avisa después
- **ENTONCES** la fila conserva su asignación, su fecha, su `detectado_en` y sus `minutos_retraso`

#### Scenario: ninguna persona lo quita
- **CUANDO** un usuario de cualquier rol intenta editar o quitar un no reportado
- **ENTONCES** la base lo rechaza y la fila queda igual

#### Scenario: tampoco el sistema
- **CUANDO** la credencial del sistema intenta quitar un no reportado, cambiar sus minutos o su `detectado_en`, o cambiar un `notificado_en` que ya tiene valor
- **ENTONCES** la base lo rechaza y la fila queda igual

#### Scenario: la marca de notificado
- **CUANDO** la credencial del sistema pasa `notificado_en` de nulo a un instante, por la operación de la marca (D-129)
- **ENTONCES** se acepta, y una segunda marca de la misma fila responde que ya estaba y no la cambia

#### Scenario: el sistema no toca la tabla directamente
- **CUANDO** la credencial del sistema intenta leer, insertar o cambiar un no reportado sin pasar por sus operaciones
- **ENTONCES** la base lo rechaza por falta de permiso (D-129)

## Decisiones de diseño

| Punto | Decisión | Fundamento |
|---|---|---|
| E-1 · fecha de los parámetros | Zona horaria propia de la organización, en «Parámetro vigente». **Decidido por la Dirección: D-81** | Sin una fecha única, dos ejecuciones cercanas a la medianoche podrían usar valores distintos; la del servidor cambia de día por la tarde |
| E-2 · fecha de la consulta | No aplica en esta entrega: la consulta (HU-10) está diferida. Queda para su especificación | D-73 |
| E-5 · correo aceptado sin confirmación | Se repite, en «Correo agrupado al supervisor». **Decidido por la Dirección: D-82** | Un silencio deja a una persona sin la llamada |
| E-6 · credencial de la ejecución | Requisito «Protección de la ejecución recurrente» | Excepción escrita de la Definition of Done |
| E-9 · quién suple al supervisor desactivado | No aplica en esta entrega: la suplencia (HU-07.7) está diferida. Se decide cuando se construya | D-73 |
| Registro de la ejecución | La respuesta de la operación lleva, por organización, cuántos no reportados nuevos hubo, cuántos correos salieron, cuántos fallaron y cuántos no reportados pasaron de 24 horas sin notificar. El registro del servidor lleva solo los fallos: por organización, la organización, el paso y el código del motor —o, si le falta un parámetro vigente, cuál y a qué fecha—; y, desde la ruta, el error completo cuando la llamada no arranca o se detiene entera (configuración, instante o lectura de organizaciones; «Ejecución recurrente»). Sin datos de personas en ninguno de los dos. *Corregido el 01/12/2026 (revisión interna de las correcciones de la ronda 2, MEDIO-5): decía que el registro del servidor llevaba también los conteos* | Permite ver un correo que no salió, mientras no exista el reintento garantizado |

## Riesgos aceptados

| Riesgo | Decisión | Qué lo cubre mientras tanto |
|---|---|---|
| Fecha de los parámetros frente a clientes en otra zona (E-1) | D-48, D-58 | Una sola regla de fecha por organización: el resultado es siempre el mismo |
| El margen que vence pasada la medianoche no se reporta | D-79 | Los datos de esta entrega no tienen turnos nocturnos |
| El intervalo no tiene tope: uno largo puede dejar sin detectar el no reportado de un día (requisito «Ejecución recurrente») | D-58 (RA-8) | El intervalo de esta entrega es 5, no hay ninguno con fecha futura y nadie en servicio puede escribir otro; una migración o carga que lo cambie mira este riesgo |
| Que el correo se entregue o se lea no lo garantiza el producto | RA-3 | Que un correo de ejemplo llegue al buzón de prueba, en local (H-4, D-147). No prueba la entrega por un proveedor real |
| La **siembra** de las pruebas con datos usa `current_date` —la fecha del servidor, en UTC— en fechas de arranque, avisos y vigencias, mientras el producto cuenta el día por la zona de la organización o del cliente (hallazgo B10, 30/11/2026) | Riesgo aceptado en el tramo 7 | Medido una a una el 30/11/2026: ninguna siembra que **alcance** una comparación con zona está cerca del borde — las de `fin` son nulas, de −10 días o ya escritas en la zona del cliente, y donde las dos fechas podrían chocar el motor corta antes por la restricción de valor (comprobado en PostgreSQL 17.6). Lo que cierra la puerta hacia adelante, **y solo donde se puso**, es el `motivo` de `rechaza()`: un caso que pasara por la razón equivocada sale en rojo y la nombra. **Alcance real, contado el 30/11/2026:** `motivo` tiene valor por omisión `""`, así que no es obligatorio; de las 24 llamadas a `rechaza()` de `tests/base/prueba-no-reportado.py`, **6 lo pasan** —las de parámetros, que son las que B10 tocaba— y `rechaza_por_privilegio()` exige `permission denied` por construcción, que es su motivo; **las demás siguen aceptando cualquier rechazo**. Exigir `motivo` en la firma y separar los pocos casos que de verdad deban aceptar cualquier error es deuda abierta, y va en **H-5** con el resto de la deuda del tramo 5. La otra deuda es escribir toda siembra en la zona que el producto usa, y se salda cuando se toquen esos ficheros |
| Aviso que llega junto con la ejecución (HU-07.CA-20): la prueba de concurrencia no se escribe en esta entrega | D-73 | La regla sí está: aviso y clasificación toman el mismo candado sobre la asignación, y la clasificación comprueba el aviso después de tomarlo. Lo que falta es la prueba que lo demuestre |
| **Soltar el turno no comprueba quién lo tiene** (HU-07.3, 01/12/2026): el turno no guarda quién lo tomó, así que una llamada que se pasó de la caducidad puede soltar el turno que otra retomó, y una tercera entraría mientras la segunda trabaja | **D-130** (01/12/2026) — riesgo aceptado para esta entrega, junto con la caducidad de la fila siguiente | La doble pasada **no duplica ningún no reportado** —lo impide la unicidad por asignación y día—, y a lo sumo repite un correo, que es el caso que **D-82** ya acepta. Cerrarlo pide que el turno lleve marca de quién lo tiene y que soltar la exija: entra en la lista de versiones futuras. **Y la caducidad misma (15 minutos, tres pasos de la rejilla) la eligió este ticket, no el requisito:** más alta deja a una organización más tiempo sin procesar tras una caída; más baja hace que una llamada lenta pero viva vea su turno retomado |
| **EXCEPCIÓN DECLARADA al punto 5 de «Protección de la ejecución recurrente»: una organización SÍ puede procesarse dos veces a la vez si una ejecución pasa de 15 minutos.** El turno caduca a los tres pasos de la rejilla (`CADUCIDAD_DEL_TURNO_EN_MINUTOS`) aunque quien lo tomó siga viva, y entonces otra llamada lo retoma y las dos procesan la organización: lecturas, operaciones y correos repetidos. Sin esta fila eso no era un riesgo aceptado sino un **incumplimiento del requisito**, porque la cifra la había elegido el ticket y la Dirección no la había aprobado (hallazgo 4 —ALTO— de la ronda 1 de Thibaut sobre el tramo 8) | **D-130** (01/12/2026) — **la Dirección aprueba la cifra de 15 minutos y la excepción para esta entrega** | Lo que se duplica tiene tope: ningún no reportado —la unicidad por asignación y día— y ninguna marca —la marca se pone una vez (D-129)—; **lo único que puede repetirse es un correo**, el caso que D-82 ya acepta. Cuánto tarda de verdad procesar una organización **no está medido**: no se afirma que quede lejos de los 15 minutos. Para versiones futuras (D-48): que el turno guarde **quién** lo tomó y que su dueño lo **renueve** mientras vive, de modo que la caducidad solo actúe sobre un proceso muerto; con eso se cierran a la vez esta fila y la anterior |
| **Una clave del sistema filtrada puede marcar como notificado un no reportado cuyo correo nunca salió**, y ese supervisor no recibe el aviso. La base no sabe si el correo salió: solo sabe lo que le dicen | **D-129** (01/12/2026) | Ya era posible con el `UPDATE` directo que D-129 sustituye: la operación **no lo empeora** y lo acota a una fila de una organización por llamada. La clave vive solo en las variables del servidor y en el almacén del disparador (punto 2), y se cambia reemplazándola (punto 3). Para versiones futuras (D-48): que la marca lleve el identificador con que el servicio de correo aceptó el mensaje, para poder cotejarlo con el registro del proveedor |
| **Que la comparación del secreto sea de tiempo constante (punto 1 de «Protección de la ejecución recurrente») lo vigila un control por texto con falsos verdes conocidos.** El caso N13 de `tests/unit/ejecucion.test.ts` busca `timingSafeEqual(` y las comparaciones directas entre `recibida` y `esperada`; un cuerpo que llamara a `timingSafeEqual` sin usar su resultado, o comparara con otros nombres, lo pasaría; y como lee desde `credencialValida` hasta el final del archivo, también un `timingSafeEqual(` en otra función escrita después (hoy es la última) | **D-132** (01/12/2026) | Una comparación con `===` da las mismas respuestas —solo cambia cuánto tarda—, así que ninguna prueba funcional la distingue. `credencialValida` es una función corta que solo se cambia en su ticket; P9 comprueba que el detector sí ve una comparación directa, y P7, P8 y N8 a N12 fijan sus respuestas. Para versiones futuras (D-48): el control con el árbol sintáctico, que compruebe que el resultado de `timingSafeEqual` es el que decide |
| **La ejecución recurrente no deja un registro persistente**: los conteos de cada llamada viven solo en su respuesta, y una vez respondida nada los guarda | **D-138** (01/12/2026) | La respuesta trae los conteos por organización, y los fallos van al registro del servidor («Lo que la respuesta anota y lo que NO queda guardado»). Para versiones futuras (D-48): un registro persistente de cada ejecución —instante, organizaciones, conteos y fallos— |
| **La ejecución recurrente nombra un solo parámetro que falta**: si faltan el intervalo y el margen, solo el intervalo; y si falta solo el margen y a la organización no le toca en esa llamada, no dice nada de él | **D-141** (02/12/2026) | La falla es segura: esa organización no se clasifica y las demás sí. Se descubre sola: la primera llamada que le toque con el intervalo vigente nombra el margen. Con el intervalo de 5 de esta entrega el segundo caso no se alcanza. Para versiones futuras (D-48): comprobar los dos parámetros antes de decidir si le toca, con su caso para cada situación |
| **Un supervisor que pierde el rol o queda inactivo entre la lectura y el envío recibe el correo de esa llamada**, con nombre, teléfono y cliente de sus supervisados | **D-149** (03/12/2026) | No se encontró un camino en servicio para quitar un rol ni desactivar a alguien: medido el 03/12/2026, `authenticated` y `service_role` no tienen `INSERT`, `UPDATE` ni `DELETE` en `usuario` ni en `usuario_rol`; `service_role` conserva `TRUNCATE`, que la API no ofrece. La ventana es la de los correos de esa organización en esa llamada. Para versiones futuras (D-48): leer otra vez antes de cada correo, con su positivo y su negativo; reduce la ventana y no la cierra |
| **Las dos lecturas del correo y `margen_vigente` rechazan instantes del 01/01/0001 y del 31/12/9999 (UTC)**, y su mensaje dice «entre los años 1 y 9999» | **D-153** (03/12/2026) | Ningún instante real cae ahí. Para versiones futuras (D-48): el mensaje con el rango exacto |
| **Con 1.000 asignaciones o más en una organización, contando las terminadas, no se clasifica a nadie de ella ni le salen correos** | **D-154** (03/12/2026) | Se ve: la respuesta la da como fallo en cada llamada que le toca, y el registro del servidor lo anota. El máximo por organización en la base local es 3 (medido el 03/12/2026). Para versiones futuras (D-48): paginar las lecturas, o que la base devuelva solo las vigentes ese día |
