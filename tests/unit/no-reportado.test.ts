// HU-07.2 · El núcleo de la regla de clasificación: qué parámetro rige hoy en
// cada organización, y quién entra y quién no al vencer el margen con sus
// minutos de retraso.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Parámetro vigente»
// (HU-07.CA-13; RF-14, D-81, punto E-1) y «Clasificación de no reportados»
// (HU-07.CA-1, CA-2, CA-3, CA-4, CA-9; RF-9, D-35, D-68).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// El reloj se pasa como parámetro: ninguna función de esta regla mira la hora
// del sistema, para que los bordes —el instante exacto del vencimiento, el
// primer segundo después, la medianoche de la organización frente a la del
// servidor— se puedan probar.
//
// ROJO PRIMERO, MEDIDO 1 A 1 (30/11/2026). Las 41 pasaron a la primera, que es
// lo que no prueba nada. Se rompieron quince controles del producto, uno por
// uno y cada uno por separado, declarando antes qué casos DEBÍAN ponerse en
// rojo: los quince se cazaron, y el archivo quedó byte a byte como estaba.
//
//   la fecha de hoy sale del servidor, no de la organización ...... N1 P1 P2 P8
//   el parámetro de mañana también cuenta ......................... N3 P3 P8
//   la vigencia no se comprueba antes de compararse como texto ..... N5 N6
//   el parámetro no se filtra por organización .................... N4 P6
//   cuando falta el parámetro, se supone 60 ....................... N2 N3 N4
//   el desempate desaparece: manda el orden de la lista ........... P9
//   el umbral del margen se vuelve «mayor o igual» (D-68) ......... N7 N9
//   no se mira si el día es laborable ............................. N13 P20
//   no se mira la vigencia de la asignación ....................... N14 N15 N19 P19
//   no se mira si ya hay un no reportado de ese día ............... N16 P18
//   no se mira si hay aviso de ese día ............................ N11 N12
//   el aviso gana al no reportado (orden invertido) ............... P18
//   la fecha del no reportado no se comprueba ..................... N17
//   la fecha del aviso no se comprueba ............................ N18
//   la fecha de la fila sale del servidor, no del día del cliente . P13
//
// DOS COSAS QUE LA MEDICIÓN ENSEÑÓ, y valen más que la tabla:
//   - Esperaba que quitar el USO del no reportado pusiera en rojo también N17,
//     la fecha mal escrita. No: esa rotura deja la comprobación en pie, y N17
//     la caza con su propia rotura. La expectativa estaba mal, no el control;
//     pero el apunte queda, porque corregir la expectativa para que la tabla
//     salga verde es exactamente como se esconde un hueco.
//   - La primera rotura del umbral del margen puso en rojo trece casos en vez
//     de dos, porque rompía la compilación: una rotura que se lleva la suite
//     entera no demuestra qué caso guarda el borde. La definitiva mueve el
//     instante un milisegundo, y entonces de ESTA suite solo pueden caer N7
//     y N9.
//   - CORREGIDO POR LA REVISIÓN INTERNA DEL TRAMO 7 (30/11/2026): decir «solo
//     pueden caer N7 y N9» era afirmar de más, porque el control roto vive en
//     código COMPARTIDO (`clasificar`, de `lib/aviso/regla.ts`) y la medición
//     corrió una sola suite. Medido con las dos: caen CUATRO —N7 y N9 aquí,
//     P20 y P22 en `aviso.test.ts`—. Que el umbral esté en un solo lugar es
//     justamente lo que hace que su rotura se vea en los dos sitios; medirla
//     en uno y llamarlo «los controles del producto» es el hueco.
//
// UN ESCENARIO DE LA SPEC NO SE PRUEBA AQUÍ, a propósito: «organización nueva»
// (margen 60 e intervalo 5 desde que se la inserta) lo cumple un disparador de
// la base, no este código, y lo prueba `tests/base/prueba-no-reportado.py`
// (HU-07.1). Probarlo aquí con datos de mentira diría que el código lo cumple
// cuando el código no tiene nada que ver.
import { describe, expect, it } from "vitest";
import { type Asignacion, type AvisoDelDia, clasificar } from "@/lib/aviso/regla";
import {
  type NoReportadoDelDia,
  type Organizacion,
  type Parametro,
  clasificarAsignacion,
  hoyDeLaOrganizacion,
  parametroVigente,
} from "@/lib/no-reportado/regla";

