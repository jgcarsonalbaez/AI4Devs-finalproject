# Respuesta a la ronda 1 — rama `tramo-5/hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla`

- Fecha: 27/11/2026
- Informes que se responden: `…-ronda1-corrida1.md` (9 hallazgos) y `…-ronda1-corrida2.md` (7).
  Unidos, **10 hallazgos distintos**: seis los señalan las dos corridas, tres solo la 1 y uno solo
  la 2.
- Material revisado: el encargo, el cambio completo del tramo (`d977cf0..946c1d8`, 36 archivos) y
  las dos especificaciones vigentes, acceso y aviso-inicio. 281.172 caracteres, sin recorte.
- Modelo: `gpt-5.6-sol`, perfil `openai`.

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido | **8** (siete en la ronda y **H8 el 28/11**, al cerrar el requisito con D-107) |
| Corregido en parte, con el resto declarado (H9) | 1 |
| ~~Riesgo aceptado y declarado (H8)~~ **Ya no hay ninguno:** H8 pasó a corregido con D-107 —no era un riesgo, era el requisito sin terminar de escribir— | 0 |
| Para decisión de la Dirección, declarado en la especificación (H10) | 1 |
| **Total** | **10** |
| Descartados por no ser ciertos | **0** |

**Ninguno de los diez se pudo descartar.** Los nueve primeros se verificaron contra el código, y en
los casos de base contra el motor, antes de aceptarlos; el décimo es una ambigüedad real de la
especificación.

De los diez, **uno solo nace de nuestras correcciones**: H4, que es la corrección del tramo 4
dejada sin efecto por el código nuevo del tramo 5. Los otros nueve son del código original de este
tramo.

## Hallazgo por hallazgo

