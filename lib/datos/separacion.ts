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
// `asignacion` entra en HU-06.4: el consultor lee las suyas, con el alias y la
// zona de su cliente y sus avisos del día dentro de la misma consulta.
export const TABLAS = ["organizacion", "usuario", "usuario_rol", "asignacion"] as const;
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

// ------------------------------------------------------------
// D-126 CAMBIÓ CÓMO LEE ESTA SECCIÓN, Y CONVIENE SABER QUÉ HABÍA ANTES
//
// Hasta el 01/12/2026 aquí vivían `consultarComoSistema` —una consulta a
// tabla, filtrada por la organización que se le pasara— y
// `listarOrganizacionesComoSistema`, con una lista `TABLAS_DEL_SISTEMA` de
// seis tablas. **Las tres se quitaron, y no por estilo: ya no PUEDEN
// funcionar.** D-126 le quitó a la credencial del sistema la lectura de
// tablas, así que una consulta suya a `organizacion` o a `parametro` responde
// «permission denied». Dejarlas habría sido peor que quitarlas: código que
// se lee como disponible y falla al usarse es la forma más cara de documentar
// una frontera.
//
// Lo que NO cambió es dónde vive la lectura: sigue aquí, donde P5 la ve. Lo
// que cambió es que ahora son LLAMADAS A OPERACIONES (`rpc`) y no consultas a
// tablas (`from`), y P5 vigila las dos formas por igual.
// ------------------------------------------------------------

/** Una organización con su zona horaria, tal como la devuelve la operación. */
export interface OrganizacionDelSistema {
  id: string;
  zonaHoraria: string;
}

/** Una fila de `parametro`, tal como la devuelve la operación. */
export interface ParametroDelSistema {
  organizacionId: string;
  clave: string;
  valor: number;
  vigenteDesde: string;
}

/** Lo que la primera operación entrega: las organizaciones y sus parámetros. */
export interface OrganizacionesDeLaEjecucion {
  organizaciones: OrganizacionDelSistema[];
  parametros: ParametroDelSistema[];
}

/** Una asignación de la ejecución, con el horario y la zona de su cliente. */
export interface AsignacionDelSistema {
  id: string;
  clienteId: string;
  aliasDelCliente: string;
  zonaHorariaDelCliente: string;
  inicio: string;
  fin: string | null;
  horaInicio: string;
  horaFin: string;
  diasLaborables: number[];
}

/** Un aviso o un no reportado del rango, ya separados por tipo. */
export interface MovimientosDelSistema {
  avisos: { asignacionId: string; fecha: string; recibidoEn: Date }[];
  noReportados: { asignacionId: string; fecha: string }[];
}

/**
 * La FORMA en que la base escribe las fechas: AAAA-MM-DD, y nada más.
 *
 * ⚠️ LÍMITE DECLARADO, Y ES DELIBERADO: comprueba la forma, NO el calendario.
 * «2026-13-45» pasa por aquí. Quien comprueba que el día exista de verdad es
 * `diaBienEscrito` (lib/aviso/regla.ts), que ya es el único dueño de esa
 * regla —forma, techo del año y existencia en el calendario— y la aplica a
 * cada fecha que la clasificación mira. Repetirla aquí sería tener la misma
 * regla en dos sitios que pueden discrepar, que es lo que
 * `parametroVigente` ya rechaza explícitamente para los rangos.
 *
 * NO DEJA NINGÚN HUECO, y conviene decir por qué: una fecha imposible que
 * entre por aquí se detiene en la regla, con mensaje propio, y su radio es la
 * asignación que la trae —el recorrido la aísla—. La base tampoco puede
 * producirla: las columnas son `date`. Lo que esta comprobación sí caza es lo
 * que la regla no mira: una fecha con OTRA forma —«01/12/2026», un instante
 * completo, una cadena vacía—, que llegaría a la comparación de texto y
 * elegiría el valor equivocado en silencio.
 */
const DIA = /^\d{4}-\d{2}-\d{2}$/;

/** La hora en que la base escribe las horas: HH:MM o HH:MM:SS. */
const HORA = /^\d{2}:\d{2}(:\d{2})?$/;

/**
 * Pide una operación de lectura y devuelve sus filas, o se detiene.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: la lista de filas que la operación entregó,
 * que puede estar vacía —y un vacío es un resultado, no un fallo—. Ante un
 * error de la base, o ante una respuesta que no es una lista, **se detiene**
 * con mensaje nuestro y el del motor como causa. No devuelve lista vacía ante
 * un error: eso convertiría «no pude leer» en «no hay nada», y «no hay avisos»
 * hace que se reporte a quien sí avisó.
 *
 * RADIO DEL FALLO: la lectura. Quien recorre decide si aísla la organización.
 */
