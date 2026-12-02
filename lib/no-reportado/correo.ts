// HU-07.4 · El correo agrupado: quién recibe qué, y con qué texto.
// Origen: openspec/specs/no-reportados/spec.md, «Correo agrupado al supervisor»
// (HU-07.CA-5 a CA-8; D-47) y «Contenido mínimo del correo» (HU-07.CA-2, CA-17;
// D-84); el asunto es de D-144. Pruebas: tests/unit/correo.test.ts.
//
// QUÉ RECIBE Y QUÉ DEVUELVE (control F4): lo que falta notificar de UNA
// organización y la fecha de hoy de esa organización; devuelve un correo por
// supervisor, ninguno si no hay nada. No lee, no envía y no mira el reloj. Se
// detiene ante una fecha que no existe. RADIO: los correos de esa organización.
import { diaBienEscrito } from "@/lib/aviso/regla";

/** Un no reportado sin notificar: los seis datos del correo, y a quién va. */
export interface PorNotificar {
  noReportadoId: string;
  /** El día de la asignación, AAAA-MM-DD, en la zona de su cliente. */
  fecha: string;
  minutosRetraso: number;
  nombre: string;
  telefono: string;
  aliasDelCliente: string;
  /** HH:MM, hora local del cliente. */
  horaComprometida: string;
  supervisorId: string;
  supervisorCorreo: string;
}

/** Un correo listo para salir. Solo texto: no hay dónde poner formato. */
export interface Correo {
  para: string;
  asunto: string;
  texto: string;
  /** Los no reportados que lleva, para marcarlos cuando se acepte. No viajan en el mensaje. */
  noReportados: string[];
}

/**
 * Por dónde sale el reporte. El proceso no sabe qué hay detrás; hoy hay una sola
 * implementación, el correo (`./canal-smtp`). Se cumple si el servicio aceptó el
 * mensaje, y se rechaza en cualquier otro caso.
 */
export interface Canal {
  enviar(correo: Correo): Promise<void>;
}

/** AAAA-MM-DD como DD/MM/AAAA. */
function fechaParaLeer(fecha: string, cual: string): string {
  const [anio, mes, dia] = diaBienEscrito(fecha, cual).split("-");
  return `${dia}/${mes}/${anio}`;
}

/**
 * Un texto de los datos, en un solo renglón. Las marcas de formato quedan tal
 * cual; los caracteres de control y los separadores de línea pasan a espacio,
 * para que un nombre no pueda escribir renglones que parezcan de otra persona.
 */
function enUnRenglon(texto: string): string {
  return texto.replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ");
}

/** Un correo por supervisor, en el orden en que llegan. `hoy` es la fecha de la organización. */
export function armarCorreos(pendientes: readonly PorNotificar[], hoy: string): Correo[] {
  const porSupervisor = new Map<string, PorNotificar[]>();
  for (const p of pendientes) {
    porSupervisor.set(p.supervisorId, [...(porSupervisor.get(p.supervisorId) ?? []), p]);
  }
  return [...porSupervisor.values()].map((suyos) => ({
    para: suyos[0].supervisorCorreo,
    asunto: `Inicios no reportados, ${fechaParaLeer(hoy, "de la organización")}`,
    texto: [
      "Estos inicios de actividades no se reportaron dentro del margen:",
      "",
      ...suyos.flatMap((p) => [
        `Nombre: ${enUnRenglon(p.nombre)}`,
        `Cliente: ${enUnRenglon(p.aliasDelCliente)}`,
        `Fecha: ${fechaParaLeer(p.fecha, "del no reportado")}`,
        `Hora comprometida: ${p.horaComprometida} (hora del cliente)`,
        `Minutos de retraso: ${p.minutosRetraso}`,
        `Teléfono: ${enUnRenglon(p.telefono)}`,
        "",
      ]),
    ].join("\n"),
    noReportados: suyos.map((p) => p.noReportadoId),
  }));
}
