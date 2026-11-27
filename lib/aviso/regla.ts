// HU-06.2 · La regla del aviso de inicio: qué asignación toca, por qué no hay
// botón, y si un aviso es puntual o llegada tardía.
// Origen: openspec/specs/aviso-inicio/spec.md, sección «Vocabulario» (día de
// la asignación, inicio y fin comprometidos de hoy, vencimiento del margen y
// cambio de hora) y requisitos «Asignación pendiente de aviso» (HU-06.CA-4,
// CA-8; RF-6, D-44), «Motivo cuando no hay botón» (HU-06.CA-8), «Cuál
// asignación toca» (HU-06.CA-9, D-40; punto E-7, riesgo aceptado en D-58) y
// «Puntual o llegada tardía» (HU-06.CA-5, CA-6; RF-9, RF-13, D-68,
// HU-07.CA-2).
// Pruebas: tests/unit/aviso.test.ts.
//
// Es el único lugar del código que decide estas tres cosas. Quien registra el
// aviso (HU-06.3) y la pantalla del consultor (HU-06.4) lo llaman; no repiten
// la regla.
//
// DOS COSAS ENTRAN COMO PARÁMETRO, A PROPÓSITO
//   - El instante actual (`ahora`): ninguna función de aquí mira el reloj del
//     sistema, para que los bordes se puedan probar y para que una misma
//     petición decida con un solo instante de principio a fin.
//   - El margen en minutos: vive en la tabla `parametro`, que crea HU-07.1.
//     Quién lo lee y con qué fecha rige es de HU-07.2.
//
// LÍMITES DECLARADOS
//   - El día y la hora se calculan con el motor de zonas horarias del entorno
//     (Intl), que es el mismo que usa la base (`now() AT TIME ZONE zona`).
//     Si el entorno se construyera sin datos de zonas, `diaDeLaAsignacion`
//     rechazaría toda zona con mensaje nuestro en vez de dar una fecha
//     equivocada.
//   - Punto E-7 (D-58): cuando las asignaciones de una persona tienen clientes
//     en días distintos, «la primera del día» no está definida por el backlog.
//     Aquí se comparan los inicios comprometidos como instantes, sin mirar la
//     fecha local de cada uno, y ante un empate gana la de identificador
//     menor. El resultado es siempre el mismo para el mismo instante; no se
//     afirma que sea el que la persona espera en ese caso.

/** Una asignación, con lo que esta regla necesita de ella y de su cliente. */
export interface Asignacion {
  id: string;
  clienteId: string;
  /** Para la pantalla: de qué cliente es el aviso (HU-06.CA-9). */
  aliasDelCliente: string;
  zonaHorariaDelCliente: string;
  /** Primer día de vigencia, AAAA-MM-DD. */
  inicio: string;
  /** Último día de vigencia, AAAA-MM-DD; null es «sin fecha de fin». */
  fin: string | null;
  /** HH:MM o HH:MM:SS, hora local del cliente. */
  horaInicio: string;
  horaFin: string;
  /** De 1 (lunes) a 7 (domingo). */
  diasLaborables: number[];
}

/** Un aviso ya registrado, como lo guarda la base. */
export interface AvisoDelDia {
  asignacionId: string;
  /** El día de la asignación en que se recibió, AAAA-MM-DD. */
  fecha: string;
  recibidoEn: Date;
}

/** Los seis motivos por los que no hay botón, y ninguno más (HU-06.CA-8). */
export type Motivo =
  | "sin-asignacion"
  | "ya-aviso"
  | "horario-terminado"
  | "no-es-dia-laborable"
  | "todavia-no-empieza"
  | "ya-termino";

export type QueToca =
  | { estado: "pendiente"; asignacion: Asignacion; inicioComprometido: Date }
  | { estado: "sin-boton"; motivo: Motivo; asignacion?: Asignacion; aviso?: AvisoDelDia };

