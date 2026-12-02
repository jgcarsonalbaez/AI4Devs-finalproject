# Revisión adversarial

- Fecha: 2026-12-01 19:56 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda2/encargo-thibaut-tramo8-ronda2-20261201-v1.md` · huella `4fd2f571f3fa` · 13249 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda2/diff-correcciones-ronda1-9dcaa80.diff` · huella `2124d098a35c` · 233128 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/no-reportados/spec.md` · huella `4b6acd6c416f` · 48071 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/aviso-inicio/spec.md` · huella `9d839e3be4cd` · 71355 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — Un aumento de margen puede dejar el aviso atrapado en `CT001` hasta que venza el margen nuevo

- **Qué está mal:** La promesa de que, tras `CT001`, “hay que volver a pedirlo y se registrará como llegada tardía” es falsa cuando cambia el margen durante el mismo día del cliente.
- **Evidencia:**
  - `supabase/migrations/20261202003000_margen_con_el_dia_de_la_organizacion.sql`, función `registrar_aviso_inicio`: selecciona el margen con `p.vigente_desde <= hoy_de_la_organizacion`.
  - La misma función lanza `CT001` cuando `retraso IS NULL` y ya existe un `no_reportado`.
  - `openspec/specs/aviso-inicio/spec.md`, requisito **Registrar el aviso**, explicación de HU-07.CA-20: afirma que, después del rechazo, “el servidor recalcula con un instante nuevo, que ya cae después del vencimiento, y registra la llegada tardía”.
  - `encargo-thibaut-tramo8-ronda2-20261201-v1.md`, sección **6.1**, describe exactamente el caso.
- **Regla rota y fallo observable:** Con margen 30 antes de la medianoche de la organización y 60 después, pero todavía en el mismo día del cliente, una ejecución crea el no reportado con el margen 30. Después, un aviso a los 45 minutos se recalcula como puntual con 60; la base responde `CT001`. Cada reintento sigue siendo puntual hasta los 60 minutos, por lo que no cumple la promesa de registrarse en el reintento. Si el horario termina antes, el aviso puede no registrarse nunca.
- **Origen:** Nace de la interacción entre D-128 y la corrección `20261202003000`; no estaba producido por el código de `cbbcada`.
- **Cobertura ausente:** P10, N24 y P11 verifican qué margen se elige, pero ninguno combina cambio de margen, `no_reportado` previo y reintento por `CT001`.

---

### 2. ALTO — La tolerancia se comprueba después del candado y puede rechazar una petición legítima que estuvo esperando

- **Qué está mal:** Un aviso legítimo puede superar los cinco minutos únicamente por esperar el candado, y entonces se rechaza antes incluso de devolver un aviso creado por la petición concurrente.
- **Evidencia:**
  - `supabase/migrations/20261202003000_margen_con_el_dia_de_la_organizacion.sql`, función `registrar_aviso_inicio`: primero ejecuta el `SELECT ... FOR NO KEY UPDATE OF a`; después asigna `ahora_de_la_base := pg_catalog.clock_timestamp()` y compara `recibido` con la tolerancia.
  - En esa misma función, la consulta que devuelve el aviso existente aparece después de todas las comprobaciones de instante, día, inicio y clasificación.
  - `openspec/specs/aviso-inicio/spec.md`, requisito **Registrar el aviso**: reconoce que la espera del candado “no se mide ni se corrige”.
  - El escenario **dos peticiones a la vez** exige que ambas respuestas traigan el mismo aviso.
- **Regla rota y fallo observable:** Una primera transacción mantiene el candado más de cinco minutos y finalmente registra el aviso. La segunda petición tomó su instante al llegar y quedó esperando. Cuando obtiene el candado, falla por antigüedad antes de consultar el aviso existente; queda una sola fila, pero la segunda respuesta es un error en vez del mismo aviso. También puede convertir una petición originalmente puntual en un no reportado falso si el usuario no logra reintentar a tiempo.
- **Origen:** Nace de D-127 y de la nueva posición de su comprobación.
- **Cobertura ausente:** P5, P6 y N3 fuerzan espera real, pero solo una espera corta; no cubren la interacción entre el candado y el límite de cinco minutos.