| # | Hallazgo (corridas) | Cierre | Qué se hizo y qué lo prueba |
|---|---|---|---|
| H1 | Una clave secreta opaca (`sb_secret_…`) se acepta como pública (c1-1 CRÍTICO, c2-4) | **Corregido** | Cierto, y el `.env.example` prometía lo contrario. La regla se **invirtió**: ya no se rechaza lo conocido, se acepta solo lo reconocido —el pase cuyo rol es `anon` o la clave `sb_publishable_…`— y todo lo demás detiene el arranque. Los dos errores no cuestan igual: una clave pública legítima de formato futuro que se rechace se ve en el primer arranque; una secreta de formato futuro que se acepte viaja al navegador y no se ve nunca. Es la misma lección del guardarraíl de ramas del charter: allowlist, no denylist. Casos **P2**, **N5** y **N6** de `tests/unit/entrada.test.ts`. Antes de escribir esto se **leyó el código de `@supabase/ssr` 0.12.7 y `@supabase/supabase-js` 2.119.0**: no mencionan ningún prefijo `sb_*`, así que distinguirlos es nuestro trabajo y no del cliente; que `sb_secret_` omita las reglas se confirmó en la documentación del servicio el 27/11/2026, no de memoria |
| H2 | `puedo_ver_asignacion(NULL)` y `puedo_ver_cliente(NULL)` dan `true` a la dirección (c1-2, c2-2) | **Corregido** | Cierto, y comprobado contra el motor antes de corregir: las dos devolvían `true` y las otras dos `false`. La comprobación del argumento va ahora **antes** que la del rol. El impacto real era nulo —las columnas por las que se llaman son NOT NULL—, pero son funciones de autorización y una pregunta sin sujeto no puede responder «sí». Caso **N7b** de `tests/base/prueba-usuario-rol.py`, con la identidad de la dirección, y su control **P21b**. La validación no puede fijarlo: corre sin sesión, y eso queda escrito en la cabecera de la migración |
| H3 | Los candados pueden producir el bloqueo cruzado que dicen evitar (c1-3) | **Corregido** | Cierto, y **peor que el límite declarado**, como decía el hallazgo. El defecto no era el orden: era el **modo**. Las llaves foráneas de la propia escritura dejan un `FOR KEY SHARE` sobre la fila del usuario, y `FOR UPDATE` choca con el `FOR KEY SHARE` de otra transacción, así que el orden de identificador no podía evitar nada: el candado en conflicto se toma antes de que el disparador corra. Los dos disparadores pasan a `FOR NO KEY UPDATE`, compatible con `KEY SHARE` y exclusivo entre ellos, que es lo único que este candado tiene que lograr. **Demostrado con dos sesiones de verdad**, no argumentado: `tests/base/prueba-candados-concurrencia.py` (nueva, 3 casos, en la integración continua) da «deadlock detected» con `FOR UPDATE` y ni espera ni aborto con `FOR NO KEY UPDATE`. Es la prueba de concurrencia que faltaba, y por cuya falta el modo equivocado no se notó: el límite «no hay prueba de concurrencia» queda cerrado |
| H4 | `accionDeCerrar` tira el resultado de `cerrar()` (c1-4, c2-3) | **Corregido** | Cierto, y **contradice un escenario explícito** de la especificación de acceso: «el cierre falla y la sesión sigue abierta» pide que no se le diga a la persona que quedó cerrada. `cerrar` ya distinguía bien los tres casos —eso lo corrigió el tramo 4—; lo que faltaba era mirar lo que devuelve. Ahora `accionDeCerrar` solo desvía si el cierre se logró, y si no, el botón muestra el aviso donde la persona está. Qué aviso corresponde a cada resultado lo decide `textoDelCierre`, en `lib/sesion/mensajes.ts`, con los casos **P10**, **N10** y **N11**, cada uno **visto fallar** rompiendo la función en las dos direcciones. Nota de construcción nueva en el requisito «Cerrar la sesión» |
| H5 | Hora repetida: se devuelve la segunda y no la primera (c1-5, c2-1) | **Corregido** | Cierto, y contradice el Vocabulario («si existe dos veces, la primera»). El desfase se tomaba del instante pedido leído como UTC, y en una zona adelantada a UTC ese punto ya cae del otro lado del cambio: la primera ocurrencia no se generaba nunca. Ahora los candidatos se calculan con el desfase de un día antes y un día después. Caso **P6b**, con Madrid el 25/10/2026 a las 02:30, **visto fallar** antes de corregir (daba `01:30Z`, se esperaba `00:30Z`). P5 (hora que no existe) y P6 (Santiago) siguen en verde: el hallazgo acertaba también en por qué Santiago no lo cazaba. **La primera corrección fue a media jornada y dejaba el mismo defecto en las zonas a UTC+12 o más;** lo encontró la revisión interna del paso 7 y está corregido con el caso **P6c** (Auckland) — ver la sección de la revisión interna |
| H6 | La aplicación sí arranca «a medias» (c1-6, c2-5) | **Corregido** | Cierto, y era una afirmación nuestra que el código no sostenía, en `.env.example`, en el readme y en el comentario de `entorno.ts`. La comprobación pasa a `instrumentation.ts`, que el entorno llama una vez al arrancar; la comprobación por petición se queda como segunda capa, igual que en el desvío. **Comprobado en el entorno real, no por una prueba unitaria:** sin ninguna variable, `pnpm start` registra «Failed to prepare server» con nuestro mensaje y `/entrar` responde **HTTP 500** donde antes se servía. Antes de apoyarse en esto se leyó el código de Next 15.5.29: el archivo es `instrumentation`, el hook es `register()`, su error se vuelve a lanzar, y **no corre durante el build** —límite declarado, y es lo que se quiere: compilar no necesita las variables—. Casos **P3** y **N7**. El texto de los tres sitios se ajustó a lo que de verdad pasa: el proceso no muere, responde con error a todo; lo que se promete es que no hay servicio a medias |
| H7 | `clasificar` saca el día de `ahora`, no de `recibidoEn` (c1-7) | **Corregido** | Cierto: la especificación pide clasificar «con la hora del aviso» y «toma un solo instante». El parámetro `ahora` sobraba y se quitó; el día y el inicio comprometido salen de `recibidoEn`. Caso **N22**, **visto fallar** antes de corregir: un aviso de las 23:59 del martes clasificado a las 00:01 del miércoles salía puntual en vez de 959 minutos tarde. No había llamador de producción —HU-06.3 es futura—, así que la firma se pudo cerrar ahora, que es cuando cuesta menos |
| H8 | El orden de motivos no se respeta dentro de una misma asignación (c2-6) | **Corregido** (28/11, D-107; empezó como «riesgo aceptado y declarado» y pasó por tres redacciones antes de cerrarse — abajo está cada una y por qué cayó) | El caso es real, pero **la especificación no lo define**: el orden que fija el requisito es para elegir **entre** asignaciones, «con más de una y ninguna pendiente». Para dos motivos de la misma asignación no dice cuál gana, y decidirlo es de producto, no nuestro. Llegar ahí pide retroceder el fin de una asignación después de que su consultor avisó ese día, y en esta entrega nada edita asignaciones. Quedó escrito en los dos sitios: fila en «Riesgos aceptados» de la especificación del aviso, y límite declarado en el comentario de `motivoDe`. **⚠️ SUPERADO EL 28/11/2026, y no por nosotros:** la revisión interna del paso 7 encontró que el límite nombraba un solo par —el que de verdad pide retroceder un fin— y que **había otro sin nombrar que se alcanza cada fin de semana después de la hora de fin** (no es día laborable y además el horario de hoy ya terminó). Con eso, «llegar ahí pide retroceder el fin» dejaba de ser cierto. La Dirección decidió, **en dos pasos el mismo día**, cómo queda: primero alinear todo el orden, y al medir la consecuencia —una asignación **no vigente** pasaba a decir «el horario de hoy ya terminó» todos los días después de las 17:00, cierto pero diciendo menos— dejar la **vigencia como condición previa** y el orden decidido solo entre los tres motivos de una asignación activa. Con eso el par del fin de semana desaparece y el mensaje bueno se conserva. **El límite se reduce, no se retira:** queda vivo solo para el par original —aviso de hoy y fuera de vigencia—, que es el que de verdad pide retroceder un fin, y sigue como riesgo aceptado. **⚠️ Y UN TERCER PASO, el mismo día: el límite se RETIRA del todo (D-107).** Esta fila se rehizo hoy tres veces —«riesgo aceptado», «retirado», «reducido»— y aquí está por qué la tercera también estaba mal: decía que quedaba **un** par discrepante y que era inalcanzable. La tercera revisión interna del paso 7 lo midió por fuerza bruta y eran **seis, con cuatro alcanzables** sin tocar ninguna asignación; además la mitigación que la respaldaba («solo escriben los datos de arranque») era falsa, porque no hay datos de arranque todavía. **El defecto no estaba en el código sino en el requisito:** no decía qué aporta al orden una asignación fuera de su vigencia. La Dirección lo cerró con D-107 —cada asignación da un solo motivo, el suyo, y el orden elige entre los motivos dados—, con lo que **no queda ningún par discrepante** y el código **no cambió**. Casos **N16b** con sus tres mitades —(a) el orden decidido, (b) el diseño, ya no un límite, (c) que las no vigentes conservan su mensaje—, **N17b** (entre asignaciones, el caso que N17 no puede ver porque reparte una condición por asignación), **P24** y **P25** |
| H9 | La matriz de permisos no está completa ni se autodetecta incompleta (c1-8, c2-7) | **Corregido en parte, el resto declarado** | Cierto, y respaldado por un escenario explícito: la batería debe fallar nombrando la celda que falte. Para **`usuario_rol`**, la tabla que este ticket crea —y la especificación pide los casos de una tabla nueva «en el mismo cambio que la crea»—, las nueve celdas (tres operaciones × tres roles) quedan **enumeradas**, no elegidas a ojo, y el caso **N30** hace fallar la batería nombrando la que falte. Las nueve se rechazan con «permission denied», lo que además deja a la vista que «Cambia: nadie» se cumple por privilegio y no por regla. **Lo que falta, declarado en la especificación:** las otras cinco tablas de negocio tienen una muestra heredada de los tramos 2 a 4, no sus nueve celdas; son 45 casos y no los pidió ningún ticket de este tramo. Va a la Dirección: antes de cerrar la entrega, o como ticket propio |
| H10 | `service_role` no tiene `INSERT` en `usuario_rol`, y la especificación manda cargar los datos de arranque con la credencial del sistema (c1-9) | **Para decisión de la Dirección** | Cierto, y es una ambigüedad de la especificación, no del código: «credencial del sistema» se está usando para dos identidades distintas, y para los datos de arranque no pueden ser la misma. H-3 o usa el rol de las migraciones —y entonces la frase hay que precisarla— o no podrá cargar ningún rol. No se decide aquí porque cambia qué identidad se considera de confianza. Queda marcado en el propio requisito con un aviso «sin decidir», y hay que resolverlo **antes** de construir H-3, no después |

