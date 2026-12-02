# Revisión adversarial

- Fecha: 2026-11-30 17:00 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `<espacio-de-trabajo>/thibaut-tramo7-ronda2/encargo-thibaut-tramo7-ronda2-20261130-v1.md` · huella `7c91ad842669` · 11451 caracteres
- Archivo: `<espacio-de-trabajo>/thibaut-tramo7-ronda2/diff-correcciones-ronda1-9975426.diff` · huella `7f7e3e2d7c19` · 120131 caracteres
- Archivo: `<repositorio>/openspec/specs/no-reportados/spec.md` · huella `7c8c2221f493` · 38192 caracteres
- Archivo: `<repositorio>/openspec/specs/acceso/spec.md` · huella `007c9f6b27c4` · 85539 caracteres
- Archivo: `<repositorio>/openspec/specs/aviso-inicio/spec.md` · huella `1cb4fc787197` · 52560 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### ALTO — La matriz sigue sin probar los tres roles de aplicación, aunque el encargo declara cerrado el hallazgo

- **Qué está mal:** la corrección solo reconoce la ausencia; las cuentas continúan sin roles de aplicación y la batería puede pasar con etiquetas `consultor`, `supervisor` y `direccion` que no corresponden al estado probado.
- **Evidencia:**
  - `encargo-thibaut-tramo7-ronda2-20261130-v1.md`, inicio: **«Los diez están cerrados.»**
  - `diff-correcciones-ronda1-9975426.diff`, `openspec/specs/acceso/spec.md`, hunk alrededor de las 72 celdas: **«las 72 celdas no ejercitan los tres roles de la aplicación»** y **«ninguna tiene rol de aplicación»**.
  - El mismo diff no modifica `tests/base/prueba-matriz-permisos.py` para crear `public.usuario` o `public.usuario_rol`.
  - `openspec/specs/acceso/spec.md`, escenario **«tabla sin sus casos de consulta directa»**: exige intentos de insertar, editar y quitar **«con cada rol»**.
- **Regla que se rompe y fallo observable:** el escenario exige que la batería falle si no existe el caso con cada rol, pero el estado actual —tres cuentas sin ningún rol de aplicación— obtiene las 78 comprobaciones verdes. El nombre `…direccion.insertar` puede pasar sin que exista una dirección; por tanto, el requisito sigue incumplido y el hallazgo no está cerrado, solo documentado.

### ALTO — La comprobación ejecutable de las guardias es existencial, no “por cada suite”

- **Qué está mal:** el paso de CI considera correcta la comprobación cuando falla cualquier parte del directorio, por lo que una suite puede omitir su guardia mientras otra provoca el código distinto de cero esperado.
- **Evidencia:**
  - `.github/workflows/ci.yml`, paso **«La guardia de las suites de integración es ejecutable, no un comentario»**:
    ```sh
    if pnpm vitest run tests/integration; then
      ...
      exit 1
    fi
    echo "OK: la guardia se ejecutó y falló"
    ```
    Solo distingue éxito global de cualquier fallo global.
  - `tests/unit/guardia-integracion.test.ts`, patrón:
    ```ts
    /^describe\.runIf\(\s*EXIGIDA\s*\)/m
    ```
    El “nivel superior” se deduce únicamente por el inicio textual de línea.
  - `readme.md`, párrafo de las suites de integración: afirma que este paso demuestra que la guardia es **ejecutable** para toda suite.
- **Regla que se rompe y fallo observable:** una suite puede contener:
  ```ts
  if (false) {
  describe.runIf(EXIGIDA)("guardia inalcanzable", () => {});
  }
  ```
  La línea pasa el patrón porque comienza en la columna cero, pero nunca se ejecuta. Sin `CT_BASE_LOCAL`, esa suite puede saltarse en silencio; mientras la otra suite falle mediante I0 o I7, `vitest` devuelve código 1 y el paso imprime `OK`. Se rompe precisamente la regla de que **toda** suite debe ejecutar su guardia.

### ALTO — Los archivos declarados como contrato “al día” no corresponden al resultado del diff revisado

- **Qué está mal:** la versión completa de `acceso/spec.md` contiene una modificación que no está en el resultado mostrado del diff, contradiciendo el límite de revisión declarado.
- **Evidencia:**
  - `encargo-thibaut-tramo7-ronda2-20261130-v1.md`, sección **«El material»**: declara que `9975426` es la última corrección y que `4b0b584` solo añade D-117 y arrastra rangos de decisiones.
  - `diff-correcciones-ronda1-9975426.diff`, hunk de `openspec/specs/acceso/spec.md` alrededor de la línea 585, cuyo resultado dice:
    > «El ticket H-4 del recorte v5 no pide repetir estos casos... se agregan a su criterio con los tickets v5...»
  - Archivo completo `/Cursos/AI4Devs-finalproject/openspec/specs/acceso/spec.md`, requisito **«Separación por organización en la base»**:
    > «los tickets v5 ... ya los piden, uno a uno, en H-4.5 —P1, N1, P2, P4, P6, N23 a N27 y N32, once casos—»
