# Respuesta a la ronda 1 — rama `tramo-6/h-3-hu-02.2-hu-07.1-datos-de-arranque`

> Domingo 29/11/2026. Responde a
> `tramo-6-h-3-hu-02.2-hu-07.1-no-reportado-ronda1-corrida1.md` (8 hallazgos y 2 sospechas) y
> `tramo-6-h-3-hu-02.2-hu-07.1-no-reportado-ronda1-corrida2.md` (7 hallazgos y 1 sospecha). Unidos
> quedan **11 hallazgos distintos y 3 sospechas**: 4 salieron en las dos corridas, 4 solo en la
> primera y 3 solo en la segunda. **Seis son ALTO.** Material enviado: el encargo con los diez
> límites declarados, el diff `b20a62e..9cfd0b7`, y las especificaciones `no-reportados` y `acceso`.
> **Límite del material:** el registro de decisiones no entró, y las decisiones que el revisor
> necesitaba (D-62, D-108 a D-111) se le dieron dentro del encargo.
>
> **Ninguno de los dos atajos se tomó:** no se dio por cierto un hallazgo por venir en las dos
> corridas, ni se descartó por venir en una sola. De los dos hallazgos más serios de la ronda, **uno
> viene de una sola corrida** (el antiguo supervisor, c2-1) y **otro también** (la compuerta que
> impide cerrar sesión, c2-4).

## Resumen

| Cierre | Cuántos |
|---|---|
| Corregido en el código o en la base | 7 |
| Corregido en los documentos: la afirmación decía más de lo que el código sostiene | 4 |
| Sospechas: una **medida** y respondida (S1), una comprobada sin cambio (S2), una que es el hallazgo 1 (S3) | 3 |
| **Total** | **11 hallazgos + 3 sospechas** |

> ⚠️ **Esta respuesta pasó además por el paso 7 del control G6 —la revisión interna— y volvió con 13
> hallazgos sobre las propias correcciones, uno ALTO. Las trece se verificaron, resultaron ciertas y
> están corregidas; la sección «Paso 7» de más abajo las lista una por una con lo que se hizo.** Dos
> de ellas eran el mismo defecto que esta ronda estaba castigando, cometido al corregirlo: declarar
> un escenario cumplido citando media frase, y declarar un respaldo que el motor desmiente.

**Lo que de verdad estaba roto, y es lo que esta ronda pagó:** dos defectos funcionales —un antiguo
supervisor veía no reportados que D-62 le prohíbe, y un fallo de la base impedía cerrar la sesión—,
dos pruebas que no probaban lo que decían (P8 y P11) y una familia de limpiezas que fallaban en
silencio. Los otros seis eran afirmaciones nuestras que decían más de lo que el código sostiene, que
es el defecto que más se repite en este proyecto.

## Hallazgo por hallazgo

