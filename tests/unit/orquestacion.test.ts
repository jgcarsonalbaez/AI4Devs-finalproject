// HU-07.3 · El recorrido de la ejecución recurrente, la configuración del
// sistema y los dos escenarios de la recuperación tras una caída.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
// recurrente», «Protección de la ejecución recurrente» (punto E-6) y
// «Recuperación tras una caída».
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// ROJO PRIMERO (01/12/2026). La suite se escribió antes del recorrido y se vio
// en rojo. Con él puesto, se rompió cada control, uno por uno, declarando
// antes qué casos debían caer:
//
//   M1 no aislar la organización que falla ................ P3
//   M2 no soltar el turno cuando la organización falla .... P7
//   M3 procesar aunque el turno no se consiga ............. P6
//   M4 no aislar la asignación que falla .................. P4
//   M5 filtrar por «lo que venció desde la última llamada»  P8   (recuperación)
//   M6 preguntar por el día de la organización y no del
//      cliente, al leer los movimientos .................. P9
//   M7 meter un identificador de asignación en la respuesta  P5 (punto E-6)
//
// M7 no es un mutante del cálculo: es el que vigila que la respuesta no lleve
// datos de personas. Se comprueba recorriendo el JSON de la respuesta y
// buscando CUALQUIER identificador que no sea de organización, en vez de
// comprobar campo por campo — un campo nuevo que alguien añada mañana lo caza
// igual, y un control que solo mira los campos que conoce no caza lo que no
// conoce.
//
// LO QUE ESTA SUITE NO PRUEBA. Que dos llamadas de verdad simultáneas se
// excluyan: eso pide concurrencia contra el motor
// (tests/base/prueba-candados-concurrencia.py). Aquí el turno es un cliente
// falso que responde lo que se le dice, y lo que se prueba es qué hace el
// recorrido con cada respuesta.
import { describe, expect, it, vi } from "vitest";

import {
  CADUCIDAD_DEL_TURNO_EN_MINUTOS,
  codigoDelMotor,
  ejecutar,
  rangoDeDias,
} from "@/lib/no-reportado/orquestacion";
import {
  leerConfiguracionDelSistema,
  VARIABLES_DEL_SISTEMA,
} from "@/lib/no-reportado/entorno-del-sistema";
import { clasificarAsignacion } from "@/lib/no-reportado/regla";
import type { ClienteDeOperaciones } from "@/lib/datos/separacion";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const ASIG_1 = "33333333-3333-4333-8333-333333333333";
const ASIG_2 = "77777777-7777-4777-8777-777777777777";
const CLIENTE_1 = "44444444-4444-4444-8444-444444444444";
const NR_1 = "66666666-6666-4666-8666-666666666666";

/** Un reloj de medición que avanza un milisegundo por lectura: predecible. */
function relojDePrueba() {
  let t = 0;
  return { ahoraEnMs: () => (t += 1) };
}

/** Un error de la base como lo da el cliente: mensaje y, a veces, el código del motor. */
type ErrorDeLaBase = { message: string; code?: string };

interface Guion {
  organizaciones?: { data: unknown; error?: ErrorDeLaBase | null };
  asignaciones?: Record<string, { data: unknown; error?: ErrorDeLaBase | null }>;
  movimientos?: { data: unknown; error?: ErrorDeLaBase | null };
  turno?: Record<string, boolean>;
  registro?: { data: unknown; error?: ErrorDeLaBase | null };
  /** Si se da, soltar el turno responde con este error. */
  soltar?: { error: { message: string } };
}

/**
 * Cliente falso de operaciones, guiado: responde a cada operación lo que el
 * guion diga, y anota en qué orden se le pidieron y con qué argumentos.
 */
function clienteGuiado(guion: Guion) {
  const pedidas: { nombre: string; argumentos: Record<string, unknown> }[] = [];
  const cliente: ClienteDeOperaciones = {
    async rpc(nombre: string, argumentos: Record<string, unknown>) {
      pedidas.push({ nombre, argumentos });
      const org = String(argumentos.organizacion ?? "");
      switch (nombre) {
        case "organizaciones_de_la_ejecucion":
          return { data: guion.organizaciones?.data ?? [], error: guion.organizaciones?.error ?? null };
        case "asignaciones_de_la_organizacion": {
          const r = guion.asignaciones?.[org];
          return { data: r?.data ?? [], error: r?.error ?? null };
        }
        case "movimientos_de_la_organizacion":
          return { data: guion.movimientos?.data ?? [], error: guion.movimientos?.error ?? null };
        case "tomar_turno_de_la_organizacion":
          return { data: guion.turno?.[org] ?? true, error: null };
        case "soltar_turno_de_la_organizacion":
          return { data: null, error: guion.soltar?.error ?? null };
        case "registrar_no_reportado":
          return {
            data: guion.registro?.data ?? [{ resultado: "creado", no_reportado_id: NR_1 }],
            error: guion.registro?.error ?? null,
          };
        default:
          throw new Error(`la prueba no guionó la operación ${nombre}`);
      }
    },
  };
  return { cliente, pedidas };
}

