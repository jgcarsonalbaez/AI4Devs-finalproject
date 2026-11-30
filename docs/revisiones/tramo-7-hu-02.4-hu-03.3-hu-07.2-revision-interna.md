# Revisión interna del tramo 7 — paso 7 del control G6

**Fecha:** 30/11/2026 · **Alcance:** `3c95f2d..83da4a4` (el tramo 7 completo, antes de la ronda de
Thibaut) · **Quién:** dos agentes **sin el contexto de la sesión** que construyó el tramo, con las
mismas instrucciones que usa Thibaut (`scripts/revisor-adversarial/instrucciones-adversarial.md`),
uno por capa: código y especificaciones, base de datos e integración continua.

**Por qué existe este paso.** Lo pide el control **G6** del charter: *«Un agente sin el contexto de
la sesión revisa solo los cambios, con las mismas instrucciones que usa Thibaut. Lo que encuentre se
corrige con los pasos 4 a 6 antes de enviar. No sustituye a Thibaut.»* Nació en el tramo 4, cuando
diez correcciones generaron once hallazgos nuevos.

**Resultado: 21 hallazgos** — 1 crítico, 7 altos, 13 medios. Es el número más alto de cualquier
revisión interna del proyecto, y eso es un dato sobre cómo se construyó el tramo, no solo sobre el
tramo: seis commits en cinco horas de madrugada, con la verificación corriendo detrás de la
construcción.

**Ninguno de los 21 lo encontró la construcción.** Dos los había declarado como límite, pero
declarados al revés: decían menos de lo que el defecto era.

---

## Cómo se lee la disposición

Cada hallazgo recibe una de tres respuestas, como la respuesta de la gerencia en una auditoría:
**corregido**, **riesgo aceptado** (real, pero corregirlo es desproporcionado; se escribe por qué) o
**descartado** (no es real; se escribe por qué). Y una cuarta que no es respuesta sino espera:
**decisión de la Dirección**, cuando el arreglo cambia una regla de negocio o una norma del método.

---

## Capa de base de datos e integración continua

