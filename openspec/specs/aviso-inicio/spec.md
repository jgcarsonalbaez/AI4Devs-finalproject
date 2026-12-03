# Especificación · aviso-inicio

> **Estado: aprobada por la Dirección el 19/11/2026 (D-89), tras siete rondas de revisión
> adversarial.** Ticket H-1.
> Cubre la historia HU-06 (avisar el inicio de actividades en un toque). Cada requisito cita el
> criterio del backlog del que sale o la decisión de la Dirección que lo origina.
> Quién puede ver y crear un aviso está en la especificación `acceso`.

## Propósito

Que el consultor avise con un solo toque que empezó a trabajar, y que ese aviso quede con la hora
del sistema, una sola vez por asignación y día, sin poder cambiarse.

## Alcance de esta entrega

**Entra:** el modelo de cliente, asignación y aviso · la regla de la asignación pendiente · el
registro del aviso · la pantalla del consultor, pensada primero para el navegador del celular.

**En parte:** HU-06.CA-14 (menos de 5 segundos) se comprueba por observación en local (H-4, D-147).

## Vocabulario

- **Día de una asignación:** la fecha en la zona horaria del cliente de esa asignación. Toda
  regla que diga «hoy» o «el día» sobre una asignación usa esa fecha, y el código la obtiene con
  una sola función. **Una excepción, a propósito: el margen vigente** no se elige con el día de
  la asignación sino con la **fecha de hoy de la organización** (requisito «Parámetro vigente» de
  `no-reportados`, D-81), porque es un parámetro de la organización, no de la asignación. En el
  código la obtiene `hoyDeLaOrganizacion`, y en la base la operación de registro y
  `public.margen_vigente` la derivan del instante del toque en la zona de la organización. *(Agregado el 01/12/2026: sin esta excepción,
  quien leía esta línea llegaba a la regla contraria, y así se escribió el defecto que corrigió
  `20261202003000_margen_con_el_dia_de_la_organizacion`.)*
- **Inicio comprometido de hoy:** el instante que resulta de la hora de inicio de la asignación en
  el día de la asignación y la zona horaria de su cliente. **Fin de hoy**, igual con la hora de fin.
- **Vencimiento del margen:** el inicio comprometido más el margen vigente (especificación
  `no-reportados`).
- **Cambio de hora.** En una zona con horario de verano, una hora local puede no existir un día o
  existir dos veces. **Decidido aquí:** si la hora no existe ese día, se toma el primer instante
  válido posterior; si existe dos veces, la primera. Así cada asignación tiene cada día un solo
  inicio y un solo fin.

## Datos

| Tabla | Columnas | Restricciones |
|---|---|---|
| `cliente` | `id` uuid · `organizacion_id` uuid · `alias` text · `zona_horaria` text | PK `id` · FK a `organizacion` · UNIQUE (`organizacion_id`, `alias`) · `zona_horaria` NOT NULL, nombre de la lista estándar de zonas; la base rechaza uno que no reconoce · UNIQUE (`id`, `organizacion_id`) |
| `asignacion` | `id` uuid · `organizacion_id` uuid · `consultor_id` uuid · `supervisor_id` uuid · `cliente_id` uuid · `inicio` date · `fin` date · `hora_inicio` time · `hora_fin` time · `dias_laborables` smallint[] | PK `id` · FK compuestas con `organizacion_id` a `usuario` (dos veces) y a `cliente` · `fin` admite nulo: sin fecha de fin · CHECK `fin` no anterior a `inicio` · CHECK `hora_fin` posterior a `hora_inicio` · `dias_laborables` NOT NULL, por defecto lunes a viernes, con valores de 1 (lunes) a 7 (domingo), **al menos un día y ninguno repetido** · CHECK `supervisor_id` distinto de `consultor_id` · **lo mismo vale para el consultor: se rechaza un `consultor_id` sin el rol `consultor`, y quitar ese rol a quien tiene una asignación que no ha terminado, con el mismo cálculo del día y un candado igual, sobre la fila del consultor en `usuario`** · **cuando un disparador toma los candados del consultor y del supervisor a la vez, los toma en orden de identificador**, para que dos cambios simultáneos no se bloqueen entre sí · **un disparador rechaza, al crear o cambiar la asignación, un `supervisor_id` que no tenga el rol `supervisor` en `usuario_rol`; y otro, en `usuario_rol`, rechaza quitar ese rol a quien supervisa una asignación que no ha terminado —vigente o que todavía no empieza: `fin` nulo o no anterior al día de la asignación, que la base calcula en la zona horaria de su cliente, no en la del servidor—. Los dos toman primero un candado sobre la fila del supervisor en `usuario`, para que una asignación nueva y un rol quitado a la vez no pasen los dos** · UNIQUE (`id`, `organizacion_id`) |
| `aviso_inicio` | `id` uuid · `organizacion_id` uuid · `asignacion_id` uuid · `fecha` date · `recibido_en` timestamptz · `minutos_retraso` integer | PK `id` · FK compuesta (`asignacion_id`, `organizacion_id`) a `asignacion` · **UNIQUE (`asignacion_id`, `fecha`)** · `recibido_en` NOT NULL · `minutos_retraso` admite nulo: nulo es puntual, un número es llegada tardía · **ningún disparador calcula al insertar** (D-124): `recibido_en`, `fecha` y `minutos_retraso` los escribe la operación de registro con lo que calculó el servidor —el instante que tomó al recibir la petición, el día que ese instante es en la zona horaria del cliente y la clasificación calculada con ese mismo instante—, **y antes de escribirlos los recomprueba**: el instante, contra el reloj de la base con cinco minutos de tolerancia, y el día, contra ese instante en la zona del cliente (D-127); la clasificación, contra el inicio comprometido de la asignación y el margen vigente (D-128) (requisito «Registrar el aviso») · un disparador rechaza editar o quitar, para cualquier rol · ~~**el permiso de insertar en la tabla lo tiene solo un rol propio de la operación de registro, que es su dueño y no puede conectarse a la base**: solo actúa cuando alguien llama a la operación, que corre con sus privilegios.~~ **Ese rol propio no existe en esta entrega (D-131):** el dueño de la operación es `postgres`, que salta las reglas de la base, así que las comprobaciones de la propia operación son la única capa; está en «Riesgos aceptados». Ninguna identidad con la que se conecte el sistema en servicio puede insertar: `authenticated` solo tiene `SELECT` y no hay regla permisiva de `INSERT`, y la credencial del sistema no la ejecuta. El sistema en servicio **no se conecta** como el dueño de las tablas, que usan las migraciones y las pruebas automatizadas; pero **cada aviso se escribe con sus privilegios**, porque la operación corre como su dueño (`SECURITY DEFINER`). *Corregido el 01/12/2026: la celda afirmaba un dueño restringido que no se construyó (hallazgo 7 —ALTO— de la corrida 1, ronda 1 de Thibaut sobre el tramo 8).* |

`fecha` es el día de la asignación en que se recibió el aviso. La regla general de las tres
especificaciones aplica aquí: toda columna es NOT NULL salvo las que dicen «admite nulo».

El CHECK de supervisor distinto de consultor es una barrera en la base. El criterio HU-02.CA-12
habla de que la carga lo rechace con su mensaje, y eso sigue esperando a HU-05.

**Decidido aquí:** el supervisor de una asignación debe tener el rol `supervisor`, y la base lo
mantiene en las dos direcciones: no deja crear la asignación sin el rol ni quitar el rol mientras
supervise una asignación que no ha terminado. Para quitárselo, antes se cambia el supervisor de sus asignaciones.
**Igual con el consultor:** el consultor de una asignación debe tener el rol `consultor`, y no se
le quita mientras tenga una asignación que no ha terminado. Así nadie avisa por tener una
asignación sin que ningún rol se lo permita.

*Construido en HU-06.1 (25/11/2026):* las tres tablas, con sus llaves, sus CHECK, el único aviso
por asignación y día, y los dos disparadores que impiden editar, quitar o vaciar avisos, en toda
escritura y con cualquier rol, también el dueño de la tabla (migración
`20261125170000_aviso_modelo`, `tests/base/prueba-aviso-modelo.py`). **Hasta dónde llega esa
garantía (revisión del tramo 4, ronda 1):** un disparador no puede impedir que el dueño de la
tabla lo apague o lo quite antes de escribir, porque `ALTER TABLE` es suyo. Ese dueño es el rol de
las migraciones, que el sistema en servicio no usa y que queda dentro del límite de confianza; la
garantía vale frente a toda identidad con la que el sistema se conecta, la credencial del sistema
incluida. El caso P11 de `tests/base/prueba-aviso-modelo.py` deja escrito ese límite.
Ninguna identidad con la que se conecte el sistema en servicio puede insertar avisos, tampoco la
credencial del sistema.

*Construido en HU-02.1 (27/11/2026):* los disparadores de los roles de la asignación, con sus
candados (migración `20261127140000_usuario_rol`, `tests/base/prueba-usuario-rol.py`). El que
comprueba los roles al escribir la asignación va **después** de escribir, no antes: un disparador
previo se adelantaba a las restricciones propias de la tabla —el NOT NULL de `consultor_id` y
`supervisor_id` y el CHECK de que sean distintos— y una asignación con un nulo, o con la misma
persona en los dos papeles, se rechazaba con el mensaje del rol en vez de con el suyo. El candado
protege igual la carrera, porque los dos disparadores lo toman antes de mirar (casos N19b y N19c).

~~**Queda para su ticket:** el disparador que pone la hora, la fecha y la clasificación, y el rol
propio de la operación de registro, van en HU-06.3, que también necesita el margen de `parametro`
(HU-07.1).~~ *Resuelto en HU-06.3 (01/12/2026) **sin disparador**: D-124 llevó el cálculo al
servidor, y D-127 y D-128 hacen que la operación de registro lo recompruebe en vez de creerlo
(migración `20261201222500_aviso_con_inicio`, `tests/base/prueba-registro-de-aviso.py`, casos N15 a
N18). Esta tabla decía hasta el 01/12/2026 que un disparador calculaba al insertar, que contradecía
D-124 (hallazgo 8 —MEDIO— de la ronda 1 de Thibaut sobre el tramo 8).* ~~**El rol propio de la
operación de registro sigue abierto:** la operación tiene hoy por dueño al rol de las migraciones,
y si la plataforma permite el rol que esta tabla pide está por medir (hallazgo 7 de la misma ronda).~~
**El rol propio de la operación de registro no se construye en esta entrega (D-131, 01/12/2026):**
es riesgo aceptado, con característica futura. Se midió en la base local que el rol se puede crear
—sin login ni `bypassrls`, con `CREATE` en `public`—; queda sin medir con las reglas forzadas y en
el servicio gestionado.

## Requisitos

### Requirement: La asignación es coherente en la base

El sistema DEBE rechazar en la base una asignación cuyo supervisor no tenga el rol `supervisor`,
cuyo consultor no tenga el rol `consultor`, o cuyos días laborables estén vacíos o repetidos, y
DEBE rechazar quitar el rol `supervisor` a quien supervisa, o el rol `consultor` a quien tiene,
una asignación que no ha terminado, vigente o que todavía no empieza, según el día de la
asignación en la zona de su cliente (Vocabulario). Una asignación así no tendría a quién enviar su
correo, o no tendría ningún día de trabajo, y las reglas de esta especificación y de
`no-reportados` la tratarían como válida.

