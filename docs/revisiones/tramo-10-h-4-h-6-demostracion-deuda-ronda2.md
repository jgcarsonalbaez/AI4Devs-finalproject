# Revisión adversarial

- Fecha: 2026-12-09 11:22 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda2/encargo-thibaut-tramo10-ronda2-20261209-v1.md` · huella `9457e53c52ee` · 6559 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda2/diff-correcciones-ronda1-499bd2f-6d915c9.diff` · huella `ac43bbc03485` · 190683 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda2/permisos.ts` · huella `dc8123b729f7` · 20357 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda2/autorizacion.test.ts` · huella `6d298bd281ca` · 24523 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda2/clasificacion.test.ts` · huella `b4cb1bff15cd` · 19946 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — N26 puede comparar `TOPE_DE_FILAS` con un `max_rows` que no sea el de la API

- **Qué está mal:** la prueba cuenta y extrae cualquier clave llamada `max_rows`, sin comprobar que pertenezca a la sección de configuración de la API.
- **Evidencia:** `tests/unit/separacion-sistema.test.ts`, caso **N26**:
  - Conteo: `configuracion.match(/^\s*max_rows\s*=/gm)`
  - Lectura: `/^max_rows\s*=\s*(\d+)\s*$/m.exec(configuracion)`
  - Ninguna expresión identifica la sección `[api]`.
  - La propia respuesta reconoce que puede haber otro `max_rows` “en una sección de un proyecto remoto”: `docs/revisiones/tramo-10-h-4-h-6-demostracion-deuda-ronda1-respuesta.md`, revisión interna, sospecha 2.
- **Regla que se rompe y fallo observable:** N26 pretende garantizar que el límite efectivo de la API coincide con `TOPE_DE_FILAS`. Con un único `max_rows = 1000` en otra sección y el de la API expresado de otra forma, omitido o establecido en otro ámbito, N26 puede seguir verde aunque la API corte antes; D-154 volvería a aceptar como completa una lista truncada.
- **Origen:** nace de `e82ce50`.

### 2. ALTO — La batería puede confundir dos acciones distintas que exporten el mismo nombre y dejar una sin catálogo ni autorización

- **Qué está mal:** el cruce de acciones elimina la ruta del archivo y compara únicamente el nombre exportado, por lo que una segunda acción homónima queda cubierta falsamente por la fila de la primera.
- **Evidencia:**
  - `tests/unit/autorizacion.test.ts`, construcción de `accionesDelCodigo`:
    > `const accionesDelCodigo = delApp.flatMap(({ texto }) => accionesDelServidor(texto));`
  - Caso **N10**:
    > `construidas.some((o) => o.clase === "accion" && o.accion === a)`
  - Caso **P10** también comprueba solo `o.accion`, no el par archivo–acción.
  - Caso **N11** lee únicamente el archivo declarado por la fila existente:
    > `pasaPorLaAutorizacion(leer(o.archivo!), o.accion)`
- **Regla que se rompe y fallo observable:** rompe el escenario de `openspec/specs/acceso/spec.md`, **“operación sin fila”**, que promete que toda acción sin fila hará fallar la batería. Una acción nueva dentro de `app/`, con el mismo nombre exportado que una ya catalogada pero sin `exigirPermiso`, pasa N10 por el nombre, P10 por la fila vieja, N11 porque inspecciona el archivo viejo y N15 porque sigue dentro de `app/`.
- **Origen:** ya existía; `6d915c9` solo modificó el comentario de `pasaPorLaAutorizacion`.

### 3. ALTO — D-158 presenta como medido que solo la ejecución recurrente usa la credencial del sistema, pero ni el catálogo ni su batería pueden comprobarlo

- **Qué está mal:** la exclusividad de la credencial del sistema se usa como cobertura de seguridad sin que la estructura del catálogo represente credenciales ni exista una prueba que busque sus usos.
- **Evidencia:**
  - `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, **D-158**:
    > “La credencial del sistema solo la usa la ejecución recurrente”
  - `permisos.ts`, interfaz **`Operacion`**: contiene sesión, roles, alcance y excepción, pero ningún campo sobre la credencial empleada.
  - `autorizacion.test.ts`, casos **P9, N10, P10, N11 y N15**: inventarían rutas, acciones y llamadas textuales a `exigirPermiso`, pero ninguno busca `CT_SERVICIO_CLAVE_SISTEMA`, un constructor de cliente del sistema ni un uso indirecto desde un helper.
