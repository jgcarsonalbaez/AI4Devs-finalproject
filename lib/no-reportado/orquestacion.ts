// HU-07.3 · El recorrido de la ejecución recurrente: qué organizaciones le
// toca a esta llamada, y qué se hace con cada una.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
// recurrente» (HU-07.CA-1, CA-15, RNF-3, D-51), «Protección de la ejecución
// recurrente» (punto E-6) y «Recuperación tras una caída» (HU-07.CA-11,
// RNF-4, RA-6).
// Decisiones que lo gobiernan: D-124 (el cálculo vive en la regla, no aquí),
// D-125 (la lectura pasa por el módulo vigilado) y D-126 (y lo hace por
// operaciones de la base, no por consultas a tablas).
// Pruebas: tests/unit/orquestacion.test.ts.
//
// ============================================================
// QUÉ HACE ESTA PIEZA, Y SOBRE TODO QUÉ NO HACE
// ============================================================
// Hace tres cosas y ninguna más: pedir los datos, llamar a la regla con ellos,
// y pedir el registro de lo que la regla diga. NO calcula.
//
//   · a quién le toca esta llamada → `leCorresponde` (lib/no-reportado/ejecucion)
//   · qué parámetro rige hoy       → `parametroVigente` (lib/no-reportado/regla)
//   · qué se hace con cada una     → `clasificarAsignacion` (ídem)
//   · el día de cada asignación    → `diaDeLaAsignacion` (lib/aviso/regla)
//
// Si alguna vez aparece aquí una comparación de fechas o una resta de minutos,
// es que se rompió D-124 y hay la misma regla en dos sitios que pueden
// discrepar.
//
// ============================================================
// EL INSTANTE ES UNO SOLO PARA TODA LA LLAMADA, Y ENTRA COMO PARÁMETRO
// ============================================================
// Ninguna función de aquí mira el reloj. El instante lo toma quien llama —la
// ruta— una vez, y viaja hasta el fondo. Si cada organización tomara el suyo,
// dos organizaciones del mismo intervalo podrían caer en tramos distintos de
// la rejilla, y el recorrido dejaría de ser explicable.
//
// HAY DOS EXCEPCIONES, y son deliberadas. El reloj de la medición: el tiempo
// que tarda cada organización se mide con un reloj monótono, que es para lo
// que sirve, y NO entra en ninguna decisión. Mide, no decide. Y
// `instanteDeAceptacion` (HU-07.4): `notificado_en` es cuándo el servicio de
// correo aceptó el mensaje, que es posterior al instante de la llamada.
//
// ============================================================
// LA RESPUESTA NO LLEVA DATOS DE PERSONAS (punto E-6)
// ============================================================
// Esto es el punto que D-126 dejó señalado como el que había que cuidar. Las
// operaciones intermedias SÍ mueven datos de personas —el alias del cliente,
// el horario—, pero de aquí sale únicamente: qué organización, en qué estado
// quedó, CUÁNTAS asignaciones de cada clase, y cuánto tardó. Ni un
// identificador de persona, ni un alias, ni una fecha de nadie.
// Ni siquiera los identificadores de las asignaciones que fallaron: de esas
// sale el CONTEO y el motivo. Un identificador de asignación no es el nombre
// de nadie, pero con él y una lectura se llega a una persona, y la respuesta
// de esta operación viaja al registro del disparador, que no es nuestro.
//
// ============================================================
// LA RECUPERACIÓN TRAS UNA CAÍDA NO ES CÓDIGO: ES UNA AUSENCIA
// ============================================================
// El requisito pide que, al volver, la primera ejecución de cada organización
// reporte lo que quedó pendiente del día. Aquí no hay nada que lo implemente,
// y eso es correcto: `clasificarAsignacion` mira el DÍA EN CURSO de cada
// asignación completo, no el último intervalo, así que una asignación cuyo
// margen venció hace hora y media se clasifica igual en la llamada de las
// 10:30 que se habría clasificado en la de las 09:00. Lo que haría falta para
// ROMPER la recuperación sería filtrar por «lo que venció desde la última
// llamada», y eso es justo lo que no se hace.
// Y por lo mismo, «lo de ayer no se recupera» tampoco es código: el día lo da
// `diaDeLaAsignacion(asignacion, ahora)`, que es el de hoy en la zona del
// cliente. Ayer no entra porque nunca se pregunta por ayer.
// Lo fijan los dos escenarios del requisito, probados en tests/unit.
import { armarCorreos, type Canal } from "@/lib/no-reportado/correo";
import {
  clasificarAsignacion,
  hoyDeLaOrganizacion,
  parametroVigente,
  type Clave,
  type Organizacion,
  type Parametro,
} from "@/lib/no-reportado/regla";
import { leCorresponde, minutosDeLaLlamada, PASO_DE_LA_REJILLA } from "@/lib/no-reportado/ejecucion";
import { diaDeLaAsignacion, type Asignacion } from "@/lib/aviso/regla";
import {
  asignacionesDeLaOrganizacion,
  marcarNotificado,
  movimientosDeLaOrganizacion,
  noReportadosPorNotificar,
  organizacionesDeLaEjecucion,
  registrarNoReportado,
  soltarTurnoDeLaOrganizacion,
  tomarTurnoDeLaOrganizacion,
  vencidosSinNotificar,
  type ClienteDeOperaciones,
} from "@/lib/datos/separacion";

