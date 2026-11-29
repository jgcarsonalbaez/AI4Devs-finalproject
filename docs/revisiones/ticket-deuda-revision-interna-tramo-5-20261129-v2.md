# Ticket de deuda — los seis hallazgos diferidos del tramo 5, y cuatro candidatos del tramo 6

> **Versión 2 · domingo 29/11/2026.** Fecha verificada con `date` y `python3`. Sustituye a la
> **v1** (`ticket-deuda-revision-interna-tramo-5-20261128-v1.md`), que **no se pisa** y queda en
> esta misma carpeta: el entregable se versiona, no se reescribe.
>
> **Qué cambia respecto de la v1:** nada de los seis hallazgos del tramo 5 —no se tocó ni una
> palabra—, y se añade la sección **«Cuatro candidatos del tramo 6»** con los números 7 a 10, más el
> conteo del cierre puesto al día. El título dice ahora lo que el documento cubre. El candidato **10
> ya está hecho** y se deja escrito para que se vea cerrado, no olvidado.
>
> **Origen, porque ningún elemento nuevo se crea sin declararlo.** Este ticket no deriva de una
> historia del backlog. Nace del **paso 7 del control G6** —la revisión interna de las correcciones
> antes de pagar la ronda siguiente— aplicado a la ronda 1 del tramo 5. Su fuente es
> `tramo-5-hu-01.3-hu-02.1-hu-06.2-entrada-roles-regla-ronda1-revision-interna.md`, en esta misma
> carpeta: **el informe es la evidencia y este ticket no la repite entera, la hace accionable.**
>
> **Decisión de la Dirección (28/11/2026):** de los diez hallazgos de la primera revisión interna,
> el **1, 2, 3 y 8** se corrigieron dentro del tramo 5; los **seis** que quedan —4, 5, 6, 7, 9 y
> 10— van a este ticket propio. **No bloquean el PR del tramo 5**, y eso es parte de la decisión.
>
> **Dónde toma su identificador.** Este documento es la ficha de trabajo. El número de ticket y su
> fila en la cadena los recibe en **los tickets v5**, que por D-99 se escriben con el PRD v9 antes
> del tramo 8 (miércoles 02/12/2026). No se le inventa aquí un `H-n` ni se tocan los totales
> declarados de la cadena (30 tickets en el plan, 23 en el recorte de la entrega): eso es un cambio
> de alcance que no pidió ningún ticket de este tramo.

---

## Ficha

| Campo | Valor |
|---|---|
| Tipo | **Bug** (cuatro) + **Test** (dos: los hallazgos 4 y 5) |
| Criterios heredados | **Ninguno.** No hace verdad ningún criterio de aceptación: endurece pruebas y corrige textos que afirman más de lo que sostienen |
| Depende de | Nada. Los seis se pueden trabajar sobre `feature/entrega-1-JC` una vez unido el PR del tramo 5 |
| Talla | **M**, con una advertencia: cuatro de los seis son de texto o de una línea; los que cuestan son el **4** y el **5**. Si al abordar el 5 la medición por `pid` y el centinela pasan de media jornada, **se parte**: el 5 queda solo y los otros cinco caben en S |
| Prioridad sugerida | **4 y 5 primero** (son los que hacen que una prueba diga verde sin probar lo que dice); 9 después; 6, 7 y 10 son de cierre |

**Dos de los seis traen evidencia por mutación de la segunda revisión interna (28/11), más dura que
la descripción original.** Está marcada abajo como «Evidencia nueva». No hay que volver a
investigar ninguno de los seis.

---

## 1 · Hallazgo 4 — MEDIO · las nueve celdas de la matriz y N30

**Archivo:** `tests/base/prueba-usuario-rol.py`

> **D-108 (28/11/2026) le pone orden a este hallazgo, y lo pone primero.** La Dirección decidió que
> HU-02.4 exige las **nueve celdas por tabla**, no una muestra — y que las 45 celdas de las otras
> cinco tablas se amplían **después** de corregir este hallazgo, nunca antes: mientras `rechaza()`
> dé por bueno cualquier error, cada celda nueva es un verde falso. Así que este hallazgo deja de
> ser solo deuda: es la condición previa de un trabajo ya decidido para el tramo 7.

**Qué está mal, dos cosas en el mismo caso:**

1. **Las nueve celdas nuevas pasan igual con los privilegios abiertos.** `rechaza()` (línea 203) da
   por bueno *cualquier* error, y las celdas de editar y quitar las rechazaría el disparador si el
   privilegio se abriera. La prueba no distingue «lo rechazó el privilegio» de «lo rechazó otra
   cosa».
