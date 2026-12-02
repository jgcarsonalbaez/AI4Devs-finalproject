# Respuesta a la ronda 1 — rama `tramo-7/hu-02.4-hu-03.3-hu-07.2-permisos-separacion-reporte`

> **Escrita el miércoles 02/12/2026** (fecha verificada con `date`), **después de unir el PR #8**. Las
> correcciones son del lunes 30/11/2026 y su evidencia son los mensajes de los commits; este documento
> los reúne y no vuelve a medir nada. Responde a la
> [ronda 1](tramo-7-hu-02.4-hu-03.3-hu-07.2-ronda1.md), de las 14:20 EST, sobre el tramo en `35337f4`.
>
> **10 hallazgos: 3 ALTOS, 6 MEDIOS y 1 BAJO**, contados sobre los títulos del informe. El cuerpo del
> PR #8 dice «3 ALTO, 7 MEDIO»: el total coincide, pero **el hallazgo 10 es BAJO**.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 10 |
| Aceptado como riesgo | 0 |
| Descartado | 0 |
| **Total de hallazgos** | **10** |

⚠️ **Dos de los diez no quedaron cerrados con esta ronda:** la ronda 2 volvió sobre el 5 (la guardia) y
el 7 (los tres roles). Está dicho en su fila y en la
[respuesta a la ronda 2](tramo-7-hu-02.4-hu-03.3-hu-07.2-ronda2-respuesta.md).

## Hallazgo por hallazgo

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | ALTO | La sentencia de edición pide también `SELECT` | **Corregido:** `set columna = null`, que no lee ninguna columna | `c3eaa22`. Medido sobre `public.cliente` con UPDATE abierto y SELECT revocado: la sentencia vieja daba `permission denied` y la nueva se acepta. 78 de 78 con el privilegio cerrado |
| 2 | ALTO | `parametroVigente` no rechaza fechas imposibles | **Corregido:** se comprueba el calendario con aritmética, sin `Date`, que las repara en silencio. Se cerró además `esDiaLaborable`, que no pasaba por la comprobación | `19205c9`. N29, N30, N31 y N22 vistos en rojo; P28 en verde desde el principio |
| 3 | ALTO | P3 no aísla la restrictiva de `organizacion` | **Corregido:** dos mediciones por tabla, P3b y P3c | `1b5efbe`. Con la restrictiva en `USING (true)`, P3b falló y el control viejo seguía en verde. 63 → 71 casos |
| 4 | MEDIO | `esquemas_ajenos()` se degrada en silencio | **Corregido:** salta los comentarios de línea, y una línea que no entiende detiene la lectura | `2aee7a9`. N18 y N19 vistos en rojo. 25 → 27 casos |
| 5 | MEDIO | La guardia de integración se satisface con un comentario | **Corregido** con una comprobación de forma endurecida y un paso de la integración continua que ejecuta la guardia. **La ronda 2 mostró que ese paso era existencial y no «por cada suite»** | `4247469`. 3 → 5 casos |
| 6 | MEDIO | La suite de integración queda verde dejando cuentas | **Corregido:** tres bloques independientes, y una comprobación del estado que hace fallar la suite | `0767603`, probado rompiéndolo. `9975426` lo lleva a `tests/integration/sesion.test.ts`, que tenía lo mismo |
| 7 | MEDIO | La corrección B6 no llegó a la especificación | **Corregido el texto.** **La ronda 2 señaló que describir la ausencia no la cerraba**, y ahí se pusieron los tres roles | `43c112a` |
| 8 | MEDIO | El refactor de `lib/aviso/regla.ts` sí cambió comportamiento | **Corregido:** se declara el cambio, y N28 lo fija | `43c112a`. N28 visto en rojo con la guarda neutralizada. La frase falsa estaba en tres sitios, no en dos |
| 9 | MEDIO | La mitigación de B10 no es obligatoria | **Corregido el texto**, con su alcance real: 6 de 24 llamadas pasan el motivo. Exigirlo en la firma no se hizo en esta ronda | `43c112a` |
| 10 | BAJO | Conteos y referencias incompatibles con el tramo | **Corregido** | `43c112a`; los punteros al recorte v5, en `9975426` |

## Lo que enseñó

- **Los hallazgos 7 a 10 tienen una sola causa:** una frase que generaliza —«no cambió», «obligatorio»,
  un total— escrita sin buscarle antes el contraejemplo (`43c112a`).
- **Una corrección que solo alcanza al caso señalado deja viva la misma falla al lado.** Pasó con el 1
  y con el 6, y el barrido del paso 2 de G6 encontró la suite hermana.
- **Dos cuentas de prueba quedaron en la base local** al romper a propósito la limpieza del hallazgo 6.
  `0767603` lo declara y midió que no rompían cuatro baterías. No se comprobó hoy si siguen ahí.
