# Respuesta a la ronda 1 — rama `tramo-10/h-4-h-6-demostracion-deuda`

> Martes 08/12/2026 (fecha verificada con `date`). Responde a la
> [ronda 1](tramo-10-h-4-h-6-demostracion-deuda-ronda1.md): una corrida del 08/12/2026 a las 15:42 EST
> sobre las correcciones del tramo 9 que ninguna ronda había visto (`5bf8d98..697e5fc`) y el tramo 10
> (`d526e47..499bd2f`), con el `readme.md` completo. **7 hallazgos: 1 ALTO y 6 MEDIOS**, ninguno
> crítico, y 4 sospechas.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido en el código o en la prueba, con rojo visto | 2 (1 y 3) |
| Corregido en el texto, con la afirmación medida de nuevo | 5 (2, 4, 5, 6 y 7) |
| **Total de hallazgos** | **7** |

Suma: 2 + 5 = 7. Ninguno se aceptó como riesgo ni se descartó entero; el 6 se corrigió en el texto
y se acotó en su alcance (ver la tabla).

**De dónde nacen, que es la métrica de G6:** 5 de 7 nacen de nuestras propias correcciones —3 de las
del tramo 9 (1, 3 y 4) y 2 del tramo 10 (2 y 7)— y 2 ya existían en el `readme.md` (5 y 6).

## Hallazgo por hallazgo

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | ALTO | El tope de 1.000 filas del código y el `max_rows` de la configuración pueden separarse sin que nada lo vea | **Corregido:** caso **N26** de `tests/unit/separacion-sistema.test.ts`, que lee `supabase/config.toml` y exige que su `max_rows` sea el `TOPE_DE_FILAS` del código, ahora exportado | **Rojo visto** el 08/12/2026 con `max_rows = 500`: N26 falló («expected 500 to be 1000») y N25 siguió en verde, que es el hallazgo. Configuración devuelta a 1000, `git diff` vacío sobre ella. Límite declarado en `no-reportados`: la configuración de un proyecto desplegado se fija en su panel y N26 no la ve |
| 2 | MEDIO | «`FALSE AND …` es `FALSE` sea cual sea el otro operando» es falso si el operando lanza un error | **Corregido en el texto** de `acceso` y precisado en D-155. Lo que se afirma ahora: a un argumento nulo, «no» o un error, nunca «sí» | **Reproducido** en la base local, en transacciones deshechas. Con una tabla temporal, `x <> 0 AND 10/x = 1` dio `f` y el orden inverso dio `division by zero`. Y con las funciones reales: con un sujeto de sesión `no-es-uuid`, `puedo_ver_asignacion(null)` respondió `f`, `supervisa_a(null)` se detuvo, y `puedo_ver_asignacion` con un argumento no nulo se detuvo con `invalid input syntax for type uuid` desde `tengo_rol`. El operando de la derecha **puede** fallar, por `auth.uid()` |
| 3 | MEDIO | La guardia de la prueba de punta a punta mira una sola vez y deja una ventana | **Corregido:** la guardia corre antes de **cada** llamada, excluyendo las organizaciones que sembró la corrida, e I1 comprueba después de **cada** llamada que no se procesó ninguna ajena. La ventana entre la comprobación y la llamada queda **declarada** en la cabecera: no se impide, pero se pone en rojo | **Reproducido** antes de corregir: una organización ajena sembrada después de la guardia salió `"procesada"` y la suite siguió en verde (4 de 4). **Dos rojos vistos** con esa misma siembra: la guardia por llamada detuvo P2 sin llamar a la ruta; y con la guardia quitada a propósito, I1 la nombró. Después, 4 de 4 en verde y 0 parámetros de 2025 en la base. *Corregido el 09/12/2026 (hallazgo 5 de la ronda 2): la comprobación por llamada es **I2**, no I1 —I1 es la de P1—, y fue I2 la que nombró la organización ajena. Y la ventana no siempre se pone en rojo: una ajena que termina en «fallo» con su turno tomado no se ve, como dice el límite de la cabecera (R4)* |
| 4 | MEDIO | El `readme.md`, sección 1.2, dice «de las últimas 24 horas», contra D-150 | **Corregido:** «desde 24 horas antes de la ejecución, sin tope hacia adelante (D-150)» | `readme.md`, fila de HU-07.7 |
| 5 | MEDIO | El modelo de datos del `readme.md` dice que `recibido_en` lo pone la base con el candado, contra D-124 | **Corregido**, y también la línea de arriba, `fecha`, que tenía el mismo defecto: el día lo calcula el servidor y la base lo comprueba | `readme.md`, entidad `aviso_inicio` del diagrama, ahora coherente con su sección 2.1 y con la tabla de entidades |
| 6 | MEDIO | La fila «Matriz de permisos» del `readme.md` describe una matriz por operación del código que las pruebas no ejecutan | **Corregido en el texto, con el alcance acotado.** La parte por operación **sí existe**: el catálogo de `lib/autorizacion/permisos.ts` y `tests/unit/autorizacion.test.ts`, que recorre `app/` en las dos direcciones (P9, N10, P10; especificación de `acceso`, «Construida en HU-02.2»). Lo falso era la fila, que juntaba esa batería con la de 81 celdas y decía «un caso permitido y uno rechazado por celda». La fila dice ahora las dos partes y lo que la especificación declara que falta (la parte de **ver**) | Requisito «Matriz de permisos» de `acceso`. El revisor solo recibió la batería de tablas, y por eso no vio la de operaciones |
| 7 | MEDIO | D-157 dice que los nombres «solo aparecen» en `seed.sql` y en `prompts.md`, y aparecen también en la propia D-157 | **Corregido** con una precisión fechada en D-157. La búsqueda se repitió y encontró algo más: la frase mezclaba los nombres nuevos y los anteriores. Los **nuevos** están en `supabase/seed.sql` y en D-157; los **anteriores**, en `prompts.md` y en D-157 | Búsqueda en todo el repositorio el 08/12/2026: en `tests/` y `scripts/` no aparece ninguno de los dos juegos, así que «ninguna prueba los usa» sigue en pie. *Corregido el 09/12/2026 (hallazgo 6 de la ronda 2): la enumeración de esta fila repetía el defecto que R5 corrigió en D-157 —la copia del informe de la ronda 1 también nombra los seis—. Lo que se sostiene es solo lo de `tests/` y `scripts/`* |

