# Respuesta a la ronda 2 — rama `tramo-7/hu-02.4-hu-03.3-hu-07.2-permisos-separacion-reporte`

> Lunes 30/11/2026. Responde a
> `thibaut-tramo7-ronda2/revision-thibaut-tramo7-ronda2-20261130.md` (una corrida; encargo v1, diff
> `c3eaa22..9975426` y los tres contratos completos). **6 hallazgos (3 ALTO, 3 MEDIO), ninguno
> crítico, y una sospecha que el revisor no pudo elevar.** Segunda ronda del tramo por **D-117**,
> que gastó la excepción a D-74: una tercera exige decisión nueva de la Dirección.
>
> **La Dirección levantó el congelamiento del PR #8 para esta corrección** (30/11, tarde): se cierra
> lo del tramo 7 y lo de tramos anteriores en su sitio, y solo sale lo que se decida deliberadamente
> para la versión siguiente. Las correcciones siguieron el control G6 completo.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 5 |
| Sin corrección de código: defecto del material entregado, no del repositorio (C) | 1 |
| **Total de hallazgos** | **6** |
| Sospecha elevada por nosotros, confirmada y corregida | 1 |
| Hallazgo preexistente que el control destapó al aplicarlo entero | 1 |

En dos commits sobre `552db05`: **`f0810fe`**, las correcciones de los seis hallazgos, y el que cierra
los **8 hallazgos de la revisión interna del paso 7** —última sección de este documento, que es la
que más enseña—.

**Lo que las dos rondas tienen en común, y conviene decirlo antes de los hallazgos:** los dos ALTOS
de fondo —la matriz y la guardia— nacen del mismo gesto. La ronda 1 escribió bien *por qué* algo no
estaba cubierto y **trató esa descripción como si fuera la corrección**. Un requisito no se cumple
con una nota que dice que no se cumple. El encargo de esta ronda heredó ese error cuando declaró
«los diez están cerrados».

---

## Hallazgo por hallazgo

### A · ALTO — La matriz sigue sin probar los tres roles de aplicación

**Aceptado y corregido.** El revisor tiene razón entera: la corrección de la ronda 1 reconoció la
ausencia y no la cerró.

Las tres cuentas existían solo en el servicio de autenticación —sin fila en `public.usuario` ni en
`public.usuario_rol`—, así que ninguna tenía rol de aplicación y los nombres de los casos
(`…direccion.insertar`) rotulaban un rol que el caso no establecía. Las 72 celdas no ejercitaban
«con cada rol», que es la letra del requisito.

Ahora `tests/base/prueba-matriz-permisos.py` crea una organización, mete a las tres personas en
`public.usuario` y le da a cada una su fila de `public.usuario_rol`. El caso **P6** lo comprueba
**antes** de medir una sola celda, y lo comprueba por donde importa:

- con el **pase de cada persona**, no como `postgres`;
- a través de **`public.tengo_rol`**, que es el camino por el que la aplicación lee el rol, no
  mirando la tabla directamente;
- en sus **dos caras**: que cada una tenga el suyo y que **no** tenga los otros dos —una fila de más
  haría que las tres celdas de una tabla volvieran a medir lo mismo—.

**Visto en rojo primero** (paso 5): neutralizando el alta de roles, P6 falla y las tres cuentas dan
`['f', 'f', 'f']`, que es literalmente el estado que el hallazgo describe. En verde: **79 de 79**
casos, 78 antes.

**Dos cosas las dijo el motor al escribirlo, no nuestra memoria** (paso 8): el correo de
`public.usuario` tiene que ser **el de la cuenta de autenticación** —con uno inventado la base
rechaza el alta—, y el disparador `organizacion_parametros_de_arranque` pone dos filas en
`public.parametro` que **retienen la organización** por `parametro_organizacion_fkey`, así que la
limpieza las borra antes. La primera corrida falló por lo primero y la limpieza por lo segundo; las
dos quedaron corregidas y escritas en el fichero.

**El límite que queda, y es solo el que ya estaba declarado:** los tres roles de persona comparten
el rol de la base `authenticated`, así que las nueve celdas de una tabla siguen midiendo el mismo
privilegio tres veces. Eso no es un hueco —es la única palanca que el requisito les reconoce, y lo
que vigilan es que nadie la abra—. Lo que cambió es que **el estado medido es el que el nombre
dice**.

