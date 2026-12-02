# Revisión adversarial

- Fecha: 2026-11-30 14:20 EST
- Perfil: `openai` · protocolo `openai-responses`
- Modelo pedido: `gpt-5.6-sol` · modelo que respondió: `gpt-5.6-sol`
- Archivo: `thibaut-tramo7-ronda1/diff-tramo7-35337f4.diff` · huella `a11a09aee9a8` · 226938 caracteres
- Archivo: `<repositorio>/openspec/specs/no-reportados/spec.md` · huella `4719c9a56246` · 36534 caracteres
- Archivo: `<repositorio>/openspec/specs/acceso/spec.md` · huella `2483fbb88e48` · 82653 caracteres
- Archivo: `<repositorio>/openspec/specs/aviso-inicio/spec.md` · huella `4ac257a0c914` · 48687 caracteres
- Naturaleza: opinión de un modelo, no veredicto. No bloquea nada.

---

## Hallazgos

### 1. **ALTO — La sentencia de edición pide también `SELECT`, no un solo privilegio**
`tests/base/prueba-matriz-permisos.py`, función `orden()`:

```python
update {tabla} set {columna} = {columna} where false;
```

En PostgreSQL, leer `{columna}` en el lado derecho exige `SELECT` sobre ella además de `UPDATE`. Por tanto, la afirmación central de B2 —«cada sentencia pide un solo privilegio»— sigue siendo falsa para editar.

Hoy no se manifiesta porque `authenticated` ya tiene `SELECT`, pero si mañana se concede `UPDATE` y se revoca `SELECT`, P4 seguirá obteniendo `permission denied` y concluirá erróneamente que `UPDATE` continúa cerrado. Es exactamente la familia de falso verde que B2 pretendía eliminar.

Puede evitarse la lectura de la columna con una asignación constante, por ejemplo:

```sql
UPDATE tabla SET columna = NULL WHERE false;
```

---

### 2. **ALTO — `parametroVigente` no rechaza fechas imposibles como afirma su contrato**
`lib/no-reportado/regla.ts`, filtro de candidatos de `parametroVigente()`.

La función llama a `diaBienEscrito`, pero esa pieza solo valida la forma. La propia especificación de `aviso-inicio` reconoce que acepta valores como `2026-02-30`. Por tanto, este texto nuevo es falso:

> «Una `vigente_desde` imposible sí lanza».

Por ejemplo, el 1 de marzo una lista con `2026-02-28` y `2026-02-31` considera ambas anteriores a hoy y el orden textual hace ganar la fecha inexistente. No lanza.

Que PostgreSQL no pueda producirla reduce la vía de entrada, pero no corrige el contrato declarado de una función exportada que recibe listas, ni satisface F4 respecto de todo su dominio. Hace falta validar el calendario o acotar explícitamente el contrato a fechas ya materializadas por PostgreSQL.

---

### 3. **ALTO — El nuevo P3 todavía no aísla la restrictiva de `organizacion`**
`tests/base/prueba-separacion-datos.py`, consulta `SEPARACION` y bloque P3.

P3 elimina **todas** las políticas cuyo `qual` contiene `es_mi_organizacion`, incluidas la restrictiva y la permisiva de `organizacion`, y después crea una permisiva abierta. Eso prueba el efecto conjunto de las políticas eliminadas, no que la restrictiva sea la causa del aislamiento.

Queda este falso verde específico:

1. La restrictiva de `organizacion` se vuelve ineficaz, por ejemplo `USING (true)`.
2. Su permisiva propia sigue filtrando por organización.
3. Los casos normales continúan viendo cero filas ajenas.
4. P3 elimina la permisiva que realmente filtraba, añade la abierta y ve la fila ajena.
5. P3a solo comprueba que existe alguna restrictiva.

La batería queda verde aunque la restrictiva no separe. Para aislarla hay que abrir o sustituir primero las permisivas manteniendo la restrictiva —la fila ajena debe seguir oculta— y solo después quitar la restrictiva —debe aparecer—.

Además, `openspec/specs/acceso/spec.md` sigue diciendo que P3 lo consigue «quitada la restrictiva», cosa que el código ya no hace.

---

### 4. **MEDIO — `esquemas_ajenos()` todavía puede degradarse parcialmente y en silencio**
`scripts/base/base_local.py`, función `esquemas_ajenos()`:

```python
re.findall(r"\(\s*'([^']+)'", bloque.group(1))
```

El lector no entiende realmente el `VALUES`; extrae cualquier texto con esa forma, incluso dentro de comentarios. Por ejemplo:

```sql
-- ('mi_esquema', 'categoria')
```

PostgreSQL ignora esa fila, pero `esquemas_ajenos()` incluye `mi_esquema`. Desde ese momento la comprobación SQL trataría sus tablas como negocio mientras las dos baterías Python las excluirían silenciosamente. P2 tampoco las detectaría porque nunca entrarían en su catálogo.

