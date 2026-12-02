# Respuesta a la ronda 1 — rama `tramo-8/hu-06.3-hu-07.3-h-5-h-6-aviso-reporte`

> Martes 01/12/2026 (fecha verificada con `date`). Responde a las dos corridas de la ronda 1, sobre
> la rama en `cbbcada`: [corrida 1](tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda1-corrida1.md)
> (código y base, **10 hallazgos**) y [corrida 2](tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda1-corrida2.md)
> (pruebas, **13 hallazgos**). Es **una ronda en dos corridas** —el material entero no cabía en el
> límite del revisor—, así que es la ronda que D-74 da al tramo. **23 hallazgos: 2 CRÍTICOS, 14 ALTOS,
> 7 MEDIOS**, contados con `grep` sobre los títulos de las dos corridas.
>
> Las correcciones siguieron el control G6 completo. Están en cinco commits sobre `cbbcada`:
> `ab58ee0`, `f262d6c`, `9804ee1`, `b5e6088` y `9dcaa80`.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 20 |
| Aceptado como riesgo, con característica futura (D-130, D-131, D-132) | 3 |
| Descartado | 0 |
| **Total de hallazgos** | **23** |
| Sospecha separada (fuera del material): queda en manos de la Dirección | 1 |

Suma: 20 + 3 + 0 = 23.

---

## Corrida 1 — código y base (10)

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | CRÍTICO | Un consultor autenticado puede falsificar la fecha, la hora y la clasificación de su aviso | **Corregido** — D-127 y D-128: la base no le cree a quien llama; recomprueba el instante contra su propio reloj, el día contra la zona del cliente y la clasificación contra el inicio comprometido y el margen vigente. La firma de cuatro argumentos se elimina | `ab58ee0`. N15 a N18 vistos en rojo contra la función anterior; N16 había dejado el aviso escrito **para mañana**. La base **verifica, no decide**: D-124 sigue entera |
| 2 | ALTO | `service_role` conserva una vía directa de inserción que evita el candado | **Corregido** — la credencial del sistema pierde todo privilegio directo sobre `no_reportado` | `f262d6c`, migración `20261201231500_marca_de_notificado`. N30 a N32 en rojo contra la base sin ella |
| 3 | ALTO | El residuo de `SELECT` no está acotado: lee los no reportados de todas las organizaciones | **Corregido** — D-129: la marca de notificado tiene su propia operación | `f262d6c`, la misma migración y los mismos casos |
| 4 | ALTO | La caducidad del turno permite el procesamiento simultáneo que el requisito prohíbe | **Aceptado como riesgo** — D-130: caducidad de 15 minutos, como excepción declarada al punto 5, con su fila en «Riesgos aceptados». Futuro: un turno que guarda quién lo tomó y se renueva mientras vive | `f262d6c` |
| 5 | ALTO | Una organización responde `procesada` aunque fallaran todos sus registros | **Corregido** — todas fallidas es «fallo»; algunas, «procesada» con motivo | `f262d6c` |
| 6 | ALTO | Los mensajes de fallo pueden sacar valores de personas en la respuesta | **Corregido** — el motivo dice qué fase falló y nada del error | `f262d6c` |
| 7 | ALTO | La operación de aviso no tiene el dueño restringido que exige la especificación | **Aceptado como riesgo** — D-131: el rol propio no conectable no se construye en esta entrega | `23708cf` (ver la respuesta a la ronda 2). Fila en «Riesgos aceptados» de `aviso-inicio`; nota al final de D-88 |
| 8 | MEDIO | La especificación exige a la vez que la base calcule el aviso y que no lo calcule | **Corregido** — la tabla de Datos de `aviso-inicio` dice lo que hace el código (D-124, D-127, D-128) | `f262d6c` |
| 9 | MEDIO | El «retraso del disparador» no mide retrasos de cinco minutos o más | **Corregido** — el campo pasa a `desfaseEnLaRejillaEnMs`, con su límite declarado: el instante programado no llega a la ruta, así que se deja de afirmar lo que no se puede medir | `f262d6c`; el texto que quedó en `no-reportados` lo terminó de corregir el hallazgo 5 de la ronda 2 |
| 10 | MEDIO | Un fallo al soltar el turno se oculta y los saltos siguientes dan un motivo falso | **Corregido** — el turno que no se pudo soltar se anota en la respuesta, y el salto ya no afirma que haya otra ejecución | `f262d6c` |