## Lo que nos costó una vuelta de más

**H4 es nuestro, y es de la familia que medimos.** El tramo 4 corrigió `cerrar` para que dejara de
afirmar un cierre que no ocurrió, y lo corrigió bien. El tramo 5 escribió el código que la usa y
tiró el resultado: el defecto volvió por la puerta de al lado, una capa más arriba. El paso 1 de G6
—cruzar cada corrección contra lo que la toca— se aplicó dentro del tramo 4, pero `accionDeCerrar`
no existía todavía. La lección no es «cruzar más»: es que **cuando una corrección cambia lo que una
función devuelve, el cruce tiene que alcanzar a quien la vaya a llamar después**, no solo a quien la
llama ya.

**Dos hallazgos atacaban una afirmación mía del encargo, no del código.** H2 cita «ninguna es
STRICT: un argumento nulo debe responder "no"», que generalicé a las cuatro funciones cuando la
migración solo lo declaraba para `tengo_rol`. El hallazgo resultó cierto de todos modos, y la
propiedad ahora está escrita para las cuatro y probada. Pero conviene anotarlo: **el encargo es
parte del material que se revisa**, y una afirmación de más en el encargo se convierte en un
hallazgo, aunque el código nunca la haya prometido.

**El verde de una prueba unitaria no prueba un hallazgo de arranque.** Las pruebas de
`comprobarConfiguracion` pasaron desde el primer momento, porque delegan en la función que ya
validaba: lo que el hallazgo decía no era que faltara la validación, sino que **el servidor arrancaba
igual**. Eso solo lo demuestra arrancarlo, y así se hizo. Una prueba que pasa a la primera, cuando
está respaldando una corrección, es una señal de que prueba otra cosa.