| # | Hallazgo (corrida-número) | Cierre | Qué se hizo y por qué |
|---|---|---|---|
| 1 | Un antiguo supervisor conserva acceso a los no reportados aunque ya solo tenga rol de consultor (c2-1, **ALTO**; c1 lo trajo como sospecha) | **Corregido** | **Cierto, y es el hallazgo más serio de la ronda.** La regla autorizaba por el vínculo (`a.supervisor_id = auth.uid()`) sin pedir el rol, y el candado de HU-02.1 solo impide quitar el rol *mientras* la asignación no haya terminado: al terminar se quita y el vínculo histórico queda. **Y la regla de `asignacion` no lo rescataba:** también autoriza por el vínculo (`auth.uid() IN (consultor_id, supervisor_id)`), sin pedir rol, así que el EXISTS pasaba igual — eso desmonta la razón por la que la corrida 1 no pudo afirmarlo. La regla ahora pide `public.tengo_rol('supervisor')` además del EXISTS. Casos **N26b** (asignaciones terminadas, rol quitado, solo consultor: no ve nada) y **P16b**, su control (asignaciones igual de terminadas y el rol intacto: sigue viendo a1 y a3), que es el que impide que N26b pase porque lo oculte el fin de la asignación. **Rojo primero:** con la condición del rol sustituida por `true`, N26b falla y devuelve justo las dos filas del defecto; P16b sigue verde |
| 2 | La nueva compuerta puede impedir cerrar sesión precisamente cuando falla la base (c2-4, **ALTO**) | **Corregido** | **Cierto.** `exigirPermiso` leía los roles siempre. Cerrar la sesión es de «cualquiera» rol, así que esa lectura no cambiaba ninguna respuesta — pero `misRoles` lanza si la base falla, y entonces el botón devolvía un error antes de llegar al cierre: la sesión seguía abierta justo cuando la base no responde, contra «El sistema DEBE permitir a la persona cerrar su sesión». Ahora los roles se leen **solo si `necesitaRoles(nombre)`**, que es la misma condición con la que `puede` los mira. La compuerta devuelve `roles: null` cuando no se leyeron, que **no es lo mismo que «ninguno»**: una lista vacía mentiría con la misma cara que un dato de verdad. Prueba nueva `tests/unit/compuerta.test.ts` (7 casos) y caso **P15** en `autorizacion.test.ts`, que comprueba operación por operación que las dos condiciones coinciden. De paso, una página del grupo con sesión deja de pagar esa consulta. **Rojo primero:** con la lectura forzada a hacerse siempre fallan N1, N2 y P2 de la prueba nueva; N2 es el fallo observable del hallazgo |
| 3 | Las pruebas no garantizan que solo existan las dos excepciones autorizadas (c1-3, **ALTO**) | **Corregido** | **Cierto.** `P11` pedía `length >= 2`, así que una **tercera** operación podía declararse con `excepcion: "la entrada"` y `porLaAutorizacion: false`, saltarse la compuerta y dejar la batería entera en verde: N11 la excluye por tener excepción y P6 solo mira que el nombre sea uno de los dos. Rompía «Hay dos excepciones y no hay más». Ahora existe `FUERA_DE_LA_AUTORIZACION`, la **lista enumerada** de las operaciones que no pasan por la compuerta, y P11 exige igualdad de conjuntos más que las dos excepciones estén nombradas. Enumerar en vez de contar es el mismo criterio de las nueve celdas por tabla. **Rojo primero:** con una tercera operación falsa en el catálogo, **solo** P11 falla y los otros 30 casos pasan — que es exactamente lo que el hallazgo decía |
| 4 | La prueba de la marca de notificado acepta una actualización que no modifique ninguna fila (c1-4, **ALTO**) | **Corregido** | **Cierto, y es «un cero sin su control» en una prueba propia:** justo la familia que este proyecto persigue. `P8` solo miraba el código de salida, y el disparador es `BEFORE UPDATE`, así que un `RETURN NULL` en la rama permitida cancela el cambio **sin error**. Ahora el caso cuenta las filas que el motor cambió de verdad, con `UPDATE ... RETURNING` dentro de un CTE, y exige «1 / 1» (una fila cambiada, una con marca). **Rojo primero:** con el mutante `RETURN NULL`, P8 da **«0 / 0»** y falla — y la P8 vieja habría seguido verde, porque el proceso sale con 0 |
| 5 | La falta de permiso no produce realmente una respuesta HTTP 403 ni garantiza el mensaje en español (c1-1 y c2-2, **ALTO**, en las dos) | **Corregido en los documentos; la consecuencia que describe no es alcanzable hoy** | **Cierto en lo técnico:** lanzar `ErrorSinPermiso` no hace que Next responda 403; `codigo` es el código que la decisión **lleva**, y convertirlo en el estado de la respuesta es HU-02.3, que el recorte v4 dejó fuera (HU-02.CA-11). La promesa «responde con mensaje en español y 403» estaba en `prompts.md` y en el título del caso N1, **no en el escenario**, que pide «ve el mensaje de falta de permiso y no se crea nada» — y lo segundo sí está garantizado, porque se corta antes del cambio. **Dos precisiones sobre el fallo visible que describe:** el camino **no se alcanza** en esta entrega (ninguna operación construida se rechaza por rol; la primera es registrar el aviso, en HU-06.3), así que el supervisor del ejemplo no obtiene hoy ni un 500 ni nada: la operación no existe. El límite está ahora escrito entero en `ErrorSinPermiso`, en `SIN_PERMISO`, en la especificación y en el título de N1, y dice quién tiene que cerrarlo |
| 6 | La batería puede omitir por completo acciones del servidor y dejarlas fuera de la autorización (c1-2 y c2-3, **ALTO**, en las dos) | **Corregido en parte; el resto era una mitigación mal dicha** | El límite de la forma —no ve una acción escrita como constante con función flecha— **ya estaba declarado**, y sigue. Lo que **no** estaba declarado es que el recorrido **solo mira `app/`**: eso se declara ahora, y además se vigila con el caso **N15**, que falla si aparece un módulo de acciones del servidor fuera de `app/` (hoy no hay ninguno). Y se corrige la frase que decía que «lo que cierra el hueco de verdad es la parte de celdas de HU-02.4»: **el revisor tiene razón en que no puede ser**, porque una operación que nadie descubre no genera ninguna celda. Lo que de verdad respalda ese hueco son **las reglas por rol de la base**, que cortan igual sin necesidad de descubrir la acción. **Rojo primero:** con la directiva de acción de servidor puesta al principio de un módulo de `lib/`, N15 falla y nombra el fichero |
| 7 | Los datos de arranque no son «todo literal» ni producen el mismo estado cada día (c1-5 y c2-5, en las dos) | **Corregido en los documentos** | **Cierto.** «Ni una fecha, ni una hora, ni un identificador se calculan» es falso en tres puntos, y ninguno es un dato de negocio: los instantes de las cuentas del servicio de autenticación salen de `now()`; el hash de la contraseña usa una sal aleatoria por definición de bcrypt, así que dos cargas dan hashes distintos (y las dos aceptan la misma contraseña); y la `vigente_desde` de los cuatro parámetros la pone el disparador de HU-07.1 con la fecha de hoy de la organización. De los **identificadores** sí era cierto. `seed.sql` dice ahora qué es literal y qué no, y por qué eso no rompe lo que importaba: lo reproducible es el **escenario** que las pruebas miran, no la base byte a byte |
| 8 | La prueba de zonas horarias tiene una afirmación falsa y una carrera alrededor de medianoche (c1-7 y c2-6, en las dos) | **Corregido en `prueba-no-reportado.py`; la misma familia queda declarada en otra prueba** | **Cierto en las dos, y la primera está medida.** «A cualquier hora, exactamente una de las dos está en una fecha distinta» es falsa: sobre los 1.440 minutos del día, en **1.380** difiere exactamente una y entre las **10:00 y las 10:59 UTC difieren las dos** (Kiritimati ya en el día siguiente, Niue todavía en el anterior). Lo que el caso necesita es «**al menos una**», cierto los 1.440 minutos. La carrera también era real: el esperado se calculaba en otra transacción que el INSERT, así que una medianoche en medio ponía P2 en rojo con el código correcto. Ahora el esperado se calcula **en la misma transacción**, de `now()`, el mismo instante que lee el disparador. **Paso 2 de G6:** la misma frase falsa estaba en `tests/base/prueba-usuario-rol.py`, que el hallazgo no nombra; corregida también. **Rojo primero:** con el esperado calculado un día atrás, las dos mitades de P2 fallan — la aserción sí es sensible a un esperado viejo, que es lo que producía la medianoche. **Y la primera versión de esta respuesta decía «corregido, las dos partes», que afirmaba más de lo hecho:** la revisión interna del paso 7 encontró la misma carrera **en el caso P6 del mismo fichero**, noventa líneas más abajo, y en `prueba-usuario-rol.py`. P6 está corregido —compara «la fecha es hoy» dentro de la transacción que la escribió, en vez de comparar contra una fecha leída fuera—, y de paso desapareció el `hoy` que las dos arrastraban: ninguna fecha de ese fichero sale ya de otra transacción. Lo de `prueba-usuario-rol.py` **no** se corrige en esta ronda: es preexistente del tramo 5, reestructurar P25 no es corrección mínima, y va al ticket de deuda como candidato 10 |
| 9 | `permisos.ts` no es un módulo puro como afirman los documentos (c1-6) | **Corregido en los documentos** | **Cierto.** `misRoles` vive en ese fichero y hace una lectura de la base por el cliente que se le pasa: es E/S con dependencia inyectada, y puede fallar por la base. La **decisión** sí es pura —no importa Next, no abre conexiones, todo lo que decide es función de sus argumentos—, y eso es lo que se quería decir. Corregido en el fichero, en `exigir.ts`, en la especificación, en el readme y con nota en `prompts.md`. No cambia ninguna decisión de permiso: cambia lo que afirmamos |
| 10 | La base acepta valores infinitos donde el contrato habla de fechas e instantes reales (c1-8) | **Corregido** | **Cierto, y comprobado en el motor:** `'infinity'::date` y `'infinity'::timestamptz` se aceptan. Con un `detectado_en` infinito el límite de 24 horas de HU-07.2 no se puede calcular y la fila no cae en ninguna clasificación temporal; con un `notificado_en` infinito la marca diría que el correo se aceptó en un instante que no existe. Cuatro CHECK nuevos con `pg_catalog.isfinite` (IMMUTABLE, comprobado en el motor) sobre `parametro.vigente_desde`, `no_reportado.fecha`, `no_reportado.detectado_en` y `no_reportado.notificado_en` (nula o finita). Es el control **F4**: el tipo no deja construir el valor imposible, en vez de descubrirlo tarde. **No se contradice con que `minutos_retraso` siga sin CHECK:** un retraso negativo es una regla de negocio y su dueño es HU-07.2; un infinito es un valor imposible del tipo. Casos **N6b, N6c, N10b, N10c, N10d** y su control **P6b**. **Rojo primero:** con los cuatro CHECK sustituidos por `CHECK (true)` fallan los cinco negativos **y además la validación 1 a 1** —dos capas—, y P6b sigue verde |
| 11 | Varias limpiezas nuevas pueden fallar en silencio y contaminar las pruebas siguientes (c2-7) | **Corregido, y es más amplio de lo que dice** | **Cierto, y coincide con una observación que esta misma sesión había anotado** sobre el caso I2 de la prueba de integración. El revisor nombra el borrado de `parametro`; revisando, **ninguna** limpieza de `prueba-sesion.py`, `prueba-usuario.py` ni `prueba-aviso-modelo.py` miraba su resultado, no solo la nueva. Ahora existe `limpiar()` en `scripts/base/base_local.py`: deja constancia con mensaje nuestro y `limpieza_incompleta()` pone la prueba en **rojo** al cerrar, distinguiendo «rojo por la limpieza» de «rojo por los casos». No lanza ni sale dentro del `finally`, porque cortar ahí taparía el resultado de los casos: **el fallo tiene radio, y el radio es la prueba**. **Rojo primero:** con una limpieza apuntando a una tabla que no existe, `prueba-sesion.py` sale con **código 1** nombrando las dos limpiezas que quedaron sin hacer —la de parámetros y, tras ella, la de organizaciones por la llave foránea—, y antes salía con «24 de 24» y código 0 |

