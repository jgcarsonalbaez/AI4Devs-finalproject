# Especificación · acceso

> **Estado: aprobada por la Dirección el 19/11/2026 (D-89), tras siete rondas de revisión
> adversarial.** Ticket H-1. Las comprobaciones «por comprobar al construir» de HU-03.1 (sesión
> abierta, 23/11/2026), HU-01.1 (las dos sobre el correo, 25/11/2026) y HU-01.2 (la cookie,
> 25/11/2026) quedaron comprobadas; el resultado está en su requisito.
> Cubre las historias HU-01 (entrar con cuenta propia), HU-02 (cada rol ve y hace solo lo suyo) y
> HU-03 (ninguna organización ve a otra). Cada requisito cita el criterio del backlog del que sale
> o la decisión de la Dirección que lo origina.
> Lo que se afirma del servicio de autenticación está comprobado en la prueba local del ticket
> HU-01.6 (18/11/2026); lo que no se comprobó se dice.

## Propósito

Que solo una persona con cuenta activa use el sistema, que cada una vea y haga lo que su rol
permite, y que los datos de una organización no los vea otra.

## Alcance de esta entrega

**Entra:** entrar y cerrar sesión · vigencia de la sesión · cuenta desactivada · roles y reglas por
rol en la base y en el código · separación por organización en las dos capas.

**No entra (decisión D-73), y por eso no tiene requisitos aquí:** el enlace para fijar la
contraseña y la recuperación (HU-01.CA-8 a CA-11) · la pantalla de inicio según rol (HU-02.CA-11).
Las cuentas de esta entrega nacen con los datos de arranque, con la contraseña ya fijada.

**Operaciones que todavía no existen:** desactivar una cuenta (HU-04), cargar datos (HU-05) y
cambiar un parámetro (HU-11). Donde un requisito parte de una de ellas, esta especificación fija
la regla sobre el estado del dato; que la operación deje el dato así es de su historia.

## Datos

Tipos de PostgreSQL. Toda tabla lleva `organizacion_id` salvo `organizacion`.

**Regla para las tres especificaciones: toda columna es NOT NULL, salvo las que digan «admite nulo».**
Vale en especial para `organizacion_id` y para las columnas de una llave compuesta: con un nulo la
base no comprobaría la relación. La validación de cada migración lo verifica columna por columna.

| Tabla | Columnas | Restricciones |
|---|---|---|
| `organizacion` | `id` uuid · `nombre` text · `sesion_dias` integer · `zona_horaria` text | PK `id` · `nombre` NOT NULL y único · `sesion_dias` NOT NULL, por defecto 30, CHECK mayor que 0 · `zona_horaria` NOT NULL, sin valor por defecto, nombre de la lista estándar de zonas; la base rechaza uno que no reconoce. Da la fecha de hoy de la organización para sus parámetros (D-81, punto E-1 en la especificación `no-reportados`) |
| `usuario` | `id` uuid · `organizacion_id` uuid · `nombre` text · `correo` text · `telefono` text · `activo` boolean | PK `id`, que es el identificador de la cuenta en el servicio de autenticación · FK a `organizacion` · `correo` NOT NULL y **único en todo el sistema**, comparado sin distinguir mayúsculas · `activo` NOT NULL, por defecto verdadero · UNIQUE (`id`, `organizacion_id`), para las llaves compuestas |
| `usuario_rol` | `usuario_id` uuid · `organizacion_id` uuid · `rol` text | PK (`usuario_id`, `rol`) · FK compuesta (`usuario_id`, `organizacion_id`) a `usuario` · CHECK `rol` en `consultor`, `supervisor`, `direccion` |

Las tablas `cliente`, `asignacion` y `aviso_inicio` están en la especificación `aviso-inicio`;
`parametro` y `no_reportado`, en `no-reportados`. Sus reglas de acceso están aquí, en el requisito
«Reglas por rol en la base».

## Requisitos

### Requirement: Entrar con cuenta activa

El sistema DEBE dejar entrar solo a quien presenta el correo y la contraseña de una cuenta cuyo
usuario está activo. Las credenciales las comprueba el servicio de autenticación; el sistema no
guarda contraseñas.

Origen: HU-01.CA-1, HU-01.CA-4.

*Construido en HU-01.2 (25/11/2026):* `entrar`, en `lib/sesion/vigente.ts`. Una entrada que se
rechaza deja el navegador **sin sesión**, también cuando ya tenía una: si no se cortara, seguiría
operando como la persona anterior. Y si la base falla al comprobar el usuario, la sesión recién
creada **se retira** antes de informar: solo queda con sesión quien tiene un usuario comprobado y
activo (las dos, de la revisión del tramo 4, ronda 1). **Rechazada quiere decir rechazada por el
servicio** —responde con el estado de su API—: si lo que falla es el servicio mismo, no se corta
nada, porque una falla pasajera sacaría de su sesión a quien ya estaba dentro (revisión interna de
esa ronda).

*Construido en HU-01.3 (27/11/2026):* la pantalla distingue las dos cosas. Un rechazo del servicio
lleva el mensaje único; una indisponibilidad del servicio lleva un texto propio
(`SERVICIO_NO_DISPONIBLE`, en `lib/sesion/reglas.ts`) que **no habla de la cuenta** —dice que no se
pudieron comprobar los datos ahora mismo— y sale igual exista o no el correo, porque el servicio no
llegó a comprobar nada. Lo que se distingue es el estado del sistema, no el de la persona, así que
el mensaje único sigue en pie (`tests/unit/sesion.test.ts`, N38 y N38b). **Límite que queda
(D-77, riesgo aceptado):** el tiempo de respuesta no es el mismo en todos los casos.

*Corregido en el tramo 6 (29/11/2026) · D-112:* `entrar` recibe un **reloj** y lo lee **con el pase
ya emitido**. Antes tomaba la hora al llamar, y el servicio tarda en emitir el pase y le anota el
**segundo entero** en que lo emitió (GoTrue v2.192.0, `internal/models/sessions.go:390`,
`claim.UpdatedAt.Unix()`, que trunca; leído el 29/11/2026). Así que cuando la entrada cruzaba un
salto de segundo, el pase nacía «en el futuro» para la comparación y la tercera condición de «Sesión
vigente» lo rechazaba por su regla sin tolerancia: **una persona con credenciales correctas veía el
mensaje único**. Observado: 3 corridas rojas de 22 de la suite de integración. Estimado: la
probabilidad es la de que un salto de segundo caiga en el intervalo llamada→emisión, cuya mediana se
midió en 82,5 ms sobre 360 entradas de la base local, lo que da unas pocas centésimas; el dato crudo
de esa medición no está versionado y con el defecto corregido no se puede repetir.

Lo prueban dos casos, y los dos se vieron fallar antes de aceptarlos: **P21**, que toca el reloj del
sistema en vez de inyectar la hora, porque lo que hay que probar es el orden; y **N39**, que exige
que tomar la hora ahí **no haya comprado tolerancia** —sin él, una tolerancia de una hora metida
solo en la entrada pasaba la suite completa (revisión interna del paso 7 de G6)—. La regla sin
tolerancia **no se tocó**: un momento de entrada realmente futuro sigue venciendo la sesión, en este
camino por N39 y en el de «Sesión vigente» por N32.

**Límite declarado, y no es un «siempre»:** el sello del pase lo pone el reloj del proceso del
servicio de autenticación (`internal/models/amr.go:31`, `currentTime := time.Now()`, v2.192.0,
leído el 29/11/2026) y la hora que se compara, el de este servidor. Leer el reloj después del pase
cierra el desorden **dentro de un mismo reloj**; el desfase **entre** los dos relojes no lo cierra,
y es lo que la regla sin tolerancia rechaza a propósito. Contra un servicio remoto ese desfase pasa
a ser el término dominante y por ahí el camino sigue abierto. **Segundo límite:** la versión del
servicio no la fija este repositorio —la elige la herramienta `supabase`—, así que v2.192.0 es la
versión **observada** en el contenedor el 29/11/2026, no una versión fijada: una actualización de la
herramienta puede cambiarla sin que nada lo delate.

#### Scenario: la entrada cruza un salto de segundo
- **DADO** una persona con credenciales correctas y cuenta activa, cuya entrada empieza en un
  segundo y cuyo pase emite el servicio ya en el siguiente
- **CUANDO** entra
- **ENTONCES** queda con sesión: la hora con la que se compara se toma con el pase ya emitido, así
  que el pase no puede nacer en el futuro respecto a ella

#### Scenario: credenciales correctas y cuenta activa
- **DADO** un usuario activo
- **CUANDO** entra con su correo y su contraseña
- **ENTONCES** queda con sesión iniciada y llega a su pantalla

#### Scenario: cuenta desactivada
- **DADO** un usuario con `activo` en falso
- **CUANDO** entra con su correo y su contraseña correctos
- **ENTONCES** no queda con sesión y ve el mismo mensaje que ante credenciales incorrectas

#### Scenario: entrada rechazada en un navegador que ya tenía sesión
- **DADO** un navegador con la sesión de una persona abierta
- **CUANDO** se intenta entrar con las credenciales de otra y el servicio las rechaza
- **ENTONCES** el navegador queda sin sesión: la anterior no sigue sirviendo

#### Scenario: el servicio de autenticación no contesta durante una entrada
- **DADO** un navegador con la sesión de una persona abierta
- **CUANDO** se intenta entrar y el servicio de autenticación no contesta
- **ENTONCES** no se entra y la sesión que ya tenía sigue abierta: una falla pasajera no saca a
  quien estaba dentro

### Requirement: Mensaje único ante credenciales incorrectas

El sistema DEBE responder con el mismo mensaje, en español, cuando el correo no tiene cuenta,
cuando la contraseña es incorrecta y cuando la cuenta está desactivada.

Origen: HU-01.CA-3, D-59.

**Límite aceptado (D-77):** el mensaje es el mismo; el tiempo de respuesta no. Se aceptó como
riesgo y está en la lista de versiones futuras.

#### Scenario: el correo no tiene cuenta
- **CUANDO** alguien intenta entrar con un correo sin cuenta
- **ENTONCES** no entra y ve el mensaje único

#### Scenario: la contraseña es incorrecta
- **CUANDO** alguien intenta entrar con el correo de una cuenta y una contraseña incorrecta
- **ENTONCES** no entra y ve el mismo mensaje, letra por letra

### Requirement: Sin sesión no se ve ni se registra nada

El sistema DEBE exigir una sesión vigente en toda página y en toda operación que use una persona.
Sin sesión vigente no se muestra ningún dato, no se registra nada y se lleva a la persona a la
pantalla de entrada.

Hay dos excepciones y no hay más:

1. **La entrada:** su pantalla y la operación que recibe el correo y la contraseña y crea la
   sesión. Es lo único que una persona usa sin sesión.
2. **La operación interna de la ejecución recurrente**, que no la usa ninguna persona: la dispara
   el sistema y se protege con su propia credencial (especificación `no-reportados`, requisito
   «Protección de la ejecución recurrente»). La sesión de una persona no sirve para llamarla.

Origen: HU-01.CA-2; excepción de la Definition of Done para HU-07.3.

*Construido en HU-01.3 (27/11/2026), en dos capas:*

1. **Por cookie, antes de cargar nada:** `middleware.ts` desvía a `/entrar` toda petición que no
   traiga la cookie de sesión del cliente oficial. Qué cookie es eso se leyó en el código de
   `@supabase/ssr` 0.12.7 —`sb-<referencia>-auth-token`, con sus trozos `.0`, `.1`…—, y el
   verificador del flujo de código no cuenta como sesión (`lib/sesion/desvio.ts`).
2. **Por las tres condiciones, antes de mostrar nada:** el layout del grupo de rutas con sesión
   (`app/(dentro)/layout.tsx`) llama a `exigirSesion` (`lib/sesion/pagina.ts`), que usa
   `sesionVigente`. **Toda página de ese grupo queda protegida por construcción**, no por
   disciplina de quien la escribe: una página nueva ahí dentro no puede olvidarse de comprobarla.
   Una cookie vieja o falsificada pasa la primera capa y cae en esta.

La pantalla de entrada (`app/entrar/`) vive fuera del grupo: es la excepción 1. La raíz `/` no
muestra nada, lleva a `/inicio`. La operación interna de la ejecución recurrente, excepción 2,
existe desde HU-07.3, y la primera capa la deja pasar por su ruta exacta
(`RUTA_DE_LA_EJECUCION`, en `lib/sesion/desvio.ts`). *Corregido el 02/12/2026, al construir HU-07.5:
hasta ese día la puerta la desviaba a `/entrar` y la ejecución no se podía llamar por HTTP. Las
pruebas llamaban a la ruta directamente y no lo veían; ahora `tests/integration/clasificacion.test.ts`
llama primero a la función de `middleware.ts`, sin levantar el servidor.*