async function filasDeLaOperacion(
  cliente: ClienteDeOperaciones,
  operacion: string,
  argumentos: Record<string, unknown>,
): Promise<Record<string, unknown>[]> {
  const { data, error } = await cliente.rpc(operacion, argumentos);
  if (error) {
    throw new Error(
      `No se pudo leer con la operación ${operacion}. No se sigue con un dato a medias.`,
      { cause: error },
    );
  }
  if (!Array.isArray(data)) {
    throw new Error(
      `La operación ${operacion} no devolvió una lista de filas, así que no se interpreta: `
      + "rellenar o adivinar sería decidir con un dato que no entendemos.",
    );
  }
  return data as Record<string, unknown>[];
}

/** Nombra el campo que no se pudo leer, con la operación de donde vino. */
function campoIlegible(operacion: string, campo: string, valor: unknown): Error {
  return new Error(
    `La operación ${operacion} devolvió «${campo}» con un valor que no se puede leer: `
    + `«${String(valor)}». No se repara: se detiene.`,
  );
}

/**
 * Las organizaciones de la ejecución, con sus parámetros, por
 * `public.organizaciones_de_la_ejecucion()`.
 *
 * Es la única lectura de todo el producto que no lleva organización, y está
 * aquí para que se vea: es la que las PRODUCE, así que no puede filtrarse por
 * lo que todavía no se sabe. Es el mismo argumento de `leerMiUsuario` una capa
 * más arriba. NO lleva datos de personas.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: las organizaciones sin repetir, y la lista
 * de parámetros. Una organización sin ningún parámetro aparece en la primera
 * lista y no aporta nada a la segunda — a propósito: el requisito pide que una
 * organización sin parámetro vigente se NOMBRE como fallida, y para nombrarla
 * hay que verla. Sin organizaciones, las dos listas vacías.
 *
 * SE DETIENE ante un identificador, una zona horaria, una clave, un valor o
 * una vigencia que no se puedan leer. **RADIO: la llamada entera**, y es el
 * correcto: sin la lista de organizaciones no hay nada que recorrer para
 * ninguna.
 */
export async function organizacionesDeLaEjecucion(
  cliente: ClienteDeOperaciones,
): Promise<OrganizacionesDeLaEjecucion> {
  const OP = "organizaciones_de_la_ejecucion";
  const filas = await filasDeLaOperacion(cliente, OP, {});
  const organizaciones = new Map<string, OrganizacionDelSistema>();
  const parametros: ParametroDelSistema[] = [];

  for (const fila of filas) {
    const id = fila.organizacion_id;
    if (typeof id !== "string" || !IDENTIFICADOR.test(id)) {
      throw campoIlegible(OP, "organizacion_id", id);
    }
    if (typeof fila.zona_horaria !== "string" || fila.zona_horaria.length === 0) {
      throw campoIlegible(OP, "zona_horaria", fila.zona_horaria);
    }
    organizaciones.set(id.toLowerCase(), { id, zonaHoraria: fila.zona_horaria });

    // La operación devuelve las tres columnas del parámetro en nulo cuando la
    // organización no tiene ninguno. Ese nulo SIGNIFICA «sin parámetros», no
    // «no se sabe», así que la fila se salta sin detener nada. Lo que no se
    // admite es media fila: una clave con el valor nulo, o al revés.
    const sinParametro = fila.clave === null && fila.valor === null && fila.vigente_desde === null;
    if (sinParametro) continue;

    if (typeof fila.clave !== "string" || fila.clave.length === 0) {
      throw campoIlegible(OP, "clave", fila.clave);
    }
    if (!Number.isInteger(fila.valor)) throw campoIlegible(OP, "valor", fila.valor);
    if (typeof fila.vigente_desde !== "string" || !DIA.test(fila.vigente_desde)) {
      throw campoIlegible(OP, "vigente_desde", fila.vigente_desde);
    }
    parametros.push({
      organizacionId: id,
      clave: fila.clave,
      valor: fila.valor as number,
      vigenteDesde: fila.vigente_desde,
    });
  }

  return { organizaciones: [...organizaciones.values()], parametros };
}

