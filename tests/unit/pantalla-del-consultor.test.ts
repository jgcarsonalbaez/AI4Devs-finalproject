// HU-06.4 · La pantalla del consultor: lo que lee, lo que muestra y lo que
// responde al toque. Sin base, con cliente falso y el instante como parámetro.
// Origen: openspec/specs/aviso-inicio/spec.md, requisito «Pantalla del
// consultor» (HU-06.CA-1, CA-2, CA-9, CA-11, CA-12, CA-14, CA-15; D-31, D-62)
// y «Registrar el aviso» (D-143, D-146).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// Que las lecturas funcionen por la API, con la sesión de un consultor, lo
// prueba tests/integration/separacion.test.ts: aquí el cliente es falso.
import { describe, expect, it } from "vitest";

import { avisar, leerLaPantalla } from "@/lib/aviso/avisar";
import { NO_REGISTRADO, horaEnZona, vistaDelConsultor } from "@/lib/aviso/pantalla";
import type { Asignacion, AvisoDelDia } from "@/lib/aviso/regla";
import {
  asignacionesDelConsultor, avisosDelConsultor, margenVigente, type Identidad,
} from "@/lib/datos/separacion";

const ORG = "11111111-1111-4111-8111-111111111111";
const YO = "44444444-4444-4444-8444-444444444444";
const A1 = "aaaaaaaa-1111-4111-8111-111111111111";
const A2 = "aaaaaaaa-2222-4222-8222-222222222222";
const yo: Identidad = { usuarioId: YO, organizacionId: ORG };

// Miércoles 02/12/2026, 08:05 en Panamá (UTC−5).
const AHORA = new Date("2026-12-02T13:05:00Z");

function asignacion(extra: Partial<Asignacion> = {}): Asignacion {
  return {
    id: A1, clienteId: "cccccccc-1111-4111-8111-111111111111", aliasDelCliente: "Cliente A",
    zonaHorariaDelCliente: "America/Panama", inicio: "2026-01-01", fin: null,
    horaInicio: "08:00", horaFin: "17:00", diasLaborables: [1, 2, 3, 4, 5], ...extra,
  };
}

/** La misma asignación, como la entrega la API. */
function fila(a: Asignacion = asignacion()) {
  return {
    id: a.id, cliente_id: a.clienteId, inicio: a.inicio, fin: a.fin,
    hora_inicio: `${a.horaInicio}:00`, hora_fin: `${a.horaFin}:00`,
    dias_laborables: a.diasLaborables,
    cliente: { alias: a.aliasDelCliente, zona_horaria: a.zonaHorariaDelCliente },
  };
}

type R = { data: unknown; error: { message: string; code?: string } | null };

/** Anota cada consulta y cada operación, y responde lo que se le diga. */
function falso(op: {
  asignaciones?: R; avisos?: (dia: string) => R; margen?: R; registro?: R;
} = {}) {
  const consultas: { tabla: string; columnas: string; filtros: [string, string][] }[] = [];
  const operaciones: { nombre: string; argumentos: Record<string, unknown> }[] = [];
  const cliente = {
    from(tabla: string) {
      return {
        select(columnas = "*") {
          const c = { tabla, columnas, filtros: [] as [string, string][] };
          consultas.push(c);
          const q = {
            eq(columna: string, valor: string) { c.filtros.push([columna, valor]); return q; },
            then<T>(f: (v: R) => T): PromiseLike<T> {
              const dia = c.filtros.find(([k]) => k === "aviso_inicio.fecha")?.[1];
              const r = dia === undefined
                ? op.asignaciones ?? { data: [fila()], error: null }
                : op.avisos?.(dia) ?? { data: [], error: null };
              return Promise.resolve(r).then(f);
            },
          };
          return q;
        },
      };
    },
    rpc(nombre: string, argumentos: Record<string, unknown>): PromiseLike<R> {
      operaciones.push({ nombre, argumentos });
      return Promise.resolve(nombre === "margen_vigente"
        ? op.margen ?? { data: 60, error: null }
        : op.registro ?? {
          data: [{
            aviso_id: "dddddddd-1111-4111-8111-111111111111", aviso_fecha: "2026-12-02",
            aviso_recibido_en: "2026-12-02T13:05:00.000001+00:00",
            aviso_minutos_retraso: null, ya_existia: false,
          }], error: null,
        });
    },
  };
  return { cliente, consultas, operaciones };
}