**Texto viejo corregido** (paso 2): la afirmación «ninguna tiene rol de aplicación» vivía además en
`openspec/specs/acceso/spec.md`, que es la que gobierna. Puesta al día. El registro histórico de la
revisión interna (hallazgo B6) no se reescribe.

### B · ALTO — La comprobación ejecutable de las guardias es existencial, no «por cada suite»

**Aceptado y corregido.** El razonamiento del hallazgo es exacto, contraejemplo incluido.

Corriendo `tests/integration` de una vez, `vitest` devuelve **un solo código** para todas: bastaba
que **una** suite fallara para que el paso imprimiera «OK». La regla que el paso dice comprobar es
**universal** —toda suite ejecuta su guardia— y la medición era **existencial**. Una suite con la
guardia en código muerto —`if (false) {` y la guardia en la línea siguiente, que además pasa la
comprobación de forma porque empieza la línea— quedaba tapada por el fallo de la otra.

El paso de `.github/workflows/ci.yml` corre ahora **una llamada por suite** y exige que **cada una**
falle, con el estándar de scripts auto-verificables del charter: freno de seguridad para no pasar en
vacío si el directorio queda sin suites, un mensaje nuestro por suite, y validación 1 a 1 con
esperado / encontrado / estado. Se escribió **sin arrays ni `nullglob`** para que corra igual en el
runner y en una máquina de desarrollo, y así poder probarlo de verdad antes de subirlo.

**Y una segunda vuelta, porque la primera corrección seguía corta.** Correr suite por suite hace la
medición universal, pero seguía tomando **cualquier** código distinto de cero como prueba de que la
guardia se ejecutó. No lo es: un error de importación, una dependencia que falta o un fichero sin
`describe` también salen con 1, así que una suite sin guardia pasaba el control con solo estar rota
por otro motivo. Y el glob era de un solo nivel mientras `vitest.config.ts` declara `**`. Lo cazó la
revisión interna del paso 7 (**H2** y **H3**), y obligó a rehacer la corrección, no a retocarla:

- La lógica vive en **`scripts/comprobar-guardias-integracion.py`**, que lee el informe JSON de
  `vitest` y exige un caso **`failed` cuyo nombre pertenezca al bloque de la guardia**. Un fallo de
  carga no produce ese caso, así que ya no cuenta como prueba de nada. Busca las suites
  **recursivamente**, y no pasa en vacío.
- Tiene su **propia batería**, `tests/harness/prueba-comprobar-guardias.py` (13 casos), en el trabajo
  de guardarraíles.

**Medido** (paso 5): contra las suites reales, **2 de 2** ejecutan su guardia y fallan por ella; y
con las dos piezas viejas la batería del control pone **4 casos en rojo** y sale con 1 —entre ellos
el que daba por buena una suite rota, que es H2 exacto—.

**Lo que NO se endureció, y por qué:** el patrón de `tests/unit/guardia-integracion.test.ts` sigue
anclando al principio de línea, así que el contraejemplo sigue pasando **esa** comprobación. Es
corrección mínima (paso 4) y es correcto por diseño: esa pieza es de **forma** y ya declaraba este
límite; lo que faltaba era que la pieza de **fondo** lo cerrara, y ahora lo cierra. El
contraejemplo quedó escrito en su cabecera con nombre y apellido.

### C · ALTO — Los archivos declarados como contrato «al día» no corresponden al diff revisado

**Aceptado. No hay corrección de código: el defecto es del material que le entregamos, y es
nuestro.**

La causa, con los tiempos: el encargo se escribió a las **15:59**; después llegó el commit
**`552db05`** (tickets v5 y PRD v9); y a las **16:53** se lanzó la revisión adjuntando los **specs
completos de `552db05`** junto a un **diff que paraba en `9975426`**, declarando que lo posterior
«solo añade D-117». **Eso era falso en el momento de lanzar.** El revisor no podía saber qué estado
gobernaba, y tenía razón en no poder garantizar que todos los cambios del contrato cayeran dentro
del rango revisado.

**En el repositorio no hay contradicción, y se comprobó en vez de afirmarlo.** La frase de
`openspec/specs/acceso/spec.md`, en el requisito «Separación por organización en la base», es
correcta en sus tiempos verbales: H-4 del recorte v5 **no pedía** repetir los once casos, y los
tickets v5 **sí los piden**, uno a uno, en H-4.5. *(El informe de Thibaut la cita como la línea 589;
se nombra aquí por requisito porque las correcciones de esta ronda movieron las líneas de ese
fichero, y una cita por número habría quedado rota — lo cazó `verificar-referencias`.)* El barrido
de `H-4.5` por **todo** el repositorio —con `--no-ignore-files` y las exclusiones de `node_modules`,
`.next` y lo generado— no encuentra ninguna otra afirmación que dependa del estado viejo: las
menciones son los tickets v5, el `CLAUDE.md` del proyecto y esa frase, y las tres concuerdan.