2. **N30 no puede detectar una celda que falte.** El conjunto `faltan` (línea 476) se construye del
   **mismo diccionario `OPERACIONES`** (línea 457) que genera los casos: quitar una operación
   encoge los dos lados de la resta y el caso sigue pasando.

**Evidencia nueva (mutación, 28/11):** quitando `"quitar"` de `OPERACIONES`, **N30 pasa en verde
imprimiendo «6 de 9 celdas»** —el formato de la línea 479—, o sea **el veredicto contradice el dato
que él mismo imprime**. Es peor de lo que decía la descripción original. *Comprobado contra el
código, no tomado del informe: `faltan` y `OPERACIONES` son el mismo diccionario.*

**Qué regla se rompe.** `openspec/specs/acceso/spec.md` afirma que las celdas «se rechazan con
`permission denied`, así se ve que "Cambia: nadie" se cumple por privilegio». Hoy es cierto, pero
**la batería no lo comprueba**: si mañana deja de serlo, nada se pone rojo.

**Corrección mínima:**
- Exigir que el mensaje del rechazo sea `permission denied`, no cualquier error.
- Construir el conjunto esperado de N30 **desde la lista literal de la especificación**, no del
  diccionario que genera los casos.
- Con su comprobación de control: quitada una operación, N30 debe ponerse rojo nombrándola.

---

## 2 · Hallazgo 5 — MEDIO · la prueba de concurrencia da verde por casualidad y rojo por lentitud

**Archivo:** `tests/base/prueba-candados-concurrencia.py`

**Qué está mal, cuatro cosas:**

1. **`bloqueadas()` (línea 148) cuenta cualquier backend del clúster esperando cualquier candado**,
   no los de esta prueba.
2. **`manda()` (línea 128) no lee nada**, así que si `psql` tarda más que las esperas los dos casos
   positivos pasan **con las sesiones sin haber hecho nada**.
3. **`"deadlock"` (líneas 206 y 212) depende de `lc_messages`**: con el servidor en otro idioma, la
   afirmación cambia de significado.
4. **La limpieza es condicional** (`finally`, líneas 183 y 213), a diferencia de sus pruebas
   hermanas, que trabajan en transacciones deshechas.

**Evidencia nueva (28/11):** lanzando una espera de candado **ajena** —dos sesiones peleando por un
candado de aviso—, la prueba **cae a 2 de 3 con P1 en rojo**. El contador es de todo el clúster:
confirmado, no supuesto.

**Corrección mínima:**
- Filtrar `bloqueadas()` por los `pid` de las dos sesiones de la prueba.
- Pedir un centinela y **leerlo** antes de medir, para saber que la sesión llegó donde se cree.
- Afirmar **la salida esperada**, en vez de la ausencia de una palabra que depende del idioma.

**⚠️ Dependencia que hay que respetar al corregirlo.** De este hallazgo depende la fuerza de **P2**
de esta misma prueba. Por eso el hallazgo 2 solo pudo corregirse **en los textos**: se retiró la
afirmación de que la prueba observa la espera, en vez de añadir una medición que con `bloqueadas()`
tal como está no valdría. **Al corregir este hallazgo, P2 puede recuperar la medición** — y la
cabecera de la prueba y la especificación ya dicen que podrá. Mientras no se corrija, la
exclusividad se apoya en la matriz de compatibilidad del motor y **no** en nuestra prueba, que es lo
que los textos declaran hoy.

---

## 3 · Hallazgo 9 — MEDIO · el comentario del SQL afirma un orden que PostgreSQL no garantiza

**Archivo:** `supabase/migrations/20261127140000_usuario_rol.sql`, líneas **28**, **215** y **258**

**Qué está mal.** Los comentarios dicen «la comprobación del argumento va **ANTES** que la del rol»
y «El argumento primero». En una función SQL el motor **puede evaluar `tengo_rol` primero**: el
orden no se garantiza. Lo que de verdad hace correcta la corrección es que **`FALSE AND …` es
`FALSE`**.

Y en el disparador de `usuario_rol`, **un `DELETE` no toma candado sobre `public.usuario`**: el
conflicto que importaba era con el `KEY SHARE` de **otra** transacción.

**Qué regla se rompe.** El resultado es correcto —verificado en el motor— pero **el mecanismo
declarado no es el que opera**, y una guarda futura que dependiera del orden quedaría sin
protección.

**Corrección mínima:** redactar el comentario por la semántica del `AND`.

**⚠️ Al corregirlo, acotar por disparador — esto ya nos costó una corrección.** La segunda revisión
interna encontró que la especificación había **ampliado** este mismo mecanismo mientras el control
estaba diferido: *un control diferido no se amplía mientras está diferido*. «Las llaves foráneas de
la propia escritura dejan un `FOR KEY SHARE`» es cierto para **`comprobar_roles_de_asignacion`** (es
`AFTER`, y el disparador de integridad corre antes) y **no** para **`impedir_quitar_rol_en_uso`**
(`BEFORE DELETE OR UPDATE`, cuya escritura no toma `KEY SHARE` sobre `public.usuario`).

