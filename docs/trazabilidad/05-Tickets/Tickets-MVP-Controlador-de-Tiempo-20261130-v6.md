# Tickets — MVP del Controlador de Tiempo

> **Versión 6 · lunes 30/11/2026.** Fecha verificada con `date`. Aplica **D-118** y **D-119**, las
> dos del mismo día, sobre la versión 5. Sigue siendo la **puerta del tramo 8** con las mismas
> condiciones que la v5, que se enumeran abajo.
> **Qué cambió frente a la versión 5, y son tres cosas.**
> **(1) `H-5` se parte en dos (D-119):** `H-5` se queda en el **tramo 8** con lo que es red de
> pruebas —el hallazgo 5 del tramo 5 y el candidato 8— y `H-6` recoge los hallazgos 6, 7, 9 y 10 y
> el candidato 9, que son un número y cuatro textos. **Aquí los dos caen en el tramo 8**, porque los
> dos dependen solo de HU-02.4 y este documento ordena por dependencias; **es el recorte el que baja
> `H-6` a su tramo 10**, por decisión y no por dependencia. **32 → 33 tickets**, tallas 9 S y 23 M →
> **10 S y 23 M**; los doce tramos no cambian.
> **(2) HU-06.3 absorbe D-118:** recrea `asignacion_por_rol` y `public.puedo_ver_asignacion(uuid)`
> exigiendo el rol además del vínculo. No hereda criterios nuevos: precisa el borde que RF-2 y RF-8
> dejaban abierto.
> **(3) Se corrige la estimación de riesgo de `H-5`**, que la v5 describía como «un cambio de firma
> y sus llamadas» —eso es el hallazgo 4, que D-108 ya se había llevado a HU-02.4— y que por tanto
> medía otro ticket.
> **La ficha de la deuda pasa a su versión 3** (`docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261130-v3.md`),
> con el destino de cada hallazgo escrito en su sección.
>
> **Texto de la versión 5 · lunes 30/11/2026.** La pide **D-99** junto con el PRD v9, **antes del tramo 8
> (miércoles 02/12/2026)**: los arrastres que tocan un ticket tienen que estar escritos antes de
> construirlo. Es además la **puerta del tramo 8** (`CLAUDE.md` §55 del repositorio): el pull
> request de HU-06.3 y HU-07.3 no se abre sin este documento y el PRD v9 en `docs/trazabilidad/`,
> y sin que el **H-4 de esta versión** pida repetir contra el servicio gestionado los casos de
> `sesion_abierta()` (**D-101**). La aprueba la Dirección, que aprueba cada pull request (D-90);
> la integración continua **no** comprueba la puerta.
> **Qué cambió frente a la versión 4.** Dos tickets de habilitación nuevos, los dos ya definidos en
> el recorte v5 y hasta hoy sin lugar en el plan completo: **H-4**, el despliegue, con sus **ocho**
> comprobaciones a mano desglosadas una por una —entre ellas **H-4.5, los once casos de
> `sesion_abierta()` que exige D-101 y que el recorte v5 todavía no recogía**— y **H-5**, la deuda
> de la revisión interna del tramo 5, con el hallazgo 4 fuera porque lo absorbe HU-02.4 (D-108,
> D-114) · 30 → **32 tickets**, tallas 8 S y 22 M → **9 S y 23 M**, los doce tramos no cambian pero
> H-5 entra en el 8 y H-4 en el 11 · **la sección 4 gana el cruce criterio por criterio contra el
> recorte de la entrega**, que es lo que el recorte v5 dejó dicho que se haría aquí · la sección 6
> estima y clasifica el riesgo de los dos tickets nuevos.
> **La cobertura del plan completo no cambia:** H-4 y H-5 no heredan criterios.
> **Texto de la versión 4 · miércoles 18/11/2026 · después de tres rondas de refutación (9, 12 y 16
> hallazgos distintos). Refutación cerrada por la Dirección el 18/11/2026.**
> Las respuestas están en `Respuesta-Revision-Thibaut-Tickets-v1-20261118-ronda1.md`,
> `Respuesta-Revision-Thibaut-Tickets-v2-20261118-ronda2.md` y
> `Respuesta-Revision-Thibaut-Tickets-v3-20261118-ronda3.md`. Las correcciones de la ronda 3 no
> pasaron por otra ronda: las cubre el cruce automático (`verificar-tickets.py`) y la refutación
> de la especificación inicial, que lleva este documento como contexto.
> Paso 5 del método (PROMPTS 11, 11b, 12, 13, 14 y 14b). Fuente:
> `../04-Backlog/Backlog-MVP-Controlador-de-Tiempo-20261118-v5.md` (6 historias detalladas, 75
> criterios) y `../03-PRD/PRD-MVP-Controlador-de-Tiempo-20261130-v9.md`. La versión 4 citaba el
> PRD v6, que era el vigente entonces.
> Un ticket **hereda** los criterios de su historia y no agrega ninguno. **Nombra la capa** que
> toca y no diseña: sin tipos de columna, nombres de ruta ni códigos de respuesta. Eso se decide en
> la especificación y al construir.
> Documento anonimizado.

**Totales de este documento:** 6 historias descompuestas · 27 tickets de historia · 6 tickets de
habilitación · 33 tickets en total · 75 criterios heredados: 49 quedan comprobados completos con
estos tickets, 22 solo en parte y 4 esperan enteros a la historia de la que dependen · tallas:
10 S, 23 M y ningún L · 12 tramos (0 a 11).

**Suma:** 27 + 6 = 33, y 10 + 23 = 33.

**La cobertura de criterios no cambia frente a la versión 4, y eso es lo esperado:** H-4, `H-5` y
`H-6` son tickets de **habilitación**, que por definición no heredan criterios de ninguna historia
—declaran su origen en su lugar—. Lo que sí cambia es el **recorte**, y por eso esta versión añade el cruce
criterio por criterio de la sección 4, que es lo que faltaba: hasta aquí se sabía qué cubre el plan
completo, no qué queda sin cubrir **en la entrega**.

**Estos totales valen hasta que se apruebe la especificación inicial (H-1).** La especificación
puede crear tickets (E-3 de la sección 8) y lo que salga de HU-01.6 puede cambiar HU-01.2 y
HU-01.4. Cuando H-1 se apruebe, este documento se revisa y se vuelven a cruzar totales, tallas y
tramos antes de llevar nada a la herramienta de seguimiento.

**Qué cambió frente a la versión 3.** Las reglas por rol en la base (HU-02.1) esperan a que exista
la asignación (HU-06.1), y la tabla del no reportado (HU-07.1) espera a esas reglas · todo ticket
de tipo Endpoint/API depende de la matriz de permisos (HU-02.4), que nace con los casos por rol
sobre la base · H-1 depende también de H-2 · con eso los tramos pasan de 11 a 12 · cinco criterios
más quedan «en parte» porque parten de una operación que aún no existe (17 → 22) · HU-07.4
declara que entrega el correo al servicio · HU-07.8 comprueba también el contenido mínimo · la
ejecución recurrente gana dos pruebas obligatorias · un punto más para la especificación (E-9).

**Qué cambió de la versión 2 a la 3.** La comprobación de que toda tabla tiene organización y regla
nace con la primera migración (HU-03.1) y no cuatro tramos después · HU-01.1 pasa a depender de
HU-03.1, porque el usuario pertenece a una organización (10 → 11 tramos) · HU-02.1 hereda el
criterio de varios roles · las duraciones de sesión y de enlace se leen de un parámetro · dos
criterios más quedan «en parte» (HU-01.CA-8 y HU-06.CA-14: 15 → 17) · la ejecución recurrente se
protege con una credencial propia, sin fijar cuál · HU-01.6 sube de S a M · dos puntos más para la
especificación (E-7 y E-8).

**Qué cambió de la versión 1 a la 2.** Los tres tickets L se partieron en dos cada uno (27 → 30
tickets) · la especificación inicial (H-1) pasa a depender de la comprobación del servicio de
autenticación y todo lo que construye depende de ella (8 → 10 tramos) · el conteo de criterios
distingue ahora «completo», «en parte» y «en espera» (la versión 1 contaba 71 como asignados sin
distinguir) · la Definition of Done gana tres obligaciones permanentes y dos excepciones escritas
· nueva sección 8 con lo que la especificación inicial tiene que resolver.

**Solo se descomponen las historias detalladas.** Las otras doce del backlog no tienen tickets
todavía: se descomponen cuando se detallen. El método lo pide así.

---

## 1. Convenciones

**Identificador.** `HU-nn.n`: el ticket deriva de su historia. Los de habilitación llevan `H-n`:
no derivan de una historia y cada uno declara de dónde sale. **Un número no se reutiliza ni se
renumera:** los tickets que nacen de partir otro toman el número siguiente libre de su historia
(HU-07.6, HU-07.7 y HU-07.8), y el partido conserva el suyo.