*Dato del propio barrido, por si sirve para calibrar el control:* en **este** repositorio el
`--no-ignore-files` apenas cambia nada —**234** archivos recorridos frente a **228** sin él, seis de
diferencia—, porque su `.gitignore` no es de denegación por defecto. Donde el control es decisivo es
en el repositorio de trabajo, cuyo `.gitignore` ignora casi todo a propósito: allí la misma bandera
lleva el barrido de **39** archivos a **402**, medido hoy. Conviene saberlo para no dar por hecho que
la bandera rinde igual en los dos sitios: aquí lo que importa son las **exclusiones**, no la
bandera.

**Lo que corresponde es un control del proceso, y se propone a la Dirección, no se da por puesto:**
el encargo debe declarar el **commit** del que salen los archivos completos, el diff debe terminar
en **ese mismo** commit, y si entre escribir el encargo y lanzarlo aparece un commit nuevo, el
material se rearma. Sería el paso 9 del control G6. *Queda propuesto; un control que el agente se
pone solo no está aprobado ni se audita.*

### D · MEDIO — La validación de calendario se niega como cambio de comportamiento

**Aceptado y corregido.** La frase decía «era una corrección, no un cambio de comportamiento», y
usaba la **legitimidad** del cambio para negar su **observabilidad**. Son dos cosas distintas: con
`2026-02-31` la función pasó de devolver esa cadena a **lanzar**, así que un llamador que antes
seguía adelante ahora se detiene. Que el comportamiento anterior incumpliera el contrato explica por
qué el cambio es legítimo; no lo vuelve inobservable.

Corregido en `openspec/specs/aviso-inicio/spec.md`, declarándolo como cambio observable y dejando
dicho cuál era el error de razonamiento. **El propio documento ya lo decía bien 17 líneas más
abajo**, en el párrafo del radio: «ahora el cálculo se detiene también donde antes seguía con un
dato falso». El barrido no encuentra la negación en ningún otro sitio.

### E · MEDIO — El conteo vigente de `aviso.test.ts` es contradictorio

**Aceptado y corregido.** La suite tiene **63** casos al llegar el hallazgo y la spec decía **59**.
El 59 describía el estado intermedio: posterior a N28 y anterior a los cuatro del calendario.

- `openspec/specs/aviso-inicio/spec.md`: al día.
- `openspec/specs/no-reportados/spec.md`: la frase «N28 lleva esa suite a 59 casos» era cierta como
  relato y falsa como total vigente. Reescrita: N28 **fue** el caso 59, y se dice en qué está hoy.

Con los dos casos de la sospecha (sección G) la suite queda en **65**, que es lo que declaran la
spec y el readme.

**Y aplicando el control de totales a TODAS las filas y no solo a la señalada, apareció otra**
—sección H—.

### F · MEDIO — `_FILA_AJENA` acepta bloques `VALUES` que PostgreSQL rechaza

**Aceptado y corregido.** La coma era opcional en **toda** línea, así que validar la forma de una
línea suelta no podía ver un error que vive **entre** dos líneas.

**Comprobado contra el motor real, no de memoria** (paso 8): los dos bloques del hallazgo dan
`ERROR: syntax error at or near "("` (falta la coma) y `at or near ")"` (coma detrás de la última),
y el bloque bien puntuado devuelve 2. Es el hallazgo 4 de la ronda 1 al revés: allí el lector veía
filas donde el motor no veía ninguna; aquí leía un bloque que el motor no llega a ejecutar.

`scripts/base/base_local.py` captura la coma y comprueba la **secuencia**: cuando llega una fila
nueva, la anterior tenía que acabar en coma; y la última no puede acabar en coma. Cada rechazo con
mensaje nuestro.

**Visto en rojo primero:** con las dos comprobaciones neutralizadas, N20 y N21 fallan devolviendo
`2 esquemas: auth, supabase_migrations` de un bloque que PostgreSQL rechaza. Casos **N20**, **N21**
y el control **P9** —que el bloque bien puntuado se siga leyendo entero, en orden y sin perder
filas, porque un lector que rechazara todo pasaría los dos negativos—. **27 casos a 30.**
Comprobado además que el `estructura.sql` real se sigue leyendo: 15 esquemas.

