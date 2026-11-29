# Revisión interna de las correcciones — ronda 1, tramo 5 (G6, paso 7)

- Fecha: 27/11/2026
- Quién: agente sin el contexto de la sesión, con las mismas instrucciones que usa Thibaut.
- Qué revisó: solo los cambios de las correcciones de la ronda 1, más las dos especificaciones
  completas y los archivos finales del árbol de trabajo.
- **No sustituye a Thibaut.** Es el paso 7 del control G6: revisar las correcciones antes de pagar
  la ronda siguiente.
- Estado: **el hallazgo 1 está corregido (28/11/2026); los otros nueve quedan abiertos.** El 1 se
  corrigió aquí porque es el único que es un defecto de cálculo en el código; los demás son texto,
  pruebas y robustez, y esperan la decisión de la Dirección sobre dónde se trabajan (ver el corte
  del día). La corrección del 1 está contada en la respuesta de la ronda, sección «Revisión interna
  de las correcciones»: sondeo a un día a cada lado, caso **P6c** con Auckland visto fallar primero,
  y un barrido propio de 10.200 casos en 16 zonas con 0 diferencias — y 10, todas en Auckland y
  Chatham, al volver a media jornada, que es la comprobación de que el cero no es ciego.

## Lo que el revisor ejecutó, no solo leyó

`pnpm test` (150/150), `next build` sin variables, `next start` con y sin variables,
`correr-validaciones.py`, `prueba-usuario-rol.py` (74/74), `prueba-candados-concurrencia.py` (3/3),
y dos experimentos propios: un barrido por fuerza bruta de la regla de la hora contra una
referencia (12 zonas con horario de verano, 2.445 casos) y la secuencia de candados con varios
modos. Todo lo nuestro dio verde, y aun así encontró un defecto de cálculo que nuestra corrección
no corrigió y tres pruebas que no prueban lo que dicen.

## Hallazgos

| # | Sev. | Hallazgo | Por qué importa |
|---|---|---|---|
| 1 | ALTO | **La corrección de la hora repetida arregla Madrid y deja el mismo defecto en las zonas a UTC+12 o más.** La ventana de ±12 h no contiene el cambio de hora cuando el desfase llega a +12: el punto de sondeo real es `instante + desfase − 12 h`, y con +13 ya cae del otro lado. `Pacific/Auckland`, 02:30 del 05/04/2026, da `2026-04-04T14:30Z` y la primera ocurrencia es `13:30Z`. Barrido: el algoritmo viejo difería en 22 casos de 2.445, el nuevo difiere en **8**, y los ocho son Auckland y Chatham | Rompe el Vocabulario igual que antes, y además **la frase que la corrección escribió en la spec** («una ventana que contiene el cambio») es falsa para +12, +13 y +14. Corrección mínima: sondear a ±24 h —con eso el barrido baja a 0 diferencias— y un caso con una zona a +12 o más, porque P6b con Madrid no discrimina |
| 2 | ALTO | **`prueba-candados-concurrencia.py` no fija el modo del disparador.** Los modos van escritos a mano en la prueba; no lee el cuerpo de la función ni dispara ningún disparador. Repetida la misma secuencia con `for key share` y `for share`, **los dos casos positivos pasan igual**, y esos modos no excluyen nada | Tres textos nuestros afirman lo que no se sostiene: la cabecera de la prueba («falla si alguien vuelve a poner `FOR UPDATE`» — no falla), el comentario de la migración («lo fija esta prueba» — no lo fija; lo fija la fila 19 de la validación, comprobado recreando la función con `FOR UPDATE`) y la frase nueva de la spec («no hay espera ni aborto **y** la exclusión se conserva» — las dos no pueden ser ciertas: dos `FOR NO KEY UPDATE` sí se esperan, y por eso excluyen). La propia cabecera de la prueba dice lo contrario de la spec |
| 3 | ALTO | **La corrección del cierre no tiene ninguna prueba sobre la línea corregida.** El defecto estaba en que `accionDeCerrar` desviaba en los tres casos; P10, N10 y N11 ejercitan `textoDelCierre`, que es una tabla de correspondencias. `grep -rn "accionDeCerrar" tests/` → sin resultados | Si alguien repone el `redirect` incondicional, las 150 unitarias siguen en verde y el escenario «el cierre falla y la sesión sigue abierta» vuelve a estar roto. Es justo lo que la respuesta de la ronda advierte para otro hallazgo: una prueba que respalda una corrección y pasa a la primera prueba otra cosa |
| 4 | MEDIO | **Las nueve celdas nuevas de la matriz pasan igual con los privilegios abiertos, y N30 no puede detectar una celda que falte.** `rechaza()` da por bueno cualquier error, y las celdas de editar y quitar las rechazaría el disparador si el privilegio se abriera. Y `faltan` se construye del mismo diccionario que genera los casos: quitar una operación encoge los dos lados y N30 sigue pasando | La afirmación nueva de la spec («se rechazan con permission denied, así se ve que "Cambia: nadie" se cumple por privilegio») es cierta hoy pero la batería no la comprueba. Corrección mínima: exigir que el mensaje sea `permission denied`, y construir el conjunto esperado de N30 desde la lista literal de la spec |
| 5 | MEDIO | **La prueba de concurrencia puede dar verde por casualidad y rojo por lentitud.** `bloqueadas()` cuenta cualquier backend del clúster esperando cualquier candado; `manda()` no lee nada, así que si psql tarda más que las esperas los dos casos positivos pasan con las sesiones sin haber hecho nada; `"deadlock"` depende de `lc_messages`; y la limpieza es condicional, a diferencia de sus hermanas, que trabajan en transacciones deshechas | Corrección mínima: filtrar por los `pid` de las dos sesiones, pedir un centinela y leerlo antes de medir, y afirmar la salida esperada en vez de la ausencia de una palabra |
| 6 | MEDIO | **La especificación de acceso sigue diciendo «62 casos»; son 74** (`openspec/specs/acceso/spec.md:644`). La hermana sí se puso al día (43 → 45) | Lo caza el paso 2 de G6, que es el que falló aquí |
| 7 | MEDIO | **`scripts/referencias.txt` cambia una afirmación falsa por otra.** El texto nuevo dice que el código y las migraciones citan «desde el tramo 5»: la migración de `organizacion` (tramo 2) ya citaba la spec, la de `usuario` citaba su prueba, y `lib/datos/separacion.ts` cita desde el tramo 3 | Nadie lo detecta porque `scripts/referencias.txt` no está en `[vivos]`. Corrección mínima: quitar la fecha; el motivo de la exclusión no la necesita |
| 8 | MEDIO | **`register()`, la función que el entorno llama, no tiene prueba.** Las pruebas importan solo `comprobarConfiguracion`. Next llama a `register` tras comprobar `if (instrumentation?.register)`: si se renombra o se pierde el export, el entorno **omite el hook en silencio** | Vuelve el defecto corregido con todas las pruebas en verde. Corrección mínima: un caso que llame a `register()` con el entorno sustituido, o al menos que afirme que el export existe |
| 9 | MEDIO | **El comentario afirma un orden de evaluación que PostgreSQL no garantiza.** «La comprobación del argumento va ANTES que la del rol» y «el argumento primero»: en una función SQL el motor puede evaluar `tengo_rol` primero. Lo que hace correcta la corrección es que `FALSE AND …` es `FALSE`. Y en el disparador de `usuario_rol`, un `DELETE` no toma candado sobre `public.usuario`: el conflicto que importaba era con el `KEY SHARE` de **otra** transacción | El resultado es correcto —verificado en el motor— pero el mecanismo declarado no es el que opera, y una guarda futura que dependiera del orden quedaría sin protección. Corrección mínima: redactarlo por la semántica del `AND` |
| 10 | NIT | **El bloque de documentación de `cerrar` quedó colgado del tipo nuevo.** `export type ResultadoDeCerrar` se insertó entre el JSDoc de `cerrar` —el que lleva su límite declarado sobre la revocación— y la función | El tipo queda con dos comentarios y `cerrar` sin ninguno. Corrección mínima: mover el tipo arriba del bloque |