**Tipo.** Uno de estos: Especificación · Migración/DB · Modelo/Dominio · Endpoint/API · Frontend ·
Test · Bug.

**Tamaño de un ticket.** Lo que una persona **construye** en una sesión, media jornada como
máximo. La revisión adversarial del cambio y la corrección de lo que salga van aparte: no caben en
la talla y se cuentan al planear (sección 5). Un tramo no se da por terminado mientras alguno de
sus tickets tenga la revisión abierta.

**Definition of Done, por tipo.** Dice cómo se entrega, no qué hace. Vale para todo ticket del tipo.

| Tipo | Definition of Done |
|---|---|
| Todos | La especificación de la capacidad está escrita y aprobada antes de empezar · las pruebas se escribieron primero y fallaron · cada pieza tiene al menos un caso que pasa y uno que se rechaza · la revisión adversarial del cambio está guardada y cada observación cerrada · la integración continua está en verde · no entra ningún dato real (alias y correos de ejemplo) · el README de la capacidad y `prompts.md` quedan al día |
| Especificación | Cada requisito cita el criterio del backlog del que sale o, si no viene del backlog, el punto de la sección 8 y la decisión de la Dirección que lo origina · no afirma nada del servicio de autenticación que HU-01.6 no haya comprobado · resuelve o registra como riesgo aceptado cada punto de la sección 8 · pasó por refutación y la aprobó la Dirección |
| Migración/DB | Parte de la plantilla de migración controlada · mensajes de éxito y de error propios · validación de solo lectura, uno a uno, con esperado, encontrado y estado · la validación comprueba que el objeto existe y que está hecho como dice la especificación · **toda tabla de negocio nace con su organización y con la regla de la base que la filtra; la comprobación de estructura que entrega HU-03.1 lo verifica desde ese mismo ticket; y la tabla que nazca después de construida HU-03.3 agrega además, en su propio ticket, su caso con datos a esas pruebas** · **la tabla que guarda datos de una persona o de sus supervisados nace además con la regla por rol que la limita, y agrega su caso a la matriz de HU-02.4: por eso ninguna de esas tablas se crea después de HU-06.1 sin depender de HU-02.1** |
| Modelo/Dominio | La regla vive en un solo lugar del código · pruebas unitarias con reloj controlado donde la regla depende de la hora |
| Endpoint/API | Exige sesión y filtra por organización y por rol · las entradas se validan · un error devuelve un mensaje propio, en español · pruebas de integración contra una base reiniciada · **toda operación nueva agrega su fila a la matriz rol por operación (HU-02.4), con un caso permitido y uno rechazado, en el mismo ticket** |
| Frontend | Se usa bien desde el teléfono · textos en español · estados de carga, de error y de vacío a la vista · horas en la zona horaria del cliente de la asignación |
| Test | Los escenarios citan el criterio que comprueban · corren en la integración continua **en cada cambio, no una sola vez** · no dependen de la hora real |

**Excepciones escritas a la Definition of Done.** Son tres y no hay más.

| Excepción | A quién aplica | Qué la sustituye |
|---|---|---|
| «La especificación está aprobada antes de empezar» y «las pruebas se escribieron primero» | H-1, que es quien produce la especificación; H-2 y HU-01.6, que la preceden | H-1 cumple la Definition of Done del tipo Especificación. H-2 se da por hecho con la integración continua en verde sobre el repositorio tal como está. HU-01.6 entrega un informe escrito de lo comprobado, con la fecha y la evidencia de cada punto |
| «Exige sesión y filtra por rol» | HU-07.3, la ejecución recurrente: la dispara el sistema, no una persona | Se protege con una credencial propia del sistema, que no es la de ninguna persona; cuál es y cómo se guarda lo decide la especificación (E-6). Procesa organización por organización, cada una con sus parámetros, sin que el resultado de una dependa de otra. Sus pruebas incluyen: una llamada sin esa credencial, que se rechaza · dos organizaciones con parámetros distintos · una organización cuyo proceso falla, sin que eso impida procesar las demás · y una prueba por cada protección que la especificación decida en E-6, incluida la que impide ejecuciones repetidas o simultáneas |
| «Los escenarios citan el criterio que comprueban» (tipo Test) | H-2 y HU-01.6, que no heredan criterios | H-2 cita la restricción R-4 del PRD. HU-01.6 cita el punto abierto PA-B10 y, en cada comprobación, el criterio cuya viabilidad revisa (HU-01.CA-6, CA-9, CA-10 o CA-11) |

---

## 2. Tickets de habilitación

No derivan de una historia. Se declara su origen.

| # | Título | Tipo | Origen | Depende de | Talla |
|---|---|---|---|---|---|
| H-1 | Especificación inicial de las capacidades de las seis historias detalladas: acceso, aviso de inicio, reporte de no reportados y su consulta; resuelve los puntos de la sección 8 | Especificación | Paso 6 del método · regla «spec primero» del repositorio · es lo que falta de T-00 del README v2 | HU-01.6, H-2 | M |
| H-2 | Integración continua: estilo, tipos y pruebas, en verde en el repositorio | Test | T-01 del README v2 · restricción R-4 del PRD | — | S |
| H-3 | Datos de arranque para pruebas y demostración: dos organizaciones, los tres roles, un supervisor con asignación propia, un consultor con dos asignaciones, clientes en la misma zona horaria, y **el rol `consultor` a toda persona que tenga una asignación**, sea cual sea su otro rol | Migración/DB | Semillas de T-02 del README v2 · la carga controlada (HU-05) aún no se construye | HU-01.1, HU-02.1, HU-03.1, HU-06.1 | S |
| H-4 | Despliegue de la aplicación y de la base en servicios gestionados, con sus comprobaciones a mano | Test | T-11 del README v2 · la entrega lo necesita y no tenía ticket (recorte v4) · D-99 y D-101 fijan qué comprueba | HU-06.4, HU-07.4, HU-07.5 | M |
| H-5 | La parte de la deuda del tramo 5 que es **red de pruebas**: el hallazgo 5 —la prueba de concurrencia, donde `bloqueadas()` cuenta los candados de todo el clúster— y el candidato 8 —la limpieza de `tests/integration/sesion.test.ts`, que es una sola sentencia— | Test | Revisión interna del paso 7 del control G6 sobre el tramo 5 · D-114 le da el número · **D-119 lo separa de `H-6`** | HU-02.4 | S |
| H-6 | La parte que es **texto y un número**: los hallazgos 6, 9, 7 y 10 y el candidato 9 de la misma ficha | Bug | Revisión interna del paso 7 del control G6 sobre el tramo 5 · D-114 le da el número · **D-119 lo separa de `H-5`** | HU-02.4 | S |

El harness (guardarraíles, reglas de proceso y plantilla de migración) ya está hecho y revisado:
es la parte cerrada de T-00.

**Límite declarado de H-3.** Todos los clientes de los datos de arranque están en la misma zona
horaria. Las pruebas no ven, por tanto, lo que pasa cerca de la medianoche con clientes en zonas
distintas. Es el riesgo ya aceptado en D-48 y D-58; la sección 8 dice qué debe fijar la
especificación al respecto.

### Qué comprueba H-4, una por una

H-4 es el único ticket cuyo trabajo **no se puede probar en la integración continua**: lo que mide
es el entorno real, y por eso cada comprobación se anota por escrito con su fecha y su evidencia,
como hace HU-01.6. **No se cierra mientras una quede sin anotar.**