---

### 3. MEDIO — Las pruebas del día de la organización dejan una rama sin cubrir según la hora a la que corra la CI

- **Qué está mal:** P10 y N24 eligen dinámicamente si la organización está delante o detrás del cliente, por lo que en muchas corridas todas las pruebas ejercitan únicamente la rama “organización delante”.
- **Evidencia:**
  - `tests/base/prueba-registro-de-aviso.py`, constante `ZONA_DE_LA_ORGANIZACION_EN_OTRA_FECHA`: usa UTC+14 si la hora UTC es `>= 10` y UTC−12 en caso contrario.
  - Los casos P10 y N24 usan `org_a_en_otra_fecha=True`.
  - P11 fija organización UTC+14 y cliente UTC−11, por lo que siempre cubre la organización delante.
  - La propia cabecera admite que P10 y N24 “recorren una rama u otra según la hora UTC de la corrida”.
- **Regla rota y fallo observable:** Si la CI corre a partir de las 10 UTC, P10, N24 y P11 cubren solo la organización delante. Un mutante que use, por ejemplo, `greatest(hoy_de_la_organizacion, dia)` seguiría usando correctamente el día de la organización cuando esta va delante, pero usaría incorrectamente el día del cliente cuando va detrás; esa CI quedaría verde.
- **Origen:** Nace de las pruebas añadidas para la corrección `20261202003000`.
- **Regla sin cobertura estable:** D-81 vale en ambas direcciones de diferencia de fecha, no solo en la que toque según el reloj de la corrida.

---

### 4. MEDIO — Ninguna prueba fija que la tolerancia sea exactamente de cinco minutos

- **Qué está mal:** Las pruebas demuestran que existe un límite amplio, pero no distinguen cinco minutos de diez, treinta o cualquier valor menor que tres horas.
- **Evidencia:**
  - `supabase/validaciones/20261201222500_aviso_con_inicio.sql`, apartado **LO QUE NO COMPRUEBA**: declara expresamente que no comprueba “que el valor sea cinco y no otro”.
  - `tests/base/prueba-registro-de-aviso.py`, N15 usa `now() - interval '3 hours'`.
  - En el mismo archivo, N23 usa `now() + interval '1 day'`.
  - No aparece un caso en el borde de cinco minutos ni otro inmediatamente fuera de él.
- **Regla rota y fallo observable:** Cambiar `interval '5 minutes'` por `interval '10 minutes'` mantiene verdes N15, N23 y las validaciones de catálogo, pero permitiría a un consultor declarar ocho minutos menos y evitar un no reportado, contra D-127.
- **Origen:** Nace de la cobertura añadida para D-127.
- **Regla sin verificar:** D-127 exige explícitamente ±5 minutos; no solo exige que haya alguna tolerancia.

---

### 5. MEDIO — La especificación todavía afirma que se registra el retraso real del disparador

- **Qué está mal:** El mismo documento primero aclara que solo se mide el desfase dentro de la rejilla y después vuelve a afirmar que la respuesta trae el retraso del disparador.
- **Evidencia:**
  - `openspec/specs/no-reportados/spec.md`, requisito **Ejecución recurrente**, corrección del hallazgo 9: dice que `desfaseEnLaRejillaEnMs` “no distingue” un retraso mayor que un paso y pone el ejemplo de 09:05 → 09:11 anotando un minuto.
  - Más adelante, en **Lo que la respuesta anota y lo que NO queda guardado**, afirma: “La respuesta trae el retraso del disparador respecto de su minuto”.
  - `lib/no-reportado/orquestacion.ts`, `ResultadoDeLaEjecucion`: el campo vivo es `desfaseEnLaRejillaEnMs`.
- **Regla rota y fallo observable:** Un consumidor del contrato puede interpretar el valor `60 000` de una llamada prevista a las 09:05 y recibida a las 09:11 como un minuto de retraso real, cuando fueron seis. El escenario P23 demuestra precisamente que esa interpretación es falsa.
- **Origen:** La frase existía antes, pero la contradicción nace de la corrección que cambió el significado y no actualizó todas las afirmaciones del contrato.

---