La corrección B7, por tanto, no garantiza todavía una única fuente semántica ni que una lectura parcial se detenga. Conviene obtener la lista ejecutando una consulta compartida o usar un formato estructurado cuyo parser rechace comentarios o filas no comprendidas.

---

### 5. **MEDIO — La guardia de integración puede satisfacerse con un comentario**
`tests/unit/guardia-integracion.test.ts`.

La comprobación busca expresiones regulares sobre el texto bruto:

```ts
/CT_INTEGRACION_EXIGIDA/
/describe\.runIf\(\s*EXIGIDA\s*\)/
```

Una suite sin guardia pasa si su cabecera contiene, por ejemplo:

```ts
// Esta suite debería usar describe.runIf(EXIGIDA)
```

También pasa si la expresión está en código muerto o dentro de un bloque que a su vez se salta. Por ello B8 no garantiza que cada suite tenga una guardia ejecutable fuera del `skipIf`, aunque no pase por vacío cuando el directorio está vacío.

La comprobación debería analizar la sintaxis o ejecutar cada suite en una configuración donde `CT_INTEGRACION_EXIGIDA=1` y `CT_BASE_LOCAL` esté ausente, exigiendo que falle su I0.

---

### 6. **MEDIO — La suite de integración puede quedar verde dejando cuentas de autenticación**
`tests/integration/separacion.test.ts`, `afterAll()`.

La eliminación de cuentas ignora por completo el estado HTTP:

```ts
await fetch(`${env.API_URL}/auth/v1/admin/users/${id}`, {
  method: "DELETE",
  ...
});
```

`fetch` no lanza ante un 401, 500 o 503. La suite puede terminar verde aunque ninguna cuenta se haya eliminado, contradiciendo su afirmación de que las quita al terminar y reabriendo en esta batería la clase de defecto tratada en B5.

Además, si uno de los `psql()` de limpieza lanza antes, el bucle que elimina cuentas ni siquiera se ejecuta. La limpieza de base y autenticación debería ir en bloques independientes, comprobar cada respuesta y convertir cualquier resto en fallo de la suite.

---

### 7. **MEDIO — La corrección B6 no llegó a la especificación gobernante**
`openspec/specs/acceso/spec.md`, límite de la matriz:

> «el rol de la aplicación viaja en el pase, no en la conexión»

La revisión interna y `prueba-matriz-permisos.py` dicen correctamente lo contrario: el pase solo aporta `authenticated`; el rol de aplicación se consulta en `usuario_rol`, y esas cuentas ni siquiera tienen fila allí.

Por tanto, B6 figura como corregido mientras una de las tres especificaciones aprobadas conserva exactamente la afirmación falsa que lo originó. Debe sustituirse por el límite real: las 72 celdas solo ejercitan el privilegio del rol de base y los nombres de rol no corresponden a roles de aplicación establecidos.

---

### 8. **MEDIO — El refactor de `aviso/regla.ts` sí cambió comportamiento**
`lib/aviso/regla.ts`, `partesEnZona()`.

Antes, un `Date` inválido llegaba a `Intl.DateTimeFormat`, caía en el `catch` y se informaba como zona inexistente. Ahora se detecta antes y devuelve un error distinto:

```ts
if (Number.isNaN(instante.getTime())) {
  throw new Error("El instante ... no es una fecha válida...");
}
```

La corrección es razonable, pero contradice las afirmaciones de `aviso-inicio/spec.md`, `prompts.md` y la revisión interna de que el comportamiento no cambió. Los 58 casos antiguos siguieron verdes precisamente porque ninguno cubría esa entrada; N21 está en la suite nueva de no reportados.

Debe documentarse como cambio deliberado de comportamiento y, si la garantía corresponde también al módulo de avisos, añadir allí su regresión. El verde de los 58 casos no prueba equivalencia total.

---

### 9. **MEDIO — La mitigación documental de B10 no es obligatoria**
`tests/base/prueba-no-reportado.py`, firma de `rechaza()`:

```python
def rechaza(..., motivo: str = "", ...)
```

La especificación de `no-reportados` afirma:

> «Lo que cierra la puerta hacia adelante es el `motivo` obligatorio en `rechaza()`».

No es obligatorio: conserva un valor por defecto vacío y muchos casos pueden seguir aceptando cualquier error. Solo se endurecieron llamadas concretas de parámetros. La mitigación debe describirse con ese alcance o la API debe exigir `motivo`, separando explícitamente los pocos casos que de verdad necesiten aceptar cualquier rechazo.

---

### 10. **BAJO — Permanecen conteos y referencias documentales incompatibles con el tramo**
En `readme.md`:

- La cabecera todavía dice **23 tickets** y enlaza el recorte v4, mientras `docs/trazabilidad/README.md` y D-114 dicen **24 tickets** y recorte v5.
- La fila de `tests/unit/no-reportado.test.ts` dice **44 casos**, pero el archivo contiene 45 y la descripción del tramo también afirma 45.

No afecta al producto, pero contradice la pretensión de trazabilidad exacta del tramo.