| # | Qué comprueba | De dónde sale | Qué lo cierra |
|---|---|---|---|
| H-4.1 | Un correo de ejemplo **llega a un buzón** de verdad | HU-07.CA-5 y los escenarios de punta a punta que HU-07.8 difiere (recorte v5, sección 2) | El correo recibido, con su hora |
| H-4.2 | **Avisar toma menos de 5 segundos** desde que el consultor abre la aplicación, con sesión vigente | HU-06.CA-14, que queda «en parte» justo por esto | La observación anotada, con el dato medido |
| H-4.3 | Las pruebas **P1, P2 y P5 de HU-01.6** se repiten contra el **servicio gestionado**, con una cuenta de ejemplo | HU-01.6 se comprobó contra la instancia local, no la gestionada (`prompts.md`, límite declarado) | El informe de HU-01.6 ampliado con la columna del servicio gestionado |
| H-4.4 | La **cookie de sesión llega con la marca de conexión cifrada**. **Si llega sin ella, H-4 no se cierra** | Tercera ronda de revisión de la especificación inicial: el único escenario de aceptación comprueba que el código de la página no pueda leerla, no que viaje cifrada | La cabecera observada en el entorno desplegado |
| H-4.5 | **Los casos de `sesion_abierta()` se repiten contra el servicio gestionado: P1, N1, P2, P4, P6, N23, N24, N25, N26, N27 y N32** de `tests/base/prueba-acceso-organizacion.py` — **once casos** | **D-101**, que amplía D-99. Se probaron contra la autenticación de la base local, y el servicio gestionado **puede llenar de otra forma** la sesión o el pase: identificador de sesión, fin fijado, rol | Los once casos corridos contra el gestionado, con su resultado anotado uno a uno |
| H-4.6 | El **límite de intentos de entrada** y **qué dirección ve el servicio** | Riesgos aceptados RA-10 y RA-11 de `openspec/specs/acceso/spec.md` (D-72): el límite por IP está documentado, no probado; y detrás de un proxy la dirección que el servicio ve puede no ser la de quien entra | La prueba anotada, y si el límite no se comporta como dice la documentación, el riesgo se vuelve a declarar con lo observado |
| H-4.7 | Las cuentas de los datos de arranque **no viajan tal cual**: su contraseña está en claro en el repositorio a propósito, y eso vale para la base local y la demostración, no para el entorno desplegado | H-3 y su límite declarado (`readme.md`, `prompts.md`) | Las cuentas del entorno desplegado creadas aparte, con la constancia de que ninguna contraseña del repositorio quedó activa allí |
| H-4.8 | **Las lecturas desde otros sitios (CORS)**: qué orígenes acepta la aplicación desplegada y qué responde a uno que no sea el suyo | Sospecha de la corrida 2 de la séptima ronda de revisión de la especificación inicial, arrastrada a los tickets v5 | La respuesta observada a una petición desde otro origen, anotada |

**Por qué H-4.5 está aquí y no en el recorte.** El recorte v5 pedía solo H-4.3 —tres pruebas de
HU-01.6—; **D-101 es del 24/11 y el recorte v5 del 29/11 no la había recogido.** Es el arrastre que
la puerta del tramo 8 exige cerrar: *«una puerta que pide un documento sin pedir su contenido se
cumple con cualquier documento»* (`CLAUDE.md` §55 del repositorio). H-4.3 y H-4.5 **no son lo
mismo**: una repite lo que el servicio de autenticación admite; la otra, lo que la **función de la
base** lee del pase que ese servicio emite.

**Límite declarado de H-4.** Las ocho comprobaciones se hacen **una vez**, a mano, en el
despliegue. Ninguna queda corriendo después: si el proveedor cambia el comportamiento más tarde,
nada lo delata. Cerrar ese hueco —repetirlas de forma automática contra el entorno desplegado— es
característica futura (D-48), y mientras tanto lo que hay es la fecha de cada anotación.

### Qué cierran `H-5` y `H-6`

Los dos son la deuda de la **revisión interna del paso 7** sobre el tramo 5 (ficha
`../../revisiones/ticket-deuda-revision-interna-tramo-5-20261130-v3.md`), partida por **D-119**
según lo que cada parte protege:

- **`H-5`, tramo 8 — la red de pruebas.** El hallazgo **5**: en
  `tests/base/prueba-candados-concurrencia.py`, `bloqueadas()` cuenta cualquier backend del clúster
  esperando cualquier candado y `manda()` no lee nada, así que los positivos pueden pasar con las
  sesiones sin haber hecho nada; medido el 28/11, con una espera de candado ajena la prueba cae a
  2 de 3 con P1 en rojo. Y el candidato **8**: la limpieza de `tests/integration/sesion.test.ts` es
  una sola sentencia, así que un fallo a mitad deja el resto sin hacer.
- **`H-6` — el texto.** Tramo 8 aquí, tramo 10 en el recorte. Los hallazgos **6** (la especificación dice 62 casos y son 74),
  **9** (el comentario del SQL explica el mecanismo por un orden que PostgreSQL no garantiza, cuando
  lo que lo hace correcto es que `FALSE AND …` es `FALSE`), **7** (`scripts/referencias.txt` afirma
  «desde el tramo 5» y es falso) y **10** (el JSDoc de `cerrar` colgado del tipo nuevo), más el
  candidato **9**, la carrera de medianoche de P25.

**El hallazgo 4 NO está en ninguno de los dos: lo absorbe HU-02.4 por D-108**, porque es la
condición previa de su matriz y toca el mismo fichero. Es el único hallazgo de esa ficha que no
viaja aquí, y se dice porque la ficha los lista juntos.

> ⚠️ **Corrección de la v6, y es la que más importa de esta versión.** Hasta la v5 este apartado
> decía que entre lo que H-5 cierra está «exigir el **motivo del rechazo** en la firma de
> `rechaza()`». **Eso es el hallazgo 4**, que D-108 ya había movido a HU-02.4 — el párrafo siguiente
> lo decía en la misma página. El documento se contradecía a sí mismo, y la descripción equivocada
> se repetía en otros tres sitios: la estimación de riesgo, el apartado de HU-02 de la sección 4 y
> el de «dónde caen los tickets nuevos». Todas están corregidas en esta versión. **Lo que el error
> costó:** el argumento para adelantar H-5 al tramo 8 se apoyaba en él, así que la decisión se
> planteó con un fundamento que no era de este ticket. D-119 la sostiene sobre lo que sí es suyo
> —el hallazgo 5 y el candidato 8—, comprobado contra la ficha.

**Por qué existe este ticket.** La ficha estaba escrita desde el 28/11 **sin número**, así que no
entraba en ninguna suma: trabajo real que la cadena no veía, que es justo lo que el método existe
para evitar. D-114 le dio el número y lo hizo contable.

---

## 3. Tickets por historia (PROMPTS 11 y 11b)

La columna **Hereda** lista los criterios de la historia que ese ticket debe hacer verdad. Un
criterio puede estar en más de un ticket cuando toca más de una capa. Que un criterio esté heredado
no quiere decir que quede comprobado entero: la sección 4 dice cuáles quedan en parte.

### HU-01 · Entrar con cuenta propia — 12 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-01.1 | Usuario del sistema: su organización, su estado activo y su vínculo con la cuenta de autenticación; un correo, una cuenta | Migración/DB | CA 1, 4, 12 | HU-03.1 | S |
| HU-01.2 | Reglas de la sesión: entrar, cerrar, vigencia leída de un parámetro (30 días de inicio), corte al desactivar la cuenta y cierre de las demás sesiones al fijar una contraseña | Modelo/Dominio | CA 1, 2, 4, 5, 6, 7, 11 | HU-01.1, HU-01.6 | M |
| HU-01.3 | Pantalla de entrada y de cierre de sesión; sin sesión, toda página lleva a la entrada; mensaje único ante credenciales incorrectas | Frontend | CA 2, 3, 6, 7 | HU-01.2 | S |
| HU-01.4 | Enlace de contraseña: emisión para cuenta nueva y para recuperación, un solo uso, caducidad leída de un parámetro (72 horas de inicio) y las condiciones que lo invalidan | Modelo/Dominio | CA 8, 9, 10 | HU-01.1, HU-01.6 | M |
| HU-01.5 | Pantallas para fijar la contraseña y para «olvidé mi contraseña», con la misma respuesta exista o no la cuenta | Frontend | CA 8, 9, 10 | HU-01.4 | S |
| HU-01.6 | Comprobar qué admite el servicio de autenticación: sesión de 30 días, enlace de 72 horas, cierre de las demás sesiones, si los valores pueden variar por organización y qué límites pone a los intentos de entrada y a las peticiones de enlace (PA-B10) | Test | — | — | M |

**HU-01.6 no hereda criterios:** no hace verdad ninguno, comprueba si son alcanzables. De su
resultado dependen CA 6, 9, 10 y 11, que heredan HU-01.2 y HU-01.4.

**Las dos duraciones son parámetros, no valores fijos** (HU-01.CA-6 y CA-9, D-60 y D-63): HU-01.2
y HU-01.4 las leen de un parámetro y se prueban con un valor distinto del inicial. Cambiar el
valor es de HU-11, por script (D-64). Si HU-01.6 encuentra que el servicio solo admite un valor
para todo el sistema, el parámetro es uno para todo el sistema: PA-B10 ya lo da por válido.

**En parte:** HU-01.CA-8 empieza cuando «la dirección cargó mi cuenta», y la carga es de HU-05, que
no tiene tickets. HU-01.4 construye y prueba la emisión del enlace para una cuenta nueva; que la
carga la dispare queda como condición de aceptación de HU-05 (sección 4).