## Las sospechas

| # | Resultado |
|---|---|
| 1 | **Confirmada en el código.** En `ejecutar` (`lib/no-reportado/orquestacion.ts`), la lectura que lanza por el tope está dentro de `procesarOrganizacion`; el `catch` deja la organización en «fallo», el correo solo sale si está «procesada», y el turno se suelta después con `organizacion.id`, también tras un fallo. Luego el bucle sigue con la siguiente. N18 cuenta las dos liberaciones pero no mira sus argumentos: lo que fija el identificador es la lectura del código, no la prueba |
| 2 | **Descartada, medida.** `psql` corre con `-q -At -F` tabulador y `ON_ERROR_STOP=1` (`scripts/base/base_local.py`). Con la lectura de fechas antes de una sentencia que falla, `stdout` trae la línea de las dos fechas, separadas por un tabulador, y el error va a `stderr`. La preparación del caso son `INSERT … SELECT`, que con `-q` no escriben nada |
| 3 | **Descartada, contada.** Escenarios: 61 + 48 + 47 = 156. Requisitos: 13 + 10 + 9 = 32. El único «72 celdas» fuera de los registros históricos está en `tests/base/prueba-matriz-permisos.py`, en una medida fechada el 30/11/2026, cuando eran ocho tablas |
| 4 | **Confirmada, medida** en la base local: `service_role` no tiene `SELECT` ni escritura sobre ninguna de las nueve tablas de `public`. El residuo de `no_reportado` que declaraba la migración del 01/12 ya no está |

## Pasos 1 a 3 de G6: el cruce y el texto viejo

- **Búsqueda en todo el repositorio** (con `--no-ignore-files` y sin `node_modules`) de cada frase
  retirada: «sea cual sea el otro», «el orden no puede cambiar», «antes de la primera llamada»,
  «últimas 24 horas», «lo pone la base», «operación del código», «uno rechazado por celda» y
  «solo aparecen en».
- **Lo que se puso al día además de los siete:** la especificación de `no-reportados` cita ahora N26 y
  su límite; la de `acceso` nombra un segundo comentario de migración con el mismo absoluto
  (`supabase/migrations/20261201070000_rol_en_la_asignacion.sql`, líneas 45 a 55), que tampoco se edita; el `readme.md`
  cuenta 36 casos en `separacion-sistema.test.ts`; y el índice de trazabilidad lleva la huella nueva
  del registro de decisiones.
- **Lo que se deja, y por qué:** «últimas 24 horas» y «un caso permitido y uno rechazado por celda»
  siguen en los recortes y tickets versionados de `docs/trazabilidad/05-Tickets/`, que no se reescriben;
  sus versiones siguientes los ponen al día. Siguen también en los informes de rondas anteriores y en
  `prompts.md`, que son registro. Y en la cabecera de `tests/base/prueba-datos-de-arranque.py`, que cita
  el texto del ticket HU-02.4 para decir lo que esa prueba no comprueba.