#### Scenario: página sin sesión
- **CUANDO** alguien sin sesión abre cualquier página
- **ENTONCES** llega a la pantalla de entrada y no ve ningún dato

#### Scenario: operación sin sesión
- **CUANDO** alguien sin sesión llama a una operación del sistema
- **ENTONCES** la operación se rechaza y no cambia nada

### Requirement: Sesión vigente

El sistema DEBE comprobar en cada petición, en el servidor y en un solo lugar del código, las tres
condiciones de una sesión vigente:

1. El servicio de autenticación la reconoce como abierta. Se le consulta en cada petición (D-76).
2. El usuario existe y está activo.
3. No pasaron más de `sesion_dias` días desde que la persona entró. La duración la controla el
   sistema, no el servicio (D-69). El momento de entrada es el que el servicio anota en el pase al
   entrar con contraseña, que se conserva cuando la sesión se renueva (prueba P5 de HU-01.6). Si el
   pase no trae ese momento, la condición no se cumple: ante la duda, la sesión vence. Si trae
   varios, vale el más antiguo, por la misma razón; y si alguno de ellos no se puede leer, tampoco
   hay momento de entrada: no se sabría cuál es el más antiguo (D-105). Un momento posterior a la
   hora de la petición tampoco da vigencia, sin tolerancia de desfase: un reloj adelantado la
   alargaría tanto como el adelanto. En la entrada, esa hora se toma **con el pase ya emitido**, no
   al empezar, para que el propio tiempo de emisión no lo haga nacer en el futuro (D-112). Un día son 24 horas: el plazo no depende de la zona horaria ni
   de los cambios de horario (D-104).

Si falla cualquiera, la sesión se cierra en el servicio y la petición se trata como sin sesión.

Origen: HU-01.CA-5, HU-01.CA-6, D-60, D-69, D-76, D-104, D-105.

**Decidido aquí:** `sesion_dias` es un valor por organización y rige en cuanto cambia. No lleva
«desde el día siguiente»: esa regla es del margen y del intervalo (RF-14).

*Construido en HU-01.2 (25/11/2026):* el único lugar es `lib/sesion/vigente.ts`, que consulta al
servicio con el pase en cada petición y obtiene quién pregunta leyendo, con ese mismo pase, su
propio usuario y el plazo de su organización (`leerMiUsuario`, en `lib/datos/separacion.ts`). Si
falla una condición, cierra en el servicio la sesión de ese navegador (alcance local); cerrar
las demás es HU-01.CA-11, fuera de esta entrega. Lo prueban `tests/unit/sesion.test.ts`, con
reloj controlado, y `tests/base/prueba-sesion.py`, con el pase real. **Límite declarado:** un
error de la base al leer el usuario no cierra la sesión; la petición falla con mensaje nuestro.
Cerrarla por una falla pasajera sacaría a todas las personas a la vez. En la entrada es al
contrario: ahí la sesión acaba de crearse y, si no se pudo comprobar el usuario, se retira
(revisión del tramo 4, ronda 1). **Segundo límite declarado:** si el servicio rechaza el corte
automático o no contesta, la cookie se queda en el navegador y ese error no sale a quien pregunta.
No queda sesión utilizable —cada petición vuelve a comprobar las tres condiciones y a intentar el
corte—, pero volvería a servir si la cuenta se reactiva dentro del plazo. Las dos capas, el código
y la regla `es_mi_organizacion` de la base, leen el momento de entrada igual para las formas que
emite el servicio (migración `20261125185000_vigencia_del_pase`). **Límite:** no son idénticas para
cualquier forma imaginable —un número con parte decimal nula, que el servicio no emite, el código
lo aceptaría y la base no—; la diferencia cae del lado seguro, porque manda la capa más estricta
(revisión interna de la ronda 1 del tramo 4).

#### Scenario: se vuelve a abrir dentro del plazo
- **DADO** que una persona entró hace menos de `sesion_dias` días y no cerró su sesión
- **CUANDO** vuelve a abrir la aplicación
- **ENTONCES** está dentro sin escribir sus credenciales

#### Scenario: pasó el plazo
- **DADO** que una persona entró hace más de `sesion_dias` días
- **CUANDO** hace cualquier petición
- **ENTONCES** se rechaza, la sesión queda cerrada y llega a la pantalla de entrada

#### Scenario: el plazo es un parámetro
- **DADO** una organización con `sesion_dias` en 1
- **CUANDO** una persona de esa organización hace una petición 25 horas después de entrar
- **ENTONCES** se rechaza, aunque para otra organización con 30 días seguiría vigente

#### Scenario: el plazo cambia con la sesión abierta
- **DADO** una persona que entró hace 3 días, en una organización con `sesion_dias` en 30
- **CUANDO** el valor de su organización pasa a 1 y ella hace una petición
- **ENTONCES** se rechaza: el valor se lee en cada petición, no se copia al entrar

#### Scenario: una entrada con contraseña con el momento ilegible
- **DADO** un pase con dos entradas con contraseña, una reciente y otra cuyo momento no se puede leer
- **CUANDO** la persona hace una petición
- **ENTONCES** se rechaza, la sesión queda cerrada y llega a la pantalla de entrada: sin ese momento
  no se sabe cuál es la entrada más antigua (D-105)

#### Scenario: un momento de entrada en el futuro
- **DADO** un pase cuyo momento de entrada con contraseña es posterior a la hora de la petición
- **CUANDO** la persona hace una petición
- **ENTONCES** se rechaza y la sesión queda cerrada: un momento futuro no alarga la vigencia

#### Scenario: en el instante exacto del plazo
- **DADO** una organización con `sesion_dias` en 30
- **CUANDO** una persona hace una petición exactamente 30 días después de entrar
- **ENTONCES** se acepta; un segundo después se rechaza

#### Scenario: la cuenta se desactiva con la sesión abierta
- **DADO** una persona con sesión abierta
- **CUANDO** su usuario pasa a `activo` en falso
- **ENTONCES** su siguiente petición se rechaza

### Requirement: Cerrar la sesión

El sistema DEBE permitir a la persona cerrar su sesión. Cerrada, el pase que tenía deja de servir
de inmediato.

Origen: HU-01.CA-7. Comprobado en la prueba P2 de HU-01.6: el servicio rechaza el pase de una
sesión cerrada cuando se le consulta.

*Construido en HU-01.2 (25/11/2026):* `cerrar`, en `lib/sesion/vigente.ts`. El cliente oficial, con
alcance local, **borra la sesión del navegador antes de pedir la revocación al servicio**, así que
un error suyo no significa que la persona siga dentro. Por eso, ante un error, se comprueba si
queda sesión: si no queda, está cerrada; si queda, o no se puede comprobar, se responde con mensaje
nuestro y no se afirma el cierre (revisión del tramo 4, ronda 1, corregido por su revisión
interna). El motivo que diera el servicio no sale a quien pregunta.

**Límite declarado:** cuando el cierre local se hizo pero la revocación en el servicio falló, el
pase anterior puede seguir siendo válido en el servicio hasta que caduque. Este navegador ya no lo
tiene; quien tuviera una copia podría usarlo mientras el usuario esté activo y dentro del plazo.
Revocar a la fuerza, o avisar de que la revocación quedó pendiente, es una característica futura.

*Construido en HU-01.3 (27/11/2026):* quién **usa** ese resultado. `accionDeCerrar`, en
`app/entrar/acciones.ts`, solo desvía a la pantalla de entrada cuando el cierre quedó hecho; si no,
devuelve el aviso y el botón —`app/(dentro)/salir.tsx`— lo muestra donde la persona está. Qué aviso
corresponde a cada resultado lo decide `textoDelCierre`, en `lib/sesion/mensajes.ts`, con los casos
P10, N10 y N11 de `tests/unit/entrada.test.ts`. La primera versión de HU-01.3 desviaba a la entrada
en los tres casos y tiraba el resultado: con el cierre fallido la persona veía la pantalla de
entrada, sin aviso, mientras su sesión seguía viva, y podía volver adentro sin escribir nada
(revisión del tramo 5, ronda 1). La corrección de `cerrar` del tramo 4 estaba bien; lo que faltaba
era mirar lo que devuelve.

**La decisión del desvío tiene su propia prueba, y hay que distinguirla:** P10, N10 y N11 ejercitan
`textoDelCierre`, que es una tabla de correspondencias, no el desvío. El desvío lo fijan P1, N1 y N2
de `tests/unit/cierre-accion.test.ts`, que llaman a `accionDeCerrar` y comprueban que solo desvía
cuando el cierre quedó hecho; **vistas fallar** el 28/11/2026 reponiendo el `redirect` sin condición,
donde N1 y N2 pasaron a rojo y el resto del conjunto siguió en verde. Mientras no existían, reponer
ese `redirect` dejaba el escenario roto con las pruebas en verde (hallazgo 3 de la revisión interna
del tramo 5).

#### Scenario: cierre
- **DADO** una persona con sesión abierta
- **CUANDO** la cierra
- **ENTONCES** llega a la pantalla de entrada

#### Scenario: el pase anterior ya no sirve
- **DADO** que una persona cerró su sesión
- **CUANDO** se repite una petición con el pase que tenía antes de cerrar
- **ENTONCES** se rechaza

#### Scenario: el servicio no revocó el pase, pero la sesión del navegador se cerró
- **DADO** una persona con sesión abierta
- **CUANDO** pide cerrarla, su navegador queda sin sesión y el servicio devuelve un error de la revocación
- **ENTONCES** su sesión queda cerrada y llega a la pantalla de entrada; lo que puede no haberse
  revocado es el pase en el servicio (límite declarado)

#### Scenario: el cierre falla y la sesión sigue abierta
- **DADO** una persona con sesión abierta
- **CUANDO** pide cerrarla, el cierre falla y su navegador sigue con la sesión
- **ENTONCES** no se le dice que quedó cerrada: ve un aviso nuestro para intentarlo de nuevo

### Requirement: Peticiones que vienen de otro sitio

El sistema DEBE rechazar toda operación que cambie datos, **y también las de entrada y cierre, que
cambian la sesión del navegador**, cuando la petición no viene del propio sitio del sistema, aunque el
navegador envíe la cookie de una sesión vigente. Sin esto, otro sitio podría hacer que el
navegador de una persona entre con una cuenta ajena, y lo que ella registre quedaría en esa cuenta. El origen de la
petición se compara con la dirección pública del sistema, que es un dato de configuración; no con
lo que el servidor vea detrás de un intermediario. **Una petición sin origen, con origen nulo o
desde otro subdominio se rechaza.** La operación interna de la ejecución recurrente no pasa por
esta regla: no usa cookie, usa su credencial.

**Ninguna página del sistema se deja mostrar dentro de un marco de otro sitio.** Sin esto, otro
sitio podría mostrar la pantalla del sistema escondida y hacer que la persona toque el botón
creyendo tocar otra cosa: la petición saldría del propio sitio y pasaría la regla del origen.

La cookie de sesión la escribe el sistema, y DEBE escribirla marcada para que no la lea el código
de la página, **sin dominio, de modo que el navegador solo la envíe al propio sitio y nunca a otro
subdominio**, y, en el sistema desplegado, para que solo viaje por conexión cifrada.

Origen: HU-01.CA-2 y HU-06.CA-13 (un aviso no se puede quitar: uno inducido desde otro sitio
tampoco); hallazgo 7 de la primera ronda de revisión de esta especificación.

**Comprobado al construir HU-01.2 (25/11/2026), en el código del cliente oficial
(`@supabase/ssr` 0.12.7):** por sí solo escribe la cookie sin dominio, pero **sin** la marca que
impide que la lea el código de la página y sin la de conexión cifrada. Por eso el sistema reescribe
las marcas de toda cookie antes de enviarla (`lib/sesion/cliente.ts`): que no la lea la página,
sin dominio aunque el cliente lo pida y, si la dirección pública es cifrada, solo por conexión
cifrada. Lo prueban `tests/unit/sesion.test.ts` y, con el cliente oficial y la base local,
`tests/integration/sesion.test.ts`, que necesita la base levantada y corre tanto en la máquina como
en la integración continua, en su trabajo de la base. La comprobación del origen para entrar
y cerrar está en `lib/sesion/reglas.ts`; la de las operaciones que cambian datos llega con cada
operación (HU-06.3).

*Construido en HU-01.3 (27/11/2026):* ninguna página se deja mostrar dentro de un marco de otro
sitio. Toda respuesta del sistema lleva las dos cabeceras —`Content-Security-Policy:
frame-ancestors 'none'`, que es la vigente, y `X-Frame-Options: DENY`, que es la antigua y la que
siguen aplicando los navegadores que no implementan la primera—, puestas por `next.config.ts` a
toda ruta desde `lib/sesion/cabeceras.ts`. Decir solo una dejaría fuera a unos o a otros.