### 6. MEDIO — D-130 contradice todavía la afirmación general de que la llamada siguiente siempre salta una organización en curso

- **Qué está mal:** La especificación mantiene una afirmación sin la excepción de caducidad, aunque D-130 permite que la siguiente llamada retome el turno y procese concurrentemente.
- **Evidencia:**
  - `openspec/specs/no-reportados/spec.md`, requisito **Ejecución recurrente**: “Si una llamada tarda más que un intervalo, además, la siguiente salta las organizaciones que esa todavía procesa”.
  - El mismo archivo, **Protección de la ejecución recurrente**, punto 5, y **Riesgos aceptados**: el turno caduca a los 15 minutos y otra ejecución puede retomarlo aunque la anterior siga viva.
  - El parámetro `intervalo_minutos` admite cualquier múltiplo de cinco desde 5 y no tiene máximo.
- **Regla rota y fallo observable:** Con intervalo 20 y una ejecución que sigue viva a los 21 minutos, la siguiente llamada llega después de la caducidad de 15 minutos y retoma el turno; no salta la organización, pese a lo afirmado. Incluso con intervalo 5, una llamada posterior a la caducidad deja de saltarla.
- **Origen:** Nace de D-130: la excepción fue añadida en unas secciones, pero no propagada a esta afirmación.

---

### 7. MEDIO — `registrarFalloEnElServidor` promete que nunca lanza, pero no protege la llamada a `console.error`

- **Qué está mal:** La función que debe preservar el radio de fallo llama directamente a un mecanismo externo de registro sin ninguna barrera.
- **Evidencia:**
  - `lib/no-reportado/orquestacion.ts`, función `registrarFalloEnElServidor`: el comentario afirma “Nunca lanza”, pero el cuerpo es una llamada directa a `console.error(...)`.
  - En `ejecutar`, los `catch` de `parametros`, `turno`, `asignaciones` y `soltar-turno` llaman primero a esta función, sin un `try/catch` exterior que garantice el `continue` o `cerrar`.
  - `tests/unit/orquestacion.test.ts`, N13 y P24 sustituyen `console.error` por un mock que nunca falla; no prueban la promesa.
- **Regla rota y fallo observable:** Si la consola o un adaptador de observabilidad reemplaza `console.error` por una implementación que lanza —por ejemplo, por un fallo del transporte—, un error aislado de una organización escapa de su `catch` y rechaza la llamada completa. Se rompe el escenario **una organización falla**, que exige procesar las demás.
- **Origen:** Nace de la corrección que agregó el registro del servidor.

## Revisión explícita de las cuatro zonas de riesgo

- **6.1 — Fechas y margen:** Hay un defecto real, hallazgo 1, de nivel **ALTO**.
- **6.2 — Marca de notificado:** No encontré una fuga nueva demostrable. El filtro exige simultáneamente `id` y `organizacion_id`, y el `UPDATE` posterior usa el UUID previamente encontrado. La carrera entre dos marcas queda serializada por el propio `UPDATE`: una marca y la otra obtiene `ya-estaba`.
- **6.3 — Registro del servidor:** Encontré el defecto de radio del hallazgo 7. No pude demostrar con el material suministrado otra ruta concreta por la que un dato de persona llegue a `console.error`; el límite conocido de códigos como `JUANA` ya está declarado.
- **6.4 — Concurrencia y limpieza:** P3–P6, N2 y N3 sí fuerzan solapamiento: la segunda sesión debe seguir bloqueada antes del `commit` de la primera. No encontré evidencia de que puedan pasar completamente en serie. La limpieza desactiva también las llaves foráneas, pero elimina las filas públicas mostradas en orden hijo→padre; con el material disponible no puedo señalar un residuo concreto. Sí queda el hueco temporal del hallazgo 2, que las pruebas de concurrencia no cubren.

## Sospecha separada

El encargo afirma que la ruta registra el error completo en su `catch` de último nivel. Eso es incompatible en potencia con la garantía de registro sin datos de personas, pero el cuerpo de esa ruta no aparece en el `diff` suministrado y no pude demostrar un camino no atrapado que lleve hasta allí un error con un dato personal. Por eso no lo elevo a hallazgo.