/**
 * Cuántos minutos vale un turno antes de que otra ejecución pueda retomarlo.
 *
 * ⚠️ ESTE NÚMERO ES UNA DECISIÓN DE ESTE TICKET, NO DEL REQUISITO. La
 * especificación exige que una organización no se procese dos veces a la vez
 * (punto 5) y no dice cuánto dura el turno. Son tres pasos de la rejilla, y la
 * razón de que haya un plazo —y no un turno eterno— es que una llamada que se
 * cae entre tomar el turno y soltarlo dejaría a su organización sin procesar
 * para siempre.
 *
 * LAS DOS CONSECUENCIAS, DICHAS A LOS DOS LADOS:
 *   · Más alto: tras una caída, esa organización espera más antes de volver a
 *     procesarse. Nadie reporta mientras tanto.
 *   · Más bajo: una llamada lenta pero viva puede ver su turno retomado, y dos
 *     ejecuciones procesarían la organización a la vez. Eso NO duplica ningún
 *     no reportado —lo impide la unicidad por asignación y día— y a lo sumo
 *     repite un correo, que es el caso que D-82 ya acepta.
 *
 * Tres pasos es la primera cifra con la que una llamada normal —que en esta
 * entrega procesa dos organizaciones y pocas decenas de asignaciones— no se
 * acerca al plazo, y a la vez una caída no deja a nadie fuera más de un cuarto
 * de hora. ~~**Queda a confirmar con la Dirección**, porque es un número que
 * elegimos nosotros.~~ **Aprobado por la Dirección el 01/12/2026 (D-130)**, y
 * con él la excepción que trae: si una llamada pasa de este plazo, otra puede
 * retomar su turno y las dos procesan la organización a la vez. Está declarada
 * en «Riesgos aceptados» de no-reportados/spec.md, con lo que la cubre. *La
 * frase «una llamada normal no se acerca al plazo» de arriba NO está medida.*
 */
export const CADUCIDAD_DEL_TURNO_EN_MINUTOS = PASO_DE_LA_REJILLA * 3;

/** Las dos claves que la ejecución necesita de `parametro`. */
const INTERVALO: Clave = "intervalo_minutos";
const MARGEN: Clave = "margen_minutos";

/** En qué estado quedó una organización en esta llamada. Uno solo, el suyo. */
export type EstadoDeLaOrganizacion =
  /** Se procesó: se clasificaron sus asignaciones. */
  | "procesada"
  /** Los minutos de esta llamada no son múltiplo de su intervalo. */
  | "no-le-toca"
  /** Otra ejecución tiene su turno; esta la salta y lo dice (punto 5). */
  | "saltada"
  /** Algo suyo no se pudo leer o no se pudo decidir. Las demás siguen. */
  | "fallo";

/**
 * Lo que la respuesta dice de una organización. **Solo conteos y tiempos**
 * (punto E-6): ni un dato de persona.
 */
export interface ResultadoDeOrganizacion {
  organizacionId: string;
  estado: EstadoDeLaOrganizacion;
  /** Por qué, cuando el estado no es «procesada». Nuestro mensaje, no el del motor. */
  motivo?: string;
  /** Cuántas asignaciones se miraron. Solo si se procesó. */
  asignacionesVistas?: number;
  /** Cuántos no reportados nacieron en esta llamada. */
  creados?: number;
  /** Cuántos ya estaban de una llamada anterior (se conservan). */
  yaEstaban?: number;
  /** Cuántas no se reportaron porque la persona había avisado. */
  yaAvisaron?: number;
  /** Cuántas no se reportaron por cualquier otro motivo de la regla. */
  noReportables?: number;
  /** Cuántas asignaciones fallaron por su cuenta sin tumbar a las demás. */
  asignacionesConFallo?: number;
  /** Cuántos correos aceptó el servicio. Estos cuatro, solo si se procesó y se pudo leer qué faltaba. */
  correosEnviados?: number;
  /** Cuántos no aceptó, o no se supo: sus no reportados salen en la llamada siguiente. */
  correosFallidos?: number;
  /** Cuántos no reportados salieron en un correo aceptado y no se pudieron marcar: se repetirán (D-82). */
  marcasFallidas?: number;
  /** Cuántos pasaron las 24 horas sin notificarse: ya no se envían. */
  vencidosSinNotificar?: number;
  /**
   * Verdadero si el turno no se pudo soltar al terminar: la organización
   * quedará saltada hasta que caduque. Solo aparece cuando pasó.
   */
  turnoSinSoltar?: true;
  /** Cuánto tardó esta organización, en milisegundos. */
  duracionEnMs: number;
}

