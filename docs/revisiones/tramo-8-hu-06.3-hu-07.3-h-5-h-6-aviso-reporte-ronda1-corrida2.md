# Revisión adversarial

- Fecha: 2026-12-01 14:02 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda1/encargo-thibaut-tramo8-ronda1-20261201-v1.md` · huella `6e5057a9d873` · 11794 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda1/diff-tramo8-pruebas-cbbcada.diff` · huella `51a42dbdae15` · 196964 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/no-reportados/spec.md` · huella `fe2fc9797b63` · 42974 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/aviso-inicio/spec.md` · huella `89569efacdfb` · 62049 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. CRÍTICO — El residuo de `SELECT` sobre `no_reportado` contradice D-126 y no está acotado a la marca de notificación

**Qué está mal:** La credencial del sistema conserva capacidad de lectura directa sobre una tabla con datos de todas las organizaciones, aunque D-126 prohíbe expresamente las lecturas de tablas.

**Evidencia:**
- `encargo-thibaut-tramo8-ronda1-20261201-v1.md`, D-126: «**toda lectura** de la ejecución recurrente pasa por una operación de la base; la credencial del sistema **NO recibe lectura de tablas**».
- Mismo archivo, §4.2: «conserva el `SELECT` de `public.no_reportado`».
- `no-reportados/spec.md`, “Residuo declarado de D-126”: confirma ese `SELECT`.
- `no-reportados/spec.md`, tabla `no_reportado`: contiene `asignacion_id`, `fecha`, `detectado_en`, `minutos_retraso` y `notificado_en`.
- `prueba-lecturas-de-la-ejecucion.py`, N14–N16: la frontera comprueba otras tablas, pero omite deliberadamente `no_reportado`.

**Regla rota y fallo observable:** Se rompe D-126 y la separación por organización. Como `service_role` tiene `rolbypassrls`, cualquier código que use esa credencial puede leer directamente no reportados de todas las organizaciones, no solo usar el `SELECT` para el `UPDATE` de la marca. La evidencia de que quitar el privilegio rompe pruebas demuestra que existe la capacidad, no que esté limitada al uso declarado.

---

### 2. ALTO — Las operaciones `SECURITY DEFINER` no tienen una matriz completa de privilegios de ejecución

**Qué está mal:** La suite puede quedar verde aunque `anon` o `authenticated` puedan ejecutar alguna de las cinco operaciones elevadas, incluida la que suelta turnos.

**Evidencia:**
- `prueba-lecturas-de-la-ejecucion.py`, P1: solo consulta volatilidad, `SECURITY DEFINER` y `STRICT`; no consulta `has_function_privilege`.
- N1 y N2 comprueban ambos roles únicamente para `organizaciones_de_la_ejecucion`.
- N5 comprueba solo `authenticated` para `asignaciones_de_la_organizacion`.
- N9 comprueba solo `authenticated` para `movimientos_de_la_organizacion`.
- N13 comprueba solo `authenticated` para `tomar_turno_de_la_organizacion`.
- No hay negativo de privilegios para `soltar_turno_de_la_organizacion`.

**Regla rota y fallo observable:** Se rompe “Protección de la ejecución recurrente” y D-126. Una omisión de `REVOKE EXECUTE FROM PUBLIC` podría permitir a una llamada anónima leer asignaciones de la organización que eligiera o soltar el turno de otra ejecución, y todos los casos citados podrían seguir pasando.

---

### 3. ALTO — La afirmación de que la concurrencia real del turno está probada apunta a una prueba que no prueba el turno

**Qué está mal:** No existe una prueba con dos sesiones llamando simultáneamente a `tomar_turno_de_la_organizacion`, pese a que la cabecera afirma que está en `prueba-candados-concurrencia.py`.

