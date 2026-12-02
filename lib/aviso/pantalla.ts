// HU-06.4 · Qué muestra la pantalla del consultor, y con qué texto.
// Origen: openspec/specs/aviso-inicio/spec.md, requisito «Pantalla del
// consultor» (HU-06.CA-1, CA-2, CA-9, CA-11, CA-12, CA-15; D-31, D-62) y
// «Motivo cuando no hay botón» (HU-06.CA-8).
// Pruebas: tests/unit/pantalla-del-consultor.test.ts.
//
// QUÉ RECIBE Y QUÉ DEVUELVE (control F4): lo ya leído y el instante; devuelve
// una de las vistas de abajo. No lee de la base ni mira el reloj. Se detiene si
// la regla se detiene o si una hora o una zona no se entienden, y el radio es
// la pantalla de esa persona (D-110).
//
// No recibe los no reportados, a propósito: así no puede decir que alguien fue
// reportado, ni mostrarle algo distinto (escenario «reportado hoy»).
import {
  cualToca, diaDeLaAsignacion,
  type Asignacion, type AvisoDelDia, type Motivo,
} from "./regla";

/** La confirmación de un aviso que existe: su hora, en la zona de su cliente. */
export type Confirmacion = { tipo: "confirmacion"; hora: string; cliente: string };

/** Lo que se ve al abrir la pantalla. */
export type Vista =
  | { tipo: "boton"; asignacionId: string; dia: string; cliente: string }
  | Confirmacion
  | { tipo: "motivo"; texto: string };

/** Lo que se ve después de tocar el botón. Ninguna otra respuesta trae una hora. */
export type RespuestaDelAviso =
  | Confirmacion
  | { tipo: "no-registrado"; texto: string }
  | { tipo: "informacion"; texto: string };

/**
 * El aviso no llegó a registrarse, o no se pudo saber. Se ve igual en todos los
 * casos —sin conexión, un error, el rechazo CT001— y se puede reintentar: si el
 * aviso sí había quedado, el reintento devuelve ese mismo (HU-06.CA-3).
 */
export const NO_REGISTRADO = Object.freeze({
  tipo: "no-registrado",
  texto: "Tu aviso no quedó registrado. Vuelve a tocar el botón.",
} as const);

/** La hora de un instante en una zona, HH:MM con reloj de 24 horas. */
export function horaEnZona(instante: Date, zona: string): string {
  if (Number.isNaN(instante.getTime())) {
    throw new Error("El instante del aviso no es una fecha válida, así que no se muestra ninguna hora.");
  }
  try {
    return new Intl.DateTimeFormat("en-GB", {
      timeZone: zona, hourCycle: "h23", hour: "2-digit", minute: "2-digit",
    }).format(instante);
  } catch {
    throw new Error(`La zona horaria «${zona}» no existe, así que no se muestra ninguna hora.`);
  }
}

/** La confirmación de un aviso de esa asignación. */
export function confirmacionDe(asignacion: Asignacion, recibidoEn: Date): Confirmacion {
  return {
    tipo: "confirmacion",
    hora: horaEnZona(recibidoEn, asignacion.zonaHorariaDelCliente),
    cliente: asignacion.aliasDelCliente,
  };
}

/** El motivo por el que no hay botón, dicho a la persona. */
export function textoDelMotivo(motivo: Motivo, asignacion?: Asignacion): string {
  if (motivo === "sin-asignacion") return "No tienes ninguna asignación.";
  if (!asignacion) {
    throw new Error(`El motivo «${motivo}» es de una asignación y no llegó cuál. No se inventa.`);
  }
  const cliente = asignacion.aliasDelCliente;
  switch (motivo) {
    case "ya-aviso": return `Ya avisaste el inicio de hoy con ${cliente}.`;
    case "horario-terminado": return `El horario de hoy con ${cliente} ya terminó.`;
    case "no-es-dia-laborable": return `Hoy no es día laborable de tu asignación con ${cliente}.`;
    case "todavia-no-empieza": return `Tu asignación con ${cliente} todavía no empieza.`;
    case "ya-termino": return `Tu asignación con ${cliente} ya terminó.`;
  }
}

/** Qué se muestra al abrir la pantalla en ese instante. */
export function vistaDelConsultor(
  asignaciones: Asignacion[],
  avisos: AvisoDelDia[],
  ahora: Date,
): Vista {
  const toca = cualToca(asignaciones, avisos, ahora);
  if (toca.estado === "pendiente") {
    return {
      tipo: "boton",
      asignacionId: toca.asignacion.id,
      dia: diaDeLaAsignacion(toca.asignacion, ahora),
      cliente: toca.asignacion.aliasDelCliente,
    };
  }
  if (toca.motivo === "ya-aviso" && toca.asignacion && toca.aviso) {
    return confirmacionDe(toca.asignacion, toca.aviso.recibidoEn);
  }
  return { tipo: "motivo", texto: textoDelMotivo(toca.motivo, toca.asignacion) };
}