/** Lo que la ejecución entera devuelve. Nada de esto identifica a una persona. */
export interface ResultadoDeLaEjecucion {
  /** El instante de la llamada, tal como lo tomó quien llamó. */
  instanteDeLaLlamada: string;
  /** Los minutos de la rejilla con que se decidió a quién le tocaba. */
  minutosDeLaLlamada: number;
  /**
   * Cuánto pasó desde el minuto de la rejilla en que cae la llamada —el
   * múltiplo de cinco inmediatamente anterior—, en milisegundos.
   *
   * ⚠️ NO ES EL RETRASO DEL DISPARADOR, y se llamaba así
   * (`retrasoDelDisparadorEnMs`) hasta el hallazgo 9 —MEDIO— de la ronda 1 de
   * la revisión del tramo 8. La ruta no recibe el instante en que el
   * disparador DEBÍA llamar, así que un retraso de un paso o más no se
   * distingue de una llamada a tiempo del paso siguiente: una llamada de las
   * 09:05 que llega a las 09:11 anota un minuto, no seis. Mide bien solo los
   * retrasos menores que un paso. Límite declarado en no-reportados/spec.md.
   */
  desfaseEnLaRejillaEnMs: number;
  /** Cuánto tardó la llamada entera, en milisegundos. */
  duracionEnMs: number;
  /** Una entrada por organización, en el orden en que se atendieron. */
  organizaciones: ResultadoDeOrganizacion[];
}

/** Lo que la pieza necesita del reloj de medición. Entra para poder probarse. */
export interface RelojDeMedicion {
  /** Milisegundos monótonos. No es la hora: no decide nada. */
  ahoraEnMs(): number;
}

/** El reloj monótono de verdad. `performance.now()` no salta con la hora del sistema. */
const RELOJ_MONOTONO: RelojDeMedicion = { ahoraEnMs: () => performance.now() };

/**
 * Convierte una asignación leída por la operación en la que la regla espera.
 * Es un cambio de forma y nada más: no rellena ni interpreta ningún campo.
 */
function comoLaEsperaLaRegla(leida: {
  id: string;
  clienteId: string;
  aliasDelCliente: string;
  zonaHorariaDelCliente: string;
  inicio: string;
  fin: string | null;
  horaInicio: string;
  horaFin: string;
  diasLaborables: number[];
}): Asignacion {
  return {
    id: leida.id,
    clienteId: leida.clienteId,
    aliasDelCliente: leida.aliasDelCliente,
    zonaHorariaDelCliente: leida.zonaHorariaDelCliente,
    inicio: leida.inicio,
    fin: leida.fin,
    horaInicio: leida.horaInicio,
    horaFin: leida.horaFin,
    diasLaborables: leida.diasLaborables,
  };
}

/** En qué paso del recorrido falló una organización. Cada uno, su mensaje fijo. */
type Fase = "parametros" | "turno" | "asignaciones";

const MENSAJE_DE_LA_FASE: Record<Fase, string> = {
  parametros: "No se pudieron leer sus parámetros vigentes.",
  turno: "No se pudo tomar su turno.",
  asignaciones: "No se pudo leer o procesar sus asignaciones.",
};

/**
 * El motivo de un fallo: QUÉ PASO falló, y nada del error.
 *
 * QUÉ RECIBE Y QUÉ DEVUELVE: la fase, y uno de tres textos fijos. Ningún dato
 * del error entra en él —ni su mensaje, ni su causa—, así que para un mismo
 * paso el motivo es siempre el mismo, venga el error que venga.
 *
 * POR QUÉ NO SE PASA EL MENSAJE DEL ERROR, NI SIQUIERA EL NUESTRO: la
 * respuesta viaja al registro del disparador, que no es nuestro, y el
 * requisito dice que no lleva datos de personas (punto E-6). Esta función
 * devolvía `error.message` creyendo que eso era «nuestro mensaje», y lo era;
 * pero los mensajes del módulo de datos INTERPOLAN el valor que no pudieron
 * leer —un identificador, un alias, una fecha—, así que el dato salía dentro
 * de nuestro propio texto. Hallazgo 6 —ALTO— de la ronda 1 del tramo 8; lo
 * fija el caso N11 de tests/unit/orquestacion.test.ts.
 *
 * LO QUE CUESTA, DICHO: el motivo de la respuesta ya no dice por qué falló,
 * solo dónde. ~~Para saber por qué hay que reproducirlo. Es la elección del
 * requisito: entre un registro que diagnostica y uno que no saca datos de
 * personas, el segundo.~~ *Eso culpaba al requisito de una pérdida nuestra:
 * el punto E-6 restringe la RESPUESTA, y el error se perdía porque los `catch`
 * lo descartaban sin dejarlo en ningún sitio (revisión interna de las
 * correcciones del tramo 8, MEDIO-4).* Ahora cada fallo va también al registro
 * del servidor con `registrarFalloEnElServidor`: la organización, el paso y el
 * código del motor —sin el mensaje, porque la fila «Registro de la ejecución»
 * del spec pide también ese registro sin datos de personas—. Para el porqué
 * completo sigue haciendo falta reproducirlo; para saber qué pasó, ya no.
 */