## Corrida 2 — pruebas (13)

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | CRÍTICO | El residuo de `SELECT` sobre `no_reportado` contradice D-126 | **Corregido** — D-129, el mismo cierre que C1-#3 | `f262d6c`; N30 a N32 |
| 2 | ALTO | Las operaciones `SECURITY DEFINER` no tienen matriz completa de privilegios | **Corregido** — matriz de las cinco operaciones (N17) | `9804ee1`. **Prueba de límite**; el grupo N17, P1 y P13 se validó contra dos mutantes de catálogo |
| 3 | ALTO | La concurrencia del turno se dice probada en un archivo que no la prueba | **Corregido** — no cambiando la cabecera: escribiendo la prueba. Dos llamadas a la vez sobre el turno (P3, P4, N2) | `9804ee1`. N2 cae contra un turno que retoma siempre |
| 4 | ALTO | Las pruebas no distinguen la referencia de 1970 de un contador reiniciado a medianoche | **Corregido** — P10 y P11 en `ejecucion.test.ts` (la época, y la cadencia de 35 que cruza la medianoche) | `9804ee1`. Caen contra un contador reiniciado |
| 5 | ALTO | No se comprueba que `organizaciones_de_la_ejecucion()` carezca de columnas de personas | **Corregido** — P13, la firma de retorno | `9804ee1`. **Prueba de límite** (el grupo de C2-#2) |
| 6 | ALTO | La ausencia de datos personales solo se prueba en el camino exitoso | **Corregido** — N11 de `orquestacion.test.ts` cubre los motivos de fallo | `f262d6c` |
| 7 | ALTO | Las cinco funciones elevadas no tienen comprobación de `search_path` | **Corregido** — `search_path` en P1 | `9804ee1`. **Prueba de límite** (el grupo de C2-#2) |
| 8 | ALTO | No se prueba que el aviso rechace sesiones cerradas o vencidas | **Corregido** — N21 (sesión cerrada) y N22 (pasada de `sesion_dias`) | `9804ee1`. Caen contra la función sin `es_mi_organizacion` |
| 9 | ALTO | Dos avisos simultáneos no se prueban de punta a punta | **Corregido** — P5, P6 y N3 en `prueba-candados-concurrencia.py` | `9804ee1`. N3 cae contra la operación sin su candado |
| 10 | MEDIO | El control de comparación en tiempo constante admite falsos verdes | **Aceptado como riesgo** — D-132: control por texto, con falsos verdes conocidos; futuro, el análisis del árbol sintáctico | `23708cf`. Fila en «Riesgos aceptados» de `no-reportados` |
| 11 | MEDIO | P4 dice comprobar la zona del cliente y su consulta no la lee | **Corregido** — P4 lee la zona, que ahora es distinta de la de su organización | `9804ee1` |
| 12 | MEDIO | `crear_cuentas()` antes del `try` en dos suites | **Corregido** — dentro del `try` | `9804ee1`. **Sin prueba que pueda ponerse roja** (ver abajo) |
| 13 | MEDIO | El comentario de P8 contradice la regla y su propia aserción | **Corregido** — el comentario dice lo que la aserción comprueba | `9804ee1`. **Sin prueba que pueda ponerse roja** (ver abajo) |

---

## Frases nuestras que eran falsas

Se dicen aquí porque el registro de git no se reescribe:

1. **El título de `9804ee1` dice «cada uno visto en rojo».** No es cierto para todos. C2-#12 y C2-#13
   no tienen una prueba que pueda ponerse roja: uno mueve una línea dentro de un `try` y el otro
   corrige un comentario. Y N17, P1 y P13 son **pruebas de límite** (comprueban el catálogo de la
   base, no un comportamiento): se validaron contra mutantes de catálogo, no viéndolas fallar contra
   el código anterior.
2. **La cabecera de la migración `20261201222500` dice dos cosas que no son ciertas:**
   - Línea 20: cita como pruebas «N17 y N18». Las pruebas de esa migración son **N15 a N20**.
   - Línea 258: dice que la base hace «la MISMA aritmética que `clasificar`». No era la misma:
     elegía el margen con el día del **cliente**, y D-81 manda la fecha de la **organización**.
     Lo corrige la migración `20261202003000_margen_con_el_dia_de_la_organizacion`.

   Esa migración ya estaba empujada cuando se vio, así que **no se reescribe**: la corrección vive en
   la migración siguiente y en esta nota.

---

## La revisión interna de las correcciones (paso 7 de G6)

Un agente sin el contexto de la sesión revisó el `diff` de las correcciones con las mismas
instrucciones de Thibaut. Hubo dos pasadas, y las dos se cerraron en `9dcaa80`:

- **Primera pasada: 1 ALTO y 5 MEDIOS.** El ALTO **nació de una corrección nuestra**, D-128: la base
  elegía el margen vigente con el día del cliente. Lo corrige `20261202003000`, con P10, N24 y P11
  vistos en rojo contra la función vieja y contra el mutante que vuelve a usar el día del cliente.
  Entre los MEDIOS:
  - N23, el instante del futuro, con su fila en «Riesgos aceptados». La tolerancia asimétrica **no**
    se implementó: es una decisión pendiente de la Dirección.
  - Los fallos de la ejecución recurrente van al registro del servidor, sin el mensaje (N13, P24 y
    N14, rojos contra cuatro mutantes).
  - Un comentario de «empate» de márgenes que era falso, porque hay un `UNIQUE`.
- **Segunda pasada: 0 CRÍTICOS, 0 ALTOS, 4 MEDIOS y 3 BAJOS**, todos corregidos.
  - Sus dos sospechas: **S1** se volvió el ALTO #1 de la ronda 2 (D-133).
  - **S2** —que el lector del aviso de HU-06.4 elija el margen con la fecha correcta solo lo dice un
    comentario— quedó aceptada como riesgo con **D-134**.

CI local desde cero: 36 de 36 pasos con código 0. Es la evidencia que exige D-120 mientras Actions
siga deshabilitado.

## La métrica de G6

La ronda 1 revisó **el tramo completo**, no correcciones, así que su cifra no entra en la serie de
«hallazgos nacidos de correcciones». Sí entra lo que vino después:

- El ALTO de la primera pasada interna nació de una corrección nuestra (D-128).
- Los **7 de 7** hallazgos de la segunda pasada nacieron de las correcciones de la primera.

## La sospecha separada de la corrida 2

Thibaut no la eleva porque `openspec/specs/acceso/spec.md` quedó fuera del material. Dice que un
antiguo consultor o supervisor pierde asignaciones y avisos pero sigue viendo `cliente`, que es la
forma que D-118 cerró. **Sigue abierta y es decisión de la Dirección**: ¿debe `cliente_por_rol`
exigir también el rol? No se toca sin esa decisión.