- **Regla que se rompe y fallo observable:** D-158 afirma que las reglas de la base respaldan las operaciones personales y que solo la ejecución recurrente queda fuera por usar una identidad que omite RLS. Un helper o una acción ya catalogada podría empezar a construir un cliente con la credencial del sistema y todas estas pruebas seguirían verdes; la operación pasaría a omitir las reglas por fila y podría leer o escribir datos ajenos.
- **Origen:** la ausencia de control ya existía; la afirmación de que está medido y sirve como cobertura nace de `6d915c9`.

### 4. MEDIO — La cobertura declarada por D-158 dice falsamente que todas las operaciones salvo la recurrente actúan con sesión de una persona

- **Qué está mal:** el catálogo declara tres operaciones que no exigen sesión, además de la ejecución recurrente.
- **Evidencia:**
  - `openspec/specs/acceso/spec.md`, tabla **“Riesgos aceptados”**, fila D-158:
    > “las reglas por rol de la base cortan por su cuenta a quien actúa con su sesión, que son todas las operaciones salvo la ejecución recurrente”
  - `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, **D-158**:
    > “las otras operaciones actúan con la sesión de la persona”
  - `permisos.ts`, catálogo `OPERACIONES`:
    - `ver la raíz`: `exige: "ninguna"`
    - `ver la pantalla de entrada`: `exige: "ninguna"`
    - `entrar`: `exige: "ninguna"`
  - `autorizacion.test.ts`, **P4**, confirma expresamente que `ver la raíz` se permite sin sesión.
- **Regla que se rompe y fallo observable:** la cobertura secundaria atribuida a las reglas por rol no existe para esas operaciones cuando se ejecutan sin sesión. Aunque actualmente no actúen sobre un dato de negocio, la frase absoluta invalida el argumento de cobertura y ocultaría una futura lectura añadida a una de esas rutas.
- **Origen:** nace de `6d915c9`.

### 5. MEDIO — La respuesta de cierre sigue atribuyendo a I1 una comprobación que el código llama I2

- **Qué está mal:** la tabla que declara corregido el hallazgo 3 conserva el identificador anterior y afirma que I1 corre tras cada llamada.
- **Evidencia:**
  - `docs/revisiones/tramo-10-h-4-h-6-demostracion-deuda-ronda1-respuesta.md`, tabla **“Hallazgo por hallazgo”**, hallazgo 3:
    > “e I1 comprueba después de cada llamada”
    >
    > “I1 la nombró”
  - El mismo archivo, revisión interna **R4**, reconoce:
    > “la aserción por llamada se llama I2”
  - `tests/integration/clasificacion.test.ts`, `ejecutarA`:
    > `"I2 · ninguna organización ajena salió procesada en esta llamada"`
  - I1 solo aparece en P1 y comprueba una llamada concreta.
- **Regla que se rompe y fallo observable:** la evidencia de cierre no permite reproducir el supuesto “rojo visto”: quien busque I1 encontrará una aserción distinta y limitada a P1, no el control ejecutado después de cada llamada autenticada.
- **Origen:** nace de `e82ce50`.

### 6. MEDIO — La respuesta conserva la exclusividad de lugares de D-157 que su propia revisión interna declara falsa

- **Qué está mal:** el cierre del hallazgo 7 sigue enumerando lugares exclusivos aunque el mismo commit incorpora otra copia que contiene los nombres.
- **Evidencia:**
  - `docs/revisiones/tramo-10-h-4-h-6-demostracion-deuda-ronda1-respuesta.md`, hallazgo 7:
    > “Los nuevos están en `supabase/seed.sql` y en D-157; los anteriores, en `prompts.md` y en D-157”
  - Mismo archivo, revisión interna **R5**:
    > “volvía a enumerar lugares como si fueran los únicos, y este mismo commit agrega otro (la copia del informe)”
  - `docs/revisiones/tramo-10-h-4-h-6-demostracion-deuda-ronda1.md`, hallazgo 7, enumera los seis nombres en la copia incorporada.
- **Regla que se rompe y fallo observable:** una búsqueda del repositorio contradice inmediatamente la evidencia de cierre. La precisión final de D-157 sí se limita a `tests/` y `scripts/`, pero la respuesta que declara cerrado el hallazgo sigue haciendo la afirmación absoluta descartada por R5.
- **Origen:** nace de `e82ce50`.

### 7. MEDIO — El README incorpora D-158 pero sigue diciendo que el registro termina en D-157 y que su estado es del 03/12

- **Qué está mal:** el documento contiene una decisión del 09/12 bajo una cabecera fechada el 03/12 y remite a un registro que supuestamente termina en D-157.
- **Evidencia:**
  - `readme.md`, cabecera:
    > “Estado al jueves 03/12/2026.”
  - `readme.md`, apartado inicial:
    > “registro de decisiones (D-1 a D-157)”
  - El mismo archivo incorpora varias referencias a **D-158**, fechada el 09/12/2026, en “Riesgos aceptados” y “Matriz de permisos”.
- **Regla que se rompe y fallo observable:** la trazabilidad temporal queda internamente contradictoria: un lector puede concluir que D-158 no forma parte del registro vigente o que ya existía el 03/12, aunque fue decidida seis días después.
- **Origen:** nace de `6d915c9`; las frases eran anteriores, pero quedaron falsas al incorporar D-158.

## Sospechas que requieren material adicional

1. **Configuración efectiva actual de N26.** Hace falta `supabase/config.toml` completo para comprobar si el `max_rows` que hoy encuentra la expresión está realmente dentro de `[api]`. El hallazgo 1 demuestra el defecto del control, no que la configuración actual esté ya mal ubicada.

2. **Usos reales de la credencial del sistema.** Para decidir si el hallazgo 3 es solo ausencia de prueba o ya existe un segundo uso, hacen falta el resto de `app/`, `lib/` y los constructores de clientes Supabase.

3. **Cobertura real de las reglas de base invocada por D-158.** Las migraciones y concesiones quedaron fuera. Sin ellas no puede verificarse la afirmación de que las reglas por rol “cortan por su cuenta” todas las operaciones personales.

4. **I2 depende de que la respuesta enumere fielmente todo lo procesado.** `clasificacion.test.ts` no detectaría una organización ajena procesada pero omitida de `cuerpo.organizaciones`; para saber si otro control garantiza esa correspondencia hace falta la implementación completa de la orquestación.

## Revisión de los cinco sitios señalados

- **3.1 — N26:** hallazgo 1. El rojo con `max_rows = 500` es creíble, pero no demuestra que se esté leyendo el ajuste de la sección correcta.
- **3.2 — Guardia e I2:** no encontré un defecto nuevo demostrable en la implementación recibida fuera de los límites TOCTOU y estado `fallo`, que están declarados. Sí queda mal identificada la prueba en la respuesta: hallazgo 5.
- **3.3 — Semántica de `AND`:** no encontré contradicción adicional. La redacción “no o error, nunca sí” es coherente para las cuatro funciones descritas y ya no atribuye al resultado observado un orden de evaluación.
- **3.4 — D-158:** hallazgos 2, 3 y 4. El conteo de siete operaciones, tres filas excepcionales y una sola operación dependiente de rol y alcance sí coincide con el catálogo.
- **3.5 — Textos corregidos:** hallazgos 5, 6 y 7. No encontré otro defecto demostrable en HU-07.7, el diagrama de `aviso_inicio`, el conteo 36 ni el comentario de `prueba-usuario-rol.py`.
