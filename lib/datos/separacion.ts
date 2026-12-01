// HU-03.2 · Separación por organización en el código: el único lugar por el
// que el código consulta tablas.
// Origen: openspec/specs/acceso/spec.md, requisito «Separación por organización
// en el código» (HU-03.CA-1, CA-3, CA-4; D-59) y D-67: un dato de otra
// organización responde igual que uno que no existe.
// Pruebas: tests/unit/separacion.test.ts.
//
// Es la segunda capa. La primera es la regla restrictiva de cada tabla en la
// base (es_mi_organizacion), que corta aunque este filtro faltara. Aquí, toda
// consulta sale ya filtrada por la organización de quien pregunta, y una fila
// de otra organización que llegara igual se trata como inexistente.
//
// La identidad (usuario y organización de quien pregunta) la entrega «Sesión
// vigente» (HU-01.2, lib/sesion/vigente.ts), que la obtiene con leerMiUsuario:
// la única lectura de este módulo que no sale filtrada por organización.
//
// Pendiente (revisión interna del tramo 3): las operaciones de la base que se
// llaman como función (rpc), como el registro del aviso, también pasan por
// aquí; este módulo todavía no ofrece cómo llamarlas, y el ticket del aviso
// (HU-06.3) agrega esa entrada. Hasta entonces, la prueba de «un solo lugar»
// rechaza cualquier llamada directa.

/** Tablas que el código puede consultar. Una tabla nueva entra aquí, o no se consulta. */
// `usuario_rol` entra en HU-02.2 (tramo 6): los roles de quien pregunta los lee
// `misRoles`, en lib/autorizacion/permisos.ts, y los lee por aquí.
export const TABLAS = ["organizacion", "usuario", "usuario_rol"] as const;
export type Tabla = (typeof TABLAS)[number];

/** Quién pregunta: su usuario y su organización, tal como los da la sesión vigente. */
export interface Identidad {
  usuarioId: string;
  organizacionId: string;
}

/** Lo que el código necesita del cliente oficial del servicio (from → select → eq). */
export interface Filtrable<Q> {
  eq(columna: string, valor: string): Q;
}
export interface ClienteDeDatos<Q extends Filtrable<Q>> {
  from(tabla: string): { select(columnas?: string): Q };
}
export interface UnaFila {
  maybeSingle(): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}
/**
 * Una consulta que devuelve varias filas. El cliente oficial no tiene un
 * método para eso: la propia consulta se espera. Se describe con el `then` que
 * de verdad se usa —uno solo, el del cumplimiento— y no con `PromiseLike`
 * entero, para que un cliente falso de una prueba se pueda escribir en tres
 * líneas sin reproducir las sobrecargas de `then`. La usa HU-02.2.
 */
export interface VariasFilas {
  then<R>(alCumplirse: (v: { data: unknown; error: { message: string } | null }) => R): PromiseLike<R>;
}

/** La misma respuesta, en código y en mensaje, para lo ajeno y lo inexistente (D-67). */
export const NO_EXISTE = Object.freeze({
  estado: "no-existe",
  codigo: 404,
  mensaje: "No encontramos lo que buscas.",
} as const);

export type Respuesta<T> = { estado: "encontrado"; dato: T } | typeof NO_EXISTE;

const IDENTIFICADOR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** La columna que dice de qué organización es cada fila. La tabla organizacion es la excepción. */
function columnaDeOrganizacion(tabla: Tabla): string {
  return tabla === "organizacion" ? "id" : "organizacion_id";
}

/**
 * Empieza toda consulta del código: la tabla, ya filtrada por la organización
 * de quien pregunta. Sin una organización válida, o con una tabla fuera de la
 * lista, no se arma ninguna consulta.
 */
export function consultar<Q extends Filtrable<Q>>(
  cliente: ClienteDeDatos<Q>,
  identidad: Identidad,
  tabla: Tabla,
  columnas = "*",
): Q {
  if (!(TABLAS as readonly string[]).includes(tabla)) {
    throw new Error(`La tabla ${String(tabla)} no está en la lista de tablas que el código puede consultar.`);
  }
  if (!IDENTIFICADOR.test(identidad?.organizacionId ?? "")) {
    throw new Error("No se consulta sin la organización de quien pregunta.");
  }
  return cliente.from(tabla).select(columnas).eq(columnaDeOrganizacion(tabla), organizacionDe(identidad));
}