/** Una organización con sus dos parámetros, como las devuelve la operación. */
function filasDeOrganizacion(id: string, zona: string, margen: number, intervalo: number) {
  return [
    { organizacion_id: id, zona_horaria: zona, clave: "margen_minutos", valor: margen, vigente_desde: "2026-01-01" },
    { organizacion_id: id, zona_horaria: zona, clave: "intervalo_minutos", valor: intervalo, vigente_desde: "2026-01-01" },
  ];
}

/** Una asignación de lunes a viernes, 08:00 a 17:00, en la zona que se diga. */
function filaDeAsignacion(id: string, zona = "America/Panama") {
  return {
    asignacion_id: id,
    cliente_id: CLIENTE_1,
    alias_del_cliente: "Cliente A",
    zona_horaria_del_cliente: zona,
    inicio: "2026-11-01",
    fin: null,
    hora_inicio: "08:00:00",
    hora_fin: "17:00:00",
    dias_laborables: [1, 2, 3, 4, 5],
  };
}

// Martes 01/12/2026. En America/Panama (UTC−5) las 14:05 UTC son las 09:05
// locales: pasada la hora de inicio (08:00) y vencido un margen de 30 minutos.
const MARTES_1405_UTC = new Date("2026-12-01T14:05:00.000Z");