## Lo que el revisor comprobó y está bien

Queda escrito para no volver a pagarlo:

- **`instrumentation.ts` cumple lo que promete.** Sin variables: «Failed to prepare server» con
  nuestro mensaje, y `/`, `/entrar` e `/inicio` responden 500; el proceso no muere, tal como el
  comentario declara. Con un pase `anon` válido, `/entrar` responde 200 y `/` responde 307.
  `next build` sin variables compila: el retorno temprano por `phase-production-build` es real.
- **El `Buffer` del paquete de borde no es un problema**, y la comprobación «sin variables» no lo
  habría visto: el bundle de instrumentación de borde resuelve `Buffer` a
  `require("node:buffer").Buffer`, que soporta `base64url`, así que un pase `anon` no rompe la
  capa intermediaria.
- **El modo del candado es el correcto**, y la validación 1 a 1 caza un retroceso: recreada la
  función con `FOR UPDATE`, la fila 19 reporta `FALLA`.
- **La guarda de nulo funciona en el motor:** las cuatro funciones devuelven `false`.
- **`sb_secret_` y `sb_publishable_` no aparecen en `@supabase/*`:** la afirmación del comentario se
  sostiene.

## Sospechas, que el revisor no da como hallazgos

- `vencimientoDelMargen` sigue derivando el inicio comprometido de un segundo instante, mientras
  `clasificar` ya lo deriva de `recibidoEn`. Hoy no hay quien las llame (HU-06.3), así que no hay
  fallo que señalar; pero si esa historia pasa un instante a una y otro a la otra, se reabre la
  puerta que N22 cerró.
- **Fallo nuestro en el montaje de este paso:** el diff que se le entregó **no incluía los cambios
  de las dos especificaciones**, porque se generó antes de escribir las notas de construcción. El
  revisor las revisó del árbol de trabajo y ahí viven cuatro de sus hallazgos (1, 2, 4 y 6). La
  próxima vez, el diff del paso 7 se genera **después** de la última edición, no antes.

## Nota del revisor sobre el gate

Para demostrar el hallazgo 2 escribió un script que creaba y borraba su propia fila; **el gate de
BORRAR lo bloqueó** por contener `delete from`. No reintentó ni buscó vía alterna: rehizo la
demostración de solo lectura, sobre una fila ya existente y con transacciones deshechas. El control
funcionó como debe, con un agente que no tenía el contexto de la conversación.

---

# Segunda revisión interna — las correcciones de los hallazgos 2, 3 y 8 (G6, paso 7)

- Fecha: 28/11/2026
- Quién: otro agente sin el contexto de la sesión, con las mismas instrucciones que usa Thibaut.
- Qué revisó: los cambios de las correcciones de los hallazgos 2, 3 y 8, más las dos
  especificaciones y los archivos finales del árbol de trabajo.
- Estado: **informe recibido y aplicado el mismo día.** 10 de sus 11 hallazgos corregidos; **1 va a
  la Dirección** porque cambia comportamiento.

## Veredicto que trajo

Las tres correcciones hacen lo sustancial, **y lo comprobó rompiendo el código**: repuso el
`redirect` sin condición (N1 y N2 en rojo, P1 verde), vació el cuerpo de `register` (P3b verde, N7b
rojo) y volvió el sondeo de la hora a media jornada (barrido con 10 diferencias en Auckland y
Chatham, P6c en rojo). Las tres afirmaciones que habíamos escrito sobre esas mutaciones eran
**exactas**. Pero dos de los textos nuevos volvían a afirmar más de lo que sostienen.