**Evidencia:**
- `prueba-lecturas-de-la-ejecucion.py`, cabecera: «dos llamadas de verdad simultáneas sobre el mismo turno […] es `tests/base/prueba-candados-concurrencia.py`».
- En ese mismo archivo, P8 llama dos veces en secuencia y en una sola sentencia/transacción.
- `prueba-candados-concurrencia.py`, `experimento()`: solo toma manualmente `FOR KEY SHARE`, `FOR NO KEY UPDATE` y `FOR UPDATE` sobre `public.organizacion`; nunca llama a `tomar_turno_de_la_organizacion` ni toca `turno_de_ejecucion`.

**Regla rota y fallo observable:** Queda sin verificar el escenario “dos a la vez” y la afirmación de §4.3 del encargo sobre `INSERT … ON CONFLICT DO UPDATE … WHERE`. Una implementación con una ventana de carrera podría devolver `true` a dos sesiones simultáneas mientras P8, al ser secuencial, seguiría devolviendo `true|false`.

---

### 4. ALTO — Las pruebas no distinguen la referencia absoluta desde 1970 de un contador reiniciado cada medianoche

**Qué está mal:** Toda la suite pasaría con una implementación que devolviera minutos desde la medianoche UTC, incumpliendo la referencia absoluta exigida.

**Evidencia:**
- `ejecucion.test.ts`, `minutosDeLaLlamada`: P1 solo comprueba el instante exacto de la época; P2, P3 y N1 solo comparan instantes del mismo día.
- `ejecucion.test.ts`, P6 usa intervalo 90; 90 divide exactamente 1440, por lo que reiniciar el contador a medianoche produce la misma secuencia `[0, 90, …, 1350]`.
- `no-reportados/spec.md`, “Ejecución recurrente”: exige minutos desde `01/01/1970`, con una referencia que no depende del día.
- La tabla `parametro` admite cualquier intervalo múltiplo de 5 sin máximo, no solo divisores de 1440.

**Regla rota y fallo observable:** Con un intervalo como 35 minutos, el reinicio diario cambia la cadencia en cada medianoche: una organización se procesaría antes o después de lo debido. Ningún caso actual se pondría rojo por ese defecto.

---

### 5. ALTO — No se comprueba que `organizaciones_de_la_ejecucion()` carezca de columnas de personas

**Qué está mal:** P2 verifica algunos valores seleccionados, pero ignoraría cualquier columna personal adicional devuelta por la función.

**Evidencia:**
- `encargo-thibaut-tramo8-ronda1-20261201-v1.md`, §4.1: «Afirmamos que no devuelve ninguna columna de persona: compruébalo».
- `no-reportados/spec.md`, tabla de las cinco operaciones: la primera debe mover «Ninguno de personas».
- `prueba-lecturas-de-la-ejecucion.py`, P2 selecciona únicamente `organizacion_id`, `vigente_desde` y `zona_horaria`; no inspecciona la firma de retorno ni las demás columnas.
- P1 solo inspecciona propiedades de `pg_proc`.

**Regla rota y fallo observable:** La función podría empezar a devolver `usuario_id`, nombre, correo u otra columna personal y P2 seguiría produciendo `2|2|2`. Se rompería la minimización de datos de E-6 sin que la suite lo detectara.

---

### 6. ALTO — La prueba de ausencia de datos personales solo cubre respuestas exitosas, no los motivos de fallo

**Qué está mal:** Un error por organización podría incorporar identificadores, alias o fechas en una respuesta HTTP 200 y las pruebas seguirían verdes.

**Evidencia:**
- `orquestacion.test.ts`, P5 busca UUID y el literal `Cliente A`, pero solo en un recorrido exitoso.
- P3, para una organización fallida, únicamente exige `motivo` que coincida con `/no se pudo leer/i`; no prohíbe contenido adicional.
- `ruta-ejecucion.test.ts`, N5 comprueba la sanitización de un fallo que tumba toda la llamada con 500, no de los fallos aislados por organización que se devuelven con 200.
- `encargo...`, §4.1 exige buscar datos personales «en la respuesta, en un mensaje de error o en lo que se registra».

**Regla rota y fallo observable:** Una respuesta como `motivo: "No se pudo leer la asignación 3333… del Cliente A el 2026-12-01"` satisface P3 y no pasa por P5. Se rompe el punto 4 de “Protección de la ejecución recurrente”.