/**
 * Las asignaciones de una organización, por
 * `public.asignaciones_de_la_organizacion(uuid)`.
 *
 * ⚠️ ES LA LECTURA QUE MUEVE DATOS DE PERSONAS: trae el alias del cliente. La
 * respuesta de la ejecución no lo lleva (punto E-6), pero esta lectura sí, y
 * por eso se dice aquí.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: las asignaciones de esa organización, que
 * pueden ser ninguna. Una organización desconocida devuelve ninguna, igual que
 * una vacía: es D-67 —lo ajeno y lo inexistente responden igual—.
 *
 * SE DETIENE ante una organización mal formada —antes de llamar—, ante una
 * lista que llega al tope de filas de la API y puede venir cortada (D-154), y
 * ante cualquier campo ilegible: identificadores, fechas que no sean AAAA-MM-DD,
 * horas que no sean HH:MM(:SS) o días laborables que no sean enteros. `fin`
 * nulo SIGNIFICA «sin fecha de fin» y se conserva como nulo.
 * RADIO: una organización, si quien recorre la aísla.
 */
export async function asignacionesDeLaOrganizacion(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
): Promise<AsignacionDelSistema[]> {
  const OP = "asignaciones_de_la_organizacion";
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error(
      "No se leen las asignaciones con la credencial del sistema sin nombrar la organización: "
      + "para esa credencial el filtro es la única capa, así que una lectura sin organización "
      + "vería todas.",
    );
  }
  const filas = await filasDeLaOperacion(cliente, OP, { organizacion: organizacionId.toLowerCase() });
  if (filas.length >= TOPE_DE_FILAS) {
    throw new Error(
      `La lista de asignaciones llegó al tope de ${TOPE_DE_FILAS} filas y puede venir cortada: `
      + "a quien faltara no se le clasificaría, y nadie lo vería.",
    );
  }

  return filas.map((fila) => asignacionDeLaFila(OP, fila));
}

/**
 * Una asignación leída de una fila, o se detiene nombrando el campo. La usan la
 * lectura de la ejecución recurrente y la del consultor (HU-06.4): una sola
 * forma de entender una asignación.
 */
function asignacionDeLaFila(OP: string, fila: Record<string, unknown>): AsignacionDelSistema {
  if (typeof fila.asignacion_id !== "string" || !IDENTIFICADOR.test(fila.asignacion_id)) {
    throw campoIlegible(OP, "asignacion_id", fila.asignacion_id);
  }
  if (typeof fila.cliente_id !== "string" || !IDENTIFICADOR.test(fila.cliente_id)) {
    throw campoIlegible(OP, "cliente_id", fila.cliente_id);
  }
  if (typeof fila.alias_del_cliente !== "string" || fila.alias_del_cliente.length === 0) {
    throw campoIlegible(OP, "alias_del_cliente", fila.alias_del_cliente);
  }
  if (typeof fila.zona_horaria_del_cliente !== "string"
      || fila.zona_horaria_del_cliente.length === 0) {
    throw campoIlegible(OP, "zona_horaria_del_cliente", fila.zona_horaria_del_cliente);
  }
  if (typeof fila.inicio !== "string" || !DIA.test(fila.inicio)) {
    throw campoIlegible(OP, "inicio", fila.inicio);
  }
  if (!(fila.fin === null || (typeof fila.fin === "string" && DIA.test(fila.fin)))) {
    throw campoIlegible(OP, "fin", fila.fin);
  }
  if (typeof fila.hora_inicio !== "string" || !HORA.test(fila.hora_inicio)) {
    throw campoIlegible(OP, "hora_inicio", fila.hora_inicio);
  }
  if (typeof fila.hora_fin !== "string" || !HORA.test(fila.hora_fin)) {
    throw campoIlegible(OP, "hora_fin", fila.hora_fin);
  }
  if (!Array.isArray(fila.dias_laborables)
      || fila.dias_laborables.length === 0
      || !fila.dias_laborables.every((d) => Number.isInteger(d))) {
    throw campoIlegible(OP, "dias_laborables", JSON.stringify(fila.dias_laborables));
  }
  return {
    id: fila.asignacion_id,
    clienteId: fila.cliente_id,
    aliasDelCliente: fila.alias_del_cliente,
    zonaHorariaDelCliente: fila.zona_horaria_del_cliente,
    inicio: fila.inicio,
    fin: fila.fin as string | null,
    horaInicio: fila.hora_inicio,
    horaFin: fila.hora_fin,
    diasLaborables: fila.dias_laborables as number[],
  };
}

/**
 * Los avisos y los no reportados de una organización en un rango de días, por
 * `public.movimientos_de_la_organizacion(uuid, date, date)`, ya separados.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: las dos listas, cada una posiblemente
 * vacía. El rango incluye los dos extremos.
 *
 * SE DETIENE ante una organización mal formada o unas fechas que no sean
 * AAAA-MM-DD —antes de llamar—, ante un rango al revés —antes de llamar— y
 * ante un `tipo` que no sea «aviso» ni «no-reportado». **Ese último caso es el
 * que más importa:** un tipo desconocido tratado como «ninguno de los dos»
 * dejaría fuera un aviso, y un aviso que no se ve hace que se reporte a quien
 * sí avisó. Se detiene en vez de decidir.
 * RADIO: una organización, si quien recorre la aísla.
 */
