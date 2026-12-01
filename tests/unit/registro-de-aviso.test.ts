// HU-06.3 · Qué hace el servidor con la petición de aviso: una de las seis
// respuestas que decide él. La séptima la decide la base, con el candado
// puesto, y no se prueba aquí (tests/base/prueba-registro-de-aviso.py, N1).
// Origen: openspec/specs/aviso-inicio/spec.md, requisito «Registrar el aviso»
// (HU-06.CA-2, CA-3, CA-5, CA-6, CA-7, CA-9, CA-10, CA-13; D-55, D-86, D-124).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// EL INSTANTE SE PASA COMO PARÁMETRO. Ninguna función de aquí mira el reloj
// del sistema, así que los bordes —el instante exacto del vencimiento, el
// segundo siguiente, el día nombrado que ya no es el de hoy— se pueden probar.
//
// POR QUÉ ESTE MÓDULO NO VUELVE A ESCRIBIR LA REGLA. El cálculo vive en
// lib/aviso/regla.ts y este módulo lo LLAMA: `cualToca` para saber cuál toca y
// `clasificar` para puntual o tardío. El motivo de la asignación nombrada se
// obtiene llamando a `cualToca` con esa sola asignación, en vez de volver a
// derivar el motivo aquí: así la regla sigue estando en un solo sitio, que es
// lo que D-124 acaba de decidir para la base y vale igual dentro del código.
//
// ROJO PRIMERO, Y MEDIDO 1 A 1 (01/12/2026). La suite se escribió antes del
// módulo: sin él no colecciona —«Cannot find module», 0 pruebas—, lo que prueba
// que llega al módulo y nada más. Con el módulo, los 15 casos pasaron a la
// primera, así que se rompieron los ocho controles, uno por uno, declarando
// antes qué casos debían caer. **La tabla es lo medido, no lo declarado:**
//
//   M1 aceptar cualquier asignación como suya ............. N2
//   M2 no comprobar la forma del día ...................... N3 N4
//   M3 no devolver el aviso que ya hay .................... P4 P9
//   M4 comprobar el día ANTES del aviso (el ORDEN) ........ P9
//   M5 no comprobar que el día nombrado sea el de hoy ..... P5
//   M6 dar por pendiente la asignación nombrada ........... P7 P8
//   M7 registrar aunque no sea la que toca ................ P6
//   M8 clasificar con margen fijo 0 ....................... P1 P3 **N6**
//
// Siete de los ocho cayeron exactamente donde se declaró. El octavo tumbó
// además **N6**, y la declaración era la incompleta, no el mutante: con el
// margen fijo en 0 el margen que llega deja de usarse, así que el caso que
// comprueba que un margen inválido se detiene ya no se detiene. Queda escrito
// porque un mutante que tumba MÁS de lo previsto es información, no ruido.
//
// M4 merece una línea: es el único mutante que prueba un ORDEN y no una
// comprobación. Mueve la del día delante de la del aviso ya hecho, que es
// exactamente el defecto que haría perder la confirmación de un reintento, y
// tumba P9 solo. Sin P9 ese orden no estaría probado por nada.
import { describe, expect, it } from "vitest";

import type { Asignacion, AvisoDelDia } from "@/lib/aviso/regla";
import { queHacerConLaPeticion } from "@/lib/aviso/registro";

/** Un instante UTC, escrito como lo lee quien revisa. */
function en(iso: string): Date {
  return new Date(iso);
}

/** Una asignación de Panamá (UTC-5), de lunes a viernes, 08:00 a 17:00. */
function asignacion(id: string, extra: Partial<Asignacion> = {}): Asignacion {
  return {
    id,
    clienteId: `cliente-de-${id}`,
    aliasDelCliente: `Cliente ${id}`,
    zonaHorariaDelCliente: "America/Panama",
    inicio: "2026-01-01",
    fin: null,
    horaInicio: "08:00",
    horaFin: "17:00",
    diasLaborables: [1, 2, 3, 4, 5],
    ...extra,
  };
}

const MARGEN = 60;
// Martes 01/12/2026. En Panamá las 08:00 son las 13:00Z; el margen vence a las
// 09:00 locales, o sea 14:00Z.
const DIA = "2026-12-01";
const DENTRO = en("2026-12-01T13:30:00.000Z"); // 08:30 local, puntual
const VENCE = en("2026-12-01T14:00:00.000Z");  // 09:00 local, el instante justo
const TARDE = en("2026-12-01T14:02:00.000Z");  // 09:02 local, llegada tardía
// El inicio comprometido de ese día: las 08:00 de Panamá. Viaja con la decisión
// desde D-128, para que la base pueda comprobar la clasificación sin calcularla.
const INICIO = en("2026-12-01T13:00:00.000Z");