---

## 4 · Hallazgo 6 — MEDIO · «62 casos» cuando son 74

**Archivo:** `openspec/specs/acceso/spec.md`, la frase que cierra
``​`tests/base/prueba-usuario-rol.py`, 62 casos)``

**Qué está mal.** Son **74**. Verificado hoy, 28/11: `prueba-usuario-rol.py` da **74 de 74**. La
especificación hermana sí se puso al día (43 → 45).

**Nota sobre el ancla.** El informe interno la citaba en la línea **644**; hoy está en la **683**,
porque el archivo se editó después. **El ancla es el texto, no el número de línea** — y que la línea
se haya movido es precisamente por qué.

**Corrección mínima:** un número.

**De quién es la culpa, para que no se repita:** lo caza el **paso 2 de G6** —buscar el texto viejo
en todo el repositorio con `grep`, no a ojo—, que es el que falló aquí.

---

## 5 · Hallazgo 7 — MEDIO · `referencias.txt` cambia una afirmación falsa por otra

**Archivo:** `scripts/referencias.txt`, línea **21**

**Qué está mal.** El texto nuevo dice que el código y las migraciones citan en sus cabeceras «**desde
el tramo 5**». Es falso: la migración de `organizacion` (tramo 2) **ya citaba** la especificación, la
de `usuario` citaba su prueba, y `lib/datos/separacion.ts` cita **desde el tramo 3**.

**Por qué nadie lo detecta.** `scripts/referencias.txt` **no está en `[vivos]`**, así que el
verificador no revisa lo que ese archivo afirma.

**Corrección mínima:** quitar la fecha. El motivo de la exclusión no la necesita.

---

## 6 · Hallazgo 10 — NIT · el JSDoc de `cerrar` quedó colgado del tipo nuevo

**Archivo:** `lib/sesion/vigente.ts`, línea **222**

**Qué está mal.** `export type ResultadoDeCerrar` se insertó **entre** el bloque de documentación de
`cerrar` —el que lleva su límite declarado sobre la revocación— y la función (línea 231). El tipo
queda con dos comentarios y **`cerrar` sin ninguno**.

**Corrección mínima:** mover el tipo arriba del bloque.

---

## Nota que viaja con el ticket, y no es ninguno de los seis

**Sospecha que el revisor no dio como hallazgo, y que vence en HU-06.3.**
`vencimientoDelMargen` sigue derivando el inicio comprometido de un **segundo instante**, mientras
`clasificar` ya lo deriva de `recibidoEn`. Hoy **nadie las llama a las dos**, así que no hay fallo
que señalar. Pero si HU-06.3 le pasa un instante a una y otro a la otra, **se reabre la puerta que
N22 cerró**. Queda escrito aquí para que quien tome HU-06.3 lo lea antes, no después.

---

## Cuatro candidatos del tramo 6 (añadidos en la v2, domingo 29/11/2026)

> **De dónde salen, porque ningún elemento nuevo se crea sin declarar su origen.** Los tres se
> vieron al responder la **ronda 1 del tramo 6**
> (`docs/revisiones/tramo-6-h-3-hu-02.2-hu-07.1-no-reportado-ronda1-respuesta.md`), y **ninguno** lo
> pide un hallazgo de esa ronda: entran aquí por el **paso 4 del control G6**, la corrección mínima,
> que manda anotar lo que va más allá del hallazgo en vez de meterlo en la ronda.

### 7 · La misma forma del hallazgo 1 del tramo 6 existe en otras dos reglas — ALTO, pide decisión

**Archivo:** `supabase/migrations/20261127140000_usuario_rol.sql` (regla `asignacion_por_rol` y
función `public.puedo_ver_asignacion(uuid)`).

La ronda 1 del tramo 6 encontró que `no_reportado_por_rol` autorizaba por el **vínculo**
(`a.supervisor_id = auth.uid()`) sin pedir el rol, y que por eso un antiguo supervisor con solo rol
consultor seguía viendo no reportados, contra D-62. Corregido ahí. **La misma forma está en dos
sitios más:**

- `asignacion_por_rol`: `auth.uid() IN (consultor_id, supervisor_id) OR tengo_rol('direccion')`.
- `puedo_ver_asignacion(uuid)`: la misma condición, y de ella depende `aviso_inicio_por_rol`.

**Por qué NO se corrigió de paso:** para `asignacion` y `aviso_inicio` la semántica **puede** ser la
querida —el consultor sí ve su propia asignación y su propio aviso—, así que exigir el rol podría
quitarle acceso a quien debe tenerlo. Eso **se decide, no se supone**.