describe("ejecutar: el recorrido de las organizaciones", () => {
  it("P1 procesa la organización a la que le toca y registra el no reportado", async () => {
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    expect(r.organizaciones).toHaveLength(1);
    expect(r.organizaciones[0]).toMatchObject({
      organizacionId: ORG_A,
      estado: "procesada",
      asignacionesVistas: 1,
      creados: 1,
      yaEstaban: 0,
      yaAvisaron: 0,
      asignacionesConFallo: 0,
    });
    // El turno se tomó y se soltó, en ese orden.
    const nombres = pedidas.map((p) => p.nombre);
    expect(nombres).toContain("tomar_turno_de_la_organizacion");
    expect(nombres.indexOf("soltar_turno_de_la_organizacion"))
      .toBeGreaterThan(nombres.indexOf("registrar_no_reportado"));
  });

  it("P2 a la organización de intervalo 15 no le toca la llamada de los minutos 5", async () => {
    // Escenario «dos organizaciones con parámetros distintos» del requisito.
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: {
        data: [
          ...filasDeOrganizacion(ORG_A, "America/Panama", 30, 5),
          ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 15),
        ],
      },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    // Los minutos de la rejilla de este instante NO son múltiplo de 15.
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
    expect(porOrg.get(ORG_A)?.estado).toBe("procesada");
    expect(porOrg.get(ORG_B)?.estado).toBe("no-le-toca");
    // Y a la que no le toca no se le pide ni el turno ni sus asignaciones: no
    // se leen datos de personas de quien no se va a procesar.
    const deB = pedidas.filter((p) => p.argumentos.organizacion === ORG_B);
    expect(deB).toEqual([]);
  });

  it("P3 una organización que falla NO detiene a las demás, y la respuesta la nombra", async () => {
    // Escenario «una organización falla» del requisito.
    const { cliente } = clienteGuiado({
      organizaciones: {
        data: [
          ...filasDeOrganizacion(ORG_A, "America/Panama", 30, 5),
          ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 5),
        ],
      },
      asignaciones: {
        [ORG_A]: { data: null, error: { message: "permission denied for function" } },
        [ORG_B]: { data: [filaDeAsignacion(ASIG_1)] },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
    expect(porOrg.get(ORG_A)?.estado).toBe("fallo");
    expect(porOrg.get(ORG_A)?.motivo).toMatch(/no se pudo leer/i);
    expect(porOrg.get(ORG_B)).toMatchObject({ estado: "procesada", creados: 1 });
  });

  it("N18 una organización con la lista en el tope de la API sale como fallo, sin clasificar a nadie, y la otra sigue (D-154)", async () => {
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: {
        data: [
          ...filasDeOrganizacion(ORG_A, "America/Panama", 30, 5),
          ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 5),
        ],
      },
      asignaciones: {
        [ORG_A]: { data: Array(1000).fill(filaDeAsignacion(ASIG_1)) },
        [ORG_B]: { data: [filaDeAsignacion(ASIG_1)] },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
    expect(porOrg.get(ORG_A)).toMatchObject({ estado: "fallo" });
    expect(porOrg.get(ORG_B)).toMatchObject({ estado: "procesada", creados: 1 });
    expect(pedidas.filter((p) => p.nombre === "registrar_no_reportado")).toHaveLength(1);
    // El turno se suelta igual: la llamada siguiente vuelve a decirlo.
    expect(pedidas.filter((p) => p.nombre === "soltar_turno_de_la_organizacion")).toHaveLength(2);
  });

  it("P4 una asignación que falla no tumba a las otras de su organización", async () => {
    // La primera trae un `fin` que no existe en el calendario: la regla la
    // detiene (medido en N6 de esta misma suite). La segunda está bien.
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: {
          data: [
            { ...filaDeAsignacion(ASIG_1), fin: "2026-13-45" },
            filaDeAsignacion(ASIG_2),
          ],
        },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({
      estado: "procesada",
      asignacionesVistas: 2,
      creados: 1,
      asignacionesConFallo: 1,
    });
  });

  it("P19 una ZONA ilegible falla sola, y no se lleva a su organización", async () => {
    // Este caso nació de un fallo real de P4 el 01/12/2026: `rangoDeDias`
    // llamaba a `diaDeLaAsignacion` sin aislar, así que una zona ilegible
    // lanzaba antes del bucle y la organización entera quedaba en «fallo» —
    // más grueso que el radio que la propia función declara. Vive para que
    // esa regresión no pueda volver en silencio.
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: {
          data: [
            { ...filaDeAsignacion(ASIG_1), zona_horaria_del_cliente: "Marte/Olympus" },
            filaDeAsignacion(ASIG_2),
          ],
        },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({
      estado: "procesada",
      asignacionesVistas: 2,
      creados: 1,
      asignacionesConFallo: 1,
    });
  });

  it("P20 si NINGUNA asignación da un día legible, no se leen movimientos y todas fallan", async () => {
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: {
          data: [
            { ...filaDeAsignacion(ASIG_1), zona_horaria_del_cliente: "Marte/Olympus" },
            { ...filaDeAsignacion(ASIG_2), zona_horaria_del_cliente: "Marte/Phobos" },
          ],
        },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    // DECÍA `estado: "procesada"`, y eso era el hallazgo 5 —ALTO— de la ronda 1
    // de Thibaut sobre el tramo 8: con TODAS sus asignaciones fallidas la
    // organización salía como procesada y sin motivo. Ahora es «fallo», con
    // los conteos y el motivo, que es lo que pide el escenario «una
    // organización falla» («la respuesta nombra a la que falló»).
    expect(r.organizaciones[0]).toMatchObject({
      estado: "fallo",
      asignacionesVistas: 2,
      creados: 0,
      asignacionesConFallo: 2,
    });
    expect(r.organizaciones[0].motivo).toMatch(/2 de 2 asignaciones/);
    // Y no se pidió una lectura que no se iba a poder usar.
    expect(pedidas.map((p) => p.nombre)).not.toContain("movimientos_de_la_organizacion");
  });

  it("P21 si fallan ALGUNAS asignaciones sigue «procesada», pero el motivo dice cuántas", async () => {
    // El otro lado de P20: el fallo parcial no tumba a la organización, y
    // tampoco se calla (hallazgo 5 de la ronda 1 del tramo 8).
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: {
          data: [
            { ...filaDeAsignacion(ASIG_1), zona_horaria_del_cliente: "Marte/Olympus" },
            filaDeAsignacion(ASIG_2),
          ],
        },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({ estado: "procesada", asignacionesConFallo: 1 });
    expect(r.organizaciones[0].motivo).toMatch(/1 de 2 asignaciones/);
  });

  it("P22 sin fallos, una organización procesada no lleva motivo", async () => {
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0].estado).toBe("procesada");
    expect(r.organizaciones[0].motivo).toBeUndefined();
  });

  it("N11 punto E-6: un valor ilegible que nombra a una persona NO sale en el motivo", async () => {
    // Hallazgo 6 —ALTO— de la ronda 1 del tramo 8. El módulo de datos detiene
    // la lectura con un mensaje que INTERPOLA el valor que no pudo leer, y
    // `motivoDe` lo copiaba entero a la respuesta. Aquí el valor ilegible es
    // un nombre de persona en el lugar de un identificador: tiene que llegar
    // la organización como «fallo» y ese nombre no puede aparecer en ningún
    // lugar de la respuesta.
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: { data: [{ ...filaDeAsignacion(ASIG_1), asignacion_id: "Persona Ejemplo" }] },
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0].estado).toBe("fallo");
    expect(r.organizaciones[0].motivo).toMatch(/no se pudo leer/i);
    expect(JSON.stringify(r)).not.toContain("Persona Ejemplo");
  });

  it("N12 si soltar el turno falla, la respuesta LO DICE y no se pierde el trabajo hecho", async () => {
    // Hallazgo 10 —MEDIO— de la ronda 1 del tramo 8: el fallo al soltar se
    // tragaba sin rastro, y las llamadas siguientes saltaban la organización
    // diciendo que «otra ejecución» la procesaba, que ya no era cierto.
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
      soltar: { error: { message: "se cayó la conexión" } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({ estado: "procesada", creados: 1, turnoSinSoltar: true });
    expect(r.organizaciones[0].motivo).toMatch(/no se pudo soltar/i);
  });

  // El fallo no se pierde: va al registro del servidor, con la fase y el código
  // del motor, y SIN el mensaje (revisión interna de las correcciones del tramo
  // 8, MEDIO-4). Los `catch {}` lo descartaban sin dejarlo en ningún sitio. La
  // fila «Registro de la ejecución» del spec pide el registro del servidor
  // también sin datos de personas, así que el mensaje —que puede interpolar el
  // dato que no se pudo leer— no entra.
  it("N13 el fallo de una fase va al registro del servidor con su código, y SIN el mensaje", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { cliente } = clienteGuiado({
        organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
        asignaciones: {
          [ORG_A]: { data: null, error: { message: "valor ilegible: Persona Ejemplo", code: "22P02" } },
        },
      });
      const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
      expect(r.organizaciones[0].estado).toBe("fallo");
      const registrado = JSON.stringify(consola.mock.calls);
      expect(registrado).toContain("asignaciones");
      expect(registrado).toContain("22P02");
      expect(registrado).toContain(ORG_A);
      expect(registrado).not.toContain("Persona Ejemplo");
    } finally {
      consola.mockRestore();
    }
  });

  it("P24 el fallo de UNA asignación también se registra, con su código y sin identificadores de persona", async () => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { cliente } = clienteGuiado({
        organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
        asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
        registro: { data: null, error: { message: `clave duplicada para ${ASIG_1}`, code: "23505" } },
      });
      const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
      expect(r.organizaciones[0].asignacionesConFallo).toBe(1);
      const registrado = JSON.stringify(consola.mock.calls);
      expect(registrado).toContain("23505");
      // Solo la organización: un identificador de asignación lleva a una
      // persona con una lectura más, igual que en la respuesta (P5).
      const ids = registrado.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
      expect([...new Set(ids)]).toEqual([ORG_A]);
      expect(registrado).not.toContain("Cliente A");
    } finally {
      consola.mockRestore();
    }
  });

  it("N14 codigoDelMotor: un `code` sin forma de código NO se devuelve, y una causa circular termina", () => {
    expect(codigoDelMotor({ code: "Persona Ejemplo" })).toBe("sin código del motor");
    expect(codigoDelMotor(new Error("x", { cause: { code: "22P02" } }))).toBe("22P02");
    expect(codigoDelMotor({ code: "PGRST116" })).toBe("PGRST116");
    const circular: { cause?: unknown } = {};
    circular.cause = circular;
    expect(codigoDelMotor(circular)).toBe("sin código del motor");
    expect(codigoDelMotor(undefined)).toBe("sin código del motor");
    // Un error cuyo `code` lanza al leerse: dentro de un `catch` de `ejecutar`,
    // eso sacaba el fallo del bucle y el radio pasaba de una organización a la
    // llamada entera (revisión interna de las correcciones del tramo 8, BAJO-5).
    const venenoso = Object.defineProperty({}, "code", { get() { throw new Error("x"); } });
    expect(codigoDelMotor(venenoso)).toBe("sin código del motor");
  });

  it("N15 si el registro del servidor lanza, el fallo de una organización NO tumba a las demás", async () => {
    // Hallazgo 7 —MEDIO— de la ronda 2 de Thibaut del tramo 8:
    // `registrarFalloEnElServidor` decía «nunca lanza» y llamaba a
    // `console.error` sin barrera. Un adaptador de observabilidad que lanza
    // —un transporte caído— sacaba el fallo del `catch` de la organización y
    // rechazaba la llamada entera: el escenario «una organización falla».
    const consola = vi.spyOn(console, "error").mockImplementation(() => {
      throw new Error("el transporte del registro se cayó");
    });
    try {
      const { cliente } = clienteGuiado({
        organizaciones: {
          data: [
            ...filasDeOrganizacion(ORG_A, "America/Panama", 30, 5),
            ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 5),
          ],
        },
        asignaciones: {
          [ORG_A]: { data: null, error: { message: "permission denied for function", code: "42501" } },
          [ORG_B]: { data: [filaDeAsignacion(ASIG_1)] },
        },
      });
      const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
      const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
      expect(porOrg.get(ORG_A)?.estado).toBe("fallo");
      expect(porOrg.get(ORG_B)).toMatchObject({ estado: "procesada", creados: 1 });
      expect(consola).toHaveBeenCalled();
    } finally {
      consola.mockRestore();
    }
  });

  it("P5 punto E-6: la respuesta NO lleva ningún identificador que no sea de organización", async () => {
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1), filaDeAsignacion(ASIG_2)] } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    // Se recorre el JSON entero buscando cualquier identificador, en vez de
    // mirar los campos que conocemos: así un campo nuevo también se caza.
    const texto = JSON.stringify(r);
    const identificadores = texto.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [];
    expect([...new Set(identificadores)]).toEqual([ORG_A]);
    // Y tampoco el alias del cliente, que sí se leyó para clasificar.
    expect(texto).not.toContain("Cliente A");
  });

  it("P6 si otra ejecución tiene el turno, esta la salta y LO DICE", async () => {
    // Escenario «dos a la vez» del punto 5, por el lado del recorrido.
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
      turno: { [ORG_A]: false },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    expect(r.organizaciones[0]).toMatchObject({ estado: "saltada" });
    // El motivo no afirma que haya OTRA ejecución viva: un turno tomado puede
    // ser también el de una llamada anterior que no lo pudo soltar (hallazgo
    // 10 de la ronda 1 del tramo 8). Dice lo que se sabe.
    expect(r.organizaciones[0].motivo).toMatch(/turno.*tomado/i);
    expect(r.organizaciones[0].motivo).toMatch(/no pudo soltarlo/i);
    // Y no se procesó nada: ni se leyeron sus asignaciones ni se registró.
    expect(pedidas.map((p) => p.nombre)).not.toContain("asignaciones_de_la_organizacion");
    expect(pedidas.map((p) => p.nombre)).not.toContain("registrar_no_reportado");
  });

  it("P7 el turno se suelta TAMBIÉN cuando la organización falla", async () => {
    // Si no se soltara, la organización quedaría saltada hasta caducar.
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: null, error: { message: "se cayó la lectura" } } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    expect(r.organizaciones[0].estado).toBe("fallo");
    expect(pedidas.map((p) => p.nombre)).toContain("soltar_turno_de_la_organizacion");
  });

  it("N1 una organización sin parámetro vigente es un fallo SUYO, con mensaje propio", async () => {
    const { cliente } = clienteGuiado({
      organizaciones: {
        data: [
          // Sin ningún parámetro: la operación la devuelve con nulos.
          { organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: null, valor: null, vigente_desde: null },
          ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 5),
        ],
      },
      asignaciones: { [ORG_B]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
    expect(porOrg.get(ORG_A)?.estado).toBe("fallo");
    expect(porOrg.get(ORG_A)?.motivo).toBeTruthy();
    expect(porOrg.get(ORG_B)?.estado).toBe("procesada");
  });

  // Escenario «organización sin parámetro vigente»: la respuesta Y el registro
  // dicen qué organización se saltó y qué parámetro le falta. El registro no
  // decía nada (hallazgo 2 —MEDIO— de la ronda 3 de Thibaut del tramo 8).
  it.each([
    { falta: "margen_minutos", queda: "intervalo_minutos", valor: 5 },
    { falta: "intervalo_minutos", queda: "margen_minutos", valor: 30 },
  ])("N16 si falta $falta, el registro del servidor dice la organización y el parámetro", async ({ falta, queda, valor }) => {
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const { cliente } = clienteGuiado({
        organizaciones: {
          data: [
            { organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: queda, valor, vigente_desde: "2026-01-01" },
            ...filasDeOrganizacion(ORG_B, "America/Panama", 30, 5),
          ],
        },
        asignaciones: { [ORG_B]: { data: [filaDeAsignacion(ASIG_1)] } },
      });
      const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

      const porOrg = new Map(r.organizaciones.map((o) => [o.organizacionId, o]));
      expect(porOrg.get(ORG_A)?.estado).toBe("fallo");
      expect(porOrg.get(ORG_A)?.motivo).toContain(falta);
      expect(porOrg.get(ORG_B)).toMatchObject({ estado: "procesada", creados: 1 });
      // Una sola línea: la de A, con el parámetro que falta y no el que tiene.
      // La organización sana no deja ninguna.
      expect(consola).toHaveBeenCalledTimes(1);
      const registrado = JSON.stringify(consola.mock.calls);
      expect(registrado).toContain(ORG_A);
      expect(registrado).toMatch(new RegExp(`no tiene ${falta} vigente al \\d{4}-\\d{2}-\\d{2}:`));
      expect(registrado).not.toContain(queda);
      expect(registrado).not.toContain(ORG_B);
    } finally {
      consola.mockRestore();
    }
  });

  it("N17 si el registro lanza al anotar el parámetro que falta, la respuesta lo sigue nombrando", async () => {
    // Sin la barrera de `registrarParametroQueFalta`, el `catch` de los
    // parámetros cambia el motivo por el genérico y se pierde cuál faltaba.
    const consola = vi.spyOn(console, "error").mockImplementation(() => {
      throw new Error("el transporte del registro se cayó");
    });
    try {
      const { cliente } = clienteGuiado({
        organizaciones: {
          data: [
            { organizacion_id: ORG_A, zona_horaria: "America/Panama", clave: "intervalo_minutos", valor: 5, vigente_desde: "2026-01-01" },
          ],
        },
      });
      const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
      expect(r.organizaciones[0].estado).toBe("fallo");
      expect(r.organizaciones[0].motivo).toContain("margen_minutos");
      expect(consola).toHaveBeenCalledTimes(1);
    } finally {
      consola.mockRestore();
    }
  });

  it("N2 si la lectura de organizaciones falla, SE DETIENE la llamada entera", async () => {
    const { cliente } = clienteGuiado({
      organizaciones: { data: null, error: { message: "permission denied" } },
    });
    // El radio es el correcto: sin la lista no hay recorrido para ninguna.
    await expect(ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() }))
      .rejects.toThrow(/no se pudo leer/i);
  });

  it("N3 un instante ilegible detiene la llamada ANTES de tocar la base", async () => {
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
    });
    await expect(ejecutar(cliente, new Date("no es fecha"), { reloj: relojDePrueba() }))
      .rejects.toThrow(/instante/i);
    expect(pedidas).toEqual([]);
  });

  it("P10 sin organizaciones devuelve la lista vacía y los tiempos medidos", async () => {
    const { cliente } = clienteGuiado({ organizaciones: { data: [] } });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones).toEqual([]);
    expect(r.minutosDeLaLlamada).toBeGreaterThan(0);
    expect(r.duracionEnMs).toBeGreaterThan(0);
  });

  it("P11 anota la distancia al minuto de la rejilla en que cae la llamada", async () => {
    // Las 14:07:30 caen en el tramo de las 14:05: la distancia es de 2m30s.
    // DECÍA «el retraso del disparador», y el campo se llamaba
    // `retrasoDelDisparadorEnMs`: hallazgo 9 —MEDIO— de la ronda 1 del tramo
    // 8. Es la distancia al múltiplo de cinco anterior, no el retraso real.
    const { cliente } = clienteGuiado({ organizaciones: { data: [] } });
    const r = await ejecutar(cliente, new Date("2026-12-01T14:07:30.000Z"), { reloj: relojDePrueba() });
    expect(r.desfaseEnLaRejillaEnMs).toBe(150_000);
    expect(r).not.toHaveProperty("retrasoDelDisparadorEnMs");
  });

  it("P23 LÍMITE · una llamada de las 09:05 que llega a las 09:11 anota 1 minuto, no 6", async () => {
    // El ejemplo exacto del hallazgo 9. La ruta no recibe el instante en que
    // el disparador DEBÍA llamar, así que un retraso de un paso o más no se
    // distingue de una llamada a tiempo del paso siguiente. Este caso fija el
    // límite declarado —no una corrección—: si un día la medición cambia,
    // tiene que cambiar aquí a la vista.
    const { cliente } = clienteGuiado({ organizaciones: { data: [] } });
    const r = await ejecutar(cliente, new Date("2026-12-01T14:11:00.000Z"), { reloj: relojDePrueba() });
    expect(r.desfaseEnLaRejillaEnMs).toBe(60_000);
  });

  it("P12 los avisos y los «ya estaba» se cuentan aparte, sin crear nada", async () => {
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1), filaDeAsignacion(ASIG_2)] } },
      movimientos: {
        data: [
          { tipo: "aviso", asignacion_id: ASIG_1, fecha: "2026-12-01", recibido_en: "2026-12-01T13:05:00+00:00" },
          { tipo: "no-reportado", asignacion_id: ASIG_2, fecha: "2026-12-01", recibido_en: null },
        ],
      },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({
      estado: "procesada",
      asignacionesVistas: 2,
      creados: 0,
      yaAvisaron: 1,
      yaEstaban: 1,
    });
  });

  it("P13 un «ya-aviso» que llega de la base se cuenta como aviso, no como creado", async () => {
    // Es HU-07.CA-20: el aviso entró mientras se procesaban las anteriores, y
    // la operación lo vio con el candado puesto.
    const { cliente } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
      registro: { data: [{ resultado: "ya-aviso", no_reportado_id: null }] },
    });
    const r = await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    expect(r.organizaciones[0]).toMatchObject({ creados: 0, yaAvisaron: 1 });
  });
});

