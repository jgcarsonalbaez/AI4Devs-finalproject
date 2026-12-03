# Respuesta a la ronda 1 — rama `tramo-9/hu-06.4-hu-07.4-hu-07.5-pantalla-correo`

> Jueves 03/12/2026 (fecha verificada con `date`). Responde a la
> [ronda 1](tramo-9-hu-06.4-hu-07.4-hu-07.5-pantalla-correo-ronda1.md): una corrida del 03/12/2026 a las
> 09:15 EST, sobre `5bf8d98`. **10 hallazgos: 1 ALTO y 9 MEDIOS**, ninguno crítico, y 5 sospechas.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 4 (5, 6, 9 y 10) |
| Corregido en el texto o con caso, con decisión nueva | 2 (2, D-150; 3, D-151) |
| Aceptado como riesgo, con característica futura | 3 (1, D-149; 4, D-152; 7, D-153) |
| Descartado | 1 (8) |
| **Total de hallazgos** | **10** |

Suma: 4 + 2 + 3 + 1 = 10.

## Hallazgo por hallazgo

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | ALTO | El rol del supervisor se mira al leer y no otra vez antes de enviar | **Aceptado como riesgo** — D-149. La regla y los dos escenarios llevan la excepción | Privilegios medidos en la base local; fila en «Riesgos aceptados» de `no-reportados` |
| 2 | MEDIO | La ventana de 24 horas no tiene tope hacia adelante | **Se queda sin tope, y ahora está escrito** — D-150: un tope callaría el reporte hasta esa hora. Escenario nuevo | P6 y N15 de `prueba-lecturas-del-correo.py`, cada uno en rojo contra su mutante; las dos funciones, restauradas idénticas |
| 3 | MEDIO | El mismo instante no garantiza el mismo margen | **Precisado** — D-151: lo garantiza si nadie cambia el margen entre las dos llamadas | `aviso-inicio`, «De dónde saca el servidor el margen», y su fila de riesgo |
| 4 | MEDIO | Con 1.000 asignaciones se pierde toda la pantalla | **Aceptado como riesgo** — D-152 | Fila de riesgo. El máximo por consultor en la base local es 2 |
| 5 | MEDIO | La prueba «de punta a punta» no pasa por HTTP | **Corregido el alcance declarado**, no la prueba. Por HTTP se llamó a mano el 02/12/2026 (`readme.md`, sección 2.6, con su límite) | Cabecera de `clasificacion.test.ts`, `no-reportados` y `acceso` |
| 6 | MEDIO | La suite puede modificar organizaciones ajenas | **Corregido:** se detiene antes de llamar a la ruta si otra organización tiene parámetros vigentes en 2025 | Con una organización ajena sembrada, la ejecución la procesó y I1 lo dijo después; con la guardia, la suite se detiene y no llama |
| 7 | MEDIO | Se rechazan instantes válidos del último día del año 9999 | **Aceptado como riesgo** — D-153. El rango exacto está en las dos especificaciones. Las migraciones ya subidas no se editan | `3f6c8ae` cambió dos cabeceras y `0584322` las devolvió a su texto |
| 8 | MEDIO | La medida de menos de 5 segundos no tiene cobertura | **Descartado:** D-147 la asigna a `H-4`, que es del tramo 10. No es una afirmación de este tramo | Recorte v7, fila de `H-4` |
| 9 | MEDIO | La configuración SMTP recorta credenciales válidas | **Corregido** en `3f6c8ae` | P9 de `tests/unit/correo.test.ts`, en rojo contra el código anterior |
| 10 | MEDIO | El inventario de operaciones se contradice | **Corregido:** son nueve en el catálogo, no ocho; faltaba `registrar_no_reportado` | `no-reportados`, «Protección de la ejecución recurrente» |

## Las sospechas

| # | Resultado |
|---|---|
| 1 | **Descartada:** la consulta del margen de `registrar_aviso_inicio` es la misma (clave, fecha, orden y límite) |
| 2 | **Descartada:** `registrarFalloEnElServidor` no escribe el mensaje del error, solo un código |
| 3 | **Descartada**, probada contra nodemailer 10.6.0 sin red: con coma, con salto de línea o con `>,<` sale un solo destinatario y ninguna cabecera nueva. La prueba fue una sonda y no quedó en el repositorio |
| 4 | **Descartada:** `enUnRenglon` promete que un nombre no escriba renglones nuevos, y los controles `Cf` no los escriben |
| 5 | **Cubierta:** el `matcher` incluye `/api`, y la llamada manual del 02/12/2026 llegó a la ruta |