## Las tres sospechas

| # | Sospecha | Cierre | Qué se hizo |
|---|---|---|---|
| S1 | **Atomicidad del seed:** muchos bloques `DO` sin un `BEGIN` exterior; un fallo intermedio dejaría una carga parcial y la siguiente ejecución abortaría (c1) | **Medida, y es atómica** | No se declaró de memoria: se **midió** (paso 8 del control G6). Con un fallo a propósito después del bloque 4 y `supabase db reset`, la herramienta manda el fichero como un lote («failed to send batch») y la base quedó con **0 organizaciones, 0 usuarios, 0 roles, 0 clientes, 0 parámetros y 0 cuentas**. **Ancla del límite: Supabase CLI 2.109.1**, la versión fijada en `ci.yml`, medido el 29/11/2026. Queda escrito en `seed.sql` con esa ancla: si la versión cambia, se vuelve a medir |
| S2 | **Aplicación automática del seed en `supabase start`:** los documentos lo presentan como construido, y el diff no contiene `config.toml` (c2) | **Comprobada; el límite declarado sigue en pie** | El revisor tenía razón en que el diff no lo muestra: `config.toml` ya trae `[db.seed] enabled = true` con `sql_paths = ["./seed.sql"]` **desde la revisión base** (`b20a62e`), no desde este tramo. Lo que sigue **sin medir** es si `supabase start` sobre un volumen nuevo los aplica, que es el límite 4 del ticket, y lo mide la corrida de integración continua de este pull request: el trabajo de la base levanta con `supabase start` y el paso de `prueba-datos-de-arranque.py` falla si no quedaron. No se cambia nada |
| S3 | **Acceso histórico de un antiguo supervisor** (c1) | **Es el hallazgo 1** | La corrida 1 no pudo afirmarlo porque le faltaba el cuerpo de la regla de `asignacion`. Leída, **el EXISTS no queda protegido**: esa regla también autoriza por el vínculo. Corregido como el hallazgo 1 |

