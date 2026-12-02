// HU-07.3 · La ruta que el disparador llama: los tres escenarios de
// «Protección de la ejecución recurrente» que se pueden medir sin la base.
// Origen: openspec/specs/no-reportados/spec.md, requisito «Protección de la
// ejecución recurrente» (punto E-6, puntos 1 a 4).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// ROJO PRIMERO (01/12/2026). Los cinco casos se vieron fallar contra la ruta
// sin escribir, y después se rompió cada control declarando qué caía:
//
//   M1 comparar con `===` en vez de `credencialValida` ...... N3
//      (es el agujero que importa: con el secreto sin poner y la llamada
//       también sin credencial, `===` da «sí» y la ruta queda abierta)
//   M2 responder 500 cuando falta la variable del secreto ... N4
//   M3 devolver el error del motor en el cuerpo ............. N5
//   M4 aceptar GET ......................................... N1
//
// LO QUE ESTA SUITE NO PRUEBA. Que el disparador programado del servicio de
// base de datos pueda de verdad llamar con un secreto de su almacén: eso es lo
// que la especificación dejó «por comprobar al construir», y se comprueba
// contra el servicio, no aquí. Ni el recorrido, que vive en
// tests/unit/orquestacion.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CABECERA_DE_LA_CREDENCIAL } from "@/lib/no-reportado/ejecucion";
import { VARIABLES_DEL_SISTEMA } from "@/lib/no-reportado/entorno-del-sistema";

const SECRETO = "s".repeat(40);
const ORG_A = "11111111-1111-4111-8111-111111111111";

/** El entorno que un servidor bien configurado tiene. */
const ENTORNO_BUENO: Record<string, string> = {
  [VARIABLES_DEL_SISTEMA.url]: "https://proyecto.supabase.co",
  [VARIABLES_DEL_SISTEMA.claveDelSistema]: "sb_secret_" + "x".repeat(40),
  [VARIABLES_DEL_SISTEMA.credencialDelDisparador]: SECRETO,
};

// El cliente del sistema y el recorrido se sustituyen: esta suite mide la
// ruta —la compuerta y lo que responde—, no lo que hay detrás.
const recorrido = vi.hoisted(() => ({ ejecutar: vi.fn() }));
vi.mock("@/lib/no-reportado/cliente-del-sistema", () => ({
  crearClienteDelSistema: () => ({ rpc: async () => ({ data: [], error: null }) }),
}));
vi.mock("@/lib/no-reportado/orquestacion", () => ({
  ejecutar: recorrido.ejecutar,
  CADUCIDAD_DEL_TURNO_EN_MINUTOS: 15,
}));

const RESPUESTA_DE_EJEMPLO = {
  instanteDeLaLlamada: "2026-12-01T14:05:00.000Z",
  minutosDeLaLlamada: 29_380_685,
  desfaseEnLaRejillaEnMs: 0,
  duracionEnMs: 3,
  organizaciones: [{ organizacionId: ORG_A, estado: "procesada", creados: 1, duracionEnMs: 2 }],
};

function peticionCon(cabeceras: Record<string, string>): Request {
  return new Request("https://ejemplo.test/api/ejecucion/no-reportados", {
    method: "POST",
    headers: cabeceras,
  });
}

/** Importa la ruta con el entorno puesto. Se reimporta en cada caso. */
async function rutaCon(entorno: Record<string, string>) {
  vi.resetModules();
  for (const [k, v] of Object.entries(entorno)) vi.stubEnv(k, v);
  return import("@/app/api/ejecucion/no-reportados/route");
}

