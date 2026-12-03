# Recorte para la entrega del 09/12/2026

> Versión 7 · jueves 03/12/2026. Fecha verificada con `date`. Decisiones D-73, D-74 y D-75 de la
> Dirección; esta versión aplica **D-145** y **D-147**, y anota en `H-6` el alcance que le dio
> **D-142**.
> **Qué cambió frente a la versión 6, y son tres cosas.**
> **(1) `H-4` deja de ser un despliegue (D-145):** la entrega se demuestra con un video de 2 a 3
> minutos y la base local. Conserva dos comprobaciones, **hechas en local y dichas así** (D-147): que
> avisar tome menos de 5 segundos y que un correo de ejemplo llegue al buzón de prueba. Las que
> exigen el servicio gestionado quedan como riesgo aceptado; la sección 3 las nombra una por una.
> **(2) `H-6` gana lo de D-142:** los conteos «24» y «72» de la matriz de permisos.
> **(3) Se ponen al día los textos que daban el despliegue por hecho:** «Qué queda funcionando», la
> fila de HU-07.8 y la del tramo 10.
> **Los tickets v6 no se reescriben:** su ficha de `H-4` sigue describiendo el despliegue con ocho
> comprobaciones, y en ese punto mandan D-145, D-147 y este documento.
> **Totales: sin cambio.** 25 tickets, 7 S y 18 M, 86 horas, once tramos. `H-4` conserva la talla M de
> la versión 6: no se volvió a estimar. El cruce criterio por criterio tampoco cambia, porque entran
> los mismos 25 tickets: HU-06.CA-14 sigue en parte, ahora por observación en local.
>
> Versión 6 · lunes 30/11/2026. Fecha verificada con `date`. Decisiones D-73, D-74 y D-75 de la
> Dirección; esta versión aplica **D-118** y **D-119**.
> **Qué cambió frente a la versión 5, y son cuatro cosas.**
> **(1) `H-5` se parte en dos (D-119):** `H-5` sube al **tramo 8** con lo que es red de pruebas
> —el hallazgo 5 del tramo 5, la prueba de concurrencia, y el candidato 8, la limpieza de las
> suites de integración— y `H-6` queda en el **tramo 10**, con H-4, con los hallazgos 6, 7, 9 y 10
> y el candidato 9, que son un número y cuatro textos. El motivo es lo que cada parte protege: la
> red se usa para probar los tramos 8 y 9, los textos no protegen nada de lo que viene.
> **(2) HU-06.3 absorbe D-118:** en `asignacion_por_rol` y en `public.puedo_ver_asignacion(uuid)` el
> rol se exige además del vínculo, así que un antiguo supervisor sin el rol deja de ver las
> asignaciones que supervisó y sus avisos. Va dentro de HU-06.3 y no en `H-5`, para que dos
> tickets del tramo 8 no dependan uno del otro.
> **(3) La fila de HU-07.7 dice ahora qué se difiere de verdad:** los escenarios de punta a punta
> del reintento, no sus pruebas de regla.
> **(4) Se corrige el texto que la v5 dejó viejo:** decía que el plan completo «sigue en su versión
> 4» y que su versión 5 «está pendiente» —se escribió el 30/11—, que las dependencias están
> calculadas sobre la versión 4, y que el cruce criterio por criterio «se hace» en los tickets v5,
> cuando ya se hizo y dio 28 completos, 24 en parte, 19 fuera y 4 en espera sobre 75.
> **Totales: 24 → 25 tickets en la entrega · 6 S y 18 M → 7 S y 18 M · 84 → 86 horas · once tramos
> sin cambio.**
>
> Versión 5 · domingo 29/11/2026. Decisiones D-73, D-74 y D-75 de la Dirección; esta versión
> aplica además **D-108** y le da número al ticket de deuda de la revisión interna del tramo 5.
> **Qué cambió frente a la versión 4:** HU-02.4 exige **las nueve celdas por tabla** —tres
> operaciones × tres roles—, no una muestra, y el rechazo se exige como `permission denied`, no
> como cualquier error · las 45 celdas de las otras cinco tablas se amplían **después** de
> corregido el hallazgo 4 del ticket de deuda, nunca antes (D-108) · ese ticket de deuda toma el
> número **H-5** y entra en el tramo 10 · **23 → 24 tickets en la entrega**, tallas 5 S y 18 M →
> 6 S y 18 M, once tramos sin cambio.
> Versión 4 · jueves 19/11/2026. Decisiones D-73, D-74 y D-75 de la Dirección.
> **Qué cambió frente a la versión 3** (tercera ronda de revisión de la especificación inicial):
> H-4 falla si la cookie de sesión llega sin la marca de conexión cifrada, en vez de solo anotarla
> · la petición de aviso nombra también el día, para que un reintento después de la medianoche no
> registre el día siguiente · lo diferido del aviso posterior es solo su prueba de punta a punta;
> la regla entra · el correo que no salió se reintenta dentro de las 24 horas, no para siempre.
> Tickets, tallas y tramos no cambian.
> **Qué cambió frente a la versión 2** (hallazgos 2 y 5 de la segunda ronda de revisión de la
> especificación inicial): la petición de aviso nombra la asignación que la pantalla ofreció, para
> que un reintento no registre la siguiente · H-4 anota además las marcas de la cookie de sesión.
> **Qué cambió frente a la versión 1** (hallazgos 4, 5, 6 y 13 de la primera ronda de revisión de
> la especificación inicial): el correo que no salió sí se vuelve a intentar, por la regla misma
> del correo; lo que se difiere son la suplencia y los escenarios de punta a punta · HU-07.CA-15
> queda en parte · H-4 repite contra el servicio gestionado tres pruebas del servicio de
> autenticación · el aviso lo escribe el sistema, no la sesión del consultor. Tickets, tallas y
> tramos no cambian.
> Parte de `Tickets-MVP-Controlador-de-Tiempo-20261130-v6.md`, que es **el plan completo**: este
> documento dice qué parte de él se construye para la entrega del curso.
> **El plan completo está en su versión 6, escrita el mismo día que la versión 6 de este recorte.** Su versión 5 —la que
> absorbió H-4 y H-5 y cruzó los criterios contra el recorte, como pedía D-99 junto con el PRD v9
> antes del tramo 8— se escribió el **30/11/2026**, dos días antes de su plazo del miércoles
> 02/12/2026, y la 6 aplica sobre ella D-118 y D-119. **El cruce criterio por criterio ya está
> hecho y da 28 completos, 24 en parte, 19 fuera y 4 en espera, sobre 75**; lo recalcula y lo
> compara `verificar-cruce-recorte.py`, que sale con código 1 si el documento difiere.
> *Corrección de la v6: hasta la v5 este párrafo decía que el plan completo «sigue en su versión 4»
> y que su versión 5 «está pendiente». Las dos cosas dejaron de ser ciertas el 30/11 y el texto no
> se movió: es el paso 2 del control G6, que no se corrió sobre este documento al escribir los
> tickets v5.*
> Documento anonimizado.