export async function movimientosDeLaOrganizacion(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
  desde: string,
  hasta: string,
): Promise<MovimientosDelSistema> {
  const OP = "movimientos_de_la_organizacion";
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error(
      "No se leen los movimientos con la credencial del sistema sin nombrar la organización.",
    );
  }
  if (!DIA.test(desde ?? "")) {
    throw new Error(`El primer día del rango tiene que ser AAAA-MM-DD y llegó «${String(desde)}».`);
  }
  if (!DIA.test(hasta ?? "")) {
    throw new Error(`El último día del rango tiene que ser AAAA-MM-DD y llegó «${String(hasta)}».`);
  }
  if (desde > hasta) {
    throw new Error(
      `El rango está al revés: «${desde}» es posterior a «${hasta}». No se reordena ni se pide `
      + "vacío, porque un vacío haría que se reporte a quien sí avisó.",
    );
  }

  const filas = await filasDeLaOperacion(cliente, OP, {
    organizacion: organizacionId.toLowerCase(),
    desde,
    hasta,
  });

  const avisos: MovimientosDelSistema["avisos"] = [];
  const noReportados: MovimientosDelSistema["noReportados"] = [];

  for (const fila of filas) {
    if (typeof fila.asignacion_id !== "string" || !IDENTIFICADOR.test(fila.asignacion_id)) {
      throw campoIlegible(OP, "asignacion_id", fila.asignacion_id);
    }
    if (typeof fila.fecha !== "string" || !DIA.test(fila.fecha)) {
      throw campoIlegible(OP, "fecha", fila.fecha);
    }
    if (fila.tipo === "aviso") {
      if (typeof fila.recibido_en !== "string") {
        throw campoIlegible(OP, "recibido_en", fila.recibido_en);
      }
      const recibidoEn = new Date(fila.recibido_en);
      if (!Number.isFinite(recibidoEn.getTime())) {
        throw campoIlegible(OP, "recibido_en", fila.recibido_en);
      }
      avisos.push({ asignacionId: fila.asignacion_id, fecha: fila.fecha, recibidoEn });
    } else if (fila.tipo === "no-reportado") {
      noReportados.push({ asignacionId: fila.asignacion_id, fecha: fila.fecha });
    } else {
      throw new Error(
        `La operación ${OP} devolvió un tipo que no se conoce: «${String(fila.tipo)}». `
        + "No se trata como «ninguno de los dos»: un aviso que no se vea haría que se reporte a "
        + "quien sí avisó.",
      );
    }
  }

  return { avisos, noReportados };
}

/**
 * Toma el turno de una organización, por
 * `public.tomar_turno_de_la_organizacion(uuid, integer)`.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: `true` si esta llamada se queda con el
 * turno, `false` si otra lo tiene y no ha caducado. Nunca nulo.
 *
 * SE DETIENE ante una organización mal formada o una caducidad que no sea
 * entero positivo —antes de llamar—, ante un error de la base, y ante una
 * respuesta que no sea booleana. **Ese último caso importa:** un valor raro
 * leído como «sí» haría procesar una organización que otro está procesando, y
 * leído como «no» la saltaría sin motivo. Se detiene.
 * RADIO: una organización.
 */
export async function tomarTurnoDeLaOrganizacion(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
  caducidadEnMinutos: number,
): Promise<boolean> {
  const OP = "tomar_turno_de_la_organizacion";
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error("No se toma el turno sin nombrar la organización.");
  }
  if (!Number.isInteger(caducidadEnMinutos) || caducidadEnMinutos <= 0) {
    throw new Error(
      `La caducidad del turno tiene que ser un entero positivo de minutos y llegó `
      + `«${String(caducidadEnMinutos)}». Con cero o menos el turno nacería caducado y dos `
      + "ejecuciones procesarían la misma organización a la vez.",
    );
  }
  const { data, error } = await cliente.rpc(OP, {
    organizacion: organizacionId.toLowerCase(),
    caducidad_minutos: caducidadEnMinutos,
  });
  if (error) {
    throw new Error(`No se pudo tomar el turno de la organización.`, { cause: error });
  }
  if (typeof data !== "boolean") {
    throw new Error(
      `La operación ${OP} tiene que responder sí o no, y devolvió «${String(data)}». No se `
      + "interpreta: leerlo como «sí» haría procesar una organización que otra ejecución tiene.",
    );
  }
  return data;
}