## Cruce de las correcciones contra las reglas que tocan (paso 1 del control G6)

- **D-62 («el consultor no los ve, tampoco los suyos»):** la corrección 1 lo refuerza. Comprobado que no rompe lo contrario: N24, P12 a P15 y P16b siguen verdes, así que el supervisor con su rol y la dirección no pierden nada.
- **La lista cerrada de funciones con los privilegios de su dueño** (`supabase/comprobaciones/estructura.sql`): la corrección 1 escribe la condición en la propia regla y **no añade ninguna función**. Siguen **6**, confirmado por el paso 3 de la batería.
- **Las nueve celdas por tabla y D-108:** sin tocar. Las 18 celdas de las dos tablas nuevas siguen exigiendo `permission denied`, y la ampliación a las cinco tablas de los tramos 2 a 4 sigue siendo de HU-02.4.
- **«Cambia: nadie»:** los CHECK de finitud no dan permiso a nadie; solo acotan el dominio de lo que las identidades que ya escriben pueden escribir.
- **El costo declarado de la doble lectura de sesión:** la corrección 2 lo **reduce** —una página de «cualquiera» rol ya no lee los roles—, y la salida escrita (memorizar la lectura por petición, D-48) sigue en pie para la parte que queda.
- **Control F4:** las correcciones 8 y 10 son F4 aplicado dos veces, y una de ellas a una prueba nuestra, no al código que prueba.
- **Migración controlada:** los cuatro CHECK van dentro del `CREATE TABLE` de su bloque, que aborta si la tabla ya existe; la regla por rol sigue en su bloque recreable con su confirmación propia. Las dos tablas se crean en esta misma migración, que **no está subida ni desplegada**, así que se edita en el sitio y no hace falta una migración de arreglo.
- **Validación 1 a 1:** pasa de **28 a 32 filas** y la de `no_reportado_por_rol` compara la expresión nueva. Total del repositorio: **7 validaciones, 126 filas** (20 + 26 + 7 + 15 + 4 + 22 + 32), recontado y cuadrado con las 126 líneas que el corredor imprime.
- **Datos que no salen (D-95):** no se agregó ningún dato real. Las cuentas de prueba siguen en `example.com`.