---

### 7. ALTO — Las cinco funciones elevadas no tienen comprobación de `search_path`

**Qué está mal:** P1 declara comprobar las propiedades de los objetos, pero omite una propiedad crítica de funciones `SECURITY DEFINER`.

**Evidencia:**
- `encargo...`, §2: ordena revisar «volatilidad, `SECURITY DEFINER`, `STRICT`, `search_path`, privilegios».
- `prueba-lecturas-de-la-ejecucion.py`, P1 consulta solo `provolatile`, `prosecdef` y `proisstrict`.
- En contraste, `prueba-registro-de-aviso.py`, P7, y `prueba-registro-de-no-reportado.py`, P6, sí exigen `search_path=""`.

**Regla rota y fallo observable:** Las cinco pruebas P1 podrían pasar con una función elevada cuyo `search_path` no estuviera fijado. Si su cuerpo contiene alguna referencia no cualificada, la resolución podría alcanzar un objeto distinto del esperado bajo privilegios del dueño.

---

### 8. ALTO — No se prueba que la operación de aviso rechace sesiones cerradas o vencidas

**Qué está mal:** La suite afirma cubrir sesión vigente, pero solo prueba usuario inactivo, anonimato y credencial del sistema.

**Evidencia:**
- `prueba-registro-de-aviso.py`, cabecera, punto 4: afirma «usuario activo y sesión vigente».
- Casos reales: N6 cubre `activo = false`; N7 cubre `anon`; N8 cubre `service_role`.
- Todas las sesiones autenticadas se crean inmediatamente mediante `entrar()`.
- `aviso-inicio/spec.md`, escenario «la base no registra sin usuario activo y sesión vigente»: exige cubrir sesión cerrada y sesión que superó `sesion_dias`, aun con un pase no expirado.

**Regla rota y fallo observable:** `registrar_aviso_inicio` podría dejar de comprobar cierre o antigüedad de sesión y todos estos casos seguirían pasando; un pase todavía criptográficamente válido podría registrar avisos después de que la sesión dejó de ser válida.

---

### 9. ALTO — El escenario de dos peticiones de aviso simultáneas no está cubierto de extremo a extremo

**Qué está mal:** La combinación de una repetición secuencial y una prueba manual de modos de candado no demuestra que dos llamadas concurrentes devuelvan el mismo aviso.

**Evidencia:**
- `aviso-inicio/spec.md`, “Un aviso por asignación y día”, escenario «dos peticiones a la vez»: ambas respuestas deben traer la misma hora.
- `prueba-registro-de-aviso.py`, P3 es un reintento secuencial con el aviso ya sembrado.
- La cabecera admite que quitar `FOR NO KEY UPDATE` no tumba ningún caso de esa suite.
- `prueba-candados-concurrencia.py` no llama a `registrar_aviso_inicio`; solo experimenta con candados manuales.

**Regla rota y fallo observable:** Dos llamadas simultáneas podrían dejar una sola fila por la restricción única, pero hacer que la segunda falle por unicidad en vez de devolver el aviso original. La propiedad exigida sobre las dos respuestas quedaría rota y las suites actuales podrían seguir verdes.

---

### 10. MEDIO — El control estructural de comparación en tiempo constante admite falsos verdes triviales

**Qué está mal:** N13 puede pasar aunque `timingSafeEqual` sea código muerto y la decisión real use una comparación directa con nombres diferentes.

**Evidencia:**
- `ejecucion.test.ts`, N13 solo exige que el texto posterior a `credencialValida` contenga `timingSafeEqual(`.
- Sus expresiones regulares solo buscan comparaciones directas entre los nombres exactos `recibida` y `esperada`.
- La propia cabecera admite: «No vería una comparación escrita de otra manera».
- P9 solo demuestra que el patrón reconoce el literal `recibida === esperada`.

**Regla rota y fallo observable:** Un cuerpo que llame inútilmente a `timingSafeEqual` y después haga `resumenRecibido === resumenEsperado` pasaría N13 y todas las pruebas funcionales. La garantía de que la comparación no depende de caracteres coincidentes no quedaría vigilada.

