# Revisión interna de la corrección del reloj de la entrada (D-112) — G6, paso 7

- Fecha: 29/11/2026
- Quién: agente sin el contexto de la sesión, con las mismas instrucciones que usa Thibaut.
- Qué revisó: solo los cambios de la corrección de D-112 en el árbol de trabajo sobre `36eba20`,
  más los ficheros completos que tocan.
- **No sustituye a Thibaut.** La ronda del tramo 6 ya se gastó (D-74, una por tramo), así que este
  es el único control adversarial que pasó este cambio, y así se dice en el pull request.
- Estado: **los 11 hallazgos atendidos** antes de pedir el OK de subida. Nueve corregidos; dos
  corregidos en parte, con lo que queda declarado abajo.

## Lo que el revisor ejecutó, no solo leyó

`pnpm lint`, `pnpm typecheck`, `pnpm test` (211/211 + 7 saltadas, antes de los hallazgos),
`pnpm build`, la suite de integración con la base local (7/7) y `verificar-referencias.py`
(0 rotas). Leyó la dependencia en su etiqueta —`gh api` sobre `supabase/auth` en `v2.192.0`— y
comprobó con `docker inspect` que el contenedor corre esa misma versión. Y **tres mutaciones**:

1. revertir la corrección → **P21 es la única que falla**, con el 401 y el mensaje literales;
2. revertirla y además tolerar 2 s en `dentroDelPlazo` → la caza **N30**;
3. tolerar **una hora solo en `entrar`** → **nada la caza**, ni las unitarias ni la integración.

La tercera es el hallazgo 1, y es la que justifica el paso: la corrección movió la lectura del
tiempo en un camino que no tenía ninguna prueba negativa de la condición del plazo.

**Lo que no pudo ejecutar:** un medidor propio de la latencia de emisión (crear cuenta de prueba y
repetir entradas). Lo detuvo el gate ENVIAR del propio proyecto, y el revisor **no reintentó ni
buscó vía alterna**: lo reportó. Por eso sus hallazgos 4 y 8 son de evidencia documental, no de
medición propia. Queda a decisión de la Dirección si ese medidor se autoriza y se versiona.

## Hallazgos y qué se hizo con cada uno