## Hallazgos y qué se hizo

| Sev. | Hallazgo | Qué se hizo |
|---|---|---|
| ALTO | **La prueba de concurrencia no observa que la segunda sesión espere, y tres textos nuevos decían que sí.** `bloqueadas()` se mide una sola vez, tras la petición de s1; tras la de s2 no se mide nada, y la única afirmación de P2 es que nadie fue abortado. Con `for key share` P2 pasa igual | **Corregido retirando la afirmación**, no añadiendo una medición: medirlo con `bloqueadas()` tal como está no valdría, porque cuenta cualquier espera del clúster (hallazgo 5, diferido). La cabecera de la prueba y la spec dicen ahora que esa mitad se apoya en la matriz de compatibilidad del motor y **no** en nuestra prueba, y que P2 puede ganar la medición cuando el contador filtre por `pid`. **Es el hallazgo más valioso del lote: nació AL CORREGIR el hallazgo 2, sobre la mitad que la corrección creó al separar los pares** |
| ALTO | **La fila de riesgo D-106 decía que las 46 unitarias cubren «las dos caras del cambio de hora» en Santiago, Madrid y Auckland. Solo Madrid tiene las dos** (P5 = hora inexistente, solo Madrid; P6/P6b/P6c = hora repetida). Y era la **mitigación** con la que se acepta no rediseñar el modelo de husos | **Corregido:** la fila enumera ahora qué cubre cada caso y dice que no hay hora inexistente en desfase negativo ni en ≥ +12, y que el barrido que sí cubre las dos caras **no está en el repositorio ni en la CI** —es la característica futura de esa misma fila—, así que la mitigación no puede apoyarse en él |
| MEDIO | **Ninguna prueba automática fijaba el modo del candado.** La corrección trasladó el fijado a la validación fila 19, pero N31 y N32 **quitan** el candado, no lo retroceden a `FOR UPDATE`; la evidencia citada era un experimento de un uso en el scratchpad, que una limpieza borra | **Corregido con N31b y N32b**, que recrean cada función con `FOR UPDATE` y exigen que la fila 19 la marque. 42 de 42. **Con su comprobación de control:** aflojado el regex de esa fila a `for (no key )?update`, N31b pasa a `✗` y N32b sigue en `✓` —porque aflojé solo el de la asignación—, lo que además demuestra que cada caso vigila su propia mitad |
| MEDIO | **La spec se quedaba con el mecanismo que el hallazgo 9 ya declaró equivocado, ahora a nivel de especificación.** «Las llaves foráneas de la propia escritura dejan un `FOR KEY SHARE`» es cierto para `comprobar_roles_de_asignacion` (es `AFTER`, y el disparador de integridad corre antes), **no** para `impedir_quitar_rol_en_uso`, que es `BEFORE DELETE OR UPDATE` y cuya escritura no toma `KEY SHARE` sobre `public.usuario` | **Corregido:** el mecanismo va acotado por disparador, con la comprobación que el revisor hizo en el motor (una inserción con consultor inexistente y sin rol falla por la llave foránea, no por el disparador). **Lección de proceso: un control diferido no debe AMPLIARSE mientras está diferido**, y mi corrección lo amplió de un comentario a la especificación |
| MEDIO | **La prueba del cierre no afirmaba con qué argumentos se llama a `cerrar`, y sus dos dobles devolvían la misma cadena**, así que era ciega por construcción a un intercambio. Demostrado: cambiando la llamada a `cerrar(cliente, direccionPublica, origen)`, 156/156 en verde | **Corregido:** valores distintos en los dobles y caso **P2** con `toHaveBeenCalledWith`. **Rojo visto** repitiendo la mutación exacta del revisor: P2 falla y los otros tres siguen verdes. Un intercambio así dejaba inoperante la comprobación de origen del cierre sin que nada se pusiera rojo |
| MEDIO | **El diff que se entregó a esta revisión, presentado como «COMPLETO y al día», omitía 6 de 23 archivos:** `.env.example`, `.github/workflows/ci.yml`, `readme.md`, `scripts/referencias.txt`, `docs/trazabilidad/README.md` y el Discovery — donde vive D-106, la decisión en que se apoya su hallazgo ALTO | **Corregido el proceso, y es la TERCERA variante del mismo fallo.** El remedio que escribimos ayer («generar el diff después de la última edición») era demasiado estrecho: aquí el diff se generó al final, pero acotado con rutas explícitas. **El remedio correcto es cotejar la lista de archivos del diff contra `git status --short`**, que es lo que se hizo ahora: 27 y 27, ninguno fuera |
| MEDIO | **El límite declarado de `motivoDe` nombra un par de motivos en conflicto y hay otro más alcanzable que no nombra.** `motivoDe` comprueba `no-es-dia-laborable` antes de `horario-terminado`, mientras `ORDEN_DE_MOTIVOS` los pone al revés. El par declarado pide retroceder un `fin`; **el no declarado ocurre cada fin de semana después de la hora de fin.** Verificado: dos asignaciones el 28/11/2026 a las 18:00 de Panamá dan `no-es-dia-laborable` donde el orden decidido llegaría a `horario-terminado` | ⚠️ **NO corregido: va a la Dirección.** Cambiar el orden de `motivoDe` cambia qué motivo ve la persona, y ampliar el límite declarado es aceptar un riesgo nuevo. Las dos cosas son decisión suya, no del agente |
| NIT | `.env.example` y `readme.md` decían «**toda** petición responde con error»; lo observado son tres rutas | **Corregido:** «ninguna ruta se sirve (comprobado en `/`, `/entrar` e `/inicio`)» |
| NIT | El caso N1 se llamaba «y **no se arranca a medias**», promesa que cumple `register`, no `leerConfiguracion` —que es la segunda capa— | **Corregido:** renombrado a «se dice cuál», con la nota de quién cumple la promesa |
| NIT | Los dobles del cierre sustituían módulos enteros: el doble de `@/lib/sesion/vigente` **tiraba `entrar`**, que `acciones.ts` importa; y `headers()` se doblaba con un `Map`, sensible a mayúsculas, mientras `Headers` no lo es | **Corregido:** se conserva el resto del módulo con `importActual`, y el doble usa `Headers` de verdad |
| NIT | Siguen abiertos y se suben así: «62 casos» cuando son 74, y `ResultadoDeCerrar` entre el JSDoc de `cerrar` y la función | Ya estaban en la lista de los seis diferidos (hallazgos 6 y 10 de la primera ronda) |

