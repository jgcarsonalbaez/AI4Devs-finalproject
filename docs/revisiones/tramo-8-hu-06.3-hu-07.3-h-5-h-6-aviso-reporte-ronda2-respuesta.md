# Respuesta a la ronda 2 — rama `tramo-8/hu-06.3-hu-07.3-h-5-h-6-aviso-reporte`

> Martes 01/12/2026 (fecha verificada con `date`). Responde a la
> [ronda 2](tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda2.md): una corrida, limitada al `diff`
> de las correcciones de la ronda 1 (`9dcaa80`) y a las dos especificaciones.
> **7 hallazgos: 2 ALTOS y 5 MEDIOS**, ninguno crítico, y una sospecha que el revisor no eleva.
>
> **Sobre D-74:** D-74 da **una** ronda por tramo, y sus dos excepciones (D-117 y D-121) eran solo
> para el tramo 7. **Esta segunda ronda se lanzó sin registrar su excepción.** Se dice aquí en vez de
> darlo por supuesto. **La Dirección la regularizó con D-135 (01/12/2026)**, que además autoriza una
> tercera ronda acotada al `diff` de estas correcciones.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 6 |
| Aceptado como riesgo, con característica futura (D-133) | 1 |
| Descartado | 0 |
| **Total de hallazgos** | **7** |
| Sospecha separada: comprobada por lectura, sin cambio | 1 |

Suma: 6 + 1 + 0 = 7. Las correcciones están en `23708cf`. Después vinieron:

- dos commits de registro: `325fdaa` (la Dirección aprueba la ampliación de D-133) y `96581e3`
  (D-134);
- `724777f`, con lo que corrigió la relectura del paso 3 (más abajo).

---

## Hallazgo por hallazgo

| # | Nivel | Hallazgo | Cierre | Evidencia | Nace de |
|---|---|---|---|---|---|
| 1 | ALTO | Un aumento de margen puede dejar el aviso atrapado en `CT001` hasta que venza el margen nuevo | **Aceptado como riesgo** — D-133, decidida por la Dirección: «en el peor escenario afectaría sólo el primer día». Hoy no se alcanza, y está medido: `authenticated` y la credencial del sistema no tienen `INSERT` ni `UPDATE` en `parametro`, y las organizaciones y los clientes están todos en America/Panama. Futuro (D-48), al construir HU-11: un registro de los cambios de parámetros, y elegir una de dos salidas. **Ampliado** a la hora de inicio y a la zona del cliente, que producen la misma trampa; la ampliación la aprobó la Dirección el 01/12 (`325fdaa`) | Fila en «Riesgos aceptados» de `aviso-inicio`; excepción nombrada en HU-07.CA-20 | D-128 y `20261202003000`, correcciones nuestras |
| 2 | ALTO | La tolerancia se comprueba después del candado y puede rechazar una petición legítima que estuvo esperando | **Corregido** — `20261202013000_reloj_antes_del_candado`: el reloj se lee al entrar, antes del candado | P7 y N4 en `prueba-candados-concurrencia.py`. N4 rojo contra la función anterior y verde después, 11/11. Validación nueva y fila 12 de `20261201222500` corregida; las dos vistas en rojo con dos mutantes (MR, MI) | D-127, corrección nuestra |
| 3 | MEDIO | Las pruebas del día de la organización dejan una rama sin cubrir según la hora a la que corra la CI | **Corregido** — P14 y N27: la organización DETRÁS de su cliente a cualquier hora | Rojo contra MG (el `greatest`) y MD. La construcción se comprobó contra el motor en las 24 horas UTC: 24/24 | Las pruebas de `20261202003000` |
| 4 | MEDIO | Ninguna prueba fija que la tolerancia sea exactamente de cinco minutos | **Corregido** — P12, P13, N25 y N26 a ±4 min 30 s y ±5 min 30 s | MT10 tumba N25 y N26; MT4 tumba P12 y P13. **Límite dicho:** fija la tolerancia con 30 s de holgura, no al segundo | La cobertura de D-127 |
| 5 | MEDIO | La especificación todavía afirma que se registra el retraso real del disparador | **Corregido** — el texto de `no-reportados` | Barrido del paso 2: sin más apariciones vivas | Mixto: la frase ya existía; la contradicción la creó nuestra corrección de C1-#9 |
| 6 | MEDIO | D-130 contradice la afirmación general de que la llamada siguiente siempre salta una organización en curso | **Corregido** — la excepción de D-130 queda nombrada en «Ejecución recurrente» | Barrido del paso 2: las pruebas que dicen «no se procesa dos veces a la vez» prueban la regla dentro de los 15 minutos, y eso sigue siendo cierto | D-130 |
| 7 | MEDIO | `registrarFalloEnElServidor` promete que nunca lanza, pero no protege la llamada a `console.error` | **Corregido** — un `try` con su `catch` alrededor del registro | N15 en `orquestacion.test.ts`, rojo con un `console.error` que lanza; verde 39/39 | La corrección del MEDIO-4 de la revisión interna de la ronda 1 |