---

## G · La sospecha que el revisor no pudo elevar: confirmada, y peor

El informe la dejó como sospecha porque `FECHA_VALIDA` no estaba en el diff. **La confirmamos
contra el motor, y era real.**

`FECHA_VALIDA` admite `\d{4}`, así que `0000-02-29` pasaba la forma **y el calendario** —el año 0 es
bisiesto en el proléptico gregoriano y nuestra aritmética lo dice bien—. Y después
`Date.UTC(0, 1, 29)` devuelve **`1900-03-01`**: JavaScript lee los años 0 a 99 como 1900 a 1999, de
modo que **movía el año un milenio y además reparaba el día**, porque 1900 no es bisiesto. Eso
contradecía la garantía que el comentario de `diaDeLaSemana` declaraba —que pasar por
`diaBienEscrito` elimina toda reparación— y era la misma familia del caso N31, por una puerta que la
corrección de la ronda 1 no cerró.

Medido con **Node `v26.5.0`** el 30/11/2026: `Date.UTC(0,1,29)` → `1900-03-01T00:00:00.000Z`;
`Date.UTC(99,11,31)` → `1999-12-31`; `Date.UTC(100,0,1)` → `0100-01-01`. **El corte es exacto en
100**, así que el piso del año es el **límite del motor** y no una regla de dominio inventada.

Se rechaza en **`diaBienEscrito`, la puerta única**, y no en cada función que usa `Date.UTC`: una
garantía que una función hermana se salta no es una garantía, que es justo el hallazgo 2 de la ronda
1. Las comparaciones de texto no necesitarían el piso, y un solo contrato para todos los llamadores
vale más que un piso ajustado por función.

**Lo que el piso NO cubre, y la revisión interna obligó a decirlo** (H4): hay **tres** funciones con
`Date.UTC`, no dos. `comoSiFueraUTC` toma su año de `Intl` y no pasa por la puerta; en el borde
`0100` su sondeo de `0099-12-31` da un desfase de 999 302 081,87 minutos. El resultado observable
sale bien porque el filtro de igualdad exacta descarta ese candidato, y queda **declarado, no
corregido**.

Casos **N32** —visto fallar primero con la guarda neutralizada— y **P29**, el control del borde que
sí vale. Es también un cambio de comportamiento observable, y se declara como tal.

## H · Lo que el control destapó al aplicarlo entero

El hallazgo E señalaba **una** cifra. El control de verificación de totales del charter pide cruzar
**todas**, así que se cruzaron las **30 filas** de la tabla de pruebas del readme contra sus
corridas reales. Apareció una discrepancia **preexistente**, ajena a esta ronda:
`tests/harness/prueba-verificar-referencias.py` declaraba **64** casos y son **66**.

Los añadió `552db05`, y lo revelador es que **el propio mensaje de ese commit dice «66 de 66»**
mientras la fila del readme se quedó en 64. Es la familia exacta del hallazgo E: el mismo cambio que
añade casos deja la cifra vieja en otro sitio.

Corregido. **Resultado del cruce: 30 filas, 0 difieren.**

*Se corrige fuera del alcance estricto de corrección mínima (paso 4) porque la Dirección pidió
explícitamente cerrar todo lo del PR #8 y de tramos anteriores, y porque es una cifra: riesgo nulo y
misma familia que un hallazgo de esta ronda.*

---

## Verificación

| Qué | Resultado |
|---|---|
| `pnpm test` | **270** (268 más N32 y P29) |
| `tests/base/`, los 19 ficheros | **0 en rojo** |
| Harness | **66 de 66** |
| `verificar-referencias --base origin/feature/entrega-1-JC` | **3516 referencias · 0 rotas**, inmutabilidad incluida |
| `verificar-tickets` (tickets v5 × backlog v5) | **TODO COHERENTE** |
| `verificar-cruce-recorte` | **el cruce del documento coincide con el calculado** |
| `pnpm lint` · `tsc --noEmit` | limpios |
| Cruce de las 30 filas de conteos del readme | **0 difieren** |