function motivoDe(fase: Fase): string {
  return `${MENSAJE_DE_LA_FASE[fase]} El detalle no se copia en la respuesta: puede llevar datos `
    + "de personas (punto E-6).";
}

/** Los pasos que pueden fallar sin detener la llamada, tal como se registran. */
type PasoQueFalla = Fase | "asignacion" | "leer-correo" | "enviar-correo" | "marcar-notificado" | "soltar-turno";

/**
 * El código del motor de un error, si lo trae y tiene forma de código; si no,
 * un texto fijo.
 *
 * QUÉ RECIBE Y QUÉ DEVUELVE EN TODO SU DOMINIO (control F4): cualquier valor.
 * Recorre el error y sus causas —como mucho cinco niveles, así que termina
 * siempre, también con una cadena de causas circular— y devuelve el primer
 * `code` que sea un SQLSTATE (cinco caracteres de `0-9A-Z`) o un código de
 * PostgREST (`PGRST` y tres dígitos). Cualquier otra cosa —un `code` con otra
 * forma— no se devuelve: se devuelve «sin código del motor». Nunca lanza:
 * si leer `code` o `cause` lanza —un objeto con un *getter* que falla—, la
 * respuesta es también «sin código del motor», porque esta función corre
 * dentro de los `catch` de `ejecutar` y si lanzara ahí el radio pasaría de una
 * organización a la llamada entera (BAJO-5 de la revisión interna).
 *
 * EL LÍMITE DEL FILTRO, DICHO: es de FORMA, no de origen. Cinco mayúsculas
 * cualesquiera —un nombre corto, «JUANA»— tienen la forma de un SQLSTATE y
 * pasarían. Los `code` que llegan aquí los pone el cliente de la base —el
 * motor o PostgREST—, no un dato de la persona, así que el riesgo es bajo;
 * pero el filtro no lo garantiza por sí mismo.
 */
export function codigoDelMotor(error: unknown): string {
  try {
    let actual: unknown = error;
    for (let nivel = 0; nivel < 5 && actual !== null && typeof actual === "object"; nivel += 1) {
      const codigo = (actual as { code?: unknown }).code;
      if (typeof codigo === "string" && /^(?:[0-9A-Z]{5}|PGRST[0-9]{3})$/.test(codigo)) return codigo;
      actual = (actual as { cause?: unknown }).cause;
    }
  } catch {
    // Leer el error lanzó: no hay código que dar, y no se propaga (ver arriba).
  }
  return "sin código del motor";
}

/**
 * Deja en el registro del servidor qué paso falló, en qué organización y con
 * qué código del motor. NADA MÁS: ni el mensaje del error ni el de su causa,
 * que pueden interpolar el dato que no se pudo leer, ni el identificador de
 * una asignación, que lleva a una persona con una lectura más. Es la fila
 * «Registro de la ejecución» de no-reportados/spec.md: sin datos de personas.
 * La organización sí va: no es un dato de personas, y la respuesta ya la
 * nombra. Nunca lanza: un registro que falla no puede tumbar la llamada.
 *
 * Y lo cumple con una barrera, no por confiar en `console.error`: la consola
 * puede estar reemplazada por un adaptador de observabilidad que lanza —un
 * transporte caído—, y esta función corre dentro de los `catch` de `ejecutar`;
 * si lanzara ahí, el radio pasaría de una organización a la llamada entera
 * (hallazgo 7 —MEDIO— de la ronda 2 de Thibaut del tramo 8; lo fija N15). Si
 * el registro falla, el fallo de la organización se pierde del registro del
 * servidor, pero no de la respuesta, que lo sigue nombrando.
 */
function registrarFalloEnElServidor(organizacionId: string, paso: PasoQueFalla, error: unknown): void {
  try {
    console.error(
      `La ejecución recurrente: falló el paso «${paso}» en la organización ${organizacionId}. `
        + `Código: ${codigoDelMotor(error)}. El mensaje no se registra: puede llevar datos de personas.`,
    );
  } catch {
    // El registro del servidor falló: no se propaga (ver arriba).
  }
}

