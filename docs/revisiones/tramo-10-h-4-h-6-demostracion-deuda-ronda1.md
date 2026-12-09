# Revisión adversarial

- Fecha: 2026-12-08 15:42 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda1/encargo-thibaut-tramo10-ronda1-20261208-v1.md` · huella `3743b3a4066f` · 9986 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda1/diff-n1-correcciones-tramo9-5bf8d98-697e5fc.diff` · huella `0e5f89802c63` · 92411 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo10-ronda1/diff-tramo10-d526e47-499bd2f.diff` · huella `ecd71717befe` · 44579 caracteres
- Archivo: `<repositorio>/readme.md` · huella `8755216334e9` · 106341 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — El corte de 1.000 filas vuelve a depender de dos configuraciones desacopladas

- **Qué está mal:** la corrección de D-154 solo detecta truncamiento mientras `TOPE_DE_FILAS` coincida exactamente con `max_rows`, pero ninguna prueba ni control mantiene esa igualdad.
- **Evidencia:**
  - `lib/datos/separacion.ts`, `asignacionesDeLaOrganizacion`:
    > `if (filas.length >= TOPE_DE_FILAS) {`
  - `tests/unit/separacion-sistema.test.ts`, N25: solo simula listas de 999 y 1.000 filas.
  - `tests/unit/orquestacion.test.ts`, N18: también usa una respuesta falsa de exactamente 1.000 filas.
  - `encargo-thibaut-tramo10-ronda1-20261208-v1.md`, §4.1:
    > “el valor de la API leído a mano en la configuración, sin reproducirlo contra la base”
- **Regla que se rompe y fallo observable:** D-154 exige que una lista posiblemente cortada convierta la organización en fallo. Si `max_rows` baja, por ejemplo, a 500, la API devolverá 500 filas, el código aceptará la lista porque `500 < 1000` y la organización saldrá procesada dejando asignaciones sin clasificar, exactamente el defecto ALTO que D-154 pretendía cerrar. Las dos pruebas seguirán verdes porque no usan la configuración real.
- **Origen:** nace de la corrección de N1 que introdujo D-154.

---

### 2. MEDIO — La explicación corregida de D-155 sigue siendo absoluta y falsa ante un operando que produce error

- **Qué está mal:** `FALSE AND …` garantiza `FALSE` si el otro operando produce un valor booleano o `NULL`, pero no “sea cual sea” el operando ni hace irrelevante el orden cuando este puede lanzar un error.
- **Evidencia:**
  - `openspec/specs/acceso/spec.md`, apartado de las cuatro funciones auxiliares:
    > “`FALSE AND …` es `FALSE` sea cual sea el otro operando”
    >
    > “ninguno tiene efectos sobre filas guardadas, así que el orden no puede cambiar la respuesta”
  - `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, D-155, declara que esta es la explicación correcta que sustituye a la basada en el orden de evaluación.
- **Regla que se rompe y fallo observable:** H-6 y D-155 debían corregir el mecanismo explicado. PostgreSQL puede evaluar o incluso preevaluar una expresión que falle; la ausencia de efectos sobre filas no impide una excepción. En ese caso la función se detendría en vez de responder `FALSE`. Un resultado `NULL` o una función no `STRICT` no rompen por sí solos la identidad booleana; el defecto es extenderla también a expresiones que no llegan a producir un valor.
- **Origen:** cambio del tramo 10.

---

### 3. MEDIO — La guardia de la integración conserva una ventana entre la comprobación y las llamadas globales

- **Qué está mal:** comprobar las organizaciones una sola vez en `beforeAll` no garantiza la afirmación de que la suite no tocará organizaciones ajenas durante todas sus ejecuciones.
- **Evidencia:**
  - `tests/integration/clasificacion.test.ts`, cabecera:
    > “a las demás no se les toma el turno ni se les escribe nada”
    >
    > “Se comprueba ANTES de la primera llamada”
  - Mismo archivo, `beforeAll`:
    > `select distinct organizacion_id from public.parametro where vigente_desde <= '2025-12-31'`
  - `docs/revisiones/tramo-9-...-ronda1-respuesta.md`, revisión interna, hallazgo 10:
    > “Se sigue mirando una sola vez, al empezar”
- **Regla que se rompe y fallo observable:** la corrección del hallazgo 6 debía impedir que la suite modificara organizaciones que no creó. Si otra prueba o proceso inserta parámetros vigentes en 2025 después de la guardia y antes de una llamada posterior, la ruta global puede tomar su turno, clasificarla, enviar correo y marcar filas sin que la guardia lo vea. Es una carrera TOCTOU explícita.
- **Origen:** nace de una corrección de N1.

---

### 4. MEDIO — El README todavía afirma una ventana cerrada de “últimas 24 horas”, contra D-150

- **Qué está mal:** una sección del README sigue describiendo el correo como limitado a las últimas 24 horas, aunque D-150 incluye también detecciones posteriores al instante de ejecución.
- **Evidencia:**
  - `readme.md`, §1.2, fila de HU-07.7:
    > “el correo lleva lo que está sin notificar de las últimas 24 horas”
  - El mismo `readme.md`, §2.1:
    > “sin tope hacia adelante: uno detectado después del instante de la ejecución también sale”
  - `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, D-150:
    > “un no reportado con `detectado_en` posterior al instante de la ejecución también sale”
- **Regla que se rompe y fallo observable:** se contradice D-150 y la especificación corregida. Quien lea §1.2 esperará que una fila futura quede fuera hasta alcanzar su hora, pero el sistema la enviará en la ejecución actual y podrá marcarla como notificada.
- **Origen:** nace de la corrección de N1 para D-150; se actualizaron otras apariciones, pero esta quedó viva.

---

### 5. MEDIO — El modelo de datos del README conserva el mecanismo anterior a D-124

- **Qué está mal:** el diagrama afirma que `recibido_en` se toma con el candado y lo pone la base, mientras el propio README declara que D-124 movió la toma del instante al servidor antes del candado.
- **Evidencia:**
  - `readme.md`, §3.1, entidad `aviso_inicio`:
    > `timestamptz recibido_en "instante con el candado, lo pone la base"`
  - `readme.md`, §2.1:
    > “Hasta el 01/12/2026 esta sección decía que [...] el instante [era] tomado ya con el candado. **D-124 lo cambió**”
  - `readme.md`, §4, registro del aviso:
    > la acción “toma el instante, pide el margen [...] y registra”
- **Regla que se rompe y fallo observable:** contradice D-124 y deja documentados dos momentos de captura incompatibles. Una implementación o revisión guiada por el modelo de datos volvería a usar el reloj de la base bajo el candado, reabriendo la discrepancia temporal y de cambio de hora que D-124 eliminó.
- **Origen:** ya existía; no fue modificado por N1 ni por el tramo 10.

---

### 6. MEDIO — El README describe una matriz de permisos distinta de la que D-142 cuenta y las pruebas ejecutan

- **Qué está mal:** la sección de seguridad promete una matriz por operación del código con casos permitidos y rechazados, pero la batería descrita y contada es una matriz de escritura por tabla, rol y operación SQL, cuyas celdas exigen rechazo.
- **Evidencia:**
  - `readme.md`, §2.5, fila «Matriz de permisos»:
    > “Una fila por operación del código y una columna por situación, con un caso permitido y uno rechazado por celda. Falla si una operación no tiene fila”
  - `readme.md`, §2.6, `tests/base/prueba-matriz-permisos.py`:
    > “las nueve celdas —tres operaciones por cada uno de los tres roles de persona— de cada tabla de negocio, exigiendo que el rechazo sea `permission denied`”
  - `openspec/specs/acceso/spec.md`, nota D-142:
    > “nueve tablas [...] **81 celdas** y P4 recorre **27 sentencias**”
- **Regla que se rompe y fallo observable:** la cobertura declarada de HU-02.4 es falsa. Una operación nueva del código podría no tener una fila propia y la matriz de 81 celdas seguir verde, porque su completitud se deriva de las tablas del catálogo y de tres operaciones SQL, no del inventario de operaciones de la aplicación.
- **Origen:** ya existía; el tramo 10 corrigió los conteos, pero no esta descripción incompatible.

---

### 7. MEDIO — La evidencia de búsqueda de D-157 se contradice dentro del mismo archivo

- **Qué está mal:** D-157 afirma que los nombres solo aparecen en `seed.sql` y en `prompts.md`, pero los seis aparecen también en el propio registro de D-157.
- **Evidencia:**
  - `docs/trazabilidad/01-Discovery/discovery-controlador-tiempo.md`, D-157 enumera:
    > “Mengana Díaz”, “Mengano Pérez”, “Zutana Escobilla”, “Sisebuto Gómez”, “Perengano Ruiz” y “Fulano de Tal”
  - La misma decisión afirma:
    > “solo aparecen en `supabase/seed.sql` y en el registro histórico de `prompts.md`”
- **Regla que se rompe y fallo observable:** la afirmación absoluta usada como evidencia de que ninguna prueba depende de los nombres es literalmente falsa en el árbol final: una búsqueda encuentra también `discovery-controlador-tiempo.md`. Esto no demuestra que una prueba use los nombres, pero sí invalida la evidencia de exclusividad presentada para sostenerlo.
- **Origen:** cambio del tramo 10.

## Sospechas que requieren material adicional

1. **Liberación y orden del turno en D-154.** N18 cuenta dos llamadas a `soltar_turno_de_la_organizacion`, pero el fragmento no muestra los argumentos ni el orden completo de `ejecutar`. Hace falta la implementación de la orquestación para comprobar que se libera específicamente el turno de la organización que falla antes de continuar y que no se ejecuta su fase de correo.

2. **P25 y la salida de una sentencia que falla deliberadamente.** El resultado depende de cómo `e.intentar` invoca `psql`: opciones de salida, `ON_ERROR_STOP`, delimitadores y conservación de `stdout` anterior al error. Sin ese helper no se puede demostrar que `r.stdout.strip().split("\t")` reciba exactamente dos campos en el caso «atrás».

3. **Conteo global de 156 escenarios.** La aritmética declarada es coherente —134 + 22—, pero no se recibieron completas las tres especificaciones, por lo que no se puede recontar el total ni comprobar que no haya otro `72` o `24` vivo fuera de los fragmentos.

4. **D-126 y privilegios efectivos.** Para verificar que la credencial del sistema ejecuta operaciones pero no puede leer tablas hacen falta las migraciones y las concesiones excluidas del material.

## Revisión explícita de los seis sitios del encargo

- **4.1 — Tope de 1.000 filas:** hallazgo 1. El comportamiento deliberado para exactamente 1.000 está alineado con D-154; el defecto es que nada mantiene ese número unido al límite real de la API.
- **4.2 — Sin tope hacia adelante:** hallazgo 4. P6 y N15 sí fallarían si se añadiera un límite superior a las lecturas; no encontré otro defecto demostrable en esos dos casos.
- **4.3 — Credenciales sin recortar:** no encontré una contradicción demostrable. El código conserva espacios y saltos de línea y mantiene la comprobación literal «las dos o ninguna»; los valores formados solo por espacios se tratan deliberadamente como credenciales.
- **4.4 — Punta a punta y guardia:** hallazgo 3. Las declaraciones sobre no levantar servidor, no probar `matcher` y llamar directamente a las funciones son coherentes entre cabecera, acceso y no reportados.
- **4.5 — H-6 y conteos:** hallazgos 2 y 6. La aritmética local de 81 celdas y 27 sentencias es correcta: 9 tablas × 3 roles × 3 operaciones, y 9 tablas × 3 operaciones para P4. Las apariciones antiguas mostradas están marcadas como históricas.
- **4.6 — P25:** no encontré un error demostrable en la comparación de fechas ISO como texto ni en la condición «al menos una de las dos zonas». Queda la sospecha sobre `stdout` por faltar el helper de ejecución.