## Paso 2 del control G6: el texto viejo, buscado en todo el repositorio

Buscado con `grep -rn --no-ignore-files --exclude-dir=node_modules` sobre doce frases. Lo que cazó,
además de los sitios que el hallazgo nombraba:

- **`tests/base/prueba-usuario-rol.py`** repetía la afirmación falsa de las zonas horarias
  («exactamente una»), y el hallazgo solo nombraba `prueba-no-reportado.py`. Corregido.
- **`readme.md`** decía «`permisos.ts` decide y es puro» y describía la regla del no reportado sin el
  rol. Corregido en las dos.
- **`openspec/specs/acceso/spec.md`:** la tabla de «Reglas por rol en la base», la nota de HU-02.2 y
  la nota de la matriz de permisos. Corregidas, con el párrafo de qué decía antes y por qué era
  falso.
- **La cabecera de la migración y la de la validación** describían la regla sin el rol. Corregidas.
- **`prompts.md`** es registro y **no se reescribe**: las tres entradas del tramo 6 (H-3, HU-02.2 y
  HU-07.1) llevan ahora una nota de corrección delante, con el hallazgo que la pidió, para que nadie
  lea la afirmación vieja sin la corrección.
- **Los dos informes de la ronda no se tocan:** son la evidencia de lo que el revisor dijo.