/**
 * Deja en el registro del servidor qué organización se saltó por no tener un
 * parámetro vigente, y cuál le falta: lo exige el escenario «organización sin
 * parámetro vigente» de no-reportados/spec.md, para la respuesta Y el registro.
 *
 * QUÉ RECIBE: el mensaje de `parametroVigente` cuando no hay vigente. Lo arma
 * nuestro código con la organización, la clave y la fecha —sin datos de
 * personas—, así que aquí SÍ se copia, al revés que el de un error. Nunca
 * lanza, por lo mismo que `registrarFalloEnElServidor`.
 *
 * Hallazgo 2 —MEDIO— de la ronda 3 de Thibaut del tramo 8: este camino no pasa
 * por un `catch` y no dejaba nada en el registro. Lo fija N16; la barrera, N17.
 */
function registrarParametroQueFalta(mensaje: string): void {
  try {
    console.error(`La ejecución recurrente: ${mensaje}`);
  } catch {
    // El registro del servidor falló: no se propaga (ver arriba).
  }
}

/**
 * El estado y el motivo de una organización procesada, según cuántas de sus
 * asignaciones fallaron.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO:
 *   · ninguna falló → «procesada», sin motivo;
 *   · fallaron algunas → «procesada», con el motivo que dice cuántas;
 *   · fallaron TODAS, y había al menos una → «fallo», con el mismo motivo.
 * Sin asignaciones no hay nada que fallar: «procesada», sin motivo.
 *
 * Hallazgo 5 —ALTO— de la ronda 1 del tramo 8: una organización con todas sus
 * asignaciones fallidas salía como «procesada» y sin motivo, contra el
 * escenario «una organización falla» del requisito.
 */
function estadoDeLaProcesada(
  vistas: number,
  conFallo: number,
): { estado: EstadoDeLaOrganizacion; motivo?: string } {
  if (conFallo === 0) return { estado: "procesada" };
  const motivo = `${conFallo} de ${vistas} asignaciones no se pudieron clasificar o registrar. `
    + "El detalle no se copia en la respuesta: puede llevar datos de personas (punto E-6).";
  return { estado: conFallo === vistas ? "fallo" : "procesada", motivo };
}

/**
 * El rango de días que hay que leer para una tanda de asignaciones: del día
 * más temprano al más tardío de todas ellas.
 *
 * POR QUÉ UN RANGO Y NO EL DÍA DE LA ORGANIZACIÓN: el día de una asignación se
 * calcula en la zona de su CLIENTE (D-48, D-58), así que dos asignaciones de
 * la misma organización pueden estar en días distintos en el mismo instante.
 * Leer solo el día de la organización dejaría sin avisos a la que va por otro
 * día, y una asignación sin su aviso se reporta aunque la persona avisara.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: `null` cuando no hay ningún día que se
 * pueda calcular —porque no hay asignaciones, o porque de NINGUNA se pudo
 * calcular el día—; si hay al menos uno, los dos extremos, que pueden ser el
 * mismo día. Ninguno de los dos casos es un error.
 *
 * NO SE DETIENE POR UNA ASIGNACIÓN, y esto se corrigió midiendo: la primera
 * versión llamaba a `diaDeLaAsignacion` sin aislar, así que una sola zona
 * ilegible lanzaba aquí y se llevaba por delante **la organización entera**,
 * cuando el radio declarado de esa función es la asignación que la trae. El
 * requisito solo exige aislar por organización, así que no era un
 * incumplimiento; era una cabecera —la de este módulo— afirmando un
 * aislamiento más fino del que el código daba. Lo destapó el caso P4 de
 * tests/unit/orquestacion.test.ts el 01/12/2026.
 *
 * LO QUE PASA CON LA QUE NO SE PUDO LEER: se salta aquí y **no desaparece**.
 * El bucle que clasifica la mira igual, vuelve a fallar ahí con su mensaje
 * propio, y se cuenta en `asignacionesConFallo`. Saltarla aquí no la perdona:
 * solo evita que decida por las demás.
 */
export function rangoDeDias(
  asignaciones: Asignacion[],
  ahora: Date,
): { desde: string; hasta: string } | null {
  let desde: string | null = null;
  let hasta: string | null = null;
  for (const asignacion of asignaciones) {
    let dia: string;
    try {
      dia = diaDeLaAsignacion(asignacion, ahora);
    } catch {
      // El radio de esta asignación es esta asignación. El bucle que clasifica
      // la contará como fallo, que es donde su fallo se ve.
      continue;
    }
    if (desde === null || dia < desde) desde = dia;
    if (hasta === null || dia > hasta) hasta = dia;
  }
  if (desde === null || hasta === null) return null;
  return { desde, hasta };
}

