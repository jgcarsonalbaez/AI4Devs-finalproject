// HU-06.2 · Regla de la asignación pendiente de aviso: cuál toca, los seis
// motivos por los que no hay botón, puntual o llegada tardía con sus minutos,
// y el instante exacto del vencimiento.
// Origen: openspec/specs/aviso-inicio/spec.md, sección «Vocabulario» (día de
// la asignación, inicio y fin comprometidos de hoy, vencimiento del margen y
// cambio de hora) y requisitos «Asignación pendiente de aviso»
// (HU-06.CA-4, CA-8; RF-6, D-44), «Motivo cuando no hay botón» (HU-06.CA-8),
// «Cuál asignación toca» (HU-06.CA-9, D-40, punto E-7 de D-58) y «Puntual o
// llegada tardía» (HU-06.CA-5, CA-6; RF-9, RF-13, D-68, HU-07.CA-2).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// El reloj se pasa como parámetro: ninguna función de esta regla mira la hora
// del sistema, para que los bordes —el instante exacto del vencimiento, el
// primer segundo después, el cambio de hora— se puedan probar.
//
// El margen también entra como parámetro: vive en `parametro`, que crea
// HU-07.1 (tramo 6). Quién lo lee y con qué fecha rige es de HU-07.2.
import { describe, expect, it } from "vitest";
import {
  type Asignacion,
  type AvisoDelDia,
  clasificar,
  cualToca,
  diaDeLaAsignacion,
  estaPendiente,
  finDeHoy,
  inicioComprometido,
  vencimientoDelMargen,
} from "@/lib/aviso/regla";

const PANAMA = "America/Panama"; // UTC-5 todo el año, sin cambio de hora
const MADRID = "Europe/Madrid";  // con cambio de hora
const SANTIAGO = "America/Santiago";

/** Una asignación de lunes a viernes, de 08:00 a 17:00, con cliente en Panamá. */
function asignacion(cambios: Partial<Asignacion> = {}): Asignacion {
  return {
    id: "a1",
    clienteId: "c1",
    aliasDelCliente: "Cliente A",
    zonaHorariaDelCliente: PANAMA,
    inicio: "2026-01-01",
    fin: null,
    horaInicio: "08:00:00",
    horaFin: "17:00:00",
    diasLaborables: [1, 2, 3, 4, 5],
    ...cambios,
  };
}

/** El aviso de una asignación en un día, como lo guarda la base. */
function aviso(asignacionId: string, fecha: string, recibidoEn: string): AvisoDelDia {
  return { asignacionId, fecha, recibidoEn: new Date(recibidoEn) };
}

// Miércoles 25/11/2026. En Panamá, 13:00 es 18:00 UTC.
const MIERCOLES_0630 = new Date("2026-11-25T11:30:00Z");
const MIERCOLES_1300 = new Date("2026-11-25T18:00:00Z");
const MIERCOLES_1701 = new Date("2026-11-25T22:01:00Z");
const SABADO_1000 = new Date("2026-11-28T15:00:00Z");

describe("el día de la asignación es la fecha en la zona de su cliente", () => {
  it("P1 toma la fecha del cliente, no la del servidor", () => {
    // 2026-11-26T02:00Z es todavía el 25 en Panamá.
    expect(diaDeLaAsignacion(asignacion(), new Date("2026-11-26T02:00:00Z"))).toBe("2026-11-25");
  });

  it("P2 con un cliente al otro lado del mundo, el día es otro", () => {
    const a = asignacion({ zonaHorariaDelCliente: "Pacific/Kiritimati" }); // UTC+14
    expect(diaDeLaAsignacion(a, new Date("2026-11-25T18:00:00Z"))).toBe("2026-11-26");
  });

  it("N1 una zona que no existe se rechaza con mensaje nuestro", () => {
    const a = asignacion({ zonaHorariaDelCliente: "Marte/Olympus" });
    expect(() => diaDeLaAsignacion(a, MIERCOLES_1300)).toThrow(/zona horaria/i);
  });
});