- **Regla que se rompe y fallo observable:** no pueden ser simultáneamente el contrato completo correspondiente a `9975426` y un diff completo hasta ese mismo estado. Para abrir el tramo 8, una versión deja los once casos pendientes de agregarse y la otra afirma que H-4.5 ya los exige. El revisor no puede determinar qué regla gobierna ni garantizar que todos los cambios del contrato estén dentro del rango revisado.

### MEDIO — La validación de calendario se niega como cambio de comportamiento en el mismo material que la presenta como tal

- **Qué está mal:** se afirma simultáneamente que validar el calendario es uno de los cambios de comportamiento y que no es un cambio de comportamiento.
- **Evidencia:**
  - `encargo-thibaut-tramo7-ronda2-20261130-v1.md`, orden de sospecha, punto 3:
    > «Tres cambios de comportamiento: la validación de calendario...»
  - `openspec/specs/aviso-inicio/spec.md`, requisito **«Motivo cuando no hay botón»**, párrafo **«Y SE COMPRUEBA EL CALENDARIO»**:
    > «No se acotó el contrato, se cumplió: era una corrección, no un cambio de comportamiento.»
  - `lib/aviso/regla.ts`, `diaBienEscrito`: antes devolvía `2026-02-31`; ahora lanza.
- **Regla que se rompe y fallo observable:** con la entrada `"2026-02-31"`, la salida cambia de devolución normal a excepción. Que el comportamiento anterior incumpliera el contrato no elimina el cambio observable. Un llamador que antes continuaba ahora se detiene, exactamente como fija N22.

### MEDIO — El conteo vigente de `aviso.test.ts` es contradictorio

- **Qué está mal:** la especificación afirma 59 casos después de que el mismo diff deje documentados 63.
- **Evidencia:**
  - `openspec/specs/aviso-inicio/spec.md`, requisito **«Asignación pendiente de aviso»**:
    > «`tests/unit/aviso.test.ts`, 59 casos.»
  - `openspec/specs/no-reportados/spec.md`, requisito **«Clasificación de no reportados»**:
    > «N28 ... lleva esa suite a 59 casos».
  - `readme.md`, tabla de pruebas:
    > `tests/unit/aviso.test.ts` ... **63**.
  - `tests/unit/aviso.test.ts` añade N28 y, además, P28, N29, N30 y N31: cinco casos sobre los 58 anteriores.
- **Regla que se rompe y fallo observable:** la documentación que se declara “entera y al día” no coincide con la suite final. Una enumeración de Vitest devuelve 63 casos, no 59; el número 59 solo describe el estado intermedio posterior a N28 y anterior a los cuatro casos de calendario.

### MEDIO — `_FILA_AJENA` acepta bloques `VALUES` que PostgreSQL rechaza

- **Qué está mal:** el lector valida cada línea aisladamente y permite una coma opcional en todas, por lo que no comprueba los separadores entre filas.
- **Evidencia:**
  - `scripts/base/base_local.py`, `_FILA_AJENA`:
    ```py
    r"...\)\s*,?\s*(?:--.*)?$"
    ```
  - `esquemas_ajenos()`: aplica ese patrón línea por línea y agrega cada coincidencia sin comprobar si una fila no final llevaba coma.
  - Comentario de la misma función y `readme.md`: afirman que el lector **entiende el bloque** y coincide con lo que lee el motor.
  - Los casos N18 y N19 solo cubren una fila comentada y una línea que no tiene forma de fila.
- **Regla que se rompe y fallo observable:** este bloque es aceptado por `esquemas_ajenos()`:
  ```sql
  ajenos(esquema, categoria) AS (VALUES
    ('auth', 'servicio')
    ('storage', 'servicio')
  )
  ```
  Ambas líneas coinciden con `_FILA_AJENA` y se devuelven como dos esquemas, pero PostgreSQL rechaza el `VALUES` por falta de coma. También se admite una coma tras la última fila. Por tanto, el lector todavía puede leer algo que el motor no lee, y N18/N19 no detectan ese caso.

## Sospecha no elevable a hallazgo con el material aportado

- **Años 0000–0099 y `Date.UTC`:** `diaDeLaSemana` e `instanteDe` pasan el año numérico directamente a `Date.UTC`. JavaScript interpreta los años 0–99 como 1900–1999; por ejemplo, un `0000-02-29` aceptado como bisiesto proléptico acabaría tratado como 1900 y reparado a marzo. Esto contradiría la afirmación de que pasar antes por `diaBienEscrito` elimina toda reparación. No lo elevo a hallazgo porque la definición completa de `FECHA_VALIDA` no aparece en el diff y no se puede confirmar con el material dado si admite esos años.