## Verificación de totales (hábito propio, no del revisor)

Recontar los totales publicados cazó dos desvíos que **ninguna corrida señaló**:

- **`tests/unit/autorizacion.test.ts` no tenía fila en la tabla de pruebas del readme**, aunque es la
  prueba central de HU-02.2. Agregada, con sus 31 casos.
- **`tests/unit/cierre-accion.test.ts` decía 4 casos y tiene 6.** Corregido.

Y se pusieron al día los que estas correcciones movieron: `prueba-no-reportado.py` **62 → 70**,
`prueba-scripts-base.py` **18 → 21**, `autorizacion.test.ts` **29 → 32**, la validación 1 a 1
**122 → 126 filas**, y la fila nueva de `tests/unit/compuerta.test.ts` (7 casos). Las unitarias pasan
de **200 a 210**, recontadas una por una (22 + 7 + 32 + 56 + 58 + 29 + 6).

## Rojo primero (paso 5 del control G6): ocho mutantes, los ocho muertos

| mutante | qué cambia | quién lo mata |
|---|---|---|
| m6 | la regla del no reportado sin `tengo_rol('supervisor')` | **N26b**, y P16b sigue verde |
| m7 | el disparador devuelve `NULL` en la rama permitida | **P8**, con «0 / 0» |
| m8 | los cuatro CHECK de finitud a `CHECK (true)` | N6b, N6c, N10b, N10c, N10d **y la validación 1 a 1**; P6b verde |
| m9 | el esperado de P2 calculado un día atrás | **P2 en sus dos mitades** |
| m10 | la compuerta lee los roles siempre | **N1, N2 y P2** de `compuerta.test.ts`; P1 verde |
| m11 | una tercera operación falsa declarada como excepción | **solo P11**; los otros 30 casos pasan |
| m12 | un módulo de acciones del servidor en `lib/` | **N15**, y nombra el fichero |
| m13 | una limpieza del `finally` apuntando a una tabla inexistente | **`prueba-sesion.py` sale con código 1**, nombrando las dos limpiezas que quedaron sin hacer |

Los mutantes no viven en el repositorio: se aplicaron y se revirtieron con la herramienta de
edición, y se pueden rehacer desde esta tabla. El estado corregido se respaldó antes de mutar nada,
en la carpeta de respaldos del espacio de trabajo, que es privado y queda fuera del repositorio.

## Paso 7 del control G6: la revisión interna, y lo que encontró

Un agente **sin el contexto de esta sesión** revisó solo los cambios de las correcciones, con las
mismas instrucciones que usa el revisor externo. **Encontró 13 cosas: 1 ALTA, 7 MEDIAS y 5 BAJAS**, y
las trece se verificaron contra el repositorio y el motor antes de aceptarlas. **Las trece eran
ciertas.** No las encontró Thibaut: las encontró este control, antes de pagar otra ronda.

**Las dos que más duelen, porque son el defecto que esta misma ronda estaba castigando:**

