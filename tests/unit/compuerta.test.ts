// HU-02.2 · LA COMPUERTA, no la decisión: cuándo lee los roles de la base y
// cuándo no. La decisión entera se prueba en tests/unit/autorizacion.test.ts,
// que no toca Next ni la base.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el código»
// (D-67), «Cerrar la sesión» y «Sesión vigente».
//
// POR QUÉ EXISTE, y es el hallazgo 4 de la corrida 2 de la ronda 1 del tramo 6:
// `exigirPermiso` leía los roles SIEMPRE. Cerrar la sesión es una operación de
// «cualquiera» rol, así que esa lectura no cambiaba ninguna respuesta — pero
// `misRoles` lanza cuando la base falla, y entonces el botón de cerrar devolvía
// un error antes de llegar al cierre: la sesión seguía abierta justo cuando la
// base no responde, contra «El sistema DEBE permitir a la persona cerrar su
// sesión». Y tests/unit/cierre-accion.test.ts no lo veía, porque ahí la
// compuerta está doblada entera.
//
// POR QUÉ EN SU PROPIO ARCHIVO: aquí se sustituyen `next/navigation`, la
// petición, la sesión y `misRoles`, y esas sustituciones valen para todo el
// archivo. Mezclarlas con autorizacion.test.ts —que importa el módulo de
// permisos de verdad, entero— las convertiría en dobles para pruebas que no los
// piden.
import { beforeEach, describe, expect, it, vi } from "vitest";

const IDENTIDAD = { usuarioId: "44444444-4444-4444-8444-444444444444",
                    organizacionId: "11111111-1111-4111-8111-111111111111" };

const sesion = vi.fn();
const cliente = vi.fn();
const roles = vi.fn();
const desvio = vi.fn((ruta: string) => { throw new Error(`DESVIADA:${ruta}`); });
const noExiste = vi.fn(() => { throw new Error("NO_EXISTE"); });

vi.mock("next/navigation", () => ({
  redirect: (ruta: string) => desvio(ruta),
  notFound: () => noExiste(),
}));
vi.mock("@/lib/sesion/pagina", () => ({ exigirSesion: (...a: unknown[]) => sesion(...a) }));
vi.mock("@/lib/sesion/peticion", () => ({ clienteDeLaPeticion: (...a: unknown[]) => cliente(...a) }));
// Solo se sustituye `misRoles`: el resto del módulo —la decisión, el catálogo,
// `necesitaRoles`— se conserva de verdad. Sustituirlo entero dejaría la
// decisión indefinida en silencio, que es el defecto que esta prueba vigila en
// otra parte.
vi.mock("@/lib/autorizacion/permisos", async (real) => ({
  ...(await real<typeof import("@/lib/autorizacion/permisos")>()),
  misRoles: (...a: unknown[]) => roles(...a),
}));

const { exigirPermiso } = await import("@/lib/autorizacion/exigir");

beforeEach(() => {
  sesion.mockReset();
  cliente.mockReset();
  roles.mockReset();
  desvio.mockClear();
  noExiste.mockClear();
  sesion.mockResolvedValue(IDENTIDAD);
  cliente.mockResolvedValue({});
  roles.mockResolvedValue(["consultor"]);
});

describe("los roles se leen solo si la decisión los necesita", () => {
  it("N1 cerrar la sesión NO lee los roles: es de cualquiera rol", async () => {
    await expect(exigirPermiso("cerrar la sesión")).resolves.toEqual({ ...IDENTIDAD, roles: null });
    expect(roles).not.toHaveBeenCalled();
  });

  it("N2 y si la base falla al leer los roles, cerrar la sesión SIGUE pudiéndose", async () => {
    // El fallo observable del hallazgo: antes, esta llamada lanzaba el error de
    // `misRoles` y la persona se quedaba con la sesión abierta.
    roles.mockRejectedValue(new Error("No se pudieron leer tus permisos. Inténtalo de nuevo en unos minutos."));
    await expect(exigirPermiso("cerrar la sesión")).resolves.toEqual({ ...IDENTIDAD, roles: null });
  });

  it("P1 control de N1 y N2: una operación CON regla de rol sí los lee, y los devuelve", async () => {
    // Sin este caso, un `necesitaRoles` que dijera siempre «no» pasaría N1 y N2
    // y dejaría la compuerta decidiendo por rol sin saber los roles.
    await expect(exigirPermiso("registrar el aviso", "propio"))
      .resolves.toEqual({ ...IDENTIDAD, roles: ["consultor"] });
    expect(roles).toHaveBeenCalledTimes(1);
    expect(roles).toHaveBeenCalledWith({}, IDENTIDAD);
  });

  it("P2 «no leídos» y «ninguno» no se confunden: la compuerta devuelve null, no una lista vacía", async () => {
    // Una lista vacía diría «no tiene ningún rol» con la misma cara que un dato
    // de verdad, y quien la reutilizara negaría permisos por una lectura que
    // nunca se hizo.
    const paso = await exigirPermiso("ver el inicio");
    expect(paso?.roles).toBeNull();
    expect(paso?.roles).not.toEqual([]);
  });

  it("N3 la operación que se decide sola no toca la sesión ni la base", async () => {
    await expect(exigirPermiso("ver la raíz")).resolves.toBeNull();
    expect(sesion).not.toHaveBeenCalled();
    expect(cliente).not.toHaveBeenCalled();
    expect(roles).not.toHaveBeenCalled();
  });

  it("N4 sin el rol que la operación pide, se corta con falta de permiso y no se desvía", async () => {
    roles.mockResolvedValue(["supervisor"]);
    await expect(exigirPermiso("registrar el aviso", "propio")).rejects.toThrow(/permiso/i);
    expect(desvio).not.toHaveBeenCalled();
    expect(noExiste).not.toHaveBeenCalled();
  });

  it("N5 un dato que no puede ver responde como inexistente, no como falta de permiso (D-67)", async () => {
    roles.mockResolvedValue(["consultor"]);
    await expect(exigirPermiso("registrar el aviso", "ajeno")).rejects.toThrow("NO_EXISTE");
    expect(noExiste).toHaveBeenCalled();
  });
});
