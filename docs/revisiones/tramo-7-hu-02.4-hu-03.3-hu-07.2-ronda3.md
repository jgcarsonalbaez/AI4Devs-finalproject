# Revisión adversarial

- Fecha: 2026-11-30 22:28 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo7-ronda3/encargo-thibaut-tramo7-ronda3-20261130-v1.md` · huella `f2f028952cbf` · 7950 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo7-ronda3/diff-correcciones-ronda2-1ad38c7.diff` · huella `e7459cdbe82b` · 84004 caracteres
- Archivo: `<repositorio>/openspec/specs/no-reportados/spec.md` · huella `588b60f0f53d` · 38512 caracteres
- Archivo: `<repositorio>/openspec/specs/acceso/spec.md` · huella `32aa5ea2f01f` · 86888 caracteres
- Archivo: `<repositorio>/openspec/specs/aviso-inicio/spec.md` · huella `34275e581e85` · 55512 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. ALTO — El nuevo control puede atribuir a la guardia el fallo de otro bloque y quedar verde aunque la guardia sea código muerto

- **Qué está mal:** `guardia_fallada()` considera propio de la guardia cualquier caso cuyo nombre empiece por el nombre del bloque, sin demostrar que pertenezca al `describe.runIf` encontrado.
- **Evidencia:**
  - `scripts/comprobar-guardias-integracion.py`, función `guardia_fallada()`:
    ```python
    caso.get("status") == "failed"
    and (caso.get("fullName") or "").startswith(nombre)
    ```
  - `tests/harness/prueba-comprobar-guardias.py`, casos **P3** y **N2**: P3 admite expresamente una guardia en código muerto sin indentar, mientras N2 solo prueba un fallo con un nombre completamente distinto; no cubre nombres iguales ni prefijos.
- **Regla que se rompe:** la cabecera del script promete que sale con 0 solo si cada suite «ejecutó su guardia y falló por ella», y el paso de CI exige la guardia ejecutable de **cada** suite.
- **Cómo se observa:** una suite como esta pasa el control:
  ```ts
  if (false) {
  describe.runIf(EXIGIDA)("guardia obligatoria", () => {
    it("debe fallar", () => { /* nunca se registra */ });
  });
  }

  describe("guardia obligatoria auxiliar", () => {
    it("falla por otra razón", () => expect(false).toBe(true));
  });
  ```
  La lectura textual encuentra la guardia muerta y el informe contiene un fallo llamado, por ejemplo, `guardia obligatoria auxiliar falla por otra razón`; `startswith("guardia obligatoria")` devuelve `true`. El script imprime `OK` aunque la guardia real nunca se ejecutó. El mismo falso positivo es posible con dos bloques de nombre idéntico. Los 13 casos del harness permanecen verdes.

---

### 2. ALTO — El piso técnico del año rompe el requisito de parámetros con fechas válidas que no usan `Date.UTC`

- **Qué está mal:** `diaBienEscrito` rechaza años válidos de PostgreSQL en comparaciones puramente textuales de `no-reportados`, aunque el propio cambio reconoce que esas rutas no necesitan el piso.
- **Evidencia:**
  - `lib/aviso/regla.ts`, cabecera de `diaBienEscrito`:
    > «Las comparaciones de texto (`vigenciaEn`, `avisoDeHoy` y las tres de `lib/no-reportado/regla.ts`) no necesitarían el piso, pero un solo contrato para todos los llamadores…»
  - Mismo archivo, `ANIO_MINIMO = 100` y:
    ```ts
    if (anio < ANIO_MINIMO) {
      throw new Error(...)
    }
    ```
  - `openspec/specs/no-reportados/spec.md`, requisito **Parámetro vigente**:
    > «El sistema DEBE usar […] el valor […] cuya fecha `vigente_desde` es la más reciente que no pasa de la fecha de hoy».
  - La misma sección solo autoriza lanzar ante:
    > «Una `vigente_desde` imposible […] —es un dato que la base no puede producir—».
  - El propio cambio confirma que PostgreSQL acepta `'0099-12-31'::date` y que ningún CHECK acota el año.
- **Regla que se rompe:** **Parámetro vigente** no excluye años anteriores a 0100; además, el cambio declara que `ANIO_MINIMO` «no es una regla de dominio».
- **Cómo se observa:** una organización cuyos únicos margen e intervalo vigentes tengan `vigente_desde = DATE '0099-12-31'` debería usar esos valores hoy. PostgreSQL acepta las filas y la comparación textual sería correcta, pero el llamador de `diaBienEscrito` lanza por el piso antes de decidir la vigencia. La organización falla o queda sin clasificar en vez de usar sus parámetros. No se añadió ningún caso a `tests/unit/no-reportado.test.ts`; **N32** solo prueba `diaBienEscrito` y `esDiaLaborable`.

---

### 3. ALTO — El análisis del dominio de PostgreSQL olvidó los años de cinco o más dígitos, que también pueden derribar toda la pantalla