Origen: HU-02.CA-12; hallazgos de la tercera ronda de revisión de esta especificación.

*Construido en HU-02.1 (27/11/2026):* `comprobar_roles_de_asignacion()`, en la asignación, y
`impedir_quitar_rol_en_uso()`, en `usuario_rol`, que cubre quitar el rol y cambiarlo por otro. El
día de cada asignación lo calcula la base en la zona de su cliente —`now() AT TIME ZONE
cliente.zona_horaria`—, no en la del servidor; lo fijan los casos N28 y P25 de
`tests/base/prueba-usuario-rol.py`, de los cuales P25 es el que discrimina, con una zona cuya fecha
hoy no es la del servidor (a cualquier hora existe exactamente una de las dos que usa).

#### Scenario: supervisor sin el rol
- **DADO** un usuario de la organización que solo tiene el rol `consultor`
- **CUANDO** se intenta crear una asignación con él como supervisor
- **ENTONCES** la base la rechaza

#### Scenario: quitar el rol a quien supervisa
- **DADO** un supervisor de una asignación vigente, o de una que empieza mañana
- **CUANDO** se intenta quitarle el rol `supervisor` en `usuario_rol`
- **ENTONCES** la base lo rechaza y el rol sigue

#### Scenario: el último día lo marca el cliente
- **DADO** un supervisor cuya única asignación tiene `fin` hoy en la zona de su cliente, cuando en la zona del servidor ya es mañana
- **CUANDO** se intenta quitarle el rol `supervisor`
- **ENTONCES** la base lo rechaza: para el cliente la asignación todavía no terminó

#### Scenario: consultor sin el rol
- **DADO** un usuario de la organización sin el rol `consultor`
- **CUANDO** se intenta crear una asignación con él como consultor
- **ENTONCES** la base la rechaza

#### Scenario: quitar el rol a quien tiene una asignación
- **DADO** el consultor de una asignación vigente, o de una que empieza mañana
- **CUANDO** se intenta quitarle el rol `consultor` en `usuario_rol`
- **ENTONCES** la base lo rechaza y el rol sigue

#### Scenario: días laborables vacíos o repetidos
- **CUANDO** se intenta guardar una asignación con `dias_laborables` vacío, o con un día repetido
- **ENTONCES** la base la rechaza

### Requirement: Asignación pendiente de aviso

El sistema DEBE decidir, en un solo lugar del código y a partir del instante actual, si una
asignación está pendiente de aviso. Lo está cuando se cumplen todas estas condiciones, evaluadas en
el día de la asignación:

1. El día está dentro de su vigencia: no antes de `inicio` ni después de `fin`.
2. El día es uno de sus días laborables.
3. No tiene aviso para ese día.
4. El instante actual no pasó del fin de hoy.

Se puede avisar desde que empieza el día de la asignación, aunque falte para la hora de inicio.

Origen: HU-06.CA-4, HU-06.CA-8, RF-6, D-44.

*Construido en HU-06.2 (27/11/2026):* `lib/aviso/regla.ts`, el único lugar del código que decide
esto; HU-06.3 y HU-06.4 lo llaman y no repiten la regla. `diaDeLaAsignacion` es la única función
por la que pasa cualquier «hoy» de una asignación, e `inicioComprometido` y `finDeHoy` aplican los
dos casos del cambio de hora del Vocabulario. **El instante actual y el margen entran como
parámetros:** ninguna función mira el reloj del sistema, así que los bordes se prueban y una
petición decide con un solo instante de principio a fin; el margen vive en `parametro` (HU-07.1). En
la ejecución lo elige `lib/no-reportado/regla.ts` (HU-07.2), y al consultor se lo entrega
`public.margen_vigente` (HU-06.4, D-143). Pruebas:
`tests/unit/aviso.test.ts`, 66 casos.

*Ampliado en HU-07.2 (30/11/2026):* cuatro piezas de este módulo se
exportan —`diaEnZona`, `diaBienEscrito`, `vigenciaEn` y `esDiaLaborable`— porque la regla de
clasificación de `no-reportados` tiene las mismas condiciones de fecha y escribirlas dos veces
sería tener la regla en dos sitios, que es justo lo que este requisito promete que no pasa.
*Y una quinta, `diaParaCalculo`, se exporta desde la ronda 3 **solo para las pruebas**: ningún
módulo de `lib/` ni de `app/` la importa, únicamente `tests/unit/aviso.test.ts` (comprobado el
30/11/2026). Ensanchar la superficie pública para poder probar queda **dicho y no escondido**
—hallazgo 8 —MEDIO— de la revisión interna del paso 7—, con su razón y su salida en la cabecera de
`lib/aviso/regla.ts`.*
`diaDeLaAsignacion` y `motivoDe` quedaron escritas sobre ellas. La regla del aviso sigue siendo la
única que decide lo suyo: lo compartido son las primitivas de fecha, no las decisiones.

**Y un cambio de comportamiento, deliberado y declarado (30/11/2026).** La ampliación **no** fue
neutra, como decía la versión anterior de este párrafo. `partesEnZona` comprueba ahora el instante
**antes** de formatearlo: un `Date` inválido se detiene con un error que **nombra el instante**,
mientras antes llegaba a `Intl.DateTimeFormat`, caía en su `catch` y se informaba como «la zona no
existe», culpando a una zona que sí existe. Se declara como cambio querido —un mensaje que acusa a
la pieza equivocada manda a buscar el fallo donde no está— y su regresión vive en este módulo, en
el caso **N28** de `tests/unit/aviso.test.ts`, visto fallar primero el 30/11/2026 con la guarda
neutralizada: el mensaje que daba era exactamente «La zona horaria «America/Panama» no existe».

*Corregido por el hallazgo 8 de la ronda 1 de Thibaut sobre el tramo 7.* La versión anterior decía
«sin cambiar el comportamiento» y daba como prueba que «los 58 casos siguen en verde». Los 58
siguieron en verde porque **ninguno** cubría esa entrada, así que ese verde no probaba
equivalencia: un conjunto de casos solo prueba lo que toca. El único caso que la cubría, N21, había
nacido en la suite de `no-reportados`, al otro lado de la frontera del módulo.

De los dos casos del cambio de hora, **la hora que existe dos veces** se resolvía mal en las zonas
adelantadas a UTC: se devolvía la segunda ocurrencia y no la primera, porque el desfase se tomaba
del instante pedido leído como UTC, y en esas zonas ese punto ya cae del otro lado del cambio.
Ahora los dos candidatos se calculan con el desfase de **un día antes y un día después**, y se toma
el menor de los válidos. Lo fijan dos casos: **P6b**, con Madrid el 25/10/2026 a las 02:30, que
ocurre a las 00:30 y a las 01:30 UTC; y **P6c**, con Auckland el 05/04/2026 a las 02:30, que ocurre
a las 13:30 y a las 14:30 UTC del día 04. El caso P6, con Santiago, no cazaba nada de esto porque
su desfase es negativo y allí el algoritmo viejo acertaba (revisión del tramo 5, ronda 1).

**Por qué un día a cada lado y no medio.** El punto que se sondea no es «el instante pedido ± X»:
es ese punto leído con el desfase de la zona, o sea «± X + desfase». Con media jornada, una zona a
UTC+12 o más deja los dos sondeos del mismo lado del cambio y el defecto vuelve igual —Auckland
daba 14:30Z en vez de 13:30Z—, así que la primera corrección arreglaba Madrid y no esas zonas. El
desfase máximo de la lista estándar es +14, y un día a cada lado cubre toda zona. Comprobado por
fuerza bruta contra el motor de zonas del entorno: 10.200 casos en 16 zonas, 0 diferencias contra
una referencia independiente, y 10 diferencias —todas en Auckland y Chatham— al volver a media
jornada. Lo encontró la revisión interna de las correcciones (G6, paso 7), después de que la
primera corrección pasara la ronda.

#### Scenario: antes de la hora de inicio
- **DADO** una asignación con inicio a las 08:00
- **CUANDO** son las 06:30 de un día laborable en la zona horaria del cliente
- **ENTONCES** está pendiente de aviso

#### Scenario: terminó el horario
- **DADO** una asignación con fin a las 17:00 y sin aviso hoy
- **CUANDO** son las 17:01 en la zona horaria del cliente
- **ENTONCES** no está pendiente

#### Scenario: la hora de inicio no existe ese día
- **DADO** una asignación con inicio a las 02:30 en una zona donde ese día el reloj salta de las 02:00 a las 03:00
- **CUANDO** se calcula su inicio comprometido
- **ENTONCES** es el instante de las 03:00 de esa zona, y es uno solo

#### Scenario: el día lo marca el cliente
- **DADO** una asignación de lunes a viernes cuyo cliente está en una zona donde ya es sábado
- **CUANDO** en la zona del servidor todavía es viernes
- **ENTONCES** no está pendiente

### Requirement: Motivo cuando no hay botón

El sistema DEBE decir por qué no hay botón cuando el consultor no tiene ninguna asignación
pendiente. Los motivos son seis: no tiene ninguna asignación · hoy no es día laborable de la
asignación · la asignación ya terminó · la asignación todavía no empieza · ya avisó · el horario de
hoy ya terminó.

Origen: HU-06.CA-8. «No tiene ninguna asignación» viene del recorte (HU-02.3 diferido: quien no
tiene asignación ve un mensaje simple).

**Decidido aquí**, porque el backlog no lo dice: con más de una asignación y ninguna pendiente se
muestra un solo motivo, el primero que aplique en este orden: ya avisó · el horario de hoy ya
terminó · hoy no es día laborable · la asignación todavía no empieza · la asignación ya terminó.
Si el motivo se refiere a una asignación y **varias lo dan** —no «varias lo cumplen de hecho»: ver
el párrafo siguiente, y el caso **N17b**—, se muestra el de la que tiene el inicio comprometido de
hoy más temprano, y ante un empate la de identificador menor: la misma regla de «Cuál asignación
toca».

**QUÉ QUIERE DECIR «QUE APLIQUE», y hay que leerlo antes que el orden de arriba** (D-107,
28/11/2026). Cada asignación da **un solo motivo**, el suyo, decidido en dos tramos (más abajo: la
vigencia como condición previa y después el orden entre los tres motivos de una asignación activa).
El orden de arriba elige **entre esos motivos ya dados**, no entre todas las condiciones que se
cumplan por ahí. Dicho al revés, que es como se malinterpreta: **una asignación fuera de su vigencia
no aporta al orden de arriba los motivos que no son el suyo.** Una asignación que ya terminó no
«tiene» el horario de hoy ni días laborables: no los tiene, y por eso no compite con ellos.

**Esto vale igual para el desempate y para el aviso que se devuelve, y hay que decirlo porque no se
dijo la primera vez.** El desempate por inicio comprometido se aplica entre las asignaciones que
**dan** el motivo, no entre las que lo cumplirían de hecho: con una vencida que empezaba a las 06:00
y una vigente que empieza a las 08:00, un sábado se muestra **la vigente**, aunque la vencida empiece
más temprano y también caiga en sábado. Y **la hora del aviso se devuelve solo con el motivo «ya
avisó»**: una asignación vencida con el aviso de hoy devuelve «la asignación ya terminó» y **ningún
aviso**, para que la pantalla no pueda pintar una hora de aviso debajo de «ya terminó». La primera la
fija **N17b**, que afirma también de qué asignación es el motivo. La segunda la fija **N16b, mitad
(b)**, que es la única que mira el campo del aviso: N17b afirma el motivo y la asignación, no el
aviso devuelto. *Se dice así porque la primera redacción de este párrafo le atribuyó a N17b las dos,
y una de ellas no la prueba (quinta revisión interna del paso 7, 28/11/2026).*