## Cómo se trabajó esta ronda (G6)

**Los tres pasos antes de escribir esta respuesta:**

1. **Cruce contra las reglas.** Cada corrección se cruzó con lo que la toca. Dos cruces encontraron
   algo: el cambio de modo del candado rompía el regex de la validación 1 a 1 (que buscaba
   `for update`) y, con él, la prueba que verifica a la validación —pasó a **1 de 40 casos**—; y el
   cambio de nombre de la fila 19 estaba fijado en `prueba-validacion-usuario-rol.py`. Las dos se
   pusieron al día, y el modo del candado quedó **dentro** del contrato que la validación vigila, no
   solo en un comentario.
2. **Búsqueda del texto viejo, con `grep` en todo el repositorio.** Se buscaron las frases que
   describían lo de antes: «no se adivina» / «se acepta tal cual» (0 restantes), «no arranca a
   medias» (4 sitios, los 4 al día), «en los tres casos» del cierre (0; el único resultado era de
   otro requisito), y la firma de `clasificar` con el instante actual (0). Se encontró además un
   texto viejo que nadie había señalado: `scripts/referencias.txt` decía que el código de la
   aplicación «todavía no cita», y desde este tramo cita; la frase se corrigió y el cambio de alcance
   del verificador queda anotado como mejora, no hecho de paso. Los informes y las respuestas
   anteriores no se reescriben.
3. **Relectura contra lo hecho.** Cada «corregido» de la tabla señala su caso de prueba, y donde la
   comprobación fue manual —el arranque del servidor— se dice qué se corrió y qué devolvió. Dos
   frases se recortaron por este paso: «el sistema no arranca» pasó a «el servidor no sirve ninguna
   página», porque el proceso no termina; y la corrección de H9 no dice «corregido» a secas, porque
   solo cubre una de las seis tablas.

**Los cuatro pasos al corregir:**

4. **Corrección mínima.** H9 es el caso: la especificación exige las celdas de las seis tablas, pero
   el único ticket de este tramo crea una. Se hizo esa, y las 45 celdas restantes se declararon en
   vez de colarlas en esta ronda. Lo mismo con el verificador de referencias: la afirmación falsa se
   corrige, el cambio de alcance no entra.
