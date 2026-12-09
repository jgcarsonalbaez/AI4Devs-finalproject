# Respuesta a la ronda 2 — rama `tramo-10/h-4-h-6-demostracion-deuda`

> Miércoles 09/12/2026 (fecha verificada con `date`). Responde a la
> [ronda 2](tramo-10-h-4-h-6-demostracion-deuda-ronda2.md): una corrida corta del 09/12/2026 a las
> 11:22 EST sobre las correcciones de la ronda 1 (`499bd2f..6d915c9`: `e82ce50` y `6d915c9`), con
> `lib/autorizacion/permisos.ts`, `tests/unit/autorizacion.test.ts` y
> `tests/integration/clasificacion.test.ts` completos. **7 hallazgos: 3 ALTOS y 4 MEDIOS**, ninguno
> crítico, y 4 sospechas.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido en la prueba, con el hallazgo reproducido y el rojo visto | 3 (1, 2 y 3) |
| Corregido en el texto, con la afirmación medida de nuevo | 4 (4, 5, 6 y 7) |
| **Total de hallazgos** | **7** |

Suma: 3 + 4 = 7. Ninguno se aceptó como riesgo ni se descartó. La Dirección había fijado antes de la
ronda corregir hoy solo lo ALTO y declarar lo MEDIO; al ver que los cuatro MEDIOS eran frases falsas
que se corrigen con una línea, decidió corregir los siete.

**De dónde nacen, que es la métrica de G6:** 6 de 7 nacen de nuestras propias correcciones —3 de
`e82ce50` (1, 5 y 6) y 3 de `6d915c9` (3, 4 y 7; del 3, la afirmación)— y 1 ya existía (2).

## Hallazgo por hallazgo

| # | Severidad | Hallazgo | Cierre | Prueba |
|---|---|---|---|---|
| 1 | ALTO | N26 lee cualquier `max_rows`, no el de la sección `[api]` | **Corregido:** N26 extrae la sección `[api]` —de su cabecera a la siguiente— y lee `max_rows` solo ahí; sigue exigiendo que aparezca una sola vez en el archivo | **Reproducido** con `max_rows` movido a `[db]`: N26 en verde. Con la corrección, **rojo** («la sección [api] … no declara max_rows»); con `max_rows = 500` dentro de `[api]`, **rojo** («expected 500 to be 1000»). Configuración devuelta idéntica (`git diff` vacío). Hoy `max_rows = 1000` está en `[api]`, línea 18 |
| 2 | ALTO | El cruce de acciones compara solo el nombre: una homónima en otro archivo pasa con la fila de la otra | **Corregido:** cada acción del código va con su archivo, y N10 y P10 cruzan por el par archivo y acción; N10 nombra «archivo · acción» | **Reproducido** con una `accionDeAvisar` temporal, sin autorización, en `app/page.tsx`: **32 de 32 en verde**. Con la corrección, **rojo** en N10 nombrando `app/page.tsx · accionDeAvisar`. Y con la fila de `accionDeAvisar` apuntando al archivo equivocado, **rojo** en P10, N10, N11 y P6b. Archivos devueltos idénticos |
| 3 | ALTO | D-158 da por medido que solo la ejecución recurrente usa la credencial del sistema, y nada lo vigila | **Corregido con una prueba nueva, N16:** recorre todo el código de la raíz salvo `tests/` y exige la **lista exacta** de archivos que nombran la variable de la clave, importan por cualquier ruta los dos módulos del sistema, importan algo de `@supabase/supabase-js` o llaman a `createClient` —la ruta de la ejecución y los dos módulos de `lib/no-reportado/`—, y comprueba **patrón por patrón** que cada uno reconozca al menos uno de los tres. D-158, la especificación y el `readme.md` lo citan con su límite: es una búsqueda en el texto | Con el código de hoy, verde. **Rojos vistos:** una importación temporal de `crearClienteDelSistema` en `app/(dentro)/inicio/acciones.ts`; un `createClient` con el nombre de la variable en `lib/aviso/registro.ts`; y, tras la revisión interna, una importación relativa del cliente del sistema desde otra carpeta de `lib/` y un `createClient` importado con otro nombre, que la primera versión de N16 dejaba en verde; y el control por patrón con un patrón vuelto ciego a propósito. Archivos devueltos idénticos |
| 4 | MEDIO | D-158 dice que todas las operaciones salvo la recurrente actúan con la sesión de la persona, y tres no exigen sesión | **Corregido en el texto**: precisión fechada en D-158, y la especificación de `acceso` lo dice en el requisito y en «Riesgos aceptados». La raíz y la entrada no exigen sesión, y para ellas el argumento de las reglas por rol no vale. **Y se corrigió una segunda frase del mismo párrafo que el hallazgo no nombraba:** «no actúan sobre un dato» es el alcance «ninguno» del catálogo, no lo que hacen; «ver el inicio» lee los datos del consultor | Leído el 09/12/2026: `exige` de cada fila en `lib/autorizacion/permisos.ts`; «ver el inicio» lee con `clienteDeLaPeticion` (`app/(dentro)/inicio/page.tsx`, líneas 26 a 28) |
| 5 | MEDIO | La respuesta de la ronda 1 llama I1 a la comprobación que el código llama I2 | **Corregido** con una nota fechada en la fila 3 de esa respuesta, que es registro y no se reescribe: es **I2**, y la ventana no siempre se pone en rojo (una ajena en «fallo» no se ve) | — |
| 6 | MEDIO | La misma respuesta vuelve a enumerar lugares de D-157 | **Corregido** con una nota fechada en la fila 7 de esa respuesta: lo que se sostiene es solo lo de `tests/` y `scripts/` | — |
| 7 | MEDIO | El `readme.md` cita D-158 y dice «D-1 a D-157» y «Estado al jueves 03/12/2026» | **Corregido:** el rango es D-1 a D-158 en el `readme.md` y en el índice de trazabilidad, y la cabecera dice que el registro de decisiones está al día hasta D-158, del 09/12/2026. La fecha del estado general se pone al día con el cierre del `readme.md` de esta entrega | — |