#### Scenario: petición desde otro sitio
- **DADO** una persona con sesión vigente
- **CUANDO** otro sitio hace que su navegador envíe una petición de aviso
- **ENTONCES** se rechaza y no se crea nada

#### Scenario: petición desde el propio sitio
- **CUANDO** la misma petición sale de la pantalla del sistema
- **ENTONCES** se acepta

#### Scenario: petición sin origen
- **CUANDO** llega una petición que cambia datos sin origen declarado, o con origen nulo
- **ENTONCES** se rechaza y no se crea nada

#### Scenario: entrada desde otro sitio
- **CUANDO** otro sitio hace que el navegador de una persona envíe un correo y una contraseña a la operación de entrada
- **ENTONCES** se rechaza y el navegador no queda con ninguna sesión nueva

#### Scenario: la pantalla dentro de un marco de otro sitio
- **CUANDO** otro sitio intenta mostrar cualquier página del sistema dentro de un marco
- **ENTONCES** la respuesta del sistema le indica al navegador que no la muestre, y el navegador no la muestra

#### Scenario: cierre desde otro sitio
- **DADO** una persona con sesión vigente
- **CUANDO** otro sitio hace que su navegador envíe una petición de cierre de sesión
- **ENTONCES** se rechaza y la sesión sigue abierta

#### Scenario: marcas de la cookie
- **CUANDO** una persona entra
- **ENTONCES** la cookie de sesión que recibe está marcada para que el código de la página no la lea, y no declara dominio

#### Scenario: marca de conexión cifrada en el sistema desplegado
- **CUANDO** una persona entra en el sistema desplegado
- **ENTONCES** la cookie de sesión está marcada para viajar solo por conexión cifrada

Este último no se puede probar en local, donde no hay cifrado. **Sin comprobar en esta entrega
(D-145, 02/12/2026):** no hay despliegue, así que es riesgo aceptado y se comprueba antes de que el
producto opere con datos reales. *Hasta D-145 lo comprobaba `H-4`, que no se cerraba si la cookie
llegaba sin la marca.* Lo que sí está probado es la regla que la pone, sin desplegar
(`tests/unit/sesion.test.ts`, caso P8). La marca sale del
esquema de la dirección pública leída como URL, no de comparar su texto: los esquemas no
distinguen mayúsculas, y una dirección escrita `HTTPS://…` es tan cifrada como `https://…`. Si la
dirección pública no se puede leer como URL, la cookie sale marcada como cifrada —el lado seguro—,
y con esa configuración el sistema rechaza igual toda entrada y todo cierre (revisión del tramo 4,
ronda 1).

### Requirement: Un correo, una cuenta, una organización

El sistema DEBE garantizar en la base que un correo pertenece a un solo usuario en todo el sistema
y que cada usuario pertenece a una sola organización. **`usuario.correo` es, al escribirse el
usuario, el correo con el que esa cuenta entra en el servicio de autenticación:** la base rechaza
un usuario cuyo correo no coincida con el de su cuenta en el servicio, comparado sin distinguir
mayúsculas. Que siga coincidiendo después es el límite declarado de abajo (D-87).

**Comprobado al construir HU-01.1 (25/11/2026, en la base local): la base sí puede leer el correo
de la cuenta**, con el rol de las migraciones; las personas, la credencial del sistema y `anon` no
pueden leer las cuentas del servicio. La comprobación corre al escribir el usuario con los
permisos de quien escribe, así que en esta entrega solo escriben usuarios los datos de arranque;
cualquier otro rol que lo intente recibe un rechazo con mensaje nuestro. *Antes de construirlo
quedaba por comprobar*, con su salida: si la base no podía leerlo, la comprobación pasaba a la
carga de los datos de arranque y se corregía esta especificación antes de escribir el código. No
hizo falta.

**Nadie cambia por sí solo el correo de su cuenta (D-103).** Si una persona pasa a usar otro correo
—por ejemplo, el del cliente en vez del de la empresa consultora—, se crea un usuario nuevo con ese
correo, que empieza su propia historia; los registros del usuario anterior quedan tal cual. El
servicio no tiene una opción de configuración que lo impida, así que lo impide la base: un
disparador en las cuentas del servicio rechaza, con mensaje nuestro, la solicitud de cambio que
hace la persona con su pase. *Antes de construirlo quedaba por comprobar* si el servicio dejaba
desactivarlo. **Comprobado en la base local el 25/11/2026:** no hay esa opción, y el disparador
rechaza la solicitud de la persona y deja el correo como estaba; tampoco deja confirmar una
solicitud que ya estuviera pendiente, y no estorba a la renovación de la sesión
(`tests/base/prueba-usuario.py`, casos N9, N24 y P13). En el servicio gestionado **queda sin
comprobar en esta entrega** (D-145; recorte v7, sección 3): al desplegar se repiten por la API los
casos N9 y P13 y la corrección en dos pasos de abajo (P3 y P10), porque el disparador depende de
cómo anota el servicio una solicitud de cambio. N24 es solo local: necesita un
superusuario para fabricar una solicitud pendiente, y supone que el servicio confirma pasando el
correo pedido al correo de la cuenta (revisión del tramo 3, ronda 1 y revisión interna).

**La corrección excepcional de un error de captura (D-87) se hace en dos pasos, y la hacen los
administradores técnicos:** con la credencial del sistema cambian el correo de la cuenta en el
servicio, y con el rol de las migraciones —el único que puede leer las cuentas— reescriben el
usuario (caso P10). Mientras el usuario no se reescriba, la base no deja escribirlo (caso N25). Si
la cuenta tiene una solicitud de cambio pendiente hacia ese mismo correo, primero la limpian: el
bloqueo la trataría como la confirmación de la persona.

**Límite declarado:** la comprobación del correo vale cuando se escribe el usuario. Si quien corrige
la cuenta no reescribe el usuario, la base no se entera: el correo del usuario quedaría viejo y el
reporte del supervisor iría a la dirección anterior. **Riesgo aceptado (D-87, acotado por D-103 a la
credencial del sistema).**

Origen: HU-01.CA-12, D-66, D-103.

#### Scenario: correo repetido en otra organización
- **DADO** un usuario con un correo en la organización A
- **CUANDO** se intenta crear en la organización B un usuario con el mismo correo, con cualquier combinación de mayúsculas
- **ENTONCES** la base lo rechaza

#### Scenario: el correo no es el de la cuenta
- **DADO** una cuenta del servicio de autenticación que entra con el correo A
- **CUANDO** se intenta crear su usuario con el correo B
- **ENTONCES** la base lo rechaza

#### Scenario: la persona pide cambiar su correo
- **DADO** una persona con sesión
- **CUANDO** pide al servicio de autenticación cambiar el correo de su cuenta
- **ENTONCES** la solicitud se rechaza, y el correo de la cuenta y el de su usuario quedan como estaban

#### Scenario: quien trabaja para dos empresas
- **DADO** una persona con dos usuarios, cada uno con el correo de su empresa
- **CUANDO** entra con uno
- **ENTONCES** ve solo la organización de ese usuario

### Requirement: Roles

El sistema DEBE reconocer tres roles —consultor, supervisor y dirección— y permitir que una persona
tenga más de uno. Quién supervisa a quién lo dice la asignación, no el rol. **Un supervisor o una
dirección con asignación propia (HU-02.CA-10) lleva también el rol `consultor`:** la base no deja
crear una asignación cuyo consultor no tenga ese rol (decisión 36, especificación `aviso-inicio`).

Origen: D-56, HU-02.CA-10.

*Construido en HU-02.1 (27/11/2026):* la tabla `usuario_rol`, con la llave primaria
(`usuario_id`, `rol`) que deja tener más de uno, la llave foránea compuesta con la organización y
el CHECK de los tres roles (migración `20261127140000_usuario_rol`,
`tests/base/prueba-usuario-rol.py`). Que el consultor y el supervisor de una asignación tengan su
rol, y que no se les quite mientras la asignación no haya terminado, lo hacen los dos disparadores
de esa misma migración (especificación `aviso-inicio`, «La asignación es coherente en la base»).

Dos correcciones de la ronda 1 de ese tramo, las dos comprobadas contra el motor:

- **Las cuatro funciones auxiliares nunca responden «sí» a un argumento nulo**, tampoco a la
  dirección, y **no por el mismo mecanismo**. `tengo_rol` y `supervisa_a` son un `EXISTS` que compara
  el argumento con una columna: con un argumento nulo la comparación nunca es verdadera y no hay fila.
  `puedo_ver_asignacion` y `puedo_ver_cliente` dirían «sí» a la dirección sin mirar el argumento, y en
  ellas lo hace cierto la **semántica del `AND`**: la condición es `argumento IS NOT NULL AND (…)`,
  con un argumento nulo el primer operando es `FALSE`, y `FALSE AND …` es `FALSE` cuando el otro
  operando da un valor —verdadero, falso o nulo—, en cualquier orden de evaluación. **Si el otro
  operando lanza un error, el orden sí decide**: el motor no garantiza cuál evalúa primero, y si
  evaluara antes el que falla, la función se detendría con ese error en vez de responder «no». Ese
  operando puede fallar: `auth.uid()` convierte a uuid el sujeto del pase de la sesión, y con un
  sujeto que no lo es `tengo_rol` se detiene —y por la misma razón pueden detenerse `tengo_rol` y
  `supervisa_a` llamadas por sí solas—. Un pase así no lo emite el servicio de autenticación —sus
  sujetos son uuid—, pero la base no lo impide. Medido el 08/12/2026 en la base local, con un sujeto
  `no-es-uuid`: `puedo_ver_asignacion(null)` respondió «no», y con un argumento no nulo se detuvo con
  `invalid input syntax for type uuid`. Lo medido es el resultado, no el orden en que se evaluó. Lo
  que se afirma, entonces, es que la respuesta de las cuatro a un argumento nulo es «no» o un error,
  y las dos niegan el acceso; **nunca «sí»**. Sin el primer operando de las dos últimas, `puedo_ver_asignacion(null)` y `puedo_ver_cliente(null)` devolvían «sí» a quien tuviera
  el rol `direccion`. Hoy ninguna regla las llama con nulo —las columnas son NOT NULL—, pero son
  funciones de autorización y una pregunta sin sujeto no puede responder «sí». Caso **N7b** de
  `tests/base/prueba-usuario-rol.py`; la validación no lo puede fijar, porque corre sin sesión.

  *Corregido el 03/12/2026 (hallazgo 9 de la revisión interna del tramo 5, `H-6`, D-155).* Hasta hoy
  este párrafo decía que «la comprobación del argumento va antes que la del rol», que explica el
  resultado por un orden de evaluación que PostgreSQL no garantiza. Los comentarios de la migración
  `supabase/migrations/20261127140000_usuario_rol.sql` dicen lo mismo —líneas 28, 215 y 258; las dos
  últimas, dentro del cuerpo de las funciones— y **no se corrigen allí**, porque una migración ya
  subida no se edita, ni en comentarios. Lo mismo vale para sus líneas 498 a 501: el disparador de
  `usuario_rol` toma su candado «por lo mismo que en `comprobar_roles_de_asignacion`», y el mecanismo
  no es el mismo; lo explica el punto siguiente. **Donde esos comentarios contradigan esta
  especificación, manda la especificación.**

  *Precisado el 08/12/2026 (hallazgo 2 de la ronda 1 del tramo 10).* La corrección del 03/12 decía
  que `FALSE AND …` es `FALSE` «sea cual sea el otro operando» y que, sin efectos sobre filas
  guardadas, «el orden no puede cambiar la respuesta». Eso vale cuando el otro operando da un valor,
  no cuando lanza un error, y no tener efectos sobre filas no impide lanzarlo. El primer párrafo de
  este punto dice ahora lo que se puede afirmar. El comentario de la migración
  `supabase/migrations/20261201070000_rol_en_la_asignacion.sql` —líneas 45 a 55, «sea cual sea el
  otro lado y se evalúe cuando se evalúe»— repite el absoluto, también para
  `tengo_rol('supervisor') AND a.supervisor_id = (SELECT auth.uid())`, cuyos dos operandos pasan por
  `auth.uid()`. Tampoco se corrige allí, por la misma razón, y también ahí manda esta especificación.