*Por qué así, y no al contrario.* Si una asignación fuera de vigencia aportara sus otras condiciones
al orden, volvería el defecto que los dos tramos quitaron: una asignación vencida sacaría «el
horario de hoy ya terminó» —cierto y vacío— por encima de lo que le pasa hoy a la que sigue viva.
Con esta lectura, lo que se muestra es el motivo de la asignación que todavía le importa al
consultor. **Consecuencia medida**, sábado a las 10:00 con una asignación vencida (horario
06:00–09:00) y otra vigente de lunes a viernes: se muestra «hoy no es día laborable», que habla de
la vigente, y no «el horario de hoy ya terminó», que hablaría de la muerta. Caso **N17b**.

*De dónde salió esta decisión:* la tercera revisión interna del paso 7 (28/11/2026) leyó el párrafo
de arriba al pie de la letra y midió que el motivo mostrado no siempre es el primero del orden entre
todas las condiciones cumplidas —seis combinaciones, cuatro alcanzables—. El párrafo no decía qué
aportaba una asignación fuera de su vigencia; ahora lo dice. **No hubo cambio de código:** `motivoDe`
y `cualToca` ya se comportaban así.

*Construido en HU-06.2 (27/11/2026):* `cualToca`, en `lib/aviso/regla.ts`, con el orden de los seis
motivos en una lista explícita y el desempate compartido con «Cuál asignación toca». Si ninguna
asignación quedara pendiente y ninguna diera un motivo conocido, la función lo dice en vez de
callar; no hay camino hasta ahí, y por eso el error nombra la causa.

**DENTRO de una asignación la decisión tiene dos tramos (Dirección, 28/11/2026).** Primero la
**vigencia, como condición previa**: si el día de hoy cae antes de su inicio o después de su fin, el
motivo es ese y no se mira nada más, porque fuera de su vigencia una asignación **no tiene horario
hoy**. Después, para una asignación activa, manda el mismo orden de arriba entre los tres motivos
que le quedan: ya avisó · el horario de hoy ya terminó · hoy no es día laborable.

**LAS TRES fechas que se comparan como texto se comprueban antes de compararlas** (revisiones
internas del paso 7, 28/11/2026): el **inicio** y el **fin** de la vigencia, y el **día del aviso**.
La comparación es entre fechas escritas AAAA-MM-DD, así que una que no tenga esa forma se rechaza con
mensaje propio —nombrando el campo— en vez de dar un resultado silencioso. Las tres fallan hacia su
lado peligroso: «2026-11-25» no resulta mayor que «2026-9-30» —el mismo día sin relleno de ceros— y
una asignación terminada hace dos meses pasaba por activa **ofreciendo el botón**; y un aviso fechado
«2026-11-5» no coincidía con el día de hoy, se ignoraba, y **el botón se volvía a ofrecer el mismo
día**. Casos N23, N24, P23, N25, P26 y N26.

*La tercera se añadió después, y conviene saber por qué:* la primera corrección guardó solo las dos
de vigencia y escribió que eran «las únicas» comparaciones sin validar del módulo. La revisión
interna siguiente encontró la tercera **en esa misma frase**. Hoy las tres columnas de la base son
`date` y entregan la forma correcta, así que no hay vía de entrada; las guardas están porque el fallo
era silencioso y en la dirección peligrosa.

**Y SE COMPRUEBA EL CALENDARIO, no solo la forma** *(30/11/2026, hallazgo 2 —ALTO— de la ronda 1 de
Thibaut sobre el tramo 7)*. Hasta esa fecha este requisito prometía rechazar una fecha **imposible**
—y el párrafo de abajo lo daba por hecho— mientras el código solo miraba la **forma**: la expresión
regular admite el día 31 en cualquier mes, así que `2026-02-31` pasaba. El efecto concreto que lo
destapó estaba en `no-reportados`: el 1 de marzo, con `2026-02-28` y `2026-02-31` las dos son
anteriores a hoy, y como la comparación es de texto el orden hace **ganar a la fecha que no existe**.
No se acotó el contrato, se cumplió. **Y es además un cambio de comportamiento observable, que se
declara aquí** *(corregido el 30/11/2026 por el hallazgo del calendario de la ronda 2 de Thibaut;
esta frase decía «era una corrección, no un cambio de comportamiento»)*: con `2026-02-31`
`diaBienEscrito` pasó de devolver esa misma cadena a **lanzar**, así que un llamador que antes
seguía adelante ahora se detiene. **Que el comportamiento anterior incumpliera el contrato explica
por qué el cambio es legítimo; no lo vuelve inobservable.** Son dos cosas distintas —la legitimidad
del cambio y su observabilidad— y la versión anterior de esta frase usaba la primera para negar la
segunda. El párrafo del radio, más abajo, ya lo decía bien: «ahora el cálculo se detiene también
donde antes seguía con un dato falso». El cambio está fijado por los casos **N29**, **N30** y
**N31**, y su legitimidad por el contrato que este mismo requisito ya prometía.

La comprobación es **aritmética** —tabla de días por mes y regla bisiesta, con la de 400— y **no usa
`Date`**: un `Date` es un instante, de modo que mete una zona que el dato no traía, y además
**repara en silencio** (`Date.UTC(2026, 1, 31)` devuelve el 3 de marzo). Eso último obligó a cerrar
una puerta lateral: `esDiaLaborable` llegaba a `diaDeLaSemana` **sin** pasar por la comprobación, y
con `2026-02-31` no fallaba —respondía por el 3 de marzo—. Una respuesta equivocada es peor que un
fallo, y una garantía que una función hermana se salta no es una garantía: hoy **las dos entradas
que reciben una cadena y la calculan con `Date.UTC`** —`diaDeLaSemana` e `instanteDe`— pasan antes
por la comprobación. *Son dos de **tres** usos de `Date.UTC`: el tercero, `comoSiFueraUTC`, toma su
año de `Intl` y no recibe cadena, así que no hay puerta que cruzar; está declarado abajo y en la
cabecera de `diaParaCalculo`. Esta frase decía «las dos entradas que usan `Date.UTC`» sin más, y
contradecía al párrafo siguiente: hallazgo 4 —MEDIO— de la ronda 3 de Thibaut, 30/11/2026.* Casos
**P28, N29, N30 y N31** de
`tests/unit/aviso.test.ts` y **N22** de `tests/unit/no-reportado.test.ts`, los cuatro negativos
vistos fallar primero contra el código sin la comprobación.

**Y EL AÑO TIENE PISO, 0100** *(30/11/2026, sospecha de la ronda 2 de Thibaut, que él no pudo
elevar a hallazgo porque `FECHA_VALIDA` no estaba en el diff; confirmada aquí contra el motor)*.
Pasar por `diaBienEscrito` **no** eliminaba toda reparación, como el párrafo de arriba daba a
entender: `FECHA_VALIDA` admite `\d{4}`, así que `0000-02-29` pasaba la forma **y el calendario**
—el año 0 es bisiesto en el proléptico gregoriano y la aritmética lo dice bien—, y después
`Date.UTC(0, 1, 29)` devolvía **`1900-03-01`**, porque JavaScript lee los años 0 a 99 como 1900 a
1999 y 1900 no es bisiesto. Movía el año un milenio **y** reparaba el día: la misma familia de N31,
por una puerta que la corrección de la ronda 1 no cerró. Medido con Node `v26.5.0` el 30/11/2026;
el corte es exacto en 100 (`Date.UTC(100,0,1)` → `0100-01-01`), así que el piso **es el límite del
motor y no una regla de dominio inventada**. *Y hay un tercer uso de `Date.UTC`, `comoSiFueraUTC`,
que toma su año de `Intl` y no pasa por ninguna puerta: queda declarado en la cabecera de
`diaParaCalculo` con su medición, por el hallazgo H4 de la revisión interna del paso 7.*

**EL PISO VIVE EN `diaParaCalculo`, NO EN `diaBienEscrito`** *(30/11/2026, hallazgo 2 —ALTO— de la
ronda 3 de Thibaut)*. La ronda 2 lo puso en `diaBienEscrito` con el argumento de que «un solo
contrato para todos los llamadores vale más que un piso ajustado por función». Era un argumento
sobre la forma del código, y el precio lo pagaba un requisito: de los nueve puntos de llamada,
**siete solo comparan texto** y a esos un año bajo no les hace nada. El requisito **Parámetro
vigente** de la spec de `no-reportados` manda usar el valor de la `vigente_desde` más reciente que
no pase de hoy y **no excluye ningún año que la base pueda producir** — y `DATE '0099-12-31'` es
válido en PostgreSQL 17.6, sin CHECK que acote el año (medido contra el motor el 30/11/2026). Una
organización con ese parámetro se quedaba sin margen: lanzaba. **No es «cada función se defiende por
su cuenta»**, que es el defecto que cerró el hallazgo 2 de la ronda 1: sigue habiendo UNA sola
comprobación del piso, en un solo sitio, y las dos funciones que calculan entran por ella. Lo que se
separó es **a quién se le exige qué**, que es lo que el requisito distingue. Casos **N32** —visto
fallar con el piso quitado— y **P29** —visto fallar con el piso subido a 200— por la puerta del
cálculo, y **P30** de `tests/unit/no-reportado.test.ts` —visto fallar con el piso devuelto a la
puerta de texto— por la de texto.

**Y EL AÑO TAMBIÉN TIENE TECHO: cuatro dígitos** *(30/11/2026, hallazgo 3 —ALTO— de la misma
ronda)*. Al poner el piso se miró el borde de abajo y nadie preguntó por el de arriba, teniendo el
`\d{4}` delante. El tipo `date` llega mucho más alto que 9999 —`DATE '10000-01-01'` y
`DATE '32767-12-31'` son válidos y se serializan con cinco dígitos, medido contra PostgreSQL 17.6 el
30/11/2026—, y **hasta D-122 ningún CHECK lo impedía**: hoy sí lo impide, de modo que el rechazo del
código es defensa en profundidad y no el rechazo de un dato traíble *(ver la fila de D-122 en la
tabla de decisiones)*. Y es **peor** que el borde de abajo por una razón que el
hallazgo no nombra y sí mide el caso: **el orden textual se rompe**. `'10000-01-01' < '2026-01-01'`
es `true`, cuando el año 10000 es posterior; así que ampliar la forma a cinco dígitos daría una
respuesta **equivocada en silencio** en las siete comparaciones de texto, que es justo el defecto
que este módulo existe para evitar. Se rechaza, y **con mensaje propio**: antes caía en el error
genérico de forma, que le dice a quien lo lea que su dato está mal escrito cuando lo que pasa es que
no cabe en cuatro dígitos. Caso **N33**, con `9999-12-31` como control del borde que sí vale.

*Los dos bordes son un cambio de comportamiento observable, igual que el del calendario: con
`0000-02-29` la función pasó de devolver esa cadena a lanzar, y con `10000-01-01` cambió el mensaje
con que lanza.*