## Las sospechas

| Sospecha | Resultado |
|---|---|
| 1. Si el `max_rows` de hoy está dentro de `[api]` | **Sí:** línea 18 de `supabase/config.toml`, bajo `[api]` (línea 7). El defecto era del control, como dice el hallazgo 1 |
| 2. Si ya existe un segundo uso de la credencial del sistema | **No:** buscado en todo el código el 09/12/2026, la tocan la ruta de la ejecución y los dos módulos de `lib/no-reportado/`, más las pruebas. Desde hoy lo fija N16 |
| 3. Si las reglas de la base cortan todas las operaciones personales | La frase se acotó (hallazgo 4) a quien lee o escribe con su sesión. Las migraciones no se mandaron, y la afirmación no se amplió más allá de lo que la especificación ya declara |
| 4. Si I2 depende de que la respuesta enumere todo lo procesado | **Cierto, y queda como límite.** El resultado se arma dentro del bucle que recorre todas las organizaciones (`lib/no-reportado/orquestacion.ts`, `cerrar`, líneas 627 a 637, y el retorno de la línea 759); que toda rama pase por `cerrar` no se comprobó rama por rama, y ninguna prueba fija la correspondencia uno a uno |

## Pasos 1 a 3 de G6: el cruce y el texto viejo

- **Búsqueda en todo el repositorio** (con `--no-ignore-files` y sin `node_modules`) de las frases
  retiradas y de los objetos que tocan las correcciones: «tres más permiten», «salvo la ejecución
  recurrente», «las otras operaciones actúan», «solo la usa la ejecución», `max_rows`, N26, «D-1 a
  D-157» y el conteo de `autorizacion.test.ts`. **Y, tras R1 de la revisión interna, por el objeto y
  no por la frase:** la sesión con que actúan las operaciones y quién usa la credencial del sistema
  («todas las construidas», «actúa con la sesión», «solo la usa», «solo la tocan»).
- **Lo que se puso al día además de los siete:** la especificación de `no-reportados` y el comentario de
  `TOPE_DE_FILAS` en `lib/datos/separacion.ts` dicen ahora «la sección `[api]`»; el `readme.md` cuenta 33
  casos en `autorizacion.test.ts`, con N16, su límite y el cruce por archivo; la especificación de
  `acceso` y `lib/autorizacion/permisos.ts` acotan «todas las construidas» (R1); y el índice de
  trazabilidad lleva la huella nueva del registro de decisiones.
- **Lo que se deja, y por qué:** `prompts.md` dice «hoy D-1 a D-154»: no está al día con el tramo 10, y
  se pone al día con sus prompts. Los informes y respuestas de rondas anteriores son registro.

## Lo que se corrió

