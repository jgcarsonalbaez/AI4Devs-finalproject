# Respuesta a la ronda 3 — rama `tramo-7/hu-02.4-hu-03.3-hu-07.2-permisos-separacion-reporte`

> **Escrita el miércoles 02/12/2026** (fecha verificada con `date`), **después de unir el PR #8**, que la
> dejó declarada como hueco de archivo. Las correcciones son del lunes 30/11/2026 y su evidencia es
> `76d5a48`; este documento la reúne y no vuelve a medir nada. Responde a la
> [ronda 3](tramo-7-hu-02.4-hu-03.3-hu-07.2-ronda3.md), de las 22:28 EST.
>
> **Alcance, por D-121:** el código, las pruebas y las especificaciones de `552db05..1ad38c7`, 14
> ficheros y 84.004 caracteres de `diff`. **6 hallazgos: 3 ALTOS y 3 MEDIOS.**

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | 6 |
| Aceptado como riesgo | 0 |
| Descartado | 0 |
| **Total de hallazgos** | **6** |

## Hallazgo por hallazgo

Los seis se cerraron en `76d5a48`.

| # | Nivel | Hallazgo | Cierre | Evidencia |
|---|---|---|---|---|
| 1 | ALTO | El control de guardias atribuye a la guardia el fallo de otro bloque | **Corregido:** mira `ancestorTitles[0]`, que es pertenencia, y no el prefijo del nombre. Leído de una corrida real de vitest 3.2.7 | N10 visto en rojo. N11 se escribió para declarar el límite de dos bloques homónimos, y **no podía ponerse roja**: es el hallazgo 4 de la revisión interna |
| 2 | ALTO | El piso del año rompe el requisito «Parámetro vigente» | **Corregido:** el piso pasa a `diaParaCalculo`, la puerta de las dos funciones que usan `Date.UTC`. Opción aprobada por la Dirección | Mutantes: piso quitado, cae N32; subido a 200, caen N32 y P29; devuelto a la puerta de texto, caen N32 y P30 |
| 3 | ALTO | El análisis olvidó los años de cinco o más dígitos | **Corregido entonces** con un techo de cuatro dígitos y mensaje propio. **La revisión interna mostró que ese techo lanzaba para un dato que la base sí produce**, y lo resolvió D-122 | N33 visto en rojo contra el mensaje genérico |
| 4 | MEDIO | La especificación dice a la vez dos y tres usos de `Date.UTC` | **Corregida la frase.** El tercer uso, `comoSiFueraUTC`, queda declarado y sin corregir, por corrección mínima | `76d5a48` |
| 5 | MEDIO | 65 casos y 58 casos en la misma especificación | **Corregido:** son 66, medidos. Al cruzarlo el agente escribió 67 sin medir, y lo cazó el propio cruce | `76d5a48` |
| 6 | MEDIO | `--raiz` sin valor da un `IndexError` | **Corregido** con mensaje propio. `--raiz=/ruta` seguía sin reconocerse: es el hallazgo 6 de la revisión interna | N12 y N13, en subproceso |

**Comprobación de entonces, según `76d5a48`:** 272 pruebas unitarias, estilo y tipos limpios, y
`verificar-referencias` con 0 rotas sobre 3.571 referencias.

## Lo que vino después

La [revisión interna de estas correcciones](tramo-7-hu-02.4-hu-03.3-hu-07.2-ronda3-revision-interna.md)
encontró **14 hallazgos**, 5 de ellos altos. Ni estas correcciones ni las de aquella pasaron por
Thibaut: D-117 y D-121 habían gastado las dos excepciones del tramo.