**Totales:** 30 tickets en el plan completo · 22 entran · 8 se difieren · 3 tickets nuevos: el de
la demostración (**H-4**, que hasta la v6 era el despliegue) y los dos en que D-119 partió la deuda de la revisión interna del tramo 5
(**H-5** y **H-6**) · **25 tickets en la entrega** · tallas: 7 S y 18 M · 11 tramos (0 a 10).

**Qué queda funcionando:** una persona entra con su cuenta en la versión web, desde el navegador
de su celular o de su computadora; el consultor avisa su inicio con un toque; al vencer el margen
el sistema genera el reporte de no reportados y le envía un correo a cada supervisor con los suyos;
todo separado por organización y por rol. **No queda desplegado** (D-145): se demuestra con un video
y la base local.

## 1. Lo que entra

| Historia | Tickets que entran | Cuántos |
|---|---|---|
| Habilitación | H-1, H-2, H-3, **H-4 (nuevo)**, **H-5 (nuevo)** y **H-6 (nuevo)** | 6 |
| HU-01 · Entrar | HU-01.1, HU-01.2, HU-01.3, HU-01.6 | 4 |
| HU-02 · Roles | HU-02.1, HU-02.2, HU-02.4 | 3 |
| HU-03 · Separación | HU-03.1, HU-03.2, HU-03.3 | 3 |
| HU-06 · Aviso | HU-06.1, HU-06.2, HU-06.3, HU-06.4 | 4 |
| HU-07 · Reporte | HU-07.1, HU-07.2, HU-07.3, HU-07.4, HU-07.5 | 5 |
| **Total** | | **25** |

**Suma:** 6 + 4 + 3 + 3 + 4 + 5 = 25.

## 2. Lo que se difiere

Diferido no es descartado: los ocho siguen en el plan completo con su número.