/** La organización de quien pregunta, en la forma en que la base escribe los identificadores (minúsculas). */
function organizacionDe(identidad: Identidad): string {
  return identidad.organizacionId.toLowerCase();
}

/**
 * Busca una fila por su identificador. Lo propio se entrega; lo ajeno, lo
 * inexistente y un identificador mal formado responden NO_EXISTE. Un error de
 * la base no se disfraza de «no existe»: se informa con mensaje nuestro.
 */
export async function buscarPorId<T extends Record<string, unknown>, Q extends Filtrable<Q> & UnaFila>(
  cliente: ClienteDeDatos<Q>,
  identidad: Identidad,
  tabla: Tabla,
  id: string,
): Promise<Respuesta<T>> {
  if (!IDENTIFICADOR.test(id ?? "")) return NO_EXISTE;
  const { data, error } = await consultar(cliente, identidad, tabla).eq("id", id).maybeSingle();
  if (error) {
    // El mensaje es fijo; el del motor queda como causa, para el registro
    // interno, y no llega a quien pregunta (revisión del tramo 3, ronda 1).
    throw new Error(`No se pudo consultar ${tabla}. Inténtalo de nuevo en unos minutos.`, { cause: error });
  }
  const fila = data as T | null;
  const deFila = String(fila?.[columnaDeOrganizacion(tabla)] ?? "").toLowerCase();
  if (!fila || deFila !== organizacionDe(identidad)) return NO_EXISTE;
  return { estado: "encontrado", dato: fila };
}

/** El propio usuario de quien pregunta, con el plazo de su organización (HU-01.2). */
export interface MiUsuario {
  usuarioId: string;
  organizacionId: string;
  activo: boolean;
  sesionDias: number;
}

/**
 * Lee el propio usuario por el identificador que reconoce el servicio, con el
 * plazo de sesión de su organización. La usa «Sesión vigente» (HU-01.2) para
 * obtener la identidad de quien pregunta.
 *
 * Es la única lectura que no se filtra por organización, porque es la que
 * produce la organización. La base sigue cortando: su regla restrictiva solo
 * deja ver el propio usuario a quien está activo, con la sesión abierta y
 * dentro del plazo. Una fila de otra persona, o sin la organización legible,
 * se trata como si no existiera. Un error de la base se informa con mensaje
 * nuestro.
 */
export async function leerMiUsuario<Q extends Filtrable<Q> & UnaFila>(
  cliente: ClienteDeDatos<Q>,
  usuarioId: string,
): Promise<MiUsuario | null> {
  if (!IDENTIFICADOR.test(usuarioId ?? "")) return null;
  const { data, error } = await cliente
    .from("usuario")
    .select("id, organizacion_id, activo, organizacion(sesion_dias)")
    .eq("id", usuarioId)
    .maybeSingle();
  if (error) {
    throw new Error("No se pudo comprobar la sesión. Inténtalo de nuevo en unos minutos.", { cause: error });
  }
  const fila = data as {
    id?: unknown;
    organizacion_id?: unknown;
    activo?: unknown;
    organizacion?: { sesion_dias?: unknown } | null;
  } | null;
  const dias = fila?.organizacion?.sesion_dias;
  if (
    !fila ||
    String(fila.id).toLowerCase() !== usuarioId.toLowerCase() ||
    typeof fila.organizacion_id !== "string" ||
    !IDENTIFICADOR.test(fila.organizacion_id) ||
    typeof fila.activo !== "boolean" ||
    typeof dias !== "number"
  ) {
    return null;
  }
  return { usuarioId: String(fila.id), organizacionId: fila.organizacion_id, activo: fila.activo, sesionDias: dias };
}

// ============================================================
// LA SECCIÓN DE LA CREDENCIAL DEL SISTEMA (D-125)
//
// Todo lo de arriba lee con la sesión de una persona: el filtro del código es
// la primera capa y la regla de la base es la segunda. Lo de aquí abajo lee
// con la credencial del sistema, que **se salta las reglas de la base**, así
// que para ella el filtro del código es la ÚNICA capa que separa las
// organizaciones. Eso no es un motivo para sacarla de este módulo: es el
// motivo para que viva aquí, donde la prueba P5 de
// `tests/unit/separacion.test.ts` la vigila igual que al resto.
//
// La usa la ejecución recurrente de HU-07.3, que recorre TODAS las
// organizaciones. Por eso la organización es un parámetro explícito y
// obligatorio en cada lectura, en vez de venir de una identidad: no hay
// identidad de la que sacarla.
//
// RADIO DEL FALLO de esta sección: una lectura. Si una organización trae un
// dato que no se puede leer, se detiene esa lectura y la ejecución sigue con
// las demás organizaciones (especificación `no-reportados`, «una organización
// que falla no detiene a las demás»).
// ============================================================