**Radio del fallo, declarado:** una sola asignación con una fecha imposible **detiene el cálculo de
todas**, y el consultor pierde el botón que tenía. Se acepta así porque es un dato que la base no
puede producir y porque seguir adelante sería decidir con un dato que no entendemos. Por lo mismo un
`fin` sin valor —una consulta que no pidió la columna— se rechaza en vez de leerse como «sin fecha de
fin». *El radio sigue siendo el riesgo aceptado **D-110**, y la corrección del calendario no lo
estrecha: lo que cambia es que ahora el cálculo se detiene también donde antes seguía con un dato
falso.*

Así cada motivo es el más informativo de los que aplican. Medido el 28/11/2026, con horario de 08:00
a 17:00 y días laborables de lunes a viernes:

| Situación de la asignación | Momento | Motivo que se muestra |
|---|---|---|
| Ya terminó (fin 20/11) | miércoles 13:00 | la asignación ya terminó |
| Ya terminó (fin 20/11) | miércoles 17:01 | la asignación ya terminó |
| Todavía no empieza (inicio 01/12) | miércoles 13:00 | todavía no empieza |
| Todavía no empieza (inicio 01/12) | miércoles 17:01 | todavía no empieza |
| Vigente | sábado 10:00 | hoy no es día laborable |
| Vigente | sábado 18:00 | **el horario de hoy ya terminó** (el orden decidido, no «no es día laborable») |

**Cómo se llegó a esta forma, en dos pasos el mismo día, porque el camino importa.** Al principio
`motivoDe` comprobaba en un orden propio y la misma pregunta tenía dos respuestas según si el
conflicto era dentro de una asignación o entre varias; estaba anotado como límite declarado con un
solo par nombrado. La revisión interna del paso 7 encontró **otro par sin nombrar que se alcanza
cada fin de semana después de la hora de fin** (la última fila de la tabla). Se alineó entonces todo
el orden —y al medirlo salió que una asignación **no vigente** pasaba a decir «el horario de hoy ya
terminó» todos los días después de las 17:00: cierto, pero diciendo menos—. De ahí los dos tramos,
que quitan el par alcanzable y conservan el mensaje bueno.

**Y un tercer paso, al día siguiente de ninguna hora: D-107.** Con los dos tramos puestos, la fila
de «Riesgos aceptados» declaraba que quedaba **un solo par discrepante y era inalcanzable**. La
tercera revisión interna del paso 7 lo midió y eran **seis, con cuatro alcanzables** sin tocar
ninguna asignación. Lo que estaba mal no era el código: era este requisito, que no decía qué aporta
al orden una asignación fuera de su vigencia. Con D-107 lo dice —**nada que no sea su propio
motivo**— y entonces no queda ningún par discrepante: la fila de riesgo se **retira**, y no se
cambia una línea de código.

Casos: **N16b** (las tres mitades, dentro de una asignación), **N17** y **N17b** (entre
asignaciones), **P24** (la última fila de la tabla de arriba, con sus parámetros) y **P25** (el
desempate para los dos motivos de vigencia).

**Corregido en los tickets v5 (30/11/2026).** La ficha de HU-06.2 en los tickets v4 decía «los
cinco motivos» y esta especificación fija **seis** (el sexto es «no tiene ninguna asignación», que
viene del recorte, con HU-02.3 diferido). La spec es la que rige (CLAUDE.md, sección 3), y la ficha
ya dice seis en `../../docs/trazabilidad/05-Tickets/Tickets-MVP-Controlador-de-Tiempo-20261130-v5.md`.
Los seis y su orden están además en la especificación de `no-reportados` desde D-115.

#### Scenario: ya avisó
- **DADO** un consultor con una asignación **vigente hoy** y su aviso de hoy
- **CUANDO** abre la aplicación
- **ENTONCES** no ve el botón, ve que ya avisó y la hora de su aviso

#### Scenario: avisó y después la asignación quedó fuera de vigencia
- **DADO** un consultor cuya única asignación tiene el aviso de hoy y **ya terminó**
- **CUANDO** abre la aplicación
- **ENTONCES** no ve el botón, ve que la asignación ya terminó y **no ve ninguna hora de aviso**

*Este escenario lo pide D-107:* la vigencia es condición previa, así que una asignación fuera de
vigencia da su propio motivo y no «ya avisó», y el aviso viaja solo con «ya avisó». Sin él, el
escenario de arriba quedaba falsificado por el cambio y ninguno cubría lo que el código hace
(quinta revisión interna del paso 7, 28/11/2026). Caso **N16b, mitad (b)**.

#### Scenario: cada motivo
- **DADO** un consultor cuya única asignación cae en uno de los otros cuatro motivos
- **CUANDO** abre la aplicación
- **ENTONCES** no ve el botón y ve ese motivo, y no otro

#### Scenario: sin ninguna asignación
- **DADO** un usuario con rol `consultor` y ninguna asignación
- **CUANDO** abre la aplicación
- **ENTONCES** no ve el botón y ve que no tiene ninguna asignación

#### Scenario: ya avisó en dos asignaciones
- **DADO** un consultor que hoy avisó en su asignación de las 08:00 y en la de las 14:00
- **CUANDO** abre la aplicación después de las 14:00
- **ENTONCES** ve que ya avisó, con el cliente y la hora del aviso de la de las 08:00, y siempre la misma

### Requirement: Cuál asignación toca

El sistema DEBE ofrecer el aviso de una sola asignación a la vez: de las pendientes, la que tiene el
inicio comprometido de hoy más temprano. La pantalla dice de qué cliente es.

Origen: HU-06.CA-9, D-40.

**Punto E-7 — riesgo aceptado en D-58, con lo que el sistema hace:** cuando las asignaciones de una
persona tienen clientes en días distintos, «la primera del día» no está definida por el backlog.
El sistema compara los inicios comprometidos como instantes, sin mirar la fecha local de cada uno,
y ante un empate toma la de identificador menor. El resultado es siempre el mismo para el mismo
instante; no se afirma que sea el que la persona espera en ese caso.

*Construido en HU-06.2 (27/11/2026):* el orden entre asignaciones es una sola función
(`masTemprana`, en `lib/aviso/regla.ts`), que vale igual para elegir la pendiente y para elegir de
qué asignación se muestra el motivo. El caso P18 de `tests/unit/aviso.test.ts` fija el punto E-7
con dos clientes en días distintos.

#### Scenario: dos asignaciones, ninguna avisada
- **DADO** un consultor con asignaciones que hoy empiezan a las 08:00 y a las 14:00
- **CUANDO** abre la aplicación a las 07:50
- **ENTONCES** el botón es el de la de las 08:00 y muestra su cliente

#### Scenario: la primera ya tiene aviso
- **DADO** el mismo consultor, con aviso en la de las 08:00
- **CUANDO** abre la aplicación
- **ENTONCES** el botón es el de la de las 14:00

### Requirement: Registrar el aviso

El sistema DEBE registrar el aviso de la asignación que toca cuando el consultor lo pide. **El
cálculo —qué toca, la fecha, la hora y la clasificación— ocurre en un solo lugar del código,
`lib/aviso/regla.ts`; la escritura ocurre en una sola operación de la base, que hace cumplir lo
que no es cálculo, en este orden** (D-124):

1. **El servidor toma un solo instante** al recibir la petición y con él calcula, con las piezas de
   `lib/aviso/regla.ts`, qué asignación toca y si es puntual o llegada tardía. Ese instante es «la
   hora en que el sistema recibe el toque» de HU-06.CA-2 y D-55, y no el reloj del teléfono. Como
   el cálculo y la escritura usan el mismo instante, una petición que lo toma a las 23:59:59 del
   martes queda en el martes aunque termine de escribirse el miércoles.
2. **La operación se llama con la sesión de la persona**, no con la credencial del sistema, y
   recibe la asignación, el día que la pantalla ofreció, ese instante, esa clasificación y el inicio
   comprometido con que se calculó (D-128). Deduce
   de la sesión quién es el consultor y cuál es su organización, y solo acepta una asignación que
   sea de ese consultor y de esa organización **mientras conserve el rol** (D-118). Así, aunque el
   código del servidor se equivocara de asignación, la base no escribe un aviso de otra persona ni
   de otra organización. Como esa operación es la única que inserta en la tabla, **exige ella misma
   las condiciones de la regla de la base** (especificación `acceso`, «Separación por organización
   en la base»): usuario activo y sesión vigente. Sin ellas no registra nada.
3. **Toma el candado de la asignación** con `FOR NO KEY UPDATE`, el mismo que toma la clasificación
   (especificación `no-reportados`): uno espera a que el otro termine. **Ya con el candado**
   comprueba lo que es dato y no cálculo: que no haya otro aviso de esa asignación y ese día, y que
   no exista un no reportado de esa asignación y ese día cuando la clasificación recibida dice
   «puntual». Son comprobaciones de existencia de fila, sin aritmética de fechas.

**La base no le cree a quien llama** (D-127, D-128). La operación está concedida a quien tiene
sesión, así que un consultor puede llamarla directamente, sin pasar por el servidor. Por eso, después
de comprobar quién es y antes de escribir, rechaza con mensaje propio lo que no cuadre:

- un instante a más de **cinco minutos** del reloj de la base, leído **al entrar la petición, antes
  del candado** (D-127) *(corregido el 01/12/2026 en `20261202013000_reloj_antes_del_candado`: se
  leía después de esperar el candado, y la espera contaba contra los cinco minutos; casos P7 y N4 de
  `tests/base/prueba-candados-concurrencia.py`)*;
- un día que no sea el que ese instante es en la zona del cliente (D-127);
- un inicio comprometido que, leído como hora local del cliente, no sea **exactamente** el día del
  aviso a la hora de inicio de la asignación (D-128);
- una clasificación distinta de la que dan ese inicio y el margen vigente de la organización, con la
  misma cuenta que `clasificar`: puntual hasta el vencimiento inclusive y, si no, los minutos
  completos desde el inicio (D-128). Si la organización no tiene margen vigente, **se detiene**: no
  supone uno. **El margen vigente se elige con la fecha de hoy de la organización** en el instante
  del toque —requisito «Parámetro vigente» de `no-reportados`, D-81—, no con el día del aviso, que es
  el del cliente: son dos fechas distintas a propósito, y difieren cuando la organización y el
  cliente están en zonas con fechas distintas. *(Corregido el 01/12/2026 en
  `20261202003000_margen_con_el_dia_de_la_organizacion`; la base lo elegía con el día del cliente.
  Casos P10, N24 y P11.)*

**De dónde saca el servidor el margen** (D-143, D-146). De `public.margen_vigente`, que se llama con
la sesión del consultor y con el **mismo instante** del punto 1. Devuelve un número, el margen vigente
de su organización, elegido con la fecha que ese instante es en la zona de la organización: la misma
elección que hace la operación de registro, así que las dos eligen el mismo margen **si nadie lo cambia
entre las dos llamadas** (D-151): son dos transacciones, y si cambia, la base puede rechazar el aviso sin
escribir nada. No lee ningún
reloj. Se detiene con mensaje propio si quien llama no es un consultor activo con su rol y su sesión
vigente, si el instante no está entre 0001-01-02 00:00Z, que entra, y 9999-12-31 00:00Z, que no entra
(D-153), o si no hay margen vigente: no supone uno. La tabla
`parametro` la sigue leyendo solo la dirección.