- **La corrección del 403 dejó en pie la otra mitad de la afirmación falsa.** Quité el «403» y dejé
  «y sin permiso, un error con el mensaje en español» como algo que la persona **ve** — y por el
  mismo motivo tampoco lo ve. Peor: **cité el escenario «operación no permitida» por su segunda
  mitad** («no se crea nada») y lo declaré cumplido, cuando pide además «ve el mensaje de falta de
  permiso». Ahora el escenario está declarado **NO CUMPLIDO**, con quién lo hace verdad (HU-02.3) y
  con el atenuante de que el camino no se alcanza en esta entrega. El readme repetía la frase y el
  paso 2 no la había cazado.
- **El respaldo que declaré para el hueco del descubrimiento no es una propiedad del sistema.**
  Escribí que «ninguna acción del servidor puede escribir lo que la regla prohíbe». Medido en el
  motor: `service_role` lleva **`rolbypassrls = true`**, así que frente a la credencial del sistema
  las reglas de fila no respaldan nada. Corregido con su alcance exacto: respaldan cuando la acción
  actúa con la sesión de la persona, que es como actúan todas las construidas.

**Las demás, en una línea cada una:**

| # | Qué encontró | Cierre |
|---|---|---|
| M1 | La cabecera de `exigir.ts` decía «no se puede probar sin levantar la aplicación», y lo desmentía `compuerta.test.ts`, creado por esta misma ronda | **Corregido** |
| M2 | La carrera de medianoche seguía abierta en **P6 del mismo fichero**, y en `prueba-usuario-rol.py` | **P6 corregido**; el otro al ticket de deuda (candidato 10) |
| M3 | Dos comentarios citaban «el caso P13», que es otro: el real es P15 | **Corregido** |
| M4 | **P15 era tautológica:** comparaba `necesitaRoles` con la expresión que *es* su implementación, y no fijaba la propiedad que la compuerta usa | **Corregido con P16**, un control de comportamiento: para toda operación que no necesita roles, `puede` responde lo mismo con la lista vacía que con cualquier conjunto |
| M5 | `quitar_cuenta` avisaba sin poner nada en rojo, y `prueba-acceso-organizacion.py` creaba **dos cuentas por corrida y nunca las quitaba**. Medido: `auth.users` con 8 filas, las dos huérfanas con la marca de tiempo de **mi propia corrida** de la batería | **Corregido las dos mitades**, y verificado: la corrida de después no dejó ninguna |
| M6 | `limpiar()` y `limpieza_incompleta()` entraron con un solo mutante manual, sin positivo ni negativo automáticos — contra la regla propia | **Corregido**: casos P6, N14 y el control P7 en `prueba-scripts-base.py`, que pasa de 18 a 21 |
| M7 | El respaldo de las reglas de la base, medido arriba | **Corregido** |
| B1 | El párrafo «COSTO DECLARADO» seguía cobrando la lectura de roles que la corrección quitó | **Corregido** |
| B2 | P6b se declaraba control de N10d y no puede serlo: inserta con la marca nula. El control real es P8 | **Corregido** |
| B3 | N15 saltaba **cualquier** carpeta llamada `app` a cualquier profundidad, así que un módulo dentro de una carpeta `app` anidada en `lib` no lo veía ninguno de los dos recorridos | **Corregido**: salta solo la `app` de la raíz |
| B4 | P11 ya no contaba, pero tampoco acotaba: una operación más con su nombre **añadido a la lista** pasaba los 31 casos | **Corregido**: ahora se afirma qué operaciones son exactamente cada excepción |
| B5 | El conteo de referencias publicado (3135) no reproducía | **Corregido** con el medido |

**Rojo primero también para estas correcciones: tres mutantes más, los tres muertos.**

| mutante | qué cambia | quién lo mata |
|---|---|---|
| m14 | `puede` mira los roles en una operación de «cualquiera» rol | **P16** — y **P15 se queda verde**, que es justo el punto de la revisión |
| m15 | `limpiar()` no deja constancia del fallo | **N14** y su control **P7** |
| m16 | una tercera operación declarada excepción **y añadida a la lista** | **P11** |