- **Los dos disparadores toman el candado con `FOR NO KEY UPDATE`, no con `FOR UPDATE`.** El
  mecanismo **no es el mismo en los dos**, y decirlo como si lo fuera era repetir a nivel de
  especificación un error que ya estaba señalado en el comentario del SQL (hallazgo 9 de la revisión
  interna, en ticket propio):
  - En **`asignacion`**, las llaves foráneas de la propia escritura ya dejan un `FOR KEY SHARE`
    sobre la fila del usuario, y ese candado se toma **antes** de que el disparador corra.
    Comprobado el 28/11/2026 en el motor, en una transacción deshecha: un `INSERT` con un
    `consultor_id` inexistente **y** sin rol falla por la llave foránea, no con el mensaje del
    disparador — el disparador es `AFTER` y el de integridad referencial va primero. Con
    `FOR UPDATE`, dos transacciones que tocaran a las mismas personas se bloqueaban en cruz, que es
    justo lo que el orden de identificador pretendía evitar y no podía evitar.
  - En **`usuario_rol`**, el disparador es `BEFORE DELETE OR UPDATE` y su escritura **no** toma
    `KEY SHARE` sobre `public.usuario`. Lo que importa ahí es el conflicto con el `KEY SHARE` de
    **otra** transacción, la que esté insertando una asignación para esa misma persona.
  Son **dos parejas distintas** y hay que decirlas por separado, con quién respalda cada una:

  - **Frente al `FOR KEY SHARE` de las llaves foráneas:** `FOR NO KEY UPDATE` no espera ni aborta,
    mientras `FOR UPDATE` lleva al bloqueo cruzado que el motor rompe abortando una transacción. Lo
    demuestra `tests/base/prueba-candados-concurrencia.py` con dos sesiones a la vez (casos P1
    y N1).
  - **Entre los dos disparadores:** dos `FOR NO KEY UPDATE` sobre la misma fila entran en conflicto,
    y ese conflicto es la exclusión que hace falta. Lo demuestra **P2 de esa misma prueba**, que
    desde `H-5` (tramo 8) **sí observa que la segunda sesión espere**: mide la espera solo sobre los
    `pid` de sus dos sesiones, así que una espera de candado ajena ya no la confunde. La matriz de
    compatibilidad de candados de fila del motor sigue siendo la razón por la que el conflicto
    existe; lo que cambia es que ahora también hay una prueba que lo observa.

  *Historia de estas dos frases, porque es instructiva:* primero decían «no hay espera ni aborto **y**
  la exclusión se conserva», juntando las dos parejas en algo que no puede ser cierto a la vez
  (hallazgo 2 de la revisión interna). Al separarlas, la mitad nueva pasó a afirmar que la prueba
  observaba la espera, que entonces no observaba — y eso lo cazó la revisión del paso 7
  **siguiente**; de ahí salió el texto que decía «se apoya en la matriz del motor, no en nuestra
  prueba», cierto hasta el 01/12/2026. `H-5` arregló el contador y la afirmación volvió a ser
  verdad, esta vez con la prueba detrás: **tres redacciones de la misma frase, y solo la tercera
  tiene su medición.** Corregir abre huecos, que es la razón de ser del control.

  **Qué fija el modo, que no es la prueba.** La prueba toma los candados a mano: no lee el cuerpo de
  las funciones ni dispara los disparadores, así que **no falla si alguien vuelve a poner
  `FOR UPDATE`**. Eso lo caza la validación 1 a 1, fila 19, que lee el cuerpo de las dos funciones;
  y que la validación lo caza lo fijan los casos **N31b y N32b** de
  `tests/base/prueba-validacion-usuario-rol.py`, que recrean cada función con `FOR UPDATE` y exigen
  que la fila la marque. Antes esa comprobación existía solo como un experimento de un uso, hecho a
  mano el 28/11/2026 y sin artefacto en el repositorio. Las dos piezas juntas cubren la propiedad;
  ninguna sola la cubre.

#### Scenario: una persona con dos roles
- **DADO** un usuario con los roles `supervisor` y `consultor`
- **CUANDO** usa el sistema
- **ENTONCES** sobre su propia asignación actúa como consultor y sobre sus supervisados como supervisor

#### Scenario: rol que no existe
- **CUANDO** se intenta guardar un rol distinto de los tres
- **ENTONCES** la base lo rechaza

### Requirement: Separación por organización en la base

El sistema DEBE tener en toda tabla de negocio la organización y una regla de la base que deje ver
y cambiar solo las filas de la organización del usuario que consulta, sea cual sea su rol. La
regla DEBE exigir además que el usuario esté activo **y que la sesión del pase siga vigente: que
el servicio la tenga abierta y que no hayan pasado más de `sesion_dias` días desde la entrada**.
Son las mismas condiciones de «Sesión vigente», puestas también en la base, porque un pase se
puede usar para consultar la base directamente sin pasar por el servidor.

**Comprobado al construir HU-03.1 (23/11/2026; el resultado, en la nota que sigue a este párrafo). Antes de construirlo quedaba por comprobar:** que la base pueda consultar si la sesión que nombra el pase
sigue abierta en el servicio. Que el pase trae el identificador de su sesión y el momento de
entrada está comprobado en la prueba local de HU-01.6: el momento de entrada en el resultado P5 del
resumen, y el identificador de sesión en la salida completa de esa prueba
(`HU-01.6-prueba-local-resultado-20261118.txt`, campo `session_id`), que el resumen no nombra. Si
la base no puede consultarlo, la salida es que la base no acepte consultas directas desde fuera
del servidor, y esta especificación se corrige antes de escribir el código. Esa salida choca con la
decisión «Identidad ante la base»: el servidor también consulta con el pase de la persona, así que
habría que decidir cómo distingue la base una consulta del servidor de una directa —por ejemplo,
que la base no se exponga fuera del servidor—, y esa decisión vuelve a la Dirección. Además, los escenarios de
consulta directa de este requisito y de «Reglas por rol en la base» pasan a pedir que la base
rechace toda consulta que no venga del servidor, y la sesión cerrada la corta «Sesión vigente».
Lo mismo vale para la parte de sesión cerrada del escenario «la base no registra sin usuario
activo y sesión vigente» (especificación `aviso-inicio`).

*Comprobado al construir HU-03.1 (23/11/2026), en la base local: la base sí puede consultarlo, y
la salida alternativa no hace falta. La función `sesion_abierta()` responde sí con la sesión
abierta y no con el pase de una sesión ya cerrada que todavía no expira
(`tests/base/prueba-acceso-organizacion.py`, casos P1, N1 y P2). Ampliado el 24/11/2026, tras la
revisión adversarial del tramo: tampoco responde sí con la sesión de otra cuenta, sin identificador
de sesión, con un pase que dice otro rol ni pasado el fin que el servicio le fije a la sesión, aunque
pase entre dos consultas de la misma transacción; y sí con un fin futuro (casos P4, P6 y N23 a N27 y
N32). La hora que mira es la del inicio de cada consulta: una consulta que empezó antes del fin
conserva su respuesta hasta terminar (riesgo aceptado, D-102; caso P7). El ticket H-4 del
recorte v5 no pedía repetir estos casos en el servicio gestionado; **los tickets v5 (30/11/2026) ya
los piden, uno a uno, en H-4.5** —P1, N1, P2, P4, P6, N23 a N27 y N32, once casos—, que es lo que la
puerta del tramo 8 exige (D-99, D-101). **Desde D-145 (02/12/2026) no se repiten en esta entrega:**
son riesgo aceptado y se corren al desplegar. La regla se apoya en `es_mi_organizacion`, que hasta el tramo 3 respondía siempre
«no» (D-100). Desde HU-01.1 (25/11/2026) responde «sí» solo para la organización de un usuario
activo, con la sesión del pase abierta y sin pasar `sesion_dias` desde que entró con contraseña
(`tests/base/prueba-usuario.py`, casos P4 a P6 y N10 a N20); a una cuenta sin usuario le sigue
respondiendo «no» (`tests/base/prueba-acceso-organizacion.py`, casos N28 a N31, N33 a N35 y P5).*

La regla por organización DEBE ser restrictiva: se suma como condición obligatoria a cualquier
otra, de modo que ninguna regla por rol pueda dejar ver más allá de la organización.

**Qué es una tabla de negocio:** toda tabla de cualquier esquema de la base, salvo los esquemas del
servicio de autenticación, los del propio motor y de sus extensiones, y el del registro de
migraciones. Esos esquemas ajenos forman una lista cerrada, escrita en la propia comprobación. No
hace falta que nadie declare una tabla como de negocio: una tabla en un esquema nuevo, que no está
en la lista, se recorre igual.

Una comprobación de estructura DEBE recorrer todas las tablas de negocio y fallar si alguna:

- no tiene `organizacion_id`, o lo admite nulo. **La única excepción es `organizacion`**, que no
  lleva esa columna porque es la organización misma: para ella la comprobación exige que su regla
  compare `id` con la organización del usuario. Cualquier otra tabla sin la columna hace fallar la
  comprobación;
- no tiene las reglas de la base activadas **y forzadas también para el dueño de la tabla**;
- no tiene su regla restrictiva por organización;
- o si el rol con el que consultan las personas es dueño de alguna tabla de negocio o puede
  omitir las reglas.

La comprobación también DEBE fallar si en esos mismos esquemas hay **un objeto que lea filas sin
pasar por las reglas**: una vista que no consulte con los permisos de quien la usa, una vista
materializada, o una función que corra con los privilegios de su dueño y no esté en una lista
cerrada escrita en la comprobación. En la lista solo pueden estar, si las reglas de la base las
necesitan, funciones auxiliares que solo responden sí o no sobre quien consulta (por ejemplo, si su
sesión sigue abierta) y no devuelven filas, y las operaciones que una decisión registrada aprobó: la
de registro del aviso (D-124), las de la ejecución recurrente (D-126, D-129) —incluidas las dos
lecturas del correo (HU-07.4)— y la que entrega el margen al consultor (D-143, D-146). Agregar una función a la lista es un cambio que se revisa en su
ticket (D-74). *Corregido el 02/12/2026, al construir HU-06.4: nombraba solo la de registro del
aviso, y las de la ejecución recurrente ya estaban en la lista desde HU-07.3.*

Corre en la integración continua en cada cambio. En el sistema en servicio, las únicas que omiten
las reglas para leer o escribir filas de negocio son la credencial del sistema, con las operaciones
de la ejecución recurrente, y las dos operaciones que una persona llama con su sesión: la de registro
del aviso y la que entrega el margen. Las dos corren con los privilegios de su dueño y por eso exigen
ellas mismas estas condiciones (especificación `aviso-inicio`, «Registrar el aviso»).

Origen: HU-03.CA-1, HU-03.CA-2, HU-03.CA-3.

**Límite declarado:** la comprobación de estructura prueba que la regla existe y que está escrita
como se pide (restrictiva, para toda orden y todo rol, con la función de organización al leer y al
escribir), no que se comporte bien. Que no deje pasar datos lo prueban los escenarios con dos
organizaciones.

*Cerrado en HU-03.3 (30/11/2026):* esos escenarios son
`tests/base/prueba-separacion-datos.py`, con dato en las dos organizaciones y **la lista de tablas
leída del catálogo**, con la misma regla de exclusión que la comprobación de estructura: una tabla
de negocio nueva entra sola en el recorrido. Por cada tabla y **por los dos lados** —la dirección de
A mirando B y la de B mirando A— van dos casos: ve al menos una fila propia y ninguna de la otra
organización. El positivo es parte del control y no un adorno: una tabla vacía, un pase sin permiso
de lectura o un filtro mal escrito dan cero igual que una regla que funciona, así que el caso **P2**
falla nombrando la tabla que no tenga dato sembrado en las dos. El mirador es la dirección porque es
el único rol que ve las ocho tablas de su organización: si el rol más amplio no cruza, ninguno cruza;
lo que cada rol ve dentro de su organización lo prueban las reglas por rol. El control de que lo que
corta sea la regla y no el vacío va **en dos pasos, y por tabla** —**P3b** y **P3c**, dentro de una
transacción que se deshace—: primero se **abren las permisivas manteniendo la restrictiva**, y la
fila ajena tiene que seguir **oculta**, que es la medición que señala a la restrictiva; después se
quita **además** la restrictiva, y la fila tiene que **aparecer**, lo que prueba a la vez que la
capa permisiva estaba abierta en el paso anterior. **P3a** comprueba antes que toda tabla tenga una
restrictiva que quitar, para que ningún paso pase por vacío.

*Corregido el 30/11/2026 por el hallazgo 3 —ALTO— de la ronda 1 de Thibaut sobre el tramo 7.* Aquí
se decía que P3 lo conseguía «quitada la restrictiva», y el código ya no hacía eso: quitaba **todas**
las reglas con el predicado de organización —la restrictiva y, en `organizacion`, también la
permisiva— y añadía una permisiva abierta, de modo que medía el efecto **conjunto** y no que la
restrictiva fuera la causa. El verde falso que quedaba, y que ahora se caza: una restrictiva en
`USING (true)` con su permisiva propia filtrando pasaba el control. **Medido el 30/11/2026** sobre la
base local, montando ese escenario exacto: el control viejo —que hoy es el paso 2— quedó en **verde**
y el paso 1 nuevo **falló**, mientras los casos normales seguían en verde; restaurada la regla, la
batería volvió a 71 de 71. Los escenarios «usuario
desactivado con pase vigente» y «pase de una sesión cerrada» se miran con datos en **todas** las
tablas, y en los dos no se ve **ninguna** fila, tampoco las propias. **Lo que esa prueba no cubre,
declarado:** la parte «ni cambia nada» de estos escenarios, porque en esta entrega el privilegio
corta toda escritura antes de mirar filas —un intento sobre una fila ajena y uno sobre una propia
fallan igual, con `permission denied`—, así que el caso no distinguiría organizaciones; eso lo
prueban las celdas de la matriz de HU-02.4, nueve por tabla de negocio, y cuando una tabla admita escritura su ticket agrega
el caso de cruce al cambiar.