| Ticket | Qué era | Qué pasa mientras tanto |
|---|---|---|
| HU-01.4 | Enlace de contraseña | Las cuentas nacen con los datos de arranque (H-3), con contraseña ya fijada |
| HU-01.5 | Pantallas de contraseña y de «olvidé mi contraseña» | No hay recuperación: la contraseña la repone quien administra los datos de arranque |
| HU-02.3 | Pantalla de inicio según rol | El consultor llega a su pantalla de aviso; quien no tiene asignación ve un mensaje simple |
| HU-07.6 | Bordes de la clasificación: dos asignaciones el mismo día, consultor desactivado, aviso posterior, concurrencia | Los datos de demostración no traen esos casos. Del aviso posterior se difiere solo la prueba de punta a punta: la regla la garantiza la base y se prueba en HU-06.3 y HU-07.1 |
| HU-07.7 | Suplencia de la dirección y reintento del correo | No hay suplencia. El correo que no salió entra en el de la ejecución siguiente, porque el correo lleva lo que está sin notificar de las últimas 24 horas (regla de HU-07.4). **Lo que se difiere del reintento son sus escenarios de punta a punta, no sus pruebas de regla:** la regla del reintento la garantiza la ventana de 24 horas de HU-07.4 y se prueba ahí. Queda a la vista en el registro de la ejecución |
| HU-07.8 | Escenarios de punta a punta del correo | Que un correo de ejemplo llega se comprueba en local, contra el buzón de prueba (H-4, D-147). La entrega por un proveedor real queda sin comprobar |
| HU-10.1 | Consulta por fecha | El supervisor se entera por el correo; no hay consulta en pantalla |
| HU-10.2 | Pantalla de consulta | Igual |

## 3. Lo que se ajusta en los tickets que entran

