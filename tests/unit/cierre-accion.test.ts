// HU-01.3 · La DECISIÓN de `accionDeCerrar`: a la pantalla de entrada se va
// solo si el cierre se logró.
// Origen: openspec/specs/acceso/spec.md, requisito «Cerrar la sesión»,
// escenario «el cierre falla y la sesión sigue abierta».
//
// POR QUÉ EN SU PROPIO ARCHIVO. Aquí se sustituyen cuatro módulos
// (`next/headers`, `next/navigation`, la petición y la regla de la sesión).
// Esas sustituciones valen para todo el archivo, así que mezclarlas con
// tests/unit/entrada.test.ts —que importa esos mismos módulos de verdad— las
// convertiría en dobles para pruebas que no los piden.
//
// POR QUÉ EXISTE, y es un hallazgo de la revisión interna del tramo 5: el
// defecto corregido estaba en ESTA función —desviaba a la entrada en los tres
// casos, también cuando el cierre falló— y las pruebas que lo respaldaban
// (P10, N10, N11 de entrada.test.ts) ejercitan `textoDelCierre`, que es una
// tabla de correspondencias. Con ellas en verde, reponer el `redirect` sin
// condición deja el escenario roto otra vez. `grep accionDeCerrar tests/` no
// devolvía nada.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { NO_SE_CERRO, ORIGEN_RECHAZADO } from "@/lib/sesion/reglas";
import { RUTA_DE_ENTRADA } from "@/lib/sesion/desvio";

/** Marca con la que se reconoce que se desvió, sin arrastrar el error de Next. */
const DESVIADA = "DESVIADA";

// LOS DOS VALORES SON DISTINTOS A PROPÓSITO. Con la misma cadena en los dos, la
// prueba es ciega por construcción a que alguien intercambie los argumentos de
// `cerrar`: el revisor del paso 7 lo demostró cambiando la llamada real a
// `cerrar(cliente, direccionPublica, origen)` y el conjunto siguió 156/156 en
// verde. Un intercambio así deja inoperante la comprobación de origen del
// cierre —«Peticiones que vienen de otro sitio»— sin que nada se ponga rojo.
const ORIGEN = "https://ct.example.com";
const DIRECCION_PUBLICA = "https://publica.example.com";

const cerrar = vi.fn();
const compuerta = vi.fn();
const desvio = vi.fn((ruta: string) => {
  throw new Error(`${DESVIADA}:${ruta}`);
});

vi.mock("next/headers", () => ({
  // `Headers` no distingue mayúsculas en el nombre; un `Map` sí. Se dobla con
  // `Headers` para que el doble se parezca a lo real.
  headers: async () => new Headers({ origin: ORIGEN }),
}));
vi.mock("next/navigation", () => ({ redirect: (ruta: string) => desvio(ruta) }));
vi.mock("@/lib/sesion/peticion", () => ({
  clienteDeLaPeticion: async () => ({}),
  configuracionDelServidor: () => ({ direccionPublica: DIRECCION_PUBLICA }),
}));
// Solo se sustituye `cerrar`: el resto del módulo se conserva, porque
// `acciones.ts` también importa `entrar` y sustituir el módulo entero la dejaba
// indefinida en silencio dentro de este archivo.
vi.mock("@/lib/sesion/vigente", async (real) => ({
  ...(await real<typeof import("@/lib/sesion/vigente")>()),
  cerrar: (...a: unknown[]) => cerrar(...a),
}));
// Desde HU-02.2 la acción pasa primero por la compuerta de autorización, que
// lee la sesión y los roles. Aquí se dobla: lo que esa compuerta decide se
// prueba entero en tests/unit/autorizacion.test.ts, y que ESTA acción la llame
// lo comprueba el recorrido del código de esa misma prueba (caso N11). Lo que
// se prueba aquí con el doble es el ORDEN: la compuerta antes del cierre.
vi.mock("@/lib/autorizacion/exigir", () => ({
  exigirPermiso: (...a: unknown[]) => compuerta(...a),
  ErrorSinPermiso: class extends Error {},
}));

const { accionDeCerrar } = await import("@/app/entrar/acciones");

beforeEach(() => {
  cerrar.mockReset();
  desvio.mockClear();
  compuerta.mockReset();
  compuerta.mockResolvedValue({ usuarioId: "u", organizacionId: "o", roles: ["consultor"] });
});

describe("a la entrada se va solo si el cierre se logró", () => {
  it("P1 el cierre que se logró desvía a la pantalla de entrada", async () => {
    cerrar.mockResolvedValue({ estado: "cerrada" });
    await expect(accionDeCerrar()).rejects.toThrow(`${DESVIADA}:${RUTA_DE_ENTRADA}`);
    expect(desvio).toHaveBeenCalledWith(RUTA_DE_ENTRADA);
  });

  it("P2 el origen y la dirección pública llegan a la regla en ese orden, sin intercambiarse", async () => {
    // El cableado, no la decisión: si se intercambian, `cerrar` compara el
    // origen contra sí mismo y la comprobación de origen deja de comprobar.
    cerrar.mockResolvedValue({ estado: "cerrada" });
    await expect(accionDeCerrar()).rejects.toThrow(DESVIADA);
    expect(cerrar).toHaveBeenCalledWith(expect.anything(), ORIGEN, DIRECCION_PUBLICA);
  });

  it("N1 el cierre que falló NO desvía: deja a la persona donde está, con el aviso", async () => {
    // Llevarla a la entrada con la sesión viva sería decirle que quedó
    // cerrada sin palabras, y además podría volver a /inicio sin escribir nada.
    cerrar.mockResolvedValue(NO_SE_CERRO);
    await expect(accionDeCerrar()).resolves.toEqual({ tono: "servicio", texto: NO_SE_CERRO.mensaje });
    expect(desvio).not.toHaveBeenCalled();
  });

  it("N2 el cierre que no viene del propio sitio tampoco desvía", async () => {
    cerrar.mockResolvedValue(ORIGEN_RECHAZADO);
    await expect(accionDeCerrar()).resolves.toEqual({ tono: "rechazo", texto: ORIGEN_RECHAZADO.mensaje });
    expect(desvio).not.toHaveBeenCalled();
  });
});

describe("la compuerta de autorización va ANTES del cierre (HU-02.2)", () => {
  it("P3 se pregunta por la operación con su nombre del catálogo, y antes de cerrar", async () => {
    cerrar.mockResolvedValue({ estado: "cerrada" });
    await expect(accionDeCerrar()).rejects.toThrow(DESVIADA);
    expect(compuerta).toHaveBeenCalledWith("cerrar la sesión");
    // El orden, no solo que las dos se llamaron: el número de invocación de
    // Vitest es creciente, así que la compuerta tiene que ser la menor.
    expect(compuerta.mock.invocationCallOrder[0]).toBeLessThan(cerrar.mock.invocationCallOrder[0]);
  });

  it("N3 si la compuerta corta, NO se intenta cerrar nada", async () => {
    // Es lo que «no deja ningún cambio» quiere decir en esta acción: se corta
    // antes de tocar la sesión, no después de tocarla y arrepentirse.
    compuerta.mockRejectedValue(new Error("CORTADA"));
    await expect(accionDeCerrar()).rejects.toThrow("CORTADA");
    expect(cerrar).not.toHaveBeenCalled();
    expect(desvio).not.toHaveBeenCalled();
  });
});