#### Scenario: consulta directa a la base
- **DADO** dos organizaciones con datos
- **CUANDO** un usuario de la organización A consulta directamente cualquier tabla de negocio
- **ENTONCES** recibe solo filas de la organización A

#### Scenario: usuario desactivado con pase vigente
- **DADO** un usuario con `activo` en falso que conserva un pase emitido antes de desactivarlo
- **CUANDO** consulta directamente cualquier tabla de negocio de su organización
- **ENTONCES** no recibe ninguna fila y no puede cambiar ninguna

#### Scenario: pase de una sesión cerrada o vencida
- **DADO** una persona que cerró su sesión, o cuya entrada pasó de `sesion_dias` días, y conserva un pase que todavía no expira
- **CUANDO** consulta directamente cualquier tabla de negocio con ese pase
- **ENTONCES** no recibe ninguna fila y no puede cambiar ninguna

#### Scenario: la dirección tampoco cruza
- **DADO** un usuario con rol dirección en la organización A
- **CUANDO** intenta leer o cambiar una fila de la organización B por su identificador
- **ENTONCES** no recibe la fila y no cambia nada

#### Scenario: tabla nueva sin regla
- **CUANDO** una migración crea una tabla de negocio sin `organizacion_id` o sin regla
- **ENTONCES** la comprobación de estructura falla y nombra la tabla

#### Scenario: tabla en un esquema nuevo
- **CUANDO** una migración crea un esquema que no está en la lista cerrada de esquemas ajenos, con una tabla sin `organizacion_id`
- **ENTONCES** la comprobación de estructura falla y nombra la tabla

#### Scenario: vista o función que se salta las reglas
- **CUANDO** una migración crea una vista que no consulta con los permisos de quien la usa, una vista materializada, o una función que corre con los privilegios de su dueño y no está en la lista cerrada
- **ENTONCES** la comprobación de estructura falla y nombra el objeto

### Requirement: Separación por organización en el código

El sistema DEBE filtrar por la organización del usuario en toda consulta del código, en un solo
lugar, y responder ante un dato de otra organización igual que si no existiera.

Origen: HU-03.CA-1, HU-03.CA-3, HU-03.CA-4, D-59.

*Construido en HU-03.2 (25/11/2026):* el único lugar es `lib/datos/separacion.ts`, y lo prueba
`tests/unit/separacion.test.ts`, que además falla si un archivo de código del repositorio llama a
`.from(...)` o a `.rpc(...)` por fuera de ese módulo. Es una búsqueda en el texto: no ve una consulta
por `fetch` directo a la API de la base, ni un `from` sacado del cliente o llamado con `.call`
(límite declarado en el módulo). Las operaciones que se llaman como función, como el registro del
aviso, entran a este módulo con su ticket (HU-06.3). **Límite declarado:** se prueba con un cliente falso; con la base
real y dos organizaciones lo prueba HU-03.3.

*Cerrado en HU-03.3 (30/11/2026), y con una precisión que hay que leer:*
`tests/integration/separacion.test.ts` corre las mismas funciones contra la base local, con una
sesión de verdad y filas de dos organizaciones, recorriendo la constante `TABLAS` que el propio
módulo exporta —así, si el módulo añade una tabla, entra sola **en el recorrido**; la siembra se
escribe a mano, de modo que la primera tabla nueva entra sin dato y pone en rojo el caso de su
pareja, que es ruidoso a propósito pero no es cobertura automática (acotado el 30/11/2026 por el
hallazgo C10 de la revisión interna del tramo 7)—. Por cada tabla comprueba que llegan
filas propias y que ninguna de las que llegan es de la otra organización, y que una fila ajena
pedida por su identificador responde **exactamente** lo mismo que una que no existe, en código y en
mensaje. **Medido al construirlo:** con el filtro de organización del módulo quitado por completo,
esa suite **sigue en verde**, porque la regla de la base tapa el defecto; también sigue verde con la
clave de servicio en lugar de la anónima, porque el rol lo fija el pase del `Authorization` y no la
apikey. Es decir que **no prueba que el código filtre**: eso lo prueba `tests/unit/separacion.test.ts`
con el cliente falso, que con esa misma rotura pone cuatro casos en rojo, y la regla de la base por
sí sola la prueba `tests/base/prueba-separacion-datos.py` con su control en dos pasos, P3b y P3c. Lo que la suite de
integración aporta, y ninguna de las otras dos, es el resultado de punta a punta con el cableado
real —entrar con el cliente oficial, las cookies, la identidad que sale de la sesión y el pase de
verdad contra la base—: es la única que corre las dos capas juntas, así que es la que puede cazar un
defecto que aparezca en la unión y no en ninguna de las partes. La identidad de quien pregunta la entrega «Sesión
vigente» (HU-01.2), que la obtiene con `leerMiUsuario`: la única lectura del módulo que no sale
filtrada por organización, porque es la que la produce; la regla restrictiva de la base sigue
cortando.

#### Scenario: dato ajeno por su identificador
- **CUANDO** un usuario pide por su identificador un dato de otra organización
- **ENTONCES** la respuesta es la misma, en código y en mensaje, que la de un identificador que no existe

#### Scenario: dato propio
- **CUANDO** un usuario pide un dato de su organización que su rol le permite ver
- **ENTONCES** lo recibe

### Requirement: Reglas por rol en la base

El sistema DEBE limitar en la base, además de por organización, qué filas ve y cambia cada usuario:

| Tabla | Ve | Cambia |
|---|---|---|
| `usuario` | La propia · las de los consultores que supervisa, **o supervisó, aunque ya no tenga el rol** (riesgo aceptado, D-113) · todas las de su organización si es dirección | Nadie, en esta entrega |
| `usuario_rol` | Las propias · todas las de su organización si es dirección | Nadie |
| `cliente` | Los de las asignaciones que puede ver, **y los de las que tuvo como consultor o supervisor aunque ya no tenga el rol** (riesgo aceptado, D-136) · todos los de su organización si es dirección | Nadie |
| `asignacion` | Las que tiene como consultor **mientras conserve el rol consultor** · las que supervisa **mientras conserve el rol supervisor** · todas las de su organización si es dirección (D-118) | Nadie |
| `aviso_inicio` | Los de las asignaciones que puede ver | Nadie lo inserta directamente, tampoco el consultor dueño: lo crea la operación de registro de la base, llamada con su sesión, después de aplicar la regla (especificación `aviso-inicio`). Nadie edita ni quita |
| `parametro` | Los de su organización, si es dirección | Nadie |
| `no_reportado` | Los de las asignaciones que supervisa **quien tiene el rol supervisor** · todos los de su organización si es dirección. **El consultor no los ve, tampoco los suyos** | Nadie; los crea el sistema |
| `organizacion` | La propia | Nadie |

*Construido en HU-01.2 (25/11/2026):* las filas «la propia» de `usuario` y de `organizacion`, que
valen igual para todo rol y que «Sesión vigente» necesita: las personas pueden leer esas dos
tablas, y nada más que eso, y solo su propio usuario y su propia organización (migración
`20261125164000_sesion`, `tests/base/prueba-sesion.py`).

*Construido en HU-02.1 (27/11/2026):* el resto de esta tabla, en cinco reglas permisivas de solo
lectura —una por tabla: `usuario_rol`, `usuario`, `cliente`, `asignacion` y `aviso_inicio`— que se
suman a la restrictiva de separación, que sigue mandando. La de `usuario` va aparte de
`usuario_propio`, porque una migración ya unida no se edita. La columna «Cambia» se cumple por
permiso, no por regla: `authenticated` solo tiene `SELECT` sobre las cinco, así que todo cambio con
la sesión de una persona lo rechaza la base (migración `20261127140000_usuario_rol`;
`tests/base/prueba-usuario-rol.py`, 62 casos al construirse; **78 de 78** contados el 03/12/2026,
`H-6`).

**Cuatro funciones auxiliares entran en la lista cerrada de `supabase/comprobaciones/estructura.sql`**
(`tengo_rol(text)`, `supervisa_a(uuid)`, `puedo_ver_asignacion(uuid)` y `puedo_ver_cliente(uuid)`):
responden sí o no sobre quien consulta, no devuelven filas, y las reglas las necesitan porque sin
los privilegios de su dueño la regla de `usuario_rol` se preguntaría por `usuario_rol` y no
terminaría nunca. Agregarlas es el cambio que D-74 pide revisar en su ticket.

*Construido en HU-07.1 (29/11/2026):* las dos filas que faltaban, `parametro` y `no_reportado`, con
sus dos reglas permisivas de solo lectura, en la misma migración que crea las tablas, por la
Definition of Done de Migración/DB (migración `20261129011200_no_reportado`;
`tests/base/prueba-no-reportado.py`, 62 casos al construirse; **78 de 78** contados el 03/12/2026).
Con ellas llegan el escenario **«el consultor y el
reporte»** y la parte de `parametro` del escenario **«un consultor y los datos de sus compañeros»**,
que hasta hoy no tenían caso, y la parte de no reportados de los escenarios «un supervisor frente a
los supervisados de otro», «la dirección ve su organización» y «supervisor con asignación propia»,
que antes solo se podía comprobar sobre avisos y asignaciones. La regla de `no_reportado` **no usa
`puedo_ver_asignacion`**: esa función dice sí también al consultor de la asignación, y aquí el
consultor no ve nada; la condición pregunta por el supervisor de la asignación, escrita en la
propia regla, así que la lista cerrada de funciones con los privilegios de su dueño no crece.

*Construido en HU-06.3 (01/12/2026, ajuste D-118):* en las dos condiciones de `asignacion` el
**rol se exige además del vínculo**. Hasta hoy las dos decían `auth.uid() IN (consultor_id,
supervisor_id)` sin pedir ningún rol de aplicación, de modo que un antiguo supervisor —asignaciones
terminadas y el rol quitado— seguía viendo lo que supervisó y sus avisos: el candado que impide
quitar el rol solo rige **mientras** la asignación no ha terminado, y al terminar el vínculo
histórico queda en la fila. Es la misma forma que la ronda 1 del tramo 6 corrigió en
`no_reportado_por_rol`; con esto los tres sitios tienen un solo criterio. Se recrean la regla
`asignacion_por_rol` y la función `puedo_ver_asignacion(uuid)`, de la que cuelga
`aviso_inicio_por_rol` sin tocarla (migración `20261201070000_rol_en_la_asignacion`, con su
validación 1 a 1; `tests/base/prueba-usuario-rol.py`, casos N31, P26, N32 y P27, cada negativo con
su control para que no pase por una razón distinta de la que mide). **La dirección no cambia** y la
restrictiva de separación sigue mandando por encima.

**Lo que ese ajuste NO alcanza, y queda dicho:** `supervisa_a(uuid)` y `puedo_ver_cliente(uuid)`
siguen autorizando por el vínculo sin pedir rol, con la misma forma. D-118 nombra dos objetos y se
corrigieron esos dos —corrección mínima, paso 4 del control G6—; los otros dos los aceptó la
Dirección como riesgo con característica futura (**D-136**, 01/12/2026; «Riesgos aceptados»), con su
medición: N31 y N32 dejan ver en su detalle que el **cliente** sigue viéndose.

«Nadie» quiere decir ninguna persona con su sesión. La **ejecución recurrente** usa la credencial
del sistema, que no pasa por estas reglas y vive solo en el servidor. Los **datos de arranque** no la
usan: los escribe el rol con el que corren las migraciones (D-109).