const PANAMA = "America/Panama"; // UTC-5 todo el año, sin cambio de hora
const KIRITIMATI = "Pacific/Kiritimati"; // UTC+14, el extremo adelantado
const PAGO_PAGO = "Pacific/Pago_Pago"; // UTC-11, el extremo atrasado

/** Una organización en Panamá. */
function organizacion(cambios: Partial<Organizacion> = {}): Organizacion {
  return { id: "org-a", zonaHoraria: PANAMA, ...cambios };
}

/** Un parámetro de la organización de arriba. */
function parametro(cambios: Partial<Parametro> = {}): Parametro {
  return {
    organizacionId: "org-a",
    clave: "margen_minutos",
    valor: 60,
    vigenteDesde: "2026-10-01",
    ...cambios,
  };
}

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

function aviso(asignacionId: string, fecha: string, recibidoEn: string): AvisoDelDia {
  return { asignacionId, fecha, recibidoEn: new Date(recibidoEn) };
}

function noReportado(asignacionId: string, fecha: string): NoReportadoDelDia {
  return { asignacionId, fecha };
}

// Miércoles 25/11/2026 en Panamá, que es UTC-5: las 08:00 son 13:00 UTC.
const MIERCOLES_0800 = new Date("2026-11-25T13:00:00Z");
const MIERCOLES_0859 = new Date("2026-11-25T13:59:00Z");
const MIERCOLES_0900 = new Date("2026-11-25T14:00:00Z"); // el vencimiento exacto
const MIERCOLES_090001 = new Date("2026-11-25T14:00:01Z");
const MIERCOLES_0905 = new Date("2026-11-25T14:05:00Z");
const MIERCOLES_090559 = new Date("2026-11-25T14:05:59Z");
const SABADO_0905 = new Date("2026-11-28T14:05:00Z");
const MARGEN = 60;

describe("la fecha de hoy de una organización es la de su zona, no la del servidor", () => {
  it("P1 a las 19:30 de Panamá, cuando en UTC ya es mañana, hoy sigue siendo ayer", () => {
    // 2026-11-30T00:30Z es el 29 a las 19:30 en Panamá.
    const ahora = new Date("2026-11-30T00:30:00Z");
    expect(hoyDeLaOrganizacion(organizacion(), ahora)).toBe("2026-11-29");
    expect(ahora.toISOString().slice(0, 10)).toBe("2026-11-30"); // la del servidor, para contrastar
  });

  it("P2 las dos organizaciones de los extremos del mundo están en fechas distintas", () => {
    const ahora = new Date("2026-11-25T12:00:00Z");
    expect(hoyDeLaOrganizacion(organizacion({ zonaHoraria: KIRITIMATI }), ahora)).toBe("2026-11-26");
    expect(hoyDeLaOrganizacion(organizacion({ zonaHoraria: PAGO_PAGO }), ahora)).toBe("2026-11-25");
  });

  it("N1 una zona que no existe se rechaza con mensaje nuestro", () => {
    expect(() => hoyDeLaOrganizacion(organizacion({ zonaHoraria: "Marte/Olympus" }), MIERCOLES_0905))
      .toThrow(/zona horaria/i);
  });
});