describe("recuperación tras una caída: es una ausencia, y se mide", () => {
  it("P8 tras una caída larga, la primera ejecución reporta con los minutos acumulados", async () => {
    // Escenario «caída durante el vencimiento», con SU PROPIA CIFRA: el
    // requisito dice **150 minutos de retraso**, no 120.
    // 15:30 UTC = 10:30 en America/Panama, y el inicio comprometido son las
    // 08:00 locales: 150 minutos. **Los minutos se cuentan desde el inicio
    // comprometido, no desde el vencimiento del margen** — el margen decide
    // SI se reporta, no desde cuándo se cuenta.
    // *Este caso se escribió declarando 120, razonando desde el vencimiento en
    // vez de leer el escenario, y el código dio 150. El código tenía razón y la
    // declaración no: medido el 01/12/2026.*
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    const r = await ejecutar(cliente, new Date("2026-12-01T15:30:00.000Z"), { reloj: relojDePrueba() });

    expect(r.organizaciones[0]).toMatchObject({ estado: "procesada", creados: 1 });
    // Lo que PRUEBA la recuperación: los minutos que se mandaron a la base son
    // los acumulados desde el INICIO COMPROMETIDO —10:30 menos 08:00, 150—, no
    // los del último intervalo. Decía «desde el vencimiento», que daría 120 y
    // contradecía la regla y la aserción de abajo (hallazgo 13 —MEDIO— de la
    // ronda 1 de Thibaut sobre el tramo 8).
    const registro = pedidas.find((p) => p.nombre === "registrar_no_reportado");
    expect(registro?.argumentos.retraso).toBe(150);
    expect(registro?.argumentos.dia).toBe("2026-12-01");
  });

  it("P14 lo de ayer no se recupera: el día es el de hoy en la zona del cliente", async () => {
    // Escenario «lo de ayer no se recupera». El día nunca se pregunta por
    // ayer: sale de `diaDeLaAsignacion(asignacion, ahora)`.
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [filaDeAsignacion(ASIG_1)] } },
    });
    await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });

    const registro = pedidas.find((p) => p.nombre === "registrar_no_reportado");
    expect(registro?.argumentos.dia).toBe("2026-12-01");
    expect(registro?.argumentos.dia).not.toBe("2026-11-30");
  });

  it("P9 el rango de los movimientos sale de la zona del CLIENTE, no de la organización", async () => {
    // Dos asignaciones de la misma organización, en zonas que a las 03:30 UTC
    // están en días distintos: Panamá (UTC−5) sigue en el 30/11 y Tokio
    // (UTC+9) ya está en el 01/12. El rango tiene que cubrir los dos.
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: {
        [ORG_A]: {
          data: [filaDeAsignacion(ASIG_1, "America/Panama"), filaDeAsignacion(ASIG_2, "Asia/Tokyo")],
        },
      },
    });
    await ejecutar(cliente, new Date("2026-12-01T03:30:00.000Z"), { reloj: relojDePrueba() });

    const movimientos = pedidas.find((p) => p.nombre === "movimientos_de_la_organizacion");
    expect(movimientos?.argumentos.desde).toBe("2026-11-30");
    expect(movimientos?.argumentos.hasta).toBe("2026-12-01");
  });
});

