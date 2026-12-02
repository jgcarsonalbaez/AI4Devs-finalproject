# Revisión adversarial

- Fecha: 2026-12-01 13:57 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda1/encargo-thibaut-tramo8-ronda1-20261201-v1.md` · huella `6e5057a9d873` · 11794 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Library/Mobile Documents/com~apple~CloudDocs/Documents/RespaldoCarson/CAMASA/Claude/TrabajoJC1/thibaut-tramo8-ronda1/diff-tramo8-codigo-y-base-cbbcada.diff` · huella `15ffea16fa41` · 211019 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/no-reportados/spec.md` · huella `fe2fc9797b63` · 42974 caracteres
- Archivo: `/Users/JaimeGuillermo_1/Cursos/AI4Devs-finalproject/openspec/specs/aviso-inicio/spec.md` · huella `89569efacdfb` · 62049 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. CRÍTICO — Un consultor autenticado puede falsificar directamente la fecha, la hora y la clasificación de su aviso

- **Qué está mal:** La operación expuesta a `authenticated` confía en `dia`, `recibido` y `retraso` proporcionados por quien llama, sin poder distinguir al servidor de un usuario que invoque el RPC directamente.
- **Evidencia:**
  - `supabase/migrations/20261201093000_registro_de_aviso.sql`, función `public.registrar_aviso_inicio(uuid,date,timestamptz,integer)`:
    ```sql
    GRANT EXECUTE ... TO authenticated;
    ```
    e inserta directamente:
    ```sql
    VALUES (org, asignacion, dia, recibido, retraso)
    ```
  - La función solo valida que el instante sea finito y que el retraso no sea negativo; no comprueba que `recibido` sea el instante del servidor, que `dia` corresponda a ese instante ni que la clasificación sea la calculada por la regla.
  - `openspec/specs/aviso-inicio/spec.md`, requisito **«Registrar el aviso»**:
    > “El servidor toma un solo instante al recibir la petición…”
    >
    > “La petición lleva dos datos: la asignación y el día…”
    >
    > “así no hay forma de avisar … con otra hora”.
- **Regla que se rompe y fallo observable:** Rompe **«la hora del teléfono no cuenta»**, **«Puntual o llegada tardía»** y la afirmación de que no se puede avisar con otra hora. Un consultor puede llamar al RPC con su propia asignación, una fecha futura o pasada y un `recibido` arbitrario; incluso puede crear anticipadamente el aviso de mañana, haciendo que mañana la clasificación vea `ya-aviso` y no cree el no reportado.

---

### 2. ALTO — `service_role` conserva una vía directa de inserción que evita el candado y la comprobación de avisos

- **Qué está mal:** Aunque `registrar_no_reportado` existe para comprobar el aviso con el candado puesto, `service_role` conserva `INSERT` directo sobre `no_reportado`, por lo que puede saltarse esa garantía.
- **Evidencia:**
  - `supabase/migrations/20261201104500_registro_de_no_reportado.sql`:
    > “La credencial del sistema ya tiene INSERT en public.no_reportado y se salta las reglas de la base”.
  - `supabase/migrations/20261201161500_lecturas_de_la_ejecucion.sql`, bloque 7:
    > “El `INSERT` tampoco hace falta ya —`registrar_no_reportado` es DEFINER— … queda dicho, no hecho.”
  - `supabase/validaciones/20261129011200_no_reportado.sql`, fila 32, fija como esperado:
    ```text
    public.no_reportado: INSERT,SELECT,UPDATE
    ```
- **Regla que se rompe y fallo observable:** Rompe la condición 3 de **«Clasificación de no reportados»** y el reparto de D-124: una escritura directa puede crear un no reportado aunque ya exista un aviso, sin tomar `FOR NO KEY UPDATE` ni ejecutar `registrar_no_reportado`. La unicidad solo evita duplicados; no evita un reporte falso.

---

### 3. ALTO — El residuo de `SELECT` no está acotado: permite leer todos los no reportados de todas las organizaciones

- **Qué está mal:** El privilegio residual no se limita a las columnas necesarias para marcar una fila; concede lectura completa de una tabla con identificadores, fechas y tiempos, y RLS no protege frente a `service_role`.
- **Evidencia:**
  - D-126, en `encargo-thibaut-tramo8-ronda1-20261201-v1.md`, sección 3:
    > “la credencial del sistema NO recibe lectura de tablas”.
  - El mismo encargo, sección 4.1:
    > “service_role tiene rolbypassrls”.
  - `supabase/migrations/20261201161500_lecturas_de_la_ejecucion.sql`, bloque 7, conserva deliberadamente:
    ```sql
    SELECT ON public.no_reportado
    ```
  - `supabase/validaciones/20261201161500_lecturas_de_la_ejecucion.sql`, fila 20, exige que siga presente.
- **Regla que se rompe y fallo observable:** Rompe literalmente D-126. Cualquier código que obtenga esa credencial puede consultar directamente todos los `asignacion_id`, fechas, `detectado_en`, retrasos y marcas de todas las organizaciones, sin pasar por una operación filtrada. La razón aportada —que un `UPDATE ... WHERE` necesita lectura— no acota el privilegio a ese uso.

---

### 4. ALTO — La caducidad permite exactamente el procesamiento simultáneo que el requisito prohíbe

- **Qué está mal:** El turno no es una exclusión mutua mientras el proceso siga vivo: a los 15 minutos otra llamada puede retomarlo aunque la primera continúe procesando.
- **Evidencia:**
  - `lib/no-reportado/orquestacion.ts`, `CADUCIDAD_DEL_TURNO_EN_MINUTOS`:
    ```ts
    export const CADUCIDAD_DEL_TURNO_EN_MINUTOS = PASO_DE_LA_REJILLA * 3;
    ```
    y reconoce:
    > “una llamada lenta pero viva puede ver su turno retomado, y dos ejecuciones procesarían la organización a la vez”.
  - `supabase/migrations/20261201161500_lecturas_de_la_ejecucion.sql`, función `tomar_turno_de_la_organizacion`:
    ```sql
    WHERE t.tomado_en
          < clock_timestamp() - make_interval(mins => caducidad_minutos)
    ```
  - `openspec/specs/no-reportados/spec.md`, punto 5:
    > “Una organización no se procesa dos veces a la vez”.
  - Escenario **«dos a la vez»**:
    > “solo una la procesa y la otra informa que la saltó”.
- **Regla que se rompe y fallo observable:** Si una organización tarda más de 15 minutos, la segunda ejecución obtiene `true` y ambas la procesan. La unicidad de `no_reportado` limita un efecto posterior, pero no cumple la exclusión exigida ni impide lecturas, RPC y correos repetidos. Además, el propio documento dice que este riesgo y la cifra siguen pendientes de confirmación de la Dirección, por lo que no están aprobados como excepción al requisito.

---

### 5. ALTO — Una organización puede responder como `procesada` aunque todos sus registros hayan fallado

- **Qué está mal:** Los errores de clasificación o de `registrarNoReportado` se convierten en un contador por asignación y la organización termina con estado `procesada`, sin explicar la causa.
- **Evidencia:**
  - `lib/no-reportado/orquestacion.ts`, `procesarOrganizacion`, bucle de asignaciones:
    ```ts
    } catch {
      asignacionesConFallo += 1;
    }
    ```
  - Después, `ejecutar` cierra siempre así si la lectura general no lanzó:
    ```ts
    cerrar({ estado: "procesada", ...conteos });
    ```
  - `ResultadoDeOrganizacion` no tiene un motivo para `asignacionesConFallo`.
  - La cabecera del mismo archivo afirma:
    > “Ni siquiera los identificadores de las asignaciones que fallaron: de esas sale el CONTEO y el motivo.”
    Pero el motivo no sale.
  - `openspec/specs/no-reportados/spec.md`, escenario **«una organización falla»**:
    > “la respuesta nombra a la que falló”.
- **Regla que se rompe y fallo observable:** Si el RPC de registro falla para todas las asignaciones —por pérdida de privilegio, indisponibilidad o error de base—, la respuesta dirá `estado: "procesada"`, `creados: 0` y `asignacionesConFallo: N`. No indicará por qué no se creó nada y contradice tanto el escenario como la cabecera.

---

### 6. ALTO — Los mensajes de fallo pueden sacar identificadores y valores de personas en la respuesta

- **Qué está mal:** `motivoDe` devuelve literalmente mensajes internos que incluyen el valor ilegible, pese a que la respuesta promete no contener identificadores ni otros datos vinculables.
- **Evidencia:**
  - `lib/datos/separacion.ts`, `campoIlegible`:
    ```ts
    `... «${String(valor)}». No se repara: se detiene.`
    ```
    Se usa, entre otros, para `asignacion_id`, `cliente_id`, `alias_del_cliente`, zona y fechas.
  - `lib/no-reportado/orquestacion.ts`, `motivoDe`:
    ```ts
    return error instanceof Error ? error.message : ...
    ```
  - Ese texto se coloca en:
    ```ts
    cerrar({ estado: "fallo", motivo: motivoDe(error) });
    ```
  - La cabecera del archivo afirma:
    > “Ni siquiera los identificadores de las asignaciones que fallaron”.
  - `openspec/specs/no-reportados/spec.md`, **Protección**, punto 4:
    > “la respuesta de la operación no devuelve [datos de personas]”.
- **Regla que se rompe y fallo observable:** Si una operación devuelve un `asignacion_id` o `cliente_id` ilegible, el valor aparece dentro de `motivo` en la respuesta y puede terminar en el registro externo del disparador. El comentario que asegura que solo se usa “nuestro mensaje” no elimina la fuga porque ese mensaje interpola el dato.

---

### 7. ALTO — La operación de aviso no tiene el dueño restringido que exige la especificación

- **Qué está mal:** La especificación exige un rol propio, no conectable y limitado a insertar avisos, pero la migración crea una función `SECURITY DEFINER` cuyo propio comentario identifica como dueño a `postgres`, sin crear ni asignar ese rol restringido.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, tabla **Datos**, fila `aviso_inicio`:
    > “el permiso de insertar en la tabla lo tiene solo un rol propio de la operación de registro, que es su dueño y no puede conectarse a la base”.
  - `supabase/migrations/20261201093000_registro_de_aviso.sql`:
    > “La función la ejecuta su dueño, `postgres`, que … tiene rolbypassrls VERDADERO”.
  - La migración no contiene `CREATE ROLE`, `ALTER FUNCTION ... OWNER TO ...` ni una comprobación del dueño.
  - `supabase/validaciones/20261201093000_registro_de_aviso.sql` comprueba `prosecdef`, pero no `proowner`.
- **Regla que se rompe y fallo observable:** La función expuesta a todos los usuarios autenticados se ejecuta con privilegios mucho más amplios que los declarados. La validación seguiría verde aunque su dueño fuese un rol con acceso total a todas las tablas, por lo que la frontera de mínimo privilegio prometida no existe.

---

### 8. MEDIO — La especificación exige a la vez que la base calcule el aviso y que no lo calcule

- **Qué está mal:** Dos secciones vigentes de `aviso-inicio` asignan la clasificación a propietarios incompatibles.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, tabla **Datos**, fila `aviso_inicio`:
    > “un disparador pone al insertar … `recibido_en`, `fecha` y `minutos_retraso` [con] la clasificación calculada”.
  - El mismo archivo, requisito **«Registrar el aviso»**, D-124:
    > “El cálculo —qué toca, la fecha, la hora y la clasificación— ocurre en un solo lugar del código, `lib/aviso/regla.ts`”.
  - `supabase/migrations/20261201093000_registro_de_aviso.sql` no crea ese disparador y recibe los tres valores ya calculados.
- **Regla que se rompe y fallo observable:** No es posible cumplir ambas afirmaciones sin duplicar el cálculo, que D-124 prohíbe. El código eligió D-124, por lo que la garantía declarada en la tabla de Datos —“venga lo que venga” al insertar— es falsa y deja ambiguo cuál es el contrato aprobado.

---

### 9. MEDIO — El “retraso del disparador” no mide retrasos de cinco minutos o más

- **Qué está mal:** La métrica resta el instante a su múltiplo de cinco inmediatamente anterior, por lo que solo calcula el residuo dentro de la rejilla, no el retraso real de la invocación programada.
- **Evidencia:**
  - `lib/no-reportado/orquestacion.ts`, `ejecutar`:
    ```ts
    const retrasoDelDisparadorEnMs =
      ahora.getTime() - minutos * 60 * 1000;
    ```
  - `minutos` viene de `minutosDeLaLlamada`, que baja siempre al múltiplo de cinco actual.
  - `openspec/specs/no-reportados/spec.md`, límite del plazo:
    > “la respuesta y el registro … anotan con cuánto retraso llamó el disparador respecto de su minuto”.
- **Regla que se rompe y fallo observable:** Una invocación prevista para las 09:05 que llegue a las 09:11 registrará un minuto, no seis. Si llega exactamente a las 09:10 registrará cero. La ruta no recibe el instante programado, por lo que no puede producir la medición que afirma producir.

---

### 10. MEDIO — Un fallo al soltar el turno se oculta y provoca saltos con un motivo falso

- **Qué está mal:** El error de liberación se descarta sin registro ni cambio de estado, aunque deja a la organización bloqueada hasta la caducidad.
- **Evidencia:**
  - `lib/no-reportado/orquestacion.ts`, `finally`:
    ```ts
    try {
      await soltarTurnoDeLaOrganizacion(...);
    } catch {
      // Intencionadamente sin efecto
    }
    ```
  - La siguiente llamada, al recibir `false`, responde:
    ```ts
    motivo: "Otra ejecución está procesando esta organización..."
    ```
- **Regla que se rompe y fallo observable:** Si la organización terminó y únicamente falla el RPC de liberación, las llamadas siguientes la saltan durante hasta 15 minutos diciendo que otra ejecución la procesa, aunque ya no sea cierto. El límite del plazo exige anotar cada salto y su causa; aquí se anota una causa incorrecta y el fallo original desaparece.

## Zonas revisadas sin hallazgo adicional

- **4.1, frontera D-126:** sí hay hallazgos: lectura directa residual, inserción directa y posible fuga por mensajes.
- **4.2, residuo:** no está bien acotado; cubierto por los hallazgos 2 y 3.
- **4.3, turno:** el `INSERT … ON CONFLICT` sí cierra la ventana inmediata entre comprobar y tomar el turno; el defecto está en la caducidad, la falta de propietario y la liberación silenciosa.
- **4.4, recuperación tras caída:** no encontré un filtro por “último intervalo”; el recorrido calcula el día actual completo y pide el rango de esos días. No identifico un defecto adicional en esa ausencia.
- **4.5, disparador no comprobado:** no añado un hallazgo nuevo al ya declarado; el material reconoce correctamente que, mientras no se verifique, nada dispara la ejecución desplegada.

No traté las pruebas como ausentes porque el encargo indica que están en la corrida 2.