describe("el parámetro vigente es el de la fecha más reciente que no pasa de hoy", () => {
  it("P3 un cambio que rige mañana no afecta a hoy", () => {
    const parametros = [
      parametro({ valor: 60, vigenteDesde: "2026-10-25" }),
      parametro({ valor: 30, vigenteDesde: "2026-11-26" }),
    ];
    const vigente = parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905);
    expect(vigente).toEqual({ hay: true, valor: 60, vigenteDesde: "2026-10-25" });
  });

  it("P4 al día siguiente rige el nuevo", () => {
    const parametros = [
      parametro({ valor: 60, vigenteDesde: "2026-10-25" }),
      parametro({ valor: 30, vigenteDesde: "2026-11-26" }),
    ];
    const manana = new Date("2026-11-26T14:05:00Z");
    const vigente = parametroVigente(organizacion(), parametros, "margen_minutos", manana);
    expect(vigente).toEqual({ hay: true, valor: 30, vigenteDesde: "2026-11-26" });
  });

  it("P5 el que empieza hoy ya rige hoy: la fecha es «desde», no «después»", () => {
    const parametros = [parametro({ valor: 45, vigenteDesde: "2026-11-25" })];
    const vigente = parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905);
    expect(vigente).toEqual({ hay: true, valor: 45, vigenteDesde: "2026-11-25" });
  });

  it("P6 cada organización se queda con lo suyo", () => {
    const parametros = [
      parametro({ organizacionId: "org-a", valor: 60 }),
      parametro({ organizacionId: "org-b", valor: 15 }),
    ];
    const a = parametroVigente(organizacion({ id: "org-a" }), parametros, "margen_minutos", MIERCOLES_0905);
    const b = parametroVigente(organizacion({ id: "org-b" }), parametros, "margen_minutos", MIERCOLES_0905);
    expect(a).toMatchObject({ hay: true, valor: 60 });
    expect(b).toMatchObject({ hay: true, valor: 15 });
  });

  it("P7 cada clave se queda con lo suyo", () => {
    const parametros = [
      parametro({ clave: "margen_minutos", valor: 60 }),
      parametro({ clave: "intervalo_minutos", valor: 5 }),
    ];
    expect(parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905))
      .toMatchObject({ hay: true, valor: 60 });
    expect(parametroVigente(organizacion(), parametros, "intervalo_minutos", MIERCOLES_0905))
      .toMatchObject({ hay: true, valor: 5 });
  });

  it("P8 el cambio de día es el de la organización: a las 19:30 de Panamá rige el de ayer", () => {
    // Si se usara la fecha del servidor, a esta hora ya sería el 30 y regiría el 30.
    const parametros = [
      parametro({ valor: 60, vigenteDesde: "2026-11-01" }),
      parametro({ valor: 30, vigenteDesde: "2026-11-30" }),
    ];
    const ahora = new Date("2026-11-30T00:30:00Z"); // 29 a las 19:30 en Panamá
    expect(parametroVigente(organizacion(), parametros, "margen_minutos", ahora))
      .toMatchObject({ hay: true, valor: 60 });
  });

  it("P9 ante dos filas con la misma fecha gana el valor menor, y no depende del orden", () => {
    // La base no puede producirlo (UNIQUE organizacion_id, clave, vigente_desde);
    // el desempate existe para que la respuesta no dependa del orden de la lista.
    const unas = [parametro({ valor: 60 }), parametro({ valor: 30 })];
    const otras = [parametro({ valor: 30 }), parametro({ valor: 60 })];
    const esperado = { hay: true, valor: 30, vigenteDesde: "2026-10-01" };
    expect(parametroVigente(organizacion(), unas, "margen_minutos", MIERCOLES_0905)).toEqual(esperado);
    expect(parametroVigente(organizacion(), otras, "margen_minutos", MIERCOLES_0905)).toEqual(esperado);
  });

  // P30 cierra el hallazgo 2 (ALTO) de la ronda 3 de Thibaut sobre el tramo 7,
  // 30/11/2026. El piso del año de la ronda 2 se puso en `diaBienEscrito`, que
  // es la puerta de TODOS los llamadores, incluidos los siete que solo comparan
  // texto. Pero el piso existe por `Date.UTC`, y aquí no se usa `Date.UTC`: la
  // comparación es de cadenas. El efecto era que una organización cuyo único
  // parámetro vigente tuviera un año menor que 0100 se quedaba SIN parámetro
  // —lanzaba— cuando el requisito «Parámetro vigente» dice que debe usarse el
  // de la `vigente_desde` más reciente que no pase de hoy, y no excluye ningún
  // año que la base pueda producir.
  //
  // Y la base puede producirlo: `DATE '0099-12-31'` es válido en PostgreSQL
  // 17.6 (medido contra el motor el 30/11/2026). **Sigue pudiendo después de
  // D-122**: el CHECK de rango que esa decisión puso acota el año por abajo
  // solo a 0001, no a 0100, precisamente para no romper este requisito — y la
  // validación 1 a 1 de esa migración lleva una fila que lo comprueba. El
  // orden textual también es correcto para esos años:
  // `'0099-12-31' < '2026-01-01'` es `true`.
  it("P30 una vigente_desde con año menor que 0100 rige igual: el piso es de los cálculos, no del texto", () => {
    const parametros = [parametro({ valor: 45, vigenteDesde: "0099-12-31" })];
    const vigente = parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905);
    expect(vigente).toEqual({ hay: true, valor: 45, vigenteDesde: "0099-12-31" });
  });

  // N22 es el escenario EXACTO del hallazgo 2 (ALTO) de la ronda 1 de Thibaut
  // sobre el tramo 7, 30/11/2026, y es el que prueba que el contrato de
  // `parametroVigente` ya se cumple: «una `vigente_desde` imposible sí lanza».
  // Antes no lanzaba. El 1 de marzo, con «2026-02-28» y «2026-02-31» las dos
  // son anteriores a hoy, y como la comparación es de texto el orden hace
  // GANAR a la fecha que no existe: la regla devolvía el valor de una fila
  // imposible, en silencio. La corrección es la comprobación de calendario de
  // `diaBienEscrito`, aritmética y sin `Date`.
  it("N22 una vigente_desde que no existe en el calendario detiene el cálculo, y no gana", () => {
    const parametros = [
      parametro({ valor: 60, vigenteDesde: "2026-02-28" }),
      parametro({ valor: 30, vigenteDesde: "2026-02-31" }), // no existe
    ];
    const primeroDeMarzo = new Date("2026-03-01T14:00:00Z");
    expect(() => parametroVigente(organizacion(), parametros, "margen_minutos", primeroDeMarzo))
      .toThrow(/2026-02-31/);
    // Y el positivo de la misma pieza: con el 28, que sí existe, responde.
    expect(parametroVigente(organizacion(), [parametros[0]], "margen_minutos", primeroDeMarzo))
      .toMatchObject({ hay: true, valor: 60, vigenteDesde: "2026-02-28" });
  });

  it("N2 sin ningún parámetro de esa clave, lo dice y nombra organización y clave", () => {
    const vigente = parametroVigente(organizacion(), [], "margen_minutos", MIERCOLES_0905);
    expect(vigente.hay).toBe(false);
    if (vigente.hay) throw new Error("debía faltar");
    expect(vigente.mensaje).toContain("org-a");
    expect(vigente.mensaje).toContain("margen_minutos");
    expect(vigente.mensaje).toContain("2026-11-25");
  });

  it("N3 con solo un valor que empieza mañana, no hay vigente: no se supone el de mañana", () => {
    const parametros = [parametro({ valor: 30, vigenteDesde: "2026-11-26" })];
    expect(parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905).hay).toBe(false);
  });

  it("N4 el parámetro de otra organización no sirve para esta", () => {
    const parametros = [parametro({ organizacionId: "org-b", valor: 60 })];
    expect(parametroVigente(organizacion({ id: "org-a" }), parametros, "margen_minutos", MIERCOLES_0905).hay)
      .toBe(false);
  });

  it("N5 una fecha de vigencia mal escrita se rechaza con mensaje nuestro, no se compara", () => {
    // Sin la comprobación, «2026-9-30» sería MAYOR que «2026-11-25» como texto
    // ('9' > '1') y este parámetro quedaría descartado por venir del futuro.
    const parametros = [parametro({ valor: 60, vigenteDesde: "2026-9-30" })];
    expect(() => parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905))
      .toThrow(/vigencia de margen_minutos/);
  });

  it("N6 no mira la forma de las fechas de la clave que no se le pidió", () => {
    // El radio es la pregunta que se le hizo, y está declarado así.
    const parametros = [
      parametro({ clave: "margen_minutos", valor: 60, vigenteDesde: "2026-10-01" }),
      parametro({ clave: "intervalo_minutos", valor: 5, vigenteDesde: "ayer" }),
    ];
    expect(parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905))
      .toMatchObject({ hay: true, valor: 60 });
    expect(() => parametroVigente(organizacion(), parametros, "intervalo_minutos", MIERCOLES_0905))
      .toThrow(/vigencia de intervalo_minutos/);
  });

  // Los dos casos de abajo nacen de la revisión interna del tramo 7 (30/11/2026),
  // que demostró que la cabecera afirmaba determinismo y el código no lo daba.

  it("N20 un valor que no es un entero de minutos se rechaza con mensaje nuestro", () => {
    // La base no puede producirlo —la columna es entera con su CHECK—, así que
    // es dato que no entendemos: se detiene, no se repara. Y el mensaje nombra
    // el PARÁMETRO, que es de quien se sabe algo aquí; antes el fallo salía más
    // tarde y con el mensaje del margen, atribuyendo la causa al sitio
    // equivocado.
    const parametros = [parametro({ valor: Number.NaN, vigenteDesde: "2026-10-01" })];
    expect(() => parametroVigente(organizacion(), parametros, "margen_minutos", MIERCOLES_0905))
      .toThrow(/margen_minutos/);
  });

  it("P23 control de N20: la respuesta no depende del orden en que llegó la lista", () => {
    // Es la afirmación que la cabecera hace del desempate. Con el comparador
    // devolviendo NaN, `sort` lo trataba como 0, es estable, y ganaba la
    // primera de la lista: mismo estado, dos respuestas. Aquí se exige que las
    // dos ordenaciones den lo MISMO, sea un valor o una excepción.
    const roto = parametro({ valor: Number.NaN, vigenteDesde: "2026-10-01" });
    const bueno = parametro({ valor: 30, vigenteDesde: "2026-10-01" });
    const responde = (lista: Parametro[]) => {
      try {
        return JSON.stringify(parametroVigente(organizacion(), lista, "margen_minutos", MIERCOLES_0905));
      } catch (error) {
        return `lanzó: ${(error as Error).message}`;
      }
    };
    expect(responde([roto, bueno])).toBe(responde([bueno, roto]));
  });

  it("N21 un instante que no es una fecha no se le achaca a la zona horaria", () => {
    // También de la revisión interna del tramo 7. El `catch` de `partesEnZona`
    // envolvía CUALQUIER fallo del formateador como «la zona no existe», así
    // que un instante inválido culpaba a «America/Panama», que sí existe. Un
    // mensaje que señala el campo equivocado manda a buscar al sitio
    // equivocado, y eso cuesta más que no tener mensaje.
    expect(() => hoyDeLaOrganizacion(organizacion(), new Date("no-es-fecha")))
      .toThrow(/no es una fecha válida/);
  });
});