| # | Severidad | Hallazgo | Disposición |
|---|---|---|---|
| B1 | **CRÍTICO** | `rechaza()` exigía `motivo` solo si hubo error. Sin error y con el dato igual devolvía «rechazado» sin mirar el motivo: seis de las nueve celdas de `usuario_rol` pasaban en verde **con el privilegio abierto**. El hallazgo 4 del tramo 5 reabierto en la otra rama de la misma función que lo corrigió | **Corregido** · `7acbb1e` |
| B2 | ALTO | La celda «insertar» de la matriz usa `insert into t select * from t where false`, que necesita INSERT **y** SELECT; el mensaje del motor no dice qué privilegio faltó, y `primera()` descarta el `HINT`, que es lo único que lo nombra. Con INSERT concedido y SELECT revocado la celda pasaría en verde | **Corregido** · insertar pasa a `default values`, que pide un solo privilegio. Rojo primero medido sobre `public.cliente`: con la sentencia vieja e INSERT abierto la celda seguía verde; con la nueva se pone roja |
| B3 | ALTO | Las ocho celdas del bloque Y (sesión cerrada) son ceros **sin su positivo**: nada prueba que esa cuenta, con la sesión abierta, vería alguna fila. El propio fichero prohíbe el cero sin control. Demostrado multicausal: un pase sin fila en `usuario` da los mismos ocho ceros | **Corregido** · **P4**, el positivo: la misma cuenta y el mismo pase, antes de cerrar la sesión, ven filas en las ocho tablas. Visto fallar quitándole la siembra de su fila en `usuario` — la causa que el revisor nombró: 0 de 8 |
| B4 | ALTO | P4 abre un privilegio dentro de una transacción que se deshace y **nada vuelve a medir que se cerró**; corre sin el pase que sí pone N1; y controla 1 de las 72 celdas, no las 72 | **Corregido** · P4 afirma ahora que la celda **se pone roja**, sobre las 24 sentencias y con el pase de N1; **P5** vuelve a medir que no quedó ningún privilegio abierto. Los dos vistos fallar: P4 sin el `grant` da 0 de 24; P5 apuntado a `select` nombra las ocho tablas |
| B5 | ALTO | Las dos pruebas nuevas no consultan `limpieza_incompleta()`, así que pueden salir en verde dejando cuentas en el servicio de autenticación; y crean las cuentas **fuera** del `try`, de modo que un fallo en la segunda deja la primera sin limpiar y sin mensaje | **Corregido** · las dos consultan la constancia al cerrar y crean las cuentas dentro del `try`. Visto fallar: con una limpieza fallida inventada, las dos salen con 1 **con todos sus casos en verde** |
| B6 | MEDIO | «El rol de la aplicación viaja en el pase» es **falso** —lo lee `tengo_rol` de `usuario_rol` por `auth.uid()`—, y las tres cuentas no reciben rol de aplicación: las 72 celdas no ejercitan «con cada uno de los tres roles» | **Corregido** · `7acbb1e` |
| B7 | MEDIO | La lista de esquemas ajenos vive en **tres copias** y nada las compara. El acotador declarado (P1/P2) solo cubre una dirección: un esquema que esté en la copia y no en `estructura.sql` excluye sus tablas **en silencio** | **Corregido** · se acabaron las copias: `esquemas_ajenos()` lee el bloque de `estructura.sql`, única fuente, y **se detiene** si no lo entiende. Un positivo y tres negativos en `prueba-scripts-base` (P8, N15–N17); N17 visto fallar quitándole la guarda |
| B8 | MEDIO | La CI pasó a correr el directorio `tests/integration` completo, pero nada comprueba que toda suite de ahí tenga su guardia de obligatoriedad: una tercera suite sin ella se saltaría en silencio con el trabajo en verde | **Corregido** · `tests/unit/guardia-integracion.test.ts`: recorre el directorio y exige la guardia en cada suite; falla también si no hay ninguna. Visto fallar quitándole el `runIf` a `sesion.test.ts` |
| B9 | MEDIO | P3 elige la regla restrictiva a quitar con un `ORDER BY` que no es total y colapsa duplicados en un diccionario; y controla 1 de las 8 tablas | **Corregido** · orden total, todas las reglas por tabla y control en las 8. Al extenderlo, `organizacion` salió **roja**: su predicado de separación está también en su única permisiva, así que su cero no lo explicaba la restrictiva — justo el hueco que el control de una sola tabla no podía ver. Visto fallar sin el `drop`: 8 de 8 en rojo |
| B10 | MEDIO | El `setup()` de los escenarios sigue sembrando fechas con `current_date` en los mismos ficheros cuya corrección del día dice lo contrario. Sin efecto hoy —ninguna restricción compara contra el «hoy» de la organización—, pero es la misma deuda en los sitios que el commit no tocó | **Corregido en lo que protege · riesgo aceptado en la deuda** · la justificación del revisor no se sostiene: sí hay reglas que comparan contra un «hoy» con zona (`a.fin >= (now() AT TIME ZONE c.zona_horaria)::date`, y `vigente_desde` contra el hoy de la organización). Medida una a una, ninguna siembra que las alcance está cerca del borde. Lo corregido es lo que cierra la puerta: `rechaza()` de `prueba-no-reportado.py` acepta `motivo`, y los seis casos de parámetros lo exigen. Visto fallar pidiéndole a N2 el motivo de la UNIQUE. La deuda queda como riesgo aceptado en la spec de no-reportados |
| B11 | MEDIO | La mitad «ver» del requisito «Matriz de permisos» no tiene mecanismo de completitud, y el tachado cierra con «ya no faltan» sin acotarlo a las celdas de escritura | **Corregido** · el tachado dice ahora «ya no faltan las celdas de ESCRITURA», y la mitad «ver» queda declarada como lo que falta, con qué la cubre hoy y que la decide la Dirección |

**Dos sospechas que el revisor no pudo demostrar y quedan anotadas:** que `insert … select *` fallaría
en el análisis ante una columna generada —hoy ninguna tabla de `public` tiene una—, y una frase del
readme dentro de la ficha histórica del tramo 4, que puede ser deliberada por la regla de no
reescribir registros.