| Ticket | Ajuste | Por qué |
|---|---|---|
| HU-01.2 | Deja fuera el cierre de las demás sesiones al fijar una contraseña (HU-01.CA-11). La duración de la sesión la controla el sistema (D-69) | Sin HU-01.4 no hay forma de fijar una contraseña |
| **HU-02.4 (D-108)** | La matriz exige **las nueve celdas por tabla** —tres operaciones × tres roles—, no una muestra, con un caso permitido y uno rechazado por celda, y **el rechazo se exige como `permission denied`**, no como cualquier error. **Condición de orden:** las 45 celdas de las cinco tablas que hoy llevan muestra se amplían **después** de corregido el hallazgo 4, nunca antes; y ese hallazgo vive **dentro de este mismo ticket** desde D-108, así que la condición se cumple sin depender de ningún otro. *Corrección de la v6: hasta la v5 esta frase decía «el hallazgo 4 del ticket de deuda (H-5)», que dejó de ser cierto en la misma versión que lo escribió — D-108 ya se lo había llevado de la ficha a este ticket.* El conjunto esperado de N30 se construye desde la lista literal de la especificación, no del diccionario que genera los casos | Mientras `rechaza()` dé por bueno cualquier error, cada celda nueva es un verde falso: medido por mutación el 28/11, quitando una operación **N30 pasa en verde imprimiendo «6 de 9 celdas»**. No hace falta ticket nuevo: HU-02.4 ya es dueña de la matriz y D-108 solo fija su exigencia |
| HU-06.3 | El aviso lo escribe en la base el sistema, después de aplicar la regla; la petición no dice de quién es, y la asignación y el día que nombra solo se registran si son la que toca y el día en curso | Con la sesión del consultor escribiendo directo, la hora y la asignación se podían falsear |
| **HU-06.3 (D-118)** | Además, **recrea `asignacion_por_rol` y `public.puedo_ver_asignacion(uuid)` exigiendo el ROL además del vínculo**: la dirección sigue viendo las de su organización, el consultor las suyas mientras tenga el rol consultor y el supervisor las que supervisa mientras tenga el rol supervisor. Pide un caso permitido y uno rechazado **por cada lado del vínculo**, al modo de N26b y P16b del tramo 6, con su comprobación de control: quitado el rol, el caso se pone rojo. La migración de HU-02.4 ya está unida y no se edita, así que las dos reglas se recrean en una migración nueva | Hoy las dos condiciones son `auth.uid() IN (consultor_id, supervisor_id)` sin pedir rol, y el candado de HU-02.1 solo impide quitar el rol **mientras la asignación no haya terminado**: al terminar, el rol se quita y el vínculo histórico queda, así que un antiguo supervisor seguiría viendo lo que supervisó. Es la forma que la ronda 1 del tramo 6 ya corrigió en `no_reportado_por_rol`; dejarla en pie aquí sería tener dos criterios sobre el mismo dato. Entra en este ticket, y no en `H-5`, porque es quien necesita la regla endurecida para construir contra ella: mismo criterio que D-108 dentro de HU-02.4 |
| HU-07.4 | Entrega el correo al servicio sin suplencia. Lleva lo que esté sin notificar de las últimas 24 horas, así que lo que no salió entra en la ejecución siguiente | La suplencia era de HU-07.7 |
| HU-07.5 | Ya no depende de HU-07.6. Deja fuera la prueba de punta a punta del aviso posterior y la de concurrencia (HU-07.CA-20); la regla del aviso posterior se prueba en HU-06.3 y HU-07.1 | Eran de HU-07.6 |
| **H-4 (nuevo; D-145 y D-147)** | **La demostración de la entrega:** un video de 2 a 3 minutos sobre la base local, y dos comprobaciones **hechas en local y dichas así**: avisar toma menos de 5 segundos desde que el consultor abre la aplicación, con sesión vigente (H-4.2, HU-06.CA-14) · un correo de ejemplo llega al buzón de prueba (H-4.1). **Lo que no prueban:** el tiempo en local no mide la red ni el servicio gestionado, y el buzón de prueba no prueba la entrega por un proveedor real. Tipo Test, talla M. Depende de HU-06.4, HU-07.4 y HU-07.5. Origen: T-11 del README v2 | El curso acepta una URL, un video o el acceso al repositorio con credenciales: el despliegue es opcional. *Hasta la v6 esta fila era el despliegue de la aplicación y de la base* |
| **H-5 (nuevo, D-119)** | La parte de la deuda del tramo 5 que es **red de pruebas**: el hallazgo **5** —`tests/base/prueba-candados-concurrencia.py`, donde `bloqueadas()` cuenta los candados de todo el clúster y `manda()` no lee nada, así que da verde por casualidad y rojo por lentitud— y el candidato **8** —la limpieza de `tests/integration/sesion.test.ts`, que es una sola sentencia y deja el resto sin hacer si falla a mitad—. Ficha: `docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261130-v3.md`. Tipo Test, talla S. Depende de HU-02.4, cumplida en el tramo 7. **No lleva D-118**, para que dos tickets del tramo 8 no dependan uno del otro | Es la red con la que se prueban los tramos 8 y 9: mientras una limpieza falle en silencio y un contador mida el clúster entero, un rojo de esos tramos no dirá si es del código o de la prueba. Medido: lanzando una espera de candado ajena, la prueba cae a 2 de 3 con P1 en rojo |
| **H-6 (nuevo, D-119)** | La parte que es **texto y un número**: los hallazgos **6** (la especificación dice 62 casos y son 74), **7** (`scripts/referencias.txt` afirma «desde el tramo 5» y es falso), **9** (el comentario del SQL explica el mecanismo por un orden que PostgreSQL no garantiza, cuando lo que lo hace correcto es que `FALSE AND …` es `FALSE`) y **10** (el JSDoc de `cerrar` quedó colgado del tipo nuevo), más el candidato **9**, la carrera de medianoche de P25. **Y lo de D-142:** el número que imprime P4 de `tests/base/prueba-matriz-permisos.py` se calcula de las tablas y las operaciones, y se ponen al día los textos vivos que dicen «24» o «72». Misma ficha, salvo lo de D-142, que vive en el registro de decisiones. Tipo Bug, talla S. Depende de HU-02.4 | Ninguno protege nada de lo que viene, así que adelantarlos cargaría el tramo 8 sin comprar nada. Dos de ellos —el hallazgo 6 y el candidato 9— caen además en el fichero que HU-02.4 modifica, así que corregirlos antes sería corregirlos dos veces |

**Lo que `H-4` ya no comprueba, una por una (D-145).** Es riesgo aceptado en esta entrega, y se hace
antes de que el producto opere con datos reales (D-48). Los números son los de la sección 2 de los
tickets v6:

| Qué queda sin comprobar | De dónde venía |
|---|---|
| Las pruebas P1, P2 y P5 de HU-01.6 contra el servicio gestionado | H-4.3 |
| La cookie de sesión con la marca de conexión cifrada | H-4.4 |
| Los once casos de `sesion_abierta()` contra el servicio gestionado | H-4.5 (D-101) |
| El límite de intentos de entrada y qué dirección ve el servicio | H-4.6 (D-72) |
| Que las cuentas de los datos de arranque no viajen tal cual | H-4.7 |
| Los orígenes que acepta la aplicación (CORS) | H-4.8 |
| Que el disparador programado del servicio gestionado llame a la ejecución recurrente | HU-07.3 |
| El desfase de relojes que espera D-139 | `openspec/specs/aviso-inicio/spec.md` |
| Los casos N9, P13, P3 y P10 de `tests/base/prueba-usuario.py` por la API del servicio gestionado | `openspec/specs/acceso/spec.md`. D-145 no los nombra; caen en su regla, porque exigen el servicio gestionado |