## La sospecha separada

**Thibaut sospecha que la ruta registra el error completo en su `catch` de último nivel.** No pudo
leer el cuerpo de la ruta, porque no estaba en el `diff`.

**Comprobada por lectura del código, sin cambio.** En `app/api/ejecucion/no-reportados/route.ts`,
ese `catch` envuelve la llamada a `ejecutar`. Dentro de `ejecutar`, en `lib/no-reportado/orquestacion.ts`,
solo dos cosas quedan fuera de un `try`:

- **la lectura del instante** (`minutosDeLaLlamada`);
- **la lectura de organizaciones** (`organizacionesDeLaEjecucion`), cuya firma no tiene columnas de
  personas (P13 de la ronda 1).

El trabajo de cada organización tiene sus propios `catch`. **Límite declarado:** esto se comprobó
leyendo el código; ninguna prueba lo fija.

---

## La revisión interna de estas correcciones (paso 7 de G6)

Un agente sin contexto revisó `diff-correcciones-ronda2` con las instrucciones de Thibaut. Dio
**1 ALTO, 5 MEDIOS y 4 observaciones**. **Los seis hallazgos nacen de estas correcciones**, y casi
todos de lo que *dijimos* de ellas, no del código.

- **ALTO-1 — por la API, la espera del candado se corta a los 8 s.** N4 corre como `postgres`, que
  no tiene ese tope, así que confirmaba una frase que por la API no es cierta. Se precisó en el spec
  («Registrar el aviso»), en los rótulos de N4 y P7, y en la cabecera de `20261202013000`.
  - **Pero la precisión se escribió mal, y lo cazó la relectura de la sección siguiente:** atribuía
    el corte al `lock_timeout` y decía `55P03`, porque se midió con ese tope solo.
- **MEDIO-2 — la tabla de mutantes estaba vieja.** Se **volvió a medir**: MT tumba N23 y N26;
  STRICT tumba **33**. El revisor calculaba 21: medir pagó.
- **MEDIO-3** — el «sigue abierto» del rol propio ahora apunta a D-131.
- **MEDIO-4** — el README, puesto al día: 11 y 44 casos, P14 y N27, «D-1 a D-133».
- **MEDIO-5** — `no-reportados`: el registro del servidor solo recibe los fallos.
- **MEDIO-6** — la trampa de `CT001` también la producen la hora de inicio y la zona del cliente.
  D-133 quedó ampliada; la Dirección aprobó la ampliación en `325fdaa`.

**CI local** sobre las correcciones: 36 de 36 pasos con código 0 (unidad 393, aviso 44/44,
concurrencia 11/11). La CI remota de `23708cf`, corrida `46790267871`: verde, 3 de 3.

## Relectura contra el camino real (paso 3 de G6, con la precisión del 01/12)

La precisión del paso 3 se aprobó después de cerrar esta ronda, así que se aplicó **antes de
enviar la siguiente**. Un agente de solo lectura releyó cada afirmación nueva de `9dcaa80..325fdaa`
contra el camino real: el rol con que entra, el tope que le aplica y el entorno donde corre. Revisó
**37 afirmaciones: 24 ciertas, 4 falsas, 4 parciales y 5 no verificables**. Cada falsa se volvió a
medir antes de corregirla.