> ✅ **Decidido el 28/11/2026 (D-109);** se presentó sin decidir el 27/11/2026, en la ronda 1 del
> tramo 5. El problema era que «credencial del sistema» nombraba aquí dos identidades distintas, y
> para los datos de arranque no pueden ser la misma: la `service_role` del servicio **no tiene
> `INSERT` sobre `usuario_rol`** —lo fija la fila 22 de
> `supabase/validaciones/20261127140000_usuario_rol.sql`— mientras que el rol con el que corren las
> migraciones sí.
>
> **Queda así:** los datos de arranque los escribe el rol de las migraciones, y «credencial del
> sistema» queda reservada para la identidad con la que el sistema **en servicio** se conecta. No
> añade ningún privilegio ni abre superficie nueva: es lo que ya ocurre con `asignacion`, donde
> `service_role` no tiene `SELECT`, `INSERT`, `UPDATE` ni `DELETE`, así que el patrón existía sin que
> nadie lo hubiera declarado. **Se descartó** darle `INSERT` sobre `usuario_rol` a `service_role`,
> porque contradiría la decisión ya tomada de que esa credencial no toca `aviso_inicio` —la comprueba
> la fila N37 de la validación— y abriría aquí lo que allá se cerró; y **se descartó** una identidad
> propia solo para arranque, que es más maquinaria y nadie la ha pedido.
>
> **Qué queda por hacer:** H-3, en el tramo 6, carga los roles de arranque con el rol de las
> migraciones. Esta decisión tenía que tomarse **antes** de construirlo, y por eso se tomó hoy.
>
> *Construido en H-3 (29/11/2026):* `supabase/seed.sql`, que la herramienta aplica al levantar la
> base y en cada `supabase db reset` **con el rol de las migraciones** (`postgres`), declarado en
> `supabase/config.toml`, `[db.seed]`. La decisión no quedó solo escrita: el caso **N5** de
> `tests/base/prueba-datos-de-arranque.py` comprueba que la credencial del sistema **no** puede
> escribir un rol, y su control **P6** que el rol de las migraciones sí — que es exactamente la
> razón por la que esta decisión existe.
**Esa credencial tampoco puede insertar avisos:** la base no le da el permiso (especificación
`aviso-inicio`, Datos). **El registro del aviso no la usa:** es una operación de la base que se llama con la sesión de la
persona, y que deduce el consultor y la organización de esa sesión (especificación `aviso-inicio`).

**Cada fila de esta tabla tiene sus casos de consulta directa a la base** en la matriz de
permisos: **para ver**, por cada situación, uno que la regla deja pasar y uno que rechaza; **para
cambiar**, como en esta entrega nadie cambia ninguna tabla, un intento rechazado de insertar, uno de
editar y uno de quitar, con cada rol. La separación entre organizaciones no basta: una regla por rol demasiado amplia deja ver
datos dentro de la misma organización sin que ninguna prueba entre organizaciones falle.

Origen: HU-02.CA-1, CA-2, CA-3, CA-4, CA-5, CA-6, CA-7, CA-8, CA-10; D-62 para el consultor y el
reporte.

#### Scenario: un consultor frente a otro
- **DADO** dos consultores de la misma organización, cada uno con su aviso de hoy
- **CUANDO** uno consulta directamente la tabla de avisos
- **ENTONCES** recibe solo el suyo

#### Scenario: un supervisor frente a los supervisados de otro
- **DADO** dos supervisores de la misma organización
- **CUANDO** uno consulta avisos, asignaciones y no reportados
- **ENTONCES** recibe solo los de las asignaciones que él supervisa

#### Scenario: la dirección ve su organización
- **CUANDO** un usuario con rol dirección consulta avisos, asignaciones y no reportados
- **ENTONCES** recibe todos los de su organización y ninguno de otra

#### Scenario: el consultor y el reporte
- **DADO** un consultor que hoy fue reportado
- **CUANDO** consulta directamente la tabla de no reportados
- **ENTONCES** no recibe ninguna fila

#### Scenario: ninguna persona escribe un aviso directo en la base
- **CUANDO** un usuario de cualquier rol, incluido el consultor dueño de la asignación, intenta insertar un aviso directamente en la base con su sesión
- **ENTONCES** la base lo rechaza

#### Scenario: supervisor con asignación propia
- **DADO** un supervisor que además es consultor de una asignación
- **CUANDO** consulta los avisos
- **ENTONCES** ve el de su asignación y los de sus supervisados, y ninguno más

#### Scenario: un consultor y los datos de sus compañeros
- **DADO** dos consultores de la misma organización
- **CUANDO** uno consulta directamente las tablas `usuario`, `usuario_rol` y `parametro`, e intenta cambiar una fila de `usuario`, `asignacion` o `parametro`
- **ENTONCES** de `usuario` y `usuario_rol` recibe solo las suyas, de `parametro` ninguna, y la base rechaza todo cambio

#### Scenario: el antiguo supervisor
- **DADO** quien supervisó asignaciones ya terminadas, a quien se le quitó el rol supervisor y que conserva el rol consultor
- **CUANDO** consulta directamente las asignaciones y los avisos
- **ENTONCES** no recibe ninguna de las que supervisó ni sus avisos

#### Scenario: el antiguo consultor
- **DADO** quien fue consultor de una asignación ya terminada, a quien se le quitó el rol consultor y que conserva el rol supervisor
- **CUANDO** consulta directamente las asignaciones y los avisos
- **ENTONCES** no recibe la que fue suya ni su aviso

#### Scenario: el rol intacto con la asignación terminada
- **DADO** quien conserva su rol y cuyas asignaciones ya terminaron
- **CUANDO** consulta directamente las asignaciones y los avisos
- **ENTONCES** las sigue recibiendo: lo que cierra el acceso es la falta del rol, no el fin de la asignación

### Requirement: Autorización en el código

El sistema DEBE decidir en un solo lugar del código qué puede cada rol, con dos respuestas distintas:

- **Dato que la persona no puede ver** —de otra organización, de otro consultor, de los
  supervisados de otro—: responde igual que si no existiera (D-67).
- **Operación que su rol no permite:** responde con un mensaje en español que dice que no tiene
  permiso, y no deja ningún cambio.

Origen: HU-02.CA-2, CA-5, CA-7, CA-8, CA-9; D-67.

**Límite declarado:** en esta entrega la única operación de escritura es registrar el aviso. Cargar
datos, desactivar y cambiar un parámetro no existen; la regla queda escrita y se prueba cuando
cada operación se construya.

*Construido en HU-02.2 (29/11/2026):* `lib/autorizacion/permisos.ts` es ese único lugar. **Su
decisión es pura** —no importa nada de Next, no abre conexiones y todo lo que decide es función de
sus argumentos—, así que se prueba entera sin levantar nada (`tests/unit/autorizacion.test.ts`); el
fichero sí tiene una frontera de E/S, `misRoles`, que lee los roles por el cliente que se le pasa y
puede fallar por la base. La compuerta que usa la decisión es `lib/autorizacion/exigir.ts`, y
convierte en lo que la persona ve **dos de las tres respuestas**: sin sesión, al desvío de siempre;
y **dato ajeno, `notFound()`**, que es la misma página que un dato inexistente —D-67 cumplido por el
marco y no por un texto parecido—. **La tercera, sin permiso, todavía no:** se lanza un error que
corta antes de cualquier cambio, y el mensaje en español **no llega a la persona** — lo convierte en
respuesta HU-02.3, que el recorte v5 dejó fuera (ver el límite de abajo). La respuesta del dato ajeno
**se reutiliza** del módulo de separación (`NO_EXISTE`), para que sea una en todo el sistema y no
dos parecidas. **Los roles se leen solo si la decisión los necesita** (`necesitaRoles`): una
operación de «cualquiera» rol no paga esa consulta ni hereda su modo de falla
(`tests/unit/compuerta.test.ts`).

*Corregido en la ronda 1 de la revisión del tramo 6 (29/11/2026), y escrito aquí porque lo que
decía antes afirmaba más de lo que el código sostiene:*

- **Decía que `permisos.ts` es «puro —no importa nada de Next ni toca la base—».** `misRoles` vive
  ahí y lee la base por el cliente inyectado: la decisión es pura, el fichero no del todo (hallazgo
  6 de la corrida 1).
- **Decía que la operación no permitida «responde con mensaje en español y 403».** Lanzar
  `ErrorSinPermiso` no hace que el marco responda 403 **ni que el mensaje llegue a la persona**:
  `codigo` es el código que la decisión lleva, el error sale como un fallo no controlado del
  servidor, y convertirlo en respuesta es HU-02.3, que el recorte v5 dejó fuera. Hallazgo 1 de la
  corrida 1 y 2 de la corrida 2, en las dos.

  **⛔ ESCENARIO «OPERACIÓN NO PERMITIDA»: NO CUMPLIDO TODAVÍA, y se declara así en vez de darse por
  cumplido.** El escenario pide dos cosas —«**ENTONCES ve el mensaje de falta de permiso** y no se
  crea nada»— y hoy **solo la segunda** está garantizada: se corta antes de cualquier cambio. La
  primera la construye **HU-02.3** (HU-02.CA-11, fuera del recorte v5) y **no hay ticket de esta
  entrega que la haga verdad**. *La primera versión de esta respuesta citaba el escenario por su
  segunda mitad y lo declaraba cumplido: lo cazó la revisión interna del paso 7 el 29/11/2026, y era
  exactamente el defecto que esta misma ronda estaba castigando — afirmar más de lo que el código
  sostiene.* Atenuante, no excusa: **el camino no se alcanza en esta entrega**, porque ninguna
  operación construida se rechaza por rol; la primera con regla de rol es registrar el aviso, en
  HU-06.3 (tramo 8). Quien tome HU-06.3 sin HU-02.3 deja el escenario incumplido y visible.
- **La batería que recorre el código solo mira `app/`,** y ese alcance no estaba declarado: una
  acción del servidor expuesta desde otro sitio no tendría fila y la batería seguiría en verde. Se
  declara, y además se vigila: el caso **N15** falla si aparece un módulo de acciones del servidor
  fuera de `app/`. Las celdas de HU-02.4 no cerrarían ese hueco por sí solas —una operación que
  nadie descubre no genera celda—; lo que de verdad respalda es que **las reglas de la base cortan
  igual**, y esas no dependen de descubrir la acción. Hallazgo 2 de la corrida 1 y 3 de la corrida 2.

**El orden de las dos preguntas es parte de la regla:** primero el rol, después el dato. La
respuesta del rol no depende del dato, así que darla primero no revela nada de él; al revés, a quien
su rol no le permite la operación se le contestaría «no existe» o «no tienes permiso» según si el
dato está ahí, que es justo lo que D-67 evita. Lo fija el caso **P3**, y es el único que lo fija: al
invertir el orden en una copia mutada del módulo, los demás casos siguieron en verde.

**Nada se permite por omisión:** una operación que no está en el catálogo no se decide, se detiene
con mensaje nuestro (caso N5). La regla de registrar el aviso —solo el consultor, y solo sobre lo
propio— ya está escrita y probada aunque la operación no exista hasta HU-06.3: es lo que pide el
límite de arriba.

**Costo declarado, y su salida:** en una página del grupo con sesión se lee la sesión **dos veces**
—una el layout del grupo, que es la compuerta por construcción, y otra la compuerta de
autorización—, más una lectura de los roles. Son dos llamadas al servicio por página, no una (D-76
valida la sesión en cada petición). No se quita la compuerta del layout para ahorrarla, porque es la
que impide que una página nueva se olvide de la sesión. La salida es memorizar la lectura por
petición, y va a la lista de versiones futuras (D-48).

#### Scenario: dato ajeno dentro de la organización
- **CUANDO** un consultor pide por su identificador el aviso de otro consultor de su organización
- **ENTONCES** la respuesta es la misma que la de un identificador que no existe

#### Scenario: operación no permitida
- **CUANDO** un supervisor sin asignación propia intenta registrar un aviso
- **ENTONCES** ve el mensaje de falta de permiso y no se crea nada

#### Scenario: nadie avisa por otro
- **DADO** un supervisor, o una dirección, y un consultor al que supervisa
- **CUANDO** pide registrar un aviso
- **ENTONCES** el aviso nunca queda a nombre del consultor: la petición no dice de quién es, y el sistema solo registra el de quien la hace

#### Scenario: operación permitida
- **CUANDO** un consultor registra el aviso de su asignación pendiente
- **ENTONCES** se acepta

### Requirement: Matriz de permisos

El sistema DEBE tener una batería de pruebas con una fila por operación y una columna por
**situación**, y en cada celda un caso permitido o uno rechazado según corresponda. Las columnas no
son los tres roles a secas, porque el permiso depende también de la relación con el dato: sin
sesión · consultor sobre lo suyo · consultor sobre lo de otro · supervisor sobre un supervisado ·
supervisor sobre el supervisado de otro · supervisor o dirección sobre su asignación propia ·
supervisor o dirección sin asignación propia · dirección sobre su organización · cualquiera sobre
otra organización. **De dónde salen las operaciones:** de recorrer el código —toda ruta y toda
acción del servidor que la aplicación expone—, no del lugar de autorización (requisito
«Autorización en el código»), que no conocería una operación que lo salte. La batería falla si una
de ellas no tiene fila en la matriz o no pasa por ese lugar. Las dos excepciones de «Sin sesión no
se ve ni se registra nada» —la entrada y la operación interna de la ejecución recurrente— tienen su
fila, pero no pasan por ese lugar: se protegen como dice ese requisito, y la batería las conoce por
nombre. **De dónde salen las tablas:** de la
misma lista de tablas de negocio que recorre la comprobación de estructura, no de la tabla escrita
en «Reglas por rol en la base»; una tabla de negocio que falte en esa tabla hace fallar la batería.
Toda operación nueva agrega su fila, y toda tabla nueva sus casos, en el mismo cambio que la crea.