/**
 * Procesa UNA organización: lee lo suyo, clasifica cada asignación y pide el
 * registro de las que toca.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: los conteos de esa organización. Una
 * asignación que falla no tumba a las demás de la misma organización: se
 * cuenta en `asignacionesConFallo` y el recorrido sigue. Eso es más fino que lo
 * que el requisito exige —aisla por asignación, y el requisito solo pide
 * aislar por organización— y es lo que hace ciertos los radios que
 * `clasificarAsignacion` y `parametroVigente` declaran.
 *
 * NO SE DETIENE por una asignación. SÍ se detiene si falla la lectura de la
 * organización entera, y entonces su radio es esa organización: quien llama lo
 * recoge como «fallo» y sigue con las demás.
 */
async function procesarOrganizacion(
  cliente: ClienteDeOperaciones,
  organizacion: Organizacion,
  margenEnMinutos: number,
  ahora: Date,
): Promise<Omit<ResultadoDeOrganizacion, "organizacionId" | "estado" | "duracionEnMs">> {
  const leidas = await asignacionesDeLaOrganizacion(cliente, organizacion.id);
  const asignaciones = leidas.map(comoLaEsperaLaRegla);

  const rango = rangoDeDias(asignaciones, ahora);
  // Sin asignaciones no se lee nada: una lectura que no se va a usar es una
  // lectura de datos de personas que no hacía falta.
  const movimientos = rango === null
    ? { avisos: [], noReportados: [] }
    : await movimientosDeLaOrganizacion(cliente, organizacion.id, rango.desde, rango.hasta);

  let creados = 0;
  let yaEstaban = 0;
  let yaAvisaron = 0;
  let noReportables = 0;
  let asignacionesConFallo = 0;

  for (const asignacion of asignaciones) {
    try {
      const clasificacion = clasificarAsignacion(
        asignacion,
        movimientos.avisos,
        movimientos.noReportados,
        margenEnMinutos,
        ahora,
      );
      if (!clasificacion.reportar) {
        if (clasificacion.motivo === "ya-aviso") yaAvisaron += 1;
        else if (clasificacion.motivo === "ya-reportado") yaEstaban += 1;
        else noReportables += 1;
        continue;
      }

      // La regla dijo que se reporta; la base tiene la última palabra, con el
      // candado puesto y leyendo los avisos dentro de su transacción. Por eso
      // «ya-aviso» puede llegar AQUÍ aunque la clasificación no lo viera: el
      // aviso pudo entrar mientras se procesaban las asignaciones anteriores.
      const registro = await registrarNoReportado(cliente, {
        asignacionId: asignacion.id,
        dia: clasificacion.fecha,
        detectadoEn: ahora,
        minutosRetraso: clasificacion.minutosRetraso,
      });
      if (registro.resultado === "creado") creados += 1;
      else if (registro.resultado === "ya-estaba") yaEstaban += 1;
      else yaAvisaron += 1;
    } catch (error) {
      // El radio de una asignación es esa asignación. No se nombra cuál en la
      // respuesta ni en el registro: sale el conteo, porque un identificador de
      // asignación lleva a una persona con una lectura más.
      registrarFalloEnElServidor(organizacion.id, "asignacion", error);
      asignacionesConFallo += 1;
    }
  }

  return {
    asignacionesVistas: asignaciones.length,
    creados,
    yaEstaban,
    yaAvisaron,
    noReportables,
    asignacionesConFallo,
  };
}

/**
 * Envía los correos de UNA organización ya clasificada y marca lo aceptado
 * (HU-07.4).
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: los cuatro conteos. Un correo que no se
 * acepta no detiene a los demás y no marca nada suyo; una marca que falla no
 * detiene a las demás. SE DETIENE si no se puede leer lo que falta notificar o
 * armar los correos, y entonces no se envió ninguno. RADIO: los correos de esa
 * organización en esa llamada; lo que no salió sale en la siguiente.
 *
 * `instanteDeAceptacion` mira el reloj a propósito, una vez por correo aceptado:
 * `notificado_en` es cuándo se aceptó, no cuándo empezó la llamada. No decide
 * nada.
 */