describe("inicio y fin comprometidos de hoy", () => {
  it("P3 el inicio de hoy es la hora de inicio en la zona del cliente", () => {
    expect(inicioComprometido(asignacion(), MIERCOLES_1300).toISOString())
      .toBe("2026-11-25T13:00:00.000Z");
  });

  it("P4 el fin de hoy es la hora de fin en la zona del cliente", () => {
    expect(finDeHoy(asignacion(), MIERCOLES_1300).toISOString()).toBe("2026-11-25T22:00:00.000Z");
  });

  it("P5 la hora que no existe ese día pasa al primer instante válido posterior", () => {
    // En Madrid, el 29/03/2026 el reloj salta de las 02:00 a las 03:00.
    const a = asignacion({ zonaHorariaDelCliente: MADRID, horaInicio: "02:30:00", horaFin: "17:00:00" });
    const domingo = new Date("2026-03-29T05:00:00Z"); // 07:00 en Madrid
    // Las 03:00 de Madrid en hora de verano son 01:00 UTC, y es un solo instante.
    expect(inicioComprometido(a, domingo).toISOString()).toBe("2026-03-29T01:00:00.000Z");
  });

  it("P6 la hora que existe dos veces toma la primera", () => {
    // En Santiago, el reloj vuelve atrás en la medianoche del 04 al 05/04/2026:
    // las 23:30 del sábado 04 ocurren dos veces, a las 02:30 UTC del día 05
    // (GMT-3) y a las 03:30 UTC del día 05 (GMT-4). Comprobado con el motor de
    // zonas del entorno.
    const a = asignacion({ zonaHorariaDelCliente: SANTIAGO, horaInicio: "23:30:00", horaFin: "23:59:00" });
    const sabado = new Date("2026-04-04T20:00:00Z"); // 17:00 del sábado 04 en Santiago
    expect(diaDeLaAsignacion(a, sabado)).toBe("2026-04-04");
    expect(inicioComprometido(a, sabado).toISOString()).toBe("2026-04-05T02:30:00.000Z");
  });

  it("N2 una hora mal escrita se rechaza con mensaje nuestro", () => {
    const a = asignacion({ horaInicio: "8h" });
    expect(() => inicioComprometido(a, MIERCOLES_1300)).toThrow(/hora/i);
  });
});

describe("el vencimiento del margen", () => {
  it("P7 es el inicio comprometido más el margen", () => {
    expect(vencimientoDelMargen(asignacion(), MIERCOLES_1300, 60).toISOString())
      .toBe("2026-11-25T14:00:00.000Z");
  });

  it("P8 un margen de cero minutos vence en el instante del inicio", () => {
    expect(vencimientoDelMargen(asignacion(), MIERCOLES_1300, 0).toISOString())
      .toBe("2026-11-25T13:00:00.000Z");
  });

  it("N3 un margen que no es un entero no negativo se rechaza", () => {
    expect(() => vencimientoDelMargen(asignacion(), MIERCOLES_1300, -1)).toThrow(/margen/i);
    expect(() => vencimientoDelMargen(asignacion(), MIERCOLES_1300, 1.5)).toThrow(/margen/i);
  });
});

describe("una asignación está pendiente de aviso", () => {
  it("P9 antes de la hora de inicio, ya se puede avisar", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_0630)).toBe(true);
  });

  it("P10 dentro del horario y sin aviso, está pendiente", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_1300)).toBe(true);
  });

  it("P11 en el instante exacto del fin de hoy todavía está pendiente", () => {
    expect(estaPendiente(asignacion(), [], new Date("2026-11-25T22:00:00Z"))).toBe(true);
  });

  it("N4 un minuto después del fin de hoy ya no está pendiente", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_1701)).toBe(false);
  });

  it("N5 con el aviso de hoy ya no está pendiente", () => {
    const hoy = aviso("a1", "2026-11-25", "2026-11-25T13:05:00Z");
    expect(estaPendiente(asignacion(), [hoy], MIERCOLES_1300)).toBe(false);
  });

  it("P12 el aviso de otro día no estorba", () => {
    const ayer = aviso("a1", "2026-11-24", "2026-11-24T13:05:00Z");
    expect(estaPendiente(asignacion(), [ayer], MIERCOLES_1300)).toBe(true);
  });

  it("N6 el día no es día laborable de la asignación", () => {
    expect(estaPendiente(asignacion(), [], SABADO_1000)).toBe(false);
  });

  it("P13 un sábado sí lo es cuando la asignación lo incluye", () => {
    expect(estaPendiente(asignacion({ diasLaborables: [6] }), [], SABADO_1000)).toBe(true);
  });

  it("N7 el día es anterior a la vigencia de la asignación", () => {
    expect(estaPendiente(asignacion({ inicio: "2026-12-01" }), [], MIERCOLES_1300)).toBe(false);
  });

  it("N8 el día es posterior a la vigencia de la asignación", () => {
    expect(estaPendiente(asignacion({ fin: "2026-11-24" }), [], MIERCOLES_1300)).toBe(false);
  });

  it("P14 el primer y el último día de vigencia cuentan", () => {
    expect(estaPendiente(asignacion({ inicio: "2026-11-25" }), [], MIERCOLES_1300)).toBe(true);
    expect(estaPendiente(asignacion({ fin: "2026-11-25" }), [], MIERCOLES_1300)).toBe(true);
  });

  it("N9 el día lo marca el cliente: para él ya es sábado, aunque en el servidor sea viernes", () => {
    // 2026-11-28T03:00Z: en Panamá es viernes 27 a las 22:00; en Kiritimati,
    // sábado 28 a las 17:00.
    const a = asignacion({ zonaHorariaDelCliente: "Pacific/Kiritimati", horaFin: "23:00:00" });
    expect(diaDeLaAsignacion(a, new Date("2026-11-28T03:00:00Z"))).toBe("2026-11-28");
    expect(estaPendiente(a, [], new Date("2026-11-28T03:00:00Z"))).toBe(false);
  });
});