Las cuatro comprobaciones de la lista usan solo la dirección **no ambigua** de la conversión de zona —de instante a hora
local—, así que no tocan la discrepancia del motor que motivó D-124. **La base no decide la
clasificación: la verifica.** El único lugar que decide sigue siendo `lib/aviso/regla.ts`, y una
discrepancia entre los dos ya no pasa en silencio. Lo que esta verificación no distingue el día de
un cambio de hora está en «Riesgos aceptados».

**Decidido aquí: «la hora en que el sistema recibe el toque» es el instante que el servidor toma al
recibir la petición, antes del candado** (D-124). La diferencia con la escritura es lo que tarda en
llegar a la base y en conseguir el candado. Esa espera está acotada: el candado es por asignación,
y la clasificación lo suelta al terminar con esa asignación (especificación `no-reportados`, cada
asignación en su propia transacción), así que solo se espera lo que tarda clasificar una
asignación. No se mide ni se corrige. **Y no cuenta contra la tolerancia de cinco minutos** de la
lista de arriba: el reloj de la base se lee al entrar, antes del candado. *Corregido el 01/12/2026
(hallazgo 2 —ALTO— de la ronda 2 de Thibaut del tramo 8).*

⚠️ **Por la vía real la espera tiene un tope que llega antes: 8 segundos** (D-102, medido solo en
la base local). La petición entra por la API con el rol `authenticator`, que tiene
`statement_timeout` y `lock_timeout` de 8 s; el caso P9 de `tests/base/prueba-acceso-organizacion.py`
exige el `statement_timeout` —el `lock_timeout` viene de la configuración de Supabase y ninguna prueba
lo fija—. Como el tope de la sentencia empieza a contar antes que el de la espera, **el que corta es
el `statement_timeout`**: si el candado no se suelta, la base cancela la sentencia con `57014` a los
8 s de empezada —medido el 01/12/2026 en la base local, con los dos topes en 8 s sobre un
candado retenido; una medición anterior daba `55P03` porque usó solo `lock_timeout`, y así quedó en la cabecera de la
migración `20261202013000`, que no se reescribe—. La operación
no escribe nada y el servidor responde con su mensaje de error, no con una confirmación
(HU-06.CA-11). Si quien retenía el candado era otra petición de aviso, un reintento devuelve el aviso
que esa petición registró; si era una clasificación, el reintento se resuelve como una petición
nueva: registra el aviso o, si la clasificación creó el no reportado y el aviso sale puntual, recibe
`CT001` (D-133). Así, el escenario «dos peticiones a la vez» se cumple mientras la espera no pase de 8 s,
y esa excepción está escrita en él y en «Riesgos aceptados» (D-140);
la clasificación y las otras peticiones de aviso entran también por la API y tienen el mismo tope, así
que retener el candado más tiempo pide algo de fuera de ella —una migración o una carga— o una cola
de esperas (deducido de la configuración, sin ejecutar; corregido el 02/12/2026, revisión interna de
las correcciones de la ronda 3, M1: decía que bastaba una clasificación lenta). Los casos P7 y N4 de `tests/base/prueba-candados-concurrencia.py` corren
como el dueño de la base, **sin** esos topes: prueban que la espera no cuenta contra la tolerancia,
no el camino de la API. *Precisado el 01/12/2026 (revisión interna de las correcciones de la ronda
2, ALTO-1): esta sección decía que la petición que esperó «llega igual a devolver el aviso», y por la
API eso no se cumple pasados 8 s.*

*Corregido el 01/12/2026 por D-124; antes decía que ese instante era el de la operación **ya con el
candado**, y daba como razón que tomarlo antes «dejaría pasar un aviso puntual junto a un no
reportado, que HU-07.CA-20 no admite».* **El riesgo que esa frase nombraba es real y sigue
cubierto, por otra vía:** lo cubre ahora la comprobación de dato del paso 3 —ya con el candado, la
operación rechaza el registro si la clasificación recibida dice «puntual» y existe un no reportado
de esa asignación y ese día—, no el momento en que se toma el instante. Lo que cambió es **dónde
vive el cálculo**, no la garantía. El motivo del cambio está medido: `AT TIME ZONE` resuelve el
cambio de hora al contrario de lo que decide esta especificación, en los dos casos y en las dos
direcciones (PostgreSQL 17.6, 01/12/2026), así que calcular aquí en la base haría discrepar la base
de la pantalla hasta en una hora el día de un cambio de hora.

Con este orden no queda nunca un aviso puntual junto a un no reportado del mismo día, y son los dos
resultados que admite HU-07.CA-20:

- Si **la clasificación tomó primero el candado** y creó el no reportado, al aviso le toca esperar.
  Al entrar, una de dos: su clasificación ya era «llegada tardía» y se registra como tal —primer
  resultado de HU-07.CA-20—, o decía «puntual», y entonces la operación la rechaza con mensaje
  propio y la pantalla vuelve a pedir; el servidor recalcula con un instante nuevo, que ya cae
  después del vencimiento, y registra la llegada tardía. **Con una excepción declarada (D-133):** si
  después de creado el no reportado cambió un dato con que se clasifica —el margen subió a mitad
  del día del cliente, la hora de inicio se movió más tarde o cambió la zona del cliente—, el
  instante nuevo puede seguir dentro del margen, y el reintento vuelve a recibir el rechazo hasta que
  vence; está en «Riesgos aceptados». *(Añadido el 01/12/2026, hallazgo 1 —ALTO— de la ronda 2 de Thibaut del tramo 8.)*
- Si **el aviso fue primero**, la clasificación lo encuentra al tomar el candado y no reporta —
  segundo resultado.

**La prueba de concurrencia que lo demostraría no se escribe en esta entrega:** es un riesgo
aceptado (especificación `no-reportados`, «Riesgos aceptados»). Lo que sí se prueba aquí, sin
concurrencia, es el rechazo: con un no reportado ya puesto, una petición cuya clasificación dice
«puntual» no registra nada y responde que hay que volver a pedir.

**La petición lleva dos datos: la asignación y el día de la asignación que la pantalla le
ofreció.** No dice de quién es, ni la hora, ni proyecto, actividad o descripción; si algo de eso
viniera, se ignora. Quién es lo dice la sesión. Con lo nombrado el sistema hace una de siete
cosas *(eran seis hasta el 01/12/2026; D-124 añade la última, y por eso el sujeto de esta frase ya
no es «el servidor» sino «el sistema»: seis las decide él y la séptima la base)*:

- Es del consultor y **ya tiene aviso ese día:** devuelve ese aviso y no crea nada.
- Es del consultor, **el día nombrado ya no es el día de la asignación** y no tiene aviso ese día:
  no crea nada y responde que la pantalla quedó vieja y hay que volver a abrirla.
- Es del consultor y **es la que toca** en ese instante, el día nombrado: registra el aviso.
- Es del consultor, está pendiente y **no es la que toca:** no crea nada y responde cuál toca.
- Es del consultor, el día nombrado es el de hoy, no tiene aviso y **no está pendiente** (no es
  laborable, no está vigente o su horario terminó): no crea nada y responde su motivo y, si otra
  asignación está pendiente, cuál toca.
- **No es suya** o no existe: responde igual que si no existiera.
- Es del consultor, **es la que toca y su clasificación dice «puntual», pero la clasificación ya
  creó el no reportado de ese día** mientras la petición esperaba el candado: no crea nada y
  responde que hay que volver a pedir. Es el único de los siete que lo decide la base y no el
  servidor, porque solo con el candado se sabe (D-124).

Nombrar la asignación y el día no deja elegir: solo se registra la que toca, y solo el día en
curso. Sirve para que una petición repetida —un reintento del navegador que no recibió la
respuesta— devuelva el aviso ya hecho en vez de registrar la asignación siguiente o el día
siguiente.

El aviso lo escribe esa operación de la base, después de aplicar la regla. Ninguna persona puede
insertarlo directamente en la tabla (especificación `acceso`), **y tampoco la credencial del
sistema**, que se salta las reglas pero no tiene el permiso de insertar (Datos): así no hay forma de
avisar por otra asignación, por otra persona o con otra hora, ni de que un defecto en la ejecución
recurrente o en los datos de arranque cree un aviso que evite un no reportado. **Los datos de
arranque no traen avisos:** los avisos nacen usando la aplicación.

Origen: HU-06.CA-2, HU-06.CA-10, HU-02.CA-8, RF-4, RF-7, D-55.

#### Scenario: aviso aceptado
- **DADO** un consultor con una asignación pendiente
- **CUANDO** pide registrar el aviso
- **ENTONCES** queda un aviso con el instante que tomó el servidor al recibir la petición, y la respuesta trae esa hora

#### Scenario: la hora del teléfono no cuenta
- **CUANDO** la petición incluye una hora distinta
- **ENTONCES** el aviso queda con el instante que tomó el servidor al recibir la petición

#### Scenario: la base no cree el instante ni el día que le mandan
- **DADO** un consultor con una asignación pendiente
- **CUANDO** llama a la operación de registro directamente, sin pasar por el servidor, con un instante a más de cinco minutos del reloj de la base, o con el día de mañana
- **ENTONCES** la base no crea ningún aviso y responde con su mensaje (D-127)

#### Scenario: la base no cree la clasificación que le mandan
- **DADO** un consultor cuyo margen ya venció
- **CUANDO** llama a la operación de registro directamente diciendo «puntual», o con menos minutos de retraso de los que lleva, o con un inicio comprometido que no es el de su asignación
- **ENTONCES** la base no crea ningún aviso y responde con su mensaje (D-128)

#### Scenario: el margen que recibe el servidor es el de la organización en el instante del toque
- **DADO** una organización en `America/Panama` con margen 60 vigente y otro de 45 con `vigente_desde` 15/06/2030
- **CUANDO** un consultor suyo pide el margen con un instante anterior a la medianoche de Panamá del 15/06/2030, aunque en UTC ya sea día 15
- **ENTONCES** recibe 60; y con el instante exacto de esa medianoche, 45

#### Scenario: quién no recibe el margen
- **CUANDO** lo pide quien no es consultor activo con su rol y su sesión vigente
- **ENTONCES** la base responde con su mensaje y no entrega ningún número; y sin sesión, o con la credencial del sistema, no tiene el privilegio

#### Scenario: el margen que comprueba la base es el de la fecha de la organización
- **DADO** una organización que está en otra fecha que el cliente de la asignación, con un margen de 60 desde su fecha de hoy y otro de 30 desde el día del cliente, y un consultor que llega 45 minutos después de su inicio comprometido
- **CUANDO** el aviso llega como «puntual»
- **ENTONCES** la base lo registra, porque rige el margen de 60 (D-81, D-128); y si llega con 45 minutos de retraso, la base no crea ningún aviso y responde con su mensaje

#### Scenario: la base no acepta una asignación ajena aunque el servidor la pida
- **DADO** un consultor de la organización A y una asignación pendiente de la organización B
- **CUANDO** la operación de registro de la base se llama con la sesión de ese consultor y nombra la asignación de B
- **ENTONCES** la base no crea ningún aviso y responde igual que si la asignación no existiera