describe("clasificación: quién entra al reporte al vencer el margen", () => {
  it("P10 sin aviso, a las 09:05 entra con 65 minutos de retraso", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_0905))
      .toEqual({ reportar: true, fecha: "2026-11-25", minutosRetraso: 65 });
  });

  it("P11 el primer segundo después del vencimiento ya entra, con 60 minutos", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_090001))
      .toEqual({ reportar: true, fecha: "2026-11-25", minutosRetraso: 60 });
  });

  it("P12 los minutos van sin fracción: a las 09:05:59 son 65, no 66", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_090559))
      .toMatchObject({ reportar: true, minutosRetraso: 65 });
  });

  it("P13 la fecha del no reportado es el día del cliente, no la del servidor", () => {
    // 23:30 del 25 en Panamá es el 26 a las 04:30 UTC. Con inicio a las 22:00 y
    // margen 60, el margen venció a las 23:00 del 25, en el día del cliente.
    const a = asignacion({ horaInicio: "22:00:00", horaFin: "23:59:00", diasLaborables: [1, 2, 3, 4, 5, 6, 7] });
    const resultado = clasificarAsignacion(a, [], [], MARGEN, new Date("2026-11-26T04:30:00Z"));
    expect(resultado).toMatchObject({ reportar: true, fecha: "2026-11-25", minutosRetraso: 90 });
  });

  it("N7 en el instante exacto del vencimiento todavía no entra (D-68)", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_0900))
      .toEqual({ reportar: false, fecha: "2026-11-25", motivo: "margen-no-vencido" });
  });

  it("N8 antes del vencimiento tampoco", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_0800))
      .toMatchObject({ reportar: false, motivo: "margen-no-vencido" });
  });

  it("N9 el margen se respeta: con margen 0 el mismo instante de inicio no entra", () => {
    expect(clasificarAsignacion(asignacion(), [], [], 0, MIERCOLES_0800))
      .toMatchObject({ reportar: false, motivo: "margen-no-vencido" });
  });

  it("P14 el margen de verdad decide: con margen 30, a las 08:59 ya entra", () => {
    expect(clasificarAsignacion(asignacion(), [], [], 30, MIERCOLES_0859))
      .toMatchObject({ reportar: true, minutosRetraso: 59 });
  });

  it("N10 un margen que no es un entero de minutos no negativo se rechaza", () => {
    expect(() => clasificarAsignacion(asignacion(), [], [], -1, MIERCOLES_0905)).toThrow(/margen/i);
    expect(() => clasificarAsignacion(asignacion(), [], [], 1.5, MIERCOLES_0905)).toThrow(/margen/i);
  });

  /**
   * P24 — el invariante de los minutos, en los dos dominios, que son DISTINTOS.
   *
   * Hallazgo **C6** de la revisión interna del tramo 7: la respuesta de la
   * ronda 1 del tramo 6 le asignó a HU-07.2 afirmar este invariante, y
   * ninguna prueba lo afirmaba — ni `>= 1` ni `>= 0`. Los negativos y los no
   * enteros sí estaban (N10, y N3/N21 en `aviso.test.ts`); lo que faltaba era
   * el BORDE: el código acepta **0** y el modelo de datos **no**
   * (`CHECK margen > 0`, que el caso N2 de `tests/base/prueba-no-reportado.py`
   * comprueba con su motivo).
   *
   * La diferencia es deliberada y aquí queda fijada, no supuesta. El código no
   * revalida los rangos porque la base los garantiza —está declarado en la
   * cabecera de `parametroVigente`—, así que su dominio es «entero no
   * negativo» y el de la base, «entero mayor que 0». Si alguien estrechara el
   * código a `> 0` sin tocar nada más, este caso lo diría; y si alguien
   * ensanchara la base a `>= 0`, lo diría N2.
   */
  it("P24 el dominio del margen: el código acepta 0 y la base no (CHECK margen > 0)", () => {
    expect(() => clasificarAsignacion(asignacion(), [], [], 0, MIERCOLES_0905)).not.toThrow();
    expect(clasificarAsignacion(asignacion(), [], [], 0, MIERCOLES_0905))
      .toMatchObject({ reportar: true });
  });
});