### HU-02 · Cada rol ve y hace solo lo suyo — 12 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-02.1 | Roles de cada usuario —una persona puede tener más de uno (D-56)— y reglas de acceso por rol en la base, incluidos el supervisor que solo ve a sus supervisados y quien tiene otro rol y además asignación propia | Migración/DB | CA 1, 2, 4, 5, 6, 7, 10 | HU-01.1, HU-03.1, HU-06.1 | M |
| HU-02.2 | Autorización en el código, en un solo lugar: qué puede cada rol, quién actúa sobre lo propio, el dato ajeno responde como inexistente y la operación no permitida responde con mensaje | Modelo/Dominio | CA 1, 2, 4, 5, 6, 7, 8, 9, 10 | HU-02.1 | M |
| HU-02.3 | Pantalla de inicio según rol y asignación: quien tiene aviso pendiente ve primero el botón y desde ahí llega a los reportes; mensaje de rechazo por permiso | Frontend | CA 9, 10, 11 | HU-02.2, HU-06.4 | S |
| HU-02.4 | Matriz de pruebas rol por operación, con un caso permitido y uno rechazado por celda. Nace con los casos por rol hechos con una consulta directa a la base —un consultor frente a otro, un supervisor frente a los supervisados de otro— sobre las tablas que existan, y **crece con cada operación y con cada tabla nueva**: la fila la agrega el ticket que crea la operación (Definition of Done de Endpoint/API) | Test | CA 1, 2, 3, 4, 5, 6, 7, 8 | HU-02.2, H-3 | M |

**En espera:** HU-02.CA-12 (el supervisor es una persona distinta del consultor) lo comprueba la
carga y espera a HU-05. Mientras tanto lo cumplen los datos de arranque (H-3).

### HU-03 · Ninguna organización ve a otra — 7 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-03.1 | Organización en toda tabla de negocio y regla de la base que la filtra para cualquier rol. **Entrega además la comprobación de estructura:** recorre todas las tablas de negocio que existan, falla si alguna no tiene organización o no tiene regla, y corre en cada cambio desde este ticket | Migración/DB | CA 1, 2, 3 | H-1, H-2 | M |
| HU-03.2 | Filtro por organización en toda consulta del código, en un solo lugar; lo ajeno responde como inexistente | Modelo/Dominio | CA 1, 2, 3, 4 | HU-03.1 | S |
| HU-03.3 | Pruebas de separación en las dos capas, con dos organizaciones: por la aplicación y con una consulta directa a la base. Cubren con datos todas las tablas que existan al construirlo; cada tabla posterior agrega su caso en el ticket que la crea (Definition of Done de Migración/DB) | Test | CA 1, 2, 3, 4 | HU-03.2, H-3 | M |

**En espera:** HU-03.CA-5 (exportación), CA-6 (carga) y CA-7 (parámetros) dependen de HU-17, HU-05
y HU-11. Quedan como condición de aceptación de esas historias.

**Por qué HU-02.1 va después de HU-06.1.** La regla «el supervisor solo ve a sus supervisados» se
apoya en la asignación, que es la que dice quién supervisa a quién. Sin la asignación no hay sobre
qué escribirla. HU-02.1 pone las reglas por rol a las tablas que ya existen (usuario, asignación y
aviso); las que nacen después las traen por Definition of Done.

**Dos controles, en dos momentos.** Desde el tramo 2 la comprobación de estructura de HU-03.1
impide que una tabla nazca sin organización o sin regla. Eso prueba que la regla existe, no que
esté bien escrita: que de verdad no deje pasar datos de otra organización lo prueban los casos con
datos de HU-03.3, en el tramo 7. Entre un tramo y otro las tablas ya creadas tienen el primer
control y no el segundo; no hay datos reales en ese intervalo.

### HU-06 · Avisar el inicio de actividades en un toque — 15 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-06.1 | Cliente con su zona horaria, asignación con horario, días laborables y vigencia, y aviso de inicio: uno por asignación y día, que no se edita ni se quita | Migración/DB | CA 3, 12, 13 | HU-03.1, HU-01.1 | M |
| HU-06.2 | Regla de la asignación pendiente de aviso: cuál toca, los **seis** motivos por los que no hay botón, aviso temprano, puntual o tardío con sus minutos, y el instante exacto del vencimiento | Modelo/Dominio | CA 1, 4, 5, 6, 7, 8, 9, 12 | HU-06.1 | M |
| HU-06.3 | Registrar el aviso: es una operación de la base que se llama **con la sesión de la persona**, deduce de ella el consultor y la organización y exige usuario activo y sesión vigente; con la hora en que el sistema lo recibe, sin pedir nada más, sin duplicar si se repite; sin forma de editarlo ni quitarlo. La petición nombra la asignación y el día, y solo se registran si son la que toca y el día en curso. **Y recrea `asignacion_por_rol` y `public.puedo_ver_asignacion(uuid)` exigiendo el ROL además del vínculo (D-118)**, con un caso permitido y uno rechazado por cada lado y su comprobación de control; la migración de HU-02.4 ya está unida, así que va en una migración nueva | Endpoint/API | CA 2, 3, 6, 7, 10, 13 | HU-06.2, HU-02.2, HU-02.4 | M |
| HU-06.4 | Pantalla del consultor, primero para teléfono: botón único con el cliente, confirmación con la hora, motivo cuando no hay botón, aviso de fallo con reintento, y nada que diga que fue reportado | Frontend | CA 1, 2, 8, 9, 11, 14, 15 | HU-06.3, HU-01.3 | M |

**En parte:** HU-06.CA-14 (menos de 5 segundos) se comprueba «por observación con usuarios», y eso
solo se puede hacer con el sistema desplegado. HU-06.4 entrega una pantalla que no pide nada más
que un toque; la observación queda como condición de aceptación del despliegue (sección 4).

### HU-07 · Recibir la lista de no reportados al vencer el margen — 20 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-07.1 | No reportado: uno por asignación y día, con su marca de notificado; margen e intervalo por organización, con la fecha desde la que rigen | Migración/DB | CA 6, 10, 13, 14 | HU-06.1, HU-02.1 | M |
| HU-07.2 | Regla de clasificación, el núcleo: quién entra y quién no al vencer el margen, minutos de retraso, día laborable y vigencia de la asignación, y los parámetros que rigen ese día | Modelo/Dominio | CA 1, 2, 3, 4, 9, 13 | HU-07.1, HU-06.2 | M |
| HU-07.3 | Ejecución recurrente protegida con credencial propia: clasifica en cada intervalo, organización por organización, deja el reporte generado dentro del plazo y, tras una caída, reporta lo pendiente | Endpoint/API | CA 1, 11, 13, 15 | HU-07.2, HU-02.4 | M |
| HU-07.4 | Correo agrupado: uno por supervisor y ejecución, solo con lo nuevo, solo con los supervisados de quien lo recibe, con el contenido mínimo, y ninguno cuando no hay nada nuevo. Incluye entregarlo al servicio de correo desde la ejecución recurrente | Modelo/Dominio | CA 2, 5, 6, 7, 8, 17 | HU-07.3 | M |
| HU-07.5 | Escenarios de punta a punta de la clasificación, con reloj controlado sobre el ejemplo de inicio 08:00, margen 60 e intervalo 5: 08:59, 09:00, 09:02, sin aviso, aviso posterior, caída y concurrencia | Test | CA 1, 3, 4, 11, 15, 20 | HU-07.3, HU-07.6, H-3 | M |
| HU-07.6 | Regla de clasificación, los bordes: dos asignaciones el mismo día, consultor desactivado, el registro que se conserva cuando la persona avisa después, y un solo resultado cuando el aviso llega junto con la ejecución | Modelo/Dominio | CA 14, 16, 19, 20 | HU-07.2, HU-06.3 | M |
| HU-07.7 | A quién le llega y qué pasa si no sale: suplencia de la dirección cuando el supervisor está desactivado, nada a la cuenta desactivada, la dirección sin correo por ejecución, y reintento en la ejecución siguiente del que no salió | Modelo/Dominio | CA 10, 12, 18 | HU-07.4 | M |
| HU-07.8 | Escenarios de punta a punta del correo, capturando lo que el sistema entrega al servicio de correo: agrupación, solo lo nuevo, destinatario correcto, contenido mínimo, reintento y suplencia | Test | CA 5, 6, 8, 10, 12, 17 | HU-07.7, H-3 | M |

**HU-07.4 toca dos capas.** Es la regla del correo y también su entrega al servicio de correo
dentro de la ejecución recurrente (HU-07.3): sin eso el reporte se generaría y el correo nunca
saldría. Sus pruebas unitarias cubren la regla; la entrega la comprueban los escenarios de HU-07.8.

**Límite declarado de HU-07.8.** Las pruebas capturan el correo antes de que salga del sistema: no
prueban que el servicio externo lo entregue. La entrega real se comprueba a mano en el despliegue,
con un correo de ejemplo, y queda anotada con su fecha. El despliegue todavía no tiene ticket
(T-11 del README v2): esta comprobación queda escrita como condición de aceptación suya en la
sección 4, para que no dependa de que alguien se acuerde. Que el correo se entregue o se lea no lo
garantiza el producto (RA-3).

### HU-10 · Consultar por fecha los no reportados y las llegadas tardías — 9 criterios

