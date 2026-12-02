# Revisión interna de las correcciones de la ronda 3 del tramo 7 — los catorce

> **Escrita el miércoles 02/12/2026** (fecha verificada con `date`), **después de unir el PR #8**. El
> informe original del agente revisor **no se guardó como archivo**: esto se reúne del cuerpo del PR #8
> y de los mensajes de los commits, y no es su texto literal. No se volvió a medir nada.
>
> **Qué revisó:** las correcciones de la ronda 3 (`76d5a48`), en el paso 7 del control G6, con un agente
> sin el contexto de la sesión. No sustituye a Thibaut.

**14 hallazgos: 5 ALTOS y 9 MEDIOS, los catorce cerrados.**

| # | Nivel | Qué encontró | Cerrado con |
|---|---|---|---|
| 1 | ALTO | Los comentarios de `diaDeLaSemana` e `instanteDe` decían «pasa por `diaBienEscrito`», pegados a la llamada que el mismo commit cambió a `diaParaCalculo` | `f033398` |
| 2 | ALTO | El piso del año seguía descrito como límite del motor | `b24ba6a` |
| 3 | ALTO | El techo de cuatro dígitos lanzaba para un dato que la base sí produce, y detenía toda la pantalla | `b24ba6a` (D-122) |
| 4 | ALTO | N11 no podía ponerse roja: su entrada traía un solo bloque y su nombre decía dos | `0167a9f` |
| 5 | ALTO | Dos frases de la cabecera del control de guardias sobrevivieron a sus propias correcciones | `9ba0b6b` |
| 6 | MEDIO | `--raiz=/ruta` no se reconocía, y el control salía con 0 midiendo el repositorio | `9ba0b6b` |
| 7 | MEDIO | «ESTOS 58 CASOS» y «ninguno cambió»: son 66 | `f033398` |
| 8 | MEDIO | Tres sitios decían «cuatro primitivas exportadas» y son cinco | `f033398` |
| 9 | MEDIO | N33 daba una razón falsa: la longitud separa los dos años igual que el año | `f033398` |
| 10 | MEDIO | El rechazo del año largo sí depende del resto de la fecha | `f033398` |
| 11 | MEDIO | Vivía en el mismo texto que los hallazgos 2 y 3. El PR #8 no dice más; D-122 lo cierra al excluir las fechas BC | `b24ba6a` |
| 12 | MEDIO | El doble se titulaba «LA FORMA, COMPLETA» con cuatro de las siete claves de un caso real | `9ba0b6b` |
| 13 | MEDIO | Las cabeceras de `clasificar` y `estaPendiente` daban una causa de lanzar por fecha, y son tres | `f033398` |
| 14 | MEDIO | El mensaje decía «aunque el calendario la admita», y `10000-13-45` llega a él | `f033398` |

**Reparto por commit:** `f033398` 7, `b24ba6a` 3, `9ba0b6b` 3 y `0167a9f` 1. Suma: 7 + 3 + 3 + 1 = 14. El
PR #8 habla de seis commits: los otros dos son `448db3a`, la huella del registro, y `5fbe713`, D-123.

## Lo que enseñó

- **Ocho de los catorce (1, 5, 7, 8, 9, 10, 13 y 14) son la misma familia:** prosa que afirma lo que el
  código hacía antes, o más de lo que hace.
- **El hallazgo 3 acertó el diagnóstico y erró la cura.** Quitar el techo de la puerta de texto habría
  dado una respuesta equivocada en silencio, porque un año de cinco dígitos ordena al revés como texto.
  La Dirección decidió acotar el rango en la base: **D-122**, con un CHECK en las cinco columnas `date`
  (`supabase/migrations/20261201042500_rango_de_anio_en_fechas.sql`).
- **El hallazgo 4 separa dos clases de prueba.** Una que fija un **límite** no se pone roja al revertir
  la corrección: se valida contra mutantes. La N11 nueva cae con los dos mutantes, y la vieja con
  ninguno. La que respalda la corrección es N10.
- **El hallazgo 6 era peor que su nivel:** un traceback se ve y un cero no. Los cuatro casos nuevos se
  vieron en rojo, los cuatro con código 0. 17 → 21 casos.

**Lo que no pasó por Thibaut:** nada de esto, ni D-122 ni D-123.