describe("clasificación: lo que deja fuera a una asignación", () => {
  it("N11 avisó dentro del margen", () => {
    const avisos = [aviso("a1", "2026-11-25", "2026-11-25T13:59:00Z")];
    expect(clasificarAsignacion(asignacion(), avisos, [], MARGEN, MIERCOLES_0905))
      .toEqual({ reportar: false, fecha: "2026-11-25", motivo: "ya-aviso" });
  });

  it("N12 avisó después del margen y antes de la ejecución: tampoco se reporta", () => {
    const avisos = [aviso("a1", "2026-11-25", "2026-11-25T14:02:00Z")];
    expect(clasificarAsignacion(asignacion(), avisos, [], MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: false, motivo: "ya-aviso" });
    // Y ese aviso es llegada tardía con 62 minutos, que es el otro lado del
    // mismo umbral: lo dice la regla del aviso, no esta.
    expect(clasificar(new Date("2026-11-25T14:02:00Z"), asignacion(), MARGEN))
      .toEqual({ minutosRetraso: 62 });
  });

  it("N13 día no laborable: el sábado no se reporta", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, SABADO_0905))
      .toEqual({ reportar: false, fecha: "2026-11-28", motivo: "no-es-dia-laborable" });
  });

  it("N14 una asignación que empieza mañana no se reporta hoy", () => {
    const a = asignacion({ inicio: "2026-11-26" });
    expect(clasificarAsignacion(a, [], [], MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: false, motivo: "todavia-no-empieza" });
  });

  it("N15 una asignación que terminó ayer no se reporta hoy", () => {
    const a = asignacion({ fin: "2026-11-24" });
    expect(clasificarAsignacion(a, [], [], MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: false, motivo: "ya-termino" });
  });

  it("P15 el día que empieza y el día que termina sí se reportan: la vigencia incluye sus bordes", () => {
    const primero = asignacion({ inicio: "2026-11-25" });
    const ultimo = asignacion({ fin: "2026-11-25" });
    expect(clasificarAsignacion(primero, [], [], MARGEN, MIERCOLES_0905)).toMatchObject({ reportar: true });
    expect(clasificarAsignacion(ultimo, [], [], MARGEN, MIERCOLES_0905)).toMatchObject({ reportar: true });
  });

  it("N16 ya reportado hoy: no se vuelve a clasificar ese día", () => {
    const reportados = [noReportado("a1", "2026-11-25")];
    expect(clasificarAsignacion(asignacion(), [], reportados, MARGEN, MIERCOLES_0905))
      .toEqual({ reportar: false, fecha: "2026-11-25", motivo: "ya-reportado" });
  });

  it("P16 el no reportado de ayer no estorba al de hoy", () => {
    const reportados = [noReportado("a1", "2026-11-24")];
    expect(clasificarAsignacion(asignacion(), [], reportados, MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: true, minutosRetraso: 65 });
  });

  it("P17 el aviso y el no reportado de OTRA asignación no estorban", () => {
    const avisos = [aviso("a2", "2026-11-25", "2026-11-25T13:00:00Z")];
    const reportados = [noReportado("a2", "2026-11-25")];
    expect(clasificarAsignacion(asignacion(), avisos, reportados, MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: true, minutosRetraso: 65 });
  });
});