| # | Título | Tipo | Hereda | Depende de | Talla |
|---|---|---|---|---|---|
| HU-10.1 | Consulta por fecha con alcance por rol: el supervisor ve a los suyos, la dirección a toda su organización, el consultor no accede; lo generado aparece aunque su correo no haya salido | Endpoint/API | CA 1, 2, 3, 4, 5, 6, 7 | HU-07.2, HU-07.6, HU-02.2, HU-02.4 | M |
| HU-10.2 | Pantalla de consulta: un día a la vez, no reportados y llegadas tardías en secciones aparte, mensaje cuando no hubo nada, horas en la zona horaria del cliente | Frontend | CA 1, 3, 4, 8, 9 | HU-10.1, HU-02.3 | S |

**En parte:** HU-10.CA-1 pide mostrar «su motivo si ya se anotó», y anotar el motivo es de HU-08,
que no tiene tickets. HU-10.1 se construye sin el motivo; mostrarlo queda como condición de
aceptación de HU-08 (sección 4).

---

## 4. Cobertura de criterios: completo, en parte y en espera

Un criterio está **completo** cuando estos tickets lo comprueban entero. **En parte**, cuando lo
comprueban sobre lo que existe y el resto del criterio habla de una capacidad que todavía no tiene
tickets. **En espera**, cuando nada de él se puede comprobar todavía.

| Historia | Criterios | Completos | En parte | En espera |
|---|---|---|---|---|
| HU-01 | 12 | 9 | 3 | 0 |
| HU-02 | 12 | 2 | 9 | 1 |
| HU-03 | 7 | 0 | 4 | 3 |
| HU-06 | 15 | 14 | 1 | 0 |
| HU-07 | 20 | 16 | 4 | 0 |
| HU-10 | 9 | 8 | 1 | 0 |
| **Total** | **75** | **49** | **22** | **4** |

**Una regla que vale para todos.** Un criterio que empieza en una operación que todavía no existe
—desactivar una cuenta, cargar datos, cambiar un parámetro, aprobar— queda «en parte» aunque su
regla se pruebe hoy con datos preparados a mano. La prueba de hoy dice que la regla funciona cuando
el dato está así; no dice que la operación futura lo deje así.

### Los 22 en parte

| Criterio | Qué se comprueba ahora | Qué queda | Lo cierra |
|---|---|---|---|
| HU-01.CA-4 | Con la cuenta marcada como desactivada en los datos, no se entra | Que la desactivación la deje así | HU-04 |
| HU-01.CA-5 | Con la cuenta marcada como desactivada, la sesión abierta deja de servir | Que la desactivación corte la sesión en el momento | HU-04 |
| HU-02.CA-9 | El rechazo con mensaje y sin cambios, sobre las operaciones que existen | Lo mismo sobre cargar datos, cambiar un parámetro y aprobar | HU-05, HU-11, HU-15 |
| HU-07.CA-13 | Con dos valores preparados y sus fechas, hoy rige el anterior y mañana el nuevo | Que el script que cambia el parámetro lo guarde con la fecha correcta | HU-11 |
| HU-07.CA-19 | Con las asignaciones terminadas en los datos, el consultor no entra en el reporte | Que la desactivación termine las asignaciones ese día | HU-04 |
| HU-01.CA-8 | La emisión del enlace para una cuenta nueva, y que hasta fijar la contraseña no se entra | Que cargar la cuenta dispare el enlace | HU-05 |
| HU-06.CA-14 | La pantalla no pide nada más que un toque | La observación con usuarios de que pasan menos de 5 segundos | El despliegue (T-11 del README v2, sin ticket todavía) |
| HU-02.CA-1 | El consultor ve y registra solo sus avisos | Registros y períodos propios | HU-12, HU-13, HU-14 |
| HU-02.CA-2 | El aviso ajeno responde como inexistente | Registro y período ajenos | HU-12, HU-13, HU-14 |
| HU-02.CA-4 | El supervisor ve los avisos y los reportes de sus supervisados | Anotar motivos, aprobar períodos y exportar; no aprobar el período propio | HU-08, HU-15, HU-17 |
| HU-02.CA-5 | El supervisor no ve lo de los supervisados de otro | No poder aprobar lo de otro supervisor | HU-15 |
| HU-02.CA-6 | La dirección ve todo lo de su organización | Lo que hace un supervisor: motivos, aprobación y exportación | HU-08, HU-15, HU-17 |
| HU-02.CA-7 | La regla queda escrita en la autorización | Ninguna de las tres operaciones existe todavía: cargar, desactivar y cambiar un parámetro | HU-04, HU-05, HU-11 |
| HU-02.CA-8 | Nadie registra un aviso a nombre de otro | Registro de actividad a nombre de otro | HU-12 |
| HU-02.CA-10 | Quien tiene otro rol y asignación propia avisa como cualquier consultor | Registrar, corregir y enviar su período | HU-12, HU-13, HU-14 |
| HU-03.CA-1 | Listas y reportes de lo construido | Listas y reportes de las historias futuras | Cada historia que cree una tabla o una lista |
| HU-03.CA-2 | La dirección no cruza la frontera en lo construido | Lo mismo sobre las tablas futuras | Cada historia que cree una tabla |
| HU-03.CA-3 | Lo ajeno responde como inexistente en lo construido | Lo mismo sobre las tablas futuras | Cada historia que cree una tabla |
| HU-03.CA-4 | El correo de no reportados trae solo la organización propia | El resumen final | HU-09 |
| HU-07.CA-12 | Suplencia de la dirección; la cuenta desactivada no recibe el correo de cada ejecución | Que tampoco reciba el resumen final | HU-09 |
| HU-07.CA-18 | La dirección no recibe el correo de cada ejecución | Que lo reciba todo junto en el resumen final | HU-09 |
| HU-10.CA-1 | Los no reportados del día con sus cinco datos | El motivo, si ya se anotó | HU-08 |

### Los 4 en espera

| Criterio | Qué espera | Lo cierra |
|---|---|---|
| HU-02.CA-12 | Que la carga rechace al supervisor que es el mismo consultor | HU-05 |
| HU-03.CA-5 | Que la exportación traiga solo la organización propia | HU-17 |
| HU-03.CA-6 | Que la carga deje todo en la organización propia | HU-05 |
| HU-03.CA-7 | Que un cambio de parámetro no toque a otra organización | HU-11 |

### Comprobaciones a mano que esperan al despliegue

No son criterios aparte: son la parte de un criterio que ninguna prueba automática puede dar.

| Comprobación | De dónde sale | Qué evidencia deja |
|---|---|---|
| Un correo de ejemplo llega de verdad a un buzón | Límite declarado de HU-07.8 | Anotación con fecha, destinatario de ejemplo y resultado |
| Avisar toma menos de 5 segundos con sesión vigente | HU-06.CA-14 | Anotación con fecha, cuántas personas se observaron y el tiempo de cada una. A cuántas personas hay que observar y qué pasa si alguna supera los 5 segundos no está decidido: se fija al escribir el ticket del despliegue |

**Regla para las historias futuras y para el despliegue.** Ninguna de las doce historias pendientes
se acepta sin cerrar las filas de estas tablas que la nombran, y el despliegue no se da por hecho
sin sus comprobaciones a mano, que desde esta versión **son ocho y están desglosadas en H-4**
(sección 2) en vez de las dos que esta tabla enumeraba. Cuando cada historia se descomponga en
tickets, cada fila entra como criterio heredado o como condición de uno de ellos. Para HU-03.CA-1 a
CA-3 hay además un control que no depende de la memoria de nadie: la comprobación de estructura de
HU-03.1, que falla si una tabla nace sin organización o sin regla, y la Definition of Done de
Migración/DB.

### Cruce criterio por criterio con el recorte de la entrega

**Esto es lo que faltaba, y el recorte v5 dejó dicho que se haría aquí.** Las tablas anteriores
dicen qué cubre el **plan completo**; esta dice qué queda cubierto **en la entrega del 09/12**, que
construye 25 de los 33 tickets. Son dos preguntas distintas y confundirlas es cómodo: un criterio
«completo» en el plan puede quedar sin comprobar en la entrega porque su ticket se difirió.

**No está hecho a ojo.** Lo calcula `verificar-cruce-recorte.py`, que cruza los criterios del
backlog contra los tickets que entran **y contra los ajustes de la sección 3 del recorte**, porque
un ticket puede entrar y aun así dejar un criterio fuera. Correrlo es la forma de repetirlo:

```bash
python3 docs/trazabilidad/05-Tickets/verificar-cruce-recorte.py docs/trazabilidad/05-Tickets/Tickets-MVP-Controlador-de-Tiempo-20261130-v5.md docs/trazabilidad/04-Backlog/Backlog-MVP-Controlador-de-Tiempo-20261118-v5.md
```