5. **Rojo primero.** Cada corrección se vio fallar antes de aceptarse: **N5**, **N6** y **N7** de la
   clave y el arranque; **P6b** de la hora repetida (`01:30Z` por `00:30Z`); **N22** de la
   clasificación (puntual por 959 minutos); **N7b** de los nulos, contra el motor (`true` donde hoy
   da `false`); y los tres casos del cierre, **rompiendo la función en las dos direcciones** —fingir
   el cierre hace fallar N10 y N11; no reconocerlo nunca hace fallar P10—. La prueba de concurrencia
   trae su rojo dentro: comprueba los dos modos en la misma corrida.
6. **El objeto completo.** Al cambiar el candado se revisaron las propiedades declaradas de las dos
   funciones y el modo se probó en el motor real, que es donde se vio el bloqueo cruzado. Al cambiar
   las funciones auxiliares se comprobó que la guarda de nulo no altera la respuesta con argumento
   válido (**P21b**) y que las seis validaciones y la comprobación de estructura siguen en verde con
   la migración reaplicada desde cero.
7. **Revisión interna antes de pedir la subida.** Un agente sin el contexto de esta sesión revisó
   solo los cambios de las correcciones, con las mismas instrucciones que usa Thibaut. Resultados
   abajo.

**Paso 8, el que está propuesto y sin aprobar** (leer el código de una dependencia antes de declarar
un límite sobre su comportamiento), se aplicó dos veces más y las dos pagaron:

- Se buscó `sb_secret` y `sb_publishable` en `@supabase/ssr` y `supabase-js`: **no aparecen**. Eso
  impedía declarar el prefijo apoyándose en la biblioteca, y obligó a verificarlo en la
  documentación del servicio. Sin este paso, la corrección de H1 habría afirmado un prefijo tomado
  del informe del revisor, que es exactamente lo que la regla #0 prohíbe.
- Se leyó cómo Next 15.5.29 registra `instrumentation.ts` antes de poner ahí la comprobación de H6:
  el error se vuelve a lanzar, y el hook **no corre durante el build**. Ese segundo dato es el que
  permitió prometer «el servidor no sirve nada» sin prometer de más, y explicar por qué la
  integración continua sigue compilando sin variables.

## Revisión interna de las correcciones (G6, paso 7)

Un agente **sin el contexto de esta sesión**, con las mismas instrucciones que usa Thibaut, revisó
solo los cambios de las correcciones. Informe completo:
`docs/revisiones/tramo-5-hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla-ronda1-revision-interna.md`.
No ejecutó solo la batería: corrió `pnpm test`, `next build` y `next start` con y sin variables,
las validaciones, las tres pruebas de base, y dos experimentos propios —un barrido por fuerza bruta
de la regla de la hora y la secuencia de candados con varios modos—. **Todo lo nuestro estaba en
verde, y aun así encontró diez hallazgos, tres altos.** Eso es lo que el paso 7 existe para cazar.

| # | Sev. | Hallazgo | Estado |
|---|---|---|---|
| 1 | ALTO | La corrección de H5 arregla Madrid y deja el mismo defecto en las zonas a UTC+12 o más: Auckland el 05/04/2026 a las 02:30 seguía dando `14:30Z` en vez de `13:30Z` | **Corregido** (ver abajo) |
| 2 | ALTO | `prueba-candados-concurrencia.py` no fija el modo del disparador: los modos van escritos a mano y los dos casos positivos pasan igual con `for key share`. Tres textos nuestros afirman lo que no se sostiene | Abierto |
| 3 | ALTO | La corrección del cierre no tiene prueba sobre la línea corregida: `grep accionDeCerrar tests/` no devuelve nada | Abierto |
| 4 | MEDIO | Las nueve celdas nuevas de la matriz pasan igual con los privilegios abiertos, y N30 no puede detectar una celda que falte | Abierto |
| 5 | MEDIO | La prueba de concurrencia puede dar verde por casualidad y rojo por lentitud | Abierto |
| 6 | MEDIO | La especificación de acceso sigue diciendo «62 casos»; son 74. Lo caza el paso 2 de G6, que es el que falló aquí | Abierto |
| 7 | MEDIO | `scripts/referencias.txt` cambia una afirmación falsa por otra | Abierto |
| 8 | MEDIO | `register()`, la función que el entorno llama, no tiene prueba | Abierto |
| 9 | MEDIO | El comentario del SQL afirma un orden de evaluación que PostgreSQL no garantiza; lo que hace correcta la corrección es la semántica del `AND` | Abierto |
| 10 | NIT | El JSDoc de `cerrar` quedó colgado del tipo nuevo | Abierto |