---

## Capa de código y especificaciones

| # | Severidad | Hallazgo | Disposición |
|---|---|---|---|
| C1 | ALTO | El tipo `MotivoDeNoReportar`, sus seis valores y su orden son regla de negocio que **ninguna especificación declara**; la cabecera se autoriza citando una decisión de otra capability (D-107, que es del requisito «Motivo cuando no hay botón» de `aviso-inicio`). Verificado: cero apariciones en `openspec/` | **Decidido por la Dirección el 30/11/2026 · corregido** · **D-115**: los seis motivos y su orden entran en el requisito «Clasificación de no reportados», con su fundamento y la alternativa descartada |
| C2 | ALTO | `parametroVigente` **sí** dependía del orden de la lista: con un valor no numérico el comparador devuelve `NaN`, tratado como `0`, y `sort` estable deja ganar a la primera fila. La cabecera afirmaba lo contrario | **Corregido** · `7acbb1e` |
| C3 | ALTO | El dominio declarado de `clasificarAsignacion` enumeraba tres causas de excepción y son **seis**; y atribuía la comprobación del margen a `vencimientoDelMargen`, que este módulo no importa ni llama. Una de las causas daba un mensaje **falso**: un instante inválido culpaba a una zona que existe | **Corregido** · `7acbb1e` (la causa del margen queda **declarada**, no corregida: adelantarla cambiaría el motivo de casos ya probados; candidato a H-5) |
| C4 | MEDIO | «Entonces solo pueden caer N7 y N9» es falso: el control roto vive en código compartido y caen **cuatro** (también P20 y P22 de `aviso.test.ts`). La medición corrió una sola suite y se reportó como «los controles del producto» | **Corregido** · `7acbb1e` |
| C5 | MEDIO | «Lo fija el caso P7»: P7 es «cada clave se queda con lo suyo» y no toca el margen. Lo fijan N7 y N9 | **Corregido** · `7acbb1e` |
| C6 | MEDIO | El dominio del margen en el código (acepta 0) es más ancho que el del modelo de datos (`CHECK margen > 0`), y **ninguna prueba afirma el invariante de los minutos** —ni `>= 1` ni `>= 0`—, que la respuesta de la ronda 1 del tramo 6 asignó explícitamente a HU-07.2 | **Corregido** · **P24** fija el dominio del código (acepta 0) y lo cruza con el de la base (`CHECK margen > 0`, caso N2); `margenValido` lo declara. Si alguien estrecha el código, P24 lo dice; si alguien ensancha la base, N2 |
| C7 | MEDIO | `CLAUDE.md` §4 del proyecto pide que el primer commit del ticket sean **los tests fallando** y el segundo el código. HU-07.2 fue un solo commit, y la cabecera lo admite: «las 41 pasaron a la primera». El sustituto —romper quince controles— no está autorizado en ninguna decisión | **Decidido por la Dirección el 30/11/2026 · cubierto** · **D-116**, Dispensa formal: norma afectada, paliativo medido, lo que el paliativo NO da, solución definitiva y vigencia |
| C8 | MEDIO | La especificación declaraba 62 casos de `prueba-no-reportado.py` y son 70, en el documento que manda sobre el readme | **Corregido** · `7acbb1e` |
| C9 | MEDIO | «Las dos comparan fechas como texto, así que las dos comprueban la forma antes» no es cierto siempre: `some` corta en el primer verdadero y la segunda fila no se valida. Efecto inocuo, afirmación de más | **Corregido** · la cabecera dice ahora que se valida la fecha que SE MIRA, no todas, y por qué el efecto es inocuo |
| C10 | MEDIO | «Si el módulo añade una tabla, entra sola» promete cobertura automática: entra en el bucle, pero la siembra es a mano, así que la primera tabla nueva pone en rojo P1 y los dos casos de su pareja. El fallo es ruidoso —eso está bien—, la frase no | **Corregido** · «entra sola **en el recorrido**», y dicho que la siembra es a mano y que la tabla nueva se siembra en el mismo cambio. Acotado en la suite y en la spec |