| Historia | Criterios | Completos | En parte | Fuera | En espera |
|---|---|---|---|---|---|
| HU-01 · Entrar | 12 | 6 | 2 | 4 | 0 |
| HU-02 · Roles | 12 | 1 | 9 | 1 | 1 |
| HU-03 · Separación | 7 | 0 | 4 | 0 | 3 |
| HU-06 · Aviso | 15 | 14 | 1 | 0 | 0 |
| HU-07 · Reporte | 20 | 7 | 8 | 5 | 0 |
| HU-10 · Consulta | 9 | 0 | 0 | 9 | 0 |
| **Total** | **75** | **28** | **24** | **19** | **4** |

**Suma:** 28 + 24 + 19 + 4 = 75.

**Qué significa cada columna.** *Completo:* todos sus tickets entran y ninguno lo recorta.
*En parte:* entra algún ticket que lo toca, pero no todos, o el ticket entra recortado. *Fuera:*
ningún ticket que lo cubra se construye en la entrega. *En espera:* ningún ticket del plan lo
hereda todavía, ni dentro ni fuera del recorte —son HU-02.CA-12 y HU-03.CA-5 a CA-7—, así que no
es el recorte quien los deja fuera.

**Los 19 que quedan fuera, con lo que se los lleva:**

| Criterios | Qué era | Qué se los lleva |
|---|---|---|
| HU-01.CA-8, CA-9, CA-10 | Enlace para fijar o recuperar la contraseña | HU-01.4 y HU-01.5, diferidos: las cuentas nacen con contraseña desde H-3 |
| HU-01.CA-11 | Fijar una contraseña cierra las demás sesiones | **Ajuste del recorte**, no un ticket diferido: HU-01.2 entra y deja este criterio fuera, porque sin HU-01.4 no hay forma de fijar una contraseña |
| HU-02.CA-11 | Pantalla de inicio según el rol | HU-02.3, diferido |
| HU-07.CA-12, CA-16, CA-18, CA-19 | Bordes de la clasificación y suplencia del destinatario | HU-07.6 y HU-07.7, diferidos |
| HU-07.CA-20 | Punta a punta del aviso posterior y concurrencia | **Ajuste del recorte:** HU-07.5 entra sin esas dos pruebas; la regla del aviso posterior sí se prueba, en HU-06.3 y HU-07.1 |
| HU-10.CA-1 a CA-9 | Consultar por fecha los no reportados | HU-10.1 y HU-10.2, diferidos enteros: el supervisor se entera por el correo |

**Dos cosas que este cruce destapó y la prosa del recorte v5 no distinguía.** La primera: **dos de
los diecinueve no los deja fuera un ticket diferido, sino un ajuste de un ticket que sí entra**
(HU-01.CA-11 y HU-07.CA-20). Leyendo solo qué tickets entran se contarían como cubiertos, que es el
error que este cruce existe para no cometer. La segunda: **HU-02 queda con un solo criterio
completo de doce**, y no porque se difiera casi nada —solo HU-02.3—, sino porque nueve de sus
criterios se reparten entre tres tickets que entran y la matriz de permisos todavía lleva muestra
en cinco tablas hasta que **HU-02.4** cierre el hallazgo 4 (D-108) — *la v5 decía «hasta que H-5 cierre el hallazgo 4», y ese hallazgo no es de H-5 desde D-108*. Es el bloque con más distancia entre
«construido» y «comprobado entero», y conviene mirarlo antes de dar por buena la entrega.

---

## 5. Dependencias y orden (PROMPT 12)

```mermaid
graph TD
  A6[HU-01.6 verificar autenticación] --> H1[H-1 especificación inicial]
  H2[H-2 integración continua] --> H1
  H1 --> C1[HU-03.1 organización y comprobación de estructura]
  H2 --> C1
  C1 --> A1[HU-01.1 usuario]
  A6 --> A2[HU-01.2 sesión]
  A6 --> A4[HU-01.4 enlace]
  A1 --> A2 --> A3[HU-01.3 pantalla entrada]
  A1 --> A4 --> A5[HU-01.5 pantallas contraseña]
  A1 --> B1[HU-02.1 roles en base]
  C1 --> B1 --> B2[HU-02.2 autorización]
  C1 --> C2[HU-03.2 filtro organización]
  C1 --> D1[HU-06.1 asignación y aviso]
  A1 --> D1
  A1 --> H3[H-3 datos de arranque]
  C1 --> H3
  D1 --> H3
  B1 --> H3
  C2 --> C3[HU-03.3 pruebas separación]
  H3 --> C3
  B2 --> B4[HU-02.4 matriz permisos]
  H3 --> B4
  D1 --> B1
  D1 --> D2[HU-06.2 regla aviso] --> D3[HU-06.3 registrar aviso]
  B4 --> D3
  B2 --> D3 --> D4[HU-06.4 pantalla consultor]
  A3 --> D4
  D4 --> B3[HU-02.3 inicio según rol]
  B2 --> B3
  D1 --> E1[HU-07.1 no reportado y parámetros] --> E2[HU-07.2 clasificación núcleo]
  B1 --> E1
  B4 --> E3
  B4 --> F1
  D2 --> E2 --> E3[HU-07.3 ejecución] --> E4[HU-07.4 correo agrupado]
  E2 --> E6[HU-07.6 clasificación bordes]
  D3 --> E6
  E4 --> E7[HU-07.7 destinatario y reintento] --> E8[HU-07.8 escenarios correo]
  H3 --> E8
  E3 --> E5[HU-07.5 escenarios clasificación]
  E6 --> E5
  H3 --> E5
  E2 --> F1[HU-10.1 consulta] --> F2[HU-10.2 pantalla consulta]
  E6 --> F1
  B2 --> F1
  B3 --> F2
  B4 --> H5[H-5 red de pruebas de la deuda del tramo 5]
  B4 --> H6[H-6 texto de la deuda del tramo 5]
  D4 --> H4[H-4 despliegue]
  E4 --> H4
  E5 --> H4
```

**Orden recomendado, en doce tramos (0 a 11).** Dentro de un tramo, los tickets no dependen entre
sí; cada uno depende solo de tickets de tramos anteriores. Comprobado con un cruce automático.

| Tramo | Tickets | Cuántos | Qué queda funcionando al terminar |
|---|---|---|---|
| 0 | H-2, HU-01.6 | 2 | Integración continua en verde y el servicio de autenticación comprobado |
| 1 | H-1 | 1 | Especificación inicial refutada y aprobada |
| 2 | HU-03.1 | 1 | Organizaciones en la base y la comprobación de estructura corriendo en cada cambio |
| 3 | HU-01.1, HU-03.2 | 2 | Usuarios en la base; filtro por organización en el código |
| 4 | HU-01.2, HU-01.4, HU-06.1 | 3 | Sesión, enlace y el modelo del aviso |
| 5 | HU-01.3, HU-01.5, HU-02.1, HU-06.2 | 4 | Se puede entrar; los roles y sus reglas en la base; la regla del aviso existe |
| 6 | H-3, HU-02.2, HU-07.1 | 3 | Hay datos de prueba; la autorización en el código; el modelo del no reportado |
| 7 | HU-02.4, HU-03.3, HU-07.2 | 3 | Permisos y separación probados con datos; el núcleo de la regla del reporte existe |
| 8 | HU-06.3, HU-07.3, **H-5**, **H-6** | 4 | El aviso se registra —y solo lo ve quien conserva su rol (D-118)— y el reporte se genera, los dos con su fila en la matriz de permisos; la deuda de la revisión interna del tramo 5, cerrada |
| 9 | HU-06.4, HU-07.4, HU-07.6 | 3 | **El consultor avisa desde su teléfono: primer código funcional.** Sale el correo al supervisor |
| 10 | HU-02.3, HU-07.5, HU-07.7, HU-10.1 | 4 | La clasificación probada de punta a punta; suplencia y reintento del correo; el reporte se puede consultar |
| 11 | HU-07.8, HU-10.2, H-4 | 3 | Pantalla de consulta y el correo probado de punta a punta, capturándolo. **Desplegado, con las ocho comprobaciones a mano de H-4 anotadas** |

**Suma de la tabla:** 2 + 1 + 1 + 2 + 3 + 4 + 3 + 3 + 4 + 3 + 4 + 3 = 33 tickets.

> **Por qué `H-6` está aquí en el tramo 8 y en el recorte en el 10.** Este documento ordena por
> **dependencias**: `H-6` depende solo de HU-02.4 (tramo 7), así que el nivel calculado lo pone en el
> 8, igual que a `H-5`. El **recorte** lo baja al 10 por **decisión** (D-119), porque lo que `H-6`
> corrige —un número y cuatro textos— no protege nada de lo que se construye en medio. Es la misma
> distinción que ya existía entre los dos documentos cuando eran un solo `H-5`: aquí manda el
> cálculo, allí la agrupación. **Lo delató el propio verificador de este documento**, que compara el
> orden declarado con el que calcula y marcó la diferencia antes de subir nada.