- **Qué está mal:** se declara el año inferior a 0100 como la ampliación alcanzable desde columnas `date`, pero `FECHA_VALIDA` también rechaza fechas válidas posteriores a 9999 y no hay ningún CHECK que las impida.
- **Evidencia:**
  - `lib/aviso/regla.ts`, cabecera de `diaBienEscrito`:
    > «`FECHA_VALIDA` admite `\d{4}`».
  - Mismo comentario:
    > «ninguno de los CHECK de las tablas implicadas acota el año».
  - `openspec/specs/aviso-inicio/spec.md`, riesgo **D-110**, solo corrige la afirmación anterior con:
    > «Pero sí admite un año menor que 0100 […] así que por el piso del año este radio se alcanza con un dato que la base sí puede producir».
  - PostgreSQL 17.6 también acepta, por ejemplo, `DATE '10000-01-01'`; su tipo `date` no termina en 9999.
  - Los casos nuevos **N32** y **P29** cubren `0000`, `0001`, `0099`, `0100` y `1900`, pero ninguno el borde superior de los cuatro dígitos.
- **Regla que se rompe:** la descripción de alcance de **D-110** sigue sosteniendo que una fecha rechazada por forma necesita «otra vía», salvo por el piso recién declarado. Eso es falso para una columna `date` con año 10000.
- **Cómo se observa:** una asignación guardada con `inicio = DATE '10000-01-01'` es válida en la base y hoy debería producir el motivo `todavia-no-empieza`. Al serializarse como `10000-01-01`, falla `\d{4}` y `cualToca` detiene toda la pantalla, incluidas otras asignaciones correctas. Es el mismo radio de disponibilidad de D-110, pero por una entrada válida de la base que no está declarada ni probada.

---

### 4. MEDIO — La especificación afirma simultáneamente que hay dos y tres usos de `Date.UTC`

- **Qué está mal:** permanece una garantía universal de que las entradas que usan `Date.UTC` pasan por `diaBienEscrito`, aunque el párrafo inmediatamente posterior reconoce un tercer uso que no pasa por ella.
- **Evidencia:** `openspec/specs/aviso-inicio/spec.md`, requisito **Motivo cuando no hay botón**:
  - Párrafo del calendario:
    > «hoy las dos entradas que usan `Date.UTC` pasan antes por `diaBienEscrito`».
  - Párrafo nuevo del piso:
    > «Y son tres, no dos: `comoSiFueraUTC` toma su año de `Intl` y no pasa por la puerta».
  - `lib/aviso/regla.ts` repite que `diaDeLaSemana`, `instanteDe` y `comoSiFueraUTC` son los tres usos.
- **Regla que se rompe:** la especificación no puede servir como contrato inequívoco sobre la cobertura de la puerta única: una frase dice que todas las entradas de los dos usos están guardadas y la siguiente reconoce un uso adicional sin guarda.
- **Cómo se observa:** con el sondeo de `0099-12-31` usado al convertir `0100-01-01`, `comoSiFueraUTC` ejecuta el cálculo reinterpretado como 1999. El filtro termina descartándolo, pero contradice literalmente la garantía anterior y el control F4 citado por el propio comentario.

---

### 5. MEDIO — La especificación actualiza la suite a 65 casos y conserva otra afirmación de que son exactamente 58

- **Qué está mal:** el mismo contrato asigna dos tamaños incompatibles a `tests/unit/aviso.test.ts`.
- **Evidencia:** `openspec/specs/aviso-inicio/spec.md`:
  - Requisito **Asignación pendiente de aviso**:
    > «`tests/unit/aviso.test.ts`, 65 casos».
  - Tabla **Riesgos aceptados**, fila sobre la conversión de hora:
    > «qué cubren exactamente las 58 pruebas unitarias».
  - `openspec/specs/no-reportados/spec.md` confirma el total de 65 y desglosa los seis casos posteriores a N28.
- **Regla que se rompe:** la mitigación del riesgo de zonas horarias pretende declarar exactamente qué está versionado y probado, pero su propio conteo no identifica el conjunto vigente.
- **Cómo se observa:** ejecutar o enumerar la suite da 65 casos, no 58. La cifra vieja queda precisamente en la sección usada para decidir qué cobertura existe y qué debe quedar como característica futura.

---

### 6. MEDIO — El script promete errores controlados, pero su argumento interno puede producir un traceback antes de ejecutar el control

- **Qué está mal:** `--raiz` se consume sin comprobar que tenga valor, contradiciendo la promesa de que los errores salen con mensajes propios.
- **Evidencia:** `scripts/comprobar-guardias-integracion.py`:
  - Cabecera:
    > «Sale con 1 en cualquier otro caso […] Todos los mensajes, de éxito y de error, son nuestros».
  - Inicialización:
    ```python
    if "--raiz" in sys.argv:
        RAIZ = Path(sys.argv[sys.argv.index("--raiz") + 1]).resolve()
    ```
  - `tests/harness/prueba-comprobar-guardias.py` importa el módulo sin probar el análisis de argumentos.
- **Regla que se rompe:** el contrato de diagnóstico del propio guardarraíl y su afirmación de no fallar con errores ajenos.
- **Cómo se observa:** ejecutar:
  ```bash
  python3 scripts/comprobar-guardias-integracion.py --raiz
  ```
  termina con `IndexError: list index out of range`, antes de `main()`, en lugar de salir con 1 y un mensaje del control. Ninguno de los 13 casos lo detecta.