describe("cuál asignación toca", () => {
  const dos = [
    asignacion({ id: "tarde", horaInicio: "14:00:00", horaFin: "20:00:00" }),
    asignacion({ id: "manana", horaInicio: "08:00:00", horaFin: "13:00:00" }),
  ];

  it("P15 de las pendientes, la del inicio comprometido de hoy más temprano", () => {
    const r = cualToca(dos, [], new Date("2026-11-25T12:50:00Z")); // 07:50 en Panamá
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("manana");
    expect(r.asignacion.aliasDelCliente).toBe("Cliente A");
  });

  it("P16 si la primera ya tiene aviso, toca la siguiente", () => {
    const r = cualToca(dos, [aviso("manana", "2026-11-25", "2026-11-25T13:05:00Z")],
                       new Date("2026-11-25T12:50:00Z"));
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("tarde");
  });

  it("P17 ante dos inicios iguales, la de identificador menor", () => {
    const empate = [asignacion({ id: "b" }), asignacion({ id: "a" })];
    const r = cualToca(empate, [], MIERCOLES_1300);
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("a");
  });

  it("P18 compara los inicios como instantes, aunque los clientes estén en días distintos", () => {
    // Punto E-7 (riesgo aceptado en D-58): se comparan los inicios como
    // instantes, sin mirar la fecha local de cada uno. A las 12:00 UTC, en
    // Panamá es el miércoles 25 y en Kiritimati el jueves 26; el inicio de la
    // de Kiritimati (00:30 de su día = 10:30 UTC) cae antes como instante que
    // el de la de Panamá (08:00 de su día = 13:00 UTC).
    const mezcla = [
      asignacion({ id: "panama" }),
      asignacion({
        id: "kiritimati", zonaHorariaDelCliente: "Pacific/Kiritimati",
        horaInicio: "00:30:00", horaFin: "23:00:00",
      }),
    ];
    const r = cualToca(mezcla, [], new Date("2026-11-25T12:00:00Z"));
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("kiritimati");
  });

  it("N10 sin ninguna asignación, el motivo lo dice", () => {
    const r = cualToca([], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "sin-asignacion" });
  });

  it("N11 ya avisó: el motivo trae el cliente y la hora de su aviso", () => {
    const recibido = "2026-11-25T13:05:00Z";
    const r = cualToca([asignacion()], [aviso("a1", "2026-11-25", recibido)], MIERCOLES_1300);
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("ya-aviso");
    expect(r.asignacion?.aliasDelCliente).toBe("Cliente A");
    expect(r.aviso?.recibidoEn.toISOString()).toBe(new Date(recibido).toISOString());
  });

  it("N12 con aviso en dos asignaciones, muestra siempre el de la de inicio más temprano", () => {
    const avisos = [aviso("tarde", "2026-11-25", "2026-11-25T19:10:00Z"),
                    aviso("manana", "2026-11-25", "2026-11-25T13:05:00Z")];
    const r = cualToca(dos, avisos, new Date("2026-11-25T19:30:00Z"));
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("ya-aviso");
    expect(r.asignacion?.id).toBe("manana");
    expect(r.aviso?.asignacionId).toBe("manana");
  });

  it("N13 el horario de hoy ya terminó", () => {
    const r = cualToca([asignacion()], [], MIERCOLES_1701);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "horario-terminado" });
  });

  it("N14 hoy no es día laborable", () => {
    const r = cualToca([asignacion()], [], SABADO_1000);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "no-es-dia-laborable" });
  });

  it("N15 la asignación todavía no empieza", () => {
    const r = cualToca([asignacion({ inicio: "2026-12-01" })], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "todavia-no-empieza" });
  });

  it("N16 la asignación ya terminó", () => {
    const r = cualToca([asignacion({ fin: "2026-11-20" })], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
  });

  it("N17 con varios motivos a la vez, manda el orden decidido en la spec", () => {
    const termino = asignacion({ id: "termino", fin: "2026-11-20" });
    const noEmpieza = asignacion({ id: "no-empieza", inicio: "2026-12-01" });
    const noLaborable = asignacion({ id: "no-laborable", diasLaborables: [6, 7] });
    const horario = asignacion({ id: "horario", horaInicio: "06:00:00", horaFin: "07:00:00" });
    const avisoHecho = asignacion({ id: "aviso-hecho" });
    const yaAviso = [aviso("aviso-hecho", "2026-11-25", "2026-11-25T13:05:00Z")];

    // Las cinco a la vez, con el aviso hecho: gana «ya avisó».
    expect(cualToca([termino, noEmpieza, noLaborable, horario, avisoHecho], yaAviso, MIERCOLES_1300))
      .toMatchObject({ motivo: "ya-aviso" });
    // Sin la que ya avisó: gana «el horario de hoy ya terminó».
    expect(cualToca([termino, noEmpieza, noLaborable, horario], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "horario-terminado" });
    // Sin la del horario: «hoy no es día laborable».
    expect(cualToca([termino, noEmpieza, noLaborable], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "no-es-dia-laborable" });
    // Sin esa: «todavía no empieza».
    expect(cualToca([termino, noEmpieza], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "todavia-no-empieza" });
    // Sola: «ya terminó».
    expect(cualToca([termino], [], MIERCOLES_1300)).toMatchObject({ motivo: "ya-termino" });
    // Y con la que ya avisó presente, pero sin su aviso, hay botón: está pendiente.
    expect(cualToca([termino, noEmpieza, noLaborable, horario, avisoHecho], [], MIERCOLES_1300))
      .toMatchObject({ estado: "pendiente" });
  });

  it("P19 el motivo que se refiere a una asignación nombra la de inicio más temprano", () => {
    const dosSinHorario = [
      asignacion({ id: "tarde", horaInicio: "14:00:00", horaFin: "15:00:00" }),
      asignacion({ id: "manana", horaInicio: "08:00:00", horaFin: "09:00:00" }),
    ];
    const r = cualToca(dosSinHorario, [], MIERCOLES_1701);
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("horario-terminado");
    expect(r.asignacion?.id).toBe("manana");
  });

  it("N18 el aviso de otra asignación no cuenta como el suyo", () => {
    const r = cualToca([asignacion()], [aviso("otra", "2026-11-25", "2026-11-25T13:05:00Z")],
                       MIERCOLES_1300);
    expect(r.estado).toBe("pendiente");
  });
});