async function notificarOrganizacion(
  cliente: ClienteDeOperaciones,
  canal: Canal,
  organizacion: Organizacion,
  ahora: Date,
  instanteDeAceptacion: () => Date,
): Promise<Required<Pick<ResultadoDeOrganizacion,
  "correosEnviados" | "correosFallidos" | "marcasFallidas" | "vencidosSinNotificar">>> {
  const vencidos = await vencidosSinNotificar(cliente, organizacion.id, ahora);
  const pendientes = await noReportadosPorNotificar(cliente, organizacion.id, ahora);
  const correos = armarCorreos(pendientes, hoyDeLaOrganizacion(organizacion, ahora));

  let correosEnviados = 0;
  let correosFallidos = 0;
  let marcasFallidas = 0;
  for (const correo of correos) {
    try {
      await canal.enviar(correo);
    } catch (error) {
      registrarFalloEnElServidor(organizacion.id, "enviar-correo", error);
      correosFallidos += 1;
      continue;
    }
    correosEnviados += 1;
    const aceptadoEn = instanteDeAceptacion();
    for (const noReportadoId of correo.noReportados) {
      try {
        await marcarNotificado(cliente, organizacion.id, noReportadoId, aceptadoEn);
      } catch (error) {
        registrarFalloEnElServidor(organizacion.id, "marcar-notificado", error);
        marcasFallidas += 1;
      }
    }
  }
  return { correosEnviados, correosFallidos, marcasFallidas, vencidosSinNotificar: vencidos };
}

/**
 * La ejecución recurrente completa: una llamada del disparador.
 *
 * EL CANAL ES OPCIONAL, Y SIN ÉL NO SE NOTIFICA NADA ni se leen los datos del
 * correo: la respuesta no trae sus conteos. La ruta siempre lo pasa, y lo fija
 * tests/unit/ruta-ejecucion.test.ts.
 *
 * QUÉ RECIBE: el cliente de operaciones —con la credencial del sistema—, el
 * instante de la llamada, y opcionalmente el reloj de medición y la caducidad
 * del turno, que entran para poder probarse.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: una entrada por organización, cada una con
 * su estado y sus conteos, más los tres tiempos que el límite del plazo exige
 * anotar. Sin organizaciones, la lista vacía y los tiempos medidos: no es un
 * error.
 *
 * SE DETIENE, Y EL RADIO ES LA LLAMADA ENTERA, en dos casos y solo en dos:
 *   1. El instante de la llamada no se puede leer, o es anterior a la época
 *      (lo lanza `minutosDeLaLlamada`). Sin instante no hay nada que decidir
 *      para ninguna organización, así que el radio es el correcto.
 *   2. La lectura de las organizaciones falla. Sin la lista no hay recorrido.
 *
 * EN TODO LO DEMÁS NO SE DETIENE: el fallo de una organización se recoge como
 * su estado y las demás se procesan igual, que es lo que el escenario «una
 * organización falla» exige. **Y el turno se suelta aunque la organización
 * falle**: si no, quedaría tomado hasta caducar y la siguiente llamada la
 * saltaría sin motivo.
 */