**Dónde caen los tres tickets nuevos, y por qué ahí.** `H-5` y `H-6` dependen solo de HU-02.4
(tramo 7), así que el nivel calculado admite a los dos desde el **tramo 8**. `H-5` se queda ahí
porque lo que arregla **sí** es la red con la que se prueban los tramos 8 y 9: una medición de
concurrencia que no distingue sus propias sesiones y una limpieza de integración que aborta a mitad.
`H-6` baja al **11** por D-119: un número y cuatro textos no protegen nada de lo que viene, y dos
de ellos caen en el fichero que HU-02.4 modifica, así que corregirlos antes sería corregirlos dos
veces. H-4 depende de HU-06.4, HU-07.4 y HU-07.5, y HU-07.5 está en el tramo 10, así que cae en el
**11**, el último: no se puede desplegar lo que todavía no está construido.

**En el recorte de la entrega** `H-5` va al tramo 8 y `H-6` al 10, junto a H-4, que es el último de
los once. Para H-4 eso es obligado: allí HU-07.5 sube de tramo porque HU-07.6 y HU-07.7 no se
construyen.

> **Corrección de la v6.** La v5 decía que lo que H-5 arregla es «exigir el motivo del rechazo», y
> sobre eso apoyaba el argumento de adelantarlo. Ese es el hallazgo 4, que no es de H-5 desde D-108;
> el argumento válido es el de arriba. La v5 cerraba además diciendo que «mover la fila del recorte
> es decisión de la Dirección»: **ya lo es, y está tomada — D-119, del 30/11/2026.**

**El camino más largo sigue teniendo doce tickets, pero ya no termina donde terminaba.** El cruce
automático devuelve ahora HU-01.6 → H-1 → HU-03.1 → HU-01.1 → HU-06.1 → HU-02.1 → HU-02.2 →
HU-02.4 → HU-06.3 → HU-07.6 → HU-07.5 → **H-4**: el despliegue cierra la cadena, que es lo
esperado, porque no se despliega lo que no está construido. El de la versión 4 —que acababa en
HU-07.8 pasando por HU-07.1, HU-07.2, HU-07.3, HU-07.4 y HU-07.7— sigue existiendo y sigue midiendo
doce; hay varios empatados y el cruce informa uno.

---

## 6. Tallas y riesgo (PROMPT 13)

Sin horas. La talla dice cuánto trabajo es; el riesgo, cuánto puede torcerse. Van por separado.

| Talla | Cuántos | En qué se basa |
|---|---|---|
| S | 9 | Una capa, una regla, sin dependencia de la hora ni de un tercero |
| M | 23 | Varias reglas en una capa, una regla con muchos casos de borde, o trabajo que depende de un tercero |
| L | 0 | Los tres que había se partieron: un L no cabe en la media jornada que define a un ticket |

| Ticket | Talla | Riesgo | Por qué |
|---|---|---|---|
| HU-01.6 | M | **Alto** | No se ha comprobado qué admite el servicio de autenticación. Si no admite 30 días, 72 horas o el cierre de las demás sesiones, cambian la especificación, HU-01.2 y HU-01.4. Va antes de H-1 por eso. Son seis comprobaciones sobre un servicio de un tercero: no es una S, y si se alarga retrasa todo el camino más largo |
| HU-01.2, HU-01.4 | M | Medio | Dependen de lo que salga de HU-01.6 |
| HU-02.1, HU-03.1 | M | Medio | Las reglas de la base se equivocan en silencio: una regla mal escrita deja ver de más y nada falla. Por eso HU-02.4 y HU-03.3 existen como tickets aparte y corren en cada cambio |
| HU-07.2, HU-07.6 | M | **Alto** | Es la regla central del producto, con más casos de borde que ninguna, y depende de la hora y de la zona horaria. La concurrencia de HU-07.6 es lo más difícil de probar del MVP |
| HU-07.4, HU-07.7 | M | **Alto** | Dependen de un servicio de correo externo; el reintento y el «uno solo por ejecución» son fáciles de romper |
| HU-07.5, HU-07.8 | M | Medio | Exigen un reloj controlado y una captura del correo que todavía no existen en el proyecto |
| HU-07.3 | M | Medio | La recuperación tras una caída es difícil de probar; no tiene sesión de usuario y se protege por otra vía |
| H-1 | M | Medio | Pasa por refutación; puede traer decisiones nuevas, como pasó con el backlog. Carga además los nueve puntos de la sección 8 |
| H-4 | M | **Alto** | Es el único ticket cuyo trabajo no se puede probar en la integración continua: mide el entorno real. Depende de dos proveedores que todavía no están elegidos —dónde se despliega la aplicación y qué servicio manda el correo— y de que el servicio de autenticación gestionado se comporte como el local, que es justo lo que H-4.5 existe para no dar por hecho. Si alguna de sus ocho comprobaciones falla, lo que se mueve es la especificación, no el ticket |
| H-5 | S | **Medio** | No es un cambio de texto: toca la medición de una prueba de concurrencia y la limpieza de una suite de integración. Lo que lo acota es que **ninguna de las dos protege código de producción**: si la corrección queda corta, lo que falla es la prueba, no el producto. Lo que lo sube de bajo a medio es que de esta corrección depende la fuerza de **P2** de la misma prueba, declarada en la ficha |
| H-6 | S | Bajo | Un número y cuatro textos, sin comportamiento detrás. *Corrección de la v6: la v5 estimaba `H-5` como «un cambio de firma y sus llamadas», protegido por la matriz de permisos. Eso describe el **hallazgo 4**, que D-108 ya había movido a HU-02.4 antes de escribirse esa fila: la estimación medía un ticket que no era este* |
| Los demás | S o M | Bajo | — |

**Sesgos declarados de esta estimación.** La hizo quien va a construir, con asistencia de IA, y sin
haber construido antes sobre este repositorio: tiende a quedarse corta. **La talla mide construir,
no terminar:** ningún ticket incluye el tiempo de su revisión adversarial ni el de corregir lo que
salga, y la Definition of Done exige las dos cosas. En este proyecto cada ronda ha traído entre 9 y
15 hallazgos. Ese trabajo se suma aparte al decidir el recorte. Las tallas tampoco incluyen la
espera por decisiones de la Dirección.

---

## 7. Prioridad: impacto frente a complejidad (PROMPT 14)

Impacto: cuánto resuelve de los dos dolores del PRD. Complejidad: la suma de sus tickets y su riesgo.

| Historia | Impacto | Complejidad | Lectura |
|---|---|---|---|
| HU-06 · Aviso de inicio | Alto | Media | **Primero entre las de valor.** Es la mitad del primer dolor y lo primero que ve el usuario |
| HU-07 · Reporte de no reportados | Alto | Alta | **El corazón del producto.** No hay atajo: es caro y es lo que justifica el sistema |
| HU-10 · Consulta del reporte | Medio | Baja | **Ganancia rápida.** Barata una vez hecha HU-07, y es lo que mide el plazo del reporte |
| HU-01 · Entrar | Bajo por sí sola | Media | Necesaria: sin ella no se prueba nada |
| HU-02 · Roles | Bajo por sí sola | Media | Necesaria: protege todo lo demás |
| HU-03 · Separación | Bajo por sí sola | Media | Necesaria: un fallo aquí es el más grave que puede tener el sistema |

Las doce historias no detalladas no entran en esta matriz todavía. Por el orden de épicas del PRD
siguen así: HU-08 y HU-09 (cierran la presencia), luego HU-12 a HU-16 (actividad y aprobación),
HU-17 y HU-18 (respaldo), y HU-04, HU-05 y HU-11 (administración por carga y por script).

**Orden de backlog propuesto:** HU-01, HU-03 y HU-02 hasta poder entrar con datos de prueba ·
HU-06 · HU-07 · HU-10.

---

## 8. Lo que la especificación inicial (H-1) tiene que resolver

Salieron de las tres rondas de refutación. Ninguno se decide aquí: un ticket no diseña. Cada uno
se resuelve en la especificación o se registra en ella como riesgo aceptado, con su decisión.

