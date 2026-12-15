## Índice

0. [Ficha del proyecto](#0-ficha-del-proyecto)
1. [Descripción general del producto](#1-descripción-general-del-producto)
2. [Arquitectura del sistema](#2-arquitectura-del-sistema)
3. [Modelo de datos](#3-modelo-de-datos)
4. [Especificación de la API](#4-especificación-de-la-api)
5. [Historias de usuario](#5-historias-de-usuario)
6. [Tickets de trabajo](#6-tickets-de-trabajo)
7. [Pull requests](#7-pull-requests)

> **Estado al miércoles 09/12/2026, con el registro de decisiones al día hasta D-158.**
>
> - **Lo que ya está construido:** la estructura de la aplicación (Next.js, ticket H-2), la integración continua en verde en el fork, el harness (reglas de `CLAUDE.md`, hook de datos que no salen, plantilla de migración controlada, verificador de referencias) y la **especificación aprobada** (D-89): `openspec/specs/acceso/spec.md`, `openspec/specs/aviso-inicio/spec.md` y `openspec/specs/no-reportados/spec.md`, con **32 requisitos y 156 escenarios**, tras siete rondas de revisión adversarial. (Al aprobarse eran 134; los 22 siguientes los agregaron decisiones y rondas de revisión entre el 25/11 y el 03/12/2026, 7 de ellos en el tramo 8 y 6 en el 9. Contados en los tres archivos el 03/12/2026, y de nuevo el 09/12/2026, con el mismo resultado.) Construido después: en la base, la organización con su regla de separación (HU-03.1, tramo 2), el usuario con su correo y su organización (HU-01.1, tramo 3) y el cliente, la asignación y el aviso de inicio, que nadie edita ni quita (HU-06.1, tramo 4); en el código, el filtro por organización en un solo lugar (HU-03.2, tramo 3) y la sesión vigente, entrar y cerrar (HU-01.2, tramo 4). En el tramo 5: la pantalla de entrada y la de cierre (HU-01.3), los roles en la base con sus reglas por rol (HU-02.1) y la regla del aviso de inicio (HU-06.2). Y en el tramo 6: los datos de arranque (H-3), la autorización por rol en un solo lugar del código (HU-02.2) y el modelo del no reportado y de los parámetros, con sus reglas por rol (HU-07.1). En el tramo 7: la matriz de permisos de escritura, completa sobre todas las tablas (HU-02.4), la separación probada con datos en dos organizaciones (HU-03.3) y el núcleo de la clasificación (HU-07.2). Y en el tramo 8: la operación de la base que registra el aviso y la decisión del servidor ante la petición (HU-06.3), la ejecución recurrente que crea los no reportados, con su ruta protegida (HU-07.3), y la red de pruebas de concurrencia (H-5). Y en el tramo 9: la pantalla del consultor, que conecta el aviso (HU-06.4), el correo agrupado al supervisor (HU-07.4) y la clasificación probada de punta a punta (HU-07.5). Las pantallas que existen son dos: la de entrada y la del consultor.
> - **Tramo 2 (HU-03.1):** la primera tabla de la base, `organizacion`, con su regla de separación forzada, y la **comprobación de estructura**, que corre en cada cambio y falla si una tabla de negocio nace sin organización o sin su regla. Hasta el tramo 3 la regla no dejó ver nada a nadie, porque no existía la tabla de usuarios de la que sale la organización de quien consulta (D-100).
> - **Lo que se construye para la entrega:** un recorte del MVP con 25 tickets en 11 tramos (`docs/trazabilidad/05-Tickets/Recorte-Entrega-20261203-v7.md`, decisiones D-73 a D-75, D-108 y D-114 en la versión 5, D-118 y D-119 en la 6, y D-145 y D-147 en la 7). Una persona entra con su cuenta, el consultor avisa su inicio con un toque y, al vencer el margen, cada supervisor recibe un correo con los suyos que no avisaron. Todo queda separado por organización y por rol; no queda desplegado (D-145). Meta interna: sábado 05/12/2026 (D-75). Entrega: miércoles 09/12/2026 (R-1).
> - **Cómo se trabaja:** cada tramo se construye en su propia rama y vuelve por un pull request dentro del fork, con su revisión adversarial guardada (D-90).
> - **De dónde sale cada cosa:** `docs/trazabilidad/README.md` reúne el registro de decisiones (D-1 a D-158), el PRD, el backlog, los tickets y todas las revisiones. **Si este README y la especificación difieren, manda la especificación.**
> - **Anonimización.** El proyecto es una herramienta interna real de dos empresas de consultoría. Los clientes aparecen como `Cliente A` … `Cliente I`, con alias estables, y las empresas como Proveedor A y Proveedor B. No se nombran personas, contratos ni códigos de proyecto reales (R-5, RNF-8). La única excepción es el autor del proyecto, en dos lugares: la ficha 0.1, porque la plantilla del curso lo pide (D-92), y los metadatos de cada commit (D-98). El historial conserva además el usuario de la máquina en las rutas de la primera versión de un pull request y de los informes de revisión de los tramos 4, 5, 6 y 8, como riesgo aceptado (D-97, ampliada el 02/12/2026). Desde el PRD v9 (30/11/2026) esto **está en RNF-8**: ya no es una decisión que manda sobre el requisito.

---

## 0. Ficha del proyecto

### **0.1. Tu nombre completo:**

Jaime Guillermo Carson Albáez

### **0.2. Nombre del proyecto:**

**Controlador de Tiempo** — presencia, actividad y respaldo de facturación para consultores asignados a clientes.

### **0.3. Descripción breve del proyecto:**

Herramienta interna para empresas de *staff augmentation* que asignan consultores a clientes. Resuelve dos dolores distintos con un solo registro: **saber antes que el cliente** si un consultor no ha empezado a trabajar (presencia), y **sustentar la factura mensual** con actividad imputada por proyecto, aprobada y trazable (actividad). Sustituye tres modelos que hoy conviven sin hablarse: plantillas Excel de asistencia, un reporte de imputación por porcentaje y un catálogo de actividades en HTML sin implementar.

### **0.4. URL del proyecto:**

**Credenciales de prueba:** las seis cuentas de los datos de arranque, con su correo, su organización, sus roles y la contraseña, están en la sección [1.4](#14-instrucciones-de-instalación), en «Datos de arranque (H-3)». Valen solo para la base local (D-145).

**No habrá URL en esta entrega (D-145, 02/12/2026):** se demuestra con un video de 2 a 3 minutos y la base local, y el despliegue queda para versiones futuras. `H-4`, en el tramo 10, conserva **dos comprobaciones, hechas en local y dichas así** (D-147): que avisar toma menos de 5 segundos desde que el consultor abre la aplicación, y que un correo de ejemplo llega al buzón de prueba. **No miden la red ni el servicio gestionado, ni prueban la entrega por un proveedor real.** *Estado al 09/12/2026:* el correo llegó al buzón de prueba local el 07/12/2026, y se ve en el video; la medida de los 5 segundos se tomó el 09/12/2026, cuadro a cuadro, sobre la toma del consultor del video (60 cuadros por segundo, ±17 ms). **Lo que tarda la aplicación:** 0,57 s en mostrar la pantalla con el botón después de entrar, y **0,12 s desde el toque hasta la confirmación**. **Lo que dura en la toma:** 6,6 s entre la pantalla y la confirmación, porque la toma esperó 6,5 s antes de tocar, al ritmo de la voz. El criterio cuenta también el tiempo de la persona, y **la toma no mide el de una persona en uso real**: por eso HU-06.CA-14 sigue «en parte» (sección 5). En la toma se entró con la contraseña: la sesión vigente que pide el criterio se tiene desde que aparece la pantalla. **El video (2:09), publicado el 09/12/2026:** [ver el video en Google Drive](https://drive.google.com/file/d/1vrT0x8XHsn6XBNy4LpTRkbmJzLkhreLv/view); se abre sin iniciar sesión. **Las fechas del video:** para grabar de noche los casos de la mañana, los clientes de prueba se pasaron a la zona de Darwin («Australia/Darwin», 14:30 por delante de Panamá), **solo en la base local**; el repositorio no cambió (`prompts.md`, H-4). Por eso el video, grabado el lunes 07/12/2026, muestra el **08/12/2026**: el producto escribe la fecha y la hora en la zona del cliente. El buzón de prueba, en cambio, muestra la cabecera `Date` en la hora de la computadora, Panamá: «Mon, 7 Dec 2026, 7:35 pm» es el mismo instante que las 10:05 del 08/12 en Darwin. La consulta de Studio de la escena 3 convierte a esa misma zona.

**Lo que queda sin comprobar, como riesgo aceptado (D-145), y se hace antes de operar con datos reales:** las pruebas P1, P2 y P5 de HU-01.6 contra el servicio gestionado · la cookie de sesión con la marca de conexión cifrada · los once casos de `sesion_abierta()` (D-101) · el límite de intentos de entrada y qué dirección ve el servicio (D-72) · que las cuentas de los datos de arranque no viajen tal cual · los orígenes que acepta la aplicación (CORS) · el disparador programado de la ejecución recurrente · el desfase de relojes (D-139) · y los casos N9, P13, P3 y P10 de `tests/base/prueba-usuario.py` por la API. Son nueve, con su origen, en la sección 3 de `docs/trazabilidad/05-Tickets/Recorte-Entrega-20261203-v7.md`.

### 0.5. URL o archivo comprimido del repositorio

https://github.com/jgcarsonalbaez/AI4Devs-finalproject — fork del repositorio oficial.

**Dos ramas, y no son la misma:** `feature/entrega-1-JC` es la rama donde se construye, y desde el tramo 2 cada tramo llega a ella por su propio pull request (D-90). **La rama que se entrega al curso es `final-project-JC`**, y la entrega se consolida al enviar el formulario de Typeform con su URL: **no se abre pull request para entregar**. La mecánica completa está en `CLAUDE.md`, sección 9.

---

## 1. Descripción general del producto

### **1.1. Objetivo:**

**Para quién.** Dos empresas de consultoría (Proveedor A y Proveedor B) que asignan consultores a bancos y entidades financieras bajo contratos con horario comprometido. El **usuario primario es el consultor asignado**; el supervisor y la dirección usan lo que él registra (PRD v8, sección 2).

**Qué dolor resuelve.** La necesidad apareció en tres clientes. Son dos dolores distintos (PRD v8, sección 1):

| | Presencia y puntualidad | Actividad |
|---|---|---|
| **Por qué duele** | Nos enteramos **por el cliente** de que un consultor no asistió o no se conectó. Cuesta reputación | Sin sustento de actividad no se puede facturar. En uno de los países donde se opera es exigencia legal |
| **Qué necesita** | Detección oportuna: hoy, no al cierre del mes | Evidencia con trazabilidad y aprobación |
| **Si falla** | Se pierde reputación | No se factura |

**El reencuadre que guía el diseño:** el primer dolor **no es de registro, es de detección**. Una hoja de horas que se llena al cierre deja que el cliente siga avisando primero. El producto es *saberlo antes que el cliente*; el registro es el subproducto.

**Qué valor aporta.** El silencio de un consultor se convierte en una lista con nombre y teléfono **al vencer el margen**, para llamar antes de que llame el cliente. **La llamada es para saber si la persona está bien** (D-62): el producto detecta el silencio para cuidar a la persona y al servicio, no para vigilar. Para el consultor, avisar cuesta un toque y es un acto separado del registro de actividad.

**Qué no es.** No es un motor de facturación: produce el respaldo, y se factura por otra vía. Tampoco es un sistema de notificaciones en tiempo real.

### **1.2. Características y funcionalidades principales:**

**El MVP completo tiene siete capacidades** (PRD v8, sección 4): acceso con cuenta propia y separación entre organizaciones · aviso de inicio en un toque · reporte de no reportados, con anotación del motivo y resumen final · registro de actividad por proyecto · envío del período mensual y aprobación en un solo paso · formato único de reporte exportable a Excel · trazabilidad.

**Lo que se construye para la entrega del 09/12/2026** es el hilo de punta a punta del primer dolor (D-73):

| Capacidad | Qué hace en esta entrega | Especificación |
|---|---|---|
| **Entrar con cuenta propia** | Entrar y cerrar sesión. La sesión dura `sesion_dias` días (30 de inicio) y la controla el sistema, no el servicio de autenticación (D-69). Mismo mensaje para cualquier credencial incorrecta (HU-01.CA-3). Una cuenta desactivada no entra ni sigue usando su sesión | `openspec/specs/acceso/spec.md` |
| **Roles y separación** | Tres roles —consultor, supervisor y dirección—, y una persona puede tener más de uno (D-56). Ninguna organización ve a otra, tampoco la dirección. Lo ajeno responde igual que si no existiera (D-67) | `openspec/specs/acceso/spec.md` |
| **Aviso de inicio** | Un botón, «Inicio de Actividades», con el cliente de la asignación que toca. Queda la hora en que el sistema recibe el toque, no la del teléfono (D-55). Un aviso por asignación y día, que no se edita ni se quita. Puntual o llegada tardía, con sus minutos | `openspec/specs/aviso-inicio/spec.md` |
| **Reporte de no reportados** | Cada 5 minutos el sistema clasifica a quien no avisó al vencer el margen (60 minutos de inicio) y envía a cada supervisor **un solo correo** con los suyos. El correo lleva seis datos: fecha, nombre, cliente, hora comprometida, minutos de retraso y teléfono | `openspec/specs/no-reportados/spec.md` |

**Lo que se difiere de la entrega**, con lo que lo cubre mientras tanto (recorte v7, sección 2). Diferido no es descartado: los ocho tickets siguen en el plan completo.

| Ticket | Qué se difiere | Qué lo cubre mientras tanto |
|---|---|---|
| HU-01.4, HU-01.5 | Enlace para fijar la contraseña y «olvidé mi contraseña» | Las cuentas nacen con los datos de arranque (H-3), con la contraseña ya fijada |
| HU-02.3 | Pantalla de inicio según rol | El consultor llega a su pantalla de aviso; quien no tiene asignación ve un mensaje simple |
| HU-07.6 | Bordes de la clasificación: dos asignaciones el mismo día, consultor desactivado, concurrencia | Los datos de demostración no traen esos casos. La regla del aviso posterior sí entra y se prueba en HU-06.3 y HU-07.1 |
| HU-07.7 | Suplencia de la dirección cuando el supervisor está desactivado, y los escenarios de punta a punta del reintento del correo | No hay suplencia. Lo que no salió entra en el correo siguiente, porque el correo lleva lo que está sin notificar desde 24 horas antes de la ejecución, sin tope hacia adelante (D-150) |
| HU-07.8 | Escenarios de punta a punta del correo | Que un correo de ejemplo llega se comprueba en local, contra el buzón de prueba (H-4, D-147) |
| HU-10.1, HU-10.2 | Consulta por fecha en pantalla | El supervisor se entera por el correo |

**Del MVP completo quedan para después** el registro de actividad, el período y su aprobación, la exportación a Excel, la anotación del motivo, el resumen final y las pantallas de consulta. Lo que salió del MVP y lo que lo cubre mientras tanto está en 27 filas, cada una con su decisión, en la sección 4 del PRD (`docs/trazabilidad/03-PRD/PRD-MVP-Controlador-de-Tiempo-20261130-v9.md`).

**Los dos parámetros del reporte**, uno de cada uno por organización (RF-14): el **margen** (minutos desde la hora de inicio comprometida; 60 de inicio) y el **intervalo** (minutos entre ejecuciones; 5 de inicio, mínimo 5 y múltiplo de 5). Un cambio rige desde el día siguiente (HU-07.CA-13). En esta entrega no hay operación para cambiarlos (HU-11).

**Decisión de stack (17/10/2026, R-2):** Next.js + React + TypeScript + Supabase (PostgreSQL), el mismo stack del sistema de talento humano que la empresa ya opera, para que lo mantenga el mismo equipo. Una sola aplicación desplegada, sin procesos aparte (R-3, D-27).

**Riesgos aceptados, a la vista.** El PRD tiene 15, de RA-1 a RA-15, cada uno con lo que lo cubre mientras tanto. Los que tocan esta entrega:
- el sistema garantiza que el correo sale, no que se lee a tiempo (RA-3);
- el aviso es una declaración, no una verificación (RA-5);
- tras una caída, o si se pierde la confirmación del servicio de correo, puede salir un correo repetido (RA-6, D-82);
- el límite de intentos de entrada es por dirección IP y no por cuenta (RA-10);
- un margen que vence pasada la medianoche no se reporta (RA-12);
- la matriz de permisos no tiene un caso por cada operación y cada situación: la decisión se prueba por piezas, y solo una operación, registrar el aviso, depende del rol y del alcance (D-158);
- tras una caída que cruza la medianoche, lo del día anterior no se reporta, y nada lo avisa mientras tanto (D-94, D-96). Desde el PRD v9 está escrito en **RNF-4**, y **M-2** dice lo que esa métrica no puede mostrar: el día perdido no aparece como un tiempo largo, desaparece de la medición.

### **1.3. Diseño y experiencia de usuario:**

**Cuándo se ven las pantallas.** Los tramos 2 a 4 no tienen pantalla: construyen la base, las reglas y la sesión. La **pantalla de entrada** llegó en el tramo 5 (HU-01.3) y la **pantalla del consultor**, con el botón de aviso, en el tramo 9 (HU-06.4). Las dos se ven en el video de la entrega (H-4, 2:09): [ver el video en Google Drive](https://drive.google.com/file/d/1vrT0x8XHsn6XBNy4LpTRkbmJzLkhreLv/view).

**Restricción que manda sobre todo lo demás:** el consultor no gana nada registrando; el valor lo cobran las empresas. Si el incentivo es externo, la adopción depende de que registrar **no cueste nada** (D-3, D-4). Por eso la fricción mínima es restricción de diseño, no deseo.

**Recorrido del consultor** (aplicación web pensada primero para el navegador del teléfono, RNF-2):

1. Abre la aplicación. Con sesión vigente ya está dentro (HU-01.CA-6).
2. Ve **un solo botón**, «Inicio de Actividades», y el cliente de la asignación que toca (HU-06.CA-1, CA-9).
3. Lo toca. Ve la confirmación con la hora del aviso en la zona horaria del cliente (HU-06.CA-2, CA-12). Objetivo: **menos de 5 segundos** desde que abre la aplicación (HU-06.CA-14), que se comprueba por observación en local (H-4, D-147); lo medido está en la sección 0.4.
4. Si el aviso no llegó a registrarse, lo ve y puede reintentar; nunca ve una confirmación de un aviso que no existe (HU-06.CA-11).
5. Si no tiene asignación pendiente, ve el motivo (HU-06.CA-8). Si hoy salió en el reporte, no ve nada que se lo diga (HU-06.CA-15, D-62).

**Recorrido del supervisor:** al vencer el margen recibe un correo con sus supervisados que no avisaron, y llama. Solo recibe a los que él supervisa (HU-07.CA-8).

**Lo que la interfaz no hace:** no pide proyecto, actividad ni descripción al avisar (HU-06.CA-10); no deja cambiar ni quitar un aviso (HU-06.CA-13); no muestra a un consultor nada de otro.

### **1.4. Instrucciones de instalación:**

**Lo que funciona hoy** (Node 22 y pnpm; es la versión con que corre la integración continua. `package.json` admite Node 20 o superior, pero con la 20 no se ha probado):

```bash
pnpm install --frozen-lockfile
pnpm dev
```

**Desde HU-01.3 hacen falta tres variables del servidor** para que la pantalla de entrada funcione. Sus nombres están en `.env.example`, sin valores; se copian a `.env.local`, que git ignora, y se rellenan con los que da `supabase status` para la base local (`API_URL` y `ANON_KEY`) más la dirección donde se sirve la aplicación:

```bash
cp .env.example .env.local
```

Si falta alguna, el servidor no sirve ninguna página: `instrumentation.ts` lo comprueba al arrancar, registra qué variable falta y qué hacer, y ninguna ruta se sirve: responden con error (comprobado el 27/11/2026 en `/`, `/entrar` e `/inicio`). No hay servicio a medias. En `CT_SERVICIO_CLAVE_PUBLICA` solo se acepta la clave pública —la que empieza por `sb_publishable_` o el pase cuyo rol es `anon`—: la del sistema (`sb_secret_` o el pase `service_role`) omite las reglas de la base y se rechaza por su nombre, y una clave que no se reconozca como pública se rechaza también, porque no se arranca con lo que no se puede identificar.

**La ejecución recurrente (HU-07.3) usa dos variables más**, que no hacen falta para la pantalla de entrada: `CT_SERVICIO_CLAVE_SISTEMA`, la credencial del sistema, y `CT_SECRETO_EJECUCION`, el secreto del disparador, de 32 caracteres como mínimo. Sin ellas la ruta responde 401 y el resto de la aplicación funciona. Ninguna viaja al navegador. **El correo agrupado (HU-07.4) usa además las `CT_CORREO_*`** —servidor, puerto, cifrado y remitente, y usuario y clave si el servidor los pide—, descritas en `.env.example`. Si faltan o están mal, la clasificación corre igual y esos correos cuentan como fallidos.

Compilar no necesita esas variables: el entorno no corre esa comprobación durante `pnpm build`, a propósito, así que la integración continua compila sin ellas.

Las mismas comprobaciones que corre la integración continua (`.github/workflows/ci.yml`):

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

```bash
python3 tests/harness/prueba-datos-que-no-salen.py
python3 tests/harness/prueba-instalar-guardarrailes.py
python3 tests/harness/prueba-verificar-referencias.py
python3 tests/harness/prueba-comprobar-guardias.py
python3 scripts/verificar-referencias.py --base origin/feature/entrega-1-JC
```

Sin `--base`, el verificador no comprueba que las copias de `docs/trazabilidad/` sigan iguales; la integración continua sí lo hace, contra la rama base.

Al clonar en una máquina nueva se instalan los hooks de git con `bash scripts/instalar-guardarrailes.sh`; los pasos que siguen están en `CLAUDE.md`, sección 8.

**La base local** (desde HU-03.1). Corre en Docker, con la herramienta `supabase` (probada con la versión 2.109.1, la misma que usa la integración continua). El script levanta solo la base, el servicio de autenticación y la API, y aplica las migraciones de `supabase/migrations`:

```bash
bash scripts/base/levantar-base.sh
```

Lo que corre la integración continua sobre la base, en el mismo orden:

```bash
python3 tests/base/prueba-scripts-base.py
python3 scripts/base/correr-validaciones.py
python3 scripts/base/comprobar-estructura.py
python3 tests/base/prueba-comprobacion-estructura.py
python3 tests/base/prueba-validacion-organizacion.py
python3 tests/base/prueba-acceso-organizacion.py
python3 tests/base/prueba-usuario.py
python3 tests/base/prueba-validacion-usuario.py
python3 tests/base/prueba-sesion.py
python3 tests/base/prueba-validacion-sesion.py
python3 tests/base/prueba-aviso-modelo.py
python3 tests/base/prueba-validacion-aviso-modelo.py
python3 tests/base/prueba-validacion-vigencia-del-pase.py
python3 tests/base/prueba-usuario-rol.py
python3 tests/base/prueba-validacion-usuario-rol.py
python3 tests/base/prueba-candados-concurrencia.py
python3 tests/base/prueba-datos-de-arranque.py
python3 tests/base/prueba-autorizacion.py
python3 tests/base/prueba-no-reportado.py
python3 tests/base/prueba-matriz-permisos.py
python3 tests/base/prueba-separacion-datos.py
python3 tests/base/prueba-registro-de-aviso.py
python3 tests/base/prueba-margen-vigente.py
python3 tests/base/prueba-registro-de-no-reportado.py
python3 tests/base/prueba-lecturas-de-la-ejecucion.py
python3 tests/base/prueba-lecturas-del-correo.py
```

Y, en el mismo trabajo, las pruebas que pasan por el cliente oficial del servicio: la sesión con cookies reales contra la base local (HU-01.2) y la separación por organización de punta a punta, con dos organizaciones (HU-03.3). Necesitan la base levantada, así que `pnpm test` las salta; la integración continua las corre aquí, donde la base está arriba. `CT_INTEGRACION_EXIGIDA=1` hace que una suite saltada **falle** en vez de salir en verde sin probar nada.

```bash
CT_BASE_LOCAL=1 CT_INTEGRACION_EXIGIDA=1 pnpm vitest run tests/integration
```

Para volver a aplicar las migraciones desde cero, con la base ya levantada: `supabase db reset` (borra los datos de la base local, que son solo de prueba).

**Datos de arranque (H-3).** Al levantar la base —y en cada `supabase db reset`— la herramienta aplica `supabase/seed.sql` con el rol con el que corren las migraciones, que es lo que exige D-109. Deja dos organizaciones, los tres roles, un supervisor con asignación propia, un consultor con dos asignaciones, tres clientes y cuatro asignaciones vigentes; ningún aviso (D-86, punto 32). Las seis cuentas entran con la contraseña `Arranque-2026`:

| Correo | Organización | Roles | Qué tiene |
|---|---|---|---|
| `direccion.alfa@example.com` | Alfa | dirección | ve toda su organización |
| `supervision.alfa@example.com` | Alfa | supervisor | supervisa las tres asignaciones de Alfa |
| `supervision.con.asignacion.alfa@example.com` | Alfa | supervisor **y** consultor | una asignación propia (HU-02.CA-10) |
| `consultoria.alfa@example.com` | Alfa | consultor | **dos** asignaciones, en clientes distintos |
| `supervision.beta@example.com` | Beta | supervisor | supervisa la asignación de Beta |
| `consultoria.beta@example.com` | Beta | consultor | una asignación |

Esa contraseña está en claro en el repositorio a propósito: vale para la base local, que es desechable, y para la demostración. **En un despliegue, que esta entrega no tiene (D-145), estas cuentas no pueden viajar tal cual.** Desde HU-07.1, al insertar cada una de esas dos organizaciones un disparador le crea además su **margen de 60 minutos** y su **intervalo de 5**, con la fecha de hoy de la organización: esas cuatro filas de `parametro` no las escribe el fichero de datos. Que los datos quedaron completos y que las cuentas de verdad entran lo comprueba:

```bash
python3 tests/base/prueba-datos-de-arranque.py
```

---

## 2. Arquitectura del Sistema

### **2.1. Diagrama de arquitectura:**

```mermaid
flowchart LR
  subgraph Navegador["Navegador · teléfono o computadora"]
    UI["Pantallas: entrada (HU-01.3) y consultor (HU-06.4)"]
  end

  subgraph App["Una sola aplicación · Next.js"]
    SES["Sesión vigente y origen de la petición<br/>en un solo lugar (HU-01.2)"]
    AUT["Autorización por rol y organización<br/>en un solo lugar (HU-02.2, HU-03.2)"]
    INT["Operación interna de la ejecución recurrente<br/>protegida con secreto (HU-07.3)"]
    SAL["Canal de salida: correo (HU-07.4)"]
  end

  subgraph Supabase["Supabase"]
    AUTH["Servicio de autenticación"]
    DB[("PostgreSQL<br/>organización en toda tabla · reglas por fila forzadas<br/>operación de registro del aviso")]
    CRON["Disparador programado<br/>cada 5 minutos"]
  end

  MAIL["Servicio de correo"]

  UI -- "cookie de sesión" --> SES
  SES -- "consulta en cada petición" --> AUTH
  SES --> AUT
  AUT -- "con el pase de la persona" --> DB
  CRON -- "llamada con secreto" --> INT
  INT -- "credencial del sistema, filtro por organización" --> DB
  INT --> SAL
  SAL --> MAIL
```

Cada caja dice el ticket que la construyó. **Lo que no existe en esta entrega** es el disparador programado y un servicio de correo real (D-145): en local, la llamada se hace a mano y el correo llega al buzón de prueba.

**Patrón: una sola aplicación, con la separación garantizada en la base** (R-3, D-27). La regla de cada tabla no vive solo en el código: la base tiene en toda tabla de negocio la organización y una regla por fila que deja ver y cambiar solo lo de la organización de quien consulta, sea cual sea su rol, forzada también para el dueño de la tabla (`openspec/specs/acceso/spec.md`, «Separación por organización en la base»). Se eligió así por tres razones:

- **Lo caro es el modelo de datos, y aquí es PostgreSQL.** Las reglas de separación viven en migraciones SQL con el patrón de migración controlada (`openspec/plantillas/migracion-controlada.sql`), y una comprobación de estructura falla si una tabla nace sin su organización o sin su regla (HU-03.1).
- **Un pase se puede usar para consultar la base directamente**, sin pasar por el servidor. Por eso la base exige las mismas condiciones que el servidor: usuario activo y sesión vigente.
- **Es el stack que la empresa ya opera** (R-2), y un solo despliegue es un solo frente que mantener y asegurar.

**Cómo se registra el aviso.** El cálculo —qué asignación toca, la fecha, la hora y la clasificación— vive en **un solo lugar del código**, `lib/aviso/regla.ts`, y la escritura ocurre en **una sola operación de la base**, que se llama con la sesión de la persona (decisión 25 de D-86) y hace cumplir lo que no es cálculo: deduce de esa sesión quién es el consultor, acepta la asignación solo si es suya y conserva el rol (D-118), toma el candado de la asignación —el mismo que toma la clasificación— y, ya con el candado, comprueba que no haya otro aviso de ese día ni un no reportado que contradiga la clasificación recibida. Nadie más puede insertar avisos, tampoco la credencial del sistema: la base se lo niega por permiso (decisión 32 de D-86). Así no se puede avisar por otra persona, por otra asignación ni con otra hora (`openspec/specs/aviso-inicio/spec.md`, «Registrar el aviso»). **Y la base no le cree a quien llama** (D-127, D-128): como la operación está concedida a quien tiene sesión, un consultor podría llamarla sin pasar por el servidor, así que la base recomprueba el instante contra su propio reloj, el día en la zona del cliente, el inicio comprometido y la clasificación con el margen vigente. Lo hace solo en la dirección no ambigua de la conversión de zona; **verifica, no decide**.

*Hasta el 01/12/2026 esta sección decía que la comprobación y el cálculo ocurrían dentro de la operación de la base, con el instante tomado ya con el candado.* **D-124 lo cambió**, porque `AT TIME ZONE` resuelve el cambio de hora al contrario de lo que decide la especificación —medido contra PostgreSQL 17.6— y calcular en la base haría discrepar la base de la pantalla el día de un cambio de hora. La garantía que el orden anterior protegía se conserva con una comprobación de dato bajo el candado, no con el momento en que se toma el instante.

**Cómo trabaja el reporte de no reportados.** Un disparador programado llama cada 5 minutos a una operación interna, protegida con un secreto propio (E-6). La operación procesa cada organización cuyo intervalo corresponde, una por una: si una falla, las demás siguen. Clasifica a quien no avisó al vencer el margen, guarda un no reportado por asignación y día, y envía a cada supervisor un solo correo con lo que está sin notificar desde 24 horas antes de la ejecución, sin tope hacia adelante: uno detectado después del instante de la ejecución también sale (D-150). Como esa vía usa la credencial del sistema, que no pasa por las reglas de la base, **la separación por organización la pone el código**, en un solo lugar (`openspec/specs/no-reportados/spec.md`).

**Lo que falta comprobar al construir.** La especificación deja cinco comprobaciones, cada una con su salida escrita (D-89):
- la cookie de sesión (HU-01.2);
- el correo de la cuenta y el cambio de correo (HU-01.1, dos comprobaciones);
- que la base pueda consultar si una sesión sigue abierta (HU-03.1);
- que el disparador programado pueda llamar con un secreto guardado en su almacén (HU-07.3).

**Sacrificios.** Depender de proveedores gestionados: lo atado es la autenticación, las reglas por fila y el disparador, no las migraciones. El servicio donde se despliega la aplicación y el servicio de correo no están elegidos todavía; se fijan al desplegar, en versiones futuras (D-145). El correo sale por SMTP configurable, sin atarse a un proveedor (D-144).

### **2.2. Descripción de componentes principales:**

| Componente | Tecnología | Responsabilidad | Estado |
|---|---|---|---|
| **Aplicación web** | Next.js 15, React 19, TypeScript, Tailwind 4 (`package.json`) | Pantallas y operaciones del servidor. Una sola aplicación (R-3) | H-2, HU-01.3, HU-06.4 |
| **Sesión** | Cookie de sesión que gestiona el cliente oficial del servicio de autenticación (D-23) | En cada petición y en un solo lugar: el servicio reconoce la sesión (D-76), el usuario está activo y no pasaron más de `sesion_dias` días (D-69). Rechaza la petición que cambia datos si no viene del propio sitio | HU-01.2 |
| **Autorización** | Código del servidor | Qué puede cada rol, en un solo lugar. Lo ajeno responde como inexistente. La operación no permitida se corta antes de cualquier cambio, pero **el mensaje en español todavía no llega a la persona**: convertirlo en respuesta es HU-02.3, fuera del recorte v7 | HU-02.2, HU-03.2 |
| **Base de datos** | PostgreSQL en Supabase | Organización en toda tabla de negocio, reglas por fila forzadas, reglas por rol, operación de registro del aviso (su dueño es `postgres`; el rol propio y no conectable queda como riesgo aceptado, D-131), disparadores que impiden editar o quitar un aviso o un no reportado | HU-03.1, HU-01.1, HU-02.1, HU-06.1, HU-07.1 |
| **Ejecución recurrente** | Operación interna de la aplicación, llamada por el disparador programado de Supabase con un secreto | Clasifica y envía; su respuesta trae conteos por organización, sin datos de personas | HU-07.3 |
| **Canal de salida** | Interfaz con una sola implementación: el correo, solo texto sin formato | El proceso no sabe por dónde viaja el reporte | HU-07.4 |
| **Especificación viva** | OpenSpec (`openspec/specs/`) | La verdad de cada capacidad; un cambio de comportamiento empieza por cambiarla | Aprobada (D-89) |
| **Guardarraíles** | `.claude/hooks/datos-que-no-salen.py`, hooks de git, `scripts/verificar-referencias.py` | El hook detiene en la máquina el commit con secretos o nombres reales; el verificador falla en la integración continua si una cita apunta a algo que no existe. **Límite:** la integración continua no revisa con el hook el contenido subido, y lo que llega por `merge` no pasa por él | Existen |

### **2.3. Descripción de alto nivel del proyecto y estructura de ficheros**

**Lo que existe hoy:**

```
AI4Devs-finalproject/
├── readme.md · prompts.md              # documentación de la entrega
├── CLAUDE.md                           # reglas de proceso del repositorio
├── .claude/hooks/datos-que-no-salen.py # bloquea secretos, nombres y dominios reales
├── .github/workflows/ci.yml            # guardarraíles, aplicación y base, en cada cambio
├── middleware.ts                       # la puerta: sin cookie, a la entrada; la ejecución recurrente es la excepción (HU-01.3, HU-07.5)
├── app/                                # Next.js (App Router): entrada (HU-01.3), pantalla del consultor (HU-06.4) y ruta de la ejecución recurrente (HU-07.3)
├── lib/
│   ├── datos/separacion.ts             # el único lugar por el que el código consulta la base (HU-03.2)
│   ├── sesion/                         # sesión vigente, entrar y cerrar; reglas y cliente oficial (HU-01.2)
│   ├── aviso/regla.ts                  # la regla del aviso de inicio: a quién le toca y por qué (HU-06.2)
│   ├── aviso/registro.ts               # qué responde el servidor a una petición de aviso (HU-06.3)
│   ├── aviso/pantalla.ts · avisar.ts   # qué muestra la pantalla del consultor, y la acción del botón (HU-06.4)
│   ├── no-reportado/regla.ts           # el núcleo de la clasificación: qué margen rige y quién entra (HU-07.2)
│   ├── no-reportado/correo.ts · canal-smtp.ts  # el correo agrupado y por dónde sale (HU-07.4)
│   ├── no-reportado/ (los demás)       # la ejecución recurrente: rejilla, credencial, entorno y recorrido (HU-07.3)
│   └── autorizacion/                   # qué puede cada rol, en un solo lugar, y la compuerta (HU-02.2)
├── openspec/
│   ├── specs/{acceso,aviso-inicio,no-reportados}/spec.md
│   └── plantillas/migracion-controlada.sql
├── supabase/
│   ├── config.toml                     # base local
│   ├── migrations/                     # una migración por tabla, con la plantilla controlada (desde HU-03.1)
│   ├── validaciones/                   # validación 1 a 1 de solo lectura por migración
│   ├── seed.sql                        # datos de arranque, con el rol de las migraciones (H-3, D-109)
│   └── comprobaciones/estructura.sql   # comprobación de estructura (HU-03.1)
├── docs/
│   ├── trazabilidad/                   # decisiones, PRD, backlog, tickets y revisiones (D-91)
│   ├── revisiones/                     # revisión adversarial de cada pull request (D-90)
│   └── seguridad/registro-de-bloqueos.md
├── scripts/
│   ├── instalar-guardarrailes.sh       # instala los hooks de git
│   ├── verificar-referencias.py        # integridad referencial (D-91)
│   ├── referencias.txt                 # su configuración
│   └── base/                           # levantar la base local, validar y comprobar la estructura
├── tests/
│   ├── harness/                        # pruebas de los guardarraíles
│   ├── base/                           # pruebas de la base, contra la base local
│   ├── unit/                           # pruebas del código, sin base (Vitest)
│   └── integration/                    # el código con el cliente oficial y la base local
└── package.json · pnpm-lock.yaml · tsconfig.json · vitest.config.ts · eslint.config.mjs
```

La organización interna del código del servidor se decide en el primer ticket que la necesita y se documenta aquí en su pull request. Hasta ahora: las consultas a la base, en `lib/datos/` (HU-03.2); la sesión, en `lib/sesion/` (HU-01.2); la regla del aviso de inicio, la respuesta a su petición y lo que muestra su pantalla, en `lib/aviso/` (HU-06.2, HU-06.3, HU-06.4); la clasificación, la ejecución recurrente y el correo, en `lib/no-reportado/` (HU-07.2, HU-07.3, HU-07.4); y la autorización por rol, en `lib/autorizacion/` (HU-02.2), partida en dos: `permisos.ts` toma la decisión, que es pura y se prueba sin levantar nada (su única frontera de E/S es `misRoles`, que lee los roles por el cliente que se le pasa), y `exigir.ts` es la compuerta que llaman las páginas y las acciones.

### **2.4. Infraestructura y despliegue**

```mermaid
flowchart TB
  DEV["Desarrollo local<br/>pnpm dev · base local en Docker"] -- "push de la rama del tramo · PR" --> GH["GitHub<br/>fork jgcarsonalbaez/AI4Devs-finalproject"]
  GH -- "en cada push y cada PR" --> CI["GitHub Actions<br/>guardarraíles · estilo · tipos · pruebas · compilación"]
  GH -. "despliegue (versiones futuras, D-145)" .-> WEB["Aplicación Next.js<br/>servicio por elegir"]
  GH -. "migraciones (versiones futuras, D-145)" .-> SB[("Supabase gestionado<br/>PostgreSQL · autenticación · disparador")]
  WEB --> SB
  SB -- "cada 5 minutos, con secreto" --> WEB
  WEB -- "correo" --> MAIL["Servicio de correo<br/>por elegir"]
```

- **Integración continua (H-2), en verde en el fork.** Tres trabajos: los guardarraíles (pruebas del hook, del instalador, del verificador de referencias y del control de las guardias de integración, y el propio verificador sobre el repositorio), la aplicación (estilo, tipos, pruebas y compilación) y la base (migraciones, validaciones, comprobación de estructura, pruebas con datos y suites de integración). Una tarea termina cuando está en verde en el fork, no cuando el archivo quedó escrito (`CLAUDE.md`, sección 6).
- **Despliegue: no entra en esta entrega (D-145).** Aplicación y base en servicios gestionados quedan para versiones futuras, con las comprobaciones de la sección 0.4 (recorte v7, sección 3). En el diagrama, lo punteado es lo que no está hecho.
- **Secretos** solo en las variables del servidor y en el almacén de secretos del disparador; nunca en el repositorio ni en el navegador (E-6). El hook `datos-que-no-salen` lo impide en el commit.
- **Respaldo diario** (RNF-5): que el plan contratado lo incluya se comprueba al desplegar; no se da por hecho.

### **2.5. Seguridad**

| Práctica | Cómo se aplica | Origen |
|---|---|---|
| **Sesión** | Se comprueba en cada petición, en el servidor y en un solo lugar: el servicio de autenticación la reconoce como abierta, el usuario está activo y no pasaron más de `sesion_dias` días desde la entrada. Si falla algo, la sesión se cierra | D-69, D-76, HU-01.CA-5 |
| **Mensaje único al entrar** | Credenciales incorrectas dan el mismo mensaje exista o no la cuenta | HU-01.CA-3 |
| **Peticiones de otro sitio** | Se rechaza toda petición que cambie datos, o que entre o cierre sesión, si no viene del propio sitio. Ninguna página se muestra dentro de un marco de otro sitio. La cookie no la lee el código de la página, va sin dominio y, desplegada, solo por conexión cifrada | `openspec/specs/acceso/spec.md` |
| **Separación por organización, en dos capas** | En la base, regla por fila restrictiva en toda tabla de negocio, forzada también para el dueño. En el código, filtro en un solo lugar. Lo ajeno responde como inexistente | HU-03.CA-1 a CA-3, D-67 |
| **Reglas por rol en la base** | El consultor ve lo suyo y **no ve sus no reportados**; el supervisor, lo de las asignaciones que supervisa —y para los no reportados hace falta además **tener el rol**, no solo el vínculo—; la dirección, su organización. Ninguna persona cambia ninguna tabla en esta entrega: el aviso lo inserta solo la operación de registro | HU-02.CA-1 a CA-8 y CA-10, D-62 |
| **Comprobación de estructura** | Corre en la integración continua y falla si una tabla de negocio no tiene organización o regla, si las personas pueden omitir las reglas (también con `TRUNCATE`, que la plataforma da por defecto y no pasa por ellas), o si una vista o una función se salta las reglas sin estar en la lista cerrada (`supabase/comprobaciones/estructura.sql`) | HU-03.1, decisión 37 de D-88 |
| **Matriz de permisos** | En dos partes, con dos baterías. **Operaciones:** el catálogo de `lib/autorizacion/permisos.ts` tiene una fila por ruta y por acción del servidor, y `tests/unit/autorizacion.test.ts` recorre `app/` en las dos direcciones: falla si una operación no tiene fila o si una fila nombra algo que ya no existe. La decisión se prueba por piezas, con un caso que pasa y uno que se rechaza en cada una; no hay un caso por cada operación y cada situación, como pide el requisito: queda como riesgo aceptado, con su característica futura (D-158). **Tablas:** `tests/base/prueba-matriz-permisos.py` intenta las tres escrituras de cada rol de persona sobre cada tabla de negocio —nueve tablas, 81 celdas— y exige que el rechazo sea `permission denied`, porque en esta entrega ninguna persona escribe en una tabla; la lista de tablas sale del catálogo de la base. La parte de **ver** no tiene matriz propia: la cubren la prueba de separación y las de cada tramo, y la especificación la declara como lo que falta | HU-02.2, HU-02.4, D-142, D-158 |
| **Aviso inalterable** | Un disparador rechaza editarlo o quitarlo, para cualquier rol | HU-06.CA-13, D-49 |
| **No reportado inalterable** | Solo puede pasar su marca de notificado de vacía a un instante, una vez; ni el sistema lo quita | D-80 |
| **Ejecución recurrente** | Solo con su secreto, comparado sin que importe cuántos caracteres coinciden; la sesión de una persona no sirve; su respuesta no devuelve datos de personas | E-6 |
| **Correo** | Solo texto sin formato, con seis datos; nada de lo que traen los datos se interpreta como enlace o formato | HU-07.CA-17, RNF-6 |
| **Datos que no salen** | El hook detiene el commit con secretos, nombres o dominios reales, ficheros `.env` o binarios que no sean imágenes, y deja una línea en `docs/seguridad/registro-de-bloqueos.md`. La lista de nombres reales vive fuera del repositorio, que es público | R-5, RNF-8 |
| **Dependencias** | `pnpm audit` da **0 avisos**, con las herramientas de desarrollo incluidas (medido el 03/12/2026). Eran 10. Los 4 de lo que viaja con la aplicación venían de la copia de `postcss` que fija `next` 15.5.29: se forzó la versión corregida en `pnpm-workspace.yaml`. Los 6 de desarrollo se corrigieron con Vitest 4.1.12 y `cross-spawn` 7.1.2. **Límite:** la auditoría se corre a mano, no en la integración continua, y vale para ese día | Tramo 9 |
| **Integridad referencial** | `scripts/verificar-referencias.py` falla si, en un documento vivo, una cita apunta a una ruta, decisión, requisito, criterio o ticket que no existe. En la integración continua falla además si una copia de `docs/trazabilidad/` cambió, cambió de tipo o desapareció frente a la rama base (el registro de decisiones, derivado, se pone al día por diseño). Comprueba las citas que hay, no si falta alguna; los documentos que revisa están en `scripts/referencias.txt` | D-91, D-97 |

### **2.6. Tests**

**Lo que existe y corre hoy** en la integración continua:

| Prueba | Qué comprueba | Casos |
|---|---|---|
| `tests/harness/prueba-datos-que-no-salen.py` | Que el hook detiene lo que debe y deja pasar lo que debe, en sus tres modos | 231 |
| `tests/harness/prueba-instalar-guardarrailes.py` | Que el instalador deja los hooks de git puestos y que funcionan | 52 |
| `tests/harness/prueba-verificar-referencias.py` | Que el verificador de referencias detecta cada tipo de cita rota: un caso positivo y uno negativo por regla, y un negativo por cada familia de identificador. Incluye el estado «escrita en el repositorio» del índice de la cadena, con su positivo y su negativo *(añadidos en `552db05`; esta cifra se quedó en 64 y son 66 — lo cazó el cruce de todas las filas de esta tabla, no solo de la que el hallazgo del conteo de la ronda 2 señaló)* | 66 |
| `scripts/comprobar-guardias-integracion.py` | Que la guardia de obligatoriedad de **cada** suite de `tests/integration/` se ejecute de verdad: busca las suites de forma recursiva —`vitest.config.ts` declara `**`— y exige, leyendo el informe JSON, un caso en estado `failed` cuyo nombre pertenezca al bloque de la guardia. Un código de salida distinto de cero no vale como prueba: un error de importación o un fichero sin `describe` también sale con 1. Se detiene si no encontró ninguna suite, para no pasar en vacío *(hallazgo de la guardia de la ronda 2 y H2 y H3 de la revisión interna del paso 7)* | — |
| `tests/harness/prueba-comprobar-guardias.py` | Que ese control detecta lo que debe: una suite sin guardia, una guardia inalcanzable, una suite que falla por otro motivo —el contraejemplo que el control persigue—, una en un subdirectorio y un directorio sin suites. Y, desde la ronda 3, que un bloque cuyo nombre **empieza** por el de la guardia no cuente como la guardia (**N10**, que es la que respalda esa corrección: pasa de contarla a no contarla al aplicarla) y que `--raiz` sin ruta se detenga con mensaje propio y no con un traceback (N12, N13). **N11 es de otra clase y así está rotulado**: fija el *límite* de dos bloques homónimos —el informe no los distingue, así que el fallo del ajeno cuenta aunque la guardia real no haya fallado— y **no discrimina la corrección**, porque el control viejo y el nuevo dan lo mismo ante esa entrada; lo que avisa es un cambio futuro de ese comportamiento *(rehecho el 30/11/2026: su entrada traía un solo bloque, de modo que su nombre afirmaba una cobertura que no tenía — hallazgo 4, ALTO, de la revisión interna del paso 7)*. Y el **análisis de argumentos, exhaustivo**: `--raiz=<ruta>` se reconoce —antes no, y el control salía con **0 midiendo el repositorio**, peor que el `IndexError` que lo precedió—, `--raiz=` sin valor se detiene, y **cualquier argumento que no se entienda detiene el control** en vez de ignorarse, que era la causa de fondo (N14, N15, N16, con P5 como control: un árbol pedido con `=` y vacío da el mensaje de «no paso en vacío», que solo puede darse si miró ese árbol) | 21 |
| `scripts/verificar-referencias.py` | Que toda cita de los documentos vivos resuelve, y que ninguna copia de `docs/trazabilidad/` cambió frente a la base | — |
| `tests/base/prueba-scripts-base.py` | Sin base: qué salida de la comprobación se acepta y cuál no (sin resumen, cero tablas, líneas mal formadas), que cada migración tenga su validación, y que un fichero que falta se informe con mensaje propio; que el `main()` de cada script use de verdad esas piezas; y que `limpiar()` dé por buena la limpieza que funcionó, deje constancia de la que falló —con nuestro mensaje— y acumule esa constancia en una copia que quien la lea no pueda vaciar; y que `esquemas_ajenos()` lea la lista cerrada de `estructura.sql` y **se detenga** —con mensaje propio— si el fichero falta, si ya no declara el bloque o si lo trae vacío, porque una lista a medias dejaría tablas de negocio fuera de las pruebas en silencio. Y que **entienda** el bloque: lee fila a fila con un patrón cerrado, así que **no se traga una fila comentada** —el motor la ignora y antes el lector la incluía, de modo que las dos fuentes decían cosas distintas— y **se detiene** ante una línea que no reconoce en vez de leer el resto a medias (hallazgo 4 de la ronda 1 de Thibaut). Y **los separadores**, que mirar cada línea por separado no puede ver porque el error vive entre dos: la coma que falta entre dos filas y la que sobra detrás de la última son `VALUES` que PostgreSQL rechaza —comprobado contra el motor— y el lector los aceptaba, de modo que leía algo que el motor no llega a ejecutar; hoy se detiene con los dos, y el bloque bien puntuado se sigue leyendo entero (N20, N21, P9; hallazgo de la ronda 2) | 30 |
| `scripts/base/correr-validaciones.py` | Que cada migración tiene su validación con el mismo nombre, y que dejó sus objetos hechos como dice la especificación: la validación 1 a 1 de `supabase/validaciones/` | 19 validaciones, 227 filas |
| `scripts/base/comprobar-estructura.py` | Que toda tabla de negocio tiene organización y su regla, que nada se salta las reglas y que las personas no tienen `TRUNCATE`, `TRIGGER` ni `REFERENCES`; falla si no recorrió ninguna tabla | — |
| `tests/base/prueba-comprobacion-estructura.py` | Que la comprobación de estructura detecta cada falla: un caso que pasa y uno que falla por regla, leídos con el mismo analizador que usa la integración continua; incluye un rol de las personas que puede asumir, directo o en dos saltos, otro que omite las reglas, y una pertenencia que no deja asumirlo, que no es falla | 35 |
| `tests/base/prueba-validacion-organizacion.py` | Que la validación de `organizacion` da exactamente sus 20 filas, sin repetidas, y marca cada desvío de la especificación en su fila: al menos un desvío por fila | 31 |
| `tests/base/prueba-acceso-organizacion.py` | Con datos: la base sabe si la sesión del pase sigue abierta, y dice no con la sesión de otra cuenta, sin identificador de sesión, con otro rol o pasado su fin (aunque pase entre dos consultas de la misma transacción), y sí con un fin futuro; una consulta ya empezada conserva su respuesta (riesgo aceptado, D-102), acotada por el tiempo máximo de consulta de los roles de la API; `es_mi_organizacion` responde no a una cuenta sin usuario, para cualquier valor, y aun con una regla permisiva que deja todo, la restrictiva no deja ver ni crear; nadie ve ni cambia una organización, por la API ni por SQL con su rol; las constraints de la tabla | 40 |
| `tests/base/prueba-usuario.py` | Con datos (HU-01.1): el correo del usuario es el de su cuenta y es único sin distinguir mayúsculas; quien no puede leer las cuentas recibe un rechazo con mensaje nuestro; la persona no cambia el correo de su cuenta y la credencial del sistema sí (D-103); `es_mi_organizacion` responde sí solo con usuario activo, sesión abierta y dentro de `sesion_dias` desde la entrada con contraseña; cada persona ve su usuario y su organización y no los de otra; la corrección de un error de captura en dos pasos; el instante exacto del plazo y un día de 24 horas aunque cambie el horario; la sesión se renueva con el bloqueo de D-103 instalado; una entrada con contraseña cuyo momento no se puede leer hace vencer la sesión (D-105) | 43 |
| `tests/base/prueba-validacion-usuario.py` | Que la validación de `usuario` da exactamente sus 26 filas y marca cada desvío de la especificación en su fila: al menos un desvío por fila | 30 |
| `tests/base/prueba-sesion.py` | Con el pase real (HU-01.2): cada persona lee su propio usuario y su organización, y no los de un compañero ni los de otra organización; no cambia ni inserta nada; deja de verlos al desactivarse, al pasar el plazo (con dos entradas cuenta la más antigua, D-104) y al cerrar; cerrar con alcance local deja inservible ese pase y no cierra las demás sesiones; una entrada con contraseña ilegible o con un momento en el futuro hace vencer la sesión (D-105 y hallazgo G de la ronda 1 del tramo 4) | 24 |
| `tests/base/prueba-validacion-sesion.py` | Que la validación de la sesión da sus 7 filas y marca cada desvío: una regla permisiva de más, permisos de escribir, lectura para quien no tiene sesión | 11 |
| `tests/base/prueba-aviso-modelo.py` | Con datos (HU-06.1): zona horaria y alias del cliente; vigencia, horario, días laborables, supervisor distinto y organización común de la asignación; un aviso por asignación y día; nadie edita, quita ni vacía avisos, tampoco el dueño de la tabla, y ninguna identidad del sistema en servicio los inserta. Cada rechazo exige su motivo exacto; y hasta dónde llega esa garantía: el dueño de la tabla puede apagar el disparador antes de escribir, y ninguna identidad del sistema en servicio puede | 56 |
| `tests/base/prueba-validacion-aviso-modelo.py` | Que la validación del modelo del aviso da sus 15 filas y marca cada desvío en su fila —incluidos un permiso de lectura y una regla permisiva para quien no tiene sesión—, y que la lectura por rol que trae HU-02.1 no la rompe | 25 |
| `tests/base/prueba-validacion-vigencia-del-pase.py` | Que la validación de la vigencia del pase da sus 4 filas y marca cada desvío: el plazo que deja de ser `stable` o que las personas pueden llamar, la regla de la organización con los privilegios de quien la llama, y los dos defectos que encontró la ronda 1 del tramo 4 vueltos a poner a propósito | 8 |
| `tests/unit/separacion.test.ts` | Sin base (HU-03.2): toda consulta del código sale filtrada por la organización de quien pregunta; lo ajeno, lo inexistente y un identificador mal formado responden igual (D-67); un error de la base no se disfraza de «no existe»; ningún archivo de código del repositorio consulta tablas o funciones de la base por fuera de `lib/datos/separacion.ts`; el mensaje de error es fijo y un identificador en mayúsculas sigue siendo propio. Desde HU-01.2, la lectura del propio usuario | 22 |
| `tests/unit/sesion.test.ts` | Sin base, con reloj controlado (HU-01.2): el momento de entrada (el más antiguo, D-104), el plazo de 24 horas por día con el instante exacto, el origen de la petición, las marcas de la cookie, y entrar, cerrar y sesión vigente con un cliente falso. Desde la ronda 1 del tramo 4: el momento ilegible que hace vencer la sesión (D-105), el momento futuro, la marca de conexión cifrada leída del esquema, el cierre que el servicio rechaza y la entrada fallida que deja el navegador sin sesión. Desde su revisión interna: el cierre que no se afirma sin comprobarlo y el servicio caído que no corta la sesión de quien ya estaba dentro. Desde el tramo 6 (D-112): la entrada que cruza un salto de segundo, que entra igual porque la hora se toma con el pase emitido, y su contrario —que tomarla ahí no compró tolerancia—, con el desfase sub-segundo que tampoco la alarga | 58 |
| `tests/base/prueba-usuario-rol.py` | Con datos (HU-02.1): los roles en la base y sus reglas por rol; un consultor frente a otro y un supervisor frente a los supervisados de otro; el rol que no se quita mientras supervise una asignación que no ha terminado, con el día calculado en la zona del cliente y no en la del servidor; y la matriz de `usuario_rol` completa, tres operaciones por cada rol, que falla nombrando la celda que falte. Desde el ajuste **D-118** (tramo 8): que el rol se exija **además** del vínculo, así que un antiguo consultor y un antiguo supervisor dejan de ver las asignaciones y los avisos de lo que fue suyo (N31 y N32, con sus controles P26 y P27) | 78 |
| `tests/base/prueba-validacion-usuario-rol.py` | Que la validación de `usuario_rol` da exactamente sus 22 filas y marca cada desvío de la especificación en la suya: reglas, funciones, disparadores, el modo del candado —que se retrocede a `FOR UPDATE` a propósito para ver que la validación lo caza— y los privilegios de las tres identidades | 42 |
| `tests/base/prueba-candados-concurrencia.py` | Con dos sesiones a la vez: que los candados del disparador se toman en orden de identificador y sin tocar la llave, de modo que una asignación nueva y un rol quitado al mismo tiempo no se bloqueen entre sí ni aborten, **y que el segundo espera al primero**, que es la exclusividad. Desde `H-5` la espera se mide solo sobre los `pid` de sus dos sesiones, cada sesión confirma por dónde va leyendo una marca, y el bloqueo cruzado se afirma por su código `40P01` y no por una palabra que depende del idioma. **Desde el 01/12/2026 (ronda 1 del tramo 8) prueba además dos concurrencias de punta a punta:** dos llamadas a la vez por el turno de la ejecución recurrente —la segunda espera y recibe «no»— y dos peticiones de aviso a la vez —la segunda espera y devuelve el mismo aviso, no un error de unicidad—. **Desde la ronda 2 (P7, N4)**, que la espera en el candado no cuenta contra la tolerancia del reloj; corre sin el tope de 8 s de la API, y lo dice. **Lo que esta prueba sigue sin hacer** está declarado en su cabecera | 11 |
| `tests/base/prueba-datos-de-arranque.py` | Que los datos de arranque (H-3) quedaron completos —validación 1 a 1 de solo lectura, 18 filas— y que sus seis cuentas de verdad entran por el servicio de autenticación, que es lo que el fichero de datos no puede comprobar por sí mismo; con los dos lados de D-109: la credencial del sistema **no** escribe un rol y el rol de las migraciones sí | 30 |
| `tests/base/prueba-autorizacion.py` | La premisa de la que depende toda la compuerta (HU-02.2): que una persona lea **sus** roles con su propia sesión, y solo los suyos. La prueba unitaria usa un cliente falso, así que comprueba el filtro del código, no que la base lo deje pasar; si la regla lo bloqueara, la compuerta negaría permisos a todo el mundo con las unitarias en verde | 9 |
| `tests/base/prueba-no-reportado.py` | Con datos (HU-07.1): el disparador que da a toda organización su margen y su intervalo, con la fecha de hoy **de la organización** y no la del servidor; las restricciones de las dos tablas; que el no reportado no se quita ni cambia —salvo su marca de notificado, una vez— para ninguna identidad, tampoco la del sistema, ni vaciando la tabla; y quién ve qué: **el consultor no ve ningún no reportado, tampoco los suyos**, el supervisor solo los que supervisa y la dirección los de su organización, mientras los parámetros los ve solo la dirección. Las nueve celdas de «Cambia: nadie» de cada tabla exigen `permission denied`, no cualquier error. Desde la ronda 1 del tramo 6: que **el rol se exija y no se deduzca del vínculo** —un antiguo supervisor con solo rol consultor no ve nada (N26b, con su control P16b)—, que la marca de notificado **quede escrita** y no solo no dé error (P8), y que ninguna fecha ni instante acepte un infinito (N6b, N6c, N10b a N10d, con su control P6b). **Desde D-129** la marca de notificado tiene su operación y la credencial del sistema no toca la tabla: lo fijan P18, P19 y N28 a N33, y los casos del disparador se corren como dueño de la tabla | 78 |
| `tests/base/prueba-matriz-permisos.py` | Con datos (HU-02.4): **la matriz completa de escritura**, las nueve celdas —tres operaciones por cada uno de los tres roles de persona— de **cada** tabla de negocio, exigiendo que el rechazo sea `permission denied` y no cualquier error. La lista de tablas la da el **catálogo**, con la misma regla de exclusión que la comprobación de estructura, así que una tabla nueva entra sola y P2 la nombra si no estaba declarada. Cada sentencia pide **un solo privilegio** —`default values` para insertar, `where false` para editar y quitar—, porque el motor comprueba el privilegio antes de mirar filas y un `permission denied` no dice cuál de dos faltó (hallazgo B2). P1 clava las dos listas literales del requisito, P4 comprueba que las sentencias midan algo —con el privilegio abierto, dentro de una transacción que se deshace, la celda deja de decir que la cortó el privilegio— y P5 vuelve a medir que P4 no dejó ninguno abierto. Y **los tres roles de la aplicación se establecen de verdad** *(hallazgo de la matriz de la ronda 2 de Thibaut)*: la batería crea una organización, mete a las tres personas en `public.usuario` y le da a cada una su fila de `public.usuario_rol`, y **P6** lo comprueba antes de medir una celda —con el pase de cada una, por `public.tengo_rol`, y en sus dos caras—; antes las cuentas existían solo en el servicio de autenticación, así que los nombres `…direccion.insertar` rotulaban un rol que el caso no establecía. Desde HU-07.3 son nueve tablas: entró `turno_de_ejecucion` (D-126) | 88 |
| `tests/base/prueba-separacion-datos.py` | Con datos (HU-03.3): **que la regla por organización de verdad no deje ver filas ajenas**, que es lo que la comprobación de estructura no puede probar y dejó escrito como límite. Por cada tabla de negocio del **catálogo** y **por los dos lados** —la dirección de A mirando B y la de B mirando A—, una pareja de casos: ve al menos una fila propia y ninguna de la otra organización. El positivo no es adorno: sin él, una tabla vacía o un pase sin permiso darían cero igual que una regla que funciona, y **P2** lo cierra por delante exigiendo dato sembrado en las dos organizaciones, con el nombre de la que falte. El mirador es la dirección porque es el único rol que ve las ocho tablas: si el más amplio no cruza, ninguno cruza. El control de que lo que corta sea la regla y no el vacío va **en dos pasos y en las ocho tablas** (hallazgo B9: antes en una; dos pasos por el hallazgo 3 de la ronda 1 de Thibaut, que vio que quitarlas todas a la vez medía el efecto **conjunto** y no señalaba a la restrictiva). **P3b:** se abren las permisivas —se quitan las que separan y se añade una abierta— **manteniendo la restrictiva**, y la fila ajena tiene que seguir **oculta**; ese cero es lo que señala a la restrictiva. **P3c:** se quita **además** la restrictiva y la fila tiene que **aparecer**, lo que de paso prueba que la capa permisiva estaba abierta en el paso anterior. Los dos juntos cazan el verde falso que el control viejo dejaba pasar —una restrictiva en `USING (true)` con su permisiva propia filtrando—, y se midió montando ese escenario en la base local: el paso 2 quedó verde y el paso 1 falló. **P3a** exige además que toda tabla tenga su regla restrictiva, y los dos escenarios de la sesión se miran con datos en todas las tablas: el usuario desactivado con su pase vigente y quien cerró su sesión no ven **ninguna** fila, tampoco las suyas. **P4** es el positivo que le faltaba al segundo (hallazgo B3): la misma cuenta, el mismo pase y la misma siembra, pero con la sesión todavía abierta, sí ve filas en las ocho tablas — sin él, los ocho ceros los explicaría igual una cuenta sin fila en `usuario`, y eso se midió. Desde HU-07.3 hay una novena tabla, `turno_de_ejecucion`, que no lleva dato de personas y queda fuera del recorrido: P1b exige que la excepción exista de verdad y P2b, que **ninguna** identidad tenga privilegio sobre ella | 73 |
| `tests/base/prueba-registro-de-aviso.py` | Con datos (HU-06.3): la operación que registra el aviso, que es la única vía por la que un aviso nace. Lo que **D-124** dejó en la base y no en el cálculo: que registre puntual y tardío; que una petición repetida devuelva el aviso ya hecho sin crear otro; que rechace un «puntual» cuando ya existe el no reportado de esa asignación y ese día, que es lo que conserva HU-07.CA-20 ahora que el instante se toma antes del candado; que solo registre el consultor de la asignación **que conserva el rol** (D-118), con usuario activo y sesión vigente, y nadie más —tampoco la credencial del sistema—; y que ante un argumento que no entiende se detenga con mensaje propio en vez de interpretarlo (F4). Tres casos son de **límite**, no de corrección: que la función no sea `STRICT` —lo sería y perdería todos los avisos puntuales en silencio—, sus privilegios y el candado en el cuerpo. El rechazo del «puntual» viaja con un **SQLSTATE propio** (`CT001`), porque es la única de las siete respuestas que decide la base y el servidor tiene que distinguirla sin leer el mensaje; lo fijan N1b y su control P4c. **Desde D-127 y D-128** la base no cree el instante, el día, el inicio comprometido ni la clasificación que le mandan (N15 a N20), y rechaza una sesión cerrada o pasada de `sesion_dias` aunque el pase no haya expirado (N21, N22). La revisión interna de esas correcciones sumó cuatro: un instante del **futuro** con todo lo demás coherente (N23), y el margen elegido con la fecha de hoy de la **organización** y no con el día del cliente (P10, N24 y P11). **La ronda 2 sumó seis:** la organización **detrás** de su cliente a cualquier hora (P14, N27; P11 fija la de delante, y P10 y N24 recorren una u otra según la hora UTC), y la tolerancia de **cinco** minutos, a 4 min 30 s y 5 min 30 s de cada lado (P12, P13, N25, N26) | 44 |
| `tests/base/prueba-margen-vigente.py` | Con datos en dos organizaciones (HU-06.4; D-143, D-146): la operación que entrega el margen a la pantalla del consultor. El margen es el de **su** organización en la fecha que el instante recibido es en la zona de ella, fijado a un microsegundo de cada lado de su medianoche con fechas que no dependen del reloj. No lo entrega a quien no es consultor activo con su rol y su sesión abierta, ni sin sesión, ni a la credencial del sistema; y se detiene con mensaje propio ante un instante que no entiende o sin margen vigente | 16 |
| `tests/base/prueba-registro-de-no-reportado.py` | Con datos (HU-07.3): la operación que escribe el no reportado, que es la cara simétrica de la del aviso. **Existe por el candado y por leer los avisos dentro de la transacción** —la condición 3 del requisito—, no por el permiso de insertar, que la credencial del sistema ya tiene. Prueba que una ejecución siguiente conserve la fila con sus minutos **originales**; que un aviso del día impida el reporte y uno de otro día no; que si ya estaba reportada **y además** avisó tarde, la fila se conserve (HU-06.CA-7); que ninguna persona pueda ejecutarla; y que un argumento que no se entiende detenga **esa** asignación y no la ejecución. Aquí un `minutos_retraso` nulo **no** significa «puntual» —la columna es obligatoria—, así que se exige | 17 |
| `tests/unit/aviso.test.ts` | Sin base, con reloj controlado (HU-06.2): el día de la asignación en la zona de su cliente, el inicio y el fin comprometidos de hoy, el vencimiento del margen, si una asignación está pendiente, cuál toca entre varias y por qué no hay botón, y si un aviso es puntual o llegada tardía. El cambio de hora en sus dos caras —la hora que no existe y la que ocurre dos veces, esta última también en una zona a UTC+12 o más—. Desde las revisiones internas del paso 7: la vigencia como condición previa con el orden decidido después (N16b, con sus tres mitades); el orden entre asignaciones aplicado a los motivos que **dan**, no a las condiciones que cumplen, con el desempate alineado (N17b, P24, P25) y el aviso devuelto solo con «ya avisó» (N16b, mitad (b)); el orden entre los tres motivos de una misma asignación activa (N27); las tres fechas que se comparan como texto —inicio, fin y día del aviso— comprobadas antes de compararlas, con el campo nombrado en el mensaje (N23, N24, P23, N25, P26, N26); y el fin sin valor, que no pasa por esa comprobación (P27). Y el cambio de comportamiento del 30/11/2026, declarado y con su regresión aquí: un instante inválido se detiene nombrando el instante y no se le achaca a la zona (N28). Y el **calendario**, no solo la forma: el 31 de febrero, el 31 de un mes de 30 y el 29 de febrero de un año que no es bisiesto se rechazan, el 29 bisiesto y la regla de 400 pasan, y el día laborable de una fecha imposible se detiene en vez de responder por otro día (P28, N29, N30, N31). Y el **piso del año**, que es la puerta que ese lote dejó abierta: `0000-02-29` pasaba la forma y el calendario —el año 0 es bisiesto en el proléptico gregoriano— y después `Date.UTC` lo leía como 1900, devolviendo el día del 1 de marzo de 1900; hoy se detiene, y el borde que sí vale, `0100`, pasa y llega intacto (N32, P29). El piso vive en `diaParaCalculo`, la puerta de los dos cálculos, **no** en `diaBienEscrito`, que es la de las siete comparaciones de texto; y el año también tiene **techo**, cuatro dígitos, porque `DATE '10000-01-01'` es válido en la base y en texto resulta anterior a una fecha de cuatro dígitos (N33, con `9999-12-31` como control) | 66 |
| `tests/unit/separacion-sistema.test.ts` | Sin base (D-124, D-125): la sección de `lib/datos/separacion.ts` por la que lee la ejecución recurrente y por la que se llama a la operación de registro. Desde D-126 la credencial del sistema no lee tablas: solo ejecuta operaciones, y aquí se prueba, con un cliente falso, que cada llamada **nombre la organización**, que un error de la base no se lea como lista vacía y que una respuesta, un tipo o un rango que no se entienden detengan en vez de interpretarse. La llamada que registra el aviso distingue el rechazo `CT001` de un fallo cualquiera, no disfraza un error de éxito y no deja llegar el mensaje del motor a quien pregunta. Que la operación devuelva solo lo de esa organización lo prueba `tests/base/prueba-lecturas-de-la-ejecucion.py`. Y que el tope de filas del código sea el `max_rows` de la configuración (N26, D-154) | 36 |
| `tests/base/prueba-lecturas-de-la-ejecucion.py` | Con datos en dos organizaciones (HU-07.3, D-126): las cinco operaciones por las que lee la ejecución recurrente y toma su turno. Cada una ve lo suyo y no lo ajeno, que es lo único que separa las organizaciones para una credencial que omite las reglas de la base. El turno se ejercita aquí en secuencia; las dos llamadas a la vez están en `tests/base/prueba-candados-concurrencia.py` | 42 |
| `tests/base/prueba-lecturas-del-correo.py` | Con datos en dos organizaciones (HU-07.4, D-126): las dos lecturas del correo agrupado. El borde exacto de las 24 horas, a un microsegundo, y que hacia adelante no hay tope (D-150); lo notificado y lo de un supervisor inactivo o que ya no tiene el rol (D-148) no salen; cada organización ve lo suyo, con sus datos exactos y ninguno más; y solo las ejecuta la credencial del sistema | 22 |
| `tests/unit/correo.test.ts` | Sin base ni servidor de correo (HU-07.4): un correo por supervisor y solo con los suyos, el texto letra por letra con los seis datos, las marcas de formato como texto y sin poder inventar renglones; la configuración del canal, que nunca muestra un valor; y la ejecución: lo rechazado no se marca, la organización que falló no envía, dos organizaciones no se mezclan (D-99), y ni la respuesta ni el registro llevan datos de personas | 23 |
| `tests/unit/ejecucion.test.ts` | Sin base, con el instante como parámetro (HU-07.3): a qué organización le toca la llamada —minutos desde la época bajados al múltiplo de 5, con intervalos que no dividen el día— y la credencial del disparador: largo mínimo exacto, y comparación de tiempo constante, que se comprueba leyendo el código porque una prueba funcional no la distingue | 25 |
| `tests/unit/orquestacion.test.ts` | Sin base, con cliente falso (HU-07.3): el recorrido entero. Una organización o una asignación que falla no detiene a las demás y la respuesta la nombra; el turno se suelta también cuando algo falla; la respuesta no lleva ningún identificador que no sea de organización (punto E-6); la recuperación tras una caída; y la configuración del sistema, que nunca muestra el valor de un secreto | 43 |
| `tests/unit/ruta-ejecucion.test.ts` | Sin base (HU-07.3): la ruta que llama el disparador. Sin credencial, con una incorrecta o con el servidor mal configurado responde 401 y no corre nada; un fallo del recorrido no deja salir el mensaje del motor; y solo exporta `POST` | 8 |
| `tests/unit/guardia-integracion.test.ts` | Sin base (HU-03.3): que ninguna suite de `tests/integration/` pueda saltarse en silencio. Se explica debajo de esta tabla | 7 |
| `tests/unit/registro-de-aviso.test.ts` | Sin base, con reloj controlado (HU-06.3): **las seis respuestas que el servidor decide** ante una petición de aviso —registrar, devolver el aviso ya hecho, la pantalla vieja, cuál toca, el motivo por el que esa no admite aviso, y la misma respuesta para la ajena y la inexistente—, más el instante exacto del vencimiento como puntual (HU-06.CA-5) con su control un segundo después. Prueba también **el orden** de las comprobaciones, que es parte del requisito: con el aviso de un día ya pasado gana «ya avisado» sobre «la pantalla quedó vieja», que es lo que evita que un reintento del navegador pierda la confirmación. La séptima respuesta la decide la base y se prueba allí | 15 |
| `tests/unit/no-reportado.test.ts` | Sin base, con reloj controlado (HU-07.2): qué margen rige hoy en cada organización y quién entra al reporte al vencer el margen. La fecha de hoy es la de la zona de la organización y no la del servidor, y el caso que lo fija corre a las 19:30 de Panamá, cuando en UTC ya es el día siguiente. El parámetro vigente con el cambio que rige mañana, el que empieza hoy, cada organización y cada clave con lo suyo, el desempate que no depende del orden de la lista, y el que falta —que no se supone, se dice con su mensaje—. De la clasificación, los seis escenarios de la spec y cuatro bordes más: el primer segundo después del vencimiento, los minutos sin fracción, el primer y el último día de la vigencia, y la fila cuya fecha es el día del cliente cuando en el servidor ya es otro día. El orden de los motivos: la vigencia y el día laborable como condición previa, el no reportado antes del aviso, y el margen al final. Las **seis** fechas que se comparan como texto —`vigente_desde`, la del no reportado, la del aviso, las dos de la vigencia y la del día evaluado— comprobadas antes de compararse, con el campo nombrado *(decía «las cuatro» y enumeraba cinco: conteo corregido por la revisión interna del tramo 7)*. Y tres casos que esa misma revisión añadió: el valor que no es un entero de minutos, el control de que la respuesta no cambia con el orden de la lista, y el instante inválido que no se le achaca a la zona horaria. **Rojo primero medido 1 a 1: quince controles rotos uno por uno, quince cazados**, con la tabla en la cabecera. Y el escenario del hallazgo 2 de Thibaut, que es el que prueba el contrato: el 1 de marzo, una `vigente_desde` que no existe en el calendario detiene el cálculo en vez de ganarle al 28 de febrero por orden de texto (N22), y una `vigente_desde` con año menor que 0100 **rige igual**, porque el piso del año es de los cálculos y no del texto (P30) | 47 |
| `tests/unit/entrada.test.ts` | Sin base (HU-01.3): la pantalla de entrada y la de cierre, el mensaje único ante credenciales incorrectas, y la comprobación de configuración al arrancar —con `register()`, la función que el entorno llama, ejercitada con el entorno del proceso sustituido, porque si se pierde el export el arranque omite el hook en silencio—. Y el desvío de lo que llega sin cookie, con la ruta de la ejecución recurrente como única excepción además de la entrada (HU-07.5) | 31 |
| `tests/unit/pantalla-del-consultor.test.ts` | Sin base, con cliente falso y el instante como parámetro (HU-06.4): lo que lee el consultor —sus asignaciones, sus avisos un día por consulta y el margen con el instante del toque—, lo que muestra la pantalla —el botón, la confirmación con la hora en la zona del cliente, los motivos— y lo que responde al toque, con **un solo instante** para el margen, la clasificación y el registro. Ningún error se lee como «no hay», una lista en el tope de la API se detiene, y nada consulta los no reportados | 20 |
| `tests/unit/aviso-accion.test.ts` | Sin base (HU-06.4): la acción del botón. El instante se toma antes de esperar nada; el origen y la compuerta van antes de registrar; lo que la petición traiga de más se ignora; y cualquier fallo dice que no quedó registrado, sin dejar salir el mensaje interno ni tragarse el desvío a la entrada | 7 |
| `tests/unit/cierre-accion.test.ts` | Sin base (HU-01.3): la acción del cierre de sesión sobre la línea corregida —desvía solo cuando el cierre se logró y la petición viene del propio sitio—, y con qué argumentos y en qué orden llega a la regla, que sin afirmarlo era ciego a un intercambio | 6 |
| `tests/unit/autorizacion.test.ts` | Sin base (HU-02.2): la decisión entera —las dos respuestas distintas que no se confunden, el orden rol→dato, nada permitido por omisión— y el recorrido de `app/` en las dos direcciones, cruzando cada acción por su archivo y su nombre, con el control **P11** de qué operaciones son exactamente cada una de las dos excepciones, el **N15** de que no hay módulos de acciones del servidor fuera de `app/`, el **N16** de que la credencial del sistema solo la tocan los tres archivos de la ejecución recurrente —es una búsqueda en el texto: no ve un nombre armado en tiempo de ejecución—, y el **P16** de que donde la compuerta no lee los roles la respuesta no depende de ellos | 33 |
| `tests/unit/compuerta.test.ts` | Sin base (HU-02.2): la compuerta, no la decisión — los roles se leen **solo si la decisión los necesita**, así que cerrar la sesión no los lee y sigue pudiéndose aunque la base falle; «no leídos» y «ninguno» no se confunden | 7 |

El paso de pruebas de la aplicación (`pnpm test`) corre las pruebas de `tests/unit/`. El código de la aplicación empezó en el tramo 3 con `lib/datos/separacion.ts` (HU-03.2). `tests/integration/` necesita la base levantada: `pnpm test` la salta, y la corre el trabajo de la base en la integración continua (sección 1.4). Son cuatro suites, cada una con un caso para que la integración continua no pueda saltarse la suite y quedar en verde: `tests/integration/clasificacion.test.ts` (5 casos, HU-07.5: de la puerta de la aplicación a la ruta, la base y el buzón, con `Date` congelado), `tests/integration/correo.test.ts` (3 casos, HU-07.4, contra el buzón de prueba), `tests/integration/sesion.test.ts` (7 casos, HU-01.2) y `tests/integration/separacion.test.ts` (10 casos, HU-03.3 y, desde HU-06.4, lo que lee el consultor). Que **toda** suite de ese directorio traiga esa guardia lo comprueba `tests/unit/guardia-integracion.test.ts` (7 casos): desde que la integración continua corre el directorio entero en vez de nombrar los ficheros, una suite nueva sin guardia se saltaría en silencio con el trabajo en verde (hallazgo B8). Esa comprobación es de **forma** y lo dice: exige la guardia **fuera de los comentarios** y en el **nivel superior** del fichero, porque antes la satisfacía un comentario que solo la mencionara (hallazgo 5 de la ronda 1 de Thibaut). Que además sea **ejecutable** no lo puede probar leyendo, así que lo prueba el trabajo de la base con un paso propio: corre **cada suite por separado** con `CT_INTEGRACION_EXIGIDA=1` y **sin** `CT_BASE_LOCAL`, y **exige que CADA UNA falle** — la que pase no ejecutó su guardia. Medido en local el 30/11/2026: las dos suites fallan por separado, 2 de 2. **Suite por suite, y no el directorio de una vez** *(hallazgo de la guardia de la ronda 2 de Thibaut)*: con una sola llamada al directorio, `vitest` devuelve un único código y bastaba que **una** suite fallara para que el paso diera «OK», así que una suite con su guardia en código muerto —`if (false) { describe.runIf(EXIGIDA)(...) }`, que además pasa la comprobación de forma porque empieza la línea— quedaba tapada por el fallo de la otra. La regla es universal y la medición era existencial. Y lo que hace que el fallo pruebe la guardia **y no otra cosa** es que en estas suites el único fallo posible sin base es la propia guardia: todo lo demás vive bajo `describe.skipIf(!ACTIVA)` y se salta; queda dicho en el paso, porque una suite nueva con casos que fallen fuera de la guardia volvería a pasar por el motivo equivocado. Y, en esa misma sección, la separación por organización de punta a punta con el cableado real —entrar con el cliente oficial, las cookies, la identidad de la sesión y el pase de verdad contra la base—. Esta última lleva escrito su límite, medido: con el filtro del código quitado por completo sigue en verde, porque la regla de la base tapa el defecto; que el **código** filtre lo prueba `tests/unit/separacion.test.ts` con un cliente falso, y la regla de la base por sí sola, `tests/base/prueba-separacion-datos.py`.

**Cómo se escriben las de la aplicación** (D-26, `CLAUDE.md` secciones 3 y 4). En reglas de negocio y permisos, las pruebas van antes del código: el primer commit del ticket son las pruebas fallando y el segundo el código que las hace pasar. Cada pieza tiene un caso que pasa y uno que se rechaza. La IA propone los casos límite desde la especificación, la Dirección los aprueba o agrega, y el prompt queda en `prompts.md`.

| Tipo | Qué cubre | Tickets |
|---|---|---|
| **Unitarias (Vitest, reloj controlado)** | Asignación pendiente y cuál toca, puntual o tardío en el instante exacto, clasificación con el ejemplo de inicio 08:00, margen 60 e intervalo 5 | HU-06.2, HU-07.2 |
| **De integración, contra una base reiniciada** | Cada operación con su sesión y su organización; consultas directas a la base con cada rol | HU-06.3, HU-07.3, HU-07.4 |
| **Estructura y permisos** | Comprobación de estructura en cada cambio; matriz rol por operación; separación con dos organizaciones en las dos capas | HU-03.1, HU-02.4, HU-03.3 |
| **De punta a punta de la clasificación** | 08:59, 09:00, 09:02, sin aviso y caída, con reloj controlado | HU-07.5 |
| **A mano, en local (D-147)** | El correo llega al buzón de prueba; avisar toma menos de 5 segundos | H-4 |

**La ejecución recurrente, llamada por HTTP a mano** (02/12/2026, 23:30:02, en local y con el servidor en marcha). Sin el secreto respondió 401. Con él dejó en la base **4 no reportados, todos marcados como notificados, y 2 correos** en el buzón de prueba, uno por supervisor. **Su límite:** la respuesta 200 no se vio; lo que consta es lo que quedó en la base y en el buzón. El detalle está en `prompts.md`, en la entrada de HU-07.5.

**Pendiente de decidir:** D-26 prevé además una prueba de punta a punta de las pantallas, en el navegador, sobre el flujo recortado. Ningún ticket del recorte la tiene todavía.

---

## 3. Modelo de Datos

### **3.1. Diagrama del modelo de datos:**

Son las ocho tablas que define la especificación aprobada para esta entrega, más `turno_de_ejecucion`, que agregó HU-07.3 (D-126) para que dos ejecuciones no procesen a la vez a la misma organización. Las del MVP completo (proyecto, catálogo, registro de actividad, período, traza) nacen con sus historias.

```mermaid
erDiagram
  organizacion ||--o| turno_de_ejecucion : "turno en curso"
  turno_de_ejecucion {
    uuid organizacion_id PK, FK
    timestamptz tomado_en
  }
  organizacion ||--o{ usuario : "tiene"
  organizacion ||--o{ cliente : "atiende"
  organizacion ||--o{ parametro : "configura"
  usuario ||--o{ usuario_rol : "lleva"
  usuario ||--o{ asignacion : "consultor"
  usuario ||--o{ asignacion : "supervisor"
  cliente ||--o{ asignacion : "recibe"
  asignacion ||--o{ aviso_inicio : "uno por día"
  asignacion ||--o{ no_reportado : "uno por día"

  organizacion {
    uuid id PK
    text nombre "único"
    integer sesion_dias "por defecto 30, mayor que 0"
    text zona_horaria "nombre estándar de zona, sin valor por defecto"
  }
  usuario {
    uuid id PK "identificador de la cuenta en el servicio de autenticación"
    uuid organizacion_id FK
    text nombre
    text correo "único en todo el sistema, sin distinguir mayúsculas"
    text telefono
    boolean activo "por defecto verdadero"
  }
  usuario_rol {
    uuid usuario_id PK "FK compuesta con organizacion_id"
    uuid organizacion_id FK
    text rol PK "consultor, supervisor o direccion"
  }
  cliente {
    uuid id PK
    uuid organizacion_id FK
    text alias "único por organización"
    text zona_horaria "nombre estándar de zona"
  }
  asignacion {
    uuid id PK
    uuid organizacion_id FK
    uuid consultor_id FK "debe tener el rol consultor"
    uuid supervisor_id FK "debe tener el rol supervisor; distinto del consultor"
    uuid cliente_id FK
    date inicio
    date fin "admite nulo: sin fecha de fin"
    time hora_inicio
    time hora_fin "posterior a hora_inicio"
    smallint_array dias_laborables "smallint[] de 1 a 7, al menos uno, sin repetir"
  }
  aviso_inicio {
    uuid id PK
    uuid organizacion_id FK
    uuid asignacion_id FK "único con fecha"
    date fecha "día de la asignación, lo calcula el servidor y la base lo comprueba"
    timestamptz recibido_en "instante que toma el servidor antes del candado, y la base lo comprueba"
    integer minutos_retraso "admite nulo: nulo es puntual"
  }
  parametro {
    uuid id PK
    uuid organizacion_id FK
    text clave "margen_minutos o intervalo_minutos"
    integer valor
    date vigente_desde
  }
  no_reportado {
    uuid id PK
    uuid organizacion_id FK
    uuid asignacion_id FK "único con fecha"
    date fecha
    timestamptz detectado_en
    integer minutos_retraso
    timestamptz notificado_en "admite nulo: nulo es sin notificar"
  }
```

### **3.2. Descripción de entidades principales:**

**Reglas para todas las tablas** (`openspec/specs/acceso/spec.md`, Datos): toda columna es NOT NULL salvo las que dicen «admite nulo». Toda tabla lleva `organizacion_id` salvo `organizacion`. Las tablas hijas llegan a su asignación con una llave foránea compuesta (`asignacion_id`, `organizacion_id`), para que la base no admita una fila de una organización colgada de otra (D-19).

| Tabla | Qué es | Reglas que la base garantiza | Ticket |
|---|---|---|---|
| `organizacion` | Cada empresa que usa el sistema | Nombre único; `sesion_dias` mayor que 0, 30 por defecto; zona horaria propia, de la lista estándar, que da la fecha de hoy para sus parámetros (D-81). Al crearla, un disparador le crea un margen de 60 y un intervalo de 5 | HU-03.1 (tabla, construida) · HU-07.1 (disparador) |
| `usuario` | Una persona con cuenta | Su `id` es el de la cuenta en el servicio de autenticación. Un correo, una cuenta, una organización (D-66) | HU-01.1 |
| `usuario_rol` | Los roles de cada persona; puede tener más de uno | Solo `consultor`, `supervisor` y `direccion` (D-56). Quien supervisa o dirige y tiene asignación propia lleva también el rol `consultor` (decisión 36 de D-88) | HU-02.1 |
| `cliente` | El cliente al que se asigna un consultor | Alias único por organización; zona horaria propia, que da el día de cada asignación | HU-06.1 |
| `asignacion` | Une a un consultor con un cliente, con su horario | Horario dentro de un mismo día (R-7). No se quita el rol a quien supervisa o tiene una asignación que no ha terminado | HU-06.1 |
| `aviso_inicio` | El toque del consultor | Uno por asignación y día. El servidor calcula el día y la clasificación (D-124), y la base comprueba el instante, el día, el inicio comprometido y la clasificación antes de guardar (D-127, D-128). Nadie lo edita ni lo quita. Solo lo inserta la operación de registro | HU-06.1, HU-06.3 |
| `parametro` | Margen e intervalo de cada organización, con la fecha desde la que rigen | Margen mayor que 0; intervalo de 5 o más y múltiplo de 5. Único por organización, clave y fecha | HU-07.1 |
| `no_reportado` | Quien no avisó al vencer el margen | Uno por asignación y día. Nadie lo quita ni lo cambia, tampoco el sistema, salvo su marca de notificado, una vez (D-80) | HU-07.1 |
| `turno_de_ejecucion` | Qué organización se está procesando ahora. No es dato de personas | Uno por organización. Ninguna identidad tiene privilegio sobre ella: solo la tocan las dos operaciones del turno (D-126) | HU-07.3 |

---

## 4. Especificación de la API

Las operaciones de esta entrega y su contrato, según la especificación aprobada. **La única ruta HTTP propia que existe hoy es la de la ejecución recurrente** (HU-07.3), descrita debajo de la tabla. Entrar y cerrar sesión son acciones del servidor de Next.js, no rutas. Registrar el aviso también es una acción del servidor (`app/(dentro)/inicio/acciones.ts`, HU-06.4): toma el instante, pide el margen (`public.margen_vigente`), decide (`lib/aviso/registro.ts`) y registra (`public.registrar_aviso_inicio`). No hay un fichero OpenAPI.

| Operación | Quién la usa | Qué recibe | Qué responde | Especificación |
|---|---|---|---|---|
| **Entrar** | Persona sin sesión | Correo y contraseña | Crea la sesión en una cookie. Ante credenciales incorrectas, el mismo mensaje exista o no la cuenta. Una cuenta desactivada no entra | `openspec/specs/acceso/spec.md`, «Entrar con cuenta activa» y «Mensaje único ante credenciales incorrectas» |
| **Cerrar sesión** | Persona con sesión | — | Cierra la sesión en el servicio; el pase anterior deja de servir | «Cerrar la sesión» |
| **Registrar el aviso** | Consultor con sesión | **Dos datos:** la asignación y el día que la pantalla le ofreció. Nada más: si viene la hora, la persona o un proyecto, se ignora | Una de seis respuestas: el aviso que ya existía · la pantalla quedó vieja · el aviso registrado · cuál asignación toca · el motivo por el que no está pendiente · igual que si no existiera, si no es suya | `openspec/specs/aviso-inicio/spec.md`, «Registrar el aviso» |
| **Ejecución recurrente** (interna) | Solo el disparador programado, con su secreto | — | Conteos por organización: no reportados nuevos, correos enviados, fallidos y vencidos sin notificar, más los tiempos de la ejecución. Ningún dato de personas | `openspec/specs/no-reportados/spec.md`, «Ejecución recurrente» y «Protección de la ejecución recurrente» |

**`POST /api/ejecucion/no-reportados`** (`app/api/ejecucion/no-reportados/route.ts`). Pide el secreto del disparador en la cabecera `x-ct-secreto-ejecucion` y no recibe cuerpo. Clasifica, crea los no reportados y envía el correo agrupado. No pasa por el desvío a la pantalla de entrada: quien la llama no trae cookie de sesión.

| Código | Cuándo | Cuerpo |
|---|---|---|
| 200 | La ejecución corrió, aunque una organización haya fallado: la respuesta la nombra | Conteos y tiempos por organización, sin datos de personas |
| 401 | Falta el secreto, no coincide o el servidor está mal configurado. Los tres responden igual a propósito | `{ "error": "No autorizada." }` |
| 405 | Cualquier método que la ruta no exporta, como `GET` | Lo responde Next.js |
| 500 | Se detuvo la llamada entera: no se pudo leer el instante o la lista de organizaciones | Mensaje fijo; el del motor queda en el registro del servidor |

Reglas que valen para todas, salvo la entrada y la ejecución recurrente (`openspec/specs/acceso/spec.md`):
- exigen sesión vigente;
- rechazan una petición que cambie datos si viene de otro sitio;
- responden «no existe» ante un dato ajeno;
- responden con un mensaje en español ante una operación que el rol no permite.

---

## 5. Historias de Usuario

Tres de las seis historias detalladas del backlog (`docs/trazabilidad/04-Backlog/Backlog-MVP-Controlador-de-Tiempo-20261118-v5.md`). Los criterios se citan con su número; su texto completo está en el backlog.

**Historia de Usuario 1 — HU-06 · Avisar el inicio de actividades en un toque**

> **Como** consultor asignado a un cliente, **quiero** avisar con un solo toque que empecé a trabajar, **para** que mi empresa lo sepa antes que el cliente sin que yo tenga que pensar en qué voy a trabajar.

| Criterio | Qué pide |
|---|---|
| HU-06.CA-1 | Con una asignación pendiente hoy, un único botón «Inicio de Actividades», igual para toda modalidad |
| HU-06.CA-2 | El aviso queda con la hora en que el sistema recibe el toque, no la del teléfono, y se confirma con esa hora |
| HU-06.CA-3 | Un toque repetido no crea otro aviso: muestra el que ya existe |
| HU-06.CA-5 | El instante exacto del vencimiento del margen cuenta como puntual: con inicio 08:00 y margen 60, un aviso a las 09:00 es puntual |
| HU-06.CA-8 | Sin asignación pendiente no hay botón y se ve el motivo |
| HU-06.CA-11 | Si el aviso no llega a registrarse, se ve y se puede reintentar; nunca una confirmación falsa |
| HU-06.CA-14 | Menos de 5 segundos desde abrir la aplicación hasta la confirmación. **En parte:** se comprueba por observación en local (H-4, D-147). Medido el 09/12/2026 sobre la toma del video: la aplicación tarda 0,12 s del toque a la confirmación; el tiempo de la persona no se midió en uso real (sección 0.4) |
| HU-06.CA-15 | Quien salió en el reporte no ve nada que se lo diga |

Entran los 15 criterios. **Fuera de esta historia:** verificar que de verdad empezó, porque el aviso es una declaración (RA-5); el recordatorio y la aplicación móvil (D-36); avisar por otra persona; horarios que cruzan la medianoche (D-41).

**Historia de Usuario 2 — HU-07 · Recibir la lista de no reportados al vencer el margen**

> **Como** supervisor, **quiero** recibir al vencer el margen la lista de quienes siguen sin avisar, **para** llamarlos y saber si están bien, antes de que el cliente me lo diga.

Ejemplo que usan los criterios: inicio 08:00, margen 60, intervalo 5. El margen vence a las 09:00 y la primera ejecución posterior es la de las 09:05.

| Criterio | Qué pide |
|---|---|
| HU-07.CA-1 | Sin aviso, entra en el reporte en la primera ejecución posterior al vencimiento: a las 09:05 |
| HU-07.CA-2 | Nombre, cliente, hora comprometida, minutos de retraso y teléfono; en el ejemplo, 65 minutos |
| HU-07.CA-4 | Quien avisó después del margen pero antes de la ejecución no entra, y queda como llegada tardía |
| HU-07.CA-5 | Un solo correo por supervisor con todos sus no reportados |
| HU-07.CA-7 | Sin nada nuevo, ningún correo |
| HU-07.CA-8 | Solo los que él supervisa |
| HU-07.CA-15 | El reporte queda generado con un retraso máximo de un intervalo. **En parte:** consultarlo en pantalla espera a HU-10. **Límite declarado (RNF-3, D-86):** el plazo lo cumple el momento de la detección; al intervalo se suman el retraso del disparador y lo que tarde la llamada en llegar a cada organización, sin tope. Queda anotado en la respuesta de la ejecución lo que tarda cada organización y la distancia de la llamada a su minuto de la rejilla; **el retraso del disparador mismo no se puede medir** —la ruta no recibe el instante programado—, y un retraso de un paso o más no se distingue (corregido el 01/12/2026, hallazgo 9 de la ronda 1 del tramo 8) |

**Lo que no se comprueba en esta entrega** (recorte v7): HU-07.CA-12 (suplencia), CA-16, CA-18, CA-19 y CA-20 (bordes). HU-07.CA-10 entra en parte: entra la regla y no los escenarios de punta a punta. La fecha se suma a los cinco datos del correo porque un correo puede traer no reportados de dos días (excepción aprobada en D-84).

**Historia de Usuario 3 — HU-03 · Ninguna organización ve a otra**

> **Como** dirección de una empresa, **quiero** que los datos de mi organización queden separados de los de cualquier otra, **para** que la información de mis clientes y de mi gente no la vea un tercero.

| Criterio | Qué pide |
|---|---|
| HU-03.CA-1 | En cualquier lista o reporte solo aparecen datos de mi organización, sea cual sea mi rol |
| HU-03.CA-2 | La dirección tampoco cruza la frontera |
| HU-03.CA-3 | Un dato de otra organización responde igual que si no existiera, aunque se conozca su dirección exacta |
| HU-03.CA-4 | El correo de no reportados trae solo personas y clientes de mi organización |

HU-03.CA-5, CA-6 y CA-7 dependen de historias que no entran en esta entrega (HU-17, HU-05 y HU-11).

---

## 6. Tickets de Trabajo

**Convenciones** (`docs/trazabilidad/05-Tickets/Tickets-MVP-Controlador-de-Tiempo-20261130-v5.md`, sección 1). El identificador `HU-nn.n` deriva de su historia; los de habilitación llevan `H-n`. Un número no se reutiliza ni se renumera. Cada tipo tiene su Definition of Done. Talla: lo que una persona construye en media jornada como máximo; S ≈ 2 horas, M ≈ 4 horas.

**Ticket 1 · Base de datos — HU-03.1**

| Campo | Contenido |
|---|---|
| **Qué** | Organización en toda tabla de negocio y regla de la base que la filtra para cualquier rol. Entrega además la **comprobación de estructura**: recorre todas las tablas de negocio que existan, falla si alguna no tiene organización o no tiene regla, y corre en cada cambio desde este ticket |
| **Tipo · talla · tramo** | Migración/DB · M · tramo 2 |
| **Criterios** | HU-03.CA-1, CA-2, CA-3 |
| **Depende de** | H-1 y H-2 (cerrados) |
| **Especificación** | `openspec/specs/acceso/spec.md`, «Separación por organización en la base»; decisión 37 de D-88 (vistas y funciones) |
| **Definition of Done** | Parte de la plantilla de migración controlada, con mensajes de éxito y de error propios · validación de solo lectura, uno a uno, con esperado, encontrado y estado, que comprueba también que el objeto está hecho como dice la especificación · pruebas escritas primero · revisión adversarial del tramo guardada (D-74) |
| **Por comprobar al construir** | Que la base pueda consultar si la sesión que nombra el pase sigue abierta en el servicio. Si no puede, la especificación se corrige antes de escribir el código, y la decisión vuelve a la Dirección |
| **Crea** | `supabase/migrations` y `supabase/validaciones` |

**Ticket 2 · Backend — HU-06.3**

| Campo | Contenido |
|---|---|
| **Qué** | Registrar el aviso: con la hora en que el sistema lo recibe, sin pedir nada más, sin duplicar si se repite; sin forma de editarlo ni quitarlo |
| **Tipo · talla · tramo** | Endpoint/API · M · tramo 8 |
| **Criterios** | HU-06.CA-2, CA-3, CA-6, CA-7, CA-10, CA-13 |
| **Depende de** | HU-06.2 (regla de la asignación pendiente), HU-02.2 (autorización) y HU-02.4 (matriz de permisos) |
| **Especificación** | `openspec/specs/aviso-inicio/spec.md`, «Registrar el aviso», «Un aviso por asignación y día», «Puntual o llegada tardía», «El aviso no se edita ni se quita» |
| **Ajuste del recorte** | La petición no dice de quién es; la asignación y el día que nombra solo se registran si son la que toca y el día en curso (recorte v7, sección 3). Además, la asignación y sus avisos se leen solo con el **rol** y no solo con el vínculo (D-118). La especificación precisa quién escribe: una operación de la base llamada con la sesión de la persona (decisión 25 de D-86) |
| **Definition of Done** | Exige sesión y filtra por organización y por rol · las entradas se validan · un error devuelve un mensaje propio, en español · pruebas de integración contra una base reiniciada · agrega su fila a la matriz rol por operación (HU-02.4), con un caso permitido y uno rechazado |

**Ticket 3 · Frontend — HU-06.4**

| Campo | Contenido |
|---|---|
| **Qué** | Pantalla del consultor, primero para teléfono: botón único con el cliente, confirmación con la hora, motivo cuando no hay botón, aviso de fallo con reintento, y nada que diga que fue reportado |
| **Tipo · talla · tramo** | Frontend · M · tramo 9 |
| **Criterios** | HU-06.CA-1, CA-2, CA-8, CA-9, CA-11, CA-14, CA-15 |
| **Depende de** | HU-06.3 (registrar el aviso) y HU-01.3 (pantalla de entrada) |
| **Especificación** | `openspec/specs/aviso-inicio/spec.md`, «Pantalla del consultor», «Motivo cuando no hay botón», «Cuál asignación toca» |
| **Definition of Done** | Se usa bien desde el teléfono · textos en español · estados de carga, de error y de vacío a la vista · horas en la zona horaria del cliente de la asignación · la confirmación se muestra solo con la respuesta del servidor |

**Los 25 tickets de la entrega, por tramo** (recorte v7, sección 4). Dentro de un tramo, ningún ticket depende de otro del mismo tramo.

| Tramo | Tickets | Qué queda funcionando | Estado |
|---|---|---|---|
| 0 | H-2, HU-01.6 | Integración continua en verde; el servicio de autenticación probado | ✅ Cerrado. HU-01.6 en local; lo del servicio gestionado queda sin comprobar en esta entrega (D-145) |
| 1 | H-1 | Especificación inicial refutada y aprobada | ✅ Cerrado (D-89) |
| 2 | HU-03.1 | Organizaciones en la base y comprobación de estructura | ✅ Cerrado (pull request #2) |
| 3 | HU-01.1, HU-03.2 | Usuarios; filtro por organización en el código | ✅ Cerrado (pull request #3) |
| 4 | HU-01.2, HU-06.1 | Sesión; modelo del aviso | ✅ Cerrado (pull request 2 de la sección 7) |
| 5 | HU-01.3, HU-02.1, HU-06.2 | Se puede entrar; roles en la base; regla del aviso | ✅ Cerrado (pull request 3 de la sección 7) |
| 6 | H-3, HU-02.2, HU-07.1 | Datos de prueba; autorización; modelo del no reportado | ✅ Cerrado (pull request #6). Ronda 1 de revisión adversarial: dos corridas, 11 hallazgos distintos, 6 altos; respuesta en `docs/revisiones/` |
| 7 | HU-02.4, HU-03.3, HU-07.2 | Permisos y separación probados; núcleo del reporte | ✅ Cerrado (pull request #8) |
| 8 | HU-06.3, HU-07.3, H-5 | El aviso se registra —y solo lo ve quien conserva su rol (D-118)— y el reporte se genera; la red de pruebas de concurrencia y de limpieza, arreglada | ✅ Cerrado (pull request #9). Revisión adversarial cerrada tras tres rondas (D-135; respuestas en `docs/revisiones/`). Thibaut no vio las correcciones de la tercera. La pantalla que conecta el aviso es HU-06.4. |
| 9 | HU-06.4, HU-07.4, HU-07.5 | El consultor avisa; sale el correo; clasificación probada de punta a punta | ✅ Cerrado (pull request #10). Ronda 1 de revisión adversarial: 10 hallazgos, 1 alto; respuesta en `docs/revisiones/`. Thibaut no vio las correcciones: entran en la ronda del tramo 10 |
| 10 | H-4, H-6 | El video y las dos comprobaciones en local (D-145, D-147); la deuda del tramo 5 cerrada del todo | ✅ Cerrado (pull request #11). `H-6` hecho: la deuda de texto del tramo 5 y los conteos de D-142. `H-4`: el correo al buzón de prueba, comprobado en local; los 5 segundos, medidos sobre la toma del consultor (sección 0.4); el video, publicado el 09/12/2026 (sección 0.4). Revisión adversarial en dos rondas —la 1, 7 hallazgos con 1 alto; la 2, corta, 7 hallazgos con 3 altos—, todos corregidos; respuestas en `docs/revisiones/`. Las correcciones de la ronda 2 pasaron por la revisión interna y no por una ronda 3 |

**Suma:** 2 + 1 + 1 + 2 + 2 + 3 + 3 + 3 + 3 + 3 + 2 = 25. Tallas: 7 S y 18 M, unas 86 horas de construcción, sin contar la revisión de cada tramo (recorte v7, sección 5). En el plan completo `H-6` figura en el tramo 8 porque ese documento ordena por dependencias; aquí baja al 10 por decisión (D-119).

---

## 7. Pull Requests

**Cómo se trabaja desde el tramo 2** (D-90, `CLAUDE.md` sección 6):

1. Cada tramo se construye en su propia rama, que sale de `feature/entrega-1-JC`.
2. Al cerrar el tramo, una ronda de revisión adversarial con un modelo distinto al que escribió el código (D-28, D-74). La revisión y su respuesta se guardan en `docs/revisiones/<rama>-ronda<N>.md` y `docs/revisiones/<rama>-ronda<N>-respuesta.md`. Cada observación se cierra de una de tres formas, con su razón: se corrige, se acepta como riesgo o se descarta.
3. El pull request vuelve a `feature/entrega-1-JC` dentro del fork, con la integración continua en verde. La Dirección lo aprueba y lo une. *(El 30/11/2026 GitHub deshabilitó Actions en este repositorio y ese verde se tomó de la corrida local de los tres trabajos, con la dispensa D-120. D-137 la cerró el 01/12/2026: la integración continua volvió a correr y su verde es otra vez el que cuenta.)*
4. El mismo pull request pone al día este README y `prompts.md` (D-91).

**Hasta el tramo 1 no hubo pull requests de trabajo:** H-2 y H-1 se hicieron en commits directos a `feature/entrega-1-JC`. Lo dice D-90, que nació justo por eso.

Se documentarán aquí tres de los pull requests de la construcción, cada uno con cuántas observaciones tuvo su revisión y cómo se cerraron.

**Pull Request 1 — tramo 2, HU-03.1 (`tramo-2/hu-03.1-organizacion` → `feature/entrega-1-JC`)**

Qué trae: la tabla `organizacion` con su regla de separación restrictiva y forzada, apoyada en `es_mi_organizacion`, que hasta el tramo 3 responde siempre «no» (D-100); `sesion_abierta()`, que comprueba en la base que la sesión del pase sigue abierta; la validación 1 a 1 de la migración y la comprobación de estructura, que corren en la integración continua con la base levantada; y cuatro pruebas con su caso que pasa y su caso que se rechaza.

Revisión adversarial: cuatro rondas (las tres primeras con dos corridas unidas, la cuarta corta, con una), **37 observaciones distintas, ninguna crítica** (13, 10, 8 y 6). Cierre: **35 corregidas**, **1 corregida con un riesgo aceptado** por la Dirección (D-102: una consulta ya empezada conserva su respuesta de `sesion_abierta()`, acotada por el tiempo máximo de consulta) y **1 límite declarado** (el normalizador de una prueba no entiende comentarios anidados; daría un rojo de más, nunca un verde de más); ninguna descartada. Nacieron además D-101 (la puerta del tramo 8 pide qué dice H-4) y un control del agente para responder cada ronda. Lo que se aprendió: desde la ronda 2, casi todo lo que se encontró nació de las correcciones de la ronda anterior. Las revisiones y sus respuestas están en `docs/revisiones/tramo-2-hu-03.1-organizacion-ronda1-corrida1.md` y siguientes.

**Pull Request 2 — tramo 4, HU-01.2 y HU-06.1 (`tramo-4/hu-01.2-hu-06.1-sesion-aviso` → `feature/entrega-1-JC`)**

Qué trae: en el código, las reglas de la sesión en un solo lugar —entrar, cerrar y «sesión vigente», con sus tres condiciones comprobadas en cada petición— y el cliente oficial del servicio con las marcas de la cookie que pone el sistema; en la base, la migración que deja a cada persona leer su propio usuario y su propia organización, y el modelo del aviso: cliente con su zona horaria, asignación con horario, días laborables y vigencia, y el aviso de inicio, uno por asignación y día, que nadie edita ni quita. Con sus pruebas primero, en rojo, y la única prueba que pasa por el cliente oficial, que desde este tramo corre también en la integración continua.

Revisión adversarial: **una ronda con dos corridas unidas, 10 observaciones distintas (6 altas, 4 medias), ninguna crítica.** Cierre: **7 corregidas** y **3 corregidas con un límite declarado** (el cierre que el servicio no confirma, la prueba del cliente oficial que sigue necesitando la base levantada, y hasta dónde llega la inmutabilidad del aviso: el dueño de la tabla puede apagar el disparador antes de escribir); ninguna descartada. Dos de las observaciones eran criterio y no defecto, y las decidió la Dirección: nació **D-105** —si alguna entrada con contraseña del pase trae un momento que no se puede leer, la sesión vence— y la prueba con el cliente oficial pasó a la integración continua. Lo que se aprendió: ninguna observación de esta ronda nació de una corrección de otra —fue la primera y única—, pero las correcciones generaron **11 observaciones nuevas, 2 altas**, que cazaron el motor de la base y una revisión interna antes de pagar otra ronda; una de ellas era una premisa falsa sobre la biblioteca del servicio que habría llegado al cliente. La lección queda escrita: cuando una corrección depende de cómo se comporta una dependencia, se lee su código antes de declarar el límite. Las revisiones y la respuesta están en `docs/revisiones/tramo-4-hu-01.2-hu-06.1-sesion-aviso-ronda1-corrida1.md` y siguientes.

**Pull Request 3 — tramo 5, HU-01.3, HU-02.1 y HU-06.2 (`tramo-5/hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla` → `feature/entrega-1-JC`)**

Qué trae: la entrada y la salida del sistema con el desvío en dos capas —la cookie en el middleware y la sesión de verdad en el layout del grupo, para que una página nueva del área con sesión no pueda olvidarse de pedirla— y el entorno comprobado **una vez al arrancar**, de modo que no haya servicio a medias; en la base, la tabla `usuario_rol` con sus cinco reglas permisivas **solo de lectura** —«*Cambia: nadie*» se cumple por privilegio, no por regla— y dos disparadores que toman sus candados en el modo compatible con el que dejan las llaves foráneas de la propia escritura; y `lib/aviso/regla.ts`, el único lugar del código que decide el día en la zona del cliente, el inicio y el fin comprometidos, por qué no hay botón y si un aviso fue puntual o tardío, con las dos caras del cambio de hora. Con sus pruebas vistas fallar primero, incluida una que **demuestra con dos sesiones de verdad** el bloqueo cruzado de los candados.

Revisión adversarial: **una ronda con dos corridas unidas, 10 observaciones distintas, 9 ciertas contra el código o el motor y ninguna descartada.** Cierre: **8 corregidas**, 1 corregida para la tabla que este tramo crea y el resto declarado (**D-108**: la matriz de permisos exige las nueve celdas por tabla, y se amplían después de arreglar la comprobación que hoy da por bueno cualquier error) y 1 que era una ambigüedad de la especificación y la decidió la Dirección (**D-109**: los datos de arranque los escribe el rol de las migraciones). **Solo 1 de las 10 nació de nuestras correcciones** —la línea base del tramo 2 era 7 de 10, 8 de 8 y 6 de 6—, y esa una es de una familia que el control no vigilaba: código nuevo que deja sin efecto una corrección anterior. La Dirección cerró además **D-106** (el modelo de husos no se rediseña en esta entrega: el huso del cliente es regla, no presentación), **D-107** (cada asignación da un solo motivo, el suyo — el defecto estaba en el requisito y el código ya hacía lo correcto) y **D-110** (el radio del fallo de una fecha imposible se acepta y se cierra para esta entrega, con su límite escrito).

Antes de pedir el pull request se corrió además la **revisión interna** del control propio —un agente sin el contexto de la sesión, con las mismas instrucciones del revisor— y se corrió **cinco veces el mismo día**, porque también se aplica a las correcciones que ella misma produce. La primera volvió con **diez observaciones, tres altas, con todo lo nuestro en verde**; la peor: la corrección de la hora repetida arreglaba la zona del caso de prueba y dejaba el mismo defecto en las zonas a UTC+12 o más. De esas diez, la Dirección corrigió cuatro dentro del tramo y dejó las **seis restantes en un ticket propio** (`docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261128-v1.md`) que, por decisión suya, **no bloquea este pull request**. Desde el 29/11 ese ticket tiene una **v2** (`docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261129-v2.md`) que no toca los seis y les suma tres candidatos vistos al responder la ronda del tramo 6.

Lo que se aprendió: **el ancla de un límite declarado es la versión de la dependencia, no la fecha en que se miró.** La fecha dice *cuándo* se leyó, no *qué* se leyó —dos lecturas del mismo día pueden ser de código distinto si la dependencia se movió en medio—, mientras que la versión está fijada en el candado de dependencias y hace la afirmación comprobable. Y el caso que lo mostró aquí no fue una biblioteca: fue el lenguaje. **JavaScript no tiene un tipo fecha**, solo un instante, así que el día del calendario se compara como texto —orden, no diferencia— y la salida de fondo queda escrita para versiones futuras con su versión al lado: `Temporal.PlainDate`, que Node `v26.5.0` todavía no trae. Las revisiones y la respuesta están en `docs/revisiones/tramo-5-hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla-ronda1-corrida1.md` y siguientes.