/** Lo que la operación del no reportado responde. Tres resultados, no más. */
export type ResultadoDelNoReportado =
  | { resultado: "creado"; noReportadoId: string }
  | { resultado: "ya-estaba"; noReportadoId: string }
  | { resultado: "ya-aviso" };

/**
 * Pide el registro de un no reportado, por
 * `public.registrar_no_reportado(uuid, date, timestamptz, integer)`.
 *
 * Se llama con la credencial del sistema, que es la única que la ejecuta: el
 * reporte no se crea usando la aplicación.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO
 *   - `creado`: la operación escribió la fila, y viene su identificador.
 *   - `ya-estaba`: ya había una de esa asignación y ese día. **Se conserva con
 *     su hora y sus minutos originales** (HU-06.CA-7), y viene su
 *     identificador. No es un error: es el escenario de las ejecuciones
 *     siguientes.
 *   - `ya-aviso`: la persona había avisado, visto DENTRO de la transacción de
 *     la operación y con el candado puesto. Puede llegar aunque la
 *     clasificación no lo viera, porque el aviso pudo entrar mientras se
 *     procesaban las asignaciones anteriores de esta misma llamada. Es uno de
 *     los dos resultados que admite HU-07.CA-20.
 *   - Cualquier error de la base: **se detiene**, con mensaje nuestro y el del
 *     motor como causa. No se disfraza de ninguno de los tres.
 *   - Un resultado que no sea uno de los tres, o una fila sin la forma
 *     esperada: **se detiene**. No se interpreta.
 *   - Un día mal escrito, un instante ilegible o unos minutos que no sean
 *     entero no negativo: se detiene ANTES de llamar. Aquí un nulo en los
 *     minutos no significa «puntual» como en el aviso: la columna es
 *     obligatoria, así que un nulo no significa nada.
 *
 * RADIO DEL FALLO: una asignación. El recorrido sigue con las demás.
 */
export async function registrarNoReportado(
  cliente: ClienteDeOperaciones,
  datos: { asignacionId: string; dia: string; detectadoEn: Date; minutosRetraso: number },
): Promise<ResultadoDelNoReportado> {
  const OP = "registrar_no_reportado";
  if (!IDENTIFICADOR.test(datos.asignacionId ?? "")) {
    throw new Error(
      `No se registra un no reportado sin una asignación bien formada: «${String(datos.asignacionId)}».`,
    );
  }
  if (!DIA.test(datos.dia ?? "")) {
    throw new Error(
      `El día del no reportado tiene que ser AAAA-MM-DD y llegó «${String(datos.dia)}». No se envía a la base.`,
    );
  }
  const ms = datos.detectadoEn?.getTime?.();
  if (typeof ms !== "number" || !Number.isFinite(ms)) {
    throw new Error(
      `El instante de la ejecución no se puede leer: «${String(datos.detectadoEn)}». No se envía a la base.`,
    );
  }
  if (!Number.isInteger(datos.minutosRetraso) || datos.minutosRetraso < 0) {
    throw new Error(
      `Los minutos de retraso tienen que ser un entero no negativo y llegaron `
      + `«${String(datos.minutosRetraso)}». Aquí un nulo no significa «puntual»: la columna es obligatoria.`,
    );
  }

  const { data, error } = await cliente.rpc(OP, {
    asignacion: datos.asignacionId.toLowerCase(),
    dia: datos.dia,
    detectado: new Date(ms).toISOString(),
    retraso: datos.minutosRetraso,
  });
  if (error) {
    throw new Error("No se pudo registrar el no reportado.", { cause: error });
  }

  const fila = Array.isArray(data) ? (data[0] as Record<string, unknown> | undefined) : undefined;
  if (!fila || typeof fila.resultado !== "string") {
    throw new Error(
      `No se pudo leer la respuesta de ${OP}, así que no se afirma que el no reportado quedó: `
      + "una confirmación falsa es peor que un fallo visible.",
    );
  }
  if (fila.resultado === "ya-aviso") return { resultado: "ya-aviso" };
  if (fila.resultado === "creado" || fila.resultado === "ya-estaba") {
    if (typeof fila.no_reportado_id !== "string" || !IDENTIFICADOR.test(fila.no_reportado_id)) {
      throw campoIlegible(OP, "no_reportado_id", fila.no_reportado_id);
    }
    return { resultado: fila.resultado, noReportadoId: fila.no_reportado_id };
  }
  throw new Error(
    `La operación ${OP} devolvió un resultado que no se conoce: «${fila.resultado}». `
    + "No se interpreta ni se cuenta como ninguno de los tres.",
  );
}