Los casos nuevos vistos fallar primero contra el código sin corregir: **N20** y **N21** (los
separadores), **N32** (el piso del año), **P29** (tras rehacerlo por H1, simulando la
reinterpretación del año) y **P6** —que es un positivo, no un negativo, y se vio fallar neutralizando
el alta de roles—. La batería del control de guardias se vio en rojo con sus dos piezas viejas, 4
casos.

## Lo que queda dicho, no corregido

1. **El control del proceso del encargo** (hallazgo C) está **propuesto** a la Dirección, no
   implementado.
2. **El patrón de forma de la guardia** sigue sin ver el código muerto sin indentar: lo cierra la
   pieza de fondo, y está escrito en su cabecera.
3. **`verificar-tickets` y `verificar-cruce-recorte` salen con código 0 ante un `Traceback` de uso**
   —les falta el argumento y no lo dicen con mensaje propio—. Es el **candidato 11** de la ficha de
   deuda; no se toca en esta ronda (paso 4).
4. **Una organización huérfana en la base LOCAL**, del primer intento de la corrección de A, con su
   script auto-verificable **pendiente del OK de la Dirección**. No afecta a ninguna prueba: la
   batería entera salió verde con ella puesta.
5. ~~La cabecera de `tests/base/prueba-acceso-organizacion.py`~~ — **corregida en esta ronda.** Decía
   a la vez que quita la cuenta al terminar y que la cuenta queda en la base local; la segunda mitad
   era falsa, porque el `finally` llama a `quitar_cuenta()` para todas. Venía anotada como «no
   corregible por el congelamiento del pull request», y al levantarlo dejó de tener esa excusa.
   Comprobado: 40 de 40 casos y `auth.users` sigue en 6 tras la corrida.

**Esta respuesta no ha pasado por Thibaut:** D-117 gastó la excepción a D-74, así que una tercera
ronda del tramo 7 exige decisión nueva de la Dirección. Lo que sí pasó es la **revisión interna del
paso 7**, con un agente sin el contexto de la sesión, y la sección siguiente dice qué encontró.

---

## La revisión interna del paso 7, y por qué esta sección es la más importante

**Encontró 8 hallazgos en las correcciones de arriba: 1 ALTO, 5 MEDIO y 2 BAJO.** Los ocho se
corrigieron antes de escribir esto. Están nombrados aquí con su identificador porque los comentarios
del código los citan.

| # | Nivel | Qué encontró | Cerrado con |
|---|---|---|---|
| **H1** | **ALTO** | **P29 no podía fallar nunca**, y su comentario afirmaba lo contrario | el día de la semana que sí discrimina |
| H2 | MEDIO | el paso de CI tomaba **cualquier** código ≠ 0 como prueba de que la guardia se ejecutó | un script que lee el informe JSON |
| H3 | MEDIO | el glob era de un nivel y `vitest.config.ts` declara `**` | búsqueda recursiva |
| H4 | MEDIO | «las **dos** funciones que usan `Date.UTC`» — son **tres** | la afirmación corregida y el caso declarado |
| H5 | MEDIO | «el piso no ensancha el radio **porque las fechas vienen de columnas `date`**» — falso | medido contra el motor |
| H6 | MEDIO | la cabecera que corregí **sustituía una frase falsa por otra** | la preparación dentro del `try` (B5) |
| H7 | BAJO | el mensaje del piso daba una causa falsa para la mayoría de sus llamadores | reformulado |
| H8 | BAJO | P6 se llamaba «condición previa» y no condiciona nada | dicho como lo que es |

**H1 es el que más enseña, y es el error que esta misma respuesta acusa en la ronda 1.** P29 se
presentaba como «el control de verdad: si el piso estuviera mal puesto, este día de la semana sería
el de 1900». Marcaba los **siete** días como laborables, así que `esDiaLaborable` devolvía `true`
para cualquier año: **pasaba idéntico con el piso quitado**. Una prueba que no puede fallar no
respalda nada, y su comentario declaraba la garantía contraria — exactamente «afirmar más de lo
hecho», en el mismo lote de correcciones que señala ese defecto en otros.

Cerrado con los días que discriminan: `0100-01-01` es **viernes** y `1900-01-01`, **lunes** (medido
con Node `v26.5.0`). Con solo el viernes marcado la respuesta es `true` únicamente si el año llegó
intacto; con solo el lunes, `false` por lo mismo. Más un control del control, que comprueba que esos
dos días son de verdad distintos. **Visto fallar:** simulando la reinterpretación en `diaDeLaSemana`
(`Number(m[1]) % 100`), P29 falla con `expected false to be true`. Antes no fallaba con nada.