/** Las tablas que la credencial del sistema puede leer. Una tabla nueva entra aquí, o no se lee. */
export const TABLAS_DEL_SISTEMA = [
  "organizacion", "parametro", "cliente", "asignacion", "aviso_inicio", "no_reportado",
] as const;
export type TablaDelSistema = (typeof TABLAS_DEL_SISTEMA)[number];

/**
 * Una lectura de la ejecución recurrente, ya filtrada por la organización que
 * se le da. La organización NO es opcional y no tiene valor por omisión: una
 * lectura sin ella leería las filas de todas las organizaciones y nadie la
 * cortaría después.
 */
export function consultarComoSistema<Q extends Filtrable<Q>>(
  cliente: ClienteDeDatos<Q>,
  organizacionId: string,
  tabla: TablaDelSistema,
  columnas = "*",
): Q {
  if (!(TABLAS_DEL_SISTEMA as readonly string[]).includes(tabla)) {
    throw new Error(
      `La tabla ${String(tabla)} no está en la lista de tablas que la credencial del sistema puede leer.`,
    );
  }
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error(
      "No se lee con la credencial del sistema sin nombrar la organización: para esa credencial el "
      + "filtro del código es la única capa, así que una lectura sin organización vería todas.",
    );
  }
  const columna = tabla === "organizacion" ? "id" : "organizacion_id";
  return cliente.from(tabla).select(columnas).eq(columna, organizacionId.toLowerCase());
}

/**
 * La ÚNICA lectura de todo el producto que no lleva filtro de organización, y
 * está aquí para que se vea.
 *
 * La ejecución recurrente tiene que saber qué organizaciones hay antes de
 * poder recorrerlas una por una, así que esta lectura no puede filtrarse por
 * organización: es la que las produce. Es el mismo argumento de
 * `leerMiUsuario` una capa más arriba.
 *
 * La tabla está FIJADA, no es un parámetro: una puerta sin filtro vale para
 * la tabla que la necesita y para ninguna otra. Todo lo demás de la ejecución
 * pasa por `consultarComoSistema`, que exige la organización.
 */
export function listarOrganizacionesComoSistema<Q extends Filtrable<Q>>(
  cliente: ClienteDeDatos<Q>,
  columnas = "*",
): Q {
  return cliente.from("organizacion").select(columnas) as unknown as Q;
}

/** Lo que el código necesita para llamar una operación de la base. */
export interface ClienteDeOperaciones {
  rpc(
    nombre: string,
    argumentos: Record<string, unknown>,
  ): PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>;
}

/** Un aviso tal como lo devuelve la operación de registro. */
export interface AvisoRegistrado {
  id: string;
  /** El día de la asignación, AAAA-MM-DD. */
  fecha: string;
  /** El instante tal como lo escribe la base, sin reinterpretarlo aquí. */
  recibidoEn: string;
  /** Nulo es puntual; un número, los minutos de la llegada tardía. */
  minutosRetraso: number | null;
  /** Verdadero si el aviso ya estaba y la operación no creó otro (HU-06.CA-3). */
  yaExistia: boolean;
}

/** El resultado de pedir el registro: el aviso, o la séptima respuesta. */
export type ResultadoDelRegistro =
  | { estado: "registrado"; aviso: AvisoRegistrado }
  | { estado: "volver-a-pedir"; mensaje: string };

/** El SQLSTATE con que la base nombra la séptima respuesta (D-124). */
const PUNTUAL_CON_NO_REPORTADO = "CT001";

/**
 * Llama a `public.registrar_aviso_inicio`, que es la única vía por la que nace
 * un aviso. Se llama con la sesión de la persona, nunca con la credencial del
 * sistema: la base le niega el privilegio a esa credencial, y esta función no
 * intenta rodearlo.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO (control F4)
 *   - La base registró, o devolvió el aviso que ya había: `registrado`.
 *   - La base rechazó con **CT001**: `volver-a-pedir`. Es la séptima respuesta
 *     del requisito, y se reconoce por el CÓDIGO y no por el texto del
 *     mensaje, que depende del idioma y de la redacción.
 *   - Cualquier otro error de la base: **se detiene**, con mensaje nuestro y
 *     el del motor como causa. No se disfraza de éxito ni de «vuelve a
 *     pedirlo», porque una confirmación falsa es lo que HU-06.CA-11 prohíbe.
 *   - Una respuesta sin la forma esperada: **se detiene**. No se rellena ni se
 *     interpreta: reparar es decidir con un dato que no entendemos.
 *   - Un argumento que no se puede leer —un instante ilegible, un retraso que
 *     no es entero no negativo—: se detiene ANTES de llamar.
 *
 * RADIO DEL FALLO: una petición.
 */