describe("lo que lee el consultor", () => {
  it("P1 sus asignaciones, filtradas por organización y por él, con el alias y la zona de su cliente", async () => {
    const { cliente, consultas } = falso();
    expect(await asignacionesDelConsultor(cliente, yo)).toEqual([
      { ...asignacion(), horaInicio: "08:00:00", horaFin: "17:00:00" },
    ]);
    expect(consultas[0].tabla).toBe("asignacion");
    expect(consultas[0].filtros).toEqual([["organizacion_id", ORG], ["consultor_id", YO]]);
  });

  it("N1 un error de la base no se lee como «sin asignaciones»", async () => {
    const { cliente } = falso({ asignaciones: { data: null, error: { message: "motor" } } });
    await expect(asignacionesDelConsultor(cliente, yo)).rejects.toThrow(/No se pudieron leer tus asignaciones/);
  });

  it("N2 una fila sin la zona de su cliente se detiene: no se repara", async () => {
    const { cliente } = falso({ asignaciones: { data: [{ ...fila(), cliente: null }], error: null } });
    await expect(asignacionesDelConsultor(cliente, yo)).rejects.toThrow(/no se puede leer/);
  });

  it("N3 una lista en el tope de la API se detiene, porque puede venir cortada; una menos pasa", async () => {
    const llena = Array.from({ length: 1000 }, () => fila());
    await expect(asignacionesDelConsultor(falso({ asignaciones: { data: llena, error: null } }).cliente, yo))
      .rejects.toThrow(/cortada/);
    await expect(asignacionesDelConsultor(
      falso({ asignaciones: { data: llena.slice(1), error: null } }).cliente, yo)).resolves.toHaveLength(999);
  });

  it("P2 sus avisos, un día por consulta y sin repetir días", async () => {
    const { cliente, consultas } = falso({
      avisos: (dia) => ({
        data: [
          { id: A1, aviso_inicio: dia === "2026-12-02" ? [{ fecha: dia, recibido_en: "2026-12-02T13:01:00+00:00" }] : [] },
          { id: A2, aviso_inicio: [] },
        ],
        error: null,
      }),
    });
    expect(await avisosDelConsultor(cliente, yo, ["2026-12-02", "2026-12-01", "2026-12-02"])).toEqual([
      { asignacionId: A1, fecha: "2026-12-02", recibidoEn: new Date("2026-12-02T13:01:00Z") },
    ]);
    expect(consultas.map((c) => c.filtros)).toEqual([
      [["organizacion_id", ORG], ["consultor_id", YO], ["aviso_inicio.fecha", "2026-12-02"]],
      [["organizacion_id", ORG], ["consultor_id", YO], ["aviso_inicio.fecha", "2026-12-01"]],
    ]);
  });

  it("N4 un error al leer los avisos no se lee como «sin aviso», ni una hora ilegible como hora", async () => {
    await expect(avisosDelConsultor(
      falso({ avisos: () => ({ data: null, error: { message: "motor" } }) }).cliente, yo, ["2026-12-02"]))
      .rejects.toThrow(/No se pudieron leer tus avisos/);
    await expect(avisosDelConsultor(falso({
      avisos: () => ({ data: [{ id: A1, aviso_inicio: [{ fecha: "2026-12-02", recibido_en: "ayer" }] }], error: null }),
    }).cliente, yo, ["2026-12-02"])).rejects.toThrow(/no se puede leer/);
  });

  it("P3 el margen se pide con el instante recibido, no con otro", async () => {
    const { cliente, operaciones } = falso({ margen: { data: 45, error: null } });
    expect(await margenVigente(cliente, AHORA)).toBe(45);
    expect(operaciones).toEqual([{ nombre: "margen_vigente", argumentos: { recibido: AHORA.toISOString() } }]);
  });

  it("N5 sin margen, con uno que no es un entero positivo o con un instante ilegible, se detiene", async () => {
    for (const data of [null, 0, -1, 1.5, "60"]) {
      await expect(margenVigente(falso({ margen: { data, error: null } }).cliente, AHORA))
        .rejects.toThrow(/margen/);
    }
    await expect(margenVigente(falso({ margen: { data: null, error: { message: "motor" } } }).cliente, AHORA))
      .rejects.toThrow(/No se pudo leer el margen/);
    const { cliente, operaciones } = falso();
    await expect(margenVigente(cliente, new Date("x"))).rejects.toThrow(/instante/);
    expect(operaciones).toEqual([]);
  });
});