**Las cuatro falsas tienen una sola causa:** el ALTO-1 se midió con `lock_timeout` solo, sin el
`statement_timeout` que la API trae a la vez.

- **Medido de nuevo el 01/12/2026 en la base local**, con los dos topes en 8 s sobre un candado
  retenido: la base cancela la sentencia con **`57014`** (`statement_timeout`), no con `55P03`. El
  tope de la sentencia empieza a contar antes que el de la espera, así que corta primero.
- **`authenticator`** trae `statement_timeout=8s` y `lock_timeout=8s`; `authenticated`, solo
  `statement_timeout=8s`.
- **P9 de `prueba-acceso-organizacion.py` exige solo el `statement_timeout`.** El spec decía que P9
  exigía los dos.

| # | Afirmación | Dónde | Cierre |
|---|---|---|---|
| 1 | «la base cancela la espera con `55P03`» | `aviso-inicio`, «Registrar el aviso» | **Corregida:** `57014`, el `statement_timeout`, con la medición y su límite (solo en local, D-102) |
| 2 | Lo mismo, en la cabecera | `20261202013000`, líneas 52-53 | **No se reescribe:** la migración ya está empujada. La corrección vive en el spec y en esta nota |
| 3 | Lo mismo, en el rótulo de P7 y N4 | `prueba-candados-concurrencia.py` | **Corregida** |
| 4 | «los exige el caso P9» (a los dos topes) | `aviso-inicio` | **Corregida:** P9 exige el `statement_timeout`; el `lock_timeout` no lo fija ninguna prueba |
| 5 | El tope atribuido al `lock_timeout` de D-102 | `aviso-inicio` y el rótulo de la prueba | **Corregida:** es el `statement_timeout`, medido solo en la base local |
| 6 | «Un reintento devuelve el aviso que la otra petición registró» | `aviso-inicio` | **Acotada:** solo si quien retenía el candado era otra petición de aviso. Si era una clasificación, el reintento registra el aviso o recibe `CT001` (D-133) |
| 7 | «el registro del servidor recibe únicamente los fallos —la organización, el paso y el código del motor—» | `no-reportados`, «Ejecución recurrente» y la fila «Registro de la ejecución» | **Completada:** la ruta también registra el error completo, cuando la llamada no arranca o se detiene. Ese error solo puede venir de la configuración (nombra la variable, nunca su valor), del instante o de la lectura de organizaciones. Comprobado leyendo el código; ninguna prueba lo fija |
| 8 | MG «medido a la 01:13 UTC» | `prueba-registro-de-aviso.py`, tabla de mutantes | **Corregida:** 01:14, según la salida de la corrida |

**Los cinco no verificables, y por qué:**

- **El rol dueño restringido de D-131:** comprobarlo exige crear objetos en la base. Su medición se
  hizo en una transacción deshecha y no dejó salida guardada.
- **Los rojos de N4 y de N15:** constan solo en la nota de cierre de la sesión. No hay salida cruda,
  y no se volvieron a ejecutar.
- **«cada comprobación tiene su caso visto en rojo»:** la tabla de mutantes no cubre N16, N19 ni
  N20. Sus rojos constan en los mensajes de `ab58ee0` y `f262d6c`.
- **La huella de la fuente privada:** no está en el repositorio.

**Fuera del rango, encontrado de paso:** `aviso-inicio` dice que la tolerancia pesa «un doce por
ciento» sobre un margen de 60. Cinco sobre 60 es el 8,3 %. Se anota aquí y no se corrige en esta
ronda (paso 4 de G6).

## La métrica de G6

- **Según Thibaut, 7 de 7 hallazgos nacen de correcciones nuestras.** Verificado uno por uno en la
  columna «Nace de» de arriba; el 5 es mixto.
- **La revisión interna: 6 de 6.**
- **La serie no está mejorando:** la línea base del tramo 2 fue 7 de 10, 8 de 8 y 6 de 6.
- **Lo que se hizo con esto:** la Dirección precisó el paso 3 de G6 el 01/12/2026. Toda afirmación
  nueva que una corrección deja en un spec o en una cabecera se relee contra el camino real —el rol,
  el tope, el entorno— y toda cifra citada se vuelve a medir.