## Lo que comprobó y está bien

- **Las tres afirmaciones sobre el código de Next 15.5.29 son ciertas**, leídas en el módulo de
  instrumentación del entorno: comprueba `instrumentation?.register`, reenvía el error envuelto, y
  retorna antes con `NEXT_PHASE === 'phase-production-build'`. Y `pnpm build` compiló **sin ningún
  `.env*` salvo la plantilla**, así que «compilar no necesita las variables» está demostrado.
- **El mecanismo del candado, para el disparador de `asignacion`, nadie lo había verificado** —la
  prueba no dispara los disparadores—. Comprobado en el motor, en transacción deshecha.
- **La fila 19 caza el retroceso también en el caso difícil:** revirtiendo solo la sentencia y
  dejando los comentarios con «FOR NO KEY UPDATE» intactos, las dos funciones dan `f`.
- **Los dos números del barrido de la hora son exactos:** 0 diferencias en 10.200 casos de 16 zonas;
  10 al volver a media jornada, todas en Auckland y Chatham.
- **Verificación de totales:** ninguna fila perdida. Riesgos de `aviso-inicio` 4 → 6; tablas de
  `acceso` 25 → 26; `aviso.test.ts` 46 casos, igual que dice la spec.

## Evidencia nueva sobre dos de los seis diferidos — para la ficha del ticket

Vale más que la descripción original, y hay que llevarla al ticket:

- **Hallazgo 4 (N30):** por mutación, quitando `"quitar"` de `OPERACIONES`, **N30 pasa en verde
  imprimiendo «6 de 9 celdas»** — el veredicto contradice el dato que él mismo imprime. Es peor de
  lo que el hallazgo describía.
- **Hallazgo 5 (`bloqueadas()`):** lanzando una espera de candado **ajena** (dos sesiones peleando
  por un candado de aviso), la prueba de concurrencia cae a **2 de 3 con P1 en rojo**. El contador
  es de todo el clúster, confirmado.

## Dos notas sobre controles, de esta ronda

- **El revisor no rodeó el gate de BORRAR:** rehizo de solo lectura y con transacciones deshechas
  los dos experimentos que lo habrían disparado. Observó además algo cierto: la prueba de
  concurrencia borra internamente su propia fila de `organizacion` para limpiar, **y el gate no lo
  ve porque va dentro de un intérprete.** No lo da como hallazgo —es su propia fila, en un
  `finally`— pero es el caso que la regla de higiene de comandos menciona.
- **El gate dio un falso positivo al escribir este informe**, al intentar guardarlo con un
  intérprete: el texto *citaba* la frase que el gate vigila, sin borrar nada. No se reintentó por
  otra vía: se reescribió la cita sin la frase literal y se usó la herramienta de edición, que es lo
  que el charter manda para editar archivos. Queda anotado porque es información sobre el control:
  **vigila el texto del comando, no su efecto**, y por eso un documento que habla de borrados puede
  dispararlo.
- **Error en el encargo, para la próxima:** se le dio la ruta de las instrucciones del revisor dentro
  del repositorio, y viven en `TrabajoJC1/scripts/revisor-adversarial/`. Lo avisó él.

---

# TERCERA revisión interna — el modelo de decisión de `motivoDe` (G6, paso 7)

- Fecha: 28/11/2026.
- Quién: un tercer agente sin el contexto de la sesión, con las mismas instrucciones que usa Thibaut.
- Qué revisó: **el último cambio sustantivo del tramo** —la vigencia como condición previa más el
  orden decidido en `motivoDe`—, en los cuatro archivos que toca, con el árbol entero disponible
  para leer. Encargo con la advertencia de que el diff era un subconjunto a propósito.
- Qué ejecutó: la suite, el build, las cuatro pruebas de base, un barrido de las 48 combinaciones de
  condiciones, **diez mutantes de `motivoDe`** con matriz de muerte, y un barrido de `instanteDe`
  sobre **las 418 zonas** que da `Intl` (37.440 casos) contra una referencia independiente. No editó
  ningún archivo del repositorio: para mutar, redirigió el alias del módulo a copias en su
  scratchpad.
- Veredicto: **11 hallazgos, uno CRÍTICO**, con todo lo nuestro en verde. El paso 7 vuelve a pagarse
  solo.
- **Estado: los once cerrados el 28/11.** Cinco se corrigieron en el día; los otros seis eran **una
  sola pregunta** y la Dirección la resolvió con **D-107**, sin cambiar una línea de código. Ver «El
  dilema» y «Lo que D-107 cerró», abajo.