## Lo que se corrió

- `pnpm typecheck` y `pnpm lint`: sin errores.
- `tests/unit`: **453 de 453** (17 archivos).
- `tests/integration/clasificacion.test.ts` contra la base local: **4 de 4**, con 1 omitido por diseño (I0).
- `scripts/verificar-referencias.py --base origin/tramo-10/h-4-h-6-demostracion-deuda`: 0 rotas.
- `scripts/comprobar-guardias-integracion.py`: OK, 4 suites.
- No se tocó ninguna migración ni la semilla, así que las baterías de `tests/base/` no se volvieron a correr.

## La revisión interna (paso 7 de G6)

Un agente sin el contexto de la sesión revisó solo estas correcciones, con las mismas instrucciones que
usa el revisor externo. **5 hallazgos, todos MEDIOS, y 3 sospechas**. Los 5 nacen de nuestras
correcciones. Cada uno se comprobó contra la fuente antes de corregirlo.

| # | Hallazgo | Cierre |
|---|---|---|
| R1 | La corrección 2 da a las cuatro funciones el mecanismo del `AND`, y solo dos tienen esa forma: `tengo_rol` y `supervisa_a` son un `EXISTS` que compara el argumento | **Corregido** en `acceso`: cada par con su mecanismo. Medido además que `supervisa_a(null)` se detiene con el sujeto `no-es-uuid`, así que la afirmación es «no» o un error para las cuatro |
| R2 | D-113 dice que «ninguno de los dos operandos puede fallar», y lo medido lo contradice | **Precisado** en D-113, sin cambiar la decisión: la premisa vale para los sujetos que emite el servicio de autenticación; con otro, la respuesta es un error, nunca «sí» |
| R3 | `tests/base/prueba-usuario-rol.py` explicaba el defecto anterior por el orden («el rol se comprobaba antes que el argumento») | **Corregido** el comentario: la condición no miraba el argumento; remite a la especificación |
| R4 | La cabecera de la suite de punta a punta decía que lo que naciera en la ventana «I1 lo pone en rojo», y la aserción ignora las organizaciones en «fallo», también las que tuvieron el turno tomado; «antes de cada llamada» no cubría N2; y dos aserciones se llamaban I1 | **Corregido el texto**: el límite dice ahora que una ajena en «fallo» no se ve; la guardia es «antes de cada llamada con el secreto»; la aserción por llamada se llama **I2** |
| R5 | La precisión de D-157 repetía el defecto: volvía a enumerar lugares como si fueran los únicos, y este mismo commit agrega otro (la copia del informe) | **Corregido**: la precisión ya no enumera; dice lo que sostiene la afirmación —ningún nombre, de ningún juego, en `tests/` ni en `scripts/`— |

| Sospecha | Resultado |
|---|---|
| La fila de la matriz daba a entender que solo falta la parte de **ver**, y el requisito pide también un caso por operación y situación | **Confirmada** leyendo `tests/unit/autorizacion.test.ts`: la parte de operaciones prueba que cada una tenga fila y la decisión por piezas, no un caso por celda. La fila del `readme.md` lo dice ahora. **La especificación todavía no lo declara**: queda a decisión de la Dirección. *Decidido el 09/12/2026: riesgo aceptado con característica futura (**D-158**), y la especificación de `acceso` lo declara en el requisito y en «Riesgos aceptados»* |
| N26 toma el primer `max_rows` sin mirar la sección; y el comentario del código no decía su límite | **Corregido**: N26 exige que `max_rows` aparezca una sola vez —rojo visto con un segundo `max_rows` en una sección de proyecto remoto, configuración devuelta idéntica— y el comentario de `TOPE_DE_FILAS` lleva el límite del proyecto desplegado |
| «Respondió «no» porque el motor evaluó primero el `IS NOT NULL`»: lo medido es el resultado, no la causa | **Corregido** en la especificación y en esta respuesta: se dice lo observado, sin el «porque» |

**Fuera del repositorio:** el charter de trabajo usa el mismo ejemplo con «ninguno puede fallar». No se
toca aquí; se lleva a la Dirección.

Después de estas correcciones: `pnpm typecheck` y `pnpm lint` sin errores, `tests/unit` **453 de 453**,
la suite de punta a punta **4 de 4**, el verificador de referencias con 0 rotas y las guardias de
integración en OK.