const HORA_VALIDA = /^([01][0-9]|2[0-3]):([0-5][0-9])(:([0-5][0-9]))?$/;
const FECHA_VALIDA = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const MINUTO_MS = 60 * 1000;

/** Las partes de un instante en una zona, con reloj de 24 horas. */
function partesEnZona(instante: Date, zona: string): {
  anio: number; mes: number; dia: number; hora: number; minuto: number; segundo: number;
} {
  let partes;
  try {
    partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(instante);
  } catch {
    throw new Error(`La zona horaria «${zona}» no existe. La base solo acepta nombres de la lista estándar.`);
  }
  const de = (tipo: Intl.DateTimeFormatPartTypes): number => {
    const parte = partes.find((p) => p.type === tipo);
    if (!parte) throw new Error(`La zona horaria «${zona}» no dio la ${tipo} de la fecha.`);
    return Number(parte.value);
  };
  return {
    anio: de("year"), mes: de("month"), dia: de("day"),
    hora: de("hour"), minuto: de("minute"), segundo: de("second"),
  };
}

/** El mismo instante, leído como si su hora local fuera UTC. Sirve para comparar y para el desfase. */
function comoSiFueraUTC(instante: Date, zona: string): number {
  const p = partesEnZona(instante, zona);
  return Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
}

/** Minutos que la zona lleva respecto a UTC en ese instante. */
function desfase(instante: Date, zona: string): number {
  const sinMilisegundos = instante.getTime() - (instante.getTime() % 1000 + 1000) % 1000;
  return (comoSiFueraUTC(instante, zona) - sinMilisegundos) / MINUTO_MS;
}

/**
 * El día de la asignación: la fecha, AAAA-MM-DD, en la zona horaria de su
 * cliente. Toda regla que diga «hoy» sobre una asignación usa esta función y
 * ninguna otra (Vocabulario).
 */