**El hallazgo 1 se corrigió en esta misma ronda**, porque es el único que es un defecto de cálculo
en el código: el punto que se sondea no es «el instante pedido ± X» sino «± X + desfase», así que
con media jornada una zona a +12 o más deja los dos sondeos del mismo lado del cambio. Se sondea un
día a cada lado. Caso **P6c** (Auckland), **visto fallar** antes de cambiar la constante: devolvía
`2026-04-04T14:30:00.000Z`, se esperaba `13:30Z`. Y se comprobó con un barrido propio, no con el del
revisor: 10.200 casos en 16 zonas contra una referencia independiente, **0 diferencias**; al volver
a media jornada el barrido marca **10**, todas en Auckland y Chatham, que son las dos zonas que el
informe nombra. El cero va con su comprobación de control, no solo.

De los otros nueve, la Dirección eligió corregir **el 2, 3 y 8** en este tramo y mandar los **seis**
restantes —4, 5, 6, 7, 9 y 10— a ticket propio. Los tres se corrigieron el 28/11 con rojo visto en
cada uno: el desvío del cierre con un archivo de pruebas nuevo; `register` con P3b y N7b, donde
vaciando el cuerpo **solo N7b se pone en rojo** y el caso positivo pasa igual; y las tres
afirmaciones del candado retiradas, con el fijado atribuido a la validación fila 19 — comprobado
recreando la función con `FOR UPDATE`, no tomado del informe.

### Y una SEGUNDA revisión interna sobre esas tres correcciones

Porque el paso 7 se aplica a toda corrección, también a las que nacen del paso 7. Volvió con **once
hallazgos, dos altos**, y el más valioso es el que cabía esperar: **mi corrección del hallazgo 2
creó una afirmación nueva sin respaldo, justo en la mitad que la corrección separó.** Al partir en
dos la frase contradictoria, la mitad nueva decía que la prueba observa que la segunda sesión
espera; no la observa —`bloqueadas()` se mide una sola vez—. Se retiró, y la exclusividad se
atribuye ahora a la matriz de compatibilidad del motor, declarando que nuestra prueba no la
observa.

Diez de los once quedaron corregidos el mismo día, entre ellos: la mitigación de D-106 decía que las
unitarias cubren «las dos caras» del cambio de hora en tres zonas y solo Madrid tiene las dos; la
spec había **ampliado** a nivel de especificación el mecanismo que el hallazgo 9 ya declaró
equivocado (lección: un control diferido no se amplía mientras está diferido); la prueba del cierre
era ciega a un intercambio de argumentos, demostrado con 156/156 en verde, y ahora lo caza con P2;
y el fijado del modo ganó artefacto permanente con N31b y N32b, que retroceden el candado a
`FOR UPDATE` en vez de quitarlo, con su comprobación de control. **Uno va a la Dirección** porque
cambia comportamiento: el orden interno de `motivoDe` contra el orden decidido entre asignaciones.

Detalle completo de las dos rondas internas en
`docs/revisiones/tramo-5-hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla-ronda1-revision-interna.md`.

**Y un fallo nuestro en el montaje de este paso, que ya va por su tercera variante.** En la primera
ronda interna el diff se generó **antes** de escribir las notas de construcción, y no incluía las
dos especificaciones donde vivían cuatro de sus hallazgos. Se anotó el remedio «generarlo después de
la última edición» — y en la segunda ronda el diff se generó al final **pero acotado con rutas
explícitas**, dejando fuera 6 de 23 archivos, entre ellos el que contiene la decisión en que se
apoya uno de sus hallazgos altos. El remedio estrecho no cubría la familia.

**El remedio que sí la cubre: cotejar la lista de archivos del diff contra `git status --short`
antes de entregarlo.** Hecho así en la entrega final: 27 archivos en el estado, 27 en el diff,
ninguno fuera. *Un archivo nuevo sin seguir en git tampoco entra en un `git diff`: hace falta
`git add -N`, que fue el otro modo de quedarse corto en esta misma ronda.*

## Cómo nos fue con los controles