Origen: HU-02.CA-1 a CA-8; Definition of Done de los tickets de tipo Endpoint/API y Migración/DB.

*Estado en HU-02.1 (27/11/2026), tras la ronda 1 de su revisión:* de la parte de **tablas** de este
requisito, la tabla que el ticket crea —`usuario_rol`— tiene sus nueve celdas de escritura (las tres
operaciones por cada uno de los tres roles) **enumeradas**, no elegidas a ojo, y el caso **N30** de
`tests/base/prueba-usuario-rol.py` hace fallar la batería nombrando la celda que falte. Las tres
celdas que había antes —N10, N11 y N12— se conservan porque las cita la respuesta de la ronda.

~~**Lo que falta, declarado:** las otras cinco tablas de negocio (`organizacion`, `usuario`,
`cliente`, `asignacion`, `aviso_inicio`) **no** tienen sus nueve celdas cada una; tienen una muestra
que nació en los tramos 2 a 4, y no hay comprobación de completitud para ellas. Son 45 celdas, y
completarlas no lo pidió ningún ticket de este tramo: queda a decisión de la Dirección si entra
antes de cerrar la entrega o como ticket propio, y mientras tanto es un riesgo aceptado.~~
**RESUELTO en HU-02.4 (29/11/2026): ya no faltan las celdas de ESCRITURA.** Se conserva tachado, no
se borra. *Acotado el 30/11/2026 por el hallazgo **B11** de la revisión interna del tramo 7: decía
«ya no faltan» a secas, y lo completado son las celdas de escritura —insertar, editar y quitar—, que
es lo que la matriz recorre. La mitad **«ver»** de este requisito no la cierra esta batería y no
tiene mecanismo de completitud propio: lo que la cubre hoy es `tests/base/prueba-separacion-datos.py`
—por cada tabla de negocio del catálogo y por los dos lados, ve lo propio y no lo ajeno, con su
control en las ocho tablas— más las pruebas por tabla de cada tramo, y ninguna de las dos enumera
«ver × cada rol × cada tabla» como la matriz enumera la escritura. **Queda declarado como lo que
falta**, en el mismo lugar y con la misma forma que tenía lo anterior: no lo pidió ningún ticket de
este tramo, y es decisión de la Dirección si entra antes de cerrar la entrega o como ticket propio.*
Lo que sí
estaba cubierto para las seis tablas desde entonces es el privilegio: la validación 1 a 1 comprueba
que `authenticated` solo tenga `SELECT` sobre las cinco tablas con reglas y que `anon` no tenga
nada, y las nueve celdas de `usuario_rol` se rechazan con «permission denied», no por una regla —
así se ve que «Cambia: nadie» se cumple por privilegio.

*Completada en HU-02.4 (29/11/2026) la parte de **tablas** de este requisito, después de corregir
el hallazgo 4 como exige D-108:* `tests/base/prueba-matriz-permisos.py` intenta las **nueve celdas
de escritura de cada tabla de negocio** —tres operaciones por cada uno de los tres roles de
persona— y exige que el rechazo diga «permission denied», no cualquier error. Son **72 celdas sobre
las ocho tablas**, las 45 que faltaban incluidas. **La lista de tablas la da el catálogo**, con la
misma regla de exclusión que la comprobación de estructura y no una lista escrita en la prueba, que
es lo que este requisito pide: una tabla de negocio nueva entra sola en la matriz, y el caso **P2**
la nombra si aparece o desaparece sin declararse. **Cada sentencia pide un solo privilegio** —
`default values` para insertar, `where false` para editar y quitar—: el motor comprueba el
privilegio antes de mirar filas, y eso es lo que permite que no dependan de la forma de cada tabla,
pero un `permission denied` no dice **cuál** de dos privilegios faltó, así que una sentencia que
pidiera dos dejaría pasar la celda con el de escritura abierto. El caso **P1** clava las dos listas
literales del requisito —si alguien quita una operación, la batería se pone roja en vez de encoger
los dos lados de la resta, que era el hallazgo 4—, el caso **P4** comprueba que las **24
sentencias** midan algo —con el privilegio abierto dentro de una transacción que se deshace, la
celda deja de decir que la cortó el privilegio— y el caso **P5** vuelve a medir que P4 no dejó
ninguno abierto.

*Al día el 03/12/2026 (D-142, `H-6`):* con `turno_de_ejecucion` (HU-07.3, D-126) las tablas de
negocio son **nueve**: la matriz tiene **81 celdas** y P4 recorre **27 sentencias**. Los números
de las notas fechadas de este requisito —72 celdas, ocho tablas, 24 sentencias— son los de su
fecha y se conservan como historia. P4 ya no escribe su total: lo **calcula** de las tablas del
catálogo y de las operaciones, para que no caduque con la próxima tabla. Visto el 03/12/2026: daba
«24 de 24» recorriendo 27; ahora da «27 de 27», y con el control roto a propósito en una sentencia,
«26 de 27» en rojo.

*Corregido el 30/11/2026 por los hallazgos **B2** y **B4** de la revisión interna del tramo 7.* La
sentencia de insertar era `insert into t select * from t where false`, que necesita INSERT **y**
SELECT: medido sobre `public.cliente` con INSERT concedido y SELECT revocado, la celda seguía en
verde. Y P4 afirmaba que con el privilegio abierto la orden «pasa», cosa que solo era cierta porque
aquella sentencia no insertaba ninguna fila; con la corregida la corta la **regla**, que es un
rechazo legítimo. Lo que el control necesita no es que la orden pase, sino que la celda se ponga
roja, y eso es lo que afirma ahora, sobre las 24 sentencias y con el mismo pase que ponen las
celdas. Con el privilegio cerrado —el estado de hoy— las dos sentencias dan lo mismo: las 72 celdas
no se movieron.

**Límite declarado de esa matriz:** los tres roles de persona comparten el mismo rol de la base,
`authenticated`, así que las nueve celdas de una tabla son la misma comprobación de privilegio
repetida tres veces. Se hacen igual porque lo que vigilan es que nadie abra ese privilegio más
adelante, a los tres a la vez o a uno solo, que es la única palanca que este requisito les
reconoce.

**El rol de la aplicación no viaja en el pase**, y conviene decirlo porque es lo que hizo falsa la
versión anterior de este límite: lo lee `public.tengo_rol(text)` de la tabla `public.usuario_rol`
por `auth.uid()` —migración `supabase/migrations/20261127140000_usuario_rol.sql`, líneas 131 a 142,
leída el 30/11/2026—, y el pase solo trae `role: "authenticated"`, que es el rol de la **base**.

**Y LOS TRES ROLES DE LA APLICACIÓN SÍ SE EJERCITAN** *(30/11/2026, hallazgo de la matriz de la
ronda 2 de Thibaut sobre el tramo 7)*. Hasta esa ronda las tres cuentas de
`tests/base/prueba-matriz-permisos.py` **no** se insertaban en `public.usuario` ni en
`public.usuario_rol`, así que ninguna tenía rol de aplicación y los tres nombres que rotulan cada
caso —`…direccion.insertar` y sus pares— nombraban un rol que el caso no establecía: las 72 celdas
no ejercitaban «con cada uno de los tres roles» como pide la letra de este requisito. La ronda 1
**reconoció** esa ausencia aquí y en la cabecera de la batería, y **reconocerla no la cerraba**: un
requisito no se cumple con una nota que dice que no se cumple. Hoy la batería crea una organización,
mete a las tres personas en `public.usuario` y le da a cada una su fila de `public.usuario_rol`, y el
caso **P6** lo comprueba **antes** de medir una sola celda —con el pase de cada persona, a través de
`public.tengo_rol`, y en sus dos caras: que cada una tenga el suyo y no tenga los otros dos—. Visto
fallar primero sin el alta de roles: las tres daban `f, f, f`. Las 72 etiquetas corresponden ahora al
estado probado.

*Lo que queda en pie es el límite del párrafo de arriba, y solo ese:* los tres roles comparten el
rol de la base, así que las nueve celdas de una tabla siguen midiendo el mismo privilegio tres
veces. Eso no es un hueco —es la palanca que el requisito les reconoce—; lo que cambió es que el
estado medido es el que el nombre dice.

*Corregido el 30/11/2026 por el hallazgo 7 de la ronda 1 de Thibaut sobre el tramo 7.* La versión
anterior de este límite lo justificaba con que «el rol de la aplicación viaja en el pase, no en la
conexión», y eso es falso. El hallazgo **B6** de la revisión interna del tramo 7 ya lo había
corregido en la cabecera de `tests/base/prueba-matriz-permisos.py` (`7acbb1e`), pero la corrección
no llegó a esta especificación, que es la que gobierna: la afirmación falsa siguió viva aquí cinco
commits más. Dar por cubierto un requisito con una razón equivocada era el defecto de fondo —la
razón era la que sostenía que no hacía falta más—, y una corrección que solo alcanza al código deja
en pie justo la pieza que un lector consulta primero.

*Y la capa que faltaba, vista por la ronda 2:* esa corrección arregló **la razón** y dejó **el
hueco**. Escribir bien por qué algo no está cubierto es necesario y no es cubrirlo; con el hueco
declarado en dos sitios, el encargo de la ronda 2 lo dio por cerrado. **Las dos rondas tienen la
misma forma: tratar la descripción del defecto como si fuera su corrección.**

*Construida en HU-02.2 (29/11/2026) la parte de **operaciones** de este requisito:* el catálogo de
`lib/autorizacion/permisos.ts` tiene una fila por ruta y por acción del servidor, y
`tests/unit/autorizacion.test.ts` **recorre `app/` en las dos direcciones**: una ruta o una acción
sin fila hace fallar la batería y la nombra (casos P9 y N10), y una fila que quedó nombrando algo
que ya no está también (caso P10, el cruce inverso). El caso **N11** comprueba que toda operación
construida pase por el lugar de autorización, y las **dos excepciones** del requisito —la entrada y
la ejecución recurrente— están en el catálogo por nombre. El control **P11** exige que las
operaciones que no pasan por ahí sean **exactamente las de una lista enumerada**
(`FUERA_DE_LA_AUTORIZACION`), y que entre ellas estén nombradas las dos excepciones. Las operaciones
salen de recorrer el código, como pide el requisito, no del lugar de autorización.

*Corregido en la ronda 1 del tramo 6:* P11 solo pedía «al menos dos», así que una **tercera**
operación podía declararse con `excepcion: "la entrada"` y `porLaAutorizacion: false`, saltarse la
compuerta y dejar la batería entera en verde —N11 la excluye por tener excepción y P6 solo mira que
el nombre de la excepción sea uno de los dos—. Eso rompía «Hay dos excepciones y no hay más».
Hallazgo 3 de la corrida 1. Enumerar en vez de contar es el mismo criterio de las nueve celdas por
tabla.

**Límite declarado de ese recorrido:** son búsquedas en el texto, no un análisis del código, y
**solo recorren `app/`**. No ven una acción escrita como constante con función flecha, ni una ruta
paralela o interceptada —formas que esta entrega no usa—, y la comprobación de «pasa por la
autorización» corta el trozo de cada función por el siguiente `export`, así que una función envuelta
en otra no se separaría. Cada límite tiene su control en la prueba, y el del directorio tiene el
caso **N15**, que falla si aparece un módulo de acciones del servidor fuera de `app/`.

*Corregido en la ronda 1 del tramo 6:* el alcance `app/` no estaba declarado, y aquí decía que «lo
que cierra el hueco de verdad es la parte de celdas de esta misma matriz, en HU-02.4». Eso afirma
más de lo que las celdas hacen: **una operación que nadie descubre no genera ninguna celda**, así
que las celdas no pueden cerrar el hueco del descubrimiento. Lo que respalda ese hueco son **las
reglas por rol de la base cuando la acción actúa con la sesión de la persona**, que es como actúan
todas las construidas que exigen sesión: ahí la regla corta sin necesidad de descubrir la acción.
*(Precisado el 09/12/2026, revisión interna de la ronda 2 del tramo 10: decía «todas las
construidas», y la entrada no exige sesión y la ejecución recurrente usa la credencial del sistema.)* Y lo vigila N15.
Hallazgo 2 de la corrida 1 y 3 de la corrida 2, en las dos.