describe("clasificación: cada caso da un solo motivo, el suyo", () => {
  it("P18 con las dos cosas, gana el no reportado: es el que ya no se deshace", () => {
    const avisos = [aviso("a1", "2026-11-25", "2026-11-25T14:30:00Z")];
    const reportados = [noReportado("a1", "2026-11-25")];
    expect(clasificarAsignacion(asignacion(), avisos, reportados, MARGEN, MIERCOLES_0905))
      .toMatchObject({ motivo: "ya-reportado" });
  });

  it("P19 fuera de vigencia gana sobre todo lo demás: es condición previa", () => {
    const a = asignacion({ fin: "2026-11-24" });
    const avisos = [aviso("a1", "2026-11-25", "2026-11-25T13:00:00Z")];
    const reportados = [noReportado("a1", "2026-11-25")];
    expect(clasificarAsignacion(a, avisos, reportados, MARGEN, MIERCOLES_0905))
      .toMatchObject({ motivo: "ya-termino" });
  });

  it("P20 el día no laborable gana sobre el aviso y sobre el margen", () => {
    const avisos = [aviso("a1", "2026-11-28", "2026-11-28T13:00:00Z")];
    expect(clasificarAsignacion(asignacion(), avisos, [], MARGEN, SABADO_0905))
      .toMatchObject({ motivo: "no-es-dia-laborable" });
  });

  it("P21 el margen sin vencer es el último: solo sale cuando no hay nada más que decir", () => {
    expect(clasificarAsignacion(asignacion(), [], [], MARGEN, MIERCOLES_0859))
      .toMatchObject({ motivo: "margen-no-vencido" });
  });
});