| Medida | Tramo 2 | Tramo 3 | Tramo 4 | Tramo 5 |
|---|---|---|---|---|
| Hallazgos de Thibaut nacidos de correcciones | 7 de 10, 8 de 8 y 6 de 6 (rondas 2 a 4) | 0: una sola ronda | 0: una sola ronda | **1 de 10** (H4), en una sola ronda |
| Rondas pagadas | 4 (7 corridas) | 1 (2 corridas) | 1 (2 corridas) | 1 (2 corridas) |
| Hallazgos descartados por no ser ciertos | — | — | — | 0 de 10 |

El uno de diez de H4 es la primera vez que la medida no es cero desde que el control existe, y es
informativo: no vino de corregir mal, vino de que el código nuevo **ignoró** una corrección anterior.
Es una familia distinta de la que el paso 1 vigila, y por eso queda escrita arriba.

## Comprobaciones al cerrar esta ronda

Todas corridas después de la última corrección, con la base local reaplicada desde cero
(`supabase db reset`, los mensajes propios de cada objeto en verde):

> **Las cifras de esta tabla son las del cierre de la ronda, y no se reescriben**, para que sigan
> siendo las de la ronda. Después de cerrarla entró todo esto, y se enumera para que nadie lea las
> cifras de la tabla como las de hoy: **D-106** (el modelo de husos no se rediseña en esta entrega),
> las **correcciones de los hallazgos 2, 3 y 8** que la Dirección eligió hacer aquí, **cinco rondas
> internas del paso 7 en el mismo día** —la segunda sobre esas correcciones, y la tercera, la cuarta
> y la quinta sobre las de cada ronda anterior—, **D-107** (cada asignación da un solo motivo, el
> suyo, y el orden elige entre los motivos dados: con eso el límite del par discrepante se retira y
> el código no cambia), **D-108** (HU-02.4 exige las nueve celdas por tabla, después del hallazgo 4
> del ticket de deuda) y **D-109** (los datos de arranque los escribe el rol de las migraciones).
>
> **Estado al entregar, que es lo que hay que comprobar antes del PR:** `pnpm lint` y
> `pnpm typecheck` sin hallazgos · `pnpm test` **169** en verde, 7 saltadas (eran 157 al cerrar la
> ronda: +12 de las cuatro rondas internas posteriores) · `pnpm build` compila ·
> las 6 validaciones 1 a 1 sin fallas · `prueba-usuario-rol` **74/74** ·
> `prueba-validacion-usuario-rol` **42/42** (eran 40: +2 de N31b y N32b) ·
> `prueba-candados-concurrencia` **3/3** · verificador de referencias **0 rotas** con inmutabilidad
> frente a `d977cf0`. *La cuenta exacta de referencias no va escrita aquí a propósito: este
> documento lo lee el propio verificador, así que escribirla la deja desfasada en la misma corrida.
> La cifra del día vive en el traspaso, fuera del repositorio.*

| Comprobación | Resultado |
|---|---|
| `pnpm lint` · `pnpm typecheck` | sin hallazgos |
| `pnpm test` (unitarias) | **151** en verde (eran 141: +7 en la entrada, +3 en el aviso) |
| `pnpm build` | compila, 4 rutas |
| Arranque sin variables | «Failed to prepare server» y `/entrar` responde 500 |
| 6 validaciones 1 a 1 | todas sus filas OK |
| Comprobación de estructura | sin fallas: 1 esquema, 6 tablas, 0 vistas, 6 funciones |
| `prueba-usuario-rol.py` | **74 de 74** (eran 62: +2 de H2, +10 de H9) |
| `prueba-validacion-usuario-rol.py` | 40 de 40 |
| `prueba-candados-concurrencia.py` (nueva) | 3 de 3 |
| Las diez pruebas de base anteriores | 35 · 31 · 40 · 43 · 30 · 24 · 11 · 56 · 25 · 8, todas en verde |
| Pruebas del harness | 231 · 52 · 64 · 18, todas en verde |
| Integración con el cliente oficial | 6 en verde, 1 saltada |
| Verificador de referencias | 22 documentos · 2842 referencias · **0 rotas** · inmutabilidad frente a `d977cf0` (el documento 22 es esta misma respuesta, que entra al índice al existir) |
| Escenarios de las tres especificaciones | 57 + 42 + 42 = **141**, la misma cifra que cita el readme |