**Total: 9.** La última no está en la lista de D-145, y se dice aquí para que no se pierda.

**Criterios que este recorte deja sin comprobar.** Además de los que el plan completo ya tenía en
parte o en espera: HU-01.CA-8 a CA-11 (enlace y cierre de sesiones), HU-02.CA-11 (inicio según
rol), HU-07.CA-12, CA-16, CA-18, CA-19 y CA-20 (bordes y suplencia) y los nueve de HU-10. **En
parte:** HU-07.CA-10 (entra la regla, no los escenarios de punta a punta) y HU-07.CA-15 (el
reporte queda generado dentro del plazo; consultarlo en pantalla espera a HU-10). **El cruce criterio por criterio ya está hecho**, en la versión 5 de los tickets y mantenido en la 6: **28 completos · 24 en parte · 19 fuera · 4 en espera, sobre 75**. Dos cosas que destapó: dos criterios quedan fuera por un **ajuste** de un ticket que sí entra (HU-01.CA-11 y HU-07.CA-20), no por uno diferido, de modo que mirar solo qué tickets entran los contaría como cubiertos; y **HU-02 queda con un solo criterio completo de doce**.

## 4. Orden: once tramos

Dentro de un tramo, ningún ticket depende de otro del mismo tramo. Calculado sobre las
dependencias de la **versión 6** del plan completo, con los ajustes de la sección 3. *Corrección de
la v6: hasta la v5 decía «de la versión 4», que era cierto mientras el plan completo no pasara de
ahí.*

**La invariante, comprobada para el tramo 8, que es el que tocó la versión 6** (la 7 no mueve ningún
ticket de tramo ni cambia una dependencia)**.** Sus tres tickets no
dependen entre sí: HU-06.3 depende de HU-06.2, HU-02.2 y HU-02.4; HU-07.3, de HU-07.1 y HU-07.2;
`H-5`, de HU-02.4 — todas de tramos anteriores. **Por eso D-118 va dentro de HU-06.3 y no en
`H-5`:** si estuviera en `H-5`, HU-06.3 tendría que construirse contra una regla de lectura que
otro ticket de su mismo tramo está cambiando, y la invariante se rompería.

| Tramo | Tickets | Cuántos | Qué queda funcionando |
|---|---|---|---|
| 0 | H-2, HU-01.6 | 2 | Integración continua en verde; el servicio de autenticación probado |
| 1 | H-1 | 1 | Especificación inicial refutada y aprobada |
| 2 | HU-03.1 | 1 | Organizaciones en la base y comprobación de estructura |
| 3 | HU-01.1, HU-03.2 | 2 | Usuarios; filtro por organización en el código |
| 4 | HU-01.2, HU-06.1 | 2 | Sesión; modelo del aviso |
| 5 | HU-01.3, HU-02.1, HU-06.2 | 3 | Se puede entrar; roles en la base; regla del aviso |
| 6 | H-3, HU-02.2, HU-07.1 | 3 | Datos de prueba; autorización; modelo del no reportado |
| 7 | HU-02.4, HU-03.3, HU-07.2 | 3 | Permisos y separación probados; núcleo del reporte |
| 8 | HU-06.3, HU-07.3, **H-5** | 3 | El aviso se registra —y solo lo ve quien conserva su rol (D-118)— y el reporte se genera; la red de pruebas de concurrencia y de limpieza, arreglada |
| 9 | HU-06.4, HU-07.4, HU-07.5 | 3 | El consultor avisa; sale el correo; clasificación probada de punta a punta |
| 10 | H-4, **H-6** | 2 | El video y las dos comprobaciones en local (D-145, D-147); la deuda del tramo 5 cerrada del todo |

**Suma:** 2 + 1 + 1 + 2 + 2 + 3 + 3 + 3 + 3 + 3 + 2 = 25.

## 5. Cuánto trabajo es

Con la escala del README (S ≈ 2 horas, M ≈ 4 horas): 7 × 2 + 18 × 4 = **86 horas de construir**.
No incluye la ronda de revisión de cada tramo, ni corregir lo que salga, ni actualizar el README
y `prompts.md`. La escala ya se quedó corta una vez. La Dirección asumió ese riesgo (D-73).

## 6. Cómo se revisa (dispensa D-74)

Una ronda del revisor adversarial al cerrar cada tramo, no una por ticket. Cada observación se
cierra —corregida, aceptada como riesgo o descartada— antes de abrir el tramo siguiente. Rige del
18/11/2026 al 09/12/2026.

## 7. Calendario

Meta interna: sábado 05/12/2026 (D-75). El día a día está en `../Seguimiento-diario.md`.