| # | Sev. | Hallazgo | Qué se hizo |
|---|---|---|---|
| 1 | ALTO | **El camino que cambió no tenía prueba negativa de la condición del plazo, y la especificación citaba N32 como si la tuviera.** N32 ejercita `sesionVigente`; N30 vive por debajo del punto que se tocó. Con una tolerancia de una hora metida solo en `entrar`, la suite completa pasaba | **Corregido.** Caso **N39**, visto fallar primero contra esa misma mutación: pase con momento de entrada una hora en el futuro, `() => AHORA`, y se exige rechazo con el mensaje único **y** el corte de la sesión. La frase de la spec ahora cita N39 para este camino y N32 para el otro |
| 2 | ALTO | **«El orden ya no puede invertirse… posterior al pase, siempre» afirma más de lo que se hizo: son dos relojes.** El sello lo pone el proceso del servicio (`internal/models/amr.go:31`, `currentTime := time.Now()`); la hora que se compara, este servidor. La corrección cierra el desorden dentro de un reloj, no el desfase entre los dos —que es lo que la regla sin tolerancia rechaza a propósito—, y contra un servicio remoto ese desfase es el término dominante | **Corregido.** El «siempre» se cambió por un **límite declarado**, con su cita de versión, archivo y línea, en la cabecera de `entrar`, en el requisito y en D-112. La atribución del caso remoto a la latencia se retiró: ahí domina el desfase |
| 3 | MEDIO | **`readme.md` seguía declarando 56 casos para `tests/unit/sesion.test.ts`.** Reincidencia exacta de un hallazgo ya corregido en el mismo fichero y la misma columna en el tramo 5. Los tres contadores «D-1 a D-112» sí se actualizaron; el de la línea de al lado, no | **Corregido.** 56 → **58**, y la descripción de la fila nombra los dos casos nuevos. La regla de verificación de totales existe para esto y aquí no se aplicó a esa columna |
| 4 | MEDIO | **Cuatro cifras presentadas como medidas, sin artefacto en el repositorio; y el «8,3 %» es una derivación disfrazada de frecuencia** (82,5/1000), que además choca con el 13,6 % observado sin reconciliarlo | **Corregido.** Se separa **lo observado** (3 corridas rojas de 22) de **lo estimado** (la probabilidad, derivada de la mediana de la latencia), el 8,3 % se retira, y se dice que el dato crudo salió de la bitácora del servicio, **no está versionado** y con el defecto corregido no se puede repetir |
| 5 | MEDIO | **D-112 decía «Corrige una atribución anterior» y el documento corregido no se tocó.** El candidato 8 del ticket de deuda (v2) sigue citando como evidencia un fallo de I2 que el equipo ya sabe mal atribuido, sin puntero | **Corregido en parte.** D-112 ahora dice «**Deja una atribución anterior por corregir**» y explica por qué: la versión siguiente de ese ticket es la que resuelve también el candidato 7 y espera la decisión de la Dirección. El ticket no se pisó, por la regla de versionado de entregables. **Queda abierto** y va en su v3 |
| 6 | MEDIO | **El ancla de versión del paso 8 no es comprobable desde el repositorio:** nada fija GoTrue v2.192.0 —la elige la herramienta `supabase`, que además avisó de una versión nueva—, así que el disparador de «volver a leer» no existe | **Corregido en parte.** Queda **declarado** en el requisito y en D-112 que v2.192.0 es la versión *observada* en el contenedor el 29/11/2026, no una versión fijada, y que una actualización puede cambiarla sin que nada lo delate. **Lo que falta** es el control que lo detecte —una comprobación que lea la etiqueta de la imagen y falle si no es la declarada—, que es trabajo nuevo y va como propuesta aparte |
| 7 | BAJO | **El radio declarado era correcto por una razón distinta de la escrita.** `sesionVigente` también toma su instante antes de `getSession()`, que puede renovar el pase; lo que salva ese camino es que la renovación **no vuelve a sellar** el momento de entrada | **Corregido.** La cabecera de `sesionVigente` dice ahora el motivo real, con las tres citas de la dependencia que lo sostienen y la condición que lo invalidaría |
| 8 | BAJO (sospecha) | **La narrativa atribuía el fallo solo a I1 y los números no cerraban:** hay tres llamadas sensibles (I1, I2, I6), y D-112 reatribuía un fallo de I2 a esta causa mientras el texto decía «el caso I1» | **Corregido.** El texto dice ahora «el caso que lo asevera directamente y los que comprueban la sesión después». La reconciliación fina de cuántas corridas falló cada caso no se puede hacer: el dato crudo no se conservó |
| 9 | BAJO | **P21 + N30 no fijaban «sin tolerancia» por debajo de un segundo:** una tolerancia de 1 s habría «arreglado» I1 igual de bien y nadie la cazaría, pese a que D-112 declara haber descartado justo esa alternativa | **Corregido.** N30 gana un caso de un milisegundo, visto fallar contra una tolerancia de 1 s en `dentroDelPlazo` |
| 10 | NIT | **Asimetría de la API en el mismo módulo:** `sesionVigente` recibe un `Date` y `entrar` un reloj, sin decir si la primera es deliberada | **Corregido.** La cabecera de `sesionVigente` lo declara deliberado y dice por qué |
| 11 | NIT | **El efecto secundario global vivía dentro de un campo de datos del escenario:** reordenar dos líneas de P21 la rompía con un error oscuro de Vitest en vez de un fallo legible | **Corregido.** El reloj falso se instala antes de construir el escenario, y el motivo queda escrito |

## Lo que el revisor comprobó y no encontró nada

Lo dice en vez de callarlo, y vale como evidencia a favor: **P21 prueba lo que dice** (revertida la
corrección, es la única que falla, con el 401 y el mensaje literales); **no contamina ni deja el
reloj sucio**; **la corrección no abre hueco** —un momento realmente futuro sigue venciendo—; **la
cita de la dependencia es correcta**, línea incluida, y el contenedor corre esa versión; **ningún
llamador roto**; y **no falta la misma corrección en otro sitio**: no hay otro `new Date()` ni
`Date.now()` en el código, y en SQL las tres comparaciones usan `statement_timestamp()`, que se
toma cuando el pase ya viajó en la petición —ese lado es además **estructuralmente inmune** a la
truncación, porque `floor(sello) ≤ sello < statement_timestamp()` con reloj compartido—.

Y descartó con evidencia una alternativa que **no es trivial**: un 429 por límite de tasa daría el
**mismo síntoma**, porque `rechazoDeCredenciales` acepta todo 4xx. La descartó leyendo la
dependencia: en v2.192.0 la ruta `/token` no lleva limitador, el ajuste `sign_in_sign_ups` de
`supabase/config.toml` no llega al contenedor, y el limitador de refresco no toca el grant de
contraseña. Queda anotado que ese 4xx indistinguible es deuda propia, ya conocida.

## Estado del árbol al terminar la revisión

El revisor dejó el árbol **byte a byte** como lo encontró: `git diff` idéntico a la copia que tomó
antes de empezar, los mismos ficheros modificados, sin untracked, sin stash, misma rama. Sus
ficheros de trabajo quedaron fuera del repositorio.

## Para la medida del control G6

Hallazgos de esta revisión nacidos de nuestra corrección: **11 de 11**. Dos altos. Los dos altos
los habría cazado una ronda adversarial, no nuestro propio verde: el hallazgo 1 porque ninguna
prueba cubría el camino modificado, y el 2 porque la afirmación era más fuerte que lo hecho. Es la
tercera vez que el paso 7 encuentra lo que el paso 1 no ve.