#### Scenario: la base no acepta la asignación de un compañero aunque el servidor la pida
- **DADO** dos consultores de la misma organización, cada uno con su asignación pendiente
- **CUANDO** la operación de registro de la base se llama con la sesión del primero y nombra la asignación del segundo
- **ENTONCES** la base no crea ningún aviso y responde igual que si la asignación no existiera

#### Scenario: la base no registra sin usuario activo y sesión vigente
- **DADO** un consultor con asignación pendiente cuyo usuario está desactivado, o cuya sesión está cerrada o pasó de `sesion_dias` días, y que conserva un pase que todavía no expira
- **CUANDO** la operación de registro de la base se llama con ese pase
- **ENTONCES** la base no crea ningún aviso

#### Scenario: la credencial del sistema no inserta un aviso
- **CUANDO** la credencial del sistema intenta insertar un aviso directamente en la tabla, para cualquier asignación
- **ENTONCES** la base lo rechaza por falta de permiso y no queda ningún aviso

#### Scenario: la petición nombra otra asignación
- **DADO** un consultor con asignaciones pendientes que hoy empiezan a las 08:00 y a las 14:00
- **CUANDO** a las 07:50 su petición nombra la de las 14:00
- **ENTONCES** no se crea ningún aviso y la respuesta dice que toca la de las 08:00

#### Scenario: reintento con dos asignaciones
- **DADO** el mismo consultor, cuyo aviso de la de las 08:00 quedó registrado sin que su navegador recibiera la respuesta
- **CUANDO** el navegador repite la petición, que nombra la de las 08:00
- **ENTONCES** recibe el aviso ya registrado, y la de las 14:00 sigue sin aviso

#### Scenario: reintento después de la medianoche del cliente
- **DADO** una asignación de lunes a viernes cuyo aviso del martes quedó registrado a las 23:59 sin que el navegador recibiera la respuesta
- **CUANDO** el navegador repite la petición a las 00:01 del miércoles, nombrando la asignación y el martes
- **ENTONCES** recibe el aviso del martes y no se crea ningún aviso del miércoles

#### Scenario: la petición cruza la medianoche mientras se procesa
- **DADO** una asignación de lunes a viernes sin aviso el martes
- **CUANDO** el servidor toma su instante a las 23:59:59 del martes y la operación de registro termina de escribir a las 00:00:01 del miércoles
- **ENTONCES** queda un aviso con fecha del martes y hora de las 23:59:59, y el miércoles sigue sin aviso

#### Scenario: nombra una asignación propia que hoy no está pendiente
- **DADO** un consultor con una asignación de lunes a viernes y otra de sábado, pendiente hoy sábado
- **CUANDO** su petición nombra la de lunes a viernes y el día de hoy
- **ENTONCES** no se crea ningún aviso y la respuesta dice que hoy no es día laborable de esa asignación y que toca la de sábado

#### Scenario: la fecha del aviso es la del cliente
- **DADO** un cliente en una zona donde son las 23:50 del martes, mientras en la base ya es miércoles
- **CUANDO** se registra el aviso
- **ENTONCES** su `fecha` es la del martes

#### Scenario: no hay asignación pendiente
- **DADO** un consultor cuyo horario de hoy ya terminó
- **CUANDO** pide registrar el aviso
- **ENTONCES** no se crea nada y la respuesta dice el motivo

### Requirement: Un aviso por asignación y día

El sistema DEBE garantizar en la base que hay como máximo un aviso por asignación y día. Si la
petición se repite, no se crea otro: se devuelve el que existe, con su hora original. **Excepción
declarada (D-140):** la petición que pasa el tope de 8 segundos de la API esperando el candado
recibe un error; está en el escenario «dos peticiones a la vez» y en «Riesgos aceptados».

Origen: HU-06.CA-3, RF-5.

#### Scenario: toque repetido
- **DADO** un consultor que ya avisó hoy a las 07:58
- **CUANDO** la petición de aviso llega otra vez
- **ENTONCES** la respuesta trae el aviso de las 07:58 y la base sigue con un solo aviso

#### Scenario: dos peticiones a la vez
- **CUANDO** llegan dos peticiones de aviso de la misma asignación al mismo tiempo
- **ENTONCES** queda un solo aviso y las dos respuestas traen la misma hora
- **SALVO** que una de las dos, o las dos, pasen el tope de 8 segundos de la API esperando el candado (D-140): cada una que lo pasa recibe un error y no escribe nada, y queda un aviso o ninguno, nunca dos; puede reintentar («Registrar el aviso»)

### Requirement: Puntual o llegada tardía

El sistema DEBE clasificar el aviso al registrarlo, con la hora del aviso (el instante que toma el
servidor al recibir la petición, requisito «Registrar el aviso»; la base lo recomprueba, D-128). Es puntual si esa hora llega hasta el instante del vencimiento del margen,
incluido ese instante; después es llegada tardía y guarda los minutos de
retraso, contados desde el inicio comprometido y sin fracción. El aviso tardío se acepta igual.

Origen: HU-06.CA-5, HU-06.CA-6, RF-9, RF-13, D-68. Desde dónde se cuentan los minutos: HU-07.CA-2.

*Construido en HU-06.2 (27/11/2026):* `clasificar`, en `lib/aviso/regla.ts`. El instante del
vencimiento cuenta como puntual, y los minutos se truncan, no se redondean: un aviso a los 60
minutos y 59 segundos guarda 60. Lo fija el caso N20 de `tests/unit/aviso.test.ts`. Quién la llama
al registrar el aviso, y con qué hora, es de HU-06.3.

**Toma un solo instante, y es el del aviso.** El día de la asignación y su inicio comprometido
salen de `recibidoEn`. La primera versión recibía además el instante actual y derivaba el día de
ese segundo valor: con el aviso y la clasificación en días distintos del cliente —un aviso de las
23:59 clasificado a las 00:01— el aviso se comparaba contra el inicio del día siguiente y un
retraso de dieciséis horas salía puntual. El parámetro sobraba y se quitó, que es lo que este
requisito y «Registrar el aviso» piden. Lo fija el caso **N22** (revisión del tramo 5, ronda 1).

#### Scenario: en el instante exacto
- **DADO** inicio a las 08:00 y margen de 60 minutos
- **CUANDO** el aviso se recibe a las 09:00:00
- **ENTONCES** es puntual

#### Scenario: un segundo después
- **CUANDO** el aviso se recibe a las 09:00:01
- **ENTONCES** es llegada tardía, con 60 minutos de retraso

#### Scenario: temprano
- **CUANDO** el aviso se recibe a las 07:10
- **ENTONCES** es puntual

### Requirement: El aviso después de haber sido reportado

El sistema DEBE aceptar el aviso de quien ya salió hoy en el reporte de no reportados, mientras su
horario de hoy no haya terminado. Queda como llegada tardía y el registro del reporte no se borra
ni cambia.

Origen: HU-06.CA-7, HU-07.CA-14, RF-13.

**Excepción declarada (D-133):** el día en que el margen de la organización sube a mitad del día
del cliente —o en que la hora de inicio de la asignación se mueve más tarde, o cambia la zona del
cliente—, el aviso puede salir «puntual» con el dato nuevo después de haber sido reportado con el
viejo, y la operación lo rechaza hasta que vence el margen; si el horario termina antes, ese día no
se registra. Hoy no se alcanza —ninguna identidad del sistema en servicio puede cambiar esos datos, y
no hay ningún margen con fecha futura que entre solo (medido el 01/12/2026)— y afecta solo el día del
cambio. Está en «Riesgos aceptados». *Corregido el 02/12/2026 (hallazgo 4 —MEDIO— de la ronda 3 de
Thibaut sobre el tramo 8): daba como razón que HU-11 no existe, y un margen futuro no la necesita.*

#### Scenario: reportado y después avisa
- **DADO** un consultor reportado hoy a las 09:05
- **CUANDO** avisa a las 09:40
- **ENTONCES** queda su aviso como llegada tardía con 100 minutos, y su fila de no reportado sigue igual

#### Scenario: reportado y ya terminó su horario
- **DADO** un consultor reportado hoy, con fin de horario a las 17:00
- **CUANDO** pide registrar el aviso a las 17:30
- **ENTONCES** no se crea ningún aviso: queda como no reportado ese día

### Requirement: El aviso no se edita ni se quita

El sistema DEBE impedir que un aviso se edite o se quite, por cualquier persona y por cualquier
vía. No existe operación para hacerlo y la base rechaza el intento.

Origen: HU-06.CA-13, D-49.

#### Scenario: intento directo en la base
- **CUANDO** un usuario de cualquier rol, o la credencial del sistema, intenta editar o quitar un aviso
- **ENTONCES** la base lo rechaza y el aviso queda igual

#### Scenario: no hay operación para hacerlo
- **CUANDO** el consultor dueño del aviso llama al sistema pidiendo cambiar su hora o quitarlo
- **ENTONCES** la petición responde como una operación que no existe y el aviso queda igual

### Requirement: Pantalla del consultor

El sistema DEBE mostrar al consultor, al abrir la aplicación:

- Con asignación pendiente: un único botón con el texto «Inicio de Actividades», igual para toda
  modalidad, y el cliente al que corresponde.
- Tras avisar: la confirmación con la hora del aviso, en la zona horaria del cliente.
- Sin asignación pendiente: el motivo.
- Si el aviso no llegó a registrarse: que no quedó registrado, y la forma de reintentar. Nunca una
  confirmación de un aviso que no existe: la confirmación se muestra solo con la respuesta del
  servidor.
- Nunca un mensaje que diga que fue reportado.

Origen: HU-06.CA-1, CA-2, CA-9, CA-11, CA-12, CA-14, CA-15; D-31, D-62.

De HU-06.CA-14 esta especificación fija solo que avisar no pide nada más que un toque. Que tome
menos de 5 segundos **desde que la persona abre la aplicación hasta que ve la confirmación**, con
sesión vigente —la medida que pide el criterio, no solo el toque—, se comprueba por observación en
local (H-4, D-147). La espera del candado (requisito «Registrar el aviso») entra en esa medida, y
el tope que la corta por la API, 8 s, es mayor que los 5 de la medida: no la garantiza. La
observación de H-4 incluye la espera de esa vez, y no garantiza las demás. *Corregido el 01/12/2026
(hallazgo 3 —MEDIO— de la ronda 3 de Thibaut sobre el tramo 8): decía que la espera «no tiene tope
propio», y «Registrar el aviso» ya declaraba el de 8 s.* **Desde D-145 y D-147 (02/12/2026) esa
observación se hace en local y se dice así:** no mide la red ni el servicio gestionado.

*Construido en HU-06.4 (02/12/2026):* la página `app/(dentro)/inicio/page.tsx`, su acción
`app/(dentro)/inicio/acciones.ts`, y lo que deciden, en `lib/aviso/pantalla.ts` y
`lib/aviso/avisar.ts`. Pruebas: `tests/unit/pantalla-del-consultor.test.ts` (20 casos),
`tests/unit/aviso-accion.test.ts` (7) y los casos C1 y C2 de `tests/integration/separacion.test.ts`.
Quien no tiene el rol de consultor ve solo que su sesión está abierta. **Límites declarados:** sin
JavaScript en el navegador el botón no envía nada; y si se pierde la respuesta de un aviso que sí
quedó, la persona ve que no quedó registrado hasta que reintenta, y el reintento devuelve ese aviso.