describe("lo que muestra al abrir", () => {
  it("P4 con asignación pendiente: el botón, el cliente y el día de la asignación", () => {
    expect(vistaDelConsultor([asignacion()], [], AHORA)).toEqual({
      tipo: "boton", asignacionId: A1, dia: "2026-12-02", cliente: "Cliente A",
    });
  });

  it("P5 tras avisar: la confirmación con la hora del aviso en la zona del cliente", () => {
    const aviso: AvisoDelDia = { asignacionId: A1, fecha: "2026-12-02", recibidoEn: new Date("2026-12-02T13:01:59Z") };
    expect(vistaDelConsultor([asignacion()], [aviso], AHORA)).toEqual({
      tipo: "confirmacion", hora: "08:01", cliente: "Cliente A",
    });
    // Con el cliente en otra zona, la misma hora de recibido se lee en ESA zona.
    expect(vistaDelConsultor([asignacion({ zonaHorariaDelCliente: "America/Santiago" })], [aviso], AHORA))
      .toEqual({ tipo: "confirmacion", hora: "10:01", cliente: "Cliente A" });
  });

  it("P6 la medianoche del cliente se escribe 00:00, no 24:00", () => {
    expect(horaEnZona(new Date("2026-12-02T05:00:00Z"), "America/Panama")).toBe("00:00");
  });

  it("N6 una hora o una zona que no se entienden se detienen", () => {
    expect(() => horaEnZona(new Date("x"), "America/Panama")).toThrow(/instante/);
    expect(() => horaEnZona(AHORA, "Panamá/Centro")).toThrow(/zona/);
  });

  it("N7 sin asignación pendiente: el motivo, y ningún botón ni hora", () => {
    const motivo = (as: Asignacion[], ahora = AHORA) => vistaDelConsultor(as, [], ahora);
    expect(motivo([])).toEqual({ tipo: "motivo", texto: "No tienes ninguna asignación." });
    expect(motivo([asignacion({ diasLaborables: [1] })]))
      .toEqual({ tipo: "motivo", texto: "Hoy no es día laborable de tu asignación con Cliente A." });
    expect(motivo([asignacion({ inicio: "2027-01-01" })]))
      .toEqual({ tipo: "motivo", texto: "Tu asignación con Cliente A todavía no empieza." });
    expect(motivo([asignacion({ fin: "2026-11-30" })]))
      .toEqual({ tipo: "motivo", texto: "Tu asignación con Cliente A ya terminó." });
    expect(motivo([asignacion()], new Date("2026-12-02T23:00:00Z")))
      .toEqual({ tipo: "motivo", texto: "El horario de hoy con Cliente A ya terminó." });
  });

  it("N8 reportado hoy o no, la pantalla no lo sabe: no consulta los no reportados", async () => {
    const { cliente, consultas, operaciones } = falso();
    // 15:00 en Panamá: el margen venció hace horas y sigue pendiente.
    const vista = await leerLaPantalla(cliente, yo, new Date("2026-12-02T20:00:00Z"));
    expect(vista).toMatchObject({ tipo: "boton" });
    expect(JSON.stringify([consultas, operaciones])).not.toMatch(/no_reportado/);
  });
});

