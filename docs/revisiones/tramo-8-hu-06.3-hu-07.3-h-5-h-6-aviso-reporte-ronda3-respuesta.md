# Respuesta a la ronda 3 — rama `tramo-8/hu-06.3-hu-07.3-h-5-h-6-aviso-reporte`

> Miércoles 02/12/2026 (fecha verificada con `date`). Responde a la
> [ronda 3](tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda3.md): una corrida del 01/12/2026 a
> las 22:23 EST, limitada al `diff` de las correcciones de la ronda 2 (`9dcaa80..724777f`) por
> **D-135**. **4 hallazgos: 1 ALTO y 3 MEDIOS**, ninguno crítico.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 3 |
| Aceptado como riesgo, con característica futura (D-140) | 1 |
| Descartado | 0 |
| **Total de hallazgos** | **4** |

Suma: 3 + 1 + 0 = 4.

## Hallazgo por hallazgo

| # | Nivel | Hallazgo | Cierre | Evidencia | Nace de |
|---|---|---|---|---|---|
| 1 | ALTO | El escenario de dos avisos a la vez es incompatible con el tope de 8 s | **Aceptado como riesgo** — D-140: el escenario y el requisito llevan la excepción escrita | Fila en «Riesgos aceptados» de `aviso-inicio` | Nuestra corrección: el párrafo de los 8 s |
| 2 | MEDIO | El registro del servidor no puede decir qué parámetro falta | **Corregido en el código**, no en el escenario. El hallazgo se quedaba corto: ese camino no pasa por `registrarFalloEnElServidor` y **no dejaba nada** en el registro. Ahora lo anota `registrarParametroQueFalta`: organización, parámetro y fecha | N16 (dos casos) en rojo contra el código anterior, con 0 llamadas al registro; N17 en rojo sin la barrera; N16 en rojo otra vez sin la fecha | El defecto, de la construcción de HU-07.3 (`cbbcada`). La contradicción del texto, de nuestra corrección |
| 3 | MEDIO | La espera del candado tiene y no tiene tope propio | **Corregido** — «Pantalla del consultor» dice ahora que el tope de 8 s es mayor que los 5 s de la medida | Barrido de «tope propio»: fuera de esa nota de corrección solo queda en documentos históricos (la ronda 3 y la respuesta a la ronda 7 de la especificación inicial) | Nuestra corrección: frase vecina sin reconciliar |
| 4 | MEDIO | «Sin HU-11 ningún margen cambia» es falso | **Corregido el fundamento** de D-133 y D-134, aprobado por la Dirección. El riesgo aceptado no cambia | Base local, 01/12/2026 a las 23:17 EST: 0 parámetros con fecha futura; 2 organizaciones y 3 clientes en America/Panama | Nuestra corrección: las filas D-133 y D-134 |

## Lo que se cerró en la misma pasada

- **El rojo de P4b** de `prueba-registro-de-aviso.py`, que `tramo-8-ci-local-20261201.md` declaraba sin
  medir. Con el disparador `no_reportado_se_conserva` encendido caen P4 y P4b; apagado, cae solo P4b.
  Función restaurada idéntica, disparador encendido y 44 de 44 al terminar. Lo corrió el agente por
  instrucción expresa de la Dirección; la cabecera de la prueba dice por qué el gate no intervino.
- **Las filas de riesgo aplazadas** porque los specs estaban en el material de la ronda: D-138 tiene
  fila nueva; D-136 y D-139 actualizan las de D-113 y D-127, que una fila nueva habría contradicho.
- **El «doce por ciento»** de `aviso-inicio` es 8,3 %. La respuesta a la ronda 2 lo dejó anotado.

## La revisión interna de estas correcciones (paso 7 de G6)

Un agente sin contexto revisó los cambios con las instrucciones de Thibaut. Dio **0 críticos, 0
altos, 6 MEDIOS y 8 BAJOS**. Cada uno se comprobó contra la fuente antes de corregirlo.