**Lo que el revisor de código comprobó y NO resultó defecto**, que vale registrar porque son las
afirmaciones que más costaba sostener: el refactor de `lib/aviso/regla.ts` **no mueve comportamiento**
(reconstruido línea a línea, no solo por los 58 casos en verde); la aritmética de zonas hace lo que
D-81 y D-48/D-58 mandan, y el riesgo D-79 se comporta como está declarado; las seis comparaciones de
texto pasan por su comprobación de forma; el radio de «falta el parámetro» está bien resuelto; y la
cabecera de `tests/integration/separacion.test.ts` declara y mide que **no prueba lo que su nombre
sugiere**, que es lo contrario de un hallazgo.

**Lo que ninguno de los dos pudo verificar:** las mediciones de HU-03.3 que necesitan la base
levantada quedaron sin verificación independiente en la capa de código, y el revisor de base no
ejecutó la mitad «quitar» del crítico B1 porque el gate BORRAR del proyecto detuvo el comando. Las
trece filas restantes de la tabla de quince roturas se leyeron, no se ejecutaron una por una.

---

## Las dos que esperaban decisión de la Dirección — decididas el 30/11/2026

**C1 — los motivos no tienen autoridad en la especificación.** El arreglo es añadir al requisito
«Clasificación de no reportados» los seis motivos y su orden, con su fundamento, y eso es cambiar la
especificación: lo aprueba la Dirección. La alternativa es al revés —que el módulo no devuelva
motivo, solo si entra o no—, y entonces hay que quitar cuatro casos y decidir qué registra la
ejecución. **Lo que no se puede dejar:** comportamiento probado que ningún documento gobierna, porque
el día que HU-07.3 o HU-08 decidan otro orden no habrá dónde mirar quién tiene razón.

**C7 — la norma de los dos commits no se cumplió.** No se puede corregir hacia atrás: la historia es
la historia. Las salidas son dos: **Dispensa** formal (norma afectada, paliativo —los quince
controles rotos uno por uno—, solución definitiva y fechas), que es el mecanismo que el charter ya
tiene para el atajo con el reloj puesto; o **declararlo cumplido por otra vía**, y entonces la norma
se reescribe para decir qué vale como equivalente. Lo que el charter no admite es la omisión
silenciosa.

**Lo que decidió la Dirección.** C1 → **D-115**: los seis motivos y su orden entran en el requisito
«Clasificación de no reportados», con el fundamento del orden escrito y la alternativa descartada.
C7 → **D-116**, Dispensa formal, con la norma afectada, el paliativo medido, **lo que el paliativo
no da** —romper después mide que el control discrimina, no que la prueba precediera al código—, la
solución definitiva y su vigencia, que es solo HU-07.2.

---

## Estado al cerrar las correcciones (30/11/2026)

Los **21 hallazgos** tienen disposición: **19 corregidos**, **1 riesgo aceptado** (la mitad de B10
que es deuda de siembra, anotada en los riesgos aceptados de `no-reportados`) y **1 declarado y no
corregido** (la causa 6 del dominio de `clasificarAsignacion`, candidata a H-5). Ninguno queda
pendiente.

**Tres cosas que las correcciones destaparon y que no estaban en los 21:**

1. `public.organizacion` lleva el predicado de separación también en su **única** regla permisiva,
   así que su cero no lo explicaba la restrictiva sola. Lo vio el control de B9 al extenderse de una
   tabla a ocho — el hueco que un control de una sola tabla no puede ver.
2. La corrección de B7 traía su propio defecto: `Path.relative_to` lanza cuando la ruta cae fuera
   del repo, y lanzaba **dentro del mensaje de error** que íbamos a dar. Lo cazó un caso escrito en
   la misma corrección.
3. Al justificar B10 escribí que los casos de parámetros podían estar pasando por la UNIQUE en vez
   de por su restricción. Es falso, y lo midió el motor: con las dos violadas, PostgreSQL 17.6
   reporta la restricción. La afirmación se corrigió **antes** de quedar escrita como razón.