describe("puntual o llegada tardía", () => {
  const a = asignacion(); // inicio 08:00 en Panamá = 13:00 UTC

  it("P20 en el instante exacto del vencimiento es puntual", () => {
    expect(clasificar(new Date("2026-11-25T14:00:00Z"), a, MIERCOLES_1300, 60))
      .toEqual({ minutosRetraso: null });
  });

  it("N19 un segundo después es llegada tardía, con 60 minutos", () => {
    expect(clasificar(new Date("2026-11-25T14:00:01Z"), a, MIERCOLES_1300, 60))
      .toEqual({ minutosRetraso: 60 });
  });

  it("P21 temprano es puntual", () => {
    expect(clasificar(new Date("2026-11-25T12:10:00Z"), a, MIERCOLES_1300, 60))
      .toEqual({ minutosRetraso: null });
  });

  it("N20 los minutos se cuentan desde el inicio comprometido y sin fracción", () => {
    // 09:40 en Panamá = 14:40 UTC: 100 minutos desde las 08:00.
    expect(clasificar(new Date("2026-11-25T14:40:00Z"), a, MIERCOLES_1300, 60))
      .toEqual({ minutosRetraso: 100 });
    // 09:00:59 son 60 minutos y 59 segundos: 60, sin redondear hacia arriba.
    expect(clasificar(new Date("2026-11-25T14:00:59Z"), a, MIERCOLES_1300, 60))
      .toEqual({ minutosRetraso: 60 });
  });

  it("P22 con margen cero, el instante del inicio sigue siendo puntual", () => {
    expect(clasificar(new Date("2026-11-25T13:00:00Z"), a, MIERCOLES_1300, 0))
      .toEqual({ minutosRetraso: null });
    expect(clasificar(new Date("2026-11-25T13:00:01Z"), a, MIERCOLES_1300, 0))
      .toEqual({ minutosRetraso: 0 });
  });

  it("N21 un margen que no es un entero no negativo se rechaza", () => {
    expect(() => clasificar(new Date("2026-11-25T14:00:00Z"), a, MIERCOLES_1300, -5)).toThrow(/margen/i);
  });
});