export async function registrarAviso(
  cliente: ClienteDeOperaciones,
  datos: { asignacionId: string; dia: string; recibidoEn: Date; minutosRetraso: number | null },
): Promise<ResultadoDelRegistro> {
  const ms = datos.recibidoEn?.getTime?.();
  if (typeof ms !== "number" || !Number.isFinite(ms)) {
    throw new Error(
      `El instante del aviso no se puede leer: «${String(datos.recibidoEn)}». No se envía a la base.`,
    );
  }
  if (datos.minutosRetraso !== null
      && (!Number.isInteger(datos.minutosRetraso) || datos.minutosRetraso < 0)) {
    throw new Error(
      `Los minutos de retraso tienen que ser nulo o un entero no negativo, y llegó `
      + `«${String(datos.minutosRetraso)}». No se envía a la base.`,
    );
  }

  const { data, error } = await cliente.rpc("registrar_aviso_inicio", {
    asignacion: datos.asignacionId,
    dia: datos.dia,
    recibido: new Date(ms).toISOString(),
    retraso: datos.minutosRetraso,
  });

  if (error) {
    if (error.code === PUNTUAL_CON_NO_REPORTADO) {
      return {
        estado: "volver-a-pedir",
        mensaje: "La pantalla quedó vieja: vuelve a pedir el aviso.",
      };
    }
    throw new Error("No se pudo registrar el aviso. Inténtalo de nuevo.", { cause: error });
  }

  const fila = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (
    !fila
    || typeof fila.aviso_id !== "string"
    || typeof fila.aviso_fecha !== "string"
    || typeof fila.aviso_recibido_en !== "string"
    || typeof fila.ya_existia !== "boolean"
    || !(fila.aviso_minutos_retraso === null || Number.isInteger(fila.aviso_minutos_retraso))
  ) {
    throw new Error(
      "No se pudo leer la respuesta de la operación de registro, así que no se afirma que el aviso "
      + "quedó: una confirmación falsa es peor que un fallo visible (HU-06.CA-11).",
    );
  }
  return {
    estado: "registrado",
    aviso: {
      id: fila.aviso_id,
      fecha: fila.aviso_fecha,
      recibidoEn: fila.aviso_recibido_en,
      minutosRetraso: fila.aviso_minutos_retraso as number | null,
      yaExistia: fila.ya_existia,
    },
  };
}

/** Lo que no es una consulta aunque se escriba `X.from(...)`. */
const NO_SON_CONSULTAS = new Set([
  "Array", "Buffer", "Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array",
  "Int32Array", "Uint32Array", "Float32Array", "Float64Array", "BigInt64Array", "BigUint64Array",
]);

/**
 * Cuántas consultas directas a la base hay en un texto de código: `.from(...)`
 * o `.rpc(...)` sobre un cliente, con cualquier argumento, y también por
 * corchetes (`["from"](...)`). `Array.from(...)` y sus parientes no cuentan.
 * Lo usa la prueba que vigila que el código consulte solo por este módulo.
 * Límite declarado: es una búsqueda en el texto, no un análisis del código.
 * No ve una consulta por `fetch` directo a la API de la base, ni un `from` sacado
 * del cliente por desestructuración o llamado con `.call`, ni un nombre de método
 * calculado en ejecución. Puede marcar en falso un `X.from(...)` que no es una
 * consulta (por ejemplo, de fechas); ese error es del lado seguro: la prueba falla.
 */
export function usosDirectos(codigo: string): number {
  let cuenta = 0;
  for (const m of codigo.matchAll(/([A-Za-z0-9_$]*)\s*\.\s*(?:from|rpc)\s*\(/g)) {
    if (!NO_SON_CONSULTAS.has(m[1])) cuenta += 1;
  }
  cuenta += (codigo.match(/\[\s*["'`](?:from|rpc)["'`]\s*\]\s*\(/g) ?? []).length;
  return cuenta;
}