**Lo que hay que responder:** ¿un antiguo supervisor, ya sin el rol, debe seguir viendo las
asignaciones que supervisó y sus avisos, o no? Si la respuesta es «no», la corrección es la misma del
tramo 6 y necesita su caso con control, como N26b y P16b.

### 8 · La limpieza de la prueba de integración se detiene en el primer error — MEDIO

**Archivo:** `tests/integration/sesion.test.ts`.

Su limpieza es **una sola sentencia**, así que un fallo a mitad deja el resto sin hacer. Es la misma
familia del hallazgo 11 de la ronda 1 del tramo 6, que sí se corrigió en las cuatro pruebas de
`tests/base/` con `limpiar()` de `scripts/base/base_local.py`; esta quedó fuera porque el hallazgo no
la nombraba.

**Evidencia, y es honesta sobre su límite:** el caso **I2** falló **una vez**, justo después de una
corrida cuya limpieza había abortado y dejado estado atrás, y pasó las **dos** siguientes sobre base
limpia. No se llama intermitente sin más evidencia; lo que sí se sabe es la forma de la limpieza.

**Corrección sugerida:** partir la limpieza y comprobar cada paso, con el equivalente de
`limpieza_incompleta()` para que un fallo ponga la prueba en rojo y no en silencio.

### 9 · La carrera de medianoche de P25, en `prueba-usuario-rol.py` — MEDIO

**Archivo:** `tests/base/prueba-usuario-rol.py`, líneas del `hoy` y del caso **P25**.

Es la misma familia del hallazgo 8 de la ronda del tramo 6, que sí se corrigió en
`prueba-no-reportado.py` (casos P2 y P6). Aquí **`hoy` se lee en una transacción aparte y decide qué
zona discrimina**; el caso corre después, en otra transacción, con `current_date`. Si pasa la
medianoche de alguna de las dos zonas o del servidor entre las dos llamadas, P25 se pone rojo con el
código correcto. En la ronda del tramo 6 solo se corrigió **el comentario** de ese fichero, no la
carrera.

**Por qué NO se corrigió de paso:** es **preexistente del tramo 5** y ningún hallazgo de la ronda lo
pedía; reestructurar P25 no es corrección mínima, porque la elección de zona decide **cuál sentencia
se manda**, y moverla dentro de la transacción cambia la forma del caso. Lo cazó la revisión interna
del paso 7 (29/11/2026).

**Corrección sugerida:** volver a leer las fechas **dentro** de la transacción del caso y, si la
relación entre la zona y el servidor ya no es la que se supuso, decir que el caso **no discrimina**
en vez de fallar. Así nunca se pone rojo por la razón equivocada.

### 10 · `prueba-acceso-organizacion.py` limpiaba con `psql_ok` — ✅ HECHO el 29/11/2026

Se dejó anotado aquí y **se corrigió en la misma sesión**, porque al tapar la fuga de cuentas había
que tocar ese mismo `finally` y dejar `psql_ok` al lado de `limpiar()` era incoherente.

Era la **cara opuesta** del hallazgo 11 del tramo 6: no un fallo que se calla, sino uno que **se lleva
por delante más de lo que le corresponde**. `psql_ok` termina el proceso con `sys.exit`, y dentro de
un `finally` eso tapaba el resultado de los 40 casos que la prueba fue a averiguar. Control **F4**: un
fallo tiene radio, y el radio es parte del diseño. Ahora usa `limpiar()`. **Queda escrito en vez de
borrado** para que se vea que se cerró, no que se olvidó.

---

## Cierre

**Conteo:** 6 hallazgos del tramo 5 · **4 candidatos del tramo 6** (7, 8, 9 y 10), de los cuales el
**10 ya está hecho** · 2 con evidencia nueva por mutación (4 y 5) · 1 dependencia entre hallazgos
declarada (el 5 manda sobre P2) · 1 aviso de control diferido (el 9 del tramo 5) · 1 nota que no es
hallazgo. **Quedan pendientes 9: los 6 del tramo 5 y los candidatos 7, 8 y 9.** Ninguno de los seis
del tramo 5 bloquea su PR, y ninguno de los nuevos bloquea el del tramo 6. El candidato **7 es el
único que pide una decisión de la Dirección antes de poder trabajarse.**

**Lo que este ticket NO incluye, y está decidido así:** los hallazgos 1, 2, 3 y 8, corregidos dentro
del tramo 5 el 28/11 con la prueba vista fallar primero en cada uno; y los once hallazgos de la
segunda revisión interna, de los que diez se corrigieron el mismo día y uno —el orden de los
motivos— lo decidió la Dirección en dos pasos y está en el código.