**Y lo que ese respaldo NO cubre, dicho porque la primera redacción de esta corrección lo callaba:**
frente a la **credencial del sistema** las reglas de fila no respaldan nada, porque ese rol lleva
`rolbypassrls` y se las salta por definición. Una acción no descubierta que la usara no la cortaría
ninguna regla. Hoy no puede ocurrir por otra razón —la aplicación rechaza al arrancar una clave
secreta puesta en el cliente—, que es un hecho del arranque y no de las reglas, y la única operación
prevista con esa credencial es la ejecución recurrente, que está en el catálogo como excepción. *Lo
cazó la revisión interna del paso 7 el 29/11/2026, midiendo `rolbypassrls` en el motor: era la misma
familia que esta ronda estaba castigando.*

**Lo que falta de la parte de operaciones, declarado el 09/12/2026 (D-158, riesgo aceptado):** el
primer párrafo de este requisito pide, en cada celda de operación × situación, un caso permitido o
uno rechazado, y la batería de operaciones **no recorre las celdas**. Prueba que cada operación
tenga su fila y pase por el lugar de autorización, y prueba la decisión por piezas, con un caso que
pasa y uno que se rechaza en cada una. Medido ese día en el catálogo: de siete operaciones, tres no pasan por
la autorización —las dos excepciones, la entrada con dos filas—. De las cuatro que sí pasan, la raíz
no exige sesión y solo desvía al inicio; «ver el inicio» y «cerrar la sesión» exigen sesión con
cualquier rol y tienen alcance «ninguno», que quiere decir que la decisión no mira un dato, no que no
lean ninguno —lo que «ver el inicio» lee lo filtran las reglas de la base—; y la única que depende
del rol y del alcance es «registrar el aviso». *(Precisado el mismo 09/12/2026 por los hallazgos 3 y
4 de la ronda 2 de Thibaut sobre el tramo 10: decía «tres más permiten a cualquier rol con sesión sin
actuar sobre un dato», y la raíz no exige sesión.)* Lo que no se cubre es que dos piezas
correctas se combinen en un permiso equivocado en una celda concreta. Lo que lo cubre mientras
tanto, y la característica futura, en «Riesgos aceptados». Lo vio una sospecha de la respuesta a la
ronda 1 de Thibaut sobre el tramo 10, al corregir el hallazgo 6: hasta ese día ni este requisito ni
el `readme.md` lo decían.

#### Scenario: operación sin fila
- **CUANDO** existe una ruta o acción del servidor sin fila en la matriz, o que no pasa por el lugar de autorización
- **ENTONCES** la batería falla y nombra la operación

#### Scenario: celda rechazada que pasa
- **CUANDO** un rol consigue ejecutar una operación que la matriz marca como rechazada
- **ENTONCES** la batería falla

#### Scenario: tabla sin sus casos de consulta directa
- **CUANDO** una tabla de negocio —de las que recorre la comprobación de estructura, esté o no en el requisito «Reglas por rol en la base»— no tiene en la batería su caso permitido y su caso rechazado de ver por consulta directa, o sus intentos rechazados de insertar, editar y quitar con cada rol
- **ENTONCES** la batería falla y nombra la tabla y el caso que falta

## Decisiones de diseño

| Punto | Decisión | Fundamento |
|---|---|---|
| E-3 · ¿capa propia de acceso? | **No hay capa propia para entrar:** la entrada llama al servicio de autenticación desde el servidor. Lo propio es el requisito «Sesión vigente», que vive en el servidor y forma parte de HU-01.2. No nace ticket nuevo | El servicio ya resuelve credenciales, cierre y renovación (pruebas P1, P2 y P5). Cuando se construya la recuperación (HU-01.4 y HU-01.5) sí hará falta un paso propio: el servicio envía el correo de recuperación a una cuenta bloqueada (prueba P4) |
| Desactivación | El estado activo lo comprueba el sistema —en «Sesión vigente» y en las reglas de la base—, no el bloqueo del servicio | El bloqueo del servicio no corta el pase ya emitido (prueba P4) |
| Sesión por cookie | La sesión viaja en una cookie que gestiona el cliente oficial del servicio para el servidor; no hay pase en cabecera | El único cliente es la aplicación web |
| Identidad ante la base | Cada petición consulta la base con el pase de la persona que la hace, a través del cliente oficial del servicio. El sistema no mantiene conexiones propias a las que les ponga la identidad a mano | Así no hay identidad que pueda quedar heredada de una petición a otra |
| Cuándo se toma la hora al entrar (tramo 6, 29/11/2026) · D-112 | `entrar` recibe un **reloj** (`() => Date`) y lo lee **después** de que el servicio emite el pase, no al llamar | El servicio tarda en emitir el pase y le anota el segundo entero en que lo emitió (GoTrue v2.192.0, `internal/models/sessions.go:390`, `.Unix()` trunca; leído el 29/11/2026). Una hora tomada antes es anterior al pase, así que al cruzar un salto de segundo el pase nacía «en el futuro» y la condición del plazo lo rechazaba: credenciales correctas y mensaje único, en 3 de 22 corridas de la suite de integración. Con el reloj leído después, el desorden **dentro de un mismo reloj** se cierra; el desfase entre el reloj del servicio y el de este servidor no, y ese límite queda declarado en el requisito. Un instante inyectado no servía: dejaría a las pruebas tomando el tiempo antes del pase y a producción después, y ninguna prueba con tiempo inyectado volvería a ver este fallo (casos P21 y N39) |
| Qué clave del servicio se acepta (HU-01.3, corregido el 27/11/2026) | Solo la que se **reconoce** como pública: el pase cuyo rol es `anon`, o la que empieza por `sb_publishable_`. La del sistema —el pase `service_role` o la que empieza por `sb_secret_`— se rechaza por su nombre, y una clave que no se puede identificar también. Lo comprueba `instrumentation.ts` al arrancar el servidor, antes de atender a nadie, y además `lib/sesion/entorno.ts` en cada petición | Los dos errores no cuestan igual: una clave pública legítima de un formato futuro que se rechace detiene el arranque con un mensaje que dice qué se esperaba, y se ve enseguida; una clave secreta de un formato futuro que se acepte viaja al navegador y omite las reglas de la base, y eso no se ve nunca. Por esa asimetría la lista cerrada va del lado de lo aceptado. Antes solo se rechazaba el pase `service_role`, así que una `sb_secret_` —que según la documentación del servicio, consultada el 27/11/2026, omite las reglas igual que `service_role`— pasaba como pública (revisión del tramo 5, ronda 1) |

## Riesgos aceptados

| Riesgo | Decisión | Qué lo cubre mientras tanto |
|---|---|---|
| Las reglas por rol de `cliente` y `usuario` —por `puedo_ver_cliente(uuid)` y `supervisa_a(uuid)`— autorizan por el **vínculo**, sin exigir además el rol: quien deja de ser consultor o supervisor sigue viendo el cliente de las asignaciones que tuvo, y quien deja de ser supervisor, la fila de `usuario` de los consultores que supervisó; quitarle el rol no revoca ese acceso. *Nombraba también `asignacion` y `aviso_inicio`: D-118 las cerró el 01/12/2026* | D-113, acotada por D-118: la fila de `usuario`. **D-136** (01/12/2026): la de `cliente` | El disparador de `usuario_rol` impide quitar el rol mientras la persona tenga, como consultor o como supervisor, una asignación sin terminar, así que solo queda alcanzable el histórico; el alcance se limita a los clientes de las asignaciones que tuvo, a los consultores que supervisó de verdad y a su organización; nadie cambia ninguna tabla en esta entrega; y la cuenta se puede desactivar. **Lo que menos cubierto queda** es la regla de `usuario`, que no devuelve un informe viejo sino una fila viva con `nombre`, `correo` y `telefono`. Exigir el rol —un solo `AND` con `public.tengo_rol`— está en la lista de versiones futuras |
| Un desfase entre el reloj del servicio de autenticación y el de este servidor puede hacer que el pase nazca «en el futuro» al entrar, y la regla sin tolerancia lo rechaza: credenciales correctas y mensaje único | D-112 | Leer el reloj con el pase ya emitido cierra el término que domina contra la base local; contra un servicio remoto queda el desfase, acotado por la sincronización horaria de las dos máquinas. **En esta entrega no se mide** (D-145): se mide contra el servicio gestionado al desplegar, que es donde importa; si aparece, la salida sería una tolerancia explícita del tamaño del desfase admitido, declarada como tal y no como un «siempre» |
| La versión del servicio de autenticación no la fija este repositorio: la elige la herramienta `supabase`, así que las afirmaciones ancladas a GoTrue v2.192.0 pueden caducar sin que nada lo delate | D-112 | Hoy nada: la versión es la **observada** en el contenedor el 29/11/2026. Lo que lo cubriría es una comprobación que lea la etiqueta de la imagen y falle si no es la declarada, propuesta como característica futura. Mientras tanto, toda afirmación sobre esa dependencia cita versión, archivo y línea, de modo que se puede volver a comprobar a mano |
| El servicio limita los intentos de entrada por dirección IP y no por cuenta (E-4) | D-72 | El límite por IP que el servicio declara en su documentación (comprobación documental de HU-01.6). **No se ha probado:** la prueba local no lo cubrió, y **en esta entrega sigue sin probarse** (D-145). Al desplegar se comprueba en el servicio gestionado, y también **qué dirección ve el servicio**: la entrada la llama el servidor (E-3), y si el servicio ve la del servidor, el límite es uno solo para todos y alguien podría agotarlo y bloquear la entrada de todos |
| El tiempo de respuesta de la entrada delata si un correo tiene cuenta (E-8) | D-77 | El mismo límite por IP, con la misma salvedad: documentado, no probado; se comprueba al desplegar, fuera de esta entrega (D-145) |
| Lo comprobado del servicio lo fue en una instancia local, no en la gestionada | HU-01.6, D-145 | Nada en esta entrega: no hay despliegue. Al desplegar se repiten contra el servicio gestionado las pruebas P1, P2 y P5 de HU-01.6, antes de operar con datos reales |
| Si la credencial del sistema cambia el correo de una cuenta en el servicio y no reescribe el usuario, `usuario.correo` queda viejo y la base no lo detecta | D-87, acotado por D-103 | Los correos no se cambian: solo un error de captura, excepcional y una sola vez, y lo corrige la credencial del sistema. La persona no puede cambiar el suyo: la base rechaza la solicitud (D-103; `tests/base/prueba-usuario.py`, caso N9). El sistema no ofrece cambiar el correo, y la base comprueba la coincidencia cada vez que se escribe el usuario |
| El momento de entrada que usa «Sesión vigente» es un campo del pase que la documentación del servicio no describe; una actualización del servicio podría cambiarlo | D-85 | La prueba P5 lo comprobó en local; en el servicio gestionado se repite al desplegar, fuera de esta entrega (D-145); si el campo falta, la sesión se trata como vencida, nunca como vigente |
| `sesion_abierta()` mira la hora del inicio de cada consulta: una consulta que empezó antes del fin fijado de la sesión conserva su respuesta hasta terminar | D-102 | La siguiente consulta ya mira la hora nueva (casos N32 y P7 de `tests/base/prueba-acceso-organizacion.py`), y una consulta por la API no dura más de 8 segundos: es el tiempo máximo que la base local trae configurado para `authenticator`, el rol con que entra la API, y para `authenticated` (lo comprueba en cada corrida el caso P9, en la base local; en el servicio gestionado no se ha comprobado). Entra en las características a considerar en versiones futuras (D-48): comprobar ese tiempo máximo en el servicio gestionado, o dejarlo fijado por una migración |
| La parte de **operaciones** de «Matriz de permisos» no tiene un caso por cada operación y cada situación: una combinación de piezas correctas que dé un permiso equivocado en una celda no la ve ninguna prueba | **D-158** (09/12/2026) | La decisión es una función pura y cada pieza —rol, sesión, alcance sobre el dato, nada por omisión— tiene su positivo y su negativo en `tests/unit/autorizacion.test.ts`; la batería sí exige la fila de toda operación y su paso por el lugar de autorización; las reglas por rol de la base cortan por su cuenta a quien lee o escribe con su sesión, y la credencial del sistema, que las salta, solo la tocan los tres archivos de la ejecución recurrente (caso **N16**, lista exacta de una búsqueda en el texto, que no ve un nombre armado en tiempo de ejecución); la raíz y la entrada no exigen sesión, y para ellas este argumento no vale *(precisado el mismo 09/12/2026, hallazgos 3 y 4 de la ronda 2 de Thibaut sobre el tramo 10: decía «que son todas las operaciones salvo la ejecución recurrente»)*; la prueba de separación y las 81 celdas de escritura cubren la base. El alcance es chico: de las siete operaciones, solo «registrar el aviso» depende del rol y del alcance (medido el 09/12/2026). Entra en las características a considerar en versiones futuras (D-48): la tabla de celdas generada del catálogo y de las nueve situaciones, como las 81 celdas se generan de las tablas |