| # | Qué señaló | Cierre |
|---|---|---|
| M1 | D-140 decía «la segunda»; por la API todas las peticiones tienen el mismo tope, y pueden fallar las dos | **Corregido** en el escenario, el requisito, la fila y la sección. Deducido de la configuración medida, sin ejecutar con dos sesiones. Precisión de D-140, confirmada por la Dirección el 02/12/2026 |
| M2 | La condición de D-133 cubría solo la fecha futura | **Ampliada** a toda migración o carga que cambie el margen, la hora de inicio o la zona, confirmada por la Dirección el 02/12/2026. La de **D-134** se amplió el mismo día, **solo al margen**: toda migración o carga que lo cambie, con fecha futura o de hoy, también por decisión de la Dirección |
| M3 | El mismo fundamento falso, en el intervalo | **Corregido** en los dos lugares de `no-reportados` |
| M4 | La tabla de «Reglas por rol» contradecía los riesgos aceptados | **Corregido:** la excepción está en las filas `cliente` y `usuario` |
| M5 | D-136 no cubre la fila viva de `usuario` | **Corregida la atribución:** esa parte es de D-113. Precisión de D-136, confirmada por la Dirección el 02/12/2026 |
| M6 | «Registro de la ejecución» significaba dos cosas | **Corregido:** los conteos van en la respuesta, en tres lugares del spec y uno del README |
| B1 | N16 no comprobaba la fecha que el spec le atribuye | **Corregido**, con su mutante en rojo |
| B2 | Si faltan los dos parámetros se nombra solo el intervalo; y si falta el margen y no le toca, no se anota nada | **Aceptado como riesgo, con característica futura** (D-141): ya existía y cambiarlo altera el recorrido. El escenario lleva la excepción |
| B3, B4, B5, B7, B8 | Textos vecinos viejos o sin la excepción | **Corregidos.** B8: la migración no se edita; la nombra el spec |
| B6 | El README no lista `orquestacion.test.ts` y otras | **Corregido** en el cierre del README del tramo 8 (02/12/2026): entraron las cinco que faltaban, y todas las cifras de la tabla se volvieron a medir |

## Comprobación

- **Pasos de `ci.yml` en local:** 35 de 35 en verde: 34 en una corrida, con 396 pruebas unitarias, y
  aparte las suites de integración, 14 de 14. No se reinstalaron las dependencias ni se volvió a
  levantar la base. Los avisos con `57014` y la excepción de D-140 no se ejecutaron por la API.
- **La integración continua remota** no ha corrido sobre estos cambios.

## Cierre de la revisión adversarial del tramo 8

- **Sin cuarta ronda**, decidido por la Dirección el 02/12/2026 y anotado en D-135. Thibaut no ha visto
  las correcciones de esta ronda.
- **Rutas locales (D-95):** los informes de la ronda 1 (dos corridas) y de la ronda 2 se publicaron con
  ellas. El 02/12/2026 se neutralizaron como en el de la ronda 3; solo cambian las cuatro líneas
  «Archivo» de cada cabecera. El historial las conserva, riesgo aceptado en D-97. El mismo día se
  neutralizaron también los **seis informes ya unidos** de los tramos 4, 5 y 6: 20 líneas «Archivo»
  (2, 2, 4, 4, 4 y 4), y nada más. El historial de la rama de la entrega las conserva. D-97 hablaba
  solo de la primera versión del PR de trazabilidad, así que no cubría ni esas ni las del tramo 8: la
  Dirección la **amplió a los informes de los tramos 4, 5, 6 y 8** el 02/12/2026. La
  línea 13 de `supabase/migrations/20261201222500_aviso_con_inicio.sql` nombra una carpeta de
  respaldo y no se edita: la migración ya está empujada.

## La métrica de G6

- **De los 4 hallazgos, 4 tocan texto que escribimos al corregir.** En el 2, el defecto del código es
  anterior.
- **De los 14 de la revisión interna,** según el propio revisor: 5 nacen de estas correcciones (M1,
  M2, M5, B1 y B4), 6 ya existían y estas correcciones los dejaron contradichos (M3, M4, M6, B3, B5
  y B7), y 3 ya existían (B2, B6 y B8). Suma: 5 + 6 + 3 = 14.
- **Ningún hallazgo crítico ni alto en la última pasada.** Estas correcciones no han pasado por
  Thibaut: la ronda 3 revisó hasta `724777f`.