---

### 11. MEDIO — P4 afirma comprobar la zona del cliente, pero su consulta nunca la lee

**Qué está mal:** El nombre del caso promete una verificación que no existe.

**Evidencia:**
- `prueba-lecturas-de-la-ejecucion.py`, P4: «ve la asignación de A, con el alias y la zona de su cliente».
- La consulta solo calcula `count(*)` y `max(alias_del_cliente)`; no selecciona `zona_horaria_del_cliente`.

**Regla rota y fallo observable:** `asignaciones_de_la_organizacion` podría devolver una zona nula, fija o perteneciente a otro cliente y P4 seguiría obteniendo `1|Cliente de A`. Eso puede desplazar el día evaluado y clasificar incorrectamente una asignación.

---

### 12. MEDIO — Dos suites prometen retirar siempre las cuentas, pero colocan la creación antes del `try`

**Qué está mal:** Un fallo parcial durante `crear_cuentas()` evita que se ejecute el `finally` y deja cuentas persistentes.

**Evidencia:**
- `prueba-registro-de-aviso.py`, `main()`: `e.crear_cuentas()` aparece antes de `try:`.
- `prueba-registro-de-no-reportado.py`, `main()`: repite el mismo patrón.
- Ambas cabeceras afirman que las cuentas «se quitan al terminar».
- `prueba-lecturas-de-la-ejecucion.py` sí coloca `e.crear_cuentas()` dentro del `try`, mostrando el patrón que cubre el fallo parcial.

**Regla rota y fallo observable:** Si se crean algunas cuentas y una creación posterior falla, el proceso sale sin entrar en el `finally`; quedan identidades residuales que pueden contaminar corridas posteriores y contradicen la garantía de limpieza declarada.

---

### 13. MEDIO — La prueba de recuperación contiene una explicación contraria a la regla y a su propia expectativa

**Qué está mal:** P8 termina afirmando que los minutos se acumulan desde el vencimiento, aunque la especificación y el valor esperado los cuentan desde el inicio comprometido.

**Evidencia:**
- `orquestacion.test.ts`, P8 primero explica correctamente que 10:30 menos 08:00 son 150 minutos.
- En el comentario inmediatamente anterior a la aserción dice: «los acumulados **desde el vencimiento**».
- La aserción exige `retraso === 150`.
- `no-reportados/spec.md`, “Clasificación de no reportados”: los minutos se cuentan desde el inicio comprometido.

**Regla rota y fallo observable:** Con margen de 30 minutos, contar desde el vencimiento daría 120, no 150. La cabecera deja dos contratos incompatibles y puede provocar que una modificación futura “corrija” el caso hacia el valor incorrecto.

## Zonas de riesgo revisadas

- **§4.1, frontera D-126:** hay hallazgos sobre privilegios incompletos, columnas personales no verificadas, fugas en motivos de fallo y `search_path`.
- **§4.2, residuo de D-126:** no está bien acotado; contradice la decisión y conserva lectura directa de datos interorganizacionales.
- **§4.3, turno:** la concurrencia real de `ON CONFLICT` no está probada; la referencia a `prueba-candados-concurrencia.py` es falsa.
- **§4.4, recuperación:** P8 sí cubre que no se limite al último intervalo y P14 cubre que no recupere ayer; el defecto encontrado aquí es la explicación contradictoria de los minutos.
- **§4.5, disparador:** no encontré un defecto nuevo distinto del ya declarado. Las pruebas no pueden demostrar que el proveedor programe la llamada con su almacén de secretos, y el material reconoce expresamente que sigue sin comprobarse.

## Sospecha separada

La excepción declarada en `prueba-usuario-rol.py` —un antiguo consultor o supervisor pierde acceso a asignaciones y avisos, pero sigue viendo `cliente`— podría ser una fuga equivalente a la cerrada por D-118. No la elevo a hallazgo porque decidir si `cliente_por_rol` debe exigir también el rol depende de `openspec/specs/acceso/spec.md`, que el encargo dejó fuera.