export async function ejecutar(
  cliente: ClienteDeOperaciones,
  ahora: Date,
  opciones: {
    reloj?: RelojDeMedicion;
    caducidadDelTurnoEnMinutos?: number;
    canal?: Canal;
    instanteDeAceptacion?: () => Date;
  } = {},
): Promise<ResultadoDeLaEjecucion> {
  const reloj = opciones.reloj ?? RELOJ_MONOTONO;
  const caducidad = opciones.caducidadDelTurnoEnMinutos ?? CADUCIDAD_DEL_TURNO_EN_MINUTOS;
  const arranque = reloj.ahoraEnMs();

  // Lo primero, y antes de tocar la base: los minutos de la rejilla. Si el
  // instante no se puede leer, no se lee nada.
  const minutos = minutosDeLaLlamada(ahora);
  const desfaseEnLaRejillaEnMs = ahora.getTime() - minutos * 60 * 1000;

  const { organizaciones, parametros } = await organizacionesDeLaEjecucion(cliente);

  const resultados: ResultadoDeOrganizacion[] = [];
  for (const organizacion of organizaciones) {
    const desdeEstaOrganizacion = reloj.ahoraEnMs();
    const cerrar = (
      parcial: Omit<ResultadoDeOrganizacion, "organizacionId" | "duracionEnMs">,
    ): void => {
      resultados.push({
        organizacionId: organizacion.id,
        ...parcial,
        duracionEnMs: reloj.ahoraEnMs() - desdeEstaOrganizacion,
      });
    };

    // Los parámetros se eligen ANTES de tomar el turno: una organización a la
    // que no le toca, o que no tiene parámetro vigente, no tiene por qué pedir
    // un turno que después habría que soltar.
    let intervalo: number;
    let margen: number;
    try {
      const susParametros: Parametro[] = parametros.map((p) => ({
        organizacionId: p.organizacionId,
        clave: p.clave as Clave,
        valor: p.valor,
        vigenteDesde: p.vigenteDesde,
      }));
      const vigenteIntervalo = parametroVigente(organizacion, susParametros, INTERVALO, ahora);
      if (!vigenteIntervalo.hay) {
        registrarParametroQueFalta(vigenteIntervalo.mensaje);
        cerrar({ estado: "fallo", motivo: vigenteIntervalo.mensaje });
        continue;
      }
      if (!leCorresponde(vigenteIntervalo.valor, minutos)) {
        cerrar({
          estado: "no-le-toca",
          motivo: `Los minutos de esta llamada (${minutos}) no son múltiplo de su intervalo `
            + `(${vigenteIntervalo.valor}).`,
        });
        continue;
      }
      const vigenteMargen = parametroVigente(organizacion, susParametros, MARGEN, ahora);
      if (!vigenteMargen.hay) {
        registrarParametroQueFalta(vigenteMargen.mensaje);
        cerrar({ estado: "fallo", motivo: vigenteMargen.mensaje });
        continue;
      }
      intervalo = vigenteIntervalo.valor;
      margen = vigenteMargen.valor;
    } catch (error) {
      registrarFalloEnElServidor(organizacion.id, "parametros", error);
      cerrar({ estado: "fallo", motivo: motivoDe("parametros") });
      continue;
    }
    // `intervalo` ya decidió si le toca; de aquí en adelante no se usa.
    void intervalo;

    let turnoTomado = false;
    try {
      turnoTomado = await tomarTurnoDeLaOrganizacion(cliente, organizacion.id, caducidad);
    } catch (error) {
      registrarFalloEnElServidor(organizacion.id, "turno", error);
      cerrar({ estado: "fallo", motivo: motivoDe("turno") });
      continue;
    }
    if (!turnoTomado) {
      // NO dice «otra ejecución la está procesando»: eso no se sabe. Un turno
      // tomado puede ser también el de una llamada anterior que no lo pudo
      // soltar, y afirmar lo primero era un motivo falso (hallazgo 10 —MEDIO—
      // de la ronda 1 del tramo 8). Se dice lo que se sabe.
      cerrar({
        estado: "saltada",
        motivo: "El turno de esta organización está tomado: o la procesa otra ejecución, o una "
          + `anterior no pudo soltarlo. Caduca a los ${caducidad} minutos de tomarse.`,
      });
      continue;
    }

    let parcial: Omit<ResultadoDeOrganizacion, "organizacionId" | "duracionEnMs">;
    try {
      const conteos = await procesarOrganizacion(cliente, organizacion, margen, ahora);
      parcial = {
        ...estadoDeLaProcesada(conteos.asignacionesVistas ?? 0, conteos.asignacionesConFallo ?? 0),
        ...conteos,
      };
    } catch (error) {
      registrarFalloEnElServidor(organizacion.id, "asignaciones", error);
      parcial = { estado: "fallo", motivo: motivoDe("asignaciones") };
    }

    // El correo va después de clasificar y ANTES de soltar el turno: si se
    // soltara antes, otra llamada leería lo mismo sin marcar y lo repetiría.
    // Una organización que falló no envía correo en esta llamada (requisito
    // «Clasificación de no reportados»).
    if (opciones.canal && parcial.estado === "procesada") {
      try {
        parcial = {
          ...parcial,
          ...await notificarOrganizacion(cliente, opciones.canal, organizacion, ahora,
                                         opciones.instanteDeAceptacion ?? (() => new Date())),
        };
      } catch (error) {
        registrarFalloEnElServidor(organizacion.id, "leer-correo", error);
        const aviso = "No se pudo leer lo que falta notificar, así que no salió ningún correo.";
        parcial = { ...parcial, motivo: parcial.motivo ? `${parcial.motivo} ${aviso}` : aviso };
      }
    }

    // Se suelta SIEMPRE, también si falló: un turno no soltado dejaría a esta
    // organización saltada hasta que caduque. Si soltar falla, no se convierte
    // en fallo de la organización —el trabajo ya está hecho y perderlo del
    // registro sería peor—, pero TAMPOCO SE CALLA: se dice en su resultado. Se
    // tragaba sin rastro, y las llamadas siguientes la saltaban con un motivo
    // que ya no era cierto (hallazgo 10 de la ronda 1 del tramo 8).
    try {
      await soltarTurnoDeLaOrganizacion(cliente, organizacion.id);
    } catch (error) {
      registrarFalloEnElServidor(organizacion.id, "soltar-turno", error);
      const aviso = "El turno no se pudo soltar: las llamadas siguientes la saltarán hasta que "
        + `caduque, a los ${caducidad} minutos de tomarse.`;
      parcial = {
        ...parcial,
        turnoSinSoltar: true,
        motivo: parcial.motivo ? `${parcial.motivo} ${aviso}` : aviso,
      };
    }
    cerrar(parcial);
  }

  return {
    instanteDeLaLlamada: ahora.toISOString(),
    minutosDeLaLlamada: minutos,
    desfaseEnLaRejillaEnMs,
    duracionEnMs: reloj.ahoraEnMs() - arranque,
    organizaciones: resultados,
  };
}