**H2 y H3 obligaron a rehacer la corrección de la guardia, no a retocarla.** La medición por suite
seguía tomando cualquier fallo como prueba: un error de importación, una dependencia que falta o un
fichero sin `describe` **también** salen con 1, así que una suite sin guardia pasaba el control con
solo estar rota por otro motivo —el contraejemplo que la corrección perseguía—. Y el glob de un nivel
dejaba invisible cualquier suite en un subdirectorio, que `vitest` sí corre.

La lógica salió del YAML a **`scripts/comprobar-guardias-integracion.py`**, que lee el informe JSON
de `vitest` y exige un caso **`failed` cuyo nombre pertenezca al bloque de la guardia** —no un código
de salida—, y busca las suites recursivamente. Tiene su propia batería,
**`tests/harness/prueba-comprobar-guardias.py`** (13 casos), en el trabajo de guardarraíles: *un
control sin prueba propia es el que nadie audita*. Vista en rojo con las dos piezas viejas: 4 casos
fallan y sale con 1.

**H4 y H5 son el paso 8 de G6 aplicado contra mí:** declaré dos límites sobre dependencias ajenas
sin leerlas.

- **H4:** hay **tres** `Date.UTC` de cálculo, no dos. `comoSiFueraUTC` toma su año de `Intl`, no de
  una cadena, así que **no pasa por la puerta**. En el borde que el piso declara seguro eso se nota:
  el sondeo de `0099-12-31` da un desfase de **999 302 081,87 minutos**. El resultado observable sale
  bien —el filtro de igualdad exacta descarta ese candidato— pero es un cálculo que adivina en
  silencio dentro de un módulo que promete detenerse. **Declarado, no corregido:** arreglarlo es un
  cambio de otro tamaño (paso 4).
- **H5:** PostgreSQL **acepta** esos años. `'0099-12-31'::date` y `'0001-01-01'::date` son válidos, y
  ninguno de los CHECK de las tablas implicadas acota el año. Así que el piso **sí** ensancha el radio
  de D-110, y mi frase lo negaba apoyándose en una propiedad del motor que nunca comprobé. Corregido
  con la medición, y de paso: no son «tres fechas», son seis — `lib/no-reportado/regla.ts` llama a
  `diaBienEscrito` tres veces más, y su propio spec ya decía «las seis fechas».

**H6 es el más incómodo, y por eso va entero.** La corrección de la cabecera de
`prueba-acceso-organizacion.py` —la del punto 5 de la lista de abajo— **cambió una frase falsa por
otra**. Escribí «las quita todas al terminar», y la preparación estaba **fuera** del `try`: un fallo
en la segunda cuenta terminaba el proceso con la organización, sus parámetros y la primera cuenta ya
creados, **sin que el `finally` corriera** y sin dejar nada en la constancia. Es el hallazgo **B5**,
que el fichero hermano ya tenía resuelto al lado. Cerrado moviendo la preparación adentro.
Demostrado que el patrón viejo moría sin limpiar y el nuevo limpia. **Sustituir una frase falsa por
otra es la forma más fácil de cerrar un hallazgo sin cerrarlo**, y es el mismo gesto que esta
respuesta atribuye a la ronda 1, una capa más abajo.

**Lo que la revisión interna NO encontró**, y vale decirlo porque son las áreas donde más se buscó:
la comprobación de separadores de `_FILA_AJENA` es correcta en todos los bordes que probó —una sola
fila, comentarios entre filas, comentario al final de línea, bloque vacío—; el `finally` de la matriz
es completo en todos los puntos de fallo, con el estado de la base **idéntico** antes y después de
una corrida; y de los conteos, **cero cifras divergentes** sobre las que cruzó una a una.

**Un apunte de método, porque cambia cómo hay que leer el resto de este documento.** La revisión
interna encontró más hallazgos (8) que la ronda externa (6), y su ALTO era peor que ninguno de los
tres de Thibaut: una prueba que no podía fallar respaldando la corrección de una sospecha. Es la
cuarta vez que el paso 7 caza lo que la ronda siguiente habría cobrado. *Y su hallazgo H6 dice algo
sobre esta ronda en particular: el lote que acusa a la ronda 1 de confundir la descripción con la
corrección cometió el mismo error dos veces —P29 y la cabecera—. Nombrar un defecto no inmuniza
contra él.*