**Lo que confirmó y vale guardar:** las tres mitades de N16b **sí** fijan cada una algo distinto, y
lo probó con una matriz de muerte —cada mutante mata solo la mitad que le toca, y N16b es el único
guardián de cuatro de los cinco mutantes—. Y `instanteDe` aguanta más de lo que declaramos: 0
diferencias en 37.440 casos de las 418 zonas, incluido `Antarctica/Troll`, cuyo salto es de **dos
horas**, y las zonas de media hora y cuarto de hora. Nuestro barrido de 10.200 casos en 16 zonas
dice la verdad y se queda corto respecto a lo que el código soporta.

## Hallazgos y qué se hizo

**Comprobados por mí, no tomados del revisor.** Los hallazgos 1, 2 y 3 se midieron de nuevo contra
el módulo del repositorio, con una comprobación de control de la zona (el mismo instante en Panamá y
en Auckland da días distintos, así que la zona de verdad se usa). **La primera pasada de esa
comprobación fue inválida y queda escrito:** usó un campo inexistente —`clienteZona` en vez de
`zonaHorariaDelCliente`— y corrió con la zona indefinida, cayendo en la del sistema; coincidía en
noviembre y los números salieron iguales, que es justo lo que hace peligroso un cero sin control.

| Sev. | Hallazgo | Qué se hizo |
|---|---|---|
| CRÍTICO | **La condición previa rompe el orden normativo ENTRE asignaciones.** Al colapsar cada asignación a un motivo antes de que `cualToca` aplique `ORDEN_DE_MOTIVOS`, un motivo que la especificación pone primero queda tapado por otra asignación con un motivo que pone después. **Medido por mí:** A vencida con horario 06:00–09:00 y B vigente L–V, sábado 10:00 → da `no-es-dia-laborable` (posición 2) cuando `horario-terminado` (posición 1) aplica a A; con el aviso de hoy en A sigue dando `no-es-dia-laborable` y `ya-aviso` es la posición 0. A sola da `ya-termino`. Ninguna de las 50 pruebas lo ve: **N17 es ciega por construcción**, porque da a cada asignación una sola condición | ⚠️ **NO corregido: va a la Dirección.** No es un defecto que se arregle sin decidir qué significa «aplique»: ver el dilema de abajo. Hoy no hay consumidor (`cualToca` solo se importa desde las pruebas), así que no hay usuario afectado; llega con HU-06.4 |
| ALTO | **«Es el único par en que los dos tramos discrepan» es falso.** Por barrido propio: **6 pares** discrepantes, y **4 se alcanzan sin crear ningún aviso** (vencida+sábado, vencida+pasada la hora, no-empieza+sábado, no-empieza+pasada la hora). El par del fin de semana no desapareció: **cambió de dueño**, de una asignación vigente a una vencida o que no ha empezado | ⚠️ **NO corregido: va con el anterior.** La frase es la que justifica el segundo paso, y qué hay que escribir en su lugar depende de la decisión. *Mi barrido da exactamente los seis pares del revisor* |
| ALTO | **La condición previa comparaba fechas como texto sin validar la forma**, y decidía antes que todo lo que sí valida. Un `fin` sin relleno de ceros fallaba al revés y en silencio: `"2026-11-25" > "2026-9-30"` es `false` porque `'1' < '9'`, así que una asignación terminada hacía dos meses pasaba por activa y **ofrecía el botón**. Un `inicio` vacío, igual | ✅ **Corregido.** `diaBienEscrito` comprueba las dos fechas con `FECHA_VALIDA` y lanza mensaje propio nombrando el campo. **Rojo visto primero:** N23 y N24 fallaron con «expected [Function] to throw an error» contra el código sin corregir, y **P23 —el control, el mismo día bien escrito— ya pasaba**, que es lo que prueba que N23 no pasa por casualidad. Declarado en la especificación |
| MEDIO | La fila que la tabla «medida» destaca —vigente, sábado 18:00, horario 08:00–17:00— es la única de las seis que **ninguna prueba del repositorio reproduce**: N16b(a) usa sábado 10:00 con horario 06:00–09:00 | ⚠️ **NO corregido: va con el dilema**, porque esa tabla es lo que cambia si la decisión cambia |
| MEDIO | **La decisión de los dos tramos y su riesgo aceptado no tienen número**: tres sitios dicen «(Dirección, 28/11/2026)» a secas, y la fila de riesgo también. El registro termina en D-106, que es otra decisión | ⚠️ **NO corregido: el número lo asigna la Dirección**, y su contenido depende del dilema. Queda como lo primero que se registra al decidir |
| MEDIO | **N16b decía «dos mitades» y tiene tres**; la fila H8 de la respuesta sí dice «tres» | ✅ **Corregido**, con la nota de que era el rastro del primer paso del día. Lo caza quien cuente — verificación de totales |
| MEDIO | **Los dos README seguían diciendo «D-1 a D-105»** con D-106 ya en el registro, en el mismo cambio en que sí se actualizó la huella de la copia derivada | ✅ **Corregido** en `readme.md` y en `docs/trazabilidad/README.md` |
| MEDIO | El comentario dice que fuera de vigencia «no tiene horario hoy», y `cualToca` calcula y usa el «inicio comprometido de hoy» de toda asignación, no vigentes incluidas, para desempatar. **Ausencia asociada:** no hay prueba del desempate para `ya-termino` ni para `todavia-no-empieza` | ⚠️ **NO corregido: va con el dilema.** Es la misma pregunta —qué «tiene» una asignación fuera de su vigencia— vista desde el desempate |
| MEDIO | **El inventario de pruebas del readme no listaba `aviso.test.ts`**, que es donde vive la evidencia de este cambio, ni `entrada.test.ts` ni `cierre-accion.test.ts`; y la lista de órdenes no traía `prueba-candados-concurrencia.py` | ✅ **Corregido:** tres filas nuevas y la orden que faltaba. **Y una cifra más que el revisor no marcó:** la fila de `sesion.test.ts` decía **55** y son **56**. Los cinco conteos se verificaron con `grep -c '  it('` y coinciden uno a uno con la corrida (22+56+4+29+50 = 161) |
| MEDIO | **El diff que se le entregó volvía a estar incompleto: cuarta variante del mismo fallo.** La lista tenía 27 entradas y el árbol 28; faltaba el ticket de deuda, un archivo **sin seguimiento**, que por eso no entra en ningún `git diff` | ✅ **Corregido el proceso, y hay que decir por qué pasó:** coteje la lista contra `git status --short` —el remedio de la tercera variante, que esta vez sí apliqué— y **después** escribí el ticket. El remedio no falló: lo invalidé yo al editar el árbol con el revisor ya trabajando. **El remedio que cubre la familia: no editar el árbol mientras el paso 7 corre**, y para archivos sin seguir, `git status --short` (que sí los muestra con `??`) o `--untracked-files=all`. No le limitó porque leyó del árbol, como se le pidió |
| MEDIO | **La mitigación se apoya en datos de arranque que no existen** («solo escriben los datos de arranque»): no hay ningún fichero de datos de arranque y `asignacion` está vacía; H-3 sigue pendiente. La razón verdadera es más fuerte: **nada en esta entrega crea avisos** (HU-06.3 diferida) | ⚠️ **NO corregido: va con el dilema**, porque es la fila de riesgo. Se anota que la razón hay que cambiarla por la verdadera, que además es más fuerte |