- `pnpm typecheck` y `pnpm lint`: sin errores.
- `tests/unit`: **454 de 454** (17 archivos): los 453 de antes más N16. Corrido de nuevo después de
  las correcciones de la revisión interna, con el mismo resultado.
- `scripts/verificar-referencias.py --base origin/tramo-10/h-4-h-6-demostracion-deuda`: 0 rotas.
- No se tocó la aplicación, ninguna migración, la semilla ni la suite de punta a punta: las
  modificaciones temporales para ver los rojos se devolvieron y `git status` no las muestra. El único
  código de producción que cambia son dos comentarios (`lib/datos/separacion.ts` y
  `lib/autorizacion/permisos.ts`).
- **Sin ronda 3**, como se planteó al decidir corregir los siete: lo que dejó la revisión interna no pasó de MEDIO, y se cierra por el
  nivel de lo nuevo, no por el número de rondas.

## La revisión interna (paso 7 de G6)

Un agente sin el contexto de la sesión revisó las correcciones con las mismas instrucciones que usa el
revisor. Encontró **4 MEDIOS y 1 NIT, los 5 nacidos de estas correcciones**; los 5 se comprobaron contra
el código y se corrigieron. Las dos suites tocadas le dieron 69 de 69, y comprobó que el `readme.md`
cuenta bien los 33 casos y que la huella del registro coincidía.

| # | Severidad | Hallazgo | Cierre |
|---|---|---|---|
| R1 | MEDIO | La especificación de `acceso` y un comentario de `lib/autorizacion/permisos.ts` decían que las reglas por rol respaldan a la acción con sesión, «que es como actúan todas las construidas», y la precisión nueva de D-158 dice que la entrada no exige sesión. Usaba otras palabras, y la búsqueda del paso 2 había ido por la frase y no por el objeto | **Corregido** en los dos con una precisión fechada: «todas las construidas que exigen sesión». La búsqueda se repitió por el objeto —la sesión y la credencial— y no encontró más |
| R2 | MEDIO | N16 no veía una importación relativa desde otra carpeta, una con extensión, ni `createClient` importado con otro nombre | **Corregido:** el patrón de importación acepta cualquier ruta, se añadió la importación del paquete `@supabase/supabase-js` y se recorren también las extensiones jsx, mts y cts. **Reproducido** antes —una importación relativa y un `createClient` con otro nombre, en `lib/aviso/registro.ts`: N16 en verde— y **rojo** en los dos después |
| R3 | MEDIO | «Los tres tienen que aparecer» no era el control del detector: cada archivo sale por más de un patrón, así que uno ciego quedaba tapado | **Corregido:** N16 comprueba ahora patrón por patrón que cada uno reconozca al menos uno de los esperados. **Rojo** con un patrón vuelto ciego a propósito, que N16 nombró |
| R4 | MEDIO | «Solo la tocan los tres archivos» en el `readme.md`, la especificación y D-158, sin el límite de N16 | **Corregido:** los tres dicen ahora que es una búsqueda en el texto y qué no ve |
| R5 | NIT | La sección `[api]` de N26 no se cerraba con una cabecera sangrada, que TOML admite, y un `max_rows` de esa subsección se leía como de `[api]` | **Corregido.** **Reproducido** con `[api.tls]` sangrada y `max_rows` debajo: N26 en verde; **rojo** después. Configuración devuelta idéntica |

| Sospecha | Resultado |
|---|---|
| N16 no recorría las extensiones mts, cts ni jsx | **Corregido** con R2. Hoy no existe ninguno de esos archivos |
| N10, que es anterior, solo lee archivos TypeScript en `app/`, así que no vería una acción escrita en JavaScript | Cierto, y **no se amplía en esta ronda** (paso 4 de G6: corrección mínima). Queda como límite: el proyecto escribe sus acciones en TypeScript |
| `docs/trazabilidad/README.md` cambió sin estar en el encargo | Solo cambian la huella del registro y el rango «D-1 a D-158» (hallazgo 7) |
| La fuente privada del registro de decisiones | Se detiene en D-105: desde entonces solo se mantiene la copia del repositorio |

**Un incidente al ver los rojos, dicho:** al repetir la mutación de R5, una orden de `sed` falló y la
redirección dejó `supabase/config.toml` vacío. Se restauró desde git (`git checkout`) y `git status` lo
muestra sin cambios; la mutación se repitió con `awk` sobre una copia en el área temporal.