**Un límite de este paso, dicho porque toca:** la corrección B3 no tiene mutante. Probarla pediría
crear una carpeta `app` anidada con un módulo dentro, y quitarla después es un borrado que el gate
bloquea y que corre la Dirección; el cambio es de una línea y se lee. El mutante m12 sigue matando el
caso de `lib/` en la raíz.

## Qué queda fuera de esta ronda, y adónde va (paso 4: corrección mínima)

Tres cosas se vieron al corregir y **no entran** en esta ronda, porque ningún hallazgo las pide.
Quedan escritas como candidatos 7, 8 y 9 de
`docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261129-v2.md`, que versiona la v1 del 28/11
sin tocar sus seis hallazgos. *(El candidato 10 de ese ticket —el `psql_ok` del `finally` de
`prueba-acceso-organizacion.py`— se anotó y se corrigió en la misma sesión, porque al tapar la fuga
de cuentas había que tocar ese mismo bloque.)*

1. **La misma forma del hallazgo 1 existe en `asignacion` y en `aviso_inicio`:** `asignacion_por_rol`
   y `puedo_ver_asignacion` autorizan por el vínculo sin pedir rol. Para `asignacion` la semántica
   puede ser la querida —el consultor sí ve la suya—, pero hay que decidirlo, no suponerlo. Va al
   ticket de deuda.
2. **La limpieza de `tests/integration/sesion.test.ts`** es una sola sentencia que se detiene en el
   primer error, así que un fallo a mitad deja el resto sin hacer. Es el candidato que esta sesión ya
   había anotado por el caso I2. Va al ticket de deuda.
3. **La carrera de medianoche de P25 en `tests/base/prueba-usuario-rol.py`.** Es la misma familia del
   hallazgo 8, pero es **preexistente del tramo 5** y reestructurar ese caso no es corrección mínima:
   la elección de zona decide cuál sentencia se manda. Va como candidato 9.

## Lo que cambia de comportamiento, para que la Dirección lo revise

1. **Un supervisor al que se le quita el rol deja de ver los no reportados de las asignaciones que
   supervisó.** Es lo que D-62 pide, y antes no se cumplía.
2. **La compuerta ya no lee los roles en las operaciones de «cualquiera» rol.** Cerrar la sesión y
   ver el inicio dejan de depender de esa consulta, y de su modo de falla.
3. **La base rechaza fechas e instantes infinitos** en las dos tablas nuevas.
4. **Una limpieza de prueba que falle pone su paso en rojo**, aunque todos sus casos hayan pasado.
   La integración continua lo verá como un fallo del paso, que es lo correcto: la base quedó sucia.

## Estado de las comprobaciones, corridas después del último cambio

`pnpm lint` y `pnpm typecheck` sin hallazgos · `pnpm test` **210 en verde**, 7 saltadas ·
`pnpm build` **4 rutas** · los **7 casos de integración** con la base local · referencias: **0
rotas** con inmutabilidad frente a `origin/feature/entrega-1-JC` · **batería de base
completa, 19 pasos, 0 rojos** desde base reseteada, con **7 validaciones y 126 filas** y la
estructura sin fallas (8 tablas, 6 funciones con privilegios del dueño, las mismas de antes).

**Y el estado en que la batería deja la base, contado del dato y no supuesto** —incluidas las
cuentas, que es lo que se escapó la primera vez—: **2 organizaciones** (las de arranque), **4
parámetros**, **0 no reportados**, **6 cuentas** en el servicio de autenticación y **0 cuentas de
prueba sueltas**. Antes de corregir la fuga quedaban 8 cuentas, con 2 huérfanas de la propia corrida
que se había reportado como «19 pasos, 0 rojos».

*Aquí no se publica el TOTAL de referencias, a propósito, y es una corrección de la revisión interna
del paso 7: la primera versión publicaba **3135**, de una corrida anterior, y no reproducía. El
número es **autorreferencial** —este fichero está en el índice, así que escribirlo lo cambia—, y
publicarlo garantiza que esté viejo. Lo que importa es el cero, que es lo que el propio script dice:
«el total depende de la base que se le pasa».*