export function diaDeLaAsignacion(asignacion: Asignacion, ahora: Date): string {
  const p = partesEnZona(ahora, asignacion.zonaHorariaDelCliente);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${String(p.anio).padStart(4, "0")}-${dos(p.mes)}-${dos(p.dia)}`;
}

/** Día de la semana de una fecha, de 1 (lunes) a 7 (domingo). No depende de ninguna zona. */
function diaDeLaSemana(fecha: string): number {
  const m = FECHA_VALIDA.exec(fecha);
  if (!m) throw new Error(`La fecha «${fecha}» no tiene la forma AAAA-MM-DD.`);
  const domingoCero = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return domingoCero === 0 ? 7 : domingoCero;
}

/**
 * El instante de una hora local de una zona, en un día dado.
 *
 * Cambio de hora (decidido en la spec): si esa hora no existe ese día, se toma
 * el primer instante válido posterior —el del salto—; si existe dos veces, la
 * primera. Así cada asignación tiene cada día un solo inicio y un solo fin.
 */
function instanteDe(fecha: string, hora: string, zona: string): Date {
  const f = FECHA_VALIDA.exec(fecha);
  if (!f) throw new Error(`La fecha «${fecha}» no tiene la forma AAAA-MM-DD.`);
  const h = HORA_VALIDA.exec(hora);
  if (!h) throw new Error(`La hora «${hora}» no tiene la forma HH:MM o HH:MM:SS.`);
  const deseado = Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]),
                           Number(h[1]), Number(h[2]), Number(h[4] ?? 0));

  // Dos candidatos: con el desfase de antes y con el de después del posible
  // cambio de hora. En una zona sin cambio ese día, los dos son el mismo.
  const primerIntento = new Date(deseado - desfase(new Date(deseado), zona) * MINUTO_MS);
  const segundoIntento = new Date(deseado - desfase(primerIntento, zona) * MINUTO_MS);
  const validos = [primerIntento, segundoIntento]
    .filter((c) => comoSiFueraUTC(c, zona) === deseado)
    .map((c) => c.getTime());
  // La hora existe (una o dos veces): la primera.
  if (validos.length > 0) return new Date(Math.min(...validos));

  // No existe: el primer instante cuya hora local llega o pasa la pedida.
  // Se busca al segundo, dentro de una ventana que contiene el salto.
  const DOS_HORAS = 120 * MINUTO_MS;
  let bajo = Math.min(primerIntento.getTime(), segundoIntento.getTime()) - DOS_HORAS;
  let alto = Math.max(primerIntento.getTime(), segundoIntento.getTime()) + DOS_HORAS;
  if (comoSiFueraUTC(new Date(alto), zona) < deseado) {
    throw new Error(`No se pudo situar la hora «${hora}» del ${fecha} en la zona «${zona}».`);
  }
  while (alto - bajo > 1000) {
    const medio = bajo + Math.floor((alto - bajo) / 2000) * 1000;
    if (medio <= bajo) break;
    if (comoSiFueraUTC(new Date(medio), zona) >= deseado) alto = medio;
    else bajo = medio;
  }
  return new Date(alto);
}

/** El inicio comprometido de hoy: la hora de inicio en el día de la asignación (Vocabulario). */
export function inicioComprometido(asignacion: Asignacion, ahora: Date): Date {
  return instanteDe(diaDeLaAsignacion(asignacion, ahora), asignacion.horaInicio,
                    asignacion.zonaHorariaDelCliente);
}

/** El fin de hoy: igual, con la hora de fin (Vocabulario). */
export function finDeHoy(asignacion: Asignacion, ahora: Date): Date {
  return instanteDe(diaDeLaAsignacion(asignacion, ahora), asignacion.horaFin,
                    asignacion.zonaHorariaDelCliente);
}

/** Un margen en minutos: entero no negativo, o no es un margen. */
function margenValido(margenEnMinutos: number): number {
  if (!Number.isInteger(margenEnMinutos) || margenEnMinutos < 0) {
    throw new Error(`El margen «${margenEnMinutos}» no es un número entero de minutos no negativo.`);
  }
  return margenEnMinutos;
}

/** El vencimiento del margen: el inicio comprometido más el margen vigente (Vocabulario). */
export function vencimientoDelMargen(asignacion: Asignacion, ahora: Date, margenEnMinutos: number): Date {
  return new Date(inicioComprometido(asignacion, ahora).getTime()
                  + margenValido(margenEnMinutos) * MINUTO_MS);
}

/** El aviso de esa asignación en su día de hoy, si lo hay. */
function avisoDeHoy(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): AvisoDelDia | undefined {
  const hoy = diaDeLaAsignacion(asignacion, ahora);
  return avisos.find((a) => a.asignacionId === asignacion.id && a.fecha === hoy);
}

/**
 * Si una asignación está pendiente de aviso. Las cuatro condiciones del
 * requisito, evaluadas en el día de la asignación:
 *   1. el día está dentro de su vigencia;
 *   2. el día es uno de sus días laborables;
 *   3. no tiene aviso para ese día;
 *   4. el instante actual no pasó del fin de hoy.
 * Se puede avisar desde que empieza el día, aunque falte para la hora de
 * inicio: no hay condición de «ya empezó».
 */
export function estaPendiente(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): boolean {
  return motivoDe(asignacion, avisos, ahora) === null;
}

/**
 * Por qué esta asignación no está pendiente, o null si lo está. El orden de
 * las comprobaciones no es el de la prioridad entre asignaciones: aquí cada
 * asignación da un motivo, y `cualToca` elige entre los de todas.
 */
function motivoDe(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): Motivo | null {
  const hoy = diaDeLaAsignacion(asignacion, ahora);
  if (hoy < asignacion.inicio) return "todavia-no-empieza";
  if (asignacion.fin !== null && hoy > asignacion.fin) return "ya-termino";
  if (avisoDeHoy(asignacion, avisos, ahora)) return "ya-aviso";
  if (!asignacion.diasLaborables.includes(diaDeLaSemana(hoy))) return "no-es-dia-laborable";
  if (ahora.getTime() > finDeHoy(asignacion, ahora).getTime()) return "horario-terminado";
  return null;
}

/**
 * El orden entre asignaciones: la del inicio comprometido de hoy más temprano
 * y, ante un empate, la de identificador menor. Vale para elegir la pendiente
 * («Cuál asignación toca») y para elegir de qué asignación se muestra el
 * motivo («Motivo cuando no hay botón»).
 */
function masTemprana(unas: { asignacion: Asignacion; inicio: Date }[]) {
  return [...unas].sort((x, y) => {
    const porInicio = x.inicio.getTime() - y.inicio.getTime();
    if (porInicio !== 0) return porInicio;
    return x.asignacion.id < y.asignacion.id ? -1 : x.asignacion.id > y.asignacion.id ? 1 : 0;
  })[0];
}

/** El orden de los motivos cuando ninguna asignación está pendiente (decidido en la spec). */
const ORDEN_DE_MOTIVOS: Motivo[] = [
  "ya-aviso", "horario-terminado", "no-es-dia-laborable", "todavia-no-empieza", "ya-termino",
];

/**
 * Qué le toca a un consultor ahora: la asignación pendiente que ofrece el
 * aviso, o el motivo por el que no hay botón.
 *
 * De las pendientes, la del inicio comprometido de hoy más temprano. Si no hay
 * ninguna pendiente, se muestra un solo motivo —el primero que aplique en el
 * orden decidido— y, si ese motivo se refiere a una asignación y varias lo
 * cumplen, la de inicio más temprano, con el mismo desempate.
 */
export function cualToca(asignaciones: Asignacion[], avisos: AvisoDelDia[], ahora: Date): QueToca {
  if (asignaciones.length === 0) return { estado: "sin-boton", motivo: "sin-asignacion" };

  const conSuMotivo = asignaciones.map((asignacion) => ({
    asignacion,
    inicio: inicioComprometido(asignacion, ahora),
    motivo: motivoDe(asignacion, avisos, ahora),
  }));

  const pendientes = conSuMotivo.filter((x) => x.motivo === null);
  if (pendientes.length > 0) {
    const elegida = masTemprana(pendientes);
    return { estado: "pendiente", asignacion: elegida.asignacion, inicioComprometido: elegida.inicio };
  }

  for (const motivo of ORDEN_DE_MOTIVOS) {
    const candidatas = conSuMotivo.filter((x) => x.motivo === motivo);
    if (candidatas.length === 0) continue;
    const elegida = masTemprana(candidatas);
    return {
      estado: "sin-boton",
      motivo,
      asignacion: elegida.asignacion,
      aviso: avisoDeHoy(elegida.asignacion, avisos, ahora),
    };
  }
  // No hay camino hasta aquí: toda asignación da un motivo de la lista o es
  // pendiente. Si el orden se quedara corto, se dice en vez de callar.
  throw new Error("No se pudo decidir el motivo: ninguna asignación está pendiente y ninguna dio un motivo conocido.");
}

/**
 * Puntual o llegada tardía, con la hora del aviso. Es puntual si esa hora
 * llega hasta el instante del vencimiento del margen, incluido ese instante;
 * después es llegada tardía y guarda los minutos de retraso, contados desde el
 * inicio comprometido y sin fracción. El aviso tardío se acepta igual.
 */
export function clasificar(
  recibidoEn: Date,
  asignacion: Asignacion,
  ahora: Date,
  margenEnMinutos: number,
): { minutosRetraso: number | null } {
  const inicio = inicioComprometido(asignacion, ahora);
  const vence = inicio.getTime() + margenValido(margenEnMinutos) * MINUTO_MS;
  if (recibidoEn.getTime() <= vence) return { minutosRetraso: null };
  return { minutosRetraso: Math.floor((recibidoEn.getTime() - inicio.getTime()) / MINUTO_MS) };
}
