// HU-06.4 · La acción del botón «Inicio de Actividades»: el instante, el origen,
// la compuerta y qué se dice cuando algo falla.
// Origen: openspec/specs/aviso-inicio/spec.md, «Pantalla del consultor»
// (HU-06.CA-10, CA-11) y «Registrar el aviso», punto 1; openspec/specs/acceso/spec.md,
// «Peticiones que vienen de otro sitio» y «Autorización en el código».
//
// En su propio archivo por la misma razón que cierre-accion.test.ts: aquí se
// sustituyen módulos enteros. Lo que decide `avisar` se prueba en
// pantalla-del-consultor.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NO_REGISTRADO } from "@/lib/aviso/pantalla";
import { ORIGEN_RECHAZADO } from "@/lib/sesion/reglas";

const PUBLICA = "https://ct.example.com";
const YO = { usuarioId: "u", organizacionId: "o", roles: ["consultor"] };
const CONFIRMADO = { tipo: "confirmacion", hora: "08:05", cliente: "Cliente A" };

let origen: string | null = PUBLICA;
const compuerta = vi.fn();
const avisar = vi.fn();
class SinPermiso extends Error {}
/** Lo que Next lanza para desviar: la acción no puede convertirlo en un mensaje. */
class Desvio extends Error {}

vi.mock("next/headers", () => ({
  headers: async () => new Headers(origen === null ? {} : { origin: origen }),
}));
vi.mock("next/navigation", () => ({
  unstable_rethrow: (e: unknown) => { if (e instanceof Desvio) throw e; },
}));
vi.mock("@/lib/sesion/peticion", () => ({
  clienteDeLaPeticion: async () => ({ soy: "cliente" }),
  configuracionDelServidor: () => ({ direccionPublica: PUBLICA }),
}));
vi.mock("@/lib/autorizacion/exigir", () => ({
  exigirPermiso: (...a: unknown[]) => compuerta(...a),
  ErrorSinPermiso: SinPermiso,
}));
vi.mock("@/lib/aviso/avisar", () => ({ avisar: (...a: unknown[]) => avisar(...a) }));

const { accionDeAvisar } = await import("@/app/(dentro)/inicio/acciones");

function formulario(extra: Record<string, string> = {}): FormData {
  const f = new FormData();
  for (const [k, v] of Object.entries({ asignacion: "a1", dia: "2026-12-02", ...extra })) f.set(k, v);
  return f;
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-02T13:05:00Z"));
  vi.spyOn(console, "error").mockImplementation(() => {});
  origen = PUBLICA;
  compuerta.mockReset().mockResolvedValue(YO);
  avisar.mockReset().mockResolvedValue(CONFIRMADO);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("la acción de avisar", () => {
  it("P1 pasa por la compuerta con su nombre del catálogo, y devuelve lo que decide `avisar`", async () => {
    await expect(accionDeAvisar(null, formulario())).resolves.toEqual(CONFIRMADO);
    expect(compuerta).toHaveBeenCalledWith("registrar el aviso", "propio");
    expect(avisar).toHaveBeenCalledWith({ soy: "cliente" }, YO, { asignacionId: "a1", dia: "2026-12-02" },
                                        new Date("2026-12-02T13:05:00Z"));
  });

  it("P2 el instante se toma al recibir la petición, antes de esperar nada", async () => {
    compuerta.mockImplementation(async () => {
      vi.setSystemTime(new Date("2026-12-02T13:09:00Z"));
      return YO;
    });
    await accionDeAvisar(null, formulario());
    expect(avisar.mock.calls[0][3]).toEqual(new Date("2026-12-02T13:05:00Z"));
  });

  it("N1 la hora, la persona o un proyecto en la petición se ignoran (HU-06.CA-10)", async () => {
    await accionDeAvisar(null, formulario({ hora: "07:00", usuario: "otro", proyecto: "x" }));
    expect(avisar.mock.calls[0][2]).toEqual({ asignacionId: "a1", dia: "2026-12-02" });
    expect(avisar.mock.calls[0][3]).toEqual(new Date("2026-12-02T13:05:00Z"));
  });

  it("N2 desde otro sitio, o sin origen, no se pregunta ni se registra nada", async () => {
    for (const o of ["https://otro.example.com", null]) {
      origen = o;
      await expect(accionDeAvisar(null, formulario()))
        .resolves.toEqual({ tipo: "informacion", texto: ORIGEN_RECHAZADO.mensaje });
    }
    expect(compuerta).not.toHaveBeenCalled();
    expect(avisar).not.toHaveBeenCalled();
  });

  it("N3 sin el permiso se dice en español, y no se registra nada", async () => {
    compuerta.mockRejectedValue(new SinPermiso("No tienes permiso para hacer esto."));
    await expect(accionDeAvisar(null, formulario()))
      .resolves.toEqual({ tipo: "informacion", texto: "No tienes permiso para hacer esto." });
    expect(avisar).not.toHaveBeenCalled();
  });

  it("N4 cualquier fallo dice que no quedó registrado; el mensaje interno no sale", async () => {
    avisar.mockRejectedValue(new Error("detalle del motor"));
    await expect(accionDeAvisar(null, formulario())).resolves.toEqual(NO_REGISTRADO);
    compuerta.mockRejectedValue(new Error("no se leyeron los roles"));
    await expect(accionDeAvisar(null, formulario())).resolves.toEqual(NO_REGISTRADO);
  });

  it("N5 el desvío a la entrada no se convierte en un mensaje: sigue su camino", async () => {
    compuerta.mockRejectedValue(new Desvio("a la entrada"));
    await expect(accionDeAvisar(null, formulario())).rejects.toThrow("a la entrada");
  });
});