describe("la ruta de la ejecución: la credencial manda", () => {
  beforeEach(() => {
    recorrido.ejecutar.mockReset();
    recorrido.ejecutar.mockResolvedValue(RESPUESTA_DE_EJEMPLO);
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("P1 con el secreto correcto corre y devuelve los conteos", async () => {
    const { POST } = await rutaCon(ENTORNO_BUENO);
    const r = await POST(peticionCon({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO }));
    expect(r.status).toBe(200);
    await expect(r.json()).resolves.toEqual(RESPUESTA_DE_EJEMPLO);
    expect(recorrido.ejecutar).toHaveBeenCalledOnce();
    // El instante lo toma la ruta, una sola vez, y lo pasa al recorrido.
    expect(recorrido.ejecutar.mock.calls[0][1]).toBeInstanceOf(Date);
    // Y siempre con el canal del correo: sin él no se notificaría nada (HU-07.4).
    expect(recorrido.ejecutar.mock.calls[0][2]).toEqual({ canal: { enviar: expect.any(Function) } });
  });

  it("N1 sin credencial, o con una incorrecta, responde 401 y NO corre nada", async () => {
    const { POST } = await rutaCon(ENTORNO_BUENO);
    const sinCredencial: Record<string, string>[] = [
      {},
      { [CABECERA_DE_LA_CREDENCIAL]: "" },
      { [CABECERA_DE_LA_CREDENCIAL]: "otro" },
    ];
    for (const cabeceras of sinCredencial) {
      const r = await POST(peticionCon(cabeceras));
      expect(r.status).toBe(401);
      await expect(r.json()).resolves.toEqual({ error: "No autorizada." });
    }
    expect(recorrido.ejecutar).not.toHaveBeenCalled();
  });

  it("N2 un secreto que coincide en parte no vale: o es igual, o no", async () => {
    const { POST } = await rutaCon(ENTORNO_BUENO);
    const r = await POST(peticionCon({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO.slice(0, 39) }));
    expect(r.status).toBe(401);
    expect(recorrido.ejecutar).not.toHaveBeenCalled();
  });

  it("N3 con el secreto SIN PONER, una llamada sin credencial NO entra", async () => {
    // El agujero que `credencialValida` cierra: con `===`, secreto vacío y
    // llamada vacía coinciden, y la ruta quedaría abierta a cualquiera.
    const { POST } = await rutaCon({
      ...ENTORNO_BUENO,
      [VARIABLES_DEL_SISTEMA.credencialDelDisparador]: "",
    });
    const r = await POST(peticionCon({}));
    expect(r.status).toBe(401);
    expect(recorrido.ejecutar).not.toHaveBeenCalled();
  });

  it("N4 un servidor mal configurado responde 401, NO 500: no se delata", async () => {
    // Quien llama sin credencial no tiene por qué poder distinguir un servidor
    // bien configurado de uno a medias.
    for (const roto of [
      { ...ENTORNO_BUENO, [VARIABLES_DEL_SISTEMA.credencialDelDisparador]: "corto" },
      { ...ENTORNO_BUENO, [VARIABLES_DEL_SISTEMA.claveDelSistema]: "sb_publishable_x" },
      { ...ENTORNO_BUENO, [VARIABLES_DEL_SISTEMA.url]: "" },
    ]) {
      const { POST } = await rutaCon(roto);
      const r = await POST(peticionCon({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO }));
      expect(r.status).toBe(401);
      await expect(r.json()).resolves.toEqual({ error: "No autorizada." });
    }
    expect(recorrido.ejecutar).not.toHaveBeenCalled();
  });

  it("N5 si el recorrido se detiene, el mensaje del motor NO viaja en el cuerpo", async () => {
    const delMotor = "permission denied for function organizaciones_de_la_ejecucion";
    recorrido.ejecutar.mockRejectedValue(new Error(delMotor));
    const consola = vi.spyOn(console, "error").mockImplementation(() => {});

    const { POST } = await rutaCon(ENTORNO_BUENO);
    const r = await POST(peticionCon({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO }));
    expect(r.status).toBe(500);
    const cuerpo = await r.json();
    expect(JSON.stringify(cuerpo)).not.toContain(delMotor);
    // Pero sí queda registrado para nosotros.
    expect(consola).toHaveBeenCalled();
    consola.mockRestore();
  });

  it("P2 el fallo de UNA organización no cambia el código: sigue siendo 200", async () => {
    // El requisito dice que las demás se procesan igual y que la respuesta
    // nombra a la que falló: eso es una ejecución correcta, no un error.
    recorrido.ejecutar.mockResolvedValue({
      ...RESPUESTA_DE_EJEMPLO,
      organizaciones: [
        { organizacionId: ORG_A, estado: "fallo", motivo: "No se pudo leer.", duracionEnMs: 1 },
      ],
    });
    const { POST } = await rutaCon(ENTORNO_BUENO);
    const r = await POST(peticionCon({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO }));
    expect(r.status).toBe(200);
  });

  it("P3 la ruta exporta POST y NADA que el contrato de Next.js no admita", async () => {
    const modulo = await rutaCon(ENTORNO_BUENO);
    // Dos cosas, y la segunda se ganó con un fallo de compilación:
    //
    // 1. Ningún otro método. Next.js responde 405 por sí solo a los que no se
    //    exportan, así que lo que hay que comprobar es que no se exporte
    //    ninguno más: un GET se dispararía con un enlace o con el prefetch
    //    del navegador, y esta llamada ESCRIBE.
    // 2. Ninguna exportación fuera del contrato. El 01/12/2026 la cabecera
    //    del secreto estaba exportada aquí, las 382 pruebas pasaban y
    //    `pnpm build` falló: «is not a valid Route export field». Este caso
    //    existe para que la suite lo cace sin esperar a la compilación.
    const metodos = ["GET", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"];
    for (const m of metodos) {
      expect(modulo, `la ruta no debe exportar ${m}`).not.toHaveProperty(m);
    }
    expect(modulo).toHaveProperty("POST");

    // La lista de lo que el contrato admite, no la de lo que prohíbe.
    const ADMITIDAS = new Set([
      ...metodos, "POST",
      "dynamic", "revalidate", "runtime", "preferredRegion", "maxDuration",
      "dynamicParams", "fetchCache", "generateStaticParams",
    ]);
    const fuera = Object.keys(modulo).filter((k) => !ADMITIDAS.has(k));
    expect(fuera, "exportaciones que Next.js rechazará al compilar").toEqual([]);
  });
});