describe("lo que responde al toque", () => {
  const peticion = { asignacionId: A1, dia: "2026-12-02" };

  it("P7 registra con UN instante: el mismo va al margen y al registro, y confirma con la hora de la base", async () => {
    const { cliente, operaciones } = falso();
    expect(await avisar(cliente, yo, peticion, AHORA)).toEqual({
      tipo: "confirmacion", hora: "08:05", cliente: "Cliente A",
    });
    const margen = operaciones.find((o) => o.nombre === "margen_vigente");
    const registro = operaciones.find((o) => o.nombre === "registrar_aviso_inicio");
    expect(margen?.argumentos.recibido).toBe(AHORA.toISOString());
    expect(registro?.argumentos).toEqual({
      asignacion: A1, dia: "2026-12-02", recibido: AHORA.toISOString(), retraso: null,
      inicio: "2026-12-02T13:00:00.000Z",
    });
  });

  it("P8 el margen que llega es el que clasifica: con 4 minutos, llegar a los 5 es tarde", async () => {
    const { cliente, operaciones } = falso({ margen: { data: 4, error: null } });
    await avisar(cliente, yo, peticion, AHORA);
    expect(operaciones.find((o) => o.nombre === "registrar_aviso_inicio")?.argumentos.retraso).toBe(5);
  });

  it("P9 un reintento que nombra un día pasado con su aviso hecho devuelve ESE aviso, sin registrar", async () => {
    const { cliente, operaciones } = falso({
      avisos: (dia) => ({
        data: [{ id: A1, aviso_inicio: dia === "2026-12-01" ? [{ fecha: dia, recibido_en: "2026-12-01T13:02:00+00:00" }] : [] }],
        error: null,
      }),
    });
    expect(await avisar(cliente, yo, { asignacionId: A1, dia: "2026-12-01" }, AHORA))
      .toEqual({ tipo: "confirmacion", hora: "08:02", cliente: "Cliente A" });
    expect(operaciones.map((o) => o.nombre)).not.toContain("registrar_aviso_inicio");
  });

  it("N9 la pantalla vieja, la ajena, la que no toca y la que no admite aviso: se dice, y no se registra", async () => {
    const otra = asignacion({ id: A2, aliasDelCliente: "Cliente B", horaInicio: "09:00" });
    const casos: [Parameters<typeof falso>[0], { asignacionId: string; dia: string }, RegExp][] = [
      [{}, { asignacionId: A1, dia: "2026-12-01" }, /quedó vieja/],
      [{}, { asignacionId: A2, dia: "2026-12-02" }, /No encontramos lo que buscas/],
      [{ asignaciones: { data: [fila(), fila(otra)], error: null } }, { asignacionId: A2, dia: "2026-12-02" }, /toca la asignación de Cliente A/],
      [{ asignaciones: { data: [fila(asignacion({ diasLaborables: [1] }))], error: null } }, peticion, /no es día laborable/],
      [{ asignaciones: { data: [fila(asignacion({ diasLaborables: [1] })), fila(otra)], error: null } }, peticion, /no es día laborable.*toca la asignación de Cliente B/],
    ];
    for (const [op, pedida, texto] of casos) {
      const { cliente, operaciones } = falso(op);
      const r = await avisar(cliente, yo, pedida, AHORA);
      expect(r).toMatchObject({ tipo: "informacion", texto: expect.stringMatching(texto) });
      expect(operaciones.map((o) => o.nombre)).not.toContain("registrar_aviso_inicio");
    }
  });

  it("N10 el rechazo CT001 se dice como no registrado, sin nombrar ningún reporte", async () => {
    const { cliente } = falso({ registro: { data: null, error: { message: "motor", code: "CT001" } } });
    const r = await avisar(cliente, yo, peticion, AHORA);
    expect(r).toEqual(NO_REGISTRADO);
    expect(JSON.stringify(r)).not.toMatch(/report/i);
  });

  it("N11 si el registro falla, si no hay margen o si el día no se entiende, lanza y no confirma nada", async () => {
    await expect(avisar(falso({ registro: { data: null, error: { message: "motor", code: "57014" } } }).cliente,
                        yo, peticion, AHORA)).rejects.toThrow(/No se pudo registrar el aviso/);
    const sinMargen = falso({ margen: { data: null, error: { message: "motor" } } });
    await expect(avisar(sinMargen.cliente, yo, peticion, AHORA)).rejects.toThrow(/margen/);
    expect(sinMargen.operaciones.map((o) => o.nombre)).not.toContain("registrar_aviso_inicio");
    const diaMalo = falso();
    await expect(avisar(diaMalo.cliente, yo, { asignacionId: A1, dia: "2026-02-30" }, AHORA)).rejects.toThrow();
    expect(diaMalo.consultas).toEqual([]);
  });
});