| # | Punto | De dónde sale | Qué se sabe hoy |
|---|---|---|---|
| E-1 | Con qué fecha se decide «hoy», «mañana» y «el día de la desactivación» (HU-07.CA-13 y CA-19) | Hallazgo 6 de la ronda 1 | Riesgo aceptado en D-48 y D-58. La especificación fija una sola regla de fecha por organización, para que el resultado cerca de la medianoche sea siempre el mismo |
| E-2 | Con qué fecha se interpreta «el día» de la consulta cuando los clientes están en zonas distintas (HU-10.CA-1 a CA-4) | Hallazgo 7 de la ronda 1 · hallazgo 5 de la ronda 2 | La misma familia que E-1 y la misma regla. Los datos de arranque no lo prueban (límite declarado de H-3) |
| E-3 | Si el acceso usa directamente el servicio de autenticación o pasa por una capa propia | Sospecha 1 de la ronda 1 | HU-01 no tiene ticket de tipo Endpoint/API. Si la especificación decide una capa propia, nace un ticket nuevo |
| E-4 | Qué se hace si el servicio de autenticación no limita los intentos de entrada ni las peticiones de enlace, o los limita poco | Sospecha 2 de la ronda 1 | Lo comprueba HU-01.6. Si el límite no alcanza, la especificación propone la mitigación o la Dirección lo acepta como riesgo |
| E-5 | Qué pasa cuando el servicio de correo acepta un mensaje y la confirmación no llega al sistema | Hallazgo 5 de la ronda 1 | HU-07.CA-6 solo admite un correo repetido tras una caída (CA-11). Este caso no está en el backlog |
| E-6 | Cómo se protege la ejecución recurrente y cómo recorre las organizaciones: qué credencial usa, dónde se guarda, cómo se cambia, qué alcance tiene y qué impide dispararla muchas veces seguidas | Hallazgo 4 de la ronda 1 · hallazgo 10 y sospecha de la ronda 2 · hallazgo 5 de la ronda 3, segunda corrida | La excepción de la sección 1 dice qué debe cumplir; el cómo es de la especificación |
| E-7 | Cuál es «la primera asignación del día» cuando una persona tiene dos asignaciones y sus clientes están en días distintos (HU-06.CA-9) | Hallazgo 6 de la ronda 2 | El backlog lo deja sin definir como riesgo aceptado (D-58). La especificación lo deja escrito como tal, con lo que el sistema hace en ese caso, para que HU-06.2 no lo resuelva por su cuenta |
| E-8 | Que el tiempo de respuesta no delate si un correo tiene cuenta, al entrar y al pedir el enlace (HU-01.CA-3 y CA-10) | Hallazgo 9 de la ronda 2 | El backlog iguala el mensaje, no el tiempo. Es una regla nueva: la especificación la propone o la Dirección la acepta como riesgo |
| E-9 | Quién recibe el reporte en lugar de un supervisor desactivado cuando la organización tiene más de una cuenta de dirección (HU-07.CA-12) | Hallazgo 10 de la ronda 3, primera corrida | El backlog dice «la dirección» y admite varias cuentas (N-3). No dice si lo reciben todas o una. Es un hueco del backlog: la especificación lo propone y la Dirección lo decide |

---

## 9. Cruce con los doce tickets del README v2

El README v2 trae doce tickets escritos antes de este paso. Así se corresponden.

| README v2 | Qué decía | Aquí | Cuántos | Diferencia |
|---|---|---|---|---|
| T-00 | Harness y spec inicial | H-1, más el harness ya hecho | 1 | La spec inicial ya no cubre el registro de actividad: su historia no está detallada |
| T-01 | Integración continua | H-2 | 1 | Ninguna |
| T-02 | Esquema inicial: 15 tablas, RLS y semillas | HU-01.1, HU-02.1, HU-03.1, HU-06.1, HU-07.1 y H-3 | 6 | **Se parte.** Las tablas se crean con la historia que las necesita, no las quince de una vez. Las de actividad, período, exportación y traza esperan a sus historias, y nacen con organización y regla por la Definition of Done |
| T-03 | Acceso: sesión, roles y pruebas de segregación | HU-01.2 a HU-01.6, HU-02.2 a HU-02.4, HU-03.2 y HU-03.3 | 10 | **Crece mucho.** Era una S; son diez tickets. No contaba el enlace de contraseña, la recuperación, el cierre de sesiones ni el supervisor con asignación propia |
| T-04 | Aviso de inicio: endpoint y pantalla | HU-06.2, HU-06.3 y HU-06.4 | 3 | Se parte en regla, registro y pantalla |
| T-05 | Proceso de no reportados, correo agrupado y consulta | HU-07.2 a HU-07.8, HU-10.1 y HU-10.2 | 9 | Se parte. Era una M; son nueve tickets |
| T-06 a T-11 | Motivo y resumen, registro, período, exportación, carga y despliegue | Sin tickets todavía | 0 | Sus historias no están detalladas |

**Suma de la columna:** 1 + 1 + 6 + 10 + 3 + 9 = 30 tickets.

**Lo que esto le dice al plan.** El README sumaba 5 tickets S y 7 M, unas 38 horas, con T-00 a T-04
para el 19/11. Solo lo que aquí está descompuesto —acceso, aviso, reporte y consulta— ya son 30
tickets, sin contar sus revisiones. La estimación del README quedó corta, sobre todo en el acceso,
y la fecha de referencia del 19/11 no se cumple. Queda por decidir qué se recorta para llegar al
09/12 con lo esencial.

**Qué hay que corregir en el README** cuando se actualice: la tabla de tickets de la sección 6 ·
«cinco historias» en la sección 5 · y el texto de los puntos que cambiaron con las decisiones D-49
a D-68.

---

## 10. Arrastres aplicados y lo que sigue

### Los arrastres que esta versión cierra

D-99 existe por esto: *«los arrastres que tocan un ticket tienen que estar escritos antes de
construirlo»*. Aquí está cada uno con su origen, para que se pueda comprobar que no quedó ninguno
sin aplicar.

| De dónde venía | Qué pedía | Dónde quedó |
|---|---|---|
| **D-99** | HU-06.3 (tramo 8), HU-07.4 (dos organizaciones en la misma ejecución) y H-4 (límite por IP y qué dirección ve el servicio) | Ficha de HU-06.3 en la sección 3; HU-07.4 ya lo traía de la versión 4 (excepción de la Definition of Done, sección 1); **H-4.6** |
| **D-101** | Repetir contra el servicio gestionado los once casos de `sesion_abierta()` | **H-4.5**, con los once nombrados uno a uno |
| **D-114** | Dar número al ticket de deuda y absorberlo | **H-5**, con el hallazgo 4 fuera por D-108; **partido en `H-5` y `H-6` por D-119** |
| **D-118** | El rol se exige además del vínculo en `asignacion_por_rol` y `puedo_ver_asignacion` | **HU-06.3**, que recrea las dos reglas en una migración nueva |
| **D-119** | Partir la deuda del tramo 5 según lo que cada parte protege | **`H-5`** (la red de pruebas) y **`H-6`** (el texto); los dos en el tramo 8 aquí, y `H-6` en el 10 del recorte |
| Ronda 6 de la revisión de la especificación, arrastre 1 | H-4 comprueba el límite por IP del servicio gestionado | **H-4.6** |
| Ronda 6, arrastre 2 | La ficha de HU-06.3 decía que «el aviso lo escribe en la base el sistema», de antes de la corrección del hallazgo crítico de la ronda 5 | Ficha de HU-06.3: ahora dice que **es una operación de la base llamada con la sesión de la persona**, que deduce de ella el consultor y la organización y exige usuario activo y sesión vigente |
| Ronda 7, arrastre 1 | Qué dirección IP ve el servicio, y lecturas desde otros sitios (CORS) | **H-4.6** y **H-4.8** |
| Ronda 7, arrastre 3 | Los datos de arranque dan el rol `consultor` a todo consultor de una asignación | Ficha de **H-3** |
| Ronda 7, hallazgo 9 | La fila de HU-07.7 del recorte se contradecía: lo que no entra son los **escenarios de punta a punta** del reintento, no sus pruebas de regla | Esta tabla lo deja dicho; **la fila vive en el recorte, que es entregable cerrado y no se pisa**, así que el ajuste va a su versión siguiente |
| Ronda 5, hallazgo 18 | La prueba de los 5 segundos no decía desde dónde se mide | **H-4.2**: desde que el consultor abre la aplicación hasta ver la confirmación |
| `aviso-inicio/spec.md` y `prompts.md` | La ficha de HU-06.2 decía «los cinco motivos» y la especificación fija **seis** (D-115) | Ficha de **HU-06.2** |

**Lo que la versión 5 dejaba abierto, y esta cierra.** Eran dos cosas del recorte: la fila de
HU-07.7 y si H-5 se adelantaba del tramo 10 al 8. **Las dos están resueltas en el
`Recorte-Entrega-20261130-v6.md`**, escrito el mismo día que esta versión: la fila de HU-07.7 dice
ahora que lo diferido son los escenarios de punta a punta del reintento y no sus pruebas de regla, y
la Dirección decidió **partir el ticket** en vez de moverlo entero (D-119).

### Lo que sigue

1. La especificación inicial está aprobada (D-89) y este documento es su cruce. La refutación de
   esta versión, si la Dirección la pide, va sobre el cruce criterio por criterio y sobre H-4.
2. El recorte para el 09/12 está decidido (D-73 a D-75) y va por su versión 5.
3. Llevar los tickets a la herramienta de seguimiento. El tablero es seguimiento, no fuente de
   verdad: manda el repositorio.