## El dilema que la Dirección tiene que resolver, en una línea

Los hallazgos 1, 2, 4, 5, 8 y 11 son **uno**: qué quiere decir que un motivo «aplique» a una
asignación fuera de su vigencia.

- Si los dos tramos **redefinen** la pregunta —fuera de vigencia la asignación no tiene los otros
  motivos—, entonces el hallazgo 1 **no es defecto**, y lo que sobra es la fila de riesgo y el
  «límite que queda»: no quedaría **ningún** par discrepante que declarar.
- Si **no** la redefinen, entonces el hallazgo 1 **es defecto** y los pares discrepantes son **seis,
  con cuatro alcanzables**, no «uno inalcanzable».

**Los textos de hoy eligen las dos cosas según el párrafo**, y eso es lo único seguro: en las dos
lecturas hay texto que hay que reescribir. Lo que no se puede es dejarlo como está.

## Lo que D-107 cerró (28/11/2026) — los seis del dilema, y cómo

La Dirección eligió la primera lectura: **la vigencia redefine la pregunta.** Cada asignación da un
solo motivo, el suyo, y el orden de «Motivo cuando no hay botón» elige entre los motivos dados, no
entre todas las condiciones que se cumplan por ahí. **No se cambió una línea de código:** `motivoDe`
y `cualToca` ya se comportaban así; lo que estaba sin terminar de escribir era el requisito.

| Hallazgo | Cómo queda |
|---|---|
| 1 · CRÍTICO, el orden entre asignaciones | ✅ **No es defecto: es el diseño, ahora escrito.** El requisito dice que una asignación fuera de su vigencia no aporta al orden los motivos que no son el suyo. Lo fija **N17b**, el caso que N17 no puede ver porque reparte una condición por asignación. **Rojo visto:** contra un mutante que implementa la lectura contraria (todo alineado a `ORDEN_DE_MOTIVOS`, sin condición previa), N17b falla en sus tres afirmaciones |
| 2 · ALTO, «es el único par» era falso | ✅ **Corregido retirando la fila de riesgo, no reescribiéndola.** Con D-107 no queda **ningún** par discrepante, así que no hay nada que declarar: la fila queda tachada y marcada como retirada —no borrada—, con su historia, y el «límite que queda» sale del comentario de `motivoDe`. *Mi barrido propio dio los mismos seis pares y cuatro alcanzables que el revisor* |
| 4 · MEDIO, la fila destacada sin prueba | ✅ **Corregido con P24**, que reproduce la fila con los parámetros que ella declara (vigente, sábado 18:00, horario 08:00–17:00). **Rojo visto** contra el mutante que invierte el segundo tramo. No es su único guardián: N16b(a) también muere con ese mutante, con otros parámetros |
| 5 · MEDIO, la decisión sin número | ✅ **Corregido: es D-107**, registrado en el discovery con su fundamento y las tres formas que se consideraron, con la huella del índice de la cadena actualizada (`964cc6d94396` → `1d9d897079a3`) y el rango «D-1 a D-106» puesto al día en los dos README |
| 8 · MEDIO, «no tiene horario hoy» frente al desempate | ✅ **Corregido, y la contradicción no era real: eran dos cosas distintas.** Fuera de vigencia la asignación no tiene **motivo** de horario; sí tiene **inicio comprometido de hoy**, que es lo que desempata, y la especificación lo prescribe así. El hueco de prueba sí era real y lo cierra **P25**, para los dos motivos de vigencia. **Rojo visto** contra el mutante que invierte el desempate —donde muere junto a P15, P18, N12 y P19, así que su aporte propio es cubrir los dos motivos que ninguno cubría—, y también contra el mutante de la lectura contraria |
| 11 · MEDIO, la mitigación de datos de arranque inexistentes | ✅ **Resuelto al retirar la fila:** la mitigación desaparece con el riesgo que mitigaba. Queda anotado que era falsa por dos lados —no hay datos de arranque, y la razón fuerte era que nada en esta entrega crea avisos— por si vuelve a hacer falta el argumento |

**Matriz de muerte de los tres casos nuevos**, con el módulo mutado en copias del scratchpad y el
alias redirigido, sin tocar el archivo del repositorio:

| mutante | qué muere |
|---|---|
| La lectura contraria: todo alineado a `ORDEN_DE_MOTIVOS`, sin condición previa | N16b · **N17b** · P25 |
| En el segundo tramo, `no-es-dia-laborable` antes que `horario-terminado` | N16b · **P24** |
| El desempate elige el inicio más tardío | P15 · P18 · N12 · **P25** · P19 |

**Lo que esta ronda enseña, y es nuevo:** las tres rondas internas del tramo encontraron defectos de
código, de prueba y de texto. Esta encontró **un defecto en el requisito** —no decía lo suficiente
para que el código fuera juzgable— y el síntoma fue que el código parecía estar mal. *Cuando una
corrección de comportamiento deja una afirmación del tipo «queda un solo caso y es inalcanzable»,
ese «uno» se mide, no se razona.* Aquí se razonó, y eran seis.

## Lo que el revisor comprobó y está bien

- **Las tres mitades de N16b matan cada una su propio mutante** (matriz de muerte con cinco
  mutantes); N16b es el único guardián de cuatro de los cinco.
- **`instanteDe` es correcto con más margen del que declaramos:** 418 zonas, 37.440 casos, 0
  diferencias, incluidos el salto de dos horas de `Antarctica/Troll` y las zonas de media y cuarto
  de hora.
- **«Nada edita asignaciones» es cierto a nivel de base,** y mejor de lo que suponía: `service_role`
  **no tiene** `SELECT`, `INSERT`, `UPDATE` ni `DELETE` sobre `asignacion`; solo el rol de las
  migraciones escribe. La sospecha de que la credencial del sistema pudiera retroceder un `fin`
  **no se sostiene**.
- `dias_laborables` vacío o fuera de 1–7 lo impide la base; horario que cruza medianoche es
  imposible por `CHECK (hora_fin > hora_inicio)`.
- Dos mutantes que nadie caza son **equivalentes de verdad**, no huecos de prueba.
- Todo verde: 158 pasadas al empezar él, 161 al cerrar yo; lint, typecheck y build sin hallazgos;
  74/74, 42/42, 3/3 y las 6 validaciones.

## Sospecha, separada de los hallazgos

`ORDEN_DE_MOTIVOS` cubre cinco de los seis valores de `Motivo` por convención, sin garantía de tipo.
Si un ticket futuro añade un motivo a `Motivo` y a `motivoDe` sin añadirlo a la lista, el compilador
no dice nada y el fallo sale en ejecución, donde el `throw` final lo nombra. Hoy la lista está
completa; no se da como hallazgo.

---

# CUARTA revisión interna — las correcciones de la tercera y D-107 (G6, paso 7)

- Fecha: 28/11/2026.
- Quién: un cuarto agente sin el contexto de la sesión, con las mismas instrucciones que usa Thibaut.
- Qué revisó: **las dos tandas posteriores a la tercera ronda** — los tres hallazgos corregidos de
  la tercera (las fechas de vigencia, «dos mitades», los rangos y el inventario) y **D-107**, con sus
  tres casos nuevos.
- Qué ejecutó: la suite, lint, typecheck, build, el verificador, las tres pruebas de base, cuatro
  sondas propias sobre el módulo, un barrido de 24 + 576 combinaciones con reimplementación
  independiente de las condiciones, y **13 mutantes** con línea base verificada antes de mutar.
- Veredicto: **11 hallazgos, tres ALTOS**, con todo lo nuestro en verde. **Todos cerrados el
  28/11.**

**Su frase de cierre, que es la lección de la ronda:** los hallazgos 1 y 3 son *«el mismo defecto que
D-107 creyó cerrar, dos campos más allá»* — la decisión alineó **qué motivo** se elige y dejó sin
alinear **qué aviso** y **qué asignación** se devuelven con él. Cuando una corrección deja una
afirmación del tipo «no queda ninguno», ese «ninguno» se mide sobre **todo lo que la función
devuelve**, no sobre el campo que se estaba discutiendo.

## Hallazgos y qué se hizo

**Los cuatro primeros los medí yo contra el módulo antes de aceptarlos**, con una comprobación de
control de la zona del cliente.