describe("rangoDeDias: del día más temprano al más tardío", () => {
  const base = {
    id: ASIG_1,
    clienteId: CLIENTE_1,
    aliasDelCliente: "Cliente A",
    inicio: "2026-11-01",
    fin: null,
    horaInicio: "08:00:00",
    horaFin: "17:00:00",
    diasLaborables: [1, 2, 3, 4, 5],
  };

  it("P15 con una sola asignación los dos extremos son el mismo día", () => {
    const r = rangoDeDias([{ ...base, zonaHorariaDelCliente: "America/Panama" }], MARTES_1405_UTC);
    expect(r).toEqual({ desde: "2026-12-01", hasta: "2026-12-01" });
  });

  it("P16 con dos zonas en días distintos, el rango cubre los dos", () => {
    const r = rangoDeDias(
      [
        { ...base, zonaHorariaDelCliente: "America/Panama" },
        { ...base, id: ASIG_2, zonaHorariaDelCliente: "Asia/Tokyo" },
      ],
      new Date("2026-12-01T03:30:00.000Z"),
    );
    expect(r).toEqual({ desde: "2026-11-30", hasta: "2026-12-01" });
  });

  it("N4 sin asignaciones no hay rango, y eso NO es un error", () => {
    expect(rangoDeDias([], MARTES_1405_UTC)).toBeNull();
  });

  it("N5 una zona que el entorno no conoce se SALTA, no detiene el rango", () => {
    // ⚠️ Este caso decía «se detiene», y medía el comportamiento de la primera
    // versión. Se cambió a propósito el 01/12/2026: detenerse aquí ponía el
    // radio en la organización entera, cuando el de `diaDeLaAsignacion` es la
    // asignación que lo trae. La que no se puede leer **no se perdona**: el
    // bucle que clasifica la cuenta como fallo (P19 y P20).
    expect(rangoDeDias([{ ...base, zonaHorariaDelCliente: "Marte/Olympus" }], MARTES_1405_UTC))
      .toBeNull();
    // Con una legible al lado, el rango sale de la legible.
    expect(rangoDeDias(
      [
        { ...base, zonaHorariaDelCliente: "Marte/Olympus" },
        { ...base, id: ASIG_2, zonaHorariaDelCliente: "America/Panama" },
      ],
      MARTES_1405_UTC,
    )).toEqual({ desde: "2026-12-01", hasta: "2026-12-01" });
  });
});

