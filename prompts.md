> Detalla en esta sección los prompts principales utilizados durante la creación del proyecto, que justifiquen el uso de asistentes de código en todas las fases del ciclo de vida del desarrollo. Esperamos un máximo de 3 por sección, principalmente los de creación inicial o  los de corrección o adición de funcionalidades que consideres más relevantes.
Puedes añadir adicionalmente la conversación completa como link o archivo adjunto si así lo consideras

> **Cómo se trabajó con IA en este proyecto (entrega 1).** Herramienta: **Claude Code** (CLI y app de escritorio de Anthropic), con un agente configurado como *advisor* con instrucciones persistentes (`CLAUDE.md`) y memoria entre sesiones. Modelos: **Claude Opus** en las sesiones de septiembre de 2026 (discovery y alcance) y **Claude Opus / Fable** en la de octubre (esta entrega) — el modelo exacto por sesión no se registró en septiembre y se declara como tal. Skills y comandos: el método de la Sesión 2 del máster (PROMPT 1 → PROMPT 4) aplicado como conversación guiada, no como comando. **Los prompts de abajo son los que se lanzaron, no una versión limpia reconstruida** — incluido el que no funcionó.
>
> **Regla del proyecto:** el agente propone, la Dirección decide. Cada decisión registrada lleva su fundamento; las superadas se tachan, no se borran.
>
> **Actualización del jueves 19/11/2026.** Las secciones 1 a 7 son las de la entrega 1 y citan las decisiones de entonces (D-1 a D-17). Desde noviembre el trabajo se registra en la sección 8, pieza por pieza. **Todo lo que este archivo cita se puede comprobar en el repositorio:** el registro de decisiones (hoy D-1 a D-158) está en `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, y cada paso del método —PRD, backlog, tickets, especificación— está en `docs/trazabilidad/` con sus revisiones. Las revisiones adversariales las hace un modelo de otro proveedor, distinto del que redacta; el modelo exacto de cada una está en su cabecera.

## Índice

1. [Descripción general del producto](#1-descripción-general-del-producto)
2. [Arquitectura del sistema](#2-arquitectura-del-sistema)
3. [Modelo de datos](#3-modelo-de-datos)
4. [Especificación de la API](#4-especificación-de-la-api)
5. [Historias de usuario](#5-historias-de-usuario)
6. [Tickets de trabajo](#6-tickets-de-trabajo)
7. [Pull requests](#7-pull-requests)
8. [Construcción, ticket por ticket](#8-construcción-ticket-por-ticket)

---

## 1. Descripción general del producto

**Prompt 1:** *(09/09/2026 · Claude Code, Opus · PROMPT 1 del método — el terreno)*

```
Quiero que el proyecto final del máster sea un Controlador de Tiempo con conectores a las
herramientas de gestión que usan nuestros clientes. No es un ejercicio: es una necesidad real que
apareció en tres clientes. Antes de proponer nada, mapea el terreno que ya existe: las plantillas
RegHoras de Proveedor A y Proveedor B, el reporte mensual de horas de un cliente, y el modelo de catálogo en HTML
que diseñamos y no implementamos. Dime qué mide cada uno, dónde vive y qué campos reales tiene.
No inventes campos: léelos de los archivos.
```

*Ajuste humano:* el agente devolvió un mapa de **tres modelos conviviendo** (asistencia, imputación por porcentaje, actividad por catálogo) y detectó deuda real (dos generaciones de plantilla con la convención de nombres divergida). Se aceptó tal cual; se corrigió un alias de cliente.

**Prompt 2:** *(09/09/2026 · Opus · PROMPT 2 — las cinco preguntas del product partner escéptico)*

```
Ahora hazme las cinco preguntas del product partner escéptico, una por una, y no pases a la
siguiente hasta que yo conteste. El dolor principal es este: a veces nos enteramos por nuestros
clientes de que un recurso no asistió o no se conectó.
```

*Ajuste humano:* la primera pregunta produjo el **reencuadre que guía el producto** — *«eso no es un problema de registro, es de detección»*. De la ronda salieron 14 decisiones (D-1 … D-14) y 8 puntos abiertos, registrados con fundamento en el documento de discovery. La Dirección decidió el modelo comercial (D-14) contra la propuesta inicial del agente.

**Prompt 3:** *(10/09/2026 · Opus · PROMPT 3 — alcance: el agente propone, la Dirección recorta)*

```
Propón el alcance del MVP. Yo recorto. Regla: anticipar todas las necesidades previsibles,
construir solo las del MVP y dejar las tuberías listas para el resto. Una tubería es un punto de
extensión, no una funcionalidad a medias. Y precisa esto: el aviso de llegada NO es el registro de
actividad; son dos actos distintos, y una hora después de la hora de inicio quiero el reporte de
quienes no se reportaron.
```

*Ajuste humano:* la v1 del agente dejaba el aviso fuera del MVP y el MVP no resolvía el primer dolor (riesgo 1). La Dirección lo subió al MVP el mismo día (D-17) y el agente reescribió la propuesta como **reporte programado** en lugar de motor de alertas en tiempo real — mucho más simple. Se produjo la v2, que es la base de esta entrega.

---

## 2. Arquitectura del Sistema

### **2.1. Diagrama de arquitectura:**

**Prompt 1:** *(17/10/2026 · Claude Code, Fable · a partir de la propuesta v2 y la plantilla oficial)*

```
Con el alcance aprobado (propuesta MVP v2) y la plantilla del repositorio oficial del proyecto
final, escribe la sección 2 del README. Stack: AdonisJS + React + PostgreSQL, el mismo del proyecto
de referencia del curso, para reutilizar el harness (OpenSpec, hooks, evals). Justifica el patrón
elegido con tres razones y di qué sacrifica. Diagrama en mermaid. Las nueve capacidades del MVP
y las tuberías obligatorias (organización en todo registro, referencia externa genérica) tienen que
verse reflejadas; nada que no esté en la propuesta aprobada.
```

*Ajuste humano — el que más cambió el documento:* el stack propuesto en este prompt (AdonisJS, el del proyecto de referencia del curso) **lo cuestionó la Dirección** el mismo día: pidió decidir por lo que conviene al proyecto, no por suposiciones sobre el perfil de quien lo construye. El agente verificó entonces el stack real del sistema de talento humano de la empresa (Next.js 15 + React 19 + Supabase + pg-boss + Vitest + Playwright) y corrigió su recomendación: **el stack que el futuro mantenedor ya opera pesa más que reutilizar el del curso.** Se reescribieron la sección 2 y los tickets 1 y 3; el modelo de datos, la API y las historias no cambiaron.

**Prompt 2:** *(17/10/2026 · Fable · la pregunta de la Dirección que cambió la decisión, literal)*

```
AdonisJS + ...: ¿por qué estimas que no es mi lenguaje de origen? Me gustaría tomar la decisión
considerando lo que más conviene para el proyecto, enfoquemos en esa línea.
```

*Resultado:* el agente reconoció que la afirmación no tenía fuente, verificó el stack de la casa leyendo los `package.json` del sistema de talento, y presentó tres opciones con criterios del proyecto (quién lo mantiene, el job programado, lo que viene en el curso). Decisión: **Opción A, Next.js + Supabase + ~~pg-boss~~**, con un principio adjunto *(pg-boss quedó superado el 16/11 por D-27: el reporte lo dispara el cron de Supabase llamando a una ruta protegida, y pg-boss pasó a tubería)*: *incorporar la tecnología que beneficie cuando aparezca, sin mezcolanza; lo mejor que se pueda pagar.*

**Prompt 3:** — *no aplica en esta entrega*

### **2.2. Descripción de componentes principales:**

**Prompt 1:** *(incluido en el prompt 1 de 2.1 — una sola petición para toda la sección 2)*

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

### **2.3. Descripción de alto nivel del proyecto y estructura de ficheros**

**Prompt 1:** *(incluido en el prompt 1 de 2.1; la estructura copia la convención por capability del proyecto de referencia del curso)*

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

### **2.4. Infraestructura y despliegue**

**Prompt 1:** *(incluido en el prompt 1 de 2.1)*

*Ajuste humano:* el proveedor concreto de despliegue se dejó **sin decidir a propósito** hasta la entrega 2 (costo y soporte de jobs programados).

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

### **2.5. Seguridad**

**Prompt 1:** *(incluido en el prompt 1 de 2.1, con esta instrucción adicional del mismo día)*

```
En seguridad incluye lo que ya practicamos: el hook que impide que secretos, correos reales o
ficheros .env entren en un commit y deja una línea fechada en un registro — bloquear sin registrar
protege pero no demuestra. Y la validación en el borde: nunca volcar el cuerpo de una petición sobre
un registro.
```

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

### **2.6. Tests**

**Prompt 1:** *(incluido en el prompt 1 de 2.1 — plan de pruebas, sin ejecución en esta entrega)*

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 3. Modelo de Datos

**Prompt 1:** *(17/10/2026 · Fable)*

```
Escribe el modelo de datos en mermaid erDiagram con todo el detalle que permite la sintaxis
(PK, FK, tipos, restricciones). Entidades: las que salen de las nueve capacidades del MVP y de la
tabla de capacidades anticipadas de la propuesta v2 — cada tubería es un campo, una entidad o un
estado, nunca una funcionalidad. Dos cosas no se negocian: organizacion_id en toda tabla de negocio
y la referencia externa como entidad propia. La traza es append-only. Los cálculos (horas,
porcentaje por referencia) se derivan, no se capturan.
```

*Ajuste humano:* se añadió `PARAMETRO` con ámbito global → cliente → asignación para que `{1}` pueda decidirse después sin tocar el esquema (punto abierto PA-1), y se marcó `aprobador_cliente` como rol existente sin acceso.

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 4. Especificación de la API

**Prompt 1:** *(17/10/2026 · Fable)*

```
Tres endpoints en OpenAPI 3.1, los del flujo principal: aviso de llegada (idempotente por
asignación y fecha), registro de actividad (nace en borrador, horas calculadas) y reporte de no
reportados (solo supervisor y dirección, acotado a la organización). Códigos de respuesta reales,
no genéricos: 200 cuando el aviso ya existía, 409 cuando el período está bloqueado, 403 para el
rol consultor en el reporte. Un ejemplo de petición y respuesta.
```

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 5. Historias de Usuario

**Prompt 1:** *(17/10/2026 · Fable)*

```
Tres historias de usuario de las cinco must-have, con criterios de aceptación declarativos, de
negocio, sin endpoints ni nombres de campo (eso baja un nivel, a la spec ejecutable). Cada historia
dice explícitamente qué queda fuera de ella. Aplica INVEST como filtro: si una historia falla dos
criterios, no entra. La primera es el aviso de un toque con objetivo de menos de 5 segundos — eso
es restricción de diseño, no aspiración.
```

*Ajuste humano:* en HU-2 se dejaron **dos supuestos visibles** (canal: correo; `{1}` = 60 minutos, global) porque la reunión operativa que debía decidirlos no dejó registro. Un hueco declarado es una decisión; uno callado es un descuido.

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 6. Tickets de Trabajo

**Prompt 1:** *(17/10/2026 · Fable)*

```
Tres tickets: uno de backend (el job programado del reporte de no reportados), uno de frontend
(la pantalla de aviso de un toque, móvil primero) y uno de base de datos (el esquema inicial con
las dos tuberías obligatorias). Cada uno con descripción, criterios de aceptación técnicos con
casos límite concretos, tareas, definición de hecho, estimación y prioridad. El de base de datos
sigue nuestro patrón de migración controlada: cada objeto verifica su existencia antes y después
con mensaje propio, nunca el del motor, y cierra con una validación 1 a 1 de solo lectura.
```

*Ajuste humano:* en el ticket 1 se añadió el caso límite de los minutos exactos (aviso a 08:59 no aparece; a 09:01 sí, con 61 minutos) — la clase de omisión que un camino feliz no ve.

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 7. Pull Requests

**Prompt 1:** — *no aplica en la entrega 1 (sin desarrollo todavía)*

**Prompt 2:** — *no aplica*

**Prompt 3:** — *no aplica*

---

### 8. Construcción, ticket por ticket

Desde aquí el prompt de cada pieza es su ticket: el agente recibe el ticket, las reglas de `CLAUDE.md` y la especificación de la capacidad. Se anota lo que el agente decidió por su cuenta y lo que ajustó la Dirección. El texto de cada ticket se cita tal como está en la versión de los tickets vigente cuando se construyó la pieza: hasta el tramo 7, `docs/trazabilidad/05-Tickets/Tickets-MVP-Controlador-de-Tiempo-20261130-v5.md`; desde el tramo 8, la `…-20261130-v6.md`, que parte `H-5` en dos (D-119) y mete D-118 en HU-06.3.

**HU-01.6 · Qué admite el servicio de autenticación (18/11/2026)**

```text
Ticket HU-01.6: Comprobar qué admite el servicio de autenticación: sesión de 30 días, enlace de
72 horas, cierre de las demás sesiones, si los valores pueden variar por organización y qué
límites pone a los intentos de entrada y a las peticiones de enlace (PA-B10).
```

*Por qué va primero:* si el servicio no admitía esos valores, cambiaban la especificación y otros tres tickets. Por eso se hizo antes de escribir la especificación (H-1).

*Decisiones del agente:* hacerlo en dos partes. Primero, lo que dice la documentación del servicio (`docs/trazabilidad/06-Spec-viva/HU-01.6-comprobacion-documental-20261118-v1.md`). Después, siete pruebas contra el servicio levantado en local, con un guion propio (`docs/trazabilidad/06-Spec-viva/HU-01.6-prueba-local.py`), corridas dos veces con el mismo resultado (`docs/trazabilidad/06-Spec-viva/HU-01.6-prueba-local-20261118-v1.md`).

*Lo que se torció:* la primera corrida del guion leía el rechazo de un enlace como aceptación. Se cazó y se corrigió antes de dar resultados, y el documento lo declara.

*Ajuste humano:* la Dirección decidió con cada resultado. La duración de la sesión la controla el sistema y no el servicio (D-69); el enlace dura 24 horas y no 72 (D-70); la sesión se valida contra el servicio en cada petición, porque así una sesión cerrada se rechaza de inmediato (D-76, que cierra D-71). Se aceptaron dos riesgos con lo que los cubre mientras tanto: el límite de intentos por dirección y no por cuenta (D-72), y que el tiempo de respuesta de la entrada delate si un correo tiene cuenta (D-77).

*Límite declarado:* se probó la instancia local, no la gestionada. Lo que toca a la entrega se repite en el despliegue (H-4).

**H-2 · Integración continua (18/11/2026)**

```text
Ticket H-2: integración continua —estilo, tipos y pruebas— en verde en el repositorio.
Origen: restricción R-4 del PRD. No hay código de aplicación todavía.
```

*Decisiones del agente:* base de Next.js 15 generada con la herramienta oficial y recortada (sin fuentes descargadas de la red, para que compilar no dependa de un tercero; sin las imágenes de ejemplo) · dos trabajos separados, uno para las pruebas de los guardarraíles y otro para la aplicación · las dependencias se instalan tal como dice el fichero de bloqueo · de los scripts de instalación de terceros solo se autoriza uno, el del compilador que usan las pruebas.

*Límite declarado:* todavía no hay pruebas de la aplicación, así que ese paso termina en verde sin correr ninguna. Las primeras llegan con el primer ticket que tenga reglas. Se comprobó a mano que el paso de estilo sí rechaza código incorrecto.

*Lo que se torció:* la primera corrida en el repositorio (19/11) falló en el trabajo de los guardarraíles antes de correr ninguna prueba: el ejecutor ya no ofrece Python 3.9, la versión con que se habían probado en local. Se pidió Python 3.12 y la segunda corrida quedó en verde en los dos trabajos.

*Ajuste humano:* la Dirección autorizó cada subida (D-78: el agente hace los commits en local; cada subida la autoriza la Dirección).

**H-1 · Especificación inicial (18 y 19/11/2026)**

```text
Ticket H-1: Especificación inicial de las capacidades de las seis historias detalladas: acceso,
aviso de inicio, reporte de no reportados y su consulta; resuelve los puntos de la sección 8.
```

*Decisiones del agente:* tres capacidades en `openspec/specs/` (`acceso`, `aviso-inicio` y `no-reportados`), con cada criterio de aceptación del recorte citado en algún requisito, cruce comprobado con un guion. El primer borrador tenía 30 requisitos y 84 escenarios.

*Cómo se refutó:* siete rondas de revisión adversarial, de la 3 en adelante con dos corridas independientes sobre el mismo material. Hallazgos distintos por ronda: 17, 10, 15, 17, 18, 16 y 13. Cada uno se cerró de una de tres formas —se corrige, se acepta como riesgo o se descarta—, con su razón. Las rondas y sus respuestas están en `docs/trazabilidad/06-Spec-viva/`. Dos ejemplos de lo que encontraron:
- En el primer borrador, un consultor podía escribir su aviso directamente en la base con la hora que quisiera. Desde la ronda 1 el aviso ya no lo escribe el consultor, y desde la ronda 5 lo registra una operación de la base que se llama con la sesión de la persona (decisión 25 de D-86).
- En la ronda 7, la comprobación de estructura no miraba vistas ni funciones con privilegios: una puerta lateral en la separación entre organizaciones, que venía del primer borrador (decisión 37 de D-88).

*Lo que se torció:* las correcciones del agente abrieron huecos nuevos en casi todas las rondas; por ejemplo, un reintento después de la medianoche podía registrar el aviso del día siguiente. Desde la ronda 5 se aplica un control: antes de responder, cada corrección se cruza contra las reglas que toca. Encontró huecos en las rondas 5, 6 y 7, que se corrigieron antes de entregar la respuesta.

*Ajuste humano:* la Dirección decidió las preguntas abiertas: zona horaria propia de la organización (D-81) y qué hacer con un correo que se puede repetir (D-82). También aprobó, una por una, las decisiones que la especificación tomó sin venir del backlog (D-84, D-86 y D-88; en la 36 eligió la opción A: quien supervisa y tiene asignación propia lleva los dos roles) y aceptó cuatro riesgos (D-79, D-85 y D-87). Fijó además la regla de cierre: si una ronda trae errores nacidos de correcciones, se corrige y se cierra con la siguiente. Con ella se cerró en la ronda 7 (D-89): **32 requisitos y 134 escenarios**.

**Trazabilidad en el repositorio (19/11/2026, D-90 y D-91)**

```text
Por favor actualicemos gh, documentos desactualizados crean confusión.
Debemos cuidar la integridad referencial (trazabilidad) en todo lo que subimos.
```

*Qué lo motivó:* al revisar qué faltaba para la entrega final, el agente encontró que el README seguía describiendo el MVP anterior a la especificación, con una numeración de tickets que ya no existía, y que `prompts.md` citaba decisiones que solo vivían fuera del repositorio. Además, dos reglas de `CLAUDE.md` estaban escritas y no se habían cumplido en H-2 ni en H-1: el pull request con su revisión guardada, y el README puesto al día en el mismo cambio.

*Decisiones del agente:* subir la cadena completa a `docs/trazabilidad/`, todas las versiones y sus revisiones, con un índice de origen y huella. Las carpetas conservan su nombre original, para que las citas que los documentos se hacen entre sí resuelvan tal como fueron escritas. El registro de decisiones se sube derivado sin nombres. Las cuatro revisiones del harness que traían ejemplos de ataque inventados se neutralizaron, porque el hook las detuvo, como debía.

*El control:* `scripts/verificar-referencias.py`, en la integración continua, comprueba que en los documentos vivos cada ruta, enlace, decisión, requisito, criterio y ticket citado exista, que cada copia coincida con su huella y su origen, y que ninguna copia ya subida cambie frente a la rama base. Sus pruebas tienen un caso positivo y uno negativo por regla, y un negativo por cada familia de identificador. Uno de los negativos falló la primera vez: el error estaba en el montaje de la prueba, no en el verificador.

*La revisión adversarial del propio cambio* (dos corridas, `docs/revisiones/`) encontró que la primera versión del verificador prometía más de lo que comprobaba: no miraba los criterios `HU-xx.CA-n`, ni los enlaces, ni el origen del índice. Además, cambiar a la vez una copia y su huella pasaba en verde. Se corrigió antes de abrir el pull request; la respuesta a cada hallazgo está junto a la revisión.

*Ajuste humano:* un pull request por tramo (D-90). La Dirección aprobó el control y pidió subir la cadena completa.

*La segunda ronda* la pidió la Dirección antes de unir el pull request, porque las correcciones de la primera no habían pasado por el revisor:

```text
Lo primero: la segunda ronda de Thibaut sobre el PR antes de que yo lo una.
```

*Lo que se torció:* casi todo lo que encontró nació de las correcciones de la primera ronda: el verificador reconocía los criterios completos pero no las abreviaturas («HU-03.CA-1 a CA-3»), y tres documentos seguían diciendo «D-1 a D-91». Lo más serio lo halló el agente al comprobar el commit de las rutas neutralizadas contra el propio verificador: reescribía 28 copias y la integración continua no lo vio, porque la rama se subió nueva; y la regla de inmutabilidad trataba como copia fija al registro de decisiones, así que la siguiente decisión habría puesto la integración continua en rojo. Además, dos decisiones nuevas (D-92 y D-94) contradecían al PRD v8, y lo que D-94 decía que cubría el riesgo era un supuesto.

*Ajuste humano:* la Dirección aprobó las correcciones y cuatro decisiones (D-96 a D-99): D-94 sin cobertura mientras tanto, dicho así; aceptar que las rutas de la primera versión sigan en el historial y unir con *squash*; el nombre del autor también en los metadatos del commit; y los tickets v5 con el PRD v9 antes del tramo 8, no en el colchón.

**HU-03.1 · Organización en la base y comprobación de estructura (20 y 23/11/2026, tramo 2)**

```text
Ticket HU-03.1: Organización en toda tabla de negocio y regla de la base que la filtra para
cualquier rol. Entrega además la comprobación de estructura: recorre todas las tablas de negocio
que existan, falla si alguna no tiene organización o no tiene regla, y corre en cada cambio desde
este ticket.
```

*Lo primero, antes de escribir:* la especificación dejaba una comprobación «por comprobar al construir HU-03.1»: si la base puede saber que la sesión del pase sigue abierta. El agente la probó en una base desechable antes de diseñar nada, porque el resultado decidía el diseño: sí puede. La salida alternativa, que volvía a la Dirección, no hizo falta.

*Decisiones del agente:* la comprobación de estructura en SQL de solo lectura, con dos listas cerradas escritas en ella (esquemas ajenos y funciones con privilegios del dueño); las pruebas de la base en Python contra la base local, cada caso dentro de una transacción que se deshace; un solo script para levantar la base, el mismo en la máquina y en la integración continua. Los servicios de archivos y de tiempo real de la plataforma se cuentan como «propio motor» en la lista de esquemas ajenos: la especificación no los nombra y el proyecto no los usa.

*Lo que se torció:* al correr las pruebas apareció un hueco que nadie había visto: la plataforma da a los roles de las personas el permiso de vaciar toda tabla nueva (`TRUNCATE`), y vaciar no pasa por las reglas. La migración lo quita, la comprobación de estructura lo detiene en toda tabla futura y `CLAUDE.md` lo dice en la sección 5. También: esta versión de la plataforma ya no da permiso de leer por defecto, así que la API rechazaba la consulta antes de llegar a la regla. Para probar la regla en sí, las pruebas dan el permiso dentro de una transacción que se deshace, como lo dará HU-02.1.

*Ajuste humano:* la regla de `organizacion` necesita la organización de quien consulta, y la tabla de usuarios nace en el tramo 3. La Dirección eligió, entre tres opciones, escribir la regla desde ya sobre una función que hasta el tramo 3 responde siempre «no» (D-100): segura por defecto y sin mover tickets de tramo.

*Revisión adversarial, ronda 1 (24/11/2026, dos corridas):* 13 hallazgos distintos, ninguno crítico (`docs/revisiones/tramo-2-hu-03.1-organizacion-ronda1-respuesta.md`). El más instructivo: sin regla permisiva la base ya no deja ver nada, así que las pruebas de la regla habrían pasado aunque `es_mi_organizacion` respondiera «sí»; ahora se prueba la función directamente, y con una regla permisiva que deja todo se ve que es la restrictiva la que corta, con su control. Además: la comprobación de estructura vigila `TRIGGER` y `REFERENCES` como decía `CLAUDE.md`, lee su salida de forma estricta y rechaza haber recorrido cero tablas; cada migración exige su validación; `sesion_abierta()` dice no con la sesión de otra cuenta, con otro rol y pasado el fin de la sesión. Antes de responder, el agente comprobó en la base local que la herramienta deshace entera una migración que falla a medias, y rompió a propósito las dos funciones para ver que las pruebas nuevas lo detectan.

*Ronda 2 (24/11/2026, dos corridas):* 10 hallazgos distintos, ninguno crítico, y casi todos nacidos de las correcciones de la ronda 1 (`docs/revisiones/tramo-2-hu-03.1-organizacion-ronda2-respuesta.md`): un rol de las personas podía asumir otro que omite las reglas; la sesión se comparaba con la hora de inicio de la transacción y no con la del reloj; «siempre no» solo se había probado con identificadores existentes; la prueba de «exactamente 20 filas» no veía una repetida; y las piezas nuevas se probaban sueltas, no dentro de los scripts que deciden. La atomicidad quedó probada también con `db reset` y `start`. Al probar `start`, el agente levantó la base desde la carpeta equivocada y la herramienta creó un proyecto vacío con otro nombre: `levantar-base.sh` ahora corre siempre desde la raíz del repositorio.

*Ronda 3 (24/11/2026, dos corridas):* 8 hallazgos distintos, ninguno crítico, todos nacidos de las correcciones de la ronda 2 (`docs/revisiones/tramo-2-hu-03.1-organizacion-ronda3-respuesta.md`). El de más peso: la hora del reloj, puesta en la ronda 2, contradecía que `sesion_abierta()` esté declarada STABLE, y la prueba que la defendía no cruzaba el fin dentro de una misma consulta. La Dirección eligió entre tres opciones la hora del inicio de cada consulta y aceptó el riesgo que deja (D-102). Además: los roles se miran por lo que se puede asumir (`'SET'`), no por pertenencia; el control de la cuenta de filas pasa por la misma decisión que los casos; «siempre no» exige `false` y no nulo; y la plantilla dice de `start` solo lo probado. *Corrige lo dicho arriba en la ronda 2:* `start` no probó la atomicidad; sobre una base nueva borra la base, que es otra cosa, y la atomicidad quedó confirmada solo con `migration up` y `db reset`. Antes de responder, el agente rompió a propósito la cuenta de filas y marcó la función STRICT, para ver que las pruebas nuevas lo detectan.

*Ronda 4 (24/11/2026, una corrida, corta):* 6 hallazgos, todos MEDIO, ninguno alto ni crítico (`docs/revisiones/tramo-2-hu-03.1-organizacion-ronda4-respuesta.md`). Cuatro eran texto que quedó atrás o que decía más de lo hecho; los otros dos, que la cota de D-102 no tenía prueba y que P7 tenía un margen de un segundo. *Ajuste humano:* la Dirección aprobó un control para el agente antes de responder cada ronda (cruce contra las reglas, búsqueda del texto viejo en todo el repositorio y cada «corregido» con su prueba) y cerró la revisión sin ronda 5.

**HU-01.1 · Usuario, su correo y su organización (tramo 3, 25/11/2026)**

```text
Ticket HU-01.1: Usuario del sistema: su organización, su estado activo y su vínculo con la cuenta
de autenticación; un correo, una cuenta. Migración/DB. CA 1, 4, 12. Depende de HU-03.1.
```

*Antes de escribir código:* las dos comprobaciones que la especificación dejaba «por comprobar al construir HU-01.1», hechas en la base local. La base sí puede leer el correo de la cuenta, pero solo con el rol de las migraciones. Y el servicio no tiene opción para impedir que la persona cambie su correo.

*Decisiones del agente:* la comprobación del correo corre con los permisos de quien escribe, para no sumar otra función con privilegios de su dueño a la lista cerrada; quien no puede leer las cuentas recibe un rechazo con mensaje nuestro. El momento de entrada sale del pase (método `password` en `amr`), y si falta o tiene otra forma, la respuesta es «no». El buzón de prueba de la base local se levanta, porque sin él el servicio responde con un error de envío que la prueba no podría distinguir del rechazo de la base. Las ayudas de la API de las pruebas pasan a `scripts/base/api_local.py`.

*Lo que se torció:* N5 suponía que la credencial del sistema podía escribir usuarios, y no tiene permiso; la prueba se lo da dentro de la transacción. Tres valores esperados de la validación estaban mal escritos (el motor nombra la función con su esquema). Y N17 de la prueba de validación de `organizacion` rompía la llave primaria, de la que ahora depende la llave foránea de `usuario`.

*Ajuste humano:* la Dirección decidió que nadie cambia por sí solo el correo de su cuenta: un correo nuevo es un usuario nuevo, con su propia historia (D-103). Confirmó además que la corrección de un error de captura la hace la credencial del sistema.

**HU-03.2 · Filtro por organización en el código (tramo 3, 25/11/2026)**

```text
Ticket HU-03.2: Filtro por organización en toda consulta del código, en un solo lugar; lo ajeno
responde como inexistente. Modelo/Dominio. CA 1, 2, 3, 4. Depende de HU-03.1.
```

*Decisiones del agente:* la aplicación todavía no consulta la base, así que el ticket construye el único lugar por el que lo hará, `lib/datos/separacion.ts`. Toda consulta sale ya filtrada por la organización de quien pregunta; una fila de otra organización que llegara igual se trata como inexistente, y un error de la base no se disfraza de «no existe». Para que «un solo lugar» no dependa de la disciplina, una prueba recorre `app/` y `lib/` y falla si alguien consulta una tabla por fuera del módulo. Se prueba con un cliente falso; con la base real y dos organizaciones lo prueba HU-03.3.

*Lo que se torció:* el mensaje del commit de las pruebas dice 16 casos y son 14.

*Comprobado rompiéndolo:* sin el filtro de organización fallan tres casos; sin la segunda defensa, dos.

*Revisión adversarial del tramo 3 (25/11/2026, una ronda con dos corridas):* 13 hallazgos distintos, 5 altos y 8 medios, ninguno crítico, y una sospecha (`docs/revisiones/tramo-3-hu-01.1-hu-03.2-usuario-filtro-ronda1-respuesta.md`). Los de más peso: la corrección de un error de captura no se podía completar con la credencial del sistema; el bloqueo de D-103 dejaba confirmar una solicitud pendiente; la prueba de «un solo lugar» se podía eludir; la validación de `usuario` no tenía ningún caso que la viera fallar. Se corrigieron con el control G6 ampliado: pruebas vistas en rojo primero (`ad4e290`) y código (`e2ac6cd`). La entrada de HU-03.2 dice que la prueba recorre `app/` y `lib/`; desde esta ronda recorre todo el repositorio. *Revisión interna (G6, paso 7):* un agente sin contexto revisó solo las correcciones y encontró 11 hallazgos, todos nacidos de ellas y ninguno crítico ni alto; se corrigieron o se declararon como límite antes de abrir el pull request, sin pagar otra ronda. *Ajuste humano:* la Dirección autorizó una ronda, la subida y el pull request, y pidió medir los controles: la tabla está en la respuesta.

**HU-01.2 · Reglas de la sesión (tramo 4, 25/11/2026)**

```text
Ticket HU-01.2: Reglas de la sesión: entrar, cerrar, vigencia leída de un parámetro (30 días de
inicio), corte al desactivar la cuenta y cierre de las demás sesiones al fijar una contraseña.
Modelo/Dominio. CA 1, 2, 4, 5, 6, 7, 11. Depende de HU-01.1 y HU-01.6. Recorte v4: deja fuera el
cierre de las demás sesiones (CA-11).
```

*Ajuste humano antes de empezar:* la Dirección aprobó el criterio que el agente había dejado escrito en la especificación tras la revisión del tramo 3: con varias entradas con contraseña cuenta la más antigua, y un día de sesión son 24 horas (D-104).

*Decisiones del agente:* la regla vive en `lib/sesion/vigente.ts`, con las reglas puras aparte (`lib/sesion/reglas.ts`) para probarlas con reloj controlado. El cliente oficial del servicio se fija en versiones de al menos tres semanas (`@supabase/ssr` 0.12.7, `@supabase/supabase-js` 2.119.0). La identidad sale de leer el propio usuario con el pase de la persona; para eso la migración `20261125164000_sesion` da a las personas permiso de leer `usuario` y `organizacion`, y dos reglas permisivas que dejan ver solo lo propio: la parte de «Reglas por rol en la base» que vale igual para todo rol. Si falla una condición, se cierra la sesión de ese navegador con alcance local, para no cerrar las demás (CA-11 está fuera). Un error de la base no cierra la sesión: se informa. La configuración del entorno y la unión con las cookies de Next.js quedan para HU-01.3, que las usa.

*Comprobado al construir:* en el código del cliente oficial, la cookie sale por defecto sin la marca que impide que la lea la página; el sistema reescribe sus marcas. En la base local, las personas no tenían permiso de leer ninguna tabla: la plataforma ya no lo da por defecto.

*Lo que se torció:* el hook de datos que no salen detuvo el commit del código por la línea que pasa la contraseña al servicio: una referencia a variable, larga, que su patrón lee como un secreto escrito. Se corrigió el contenido con una variable corta, sin tocar el hook; quedó la línea en el registro de bloqueos. Las validaciones de `organizacion` y `usuario` contaban todas las reglas de su tabla, así que cualquier regla nueva las rompía: ahora cada validación vigila las de su clase (las viejas, las restrictivas; la de la sesión, las permisivas). N4 de `tests/base/prueba-sesion.py` esperaba un cuerpo vacío donde la API responde 401 con texto.

> ⚠️ **Corregido el 29/11/2026, al diagnosticar el rojo del caso I1 de la integración del tramo 6 (D-112). Los párrafos de arriba no se reescriben: son el registro de lo que se dijo.** «Las reglas puras aparte para probarlas con reloj controlado» era cierto, y no alcanzaba: `entrar` tomaba la hora **al llamar**, y el servicio tarda en emitir el pase y le anota el **segundo entero** en que lo emitió (GoTrue v2.192.0, `internal/models/sessions.go:390`, `claim.UpdatedAt.Unix()`, que trunca; leído el 29/11/2026). Cuando la entrada cruzaba un salto de segundo, el pase nacía «en el futuro» y la regla del plazo —sin tolerancia, por el hallazgo G de aquella misma ronda— lo rechazaba: **una persona con credenciales correctas veía el mensaje único**, en 3 corridas de 22 de la suite de integración. Ahora `entrar` recibe un **reloj** y lo lee con el pase ya emitido. Y el reloj controlado del que habla el párrafo era parte del problema: con la hora inyectada, el doble tomaba el tiempo en el orden bueno y producción en el malo, así que **ninguna prueba con tiempo inyectado podía ver este fallo**. Lo vigilan **P21**, que toca el reloj del sistema y se vio fallar con el 401 exacto de la integración continua, y **N39**, que vigila lo contrario —que tomar la hora ahí no comprara tolerancia— y que lo trajo la revisión interna del paso 7: sin él, una tolerancia de una hora metida solo en la entrada pasaba la suite completa. Después, 30 corridas verdes seguidas. Queda declarado el límite que esta corrección **no** cierra: el desfase entre el reloj del servicio y el de este servidor.

**HU-06.1 · Cliente, asignación y aviso de inicio (tramo 4, 25/11/2026)**

```text
Ticket HU-06.1: Cliente con su zona horaria, asignación con horario, días laborables y vigencia, y
aviso de inicio: uno por asignación y día, que no se edita ni se quita. Migración/DB. CA 3, 12, 13.
Depende de HU-03.1 y HU-01.1.
```

*Decisiones del agente:* las tres tablas nacen con su organización, sus llaves compuestas y su regla restrictiva. El aviso no se edita, no se quita ni se vacía: dos disparadores, que también detienen al dueño de la tabla, y la credencial del sistema sin ningún permiso sobre `aviso_inicio`. Lo que la sección «Datos» pide y este ticket no puede construir se declara en la migración y en la especificación: los roles de la asignación necesitan `usuario_rol` (HU-02.1), y la hora, la fecha, la clasificación y el rol de la operación de registro son de HU-06.3.

*Lo que se torció:* al verlas en rojo, varias pruebas negativas pasaban solo porque la tabla no existía: eran más débiles que lo que probaban. Se reescribieron para exigir el nombre de la constraint o el motivo exacto, y en rojo ninguna pasó. Dos desvíos de la prueba de la validación de `usuario` dejaron de poder aplicarse, porque las llaves compuestas de `asignacion` dependen ahora de la llave (id, organizacion_id); llevan `cascade` dentro de su transacción.

*Revisión adversarial del tramo 4 (25/11/2026, una ronda con dos corridas):* 10 hallazgos distintos, 6 altos y 4 medios, ninguno crítico (`docs/revisiones/tramo-4-hu-01.2-hu-06.1-sesion-aviso-ronda1-respuesta.md`). Los de más peso: el cierre que se declaraba hecho aunque el servicio lo rechazara; un error de la base durante la entrada que dejaba el navegador con una sesión sin comprobar; una entrada fallida que no cortaba la sesión anterior; la marca de conexión cifrada decidida comparando el texto de la dirección; y una entrada con contraseña con el momento ilegible que se descartaba en vez de hacer vencer la sesión. Se corrigieron con el control G6 completo: pruebas vistas en rojo primero (`d9d1c27`) y código (`f68196f`). *Ajuste humano:* la Dirección decidió los dos hallazgos que eran criterio y no defecto —**D-105**, que precisa D-104, y llevar a la integración continua la única prueba que pasa por el cliente oficial— y autorizó la ronda, la subida y el pull request.

*Revisión interna (G6, paso 7):* un agente sin contexto revisó solo las correcciones y encontró 11 hallazgos, todos nacidos de ellas, **dos de ellos altos**: la corrección del cierre partía de una premisa falsa —con alcance local el cliente oficial borra la sesión del navegador antes de pedir la revocación, así que decíamos «no se cerró» lo que sí se cerró—, y el cliente falso de las pruebas daba esa premisa por cierta, de modo que las pruebas la confirmaban. Se corrigieron antes de abrir el pull request, sin pagar otra ronda (`docs/revisiones/tramo-4-hu-01.2-hu-06.1-sesion-aviso-ronda1-revision-interna.md`).

*Lo que se torció:* la corrección de D-105 en la base no funcionó al primer intento y lo delató el motor, no la revisión: el `CASE` que devuelve nulo cuando alguna entrada es ilegible no evita que el motor calcule los agregados, así que la conversión a número daba error. Quedó dentro de `min`, con su propio `CASE`. La corrección de la prueba de integración abría un hueco propio: si la variable que la activa faltara, la suite se saltaría y el trabajo saldría en verde sin probar nada; el caso I7 hace fallar ese verde falso. Y una corrección se pasó de alcance: cortar la sesión ante una entrada rechazada también cortaba cuando el que fallaba era el servicio, lo que habría sacado de su sesión a quien ya estaba dentro. **Lección, escrita para el tramo 5:** cuando una corrección depende de cómo se comporta una dependencia, se lee su código antes de declarar el límite.

**HU-02.1 · Roles en la base, reglas por rol y candados de la asignación (tramo 5, 27/11/2026)**

```text
Ticket HU-02.1: Roles de cada usuario —una persona puede tener más de uno (D-56)— y reglas de
acceso por rol en la base, incluidos el supervisor que solo ve a sus supervisados y quien tiene
otro rol y además asignación propia. Migración/DB. CA 1, 2, 4, 5, 6, 7, 10. Depende de HU-01.1,
HU-03.1 y HU-06.1.
```

*Decisiones del agente:* las reglas por rol son cinco reglas permisivas de solo lectura, una por tabla, que se suman a la restrictiva de separación; la de `usuario` va aparte de `usuario_propio` porque una migración ya unida no se edita. La columna «Cambia: nadie» se cumple **por permiso y no por regla**: `authenticated` solo recibe `SELECT`, así que la base rechaza con su propio mensaje todo cambio hecho con la sesión de una persona. Las cuatro funciones auxiliares corren con los privilegios de su dueño porque sin eso la regla de `usuario_rol` se preguntaría por `usuario_rol` y no terminaría nunca; entran en la lista cerrada de `supabase/comprobaciones/estructura.sql`, que es el cambio que D-74 pide revisar en su ticket. Las dos filas de `parametro` y `no_reportado` quedan declaradas como pendientes de HU-07.1, con sus escenarios.

*Comprobado al construir, leyendo la base y no la memoria:* el rol de las migraciones omite las reglas (`rolbypassrls`), así que los disparadores pueden leer los roles y tomar los candados; `authenticated` no puede, y ahí la comprobación rechaza, que es el lado seguro. Y la credencial del sistema conserva sobre `usuario_rol` lo que la plataforma le da por defecto, igual que sobre las demás tablas: queda escrito como esperado en la validación, no cambiado, porque la spec solo singulariza `aviso_inicio`.

*Lo que se torció:* el disparador de la asignación estaba **antes** de escribir y se adelantaba a las restricciones propias de la tabla, así que una asignación con consultor nulo, o con la misma persona de consultor y supervisor, se rechazaba con el mensaje del rol en vez de con el suyo; tres casos de `prueba-aviso-modelo.py` dejaron de ejercitar el NOT NULL y el CHECK y lo delataron. Pasó a **después** de escribir, con dos casos nuevos que lo fijan. La validación de HU-01.2 declaraba una lista cerrada de reglas permisivas que este ticket amplía con razón, y se puso al día diciendo quién la agregó. Y un caso propio era débil: el primer error abortaba la transacción, así que las otras cuatro tablas no se comprobaban de verdad.

**HU-06.2 · La regla del aviso de inicio (tramo 5, 27/11/2026)**

```text
Ticket HU-06.2: Regla de la asignación pendiente de aviso: cuál toca, los motivos por los que no
hay botón, aviso temprano, puntual o tardío con sus minutos, y el instante exacto del vencimiento.
Modelo/Dominio. CA 1, 4, 5, 6, 7, 8, 9, 12. Depende de HU-06.1.
```

*Decisiones del agente:* el instante actual y el margen entran como parámetros; ninguna función mira el reloj del sistema. Así los bordes se prueban —el instante exacto del vencimiento, el primer segundo después, el cambio de hora— y una petición decide con un solo instante de principio a fin. El día de una asignación pasa por una sola función, como pide el Vocabulario. El orden entre asignaciones también es una sola función, que vale igual para elegir la pendiente y para elegir de qué asignación se muestra el motivo.

*Lo que se torció:* **tres supuestos de zona horaria que escribí de memoria estaban mal**, y los corregí contra el motor de zonas del entorno antes de dar las pruebas por buenas: en Santiago la hora que se repite es las 23:30 del sábado 04/04, no las 00:30 del domingo 05; el inicio de una asignación de Kiritimati no cae antes como instante que el de una de Panamá con la misma hora local; y un caso de prioridad de motivos tenía dentro una asignación pendiente, que lo convertía en otro caso. Una cuarta expectativa, la del instante de la hora repetida, la corrigió el código al correr: las 23:30 del 04/04 en Santiago son 02:30 UTC del día 05, no del 04.

*Para los tickets v5:* la ficha de este ticket dice «los cinco motivos» y la especificación fija **seis**; la spec es la que rige y la ficha se corrige en la versión 5. *(Hecho el 30/11/2026: la ficha de HU-06.2 de los tickets v5 dice seis.)*

**HU-01.3 · La entrada, el desvío y la cabecera contra marcos (tramo 5, 27/11/2026)**

```text
Ticket HU-01.3: Pantalla de entrada y de cierre de sesión; sin sesión, toda página lleva a la
entrada; mensaje único ante credenciales incorrectas. Frontend. CA 2, 3, 6, 7. Depende de HU-01.2.
```

*Decisiones del agente:* el desvío va en dos capas, y se dice cuál decide qué. La primera, barata, mira si la petición trae la cookie de sesión y evita cargar una página para desviarla después; la segunda comprueba las tres condiciones en el servidor, en el layout del grupo de rutas con sesión, **antes de mostrar nada**. Así toda página de ese grupo queda protegida por construcción y una página nueva no puede olvidarse de comprobarla. La cabecera contra marcos se pone en las dos formas que entienden los navegadores, porque decir solo una deja fuera a unos o a otros. La configuración del entorno rechaza, variable por variable, lo que falte o no se pueda leer como dirección, y **no arranca si alguien pone la credencial del sistema como clave pública**: el cliente la enviaría al navegador.

*Comprobado leyendo la biblioteca, no de memoria* (es la lección que el tramo 4 dejó escrita, y la razón del paso 8 propuesto para G6): el nombre de la cookie de sesión del cliente oficial es `sb-<referencia>-auth-token`, con trozos `.0`, `.1`… cuando el pase no cabe; el verificador del flujo de código lleva el mismo prefijo y **no** es una sesión, así que si contara, una petición sin sesión pasaría la primera capa.

*Decisión de alcance:* este ticket resuelve el límite que «Entrar con cuenta activa» le había dejado: la pantalla distingue una indisponibilidad del servicio del mensaje único, con un texto que no habla de la cuenta y que sale igual exista o no el correo. El mensaje único sigue en pie, y se comprueba que ese texto no lo repita ni nombre la cuenta.

*Lo que se torció:* la nueva página de inicio del grupo con sesión chocaba con la página provisional del ticket H-2, que resolvía la misma ruta; el área con sesión pasó a `/inicio` y la raíz lleva allí, para no tener que borrar nada sin autorización. La constante del servicio no disponible iba a vivir junto a su explicación, pero eso dejaba a dos ficheros importándose en círculo: vive con sus hermanas en `lib/sesion/reglas.ts` y se reexporta donde se explica.

**H-3 · Datos de arranque (tramo 6, 29/11/2026)**

```text
Ticket H-3: Datos de arranque para pruebas y demostración: dos organizaciones, los tres roles, un
supervisor con asignación propia, un consultor con dos asignaciones, clientes en la misma zona
horaria. Migración/DB. Origen: las semillas del README v2 (T-02 en la numeración anterior); la
carga controlada (HU-05) aún no se construye. Depende de HU-01.1, HU-02.1, HU-03.1 y HU-06.1.
```

> ⚠️ **Corregido por la ronda 1 de la revisión del tramo 6 (29/11/2026), hallazgo 5 — aparece en las dos corridas. El párrafo de abajo no se reescribe: es el registro de lo que se dijo.** «Ni una fecha, ni una hora, ni un identificador se calculan» es **falso** en tres puntos, y ninguno es un dato de negocio: los instantes de las cuentas del servicio de autenticación salen de `now()`; el hash de la contraseña usa una sal aleatoria, así que dos cargas dan hashes distintos (y las dos aceptan la misma contraseña); y la `vigente_desde` de los cuatro parámetros la pone el disparador de HU-07.1 con la fecha de hoy de la organización. De los **identificadores** sí era cierto. Lo reproducible es el **escenario**, no la base byte a byte. El texto corregido vive en `supabase/seed.sql`, sección «Qué es literal aquí, y qué no».

*Decisiones del agente:* **todo es literal.** Ni una fecha, ni una hora, ni un identificador se calculan, y las asignaciones no terminan, así que el escenario es el mismo en cualquier máquina y cualquier día: es el control F4 del charter aplicado al dato, porque un escenario que dependa de `current_date` deja pruebas que hoy pasan y mañana fallan sin que nadie haya tocado nada. El fichero lleva mensajes nuestros de éxito y de error en cada bloque y **se detiene** con nuestro mensaje si los datos ya están. La validación 1 a 1 vive en la prueba y no en `supabase/validaciones/`, porque esa carpeta es de las migraciones y su corredor falla si encuentra algo que no corresponde a ninguna.

*Comprobado contra el motor, no de memoria* (paso 8 de G6, anclado a la **versión**): en **GoTrue v2.192.0** una cuenta escrita desde SQL **no entra** si `confirmation_token`, `recovery_token` o `email_change_token_new` quedan en nulo; el servicio responde 500 con «Database error querying schema», que **no nombra la columna**. Se halló creando una cuenta con la propia API de administración y comparando columna por columna con la escrita en SQL: esas tres eran la única diferencia. Van en cadena vacía y el post-check del fichero lo exige, para que el mensaje que señala la causa sea el nuestro.

*Lo que se torció:* los datos rompieron **dos controles negativos** que suponían la base vacía —los casos N4 de `prueba-validacion-usuario-rol` y de `prueba-validacion-aviso-modelo`—: con datos, el desvío que querían provocar lo rechazaba el dato y no la estructura, así que el control pasaba a no probar nada. Se vieron fallar primero y el arreglo prepara el terreno dentro de la misma transacción que se deshace. Un control que solo funciona contra una tabla vacía caduca el día que el sistema tiene usuarios.

*Límite declarado:* la contraseña de las seis cuentas está **en claro en el repositorio**, a propósito, y vale para la base local y la demostración. **En H-4 (tramo 10) esas cuentas no pueden viajar tal cual.**

**HU-02.2 · La autorización por rol, en un solo lugar (tramo 6, 29/11/2026)**

```text
Ticket HU-02.2: Autorización en el código, en un solo lugar: qué puede cada rol, quién actúa sobre
lo propio, el dato ajeno responde como inexistente y la operación no permitida responde con
mensaje. Modelo/Dominio. CA 1, 2, 4, 5, 6, 7, 8, 9, 10. Depende de HU-02.1.
```

> ⚠️ **Corregido por la ronda 1 de la revisión del tramo 6 (29/11/2026). El párrafo de abajo no se reescribe: es el registro de lo que se dijo.** Dos de sus frases afirmaban más de lo que el código sostiene. (1) **«`permisos.ts` decide y es puro —no importa nada de Next ni toca la base—»**: la *decisión* es pura, pero `misRoles` vive en ese fichero y lee la base por el cliente que se le pasa, así que el fichero tiene una frontera de E/S (hallazgo 6 de la corrida 1). (2) **«la operación que su rol no permite responde con mensaje en español y 403»**: lanzar `ErrorSinPermiso` **no** hace que Next responda 403 —`codigo` es el código que la decisión lleva, y convertirlo en el estado de la respuesta es HU-02.3, fuera del recorte v4—; lo que este camino garantiza es que **no se crea nada**, y hoy no se alcanza porque ninguna operación construida se rechaza por rol (hallazgo 1 de la corrida 1 y 2 de la corrida 2, en las dos). Además se corrigió el control **P11**, que pedía «al menos dos» excepciones y dejaba pasar una tercera (hallazgo 3 de la corrida 1), se declaró que el recorrido **solo mira `app/`** con el caso **N15** que lo vigila (hallazgo 2 de la corrida 1 y 3 de la corrida 2), y se dejó de leer los roles cuando la decisión no los necesita, que era lo que impedía **cerrar la sesión si la base fallaba** (hallazgo 4 de la corrida 2). El texto corregido vive en `openspec/specs/acceso/spec.md`.

*Decisiones del agente:* `lib/autorizacion/` queda partido en dos a propósito. **`permisos.ts` decide y es puro** —no importa nada de Next ni toca la base, así que la decisión se prueba entera sin levantar nada— y **`exigir.ts` es la compuerta delgada** que convierte esa decisión en lo que la persona ve. Las dos respuestas no se mezclan: el dato que la persona no puede ver responde **como inexistente**, reutilizando `NO_EXISTE` del módulo de separación para que esa respuesta sea una en el sistema y no dos parecidas, y con `notFound()` en la compuerta, así que D-67 lo cumple el marco; la operación que su rol no permite responde con mensaje en español y 403. **El orden de las dos preguntas es parte de la regla:** primero el rol, después el dato, porque la respuesta del rol no depende del dato y darla primero no revela nada de él.

*Rojo primero, con cuatro mutantes:* invertir el orden de las dos preguntas lo mata **solo P3**, porque los demás casos de esa familia pasan una relación donde el rol y el dato coinciden y no ven el orden; confundir las dos respuestas lo matan N2 y P5; permitir por omisión una operación fuera del catálogo lo mata N5; y un detector que mire el fichero en vez de la función lo mata N14.

*Una premisa que no se dio por buena:* que una persona pueda leer **sus** roles en la base. La unitaria usa un cliente falso, así que comprueba el filtro que el código arma, no que la base lo deje pasar; si la regla de `usuario_rol` lo bloqueara, la compuerta devolvería una lista vacía y **negaría permisos a todo el mundo con las unitarias en verde**. Se midió contra la base real (`tests/base/prueba-autorizacion.py`).

*Costo declarado, con su salida escrita:* una página del grupo con sesión lee la sesión **dos veces** —el layout del grupo y la compuerta— más una lectura de los roles. **No se quita la del layout:** es la que impide que una página nueva se olvide de la sesión. Memorizar la lectura por petición va a versiones futuras (D-48).

**HU-07.1 · El modelo del no reportado y de los parámetros (tramo 6, 29/11/2026)**

```text
Ticket HU-07.1: No reportado: uno por asignación y día, con su marca de notificado; margen e
intervalo por organización, con la fecha desde la que rigen. Migración/DB. CA 6, 10, 13, 14.
Depende de HU-06.1 y HU-02.1.
```

*Decisiones del agente:* la regla por rol de `no_reportado` **no usa `public.puedo_ver_asignacion`**, que es la función que ya existía para esto. Diría sí también al **consultor** de la asignación, y aquí el consultor no ve nada, tampoco lo suyo (D-62): la condición pregunta por el supervisor de la asignación y va escrita en la propia regla, con un EXISTS sobre `asignacion`, no en una función nueva con los privilegios de su dueño. Así la lista cerrada de `supabase/comprobaciones/estructura.sql` no crece, no se añade superficie de confianza, y la regla por rol de `asignacion` se sigue aplicando dentro del EXISTS. Los parámetros de arranque los pone un **disparador de `organizacion`**, no la carga: así una organización no puede nacer sin ellos, y una organización sin parámetros no se clasificaría nunca.

*Dónde se calcula la fecha, y por qué ahí* (control **F4** del charter): `vigente_desde` se calcula en el motor, con sus tipos —`now() AT TIME ZONE <zona>` y `::date`—, y no pasa por el lenguaje anfitrión, que para un día del calendario solo tiene un instante disfrazado de fecha. Y se toma de `now()`, el inicio de la transacción, no del reloj en curso, así que dentro de una transacción la respuesta no cambia a mitad de camino (criterio de D-102).

> ⚠️ **Corregido por la ronda 1 de la revisión del tramo 6 (29/11/2026). Los párrafos de abajo no se reescriben: son el registro de lo que se dijo.** Tres correcciones. (1) **La regla `no_reportado_por_rol` no exigía el rol, solo el vínculo:** quien dejaba de ser supervisor al terminar la asignación seguía viendo sus no reportados con solo rol consultor, contra D-62 — y la regla de `asignacion` no lo rescataba, porque también autoriza por el vínculo. Ahora la regla pide `tengo_rol('supervisor')`, con los casos **N26b** y su control **P16b** (hallazgo 1 de la corrida 2; la corrida 1 lo trajo como sospecha). (2) **«a cualquier hora exactamente una de las dos zonas discrimina» es falso:** medido sobre los 1.440 minutos del día, entre las 10:00 y las 10:59 UTC difieren las dos; lo que el caso necesita, y es cierto siempre, es «al menos una». Y el esperado de **P2** se calculaba en otra transacción que el INSERT, lo que dejaba una carrera de medianoche: ahora se calcula en la misma (hallazgo 7 de la corrida 1 y 6 de la corrida 2). (3) **El caso P8 solo miraba el código de salida**, así que un disparador que cancelara el cambio en silencio lo pasaba: ahora cuenta las filas que el motor de verdad cambió (hallazgo 4 de la corrida 1). Se añadieron además los CHECK de finitud de fechas e instantes (hallazgo 8 de la corrida 1).

*Rojo primero, con cinco mutantes, todos muertos:* usar `puedo_ver_asignacion` en la regla lo matan **N24 —el escenario «el consultor y el reporte», que este ticket estrena— y P15**; una regla de `parametro` que no pregunte por el rol la matan N20 y N21, pero **no** N22, que mide la separación entre organizaciones y no el rol; quitar el disparador de sentencia lo mata N19, porque `TRUNCATE` no dispara el control por fila; tomar la fecha del servidor en vez de la de la organización lo mata P2 —a esta hora, su mitad «atrás»: a cualquier hora exactamente una de las dos zonas de los extremos discrimina, y por eso están las dos—; y un control de inmutabilidad que se olvide de `minutos_retraso` lo mata N13, que **exige el mensaje correcto**: el cambio seguía rechazándose, pero por el control equivocado. Esa es la lección del hallazgo 4 del tramo 5 aplicada antes de que la ronda la encuentre.

*Decisión de alcance declarada:* las nueve celdas de «Cambia: nadie» de estas dos tablas se prueban aquí **exigiendo `permission denied`**, no cualquier error, así que no heredan el defecto del hallazgo 4; la ampliación de las 45 celdas de las cinco tablas de los tramos 2 a 4 sigue siendo de HU-02.4 y va después de corregirlo (D-108). Y `minutos_retraso` **no lleva CHECK**: la especificación no lo pide y quien calcula ese número es HU-07.2. Queda dicho, no olvidado.

*Lo que se torció:* dos filas de la validación 1 a 1 decían FALLA la primera vez, por una diferencia de una palabra: el motor devuelve la definición de una llave foránea con el esquema delante (`REFERENCES public.organizacion(id)`) cuando se lee con `search_path = pg_catalog`, que es como la corre el verificador, y sin él cuando `public` está a la vista. Lo cazó la propia validación, que es para lo que existe.

**HU-02.4 · La matriz de permisos completa (tramo 7, 29/11/2026)**

```text
Ticket HU-02.4: Matriz de pruebas rol por operación, con un caso permitido y uno rechazado por
celda. Nace con los casos por rol hechos con una consulta directa a la base —un consultor frente
a otro, un supervisor frente a los supervisados de otro— sobre las tablas que existan, y crece
con cada operación y con cada tabla nueva: la fila la agrega el ticket que crea la operación.
Test. CA 1, 2, 3, 4, 5, 6, 7, 8. Depende de HU-02.2 y H-3.
```

*Una condición previa, y por eso va en dos commits:* el hallazgo 4 de la revisión interna del tramo 5 decía que el ayudante `rechaza()` daba por bueno **cualquier** error, así que no distinguía «lo cortó el privilegio» de «lo cortó otra cosa». Mientras eso no estuviera arreglado, cada una de las celdas nuevas habría sido un **verde falso**: por eso D-108 lo puso como condición y se corrigió primero, en su propio commit. Ahora `rechaza()` recibe un motivo y la matriz exige `permission denied`. En el mismo arreglo se cazó un segundo defecto de la misma familia: el conjunto esperado del caso **N30** salía del **mismo** diccionario que genera los casos, así que quitar una operación encogía los dos lados de la resta; ahora sale de la lista literal de la especificación, escrita aparte. Vistas correr las dos comprobaciones: con la operación «quitar» fuera del diccionario, N30 se pone rojo y **nombra** las tres celdas que faltan, donde antes pasaba en verde imprimiendo «6 de 9».

*Decisiones del agente:* la lista de tablas la da el **catálogo**, con la misma regla de exclusión que la comprobación de estructura, no una lista escrita en la prueba — es lo que pide el requisito, que una tabla de negocio nueva entre sola en la matriz. Se pudo hacer porque las sentencias no dependen de la forma de cada tabla: el motor comprueba el privilegio **antes** de mirar filas, así que un `where false` basta para intentar la operación sin tocar un solo dato. Con sentencias escritas a mano la lista habría vuelto a ser una copia que se desactualiza. La matriz pasó de las 9 celdas de dos tablas a las **72** de las ocho de negocio: tres operaciones por cada uno de los tres roles de persona.

*Rojo primero, cuatro controles vistos fallar:* **P1** clava las dos listas literales del requisito; **P2** cruza el catálogo contra las ocho tablas conocidas y, quitada una, la nombra; **P4** comprueba que las 72 celdas midan algo —con el privilegio abierto dentro de una transacción que se deshace, la misma orden **pasa**, así que un verde no confunde «el privilegio la corta» con «la orden no hacía nada»—; y saltada una tabla del recorrido, **N2** se pone rojo y nombra sus nueve celdas.

*Límite declarado:* los tres roles de persona comparten el rol de la base `authenticated`, así que las nueve celdas de una tabla son **la misma comprobación tres veces**. Valen porque vigilan que nadie abra ese privilegio más adelante, no porque distingan los tres roles. Y N30 detecta la celda que **falte**, no la que sobre: una operación en el diccionario que no esté en la lista de la especificación pasaría sin que nada se ponga rojo — no se corrigió aquí por la regla de corrección mínima y queda para H-5. En la especificación el párrafo «Lo que falta, declarado» queda **tachado, no borrado**.

**Deuda del tramo 6 · El día se cuenta por su zona, no por el servidor (29/11/2026)**

Entre los dos tickets entró una corrección que no es construcción del tramo 7, y por eso va en su propio commit. `tests/base/prueba-no-reportado.py` daba **68 de 70** desde la medianoche UTC. No era intermitencia ni defecto del producto: los dos casos tomaban la fecha del **servidor** (`current_date`, en UTC) donde el producto toma la del dato — **N5** choca contra un parámetro cuya `vigente_desde` la siembra el disparador con la zona de la **organización**, y **N26b** terminaba asignaciones con un «ayer» que el candado mide contra la zona del **cliente**. Ahora cada fecha se calcula por fila, leyendo la zona de su propia fila. *Lo que esto enseñó, y vale más que el caso:* estos dos casos **solo discriminan** entre la medianoche UTC y la de la organización, así que el rojo primero y los dos controles rotos a propósito se vieron **dentro** de esa ventana (04:07 a 04:13 UTC). Un verde fuera de la ventana no habría probado nada —pasa igual con el código viejo—: es el respaldo tomado después del cambio, en otra forma.

**HU-03.3 · La separación probada con datos, y qué prueba cada capa (tramo 7, 30/11/2026)**

```text
Ticket HU-03.3: Pruebas de separación en las dos capas, con dos organizaciones: por la
aplicación y con una consulta directa a la base. Cubren con datos todas las tablas que existan
al construirlo; cada tabla posterior agrega su caso en el ticket que la crea.
Test. CA 1, 2, 3, 4. Depende de HU-03.2 y H-3.
```

*Qué cierra:* los dos límites que HU-03.1 y HU-03.2 dejaron escritos — la comprobación de estructura probaba que la regla **existe**, no que no deje pasar datos; y el filtro del código se probaba con un cliente falso.

*Decisiones del agente:* por cada tabla y **por los dos lados**, una pareja de casos: ve al menos una fila propia y ninguna de la otra organización. El positivo no es adorno, y está medido: sembrando `aviso_inicio` solo en A, el caso negativo de A **sigue en verde** —cero porque no hay filas de B, no porque la regla funcione— y lo único que lo caza es **P2**, que exige dato en las dos y nombra la tabla que falte. El mirador es la **dirección**, el único rol que ve las ocho tablas: si el rol más amplio no cruza, ninguno cruza.

*Lo que se midió, y cambia lo que se puede afirmar:* con el filtro de organización de `consultar` quitado **por completo**, la suite de integración **sigue en verde** — la regla de la base tapa el defecto. También sigue verde con la clave de servicio en vez de la anónima, porque el rol lo fija el pase y no la apikey. Así que la integración **no** prueba que el código filtre —eso lo prueba la unitaria con cliente falso, que con esa misma rotura pone cuatro casos en rojo— ni la regla de la base por sí sola —eso es P3, que quita la regla restrictiva dentro de una transacción que se deshace y ve aparecer la fila ajena—. Lo que aporta, y ninguna de las otras dos, es el resultado de punta a punta con el cableado real. Queda escrito en los tres ficheros y en la especificación, porque sin ello el ticket se lee como si probara más de lo que prueba.

*Ajuste del agente sobre la letra del ticket, reversible:* el ticket dice «cada tabla posterior agrega su caso en el ticket que la crea», que supone lista a mano; se hizo del **catálogo**, como HU-02.4, y lo que el ticket de una tabla nueva tiene que agregar es su **dato**: si no lo agrega, P2 lo canta.

*Alcance declarado:* la parte «ni cambia nada» de los escenarios no entra, porque en esta entrega el privilegio corta toda escritura antes de mirar filas y el caso no distinguiría organizaciones; eso son las 72 celdas de HU-02.4.

**HU-07.2 · El núcleo de la clasificación (tramo 7, 30/11/2026)**

```text
Ticket HU-07.2: Regla de clasificación, el núcleo: quién entra y quién no al vencer el margen,
minutos de retraso, día laborable y vigencia de la asignación, y los parámetros que rigen ese día.
Modelo/Dominio. CA 1, 2, 3, 4, 9, 13. Depende de HU-07.1 y HU-06.2.
```

*Qué cierra:* los dos requisitos que HU-07.1 dejó declarados como «el cálculo es de HU-07.2» — cuál es el parámetro vigente, y quién entra al reporte al vencer el margen con sus minutos de retraso.

*Decisiones del agente:* `hoyDeLaOrganizacion` toma la fecha de la **zona de la organización**, no la del servidor (punto E-1, D-81): con la del servidor, una organización de América cambia de día por la tarde y las ejecuciones de la noche usarían el parámetro de mañana. `parametroVigente` elige la `vigente_desde` más reciente que no pasa de hoy, comprueba la **forma y el calendario** de la fecha antes de compararla como texto *(el calendario se añadió el 30/11/2026 por el hallazgo 2 de la ronda 1 de Thibaut: aquí decía solo «la forma», y era exacto —el código solo miraba la forma— pero por eso mismo el contrato de la función era falso; `2026-02-31` pasaba y el 1 de marzo le ganaba al 28)* y, ante dos filas con la misma fecha —que la base no puede producir, por su UNIQUE—, se queda con el valor menor: no para cubrir un caso esperado, sino para que la respuesta no dependa del orden en que llegó la lista (control **F4**). `clasificarAsignacion` evalúa las cuatro condiciones en el día de la asignación y devuelve, o los minutos de retraso, o **un solo motivo, el suyo**.

*Dos decisiones de diseño, y las dos para no tener la regla dos veces:* la condición 2 y los minutos **no se escriben aquí** — son el mismo cálculo que «puntual o llegada tardía» del aviso, el mismo umbral de D-68 visto por sus dos caras, y se toman de `clasificar`; si ese umbral se moviera, se movería para los dos. Y la condición 1 usa cuatro piezas que este ticket **exporta** de `lib/aviso/regla.ts`, un módulo ya aprobado.

*Ajuste del 30/11/2026 por el hallazgo 8 de la ronda 1 de Thibaut:* aquí decía que «el comportamiento no cambió, y lo que lo prueba es que sus 58 casos siguen en verde sin tocar ninguno». **Las dos mitades estaban mal.** El comportamiento **sí** cambió: `partesEnZona` comprueba el instante antes de formatearlo, así que un `Date` inválido se detiene nombrando el instante y ya no se informa como «la zona no existe». Y el verde de los 58 no era la prueba de nada, porque **ninguno de los 58 cubría esa entrada** — un conjunto de casos solo prueba lo que toca, y el verde de un conjunto que no llega al cambio es compatible con cualquier cambio. El cambio queda declarado como deliberado en `openspec/specs/aviso-inicio/spec.md` y su regresión es el caso **N28** de `tests/unit/aviso.test.ts`, visto fallar primero con la guarda neutralizada. La lección, que es la del lote entero de esta ronda: **una frase que generaliza —«no cambió», «cada sentencia», «obligatorio»— se escribe después de buscarle el contraejemplo, no antes.**

*El radio del fallo, decidido al revés de lo habitual* (control **F4**): que **falte** un parámetro **no lanza** — devuelve un resultado con su mensaje. El requisito exige que esa organización no se clasifique y que **las demás sí**, así que lanzar pondría el radio en toda la llamada en vez de en una organización. Una `vigente_desde` imposible **sí** lanza —dato que la base no puede producir— y su radio es la organización que la trae **si quien ejecuta la aísla**; desde la regla no se ve si lo hizo, y queda dicho.

*Rojo primero, medido 1 a 1: quince roturas, quince cazadas.* Las 41 pruebas pasaron a la primera, que es lo que no prueba nada. Se rompieron quince controles del producto, uno por uno y por separado, declarando **antes** qué casos debían ponerse en rojo. Dos cosas que la medición enseñó: (1) el agente esperaba que quitar el **uso** del no reportado pusiera en rojo también el caso de la fecha mal escrita — no, esa rotura deja la **comprobación** en pie; la expectativa estaba mal, no el control, y el apunte queda, porque corregir la expectativa para que la tabla salga verde es como se esconde un hueco; (2) la primera rotura del umbral del margen puso en rojo **trece** casos en vez de dos, porque rompía la compilación: una rotura que se lleva la suite entera no demuestra qué caso guarda el borde. La definitiva mueve el instante un milisegundo.

*Límite declarado que no se puede cerrar aquí:* la excepción al instante único —la condición 3 se comprueba con lo que hay en la base al tomar el candado— no se puede cumplir ni incumplir desde esta regla, que recibe los avisos como **lista ya leída**. Cumplirla es de HU-07.3, igual que el candado compartido y la transacción por asignación.

*Lo que el paso 2 de G6 destapó:* `tests/base/prueba-no-reportado.py` atribuía el límite de 24 horas a HU-07.2. Es del requisito «Correo agrupado al supervisor» (HU-07.4); HU-07.2 no tiene nada de 24 horas. Error anterior, corregido citando el **requisito** y no el ticket inferido.

*Lo que no pasó por la revisión adversarial:* nada del tramo 7, por D-74 — la ronda se gasta al cerrar el tramo, y se gasta sobre este pull request.

**`H-5` · La red de pruebas del tramo 5 (01/12/2026)**

```text
Ticket H-5: La parte de la deuda del tramo 5 que es red de pruebas: el hallazgo 5 —la prueba de
concurrencia, donde bloqueadas() cuenta los candados de todo el clúster— y el candidato 8 —la
limpieza de tests/integration/sesion.test.ts, que es una sola sentencia.
```

*Qué cierra:* las dos mitades de la red con la que se van a probar los tramos 8 y 9. Mientras un contador mida el clúster entero y una limpieza falle a mitad, un rojo de esos tramos no dice si es del código o de la prueba.

*Lo primero que hizo el agente fue reproducir el rojo, no leerlo de la ficha.* La ficha lo había medido el 28/11; se volvió a medir el 01/12 lanzando una espera de candado **ajena** —dos sesiones peleando por un candado de aviso— y la prueba cayó a **2 de 3 con P1 en rojo**, igual que decía. Con la corrección puesta, **3 de 3 bajo la misma condición**. Esa pareja de medidas es la que prueba la corrección; el verde a secas no probaba nada, porque la prueba ya daba verde en un clúster tranquilo.

*Decisiones del agente, tres:* **(1)** la espera se mide solo sobre los `pid` de las dos sesiones de la prueba, que cada una dice al abrirse; **(2)** se quita la espera fija y se espera a un **estado definido** —pasó el candado o lo está esperando—, leyendo una marca que la sesión emite, así que un `psql` lento ya no se confunde con un candado tomado y, si no se llega a ninguno de los dos estados, el caso se pone rojo diciendo eso; **(3)** el bloqueo cruzado se afirma por su **código `40P01`** y no por la palabra «deadlock», que depende de `lc_messages` — para eso las sesiones se abren con `\set VERBOSITY verbose`.

*Lo que la corrección compró además:* **P2 recupera su medición.** La cabecera de la prueba y la especificación decían, desde el tramo 5, que la exclusividad entre los dos disparadores se apoyaba «en la matriz de compatibilidad del motor, no en nuestra prueba», y que P2 **no observaba** que la segunda sesión esperara. Con el contador filtrado ya puede: P2 lo afirma. Son **tres redacciones de la misma frase** —primero juntaba dos cosas incompatibles, luego afirmaba de más, luego declaraba el límite— y solo la tercera tiene su medición detrás.

*Validado contra mutantes, que es lo que distingue una afirmación de un adorno:* con `for key share`, que no excluye nada, **P2 se pone rojo**; con `for update`, **P1**. Medido el 01/12 sobre una organización que ya existía, tomando solo candados en transacciones deshechas: la comprobación no escribió nada.

*Y una afirmación que el agente NO hizo, a propósito* (control **F4**): cuál de las dos sesiones aborta el motor en N1. El motor elige y no está documentado que elija siempre la misma, así que afirmarlo sería hacer depender la prueba de algo que no está garantizado. N1 afirma que la primera esperó y que el bloqueo cruzado ocurrió.

*Del cuarto defecto —la limpieza condicional— se corrigió la parte que es una palabra* (las dos sesiones hacen `rollback`, no `commit`) y el resto quedó **declarado**: la organización sobre la que pelean tiene que confirmarse, porque si no las dos sesiones no la verían, así que el borrado del `finally` es la única vía; lo que lo cubre es que pasa por `limpiar()`, que no se calla, y por `limpieza_incompleta()`, que pone la prueba en rojo al cerrar.

*El candidato 8, con su mecanismo medido sin escribir nada:* los tres borrados iban en **una** llamada a `psql()`, que corre con `ON_ERROR_STOP=1`. Comprobado con `select 1/0;` seguido de otra sentencia: la segunda **no corre** (código 3), y sola sí corre. Ahora cada borrado es su propia llamada con su propio informe.

*Lo que no entró, y se dice:* la suite hermana `tests/integration/separacion.test.ts` tiene el **mismo** defecto, cuatro borrados encadenados en una llamada. El candidato 8 nombra solo `tests/integration/sesion.test.ts` y el paso 4 del control G6 manda corrección mínima, así que queda anotado como candidato para la Dirección. Su fallo no es silencioso: el bloque 3 de esa suite comprueba el estado y lanza.

**HU-06.3 · El ajuste D-118: el rol se exige además del vínculo (01/12/2026)**

```text
Ticket HU-06.3 (la parte de D-118): recrea asignacion_por_rol y public.puedo_ver_asignacion(uuid)
exigiendo el ROL además del vínculo (D-118), con un caso permitido y uno rechazado por cada lado y
su comprobación de control; la migración de HU-02.4 ya está unida, así que va en una migración
nueva.
```

*El agujero, medido y no supuesto:* el candado de HU-02.1 solo impide quitar el rol **mientras** la asignación no ha terminado. Al terminar, el rol se puede quitar y el vínculo histórico queda en la fila, así que quien quedara solo con rol consultor seguía viendo las asignaciones que supervisó y sus avisos, contra D-62. Misma forma que la ronda 1 del tramo 6 cazó en `no_reportado_por_rol`.

*Orden de trabajo, por la sección 4 del `CLAUDE.md`:* primero los cuatro casos, en su propio commit, y después el código. Con el cuerpo anterior de la función la batería da **76 de 78** y los dos rojos son N31 y N32 —por la mitad del aviso; la mitad de la asignación la cubre la regla—. Con la corrección, **78 de 78**.

*Decisiones del agente, y cada una tiene su por qué:* **(1)** los **post-chequeos de la migración no se conforman con que el objeto exista**, porque el de antes también existía: comprueban que la definición pide los dos roles del vínculo, y se midió que discriminan —con la definición vieja los dos dan `false`—. **(2)** La validación 1 a 1 son 12 filas, y las dos que más valen son las de «**la forma vieja ya no está**»: una fila que solo dijera «exige el rol consultor» pasaría también con una condición que exigiera el rol **y además** conservara la rama antigua, que vuelve a abrir el agujero entero. Medido que la validación se pone roja: con el cuerpo viejo, tres filas dicen FALLA y las otras siguen en OK, que es el radio correcto. **(3)** `aviso_inicio_por_rol` **no se recrea**: cuelga de la función, así que el endurecimiento le llega sin tocarla — y eso no se deja implícito, lo comprueban N31, N32 y una fila de la validación.

*Una decisión que el agente tomó y luego revirtió, y se registra porque la lección es del método:* la validación de HU-02.1 fijaba el **texto completo** de esa regla y pasó a FALLA al cambiarla. El primer arreglo fue estrechar esa fila a propiedades. Correr las pruebas mostró el costo: el caso **N16** de `prueba-validacion-usuario-rol.py` es un **desvío** que afloja esa regla para que deje ver las de los compañeros, y lo que lo caza es justo la comparación del texto — estrecharla **movía esa cobertura a otro fichero**. Se revirtió y se mantuvo el texto completo, con el texto nuevo. **Mover cobertura es peor que duplicar una expectativa**, y la diferencia solo se vio corriendo la batería, no razonando.

*Y el «esperado» de esa fila no se copió de la salida de lo que se valida,* que es la trampa evidente: el motor reescribe lo que se le da —paréntesis en cada comparación— y cualifica las funciones con su esquema porque la validación corre con `search_path = pg_catalog`. Las dos reglas de reescritura se comprobaron creando una política de la **misma forma** sobre una tabla de ensayo **aparte**, en una transacción deshecha.

*Lo que no se tocó, y se dice:* `public.supervisa_a(uuid)` y `public.puedo_ver_cliente(uuid)` siguen autorizando por el vínculo sin pedir rol, con la misma forma. D-118 nombra dos objetos y se corrigieron esos dos; ampliarlo sería decidir por la Dirección en vez de preguntarle. El detalle de N31 y N32 deja ver la medición: **el cliente sigue viéndose**.

*Tampoco se tocó el «62 casos» de la especificación,* que ya era falso y ahora lo es más —son **78**—: es el hallazgo 6, asignado a `H-6`, y la ficha explica que corregirlo antes es corregirlo dos veces porque el número se vuelve a mover. Con estos cuatro casos se movió otra vez.

*Lo que no pasó por la revisión adversarial:* nada del tramo 8. La ronda se gasta al cerrar el tramo, y **no debe lanzarse antes**: D-74 da una por tramo y las dos excepciones se gastaron en el tramo 7 (D-117 y D-121).

**HU-06.3 y HU-07.3 · Dónde vive la regla: D-124 y D-125 (01/12/2026)**

```text
Las 2 decisiones, de acuerdo con tus propuestas:
1 Vamos con opción B.
2 Sección aparte.
Cerremos el tramo 8.
```

*Qué había que decidir, y por qué no lo decidió el agente:* la especificación pedía que la operación de registro **calculara** dentro de la base qué asignación toca y si el aviso es puntual. Al ir a escribirla se midió que **PostgreSQL 17.6 no implementa la decisión de cambio de hora de la especificación**: `AT TIME ZONE` resuelve la hora repetida y la hora que no existe **al contrario**, en los dos casos y en las dos direcciones (Madrid 25/10 02:30 → `01:30Z` donde la decisión pide `00:30Z`; Auckland 05/04 02:30 → `14:30Z` donde pide `13:30Z`; Madrid 29/03 02:30 → `03:30` local donde pide `03:00`). Calcular ahí haría discrepar la base de la pantalla hasta en una hora el día de un cambio de hora. Las tres salidas cambiaban un documento aprobado o metían la regla en dos sitios, así que se llevaron a la Dirección con una recomendación en vez de elegirlas. El hermano ya decidido —`parametroVigente`— es lo que empujó a la B.

*Lo que D-124 reparte:* el cálculo queda en `lib/aviso/regla.ts`; la base sigue exigiendo **ella misma** usuario activo, sesión vigente, la asignación del consultor **con su rol** (D-118), la unicidad y el candado. **Y la garantía de HU-07.CA-20 no se pierde: se conserva por otra vía** —ya con el candado, la operación rechaza un «puntual» si existe el no reportado de ese día—. Es comprobación de **dato**, sin aritmética de fechas, así que no reintroduce el problema que la decisión quita. La lista de respuestas de la petición pasó de **seis a siete**, y la séptima es la única que decide la base.

*Decisiones del agente, con su medición:* **(1)** el rechazo del «puntual» viaja con un **SQLSTATE propio** (`CT001`), no distinguible por el texto del mensaje, que depende del idioma; lo fija N1b y su **control** P4c, que comprueba que otro rechazo de la misma función **no** lleva ese código. **(2)** La operación **no puede ser `STRICT`**: `minutos_retraso` nulo significa «puntual», así que declarada `STRICT` perdería todos los avisos puntuales **en silencio**; el mutante lo midió — tumba **16 de 23** casos. **(3)** El motivo de la asignación nombrada se obtiene llamando a `cualToca` **con esa sola asignación**, en vez de volver a derivarlo: `motivoDe` no se exporta a propósito.

*Dos cosas que la medición corrigió del propio agente, y valen más que el código:* **(a)** declaré que quitar `consultor_id = auth.uid()` tumbaría N2 **y N3**, y que quitar `es_mi_organizacion` tumbaría N5 **y N6**. Es falso: **N3 y N5 están protegidos por dos controles independientes cada uno**, así que ningún mutante simple los tumba y hacen falta los combinados. No es un hueco de la suite: es defensa en profundidad, y antes de medirla no sabía que estaba ahí. **(b)** Una fila de la validación que buscaba `pg_catalog.coalesce` dio **FALLA con las dos llamadas ya corregidas**, porque `pg_get_functiondef` devuelve el cuerpo **con sus comentarios** y el comentario que explica el defecto lo nombra. Una búsqueda de texto no distingue código de prosa, y eso se dice en la fila en vez de aparentar que sí.

*D-125, y por qué la sección aparte es MÁS seguridad y no menos:* la ejecución recurrente lee con la credencial del sistema, que **se salta las reglas de la base**, así que para ella el filtro del código es la **única** capa. Escondida en un módulo de ejecución sería la única consulta del producto sin vigilancia estructural; dentro de `lib/datos/separacion.ts` la vigila la prueba **P5**, que pone en rojo cualquier `.from(` o `.rpc(` fuera del módulo. La organización es parámetro **obligatorio**, y la única lectura sin filtro —la que lista las organizaciones— tiene la tabla **fijada**, porque una puerta sin filtro vale para la tabla que la necesita y para ninguna otra.

**HU-07.3 · La operación que escribe el no reportado, y lo que la prueba corrigió (01/12/2026)**

*Por qué existe, que no es para escribir:* la credencial del sistema ya tiene `INSERT` en `no_reportado` y omite las reglas. Lo que **no** puede hacer desde el cliente oficial es lo que el requisito exige: cada asignación en su propia transacción, con el candado compartido, y leyendo los avisos **dentro** de esa transacción, porque la condición 3 es la excepción al instante único. Eso solo ocurre dentro del motor.

*El error del agente, y cómo se cazó:* la función se escribió `SECURITY INVOKER` argumentando que no necesitaba los privilegios del dueño. **El argumento era falso** y los siete casos de comportamiento cayeron con `permission denied for table asignacion`. Medido: `service_role` tiene `SELECT` solo en `parametro` y `no_reportado` — **no** en `organizacion`, `asignacion`, `cliente` ni `aviso_inicio`. Y `DEFINER` es aquí **menos** privilegio: la credencial recibe `EXECUTE` sobre la operación y sigue sin poder leer esas tablas. Es el paso 6 del control G6 haciendo su trabajo: la propiedad se declaró de memoria y el motor dijo lo contrario.

*El control que también hizo su trabajo:* la comprobación de estructura tiene una **lista cerrada** de funciones con privilegios del dueño (D-74) y las dos operaciones nuevas no estaban en ella — dos fallas, y `prueba-comprobacion-estructura` bajó a 30 de 35. Una función así se declara a mano o no pasa. El comentario de la lista **ya anticipaba** «la operación de registro del aviso»: la entrada no existía porque la función no existía.

*Lo que queda y por qué no se escribió:* la orquestación de HU-07.3 necesita leer esas cuatro tablas, y hoy no puede. **O cada lectura pasa por una operación como ésta, o la credencial recibe `SELECT`.** Es una frontera de seguridad —con B, una clave filtrada lee los datos de todas las organizaciones— y la decide la Dirección. Recomendación y costos en `docs/revisiones/tramo-8-ci-local-20261201.md`, sección 5. Empezarla por un camino y cambiarla después costaría más que esperar.

*Lo que no pasó por la revisión adversarial:* nada del tramo 8, por lo mismo de siempre.

**HU-07.3 · La orquestación, y qué puede leer la credencial: D-126 (01/12/2026)**

```text
Vamos con A
```

*A qué contestaba:* a la pregunta que cierra la entrada anterior. **A** es que cada lectura de la ejecución recurrente pase por una operación de la base; **B** era darle `SELECT` a la credencial. El registro la recoge como **D-126**: con ella, una clave filtrada no puede leer los datos de ninguna organización, solo pedir lo que las operaciones devuelven. El costo se aceptó dicho: una operación por lectura.

*Decisión del agente:* son **cinco** operaciones, agrupadas por **qué datos mueve cada una** y no por cuántas tablas toca, porque el punto E-6 del requisito es sobre los datos. El turno vive en una tabla y no en un candado de consejo, que muere con la transacción o depende de una conexión que el repartidor no garantiza.

*Lo que la medición corrigió del agente:* **(1)** declaró 120 minutos en el escenario de la caída y el requisito dice **150**: el código tenía razón y la declaración no. **(2)** `rangoDeDias` no aislaba por asignación, y una zona ilegible tumbaba la organización entera. **(3)** Las 382 pruebas unitarias pasaban y **la compilación fallaba**: la suite verde no prueba que compile. **(4)** El arnés de la prueba con datos no detenía `psql` en el error, así que los diecinueve negativos medían **al revés**. Todo está en el mensaje de `cbbcada`.

**Tramo 8 · Ronda 1 de la revisión adversarial: D-127 a D-132 (01/12/2026)**

```text
Clasifica primero.
Seguido procedamos a corregir y cerrar el tramo 8.
```

```text
Recomprueba los tres
```

```text
Manda el inicio
```

```text
De acuerdo con ambos, riesgos aceptados y como característica futura.
1. C1-#7, el dueño restringido.
2. C2-#10, los falsos verdes de N13.
```

*Lo que volvió:* **23 hallazgos** en dos corridas: 2 críticos, 14 altos y 7 medios. Se cerraron **20 corregidos, 3 aceptados** (D-130, D-131 y D-132) y ninguno descartado. El detalle está en `docs/revisiones/tramo-8-hu-06.3-hu-07.3-h-5-h-6-aviso-reporte-ronda1-respuesta.md`.

*El crítico, y por qué lo decidió la Dirección:* la operación de registro está concedida a `authenticated`, así que un consultor podía llamarla **sin pasar por el servidor**, y la base creía el instante, el día y la clasificación que le mandaran. Con **N16** se vio escribir el aviso **de mañana**, que habría impedido su no reportado. El agente presentó dos caminos: recomprobar los tres datos, o solo el instante y el día. La Dirección preguntó qué implicaba dejar el tercero declarado y qué hacía falta para mandar el inicio, y eligió cerrarlo entero (**D-127** y **D-128**). La base **verifica, no decide**, así que D-124 sigue en pie.

*Las otras dos decisiones de la ronda:* **D-129** le da a la marca de notificado su propia operación y le quita a la credencial del sistema todo privilegio sobre `no_reportado`, que era el residuo que D-126 había dejado para el tramo 9. **D-130** fija en 15 minutos la caducidad del turno, como excepción declarada: la cifra la había elegido el ticket sin aprobación, y así no era un riesgo aceptado sino un incumplimiento.

*Dos correcciones a lo que el agente dijo, y las dos están en la respuesta:* el título de `9804ee1` dice «cada uno visto en rojo» y **no es cierto para todos**: dos hallazgos no tienen prueba que pueda ponerse roja, y N17, P1 y P13 son pruebas de límite, validadas contra mutantes. Y la cabecera de una migración ya empujada afirma que la base hace «la MISMA aritmética» que el servidor, cuando elegía el margen con el día del **cliente** y D-81 manda el de la **organización**. Lo encontró la revisión interna, como su único alto, y **había nacido de una corrección nuestra** (D-128). La migración no se reescribe: lo corrige la siguiente.

**Tramo 8 · Ronda 2: D-133, D-134 y la precisión del control G6 (01/12/2026)**

```text
Vamos con opción A, en el peor escenario afectaría sólo el primer día.  A futuro podemos revisar
el log de cambio de los parámetros, así se explicaría más fácil.
```

```text
D-133, aprobado.
[…]
De acuerdo con propuesta del paso 3 de G6.
```

*Lo que volvió:* **7 hallazgos**, 2 altos y 5 medios: **6 corregidos y 1 aceptado** (D-133). **Los 7 nacen de correcciones nuestras**, uno de ellos en parte, y la revisión interna de estas correcciones dio 6 de 6. La respuesta lo dice sin suavizarlo: la serie no está mejorando.

*El error que más enseñó:* el agente midió la espera del candado **con un solo tope puesto** y escribió que por la API la base cancela con `55P03`. La API trae los dos topes a la vez y gana el de la sentencia: **`57014`**. La cifra era una medición de verdad, hecha por un camino que no era el real.

*Lo que se hizo con eso:* la Dirección precisó el paso 3 del control **G6**. Toda afirmación nueva que deja una corrección se relee contra el camino real —el rol, el tope, el entorno— y toda cifra citada se vuelve a medir. La primera relectura, sobre **37 afirmaciones**, encontró **24 ciertas, 4 falsas, 4 parciales y 5 no verificables**. Las cuatro falsas tenían la misma causa: aquella medición.

*Un error de proceso, admitido:* D-74 da una ronda por tramo, y **esta segunda se lanzó sin registrar su excepción**. La regularizó D-135.

**Tramo 8 · Cinco decisiones de la Dirección: D-135 a D-139 (01/12/2026)**

```text
Vamos con la 3 ronda acotada.
```

```text
A1, A3, A4, A5 y B1: de acuerdo.
```

*Qué decidió:* **D-135** autoriza una tercera ronda, limitada al `diff` de las correcciones de la segunda, y regulariza la segunda. **D-136** deja `cliente_por_rol`, `puedo_ver_cliente` y `supervisa_a` pidiendo solo el vínculo, como riesgo aceptado. **D-137** (A3 y A4) cierra la dispensa D-120, porque la integración continua volvió a correr. **D-138** acepta que no haya registro persistente de la ejecución, y **D-139** deja la tolerancia del aviso en ±5 minutos hasta medir el desfase de relojes.

**Tramo 8 · Ronda 3 y cierre: D-140 y D-141 (01 y 02/12/2026)**

```text
A1 y M4: de acuerdo, opción A para ambos.
```

```text
Procede con tus recomendaciones para E1, E2, E3 y E4.
```

*Lo que volvió:* **4 hallazgos**, 1 alto y 3 medios: **3 corregidos y 1 aceptado** (D-140). Los 4 tocan texto que escribimos al corregir.

*El hallazgo que se quedaba corto:* el revisor dijo que el registro del servidor no podía decir **qué** parámetro falta. Al leer el código, ese camino **no dejaba nada** en el registro. Se corrigió el código y no el escenario, con sus casos en rojo primero: N16 daba **0 llamadas** al registro.

*La revisión interna:* 0 críticos, 0 altos, 6 medios y 8 bajos. **De los 14, 6 ya existían y nuestras correcciones los dejaron contradichos**, sin compartir necesariamente las palabras. De ahí salió la segunda ampliación de G6 (paso 2, el 02/12): por cada frase **nueva** se busca también lo que ella contradice.

*Qué aprobó la Dirección con E1 a E4:* tres precisiones a D-133, D-136 y D-140; **cerrar sin cuarta ronda**; quitar las rutas locales de los informes del tramo 8 (D-95); y **D-141** como riesgo aceptado.

*Lo que sí y lo que no pasó por la revisión adversarial:* las dos entradas de este tramo que dicen «nada del tramo 8» eran ciertas al escribirse y **ya no lo son**: hubo **tres rondas**. La última revisó hasta `724777f`, así que **el revisor externo no ha visto** las correcciones de la ronda 3 ni lo que vino después.

**Tramo 8 · El cierre documental (02/12/2026)**

```text
Después avanza con tus recomendaciones en F1, F2 y F3.
```

```text
F4 qué significa?  Al aceptar las rutas de la primera versión no se pueden ocultar?
```

```text
De acuerdo, en el tramo 10, no quería reescribir por eso.
```

*Qué se hizo:* F1 neutralizó las rutas locales de seis informes ya unidos (20 líneas), F2 amplió D-134 **solo al margen** y F3 es la ampliación de G6 de la entrada anterior. F4 preguntaba si D-97 cubría las rutas que quedan en el historial. **El agente había recomendado ampliarla sin mirar antes qué decían esas rutas**, y lo corrigió al contestar: D-97 se fundó en que no traían clientes, empresas ni contratos. La Dirección confirmó que no los traen, y entonces la amplió.

*El README, medido y no arrastrado:* al volver a medir su tabla de pruebas salieron cinco cifras viejas y cinco suites sin listar.

*Lo que queda para `H-6`:* el caso P4 de `tests/base/prueba-matriz-permisos.py` imprime «24 de 24 celdas» y ya recorre **27**, porque el tramo agregó una tabla. El veredicto es correcto y el mensaje no. La última de las tres respuestas de arriba lo lleva al tramo 10 (**D-142**), calculado y no escrito a mano.

**Tramo 9 · Las decisiones antes del código: D-143 a D-147 (02/12/2026)**

```text
Procede con tu recomenación en E1, E2 y E3.
```

```text
Vamos con tus recomendaciones.
```

*A qué contestaba la primera:* a tres preguntas que frenaban el tramo, cada una con sus opciones y su costo. De dónde saca la pantalla el margen, que el consultor no puede leer (**D-143**); por dónde sale el correo, sin proveedor elegido (**D-144**); y si `H-4` sigue siendo un despliegue, cuando el curso acepta un video (**D-145**).

*A qué contestaba la segunda:* a dos huecos que el agente encontró al releer esas decisiones antes de construir. D-143 no decía **con qué instante** se elige el margen: con el reloj de la base, la pantalla y el registro podían elegir márgenes distintos en la medianoche en que entra uno nuevo (**D-146**). Y D-145 no nombraba dos comprobaciones de `H-4` que sí se pueden hacer en local (**D-147**).

*Lo que se verificó y no se usó:* un subagente citó unas líneas del recorte que no existen. El agente comprueba las líneas citadas antes de usarlas, y ese dato se descartó.

**HU-06.4 · La pantalla del consultor (tramo 9, 02/12/2026)**

```text
Ticket HU-06.4: Pantalla del consultor, primero para teléfono: botón único con el cliente,
confirmación con la hora, motivo cuando no hay botón, aviso de fallo con reintento, y nada que diga
que fue reportado.
```

*Orden de trabajo:* primero la especificación y las pruebas, en su propio commit, y después el código. `tests/base/prueba-margen-vigente.py` dio **0 de 16** sin la operación y **16 de 16** con ella. De 12 controles rotos a propósito cayeron 11; el otro es equivalente y está declarado en la cabecera.

*Decisión del agente:* la acción toma **un solo instante**, antes de esperar nada, y con él pide el margen, decide y registra. Así las tres cosas no pueden hablar de días distintos.

*Lo que se vio en el navegador, en tamaño de teléfono:* el botón con el cliente que tocaba a esa hora, el fallo sin conexión y la pantalla que quedó vieja. El aviso real se hizo después, con HU-07.5.

*Lo que el agente hizo mal:* editó siete ficheros con un guion en vez de con la herramienta de edición, contra sus propias reglas. Lo dijo, y revisó el resultado con las pruebas, las referencias y el resumen del `diff`, **no línea por línea**.

**HU-07.4 · El correo agrupado al supervisor (tramo 9, 02/12/2026)**

```text
Ticket HU-07.4: Correo agrupado: uno por supervisor y ejecución, solo con lo nuevo, solo con los
supervisados de quien lo recibe, con el contenido mínimo, y ninguno cuando no hay nada nuevo.
Incluye entregarlo al servicio de correo desde la ejecución recurrente.
```

```text
Aprobado E1 y E2

Sigue con HU-07-.4

El traspaso lo hacemos después.
```

*A qué contestaba:* E1 era subir HU-06.4 para que corriera la integración continua. E2, registrar un aviso real en la base local y reconstruirla después, porque un aviso no se puede borrar.

*Decisiones del agente, dichas a la Dirección para que las objetara:* el asunto lleva la fecha de **hoy de la organización**, que D-144 no precisaba; y un servidor de correo mal configurado **no detiene la clasificación**, sino que esos correos cuentan como fallidos. La biblioteca es `nodemailer` 10.6.0, en versión exacta: la 10.6.3 había salido ese mismo día y no se tomó.

*Lo que se torció:* el primer commit de las pruebas decía que el rojo era por los módulos que faltaban, y era un **error de sintaxis del agente**. Se corrigió y se enmendó antes de subir nada. Desde entonces se lee el mensaje del fallo antes de llamarlo rojo.

**Tramo 9 · D-148: el correo también exige el rol (02/12/2026)**

```text
Empuja F1 y F2 de acuerdo.

Prepara traspaso.
```

```text
C3, La prórroga la pido mañana.

C4, procede.

El F2 ya estaba aprobado desde la sesión anterior.

Que falta para cerrar el tramo 8?
```

*Qué decidió:* F1 era subir HU-07.4. F2 es **D-148**: al supervisor que ya no tiene el rol no le sale el correo, aunque siga activo. D-118 lo exigía para ver las asignaciones y los avisos en la aplicación, y el correo lleva los mismos datos de personas.

*Cómo se probó:* el caso N14 de `tests/base/prueba-lecturas-del-correo.py` falló primero por la razón correcta: devolvía la fila de ese supervisor. Con la migración, **20 de 20**. De seis mutantes cayeron cinco; el otro es equivalente, porque la llave foránea ya ata el rol a la organización.

*Dos errores del agente que la Dirección cortó:* volvió a preguntar por F2, ya aprobada, y propuso que el revisor externo viera las correcciones de la ronda 3 del tramo 8, cuando ya estaba decidido cerrar sin cuarta ronda. Lo retiró.

**HU-07.5 · La clasificación de punta a punta, y el defecto que destapó (tramo 9, 02/12/2026)**

```text
Ticket HU-07.5: Escenarios de punta a punta de la clasificación, con reloj controlado sobre el
ejemplo de inicio 08:00, margen 60 e intervalo 5: 08:59, 09:00, 09:02, sin aviso, aviso posterior,
caída y concurrencia.
```

*Lo que no entra, por el recorte v7:* el aviso posterior de punta a punta y la concurrencia.

*El defecto:* **la ejecución recurrente no se podía llamar por HTTP.** `middleware.ts` mandaba a `/entrar`, con un 307, toda llamada sin cookie, y el disparador no trae cookie. Las pruebas llamaban a la ruta directamente y no lo veían; apareció con el servidor en marcha. La especificación ya declaraba esa ruta como excepción, así que se corrigió sin abrir una decisión: pasa solo la ruta exacta, y su compuerta sigue siendo el secreto. `tests/integration/clasificacion.test.ts` pasa ahora por la puerta antes de llegar a la ruta, y se vio en rojo.

*Los mutantes:* 7 de 8 cazados. Sobrevive que la regla no mire los avisos, porque la base los vuelve a mirar. Está declarado en la cabecera de la prueba.

*Una prueba que fallaba al azar:* N13 de `tests/unit/correo.test.ts` buscaba un teléfono en el texto y a veces lo encontraba en los decimales de una duración. Con el reloj de la medición fijo pasó **25 de 25**.

```text
salio esto
```

```text
Esto es parte del tramo 9?
```

```text
Sí, súbelos
```

*La llamada real, que corrió la Dirección* (02/12/2026, 23:30:02, con el servidor en marcha). Sin el secreto, **401**. Con él, lo leído después en la base y en el buzón de prueba: **4 no reportados, todos marcados como notificados, y 2 correos**, uno por supervisor.

| Persona (datos de arranque) | Inicio | Minutos de retraso |
|---|---|---|
| Consultoría Alfa | 08:00 | 930 |
| Consultoría Alfa | 13:00 | 630 |
| Supervisión Alfa con asignación | 09:00 | 870 |
| Consultoría Beta | 08:00 | 930 |

*Su límite:* la captura de la Dirección llega hasta el 401. La respuesta **200 no se vio**; lo que prueba que la ejecución corrió es lo que dejó en la base y en el buzón.

*El aviso real:* lo pulsó el agente en el navegador sobre una asignación temporal de las 22:00. Quedó guardado a las 22:24:58 como puntual, la pantalla lo mostró al recargar y no entró al reporte. Después se reconstruyó la base local.

**Tramo 9 · El cierre documental: recorte v7, `postcss` y estos dos documentos (03/12/2026)**

```text
De acuerdo, con la S1 acotada.

Luego, seguir con el recorte v7.
```

```text
Sigamos con C4, readme y prompts.
```

*Qué es cada cosa:* S1 es una regla de trabajo del agente y no toca este repositorio. El recorte v7 escribe lo que decidieron D-145 y D-147, y nombra **nueve** comprobaciones que quedan como riesgo aceptado. La novena no la nombraba D-145: son cuatro casos de `tests/base/prueba-usuario.py` que también exigen el servicio gestionado.

*C4, medido antes de decidir:* `pnpm audit --prod` daba **4 avisos**, 2 altos y 2 moderados, todos de la copia de `postcss` que fija `next` 15.5.29. Ninguna versión 15.5 de `next` trae una corregida, y pasar a la 16 es un salto de versión mayor. Se forzó la 8.5.33, que el proyecto ya instalaba por Tailwind (`pnpm-workspace.yaml`). Los avisos pasaron de **4 a 0**, y el CSS compilado es idéntico byte a byte antes y después.

*Lo que apareció de paso:* sin `--prod`, la auditoría daba **6 avisos en las herramientas de desarrollo**, 3 críticos y 3 moderados, que no viajan con la aplicación. C4 no los cubría, así que el agente no los tocó y los llevó a la Dirección, con la recomendación de aceptarlos como riesgo por el plazo.

```text
Realicemos los push y procedamos con las correcciones.
```

*Qué decidió:* corregirlos, contra la recomendación del agente. **El agente había sobrestimado el costo.** Cinco salieron con Vitest 4.1.12, un solo salto de versión mayor, sin cambiar ninguna prueba. El sexto, con `cross-spawn` 7.1.2, que ESLint ya admitía. Como esa versión tenía días de publicada, antes de tomarla se leyó su diferencia con la 7.0.6. `pnpm audit` da **0 avisos**.

*Cómo se comprobó que el motor nuevo prueba lo mismo:* los conteos no cambian (449 unitarias y 25 de integración), y **seis roturas a propósito, en una copia desechable, cayeron las seis**. Un verde después de cambiar el motor de pruebas no basta: podría no estar mirando. Además se releyó el informe que lee `scripts/comprobar-guardias-integracion.py`, porque su límite está anclado a la versión: la 4.1.12 agrega la clave `tags`, que ese control no mira.

*Lo que no pasó por la revisión adversarial:* nada del tramo 9 al escribir esta entrada. Su ronda se corre después.

**Tramo 9 · Ronda 1 de la revisión adversarial: D-149 a D-153 (03/12/2026)**

```text
Prepara la ronda para Thibaut
```

```text
Aprobadas las recomendaciones para T1 a T5.

Sigue con revisión interna, la respuesta escrita y el PR.
```

*Lo que volvió:* **10 hallazgos**, 1 alto y 9 medios. El agente los comprobó uno a uno contra el código o la base antes de llevar a la Dirección los que pedían decisión. T1 a T5 son **D-149 a D-153**. El detalle está en `docs/revisiones/tramo-9-hu-06.4-hu-07.4-hu-07.5-pantalla-correo-ronda1-respuesta.md`.

*El que más enseñó:* la prueba de punta a punta recorre todas las organizaciones, y suponía que ninguna otra tenía parámetros en 2025. Con una organización ajena sembrada a propósito, la ejecución la procesó y la suite lo dijo **después**. Ahora lo comprueba antes de llamar.

*Dos correcciones del agente a sí mismo:* **(1)** cambió las cabeceras de dos migraciones ya subidas, y esas no se editan; las devolvió a su texto. **(2)** Al contar las operaciones del sistema, el hallazgo decía ocho y el catálogo dio **nueve**.

*La revisión interna:* otro agente, sin contexto, revisó las correcciones y dio 15 hallazgos, **10 nacidos de ellas**. El más serio no lo es: la ejecución recurrente, del tramo 8, no comprueba el corte de 1.000 filas de la API. Se escribió como límite conocido y se llevó a la Dirección, con la recomendación de corregirlo.

```text
Sí, corrígelo
```

*Qué cambió:* **D-154**. Al llegar a 1.000 asignaciones, esa organización sale como fallo y las demás siguen. Los dos casos se vieron primero en rojo: la organización salía «procesada».

**H-6 · La deuda de texto del tramo 5 (tramo 10, 03/12/2026)**

```text
Ticket H-6: La parte que es texto y un número: los hallazgos 6 (la especificación dice 62 casos
y son 74), 7 (scripts/referencias.txt afirma «desde el tramo 5» y es falso), 9 (el comentario del
SQL explica el mecanismo por un orden que PostgreSQL no garantiza, cuando lo que lo hace correcto
es que FALSE AND … es FALSE) y 10 (el JSDoc de cerrar quedó colgado del tipo nuevo), más el
candidato 9, la carrera de medianoche de P25. Y lo de D-142: el número que imprime P4 de
tests/base/prueba-matriz-permisos.py se calcula de las tablas y las operaciones, y se ponen al
día los textos vivos que dicen «24» o «72».
```

*De dónde sale el texto:* los tickets de H-4 y H-6 se citan del recorte v7 (`docs/trazabilidad/05-Tickets/Recorte-Entrega-20261203-v7.md`), que aplicó D-145 y D-147 y rehízo la fila de H-4: hasta la v6, H-4 era el despliegue.

*Lo que se hizo:* P4 de `tests/base/prueba-matriz-permisos.py` calcula ahora su total, y con el control roto en una sentencia da 26 de 27 en rojo. La especificación de `acceso` pasa de 62 casos a los **78** que hay.

*Lo que no se hizo como pedía el ticket:* el hallazgo 9 está en los comentarios de una migración ya subida, y esas no se editan. **D-155** lo corrige en la especificación de `acceso`, y la migración queda intacta.

**H-4 · La demostración: el video, sobre la base local (tramo 10, 03/12 a 09/12/2026)**

```text
Ticket H-4: La demostración de la entrega: un video de 2 a 3 minutos sobre la base local, y dos
comprobaciones hechas en local y dichas así: avisar toma menos de 5 segundos desde que el
consultor abre la aplicación, con sesión vigente (H-4.2, HU-06.CA-14) · un correo de ejemplo
llega al buzón de prueba (H-4.1).
```

*Lo que el video obligó a decidir:* el guion se revisó escena por escena contra el código, y dejó dos decisiones. **D-156** lleva a versiones futuras un correo diario al supervisor, aunque nadie haya faltado. **D-157** da nombres de personas inventadas a las seis cuentas de arranque, que se llamaban por su rol.

*El reloj:* las horas de la semilla son fijas y el servidor toma la hora real, así que cada toma tenía su ventana. La de las 07:50 ya había pasado.

```text
Procede con los cambios para hacerlo ahora
```

*Qué hizo el agente:* pasó las organizaciones y los clientes a otro huso horario, **solo en la base local**, con un script con mensajes propios y validación 1 a 1, que se detiene si ya hay avisos. El repositorio no cambió.

```text
Variante Zutana, la revisión Alfa queda como contingencia
```

*Qué decidió la Dirección:* que el correo de Alfa mostrara a una persona que falta y que después avisa tarde, en lugar de a una que no avisa en todo el día. La especificación lo respalda: se acepta un aviso después del reporte, y lo ya notificado no se repite.

*H-4.1:* el correo llegó al buzón de prueba local el 07/12/2026, y se ve en el video.

*H-4.2, medido cuadro a cuadro sobre la toma del consultor* (60 cuadros por segundo, ±17 ms): la aplicación tarda **0,57 s** en mostrar la pantalla con el botón después de entrar, y **0,12 s** desde el toque hasta la confirmación. Entre la pantalla y la confirmación pasan **6,6 s**, porque la toma esperó 6,5 s antes de tocar, al ritmo de la voz. La Dirección decidió publicar las dos cifras y no una sola. *Su límite:* el criterio cuenta el tiempo de la persona, y la toma no mide el de una persona en uso real.

**Tramo 10 · Las dos rondas de la revisión adversarial y D-158 (08/12 y 09/12/2026)**

```text
No estoy cerca de la máquina, puedes ejecutar a Thibaut?
```

*Lo que volvió en la ronda 1:* **7 hallazgos**, 1 alto y 6 medios, sobre las correcciones del tramo 9 y el tramo 10. Cinco nacen de nuestras correcciones. Antes de corregir, el agente comprobó las cuatro sospechas en el código y en la base: dos se confirmaron y dos se descartaron.

```text
Corrige los 7 hallazgos
```

*Lo que no se podía corregir en una ronda:* la matriz de permisos no tiene un caso por cada operación y cada situación, y la especificación no lo declaraba.

```text
Riesgo aceptado
```

*Qué decidió la Dirección:* **D-158**. Queda escrito en la especificación de `acceso` y en el readme, y la tabla de celdas generada del catálogo pasa a característica futura.

*La ronda 2, corta:* **7 hallazgos**, 3 altos, y 6 de 7 nacieron de las correcciones. El que más enseñó: D-158 daba por medido que solo la ejecución recurrente usa la credencial del sistema, y nada lo vigilaba. Ahora lo vigila **N16**, que exige la lista exacta de archivos que la tocan. La revisión interna encontró que N16 no veía algunas formas de importar. Se corrigió, y N16 comprueba ahora que cada uno de sus patrones reconozca al menos uno de los archivos esperados; se vio en rojo con un patrón roto.

*Cómo se cerró:* sin ronda 3, por el nivel de lo que dejó la revisión interna, que no pasó de MEDIO. Las correcciones de la ronda 2 no las vio Thibaut.

*Lo que se torció en la integración continua:* los dos primeros intentos fallaron porque el puerto 54322 ya estaba ocupado en la máquina de GitHub. El tercero pasó en verde, sin cambiar el código ni la configuración.

---

> **El prompt que no funcionó (se registra a propósito).** El 17/10/2026 el agente intentó obtener tres decisiones de la Dirección con un cuadro de opciones (stack, visibilidad del repositorio, resultado de la reunión del 16/09). El cuadro se cerró dos veces sin respuesta porque llegaron mensajes del usuario mientras estaba abierto. Se procedió con las recomendaciones del agente como **supuestos declarados** en el README, revisables sección por sección. Lección: con el reloj puesto, preguntar en texto plano y seguir; no bloquear el trabajo en un diálogo.