| Sev. | Hallazgo | Qué se hizo |
|---|---|---|
| ALTO | **El aviso de hoy se adjuntaba con cualquier motivo.** `cualToca` devolvía a la vez «la asignación ya terminó» y el aviso que D-107 declara que esa asignación no aporta, así que la pantalla podía pintar la hora del aviso debajo de «ya terminó». **Medido:** con los datos de N16b(b) el objeto trae `motivo:"ya-termino"` y `aviso` definido. Barrido del revisor: 8 de 24 combinaciones de una asignación y 128 de 576 de dos | ✅ **Corregido: el aviso viaja solo con su motivo.** `aviso: motivo === "ya-aviso" ? … : undefined`. **Rojo visto** en N16b(b), que ahora lo afirma: antes usaba solo `toMatchObject`, que es parcial, y era ciego a la mitad que cuenta. Es **cambio de comportamiento**, y por eso se dice: el campo deja de venir con los otros cuatro motivos |
| ALTO | **Había una TERCERA comparación de fechas sin validar, y nuestro texto decía que eran dos.** `avisoDeHoy` comparaba `a.fecha === hoy` en crudo: un aviso fechado «2026-11-5» no coincide con el día, el aviso se ignora y **el botón se vuelve a ofrecer el mismo día**. **Medido:** el 05/11 a las 13:00 de Panamá, `estaPendiente` pasa de `false` a `true` solo por el relleno de ceros | ✅ **Corregido, y la frase falsa con él.** La guarda entra en `avisoDeHoy`, con **N25** (rojo visto) y **P26** de control. Las tres afirmaciones de «eran las únicas» —código, prueba y especificación— se rehicieron diciendo que son tres y por qué la tercera llegó después. *Lo encontró en la frase misma que declaraba la corrección completa* |
| ALTO | **El párrafo del desempate no se alineó con D-107:** decía «y varias lo **cumplen**» donde D-107 exige «varias lo **dan**». Con una vencida que empieza a las 06:00 y una vigente a las 08:00, un sábado la lectura literal nombra la vencida y el código la vigente: **clientes distintos en pantalla**. Y N17b era ciego, porque sus tres afirmaciones eran sobre `motivo`, ninguna sobre `asignacion` | ✅ **Corregido:** el párrafo dice «dan», con el caso que lo ilustra, y N17b **afirma ahora la asignación devuelta**. No es decisión nueva: es terminar de aplicar D-107, que ya dice que el orden elige entre los motivos dados |
| MEDIO | **La fila del inventario del readme decía 50 casos; son 56**, y su descripción no nombraba los tres casos de D-107. La aritmética de la tabla tampoco cuadraba | ✅ **Corregido.** Es mi propio fallo: puse 53 en la especificación y dejé 50 en el readme, en la misma tanda en que corregí ahí mismo el 55 → 56 de `sesion.test.ts`. Ahora los cinco conteos se verificaron con `grep -c` y suman 167, igual que la corrida |
| MEDIO | **Las tres pruebas de base que creó este tramo no tenían fila** en el inventario, aunque sí recibieron su orden en la lista; todas las de los tramos 2 a 4 la tienen | ✅ **Corregido:** tres filas nuevas (74, 42 y 3 casos). La corrección anterior verificó «los cinco conteos» y los cinco eran unitarios: el alcance de la verificación no cubría lo que la corrección decía arreglar |
| MEDIO | **`prompts.md`, que está en `[vivos]`, seguía diciendo «hoy D-1 a D-99»** | ✅ **Corregido a D-107.** Y la causa vale más que el caso: mi barrido del paso 2 buscó `D-1 a D-10`, un patrón que **no puede casar con D-99**. *Buscar el texto viejo con una plantilla parecida al texto nuevo no es buscarlo: el rango viejo puede estar muy lejos.* Se buscan los tres sitios por el nombre del dato, no por su valor |
| MEDIO | **El propósito del parámetro `cual` no lo probaba nada:** los tres mensajes decían «no tiene la forma AAAA-MM-DD» y cualquiera pasaba por otro. Mutante del revisor sin el campo → 53/53 en verde | ✅ **Corregido con N26**, que exige que cada guarda nombre su campo. **Rojo visto**, y de paso cazó el hallazgo 10 |
| MEDIO | **El radio del `throw` no estaba declarado:** una sola asignación con fecha imposible **detiene el cálculo de todas** y el consultor pierde el botón que tenía. Y un `fin` **sin valor** —una consulta que no pidió la columna— pasó de colarse en silencio a lanzar | ✅ **Declarado**, en la cabecera de `diaBienEscrito` y en la especificación: se acepta porque es un dato que la base no puede producir y porque seguir sería decidir con un dato que no entendemos. **Medido** los dos casos |
| MEDIO | **`*-revision-interna.md` queda fuera de `[vivos]` y la razón escrita no lo cubre:** decía «no los redactamos», y estos sí | ✅ **Corregido escribiendo la razón verdadera, que es otra:** son **registros fechados**, y citan la línea y la cifra de cuando se escribieron. Un documento vivo promete que toda cita resuelve hoy; las dos cosas no caben en el mismo archivo. **Comprobado:** metidos en `[vivos]` dan **10 rotas**, y ocho están en rondas ya cerradas que el charter prohíbe reescribir. De paso quedó anotado un falso positivo del verificador: lee `Pacific/Auckland` y `Antarctica/Troll` como rutas |
| NIT | El mensaje propio decía «de el fin», «de el inicio» | ✅ **Corregido** a «del fin» / «del inicio» / «del aviso», y lo exige N26 |
| NIT | `estaPendiente` es la función exportada y no declaraba que ahora puede lanzar | ✅ **Corregido** en su cabecera, porque quien la llama no lee las privadas |

## Lo que comprobó y está bien

- **Los conteos cuadran todos menos el del readme** (hallazgo 4): 141 escenarios, 5 filas de riesgo
  con la quinta tachada, y la huella del discovery idéntica a la declarada.
- **Cero pares discrepantes en el `motivo`, confirmado por barrido** —24 y 576 combinaciones— **con
  la salvedad de por qué:** el cero es real, pero es cero *por construcción*, porque el requisito se
  escribió desde el código. Vale anotarlo: es el límite de D-107 como prueba.
- **El `throw` nuevo no rompe a ningún llamador:** `cualToca` solo se importa desde las pruebas.
- **La vigencia significa lo mismo en el código y en la base** (comparó el SQL del disparador con el
  TypeScript, los dos con el día en la zona del cliente). Nadie se lo pidió.
- **Dos mutantes son equivalentes de verdad, no huecos:** invertir las dos líneas de vigencia, y
  comprobar `fin` antes que `inicio` (lo impide `asignacion_fin_check`).
- **P23 pasa contra los 13 mutantes**, que es lo que debe hacer un control, y **N23 muere donde le
  toca** —incluso con un regex flojo—, así que no pasa por casualidad.

## Sospecha que queda escrita, no corregida

`FECHA_VALIDA` acepta fechas **bien formadas pero imposibles** (`2026-02-31`). El revisor comprobó
que no cambia ningún resultado —la comparación lexicográfica sigue siendo consistente y las otras dos
funciones solo reciben el `hoy` generado— y con la columna `date` no hay vía de entrada. Se anota
porque **el nombre `diaBienEscrito` promete más de lo que comprueba**, y eso es deuda de nombre.