describe("la fecha imposible: dónde se detiene de verdad (control del límite declarado)", () => {
  it("N6 MEDIDO: la regla detiene una fecha imposible que la capa de lectura dejó pasar", () => {
    // Esto es el control de lo que `separacion-sistema.test.ts` declara en su
    // caso N24. Allí se mide que la capa de lectura NO la rechaza —comprueba
    // la forma, no el calendario—; aquí se mide que la REGLA sí, que es lo que
    // hace del límite un límite y no un hueco. Sin este caso, N24 sería una
    // afirmación sobre otra pieza sin comprobar — la familia de falla que el
    // tramo 4 pagó con `signOut`.
    expect(() => clasificarAsignacion(
      {
        id: ASIG_1,
        clienteId: CLIENTE_1,
        aliasDelCliente: "Cliente A",
        zonaHorariaDelCliente: "America/Panama",
        inicio: "2026-11-01",
        fin: "2026-13-45",
        horaInicio: "08:00:00",
        horaFin: "17:00:00",
        diasLaborables: [1, 2, 3, 4, 5],
      },
      [],
      [],
      30,
      MARTES_1405_UTC,
    )).toThrow();
  });
});

describe("leerConfiguracionDelSistema: la regla INVERSA a la de las personas", () => {
  const bueno = {
    [VARIABLES_DEL_SISTEMA.url]: "https://proyecto.supabase.co",
    [VARIABLES_DEL_SISTEMA.claveDelSistema]: "sb_secret_" + "x".repeat(40),
    [VARIABLES_DEL_SISTEMA.credencialDelDisparador]: "s".repeat(40),
  };

  it("P17 con las tres variables bien puestas devuelve las tres", () => {
    expect(leerConfiguracionDelSistema(bueno)).toEqual({
      url: bueno[VARIABLES_DEL_SISTEMA.url],
      claveDelSistema: bueno[VARIABLES_DEL_SISTEMA.claveDelSistema],
      secretoDeLaEjecucion: bueno[VARIABLES_DEL_SISTEMA.credencialDelDisparador],
    });
  });

  it("N7 una clave que no es la del sistema se rechaza, y se dice qué se esperaba", () => {
    // Es la regla inversa de HU-01.3: aquí la PÚBLICA es la equivocada.
    expect(() => leerConfiguracionDelSistema({
      ...bueno,
      [VARIABLES_DEL_SISTEMA.claveDelSistema]: "sb_publishable_" + "x".repeat(40),
    })).toThrow(/credencial del sistema/i);
  });

  it("N8 un secreto más corto que el mínimo no arranca la ruta", () => {
    expect(() => leerConfiguracionDelSistema({
      ...bueno,
      [VARIABLES_DEL_SISTEMA.credencialDelDisparador]: "corto",
    })).toThrow(/mínimo/i);
  });

  it("N9 falta una variable, o la dirección no se puede leer: se nombra la variable", () => {
    for (const nombre of Object.values(VARIABLES_DEL_SISTEMA)) {
      expect(() => leerConfiguracionDelSistema({ ...bueno, [nombre]: "" })).toThrow(nombre);
    }
    expect(() => leerConfiguracionDelSistema({ ...bueno, [VARIABLES_DEL_SISTEMA.url]: "no-es-url" }))
      .toThrow(/dirección/i);
  });

  it("N10 el mensaje NUNCA lleva el valor del secreto ni el de la clave", () => {
    const secreto = "s".repeat(40);
    try {
      leerConfiguracionDelSistema({ ...bueno, [VARIABLES_DEL_SISTEMA.url]: "no-es-url" });
      throw new Error("tenía que haberse detenido");
    } catch (e) {
      expect((e as Error).message).not.toContain(secreto);
      expect((e as Error).message).not.toContain(bueno[VARIABLES_DEL_SISTEMA.claveDelSistema]);
    }
  });
});

describe("la caducidad del turno es una decisión declarada, no un número suelto", () => {
  it("P18 son tres pasos de la rejilla, y se usa si no se dice otra cosa", async () => {
    expect(CADUCIDAD_DEL_TURNO_EN_MINUTOS).toBe(15);
    const { cliente, pedidas } = clienteGuiado({
      organizaciones: { data: filasDeOrganizacion(ORG_A, "America/Panama", 30, 5) },
      asignaciones: { [ORG_A]: { data: [] } },
    });
    await ejecutar(cliente, MARTES_1405_UTC, { reloj: relojDePrueba() });
    const turno = pedidas.find((p) => p.nombre === "tomar_turno_de_la_organizacion");
    expect(turno?.argumentos.caducidad_minutos).toBe(CADUCIDAD_DEL_TURNO_EN_MINUTOS);
  });
});