#### Scenario: botón
- **DADO** un consultor con asignación pendiente
- **CUANDO** abre la aplicación
- **ENTONCES** ve un solo botón «Inicio de Actividades» y el nombre del cliente

#### Scenario: falla al registrar
- **CUANDO** toca el botón y la petición falla o no hay conexión
- **ENTONCES** ve que el aviso no quedó registrado y puede reintentar; no ve ninguna hora de confirmación

#### Scenario: la hora es la del cliente
- **DADO** un cliente en una zona horaria distinta de la del teléfono
- **CUANDO** el consultor ve la confirmación
- **ENTONCES** la hora está en la zona del cliente

#### Scenario: reportado hoy
- **DADO** un consultor que hoy salió en el reporte y sigue sin avisar
- **CUANDO** abre la aplicación
- **ENTONCES** ve exactamente lo mismo que un consultor con el aviso pendiente y sin reportar

## Riesgos aceptados

| Riesgo | Decisión | Qué lo cubre mientras tanto |
|---|---|---|
| «La primera asignación del día» con clientes en días distintos (E-7) | D-58 | La regla de arriba da siempre el mismo resultado; los datos de arranque tienen todos los clientes en la misma zona |
| Los datos de arranque no prueban lo que pasa cerca de la medianoche con zonas distintas | D-48, D-58 | Los escenarios de esta especificación que nombran zonas se prueban con reloj controlado en pruebas unitarias |
| Con el cambio de hora, un horario que cae entero en la hora que no existe (por ejemplo, de 02:30 a 02:45 en un salto de 02:00 a 03:00) queda con inicio y fin en el mismo instante. Tampoco hay escenarios para la hora que se repite ni para un fin que no existe | D-85 | Panamá, Lima y Bogotá no tienen horario de verano (comprobado el 19/11/2026), y los clientes de los datos de arranque están en una sola zona |
| **La conversión de hora de pared a instante no tiene barrera: solo la convención de que vive en un sitio.** `instanteDe` es privada y hoy nadie fuera de este módulo convierte, pero nada lo impide: un ticket futuro puede escribir su propia conversión y volver a tener los tres defectos que esta regla ya tuvo (la segunda ocurrencia en vez de la primera, la ventana de sondeo corta en zonas a UTC+12, y clasificar con dos instantes distintos). La Dirección propuso rediseñar el modelo de husos —cálculo en GMT, huso del cliente solo para presentación— y **se decidió no hacerlo en esta entrega** | D-106 (28/11/2026) | Que la regla sea **el único lugar del código** que decide día, inicio, fin y clasificación, que `instanteDe` no se exporte, y qué cubren exactamente las **66** pruebas unitarias de `tests/unit/aviso.test.ts`, dicho sin generalizar *(decía 58, que era el tamaño de la suite dos rondas atrás; la cifra vieja estaba precisamente en la celda que declara qué cobertura existe — hallazgo 5 —MEDIO— de la ronda 3 de Thibaut, 30/11/2026)*: **la hora repetida** en zonas de desfase negativo (Santiago, P6), positivo (Madrid, P6b) y ≥ +12 (Auckland, P6c), y **la hora que no existe solo en Madrid** (P5) — de las dos caras del cambio de hora, solo Madrid tiene las dos, y no hay ningún caso de hora inexistente en desfase negativo ni en ≥ +12. El código sí está bien en las dos caras (barrido de 10.200 casos en 16 zonas, 0 diferencias), pero ese barrido **no está en el repositorio ni en la integración continua**: es lo que esta misma fila pone como característica futura, así que la mitigación no puede apoyarse en él. Decía «las dos caras … en Santiago, Madrid y Auckland», que era falso para dos de las tres zonas (revisión interna del paso 7, 28/11/2026). Para versiones futuras (D-48): un tipo que no se pueda construir fuera de la regla, y un barrido por fuerza bruta contra el motor de zonas en la integración continua, no un caso por zona. **Por qué el huso del cliente no puede salir del cálculo:** «las 08:00 de cada día laborable» es una hora de pared, no un instante, y un cliente con horario de verano no tiene un único instante GMT que la represente todo el año; además una jornada local cruza dos días GMT en las zonas lejanas, y «un aviso por día» se cuenta por el día del cliente |
| ~~**Cuando una MISMA asignación tiene el aviso de hoy Y ADEMÁS quedó fuera de vigencia** se muestra «la asignación ya terminó», no «ya avisó», que es lo que el orden decidido diría. Es el único par en que los dos tramos discrepan~~ | ~~**Riesgo aceptado** (28/11/2026)~~ → **RETIRADO: ya no es un riesgo** (D-107, 28/11/2026) | **No había riesgo que aceptar: había un párrafo sin terminar de escribir.** Esta fila nació de leer el orden de «Motivo cuando no hay botón» como si una asignación aportara al orden todas las condiciones que cumple. Con D-107 el requisito dice lo que siempre hizo el código —cada asignación da **un solo motivo**, el suyo, y el orden elige entre los motivos dados—, así que una asignación fuera de su vigencia no «tiene» aviso de hoy que competir: **no queda ningún par discrepante, ni este ni ninguno.** *Historia, que se conserva porque explica dos días de trabajo: el 28/11 el límite nombraba este par; la segunda revisión interna encontró otro que se alcanzaba cada fin de semana; se alineó el orden, lo que creó un problema diario; los dos tramos lo quitaron y esta fila quedó con el par que se creía inalcanzable; y la tercera revisión interna midió que los pares eran **seis, cuatro alcanzables**, lo que destapó que el defecto no estaba en el código sino en el requisito. La mitigación que esta fila declaraba («solo escriben los datos de arranque») era además falsa: no hay datos de arranque todavía.* El caso **N16b**, mitad (b), se conserva y ahora fija el diseño, no un límite |
| **El radio del fallo de una fecha imposible es TODA la pantalla, no la asignación que la trae.** Las tres fechas que se comparan como texto —el inicio, el fin y la fecha del aviso— se comprueban antes de compararlas, y si una no tiene la forma AAAA-MM-DD el cálculo **se detiene**: `cualToca` no devuelve nada y el consultor no ve ni su botón ni un motivo, sino un error. Una sola asignación mal escrita deja sin pantalla a quien tenga otras diez bien escritas | **D-110** (28/11/2026) — **riesgo aceptado y cerrado para esta entrega.** La aceptación tiene límite declarado: vale para este entregable, **no para un producto final**, donde la Dirección no admite cálculos de calendario con riesgo y exige funciones deterministas, con el motor de base de datos si la exactitud lo pide (principio del 28/11/2026; entra al PRD v9 por D-99) | Las fechas vienen de columnas `date` de la base, que no admite una fecha **imposible**: para traer un 31 de febrero hay que entrar por otra vía. *Lo que sí admitía era un **año fuera de los cuatro dígitos**, y por ahí este radio se alcanzaba con un dato traíble: `DATE '10000-01-01'` es válido, pasa `isfinite` y hasta el 30/11/2026 ningún CHECK acotaba el año. **Cerrado por D-122** (30/11/2026): un CHECK de rango `0001-01-01..9999-12-31` en las cinco columnas `date` del esquema, así que ese dato ya no se puede traer y el rechazo del código quedó como defensa en profundidad. **Y por el PISO del año este radio ya NO se alcanza**, que es lo que corrige el hallazgo 2 —ALTO— de la ronda 3 y lo que esta celda afirmaba al revés: el piso de 0100 dejó de estar en la puerta común y vive en `diaParaCalculo`, la de las dos funciones que calculan con `Date.UTC`, así que las **tres comparaciones de texto de esta fila** ya no lo exigen —un año 0099 las atraviesa, y D-122 lo mantiene producible a propósito por el requisito «Parámetro vigente»—. El radio que esta decisión sigue aceptando es el de una fecha **imposible** y el de un año bajo **en las dos funciones que calculan**, no en las que comparan texto.* El radio está declarado en el comentario de `diaBienEscrito`, y lo fijan los casos **N23**, **N24**, **N25**, **N26** y **P27** de `tests/unit/aviso.test.ts` —P27 fija además que el fin sin valor **no** pasa por esa comprobación—. Y el **relleno de ceros es obligatorio, no convención**: el orden de texto solo es cronológico con los ceros puestos —`"2026-11-25" > "2026-9-30"` es **falso**, porque `'1' < '9'`— así que `FECHA_VALIDA` exige `0#` en mes y día, y lo fijan **N23** (un fin sin relleno no pasa por activo) con **P23** como control. **La «holgura conocida» que esta fila declaraba está CERRADA, y su razón era falsa** *(30/11/2026, hallazgo 2 —ALTO— de la ronda 1 de Thibaut sobre el tramo 7)*. Aquí decía que la comprobación era de **forma** y no de **calendario** —cierto entonces— y que no hacía daño «porque al inicio y al fin solo se les compara el orden, y el día de la semana se calcula únicamente sobre `hoy`, que lo construye el propio módulo desde `Intl` y siempre es un día real». **Las dos mitades de esa razón eran falsas:** `esDiaLaborable` recibe el día **de quien la llama**, no `hoy`, y `no-reportados` la llama con el día de la asignación; y la comparación de texto, con `2026-02-28` y `2026-02-31` el 1 de marzo, hace **ganar a la fecha que no existe**. Hoy el calendario se comprueba con aritmética —días por mes y regla bisiesta, sin `Date`, que repara en silencio— y las dos entradas que usan `Date.UTC` pasan antes por **`diaParaCalculo`** —que es `diaBienEscrito` más el piso del año, y lo era ya cuando esta frase se escribió nombrando solo la primera (hallazgo 2 —ALTO— de la ronda 3)—: casos **P28, N29, N30 y N31** aquí y **N22** en `tests/unit/no-reportado.test.ts`. *Lo que esta fila sigue aceptando es solo el **radio**, que es lo que D-110 decidió; la holgura del calendario no era parte de esa decisión, era un hueco con una justificación equivocada.* Para versiones futuras (D-48), la salida de fondo es **una sola**: un tipo de fecha que no se pueda construir con un valor imposible —`Temporal.PlainDate`, que comprueba el calendario y no la forma, con `compare` para el orden y `until` para la diferencia—, parseado en la frontera donde se leen los datos, de modo que la regla no vea texto nunca; es la misma pieza que pide la fila de arriba para las horas. Hoy no se puede: **Node `v26.5.0` no trae `Temporal`** (`typeof Temporal === "undefined"`, comprobado contra el motor el 28/11/2026), así que exigiría un *polyfill* en servidor y navegador; **el límite se vuelve a leer cuando cambie la versión de Node, no por fecha** (paso 8 del control G6). Aislar el fallo por asignación se consideró y se descartó en D-110 |
| **El día de un cambio de hora, la recomprobación del inicio comprometido no distingue lo que esta especificación decide** (D-128). La base comprueba el inicio por ida y vuelta con la dirección no ambigua —de instante a hora local—, y esa dirección pierde información justo ahí: **la hora que no existe** —una asignación que empieza a las 02:30 el día que el reloj salta de 02:00 a 03:00— no la tiene ningún instante, así que la base **rechaza un aviso legítimo** de esa asignación ese día; y **la hora repetida** la tienen dos instantes, así que la base **acepta cualquiera de los dos**, y quien llama directamente podría mandar el segundo —una hora más tarde que el que decide la regla— y declararse una hora menos tarde. Medido contra el motor el 01/12/2026 (PostgreSQL 17.6): en Madrid, `00:30Z` y `01:30Z` del 25/10 dan las dos `02:30` local; el 29/03, `00:59:59Z` da `01:59:59` y `01:00Z` da `03:00`, y ningún instante da `02:30` | **D-128** (01/12/2026) | Las zonas de los clientes de esta entrega no tienen cambio de hora: Panamá, Lima y Bogotá, comprobado el 19/11/2026 (fila de D-85, arriba). El radio del rechazo es **los avisos de esa asignación ese día**, con mensaje propio, no la pantalla. Para versiones futuras (D-48): que la base reciba también la hora de pared que la regla resolvió y compruebe la resolución que decide esta especificación —la primera ocurrencia de la hora repetida, y para la que no existe el instante en que termina el salto, `03:00` en el ejemplo (D-124)— con su caso en el motor real, o que la recomprobación entre en el barrido por fuerza bruta de la fila de D-106 |
| **Si la organización no tiene margen vigente, ningún aviso suyo se registra** (D-128). La operación necesita el margen para comprobar la clasificación y, si no lo hay, **se detiene** en vez de suponer uno: suponerlo sería decidir la clasificación con un dato que no tenemos | **D-128** (01/12/2026) | `organizacion_parametros_de_arranque` siembra `margen_minutos` al crear cada organización, con vigencia desde ese día. El radio es **las peticiones de aviso de esa organización** hasta que el parámetro exista, con mensaje propio; no las de otras organizaciones. Lo fija el caso **N20** de `tests/base/prueba-registro-de-aviso.py`, visto en rojo contra la función sin la detención. Para versiones futuras (D-48): que la falta de margen se detecte al crear o al cambiar parámetros, no en el primer aviso del día |
| **Quien llama directamente a la operación puede mover el instante del toque hasta cinco minutos** (D-127). La tolerancia con el reloj de la base es simétrica, y la clasificación que la base comprueba es coherente con el instante declarado, así que no la detiene. **Hacia atrás:** un consultor que llama sin pasar por el servidor puede declarar su toque hasta cinco minutos antes del real y quedar **puntual hasta cinco minutos después del vencimiento**. **Hacia adelante:** puede declararlo hasta cinco minutos después; casi siempre eso solo lo perjudica a él, **salvo cerca de la medianoche de su cliente**: a las 23:56 puede declarar las 00:01, con el día y el inicio de mañana, y dejar registrado el aviso de mañana **hasta cinco minutos antes de que empiece ese día**, contra «se puede avisar desde que empieza el día de la asignación» | **D-127** (01/12/2026) | La ventana es de cinco minutos, y solo para quien llama por fuera de la pantalla, con su propia sesión y sobre su propia asignación. **Cuánto pesa depende del margen, que es configurable** (el arranque siembra 60; el modelo solo exige que sea mayor que 0): sobre 60 es un 8,3 % *(decía «un doce por ciento»; corregido el 02/12/2026)*; sobre un margen de 5, la tolerancia lo duplica. El ataque que D-127 cierra movía el instante tres horas, y el del día entero, veinticuatro: lo fijan **N15** (pasado) y **N23** (un instante de mañana con el día, el inicio y la clasificación de mañana, visto en rojo contra el mutante que ensancha mil veces la mitad de arriba), revisión interna de las correcciones del tramo 8, MEDIO-2. **Que la ventana sea de cinco minutos y no otra** lo fijan **P12, P13, N25 y N26** de `tests/base/prueba-registro-de-aviso.py` —a 4 min 30 s se acepta y a 5 min 30 s se detiene, a cada lado—, vistos en rojo contra la tolerancia ensanchada a 10 y estrechada a 4 (hallazgo 4 —MEDIO— de la ronda 2 de Thibaut del tramo 8); la fijan con 30 s de holgura, no al segundo. Para versiones futuras (D-48): una tolerancia **asimétrica**, más estrecha hacia adelante. **Es una hipótesis, no un hecho:** el instante del servidor va detrás del de la base solo si los dos relojes están sincronizados, y son máquinas distintas (D-127); con un desfase el servidor puede ir delante, y una ventana de segundos rechazaría avisos legítimos. Antes de decidirla hay que medir el desfase al desplegar, fuera de esta entrega (D-145). **Decidido en D-139 (01/12/2026):** en esta entrega sigue simétrica, ±5 minutos, y la asimétrica queda para versiones futuras, con el desfase medido al desplegar (venía de la revisión interna de las correcciones del tramo 8, MEDIO-2 y MEDIO-4) |
| **La operación de registro corre como `postgres`, que salta las reglas de la base, y no como el rol propio y no conectable que pedía el punto 39 de D-88.** Si una comprobación de la operación falta o está mal, nada detrás de ella lo detiene: dentro de la función las reglas por organización no se aplican | **D-131** (01/12/2026) | La operación recomprueba ella misma identidad, rol y organización (D-118), el instante y el día (D-127), el inicio comprometido y la clasificación (D-128), y cada comprobación tiene su caso visto en rojo en `tests/base/prueba-registro-de-aviso.py`. Fuera de la operación nadie inserta: `authenticated` solo tiene `SELECT` en `aviso_inicio`, no hay regla permisiva de `INSERT`, y la credencial del sistema no la ejecuta (P8). Medido el 01/12/2026 que el rol **se puede** crear en la base local —sin login ni `bypassrls`, con `CREATE` en `public`—; **sin medir** con las reglas forzadas ni en el servicio gestionado. Para versiones futuras (D-48): ese rol como dueño, medido antes en las dos condiciones, y la validación de la migración comprobando `proowner` |
| **Un aviso puede quedar atrapado en el rechazo `CT001` el día en que el margen sube a mitad del día del cliente.** El margen se elige con la fecha de la organización (D-81): si su medianoche cae a mitad del día del cliente y el margen sube, la ejecución de antes crea el no reportado con el margen viejo y el aviso de después sale «puntual» con el nuevo. La base lo rechaza con `CT001` —su mensaje promete que el reintento «se registrará como llegada tardía»—, y cada reintento sigue saliendo «puntual» hasta que vence el margen nuevo; si el horario termina antes, el aviso de ese día no se registra | **D-133** (01/12/2026) | **Hoy no se alcanza**, medido el 01/12/2026 en la base local: no hay ningún parámetro con fecha futura, `authenticated` y la credencial del sistema no tienen `INSERT` ni `UPDATE` en `parametro`, y las dos organizaciones y sus tres clientes están en America/Panama. *Que HU-11 no exista no basta: una fila con `vigente_desde` futuro, dejada por una migración o una carga, cambia el margen sola al llegar su fecha; y una que lo suba con fecha de hoy, cambie el valor vigente o mueva la hora de inicio o la zona del cliente produce la trampa en el acto, también con todos en la misma zona. Toda migración o carga que haga cualquiera de esas cosas trae la misma condición que HU-11 (corregido el 02/12/2026, hallazgo 4 —MEDIO— de la ronda 3 de Thibaut sobre el tramo 8).* En el peor caso **afecta solo el día del cambio**: al día siguiente no hay no reportado que choque. Bajar el margen no lo produce: el aviso sale tardío con el margen nuevo, igual que el no reportado. Para versiones futuras (D-48), al construir HU-11: un **registro de los cambios de parámetros** —quién, cuándo, valor anterior y nuevo—, con el que un caso así se explica; y una de dos salidas, a decidir en ese ticket: que el aviso sea llegada tardía siempre que exista el no reportado, o que el no reportado guarde el margen con que se creó y el aviso lo use. **Y el mismo mecanismo con otros datos:** mover más tarde la hora de inicio de la asignación o cambiar la zona del cliente después de creado el no reportado produce la misma trampa; hoy tampoco se alcanza —`authenticated` no tiene `INSERT` ni `UPDATE` en `asignacion` ni en `cliente`, medido el 01/12/2026— y todo ticket que permita editarlos trae la condición (revisión interna de las correcciones de la ronda 2, MEDIO-6) |
| **Que un lector del aviso distinto del de HU-06.4 elija el margen con la fecha de la organización en el instante del toque no lo obliga nada más que un comentario.** *(Acotado el 02/12/2026, D-143 y D-146: el de HU-06.4 no elige, se lo da `public.margen_vigente` con el instante del toque; lo que sigue vale para cualquier otro.)* `margenEnMinutos` llega a `queHacerConLaPeticion` ya elegido; si el lector lo elige con otra fecha, el día en que entra un margen nuevo la base rechaza un aviso legítimo | **D-134** (01/12/2026) | **La falla es segura:** la base elige su margen con la fecha de la organización sacada del instante del toque y no guarda una clasificación que no cuadre; nada queda mal escrito. **Hoy no se alcanza:** no hay ningún margen con fecha futura y nadie en servicio puede escribir uno (la medición de D-133). Toda migración o carga que cambie el margen, con fecha futura o de hoy, trae la condición de HU-11; mover la hora de inicio o la zona del cliente no la trae aquí, porque con un solo margen cualquier fecha elige el mismo. *Corregido el 02/12/2026 (hallazgo 4 —MEDIO— de la ronda 3 de Thibaut sobre el tramo 8): decía que sin HU-11 ningún margen cambia; y ampliada la condición el mismo día, que hablaba solo de la fecha futura.* Para versiones futuras (D-48), al construir HU-11: la elección pasa a la función —el lector entrega los parámetros y `queHacerConLaPeticion` elige con `recibidoEn`—, con su positivo y su negativo |
| **De dos peticiones de aviso a la vez, la que pasa el tope de 8 segundos de la API esperando el candado recibe un error**, en vez de la hora del aviso que pide el escenario «dos peticiones a la vez». Puede ser cualquiera de las dos, o las dos, y entonces no queda ningún aviso hasta que se reintente | **D-140** (02/12/2026) | **La falla es segura:** la base cancela la sentencia con `57014`, no escribe nada, y la unicidad por asignación y día sigue en pie; la persona puede reintentar («Registrar el aviso» dice qué recibe). Las peticiones de aviso y la clasificación tienen el mismo tope, así que el caso pide una retención de fuera de la API o una cola de esperas; es deducción de la configuración medida en la base local. N4 de `tests/base/prueba-candados-concurrencia.py` no cubre este camino: corre sin el tope de la API. Para versiones futuras (D-48): que el servidor reintente una vez ante `57014`, con su positivo y su negativo |
| **Si el margen cambia entre la lectura del servidor y el registro, la base puede rechazar un aviso legítimo** | **D-151** (03/12/2026) | La falla es segura: no se escribe nada y la persona puede volver a tocar el botón, salvo si el margen subió y ya existe el no reportado, que es la trampa de D-133. Ninguna credencial en servicio escribe `parametro` (medido el 03/12/2026). Para versiones futuras (D-48), al construir HU-11: que el servidor reintente una vez con el margen nuevo |
| **Con 1.000 asignaciones o más, la pantalla del consultor falla entera**: no ve botón, confirmación ni motivo. Tampoco puede avisar con la pantalla ya abierta, el reintento no sirve, y al vencer el margen se la reporta | **D-152** (03/12/2026) | El máximo por consultor en la base local es 2 (medido el 03/12/2026). Se detiene a propósito: la API corta la lista en 1.000 filas sin decirlo. Lo fija N3 de `tests/unit/pantalla-del-consultor.test.ts`. Para versiones futuras (D-48): paginar, con el caso de 1.000 |