/** Los argumentos comunes de las lecturas del correo, o se detiene ANTES de llamar. */
function argumentosDelCorreo(organizacionId: string, ahora: Date): { organizacion: string; ahora: string } {
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error("No se lee lo que falta notificar sin nombrar la organización: el filtro es la única capa.");
  }
  if (Number.isNaN(ahora.getTime())) {
    throw new Error("El instante de la ejecución no se puede leer. No se envía a la base.");
  }
  return { organizacion: organizacionId.toLowerCase(), ahora: ahora.toISOString() };
}

/**
 * Lo que falta notificar de una organización, por
 * `public.no_reportados_por_notificar(uuid, timestamptz)` (HU-07.4): desde 24
 * horas antes del instante, sin tope hacia adelante (D-150), y con el supervisor activo y con su rol (D-148), que es lo que
 * decide la operación.
 *
 * Es la lectura que más datos de personas mueve, y solo para armar el correo.
 * Devuelve la lista, quizá vacía. Se detiene ante un error de la base o un campo
 * que no se puede leer. RADIO: los correos de una organización.
 */
export async function noReportadosPorNotificar(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
  ahora: Date,
): Promise<{
  noReportadoId: string; fecha: string; minutosRetraso: number; nombre: string; telefono: string;
  aliasDelCliente: string; horaComprometida: string; supervisorId: string; supervisorCorreo: string;
}[]> {
  const OP = "no_reportados_por_notificar";
  const filas = await filasDeLaOperacion(cliente, OP, argumentosDelCorreo(organizacionId, ahora));
  return filas.map((fila) => {
    const texto = (campo: string, forma: RegExp): string => {
      const valor = fila[campo];
      if (typeof valor !== "string" || !forma.test(valor)) throw campoIlegible(OP, campo, valor);
      return valor;
    };
    const minutos = fila.minutos_retraso;
    if (!Number.isInteger(minutos) || (minutos as number) < 0) throw campoIlegible(OP, "minutos_retraso", minutos);
    return {
      noReportadoId: texto("no_reportado_id", IDENTIFICADOR),
      fecha: texto("fecha", DIA),
      minutosRetraso: minutos as number,
      nombre: texto("nombre", /./),
      telefono: texto("telefono", /./),
      aliasDelCliente: texto("alias_del_cliente", /./),
      horaComprometida: texto("hora_comprometida", HORA).slice(0, 5),
      supervisorId: texto("supervisor_id", IDENTIFICADOR),
      supervisorCorreo: texto("supervisor_correo", /@/),
    };
  });
}

/**
 * Cuántos no reportados de una organización pasaron las 24 horas sin
 * notificarse, por `public.vencidos_sin_notificar(uuid, timestamptz)`. Un entero
 * no negativo, o se detiene. RADIO: los correos de una organización.
 */
export async function vencidosSinNotificar(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
  ahora: Date,
): Promise<number> {
  const OP = "vencidos_sin_notificar";
  const { data, error } = await cliente.rpc(OP, argumentosDelCorreo(organizacionId, ahora));
  if (error) throw new Error("No se pudo contar los vencidos sin notificar.", { cause: error });
  if (!Number.isInteger(data) || (data as number) < 0) throw campoIlegible(OP, "conteo", data);
  return data as number;
}

/**
 * Marca un no reportado como notificado, por
 * `public.marcar_no_reportado_notificado(uuid, uuid, timestamptz)` (D-129).
 * `ya-estaba` no es un error: es el reintento de D-82. Se detiene ante un error
 * de la base o una respuesta desconocida. RADIO: un no reportado, que saldría
 * otra vez en el correo siguiente.
 */
export async function marcarNotificado(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
  noReportadoId: string,
  aceptadoEn: Date,
): Promise<"marcado" | "ya-estaba"> {
  if (!IDENTIFICADOR.test(organizacionId ?? "") || !IDENTIFICADOR.test(noReportadoId ?? "")) {
    throw new Error("No se marca un no reportado sin nombrar su organización y su fila.");
  }
  if (Number.isNaN(aceptadoEn.getTime())) {
    throw new Error("El instante en que se aceptó el correo no se puede leer. No se envía a la base.");
  }
  const { data, error } = await cliente.rpc("marcar_no_reportado_notificado", {
    organizacion: organizacionId.toLowerCase(),
    no_reportado: noReportadoId.toLowerCase(),
    aceptado: aceptadoEn.toISOString(),
  });
  if (error) throw new Error("No se pudo marcar el no reportado como notificado.", { cause: error });
  if (data !== "marcado" && data !== "ya-estaba") {
    throw new Error("La operación de la marca devolvió una respuesta que no se conoce. No se interpreta.");
  }
  return data;
}