## La revisión interna de estas correcciones (paso 7 de G6)

Un agente sin contexto revisó `5bf8d98..0584322` con las instrucciones de Thibaut, en solo lectura. Dio
**0 críticos, 1 ALTO, 5 MEDIOS y 9 BAJOS**.

| # | Nivel | Qué señaló | Cierre |
|---|---|---|---|
| 1 | ALTO | La ejecución recurrente no comprueba el corte de 1.000 filas de la API: con más asignaciones en una organización, algunas no se clasificarían y nadie lo vería | **Corregido** — D-154, decidido por la Dirección el 03/12/2026: esa organización sale como fallo y las demás siguen. Es código de HU-07.3 (tramo 8). N25 de `tests/unit/separacion-sistema.test.ts` y N18 de `tests/unit/orquestacion.test.ts`, en rojo contra el código anterior. El corte de la API se lee en la configuración, sin reproducir contra la base |
| 2 | MEDIO | El total de escenarios cambió y sus partes no | **Corregido** en el README: 134 + 21 = 155. Con el escenario de D-154 son 134 + 22 = 156 |
| 3 | MEDIO | `service_role` conserva `TRUNCATE` en `usuario` y `usuario_rol`, y D-149 decía que nadie en servicio puede | **Corregido el fundamento** de D-149 y su fila. La decisión no cambia |
| 4 | MEDIO | Las operaciones que leen o manejan el turno no son cinco | **Corregido:** la frase dice ahora cuáles cinco |
| 5 | MEDIO | D-152 no decía que esa persona tampoco puede avisar, y que se la reporta | **Corregido** en D-152 y en su fila |
| 6 | MEDIO | El hallazgo 8 no tenía su razón escrita | **Corregido:** está en esta respuesta |
| 7 | BAJO | El cero de D-150 no tenía control: la tabla está vacía | **Corregido** |
| 8 | BAJO | El fundamento de D-153 no valía para las tres funciones | **Corregido** |
| 9 | BAJO | Los bordes exactos del rango no tienen prueba | **Anotado en D-153**, para versiones futuras |
| 10 | BAJO | La guardia llamaba «ajenos» a los restos de la propia suite | **Corregido el mensaje.** Se sigue mirando una sola vez, al empezar |
| 11 | BAJO | `.env.example` no decía que esos dos valores no se recortan | **Corregido.** Comprobado con `@next/env` 15.5.29: sin comillas, Next quita los espacios. Dos valores de solo espacios cuentan ahora como acceso |
| 12 | BAJO | El «DEBE» del correo contradecía D-150 | **Corregido** en la especificación y en `separacion.ts` |
| 13 | BAJO | D-151 prometía el reintento sin citar D-133 | **Corregido** en la decisión y en la fila |
| 14 | BAJO | El estado del tramo estaba viejo | **Corregido** en `readme.md` y `prompts.md` |
| 15 | BAJO | La siembra atribuía a HU-07.5 lo que construye otra prueba | **Corregido** |

Suma: 1 + 5 + 9 = 15.

## Comprobación

- **Pasos de `ci.yml` en local:** 36 de 36 en verde. No se reinstalaron las dependencias ni se volvió a
  levantar la base, y la siembra no se volvió a cargar: solo cambió un comentario suyo.
- **La función con tope y la que cuenta futuros** se instalaron en la base local solo para ver P6 y N15 en
  rojo, y se restauraron. La definición de después es igual a la de antes.

## La métrica de G6

- **De los 10 hallazgos, ninguno nace de una corrección:** es la primera ronda del tramo.
- **De los 15 de la revisión interna,** según el propio revisor: 10 nacen de estas correcciones (2, 3, 4,
  5, 7, 8, 9, 10, 11 y 13), 2 ya existían y quedaron contradichos (12 y 14), y 3 ya existían (1, 6 y 15).
  Suma: 10 + 2 + 3 = 15.
- **Thibaut no ha visto estas correcciones:** revisó hasta `5bf8d98`, y D-74 da una ronda por tramo. Las
  que respondieron a la revisión interna no han pasado por ninguna otra revisión.