describe("clasificación: las fechas se comprueban antes de compararlas", () => {
  it("N17 la fecha de un no reportado mal escrita se rechaza nombrando el campo", () => {
    const reportados = [noReportado("a1", "2026-11-5")];
    expect(() => clasificarAsignacion(asignacion(), [], reportados, MARGEN, MIERCOLES_0905))
      .toThrow(/del no reportado/);
  });

  it("N18 la fecha de un aviso mal escrita se rechaza nombrando el campo", () => {
    const avisos = [{ asignacionId: "a1", fecha: "25/11/2026", recibidoEn: MIERCOLES_0859 }];
    expect(() => clasificarAsignacion(asignacion(), avisos, [], MARGEN, MIERCOLES_0905))
      .toThrow(/del aviso/);
  });

  it("N19 el inicio y el fin mal escritos se rechazan nombrando su campo", () => {
    expect(() => clasificarAsignacion(asignacion({ inicio: "2026-1-1" }), [], [], MARGEN, MIERCOLES_0905))
      .toThrow(/del inicio/);
    expect(() => clasificarAsignacion(asignacion({ fin: "2026-12-1" }), [], [], MARGEN, MIERCOLES_0905))
      .toThrow(/del fin/);
  });

  it("P22 no mira la forma de las fechas de otra asignación", () => {
    // Mismo radio declarado que en los parámetros: la pregunta es por «a1».
    const avisos = [{ asignacionId: "a2", fecha: "ayer", recibidoEn: MIERCOLES_0859 }];
    const reportados = [noReportado("a2", "pasado")];
    expect(clasificarAsignacion(asignacion(), avisos, reportados, MARGEN, MIERCOLES_0905))
      .toMatchObject({ reportar: true });
  });
});