/**
 * Suelta el turno de una organización, por
 * `public.soltar_turno_de_la_organizacion(uuid)`.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: nada. Soltar un turno que ya estaba soltado
 * no es un error — la situación final es la misma.
 *
 * SE DETIENE ante una organización mal formada —antes de llamar— y ante un
 * error de la base. RADIO: una organización. Quien llama tiene que soltarlo
 * también cuando el proceso de esa organización falló, o quedaría tomado hasta
 * que caduque.
 */
export async function soltarTurnoDeLaOrganizacion(
  cliente: ClienteDeOperaciones,
  organizacionId: string,
): Promise<void> {
  if (!IDENTIFICADOR.test(organizacionId ?? "")) {
    throw new Error("No se suelta el turno sin nombrar la organización.");
  }
  const { error } = await cliente.rpc("soltar_turno_de_la_organizacion", {
    organizacion: organizacionId.toLowerCase(),
  });
  if (error) {
    throw new Error("No se pudo soltar el turno de la organización.", { cause: error });
  }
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
 *   - Un argumento que no se puede leer —un instante del toque ilegible, un
 *     retraso que no es entero no negativo, un inicio comprometido ilegible—:
 *     se detiene ANTES de llamar, en ese orden (el porqué del orden está
 *     junto a la comprobación del inicio, abajo).
 *
 * QUÉ MANDA, Y POR QUÉ EL INICIO VIAJA (D-127, D-128)
 *   La asignación, el día, el instante del toque, los minutos y el INICIO
 *   COMPROMETIDO con que se clasificó. La base no le cree a quien llama: con
 *   ese inicio recomprueba la clasificación —leyéndolo como hora local del
 *   cliente, la dirección no ambigua— y con el margen vigente a la fecha de hoy
 *   de la organización. Si algo no cuadra, rechaza, y aquí eso es «cualquier
 *   otro error de la base».
 *
 * RADIO DEL FALLO: una petición.
 */
export async function registrarAviso(
  cliente: ClienteDeOperaciones,
  datos: {
    asignacionId: string;
    dia: string;
    recibidoEn: Date;
    minutosRetraso: number | null;
    /** El inicio comprometido con que se clasificó, que la base comprueba (D-128). */
    inicioComprometido: Date;
  },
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
  // Mismo dominio y mismo trato que el instante del toque: si no se puede
  // leer, se detiene ANTES de llamar. No se rellena con el instante del toque
  // ni con nada: rellenarlo sería decidir la clasificación con un dato que no
  // entendemos, y la base lo rechazaría de todos modos.
  // VA AL FINAL de las tres comprobaciones a propósito. Puesto antes de la de
  // los minutos se adelantaba a ella, y N7 —que manda un retraso que no es
  // entero— recibía el mensaje del inicio en vez del suyo. Medido el
  // 01/12/2026: el orden de las comprobaciones es parte de lo que cada caso
  // afirma, no un detalle de escritura.
  const msInicio = datos.inicioComprometido?.getTime?.();
  if (typeof msInicio !== "number" || !Number.isFinite(msInicio)) {
    throw new Error(
      `El inicio comprometido del aviso no se puede leer: «${String(datos.inicioComprometido)}». `
      + "No se envía a la base.",
    );
  }

  const { data, error } = await cliente.rpc("registrar_aviso_inicio", {
    asignacion: datos.asignacionId,
    dia: datos.dia,
    recibido: new Date(ms).toISOString(),
    retraso: datos.minutosRetraso,
    inicio: new Date(msInicio).toISOString(),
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

// ============================================================
// LO QUE LEE EL CONSULTOR PARA SU PANTALLA (HU-06.4)
//
// Con la sesión de la persona, así que rigen las dos capas: el filtro de aquí y
// las reglas de la base. Las tres lecturas se detienen ante un error o un dato
// que no se entiende: «no pude leer» no es «no hay», y sin ver un aviso la
// pantalla ofrecería avisar otra vez. RADIO: la petición de esa persona.
// ============================================================

/**
 * El tope de filas de la API (`max_rows` de la sección [api] de supabase/config.toml). Una respuesta
 * con ese número de filas puede venir cortada y la API no lo dice. Los dos números
 * tienen que ser el mismo: con un `max_rows` menor, una lista cortada quedaría por
 * debajo de este tope y pasaría por completa. Lo fija N26 de
 * tests/unit/separacion-sistema.test.ts, que lee la configuración del repositorio
 * (hallazgo 1 de la ronda 1 del tramo 10). LÍMITE: esa es la de la base local; la
 * de un proyecto desplegado se fija en su panel, y N26 no la ve.
 */
export const TOPE_DE_FILAS = 1000;

/** Las filas de «mis asignaciones» con esas columnas, o se detiene con ese mensaje. */
async function misAsignaciones<Q extends Filtrable<Q> & VariasFilas>(
  cliente: { from(tabla: string): { select(columnas?: string): Q } },
  identidad: Identidad,
  columnas: string,
  dia: string | null,
  siFalla: string,
): Promise<Record<string, unknown>[]> {
  let consulta = consultar(cliente, identidad, "asignacion", columnas)
    .eq("consultor_id", identidad.usuarioId);
  if (dia !== null) consulta = consulta.eq("aviso_inicio.fecha", dia);
  const { data, error } = await consulta.then((v) => v);
  if (error) throw new Error(siFalla, { cause: error });
  if (!Array.isArray(data)) throw new Error(`${siFalla} La respuesta no es una lista.`);
  if (data.length >= TOPE_DE_FILAS) {
    throw new Error(`${siFalla} La lista llegó al tope de ${TOPE_DE_FILAS} filas y puede venir cortada.`);
  }
  return data as Record<string, unknown>[];
}

/**
 * Las asignaciones en las que quien pregunta es el consultor, vigentes o no: el
 * motivo «ya terminó» necesita también las pasadas. Vacía si no tiene ninguna.
 */
export async function asignacionesDelConsultor<Q extends Filtrable<Q> & VariasFilas>(
  cliente: { from(tabla: string): { select(columnas?: string): Q } },
  identidad: Identidad,
): Promise<AsignacionDelSistema[]> {
  const filas = await misAsignaciones(
    cliente, identidad,
    "id, cliente_id, inicio, fin, hora_inicio, hora_fin, dias_laborables, cliente(alias, zona_horaria)",
    null, "No se pudieron leer tus asignaciones.");
  return filas.map((fila) => {
    const suCliente = fila.cliente as { alias?: unknown; zona_horaria?: unknown } | null;
    return asignacionDeLaFila("asignacion", {
      ...fila,
      asignacion_id: fila.id,
      alias_del_cliente: suCliente?.alias,
      zona_horaria_del_cliente: suCliente?.zona_horaria,
    });
  });
}

/**
 * Los avisos de esas asignaciones en esos días, y solo en esos. Va un día por
 * consulta porque la lista completa crece cada día laborable y acabaría pasando
 * el tope de filas. Hay a lo sumo un aviso por asignación y día.
 */
export async function avisosDelConsultor<Q extends Filtrable<Q> & VariasFilas>(
  cliente: { from(tabla: string): { select(columnas?: string): Q } },
  identidad: Identidad,
  dias: string[],
): Promise<{ asignacionId: string; fecha: string; recibidoEn: Date }[]> {
  const OP = "aviso_inicio";
  const porDia = await Promise.all([...new Set(dias)].map((dia) => misAsignaciones(
    cliente, identidad, "id, aviso_inicio(fecha, recibido_en)", dia,
    "No se pudieron leer tus avisos.")));
  return porDia.flat().flatMap((fila) => {
    if (typeof fila.id !== "string") throw campoIlegible(OP, "asignacion_id", fila.id);
    const asignacionId = fila.id;
    if (!Array.isArray(fila.aviso_inicio)) throw campoIlegible(OP, "avisos", fila.aviso_inicio);
    return (fila.aviso_inicio as Record<string, unknown>[]).map((aviso) => {
      if (typeof aviso.fecha !== "string" || !DIA.test(aviso.fecha)) {
        throw campoIlegible(OP, "fecha", aviso.fecha);
      }
      const recibidoEn = new Date(typeof aviso.recibido_en === "string" ? aviso.recibido_en : NaN);
      if (Number.isNaN(recibidoEn.getTime())) throw campoIlegible(OP, "recibido_en", aviso.recibido_en);
      return { asignacionId, fecha: aviso.fecha, recibidoEn };
    });
  });
}

/**
 * El margen vigente de la organización de quien pregunta, en minutos, por
 * `public.margen_vigente` (D-143, D-146). Recibe el instante del toque y la base
 * saca de él la fecha de la organización: aquí no se elige ninguna fecha.
 * Devuelve un entero mayor que 0, o se detiene. No supone un margen.
 */
export async function margenVigente(cliente: ClienteDeOperaciones, recibidoEn: Date): Promise<number> {
  if (Number.isNaN(recibidoEn.getTime())) {
    throw new Error("El instante con que se pide el margen no se puede leer. No se envía a la base.");
  }
  const { data, error } = await cliente.rpc("margen_vigente", { recibido: recibidoEn.toISOString() });
  if (error) throw new Error("No se pudo leer el margen de tu organización.", { cause: error });
  if (!Number.isInteger(data) || (data as number) <= 0) {
    throw new Error(`El margen que devolvió la base no es un entero mayor que 0: «${String(data)}».`);
  }
  return data as number;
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