describe("la petición que SÍ se registra", () => {
  it("P1 la que toca, el día en curso y dentro del margen: se registra como puntual", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    );
    expect(d).toEqual({
      accion: "registrar", asignacionId: "a1", dia: DIA, recibidoEn: DENTRO, minutosRetraso: null,
      inicioComprometido: INICIO,
    });
  });

  it("P2 pasado el margen: se registra igual, con sus minutos (HU-06.CA-6)", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      TARDE,
    );
    expect(d).toMatchObject({ accion: "registrar", minutosRetraso: 62 });
  });

  it("P3 el instante EXACTO del vencimiento es puntual (HU-06.CA-5)", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      VENCE,
    );
    expect(d).toMatchObject({ accion: "registrar", minutosRetraso: null });
  });

  it("N1 un segundo después del vencimiento YA no es puntual (control de P3)", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      en("2026-12-01T14:00:01.000Z"),
    );
    expect(d).toMatchObject({ accion: "registrar", minutosRetraso: 60 });
  });
});

describe("las respuestas que NO registran nada", () => {
  it("P4 ya tiene aviso ese día: devuelve ese aviso y no registra (HU-06.CA-3)", () => {
    const aviso: AvisoDelDia = { asignacionId: "a1", fecha: DIA, recibidoEn: DENTRO };
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [aviso], margenEnMinutos: MARGEN },
      TARDE,
    );
    expect(d).toEqual({ accion: "ya-avisado", aviso });
  });

  it("P5 el día nombrado ya no es el de la asignación: la pantalla quedó vieja", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: "2026-11-30" },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    );
    expect(d).toMatchObject({ accion: "pantalla-vieja" });
  });

  it("P6 pide la segunda estando pendiente la primera: dice cuál toca", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a2", dia: DIA },
      {
        asignaciones: [asignacion("a1"), asignacion("a2", { horaInicio: "10:00" })],
        avisos: [],
        margenEnMinutos: MARGEN,
      },
      DENTRO,
    );
    expect(d).toMatchObject({ accion: "no-es-la-que-toca", toca: { id: "a1" } });
  });

  it("P7 pide una que no está pendiente: da SU motivo y, si hay, cuál toca", () => {
    // a2 no es laborable el martes; a1 sí y está pendiente.
    const d = queHacerConLaPeticion(
      { asignacionId: "a2", dia: DIA },
      {
        asignaciones: [asignacion("a1"), asignacion("a2", { diasLaborables: [6, 7] })],
        avisos: [],
        margenEnMinutos: MARGEN,
      },
      DENTRO,
    );
    expect(d).toMatchObject({
      accion: "sin-boton", motivo: "no-es-dia-laborable", toca: { id: "a1" },
    });
  });

  it("P8 pide una que no está pendiente y NINGUNA otra lo está: da el motivo sin «cuál toca»", () => {
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      {
        asignaciones: [asignacion("a1", { diasLaborables: [6, 7] })],
        avisos: [],
        margenEnMinutos: MARGEN,
      },
      DENTRO,
    );
    expect(d).toMatchObject({ accion: "sin-boton", motivo: "no-es-dia-laborable" });
    expect((d as { toca?: unknown }).toca).toBeUndefined();
  });

  it("N2 una asignación que no es suya responde igual que si no existiera", () => {
    const ajena = queHacerConLaPeticion(
      { asignacionId: "de-otro", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    );
    const inexistente = queHacerConLaPeticion(
      { asignacionId: "no-existe-ninguna", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    );
    expect(ajena).toMatchObject({ accion: "no-existe" });
    // La MISMA respuesta, no solo la misma acción: si difirieran en el mensaje
    // o en el código, quien pregunta sabría si la asignación existe (D-67).
    expect(ajena).toEqual(inexistente);
  });
});

describe("el orden de las respuestas, que es parte del requisito", () => {
  it("P9 con aviso del día nombrado Y ese día ya pasado, gana «ya avisado»", () => {
    // Es lo que hace que un reintento del navegador devuelva el aviso hecho en
    // vez de responder «la pantalla quedó vieja» y perder la confirmación.
    const aviso: AvisoDelDia = {
      asignacionId: "a1", fecha: "2026-11-30", recibidoEn: en("2026-11-30T13:30:00.000Z"),
    };
    const d = queHacerConLaPeticion(
      { asignacionId: "a1", dia: "2026-11-30" },
      { asignaciones: [asignacion("a1")], avisos: [aviso], margenEnMinutos: MARGEN },
      DENTRO,
    );
    expect(d).toEqual({ accion: "ya-avisado", aviso });
  });
});

describe("el dominio de lo que recibe (control F4)", () => {
  it("N3 un día mal escrito se detiene con mensaje nuestro, y lo nombra", () => {
    expect(() => queHacerConLaPeticion(
      { asignacionId: "a1", dia: "01/12/2026" },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    )).toThrow(/01\/12\/2026/);
  });

  it("N4 un día imposible se detiene: no se repara ni se interpreta", () => {
    expect(() => queHacerConLaPeticion(
      { asignacionId: "a1", dia: "2026-02-30" },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      DENTRO,
    )).toThrow(/2026-02-30/);
  });

  it("N5 un instante ilegible se detiene", () => {
    expect(() => queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: MARGEN },
      new Date("no es una fecha"),
    )).toThrow();
  });

  it("N6 un margen que no es un entero no negativo se detiene", () => {
    expect(() => queHacerConLaPeticion(
      { asignacionId: "a1", dia: DIA },
      { asignaciones: [asignacion("a1")], avisos: [], margenEnMinutos: -1 },
      DENTRO,
    )).toThrow();
  });
});
