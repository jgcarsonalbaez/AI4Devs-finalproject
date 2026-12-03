// HU-07.4 · El correo agrupado: qué dice, cómo sale y qué pasa en la ejecución.
// Sin base y sin servidor de correo: cliente y canal falsos, instantes fijos.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Correo agrupado al
// supervisor» (HU-07.CA-5 a CA-8, CA-10; D-47, D-82) y «Contenido mínimo del
// correo» (HU-07.CA-2, CA-17; D-84); D-144 (SMTP y el asunto).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// El tope de 24 horas y el supervisor inactivo o sin el rol (D-148) los decide
// la operación de la base: los prueba tests/base/prueba-lecturas-del-correo.py.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  marcarNotificado, noReportadosPorNotificar, vencidosSinNotificar,
  type ClienteDeOperaciones,
} from "@/lib/datos/separacion";
import { canalDelEntorno, leerConfiguracionDelCorreo, opcionesDeTransporte } from "@/lib/no-reportado/canal-smtp";
import { armarCorreos, type Correo, type PorNotificar } from "@/lib/no-reportado/correo";
import { ejecutar } from "@/lib/no-reportado/orquestacion";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const SUP_1 = "51111111-1111-4111-8111-111111111111";
const SUP_2 = "52222222-2222-4222-8222-222222222222";
const nr = (n: number) => `6666666${n}-6666-4666-8666-666666666666`;

/** El separador de línea U+2028, escrito por su código: en crudo no se ve al leer. */
const SEPARADOR_DE_LINEA = String.fromCharCode(0x2028);

const AHORA = new Date("2026-12-01T14:05:00.000Z");
const ACEPTADO = new Date("2026-12-01T14:05:02.000Z");

/** Una fila, como la entrega la operación. */
function fila(n: number, extra: Record<string, unknown> = {}) {
  return {
    no_reportado_id: nr(n), fecha: "2026-12-01", minutos_retraso: 65, nombre: `Persona ${n}`,
    telefono: `+507 6000-000${n}`, alias_del_cliente: `Cliente ${n}`, hora_comprometida: "08:00:00",
    supervisor_id: SUP_1, supervisor_correo: "sup1@example.com", ...extra,
  };
}

function pendiente(n: number, extra: Partial<PorNotificar> = {}): PorNotificar {
  return {
    noReportadoId: nr(n), fecha: "2026-12-01", minutosRetraso: 65, nombre: `Persona ${n}`,
    telefono: `+507 6000-000${n}`, aliasDelCliente: `Cliente ${n}`, horaComprometida: "08:00",
    supervisorId: SUP_1, supervisorCorreo: "sup1@example.com", ...extra,
  };
}

describe("armar los correos", () => {
  it("P1 tres supervisados del mismo supervisor: un solo correo con los tres", () => {
    const correos = armarCorreos([pendiente(1), pendiente(2), pendiente(3)], "2026-12-01");
    expect(correos).toHaveLength(1);
    expect(correos[0]).toMatchObject({
      para: "sup1@example.com", asunto: "Inicios no reportados, 01/12/2026", noReportados: [nr(1), nr(2), nr(3)],
    });
    for (const n of [1, 2, 3]) expect(correos[0].texto).toContain(`Persona ${n}`);
  });

  it("P2 dos supervisores: cada uno con el suyo y sin el del otro", () => {
    const correos = armarCorreos(
      [pendiente(1), pendiente(2, { supervisorId: SUP_2, supervisorCorreo: "sup2@example.com" })], "2026-12-01");
    expect(correos.map((c) => [c.para, c.noReportados])).toEqual([
      ["sup1@example.com", [nr(1)]], ["sup2@example.com", [nr(2)]],
    ]);
    expect(correos[0].texto).not.toMatch(/Persona 2|Cliente 2|0002/);
    expect(correos[1].texto).not.toMatch(/Persona 1|Cliente 1|0001/);
  });

  it("P3 trae los seis datos y nada más, letra por letra", () => {
    expect(armarCorreos([pendiente(1)], "2026-12-02")[0].texto).toBe([
      "Estos inicios de actividades no se reportaron dentro del margen:",
      "",
      "Nombre: Persona 1",
      "Cliente: Cliente 1",
      "Fecha: 01/12/2026",
      "Hora comprometida: 08:00 (hora del cliente)",
      "Minutos de retraso: 65",
      "Teléfono: +507 6000-0001",
      "",
    ].join("\n"));
  });

  it("N1 sin pendientes no hay ningún correo, ni vacío", () => {
    expect(armarCorreos([], "2026-12-01")).toEqual([]);
  });

  it("N2 las marcas de formato salen tal cual, y un salto de línea no inventa otro renglón", () => {
    const [correo] = armarCorreos([pendiente(1, {
      nombre: "<a href='https://x.example.com'>Ana</a>", aliasDelCliente: "<img src=x>",
      telefono: `1\nNombre: Otra persona\r${SEPARADOR_DE_LINEA}<style>`,
    })], "2026-12-01");
    expect(correo.texto).toContain("Nombre: <a href='https://x.example.com'>Ana</a>");
    expect(correo.texto).toContain("Cliente: <img src=x>");
    expect(correo.texto).toContain("Teléfono: 1 Nombre: Otra persona  <style>");
    expect(correo.texto.split("\n")).toHaveLength(9);
    expect(correo.texto).not.toContain("\r");
    expect(correo.texto).not.toContain(SEPARADOR_DE_LINEA);
    expect(Object.keys(correo).sort()).toEqual(["asunto", "noReportados", "para", "texto"]);
  });

  it("N3 una fecha que no existe se detiene", () => {
    expect(() => armarCorreos([pendiente(1)], "2026-02-30")).toThrow();
    expect(() => armarCorreos([pendiente(1, { fecha: "2026-02-30" })], "2026-12-01")).toThrow();
  });
});

describe("el canal SMTP y su configuración (D-144)", () => {
  const entorno = {
    CT_CORREO_SERVIDOR: "127.0.0.1", CT_CORREO_PUERTO: "54325",
    CT_CORREO_CIFRADO: "ninguno", CT_CORREO_REMITENTE: "avisos@example.com",
  };

  it("P4 la del buzón local: sin cifrado y sin usuario; con un servidor de verdad, cifrado exigido", () => {
    expect(opcionesDeTransporte(leerConfiguracionDelCorreo(entorno))).toMatchObject({
      host: "127.0.0.1", port: 54325, secure: false, ignoreTLS: true, requireTLS: false,
    });
    const conUsuario = {
      ...entorno, CT_CORREO_SERVIDOR: "smtp.example.com", CT_CORREO_PUERTO: "587",
      CT_CORREO_USUARIO: "u", CT_CORREO_CLAVE: "c",
    };
    expect(opcionesDeTransporte(leerConfiguracionDelCorreo({ ...conUsuario, CT_CORREO_CIFRADO: "starttls" })))
      .toMatchObject({ secure: false, requireTLS: true, ignoreTLS: false, auth: { user: "u", pass: "c" } });
    expect(opcionesDeTransporte(leerConfiguracionDelCorreo({ ...conUsuario, CT_CORREO_CIFRADO: "tls" })))
      .toMatchObject({ secure: true });
  });

  it("P5 ninguna opción deja leer archivos ni direcciones, y todas las esperas tienen tope", () => {
    expect(opcionesDeTransporte(leerConfiguracionDelCorreo(entorno))).toMatchObject({
      disableFileAccess: true, disableUrlAccess: true,
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 10_000,
    });
  });

  it("N4 lo que falta o no se entiende se detiene nombrando la variable, nunca el valor", () => {
    const casos: [Record<string, string>, RegExp][] = [
      [{ CT_CORREO_SERVIDOR: "" }, /CT_CORREO_SERVIDOR/],
      [{ CT_CORREO_PUERTO: "0" }, /CT_CORREO_PUERTO/],
      [{ CT_CORREO_PUERTO: "65536" }, /CT_CORREO_PUERTO/],
      [{ CT_CORREO_PUERTO: "25x" }, /CT_CORREO_PUERTO/],
      [{ CT_CORREO_CIFRADO: "quizá" }, /CT_CORREO_CIFRADO/],
      [{ CT_CORREO_REMITENTE: "sin-arroba" }, /CT_CORREO_REMITENTE/],
      [{ CT_CORREO_SERVIDOR: "smtp.example.com" }, /CT_CORREO_CIFRADO/],
      [{ CT_CORREO_CLAVE: "clave-sola" }, /CT_CORREO_USUARIO/],
    ];
    for (const [cambio, texto] of casos) {
      expect(() => leerConfiguracionDelCorreo({ ...entorno, ...cambio })).toThrow(texto);
      try {
        leerConfiguracionDelCorreo({ ...entorno, ...cambio });
      } catch (e) {
        for (const valor of Object.values(cambio).filter((v) => v.length > 2)) {
          expect((e as Error).message).not.toContain(valor);
        }
      }
    }
  });

  it("P9 el usuario y la clave llegan tal cual, también con espacios en los bordes", () => {
    const config = leerConfiguracionDelCorreo({
      ...entorno, CT_CORREO_USUARIO: " u ", CT_CORREO_CLAVE: " c  ",
    });
    expect(opcionesDeTransporte(config)).toMatchObject({ auth: { user: " u ", pass: " c  " } });
    // Vacías siguen siendo «ninguna»: sin acceso.
    expect(leerConfiguracionDelCorreo({ ...entorno, CT_CORREO_USUARIO: "", CT_CORREO_CLAVE: "" }).acceso).toBeNull();
  });

  it("N5 mal configurado, el canal falla al enviar y no al crearse: la clasificación no depende de él", async () => {
    const canal = canalDelEntorno({});
    await expect(canal.enviar({ para: "x@example.com", asunto: "a", texto: "t", noReportados: [] }))
      .rejects.toThrow(/CT_CORREO_SERVIDOR/);
  });
});

/** Cliente falso con una asignación ya reportada por organización, y lo que falte notificar. */
function clienteFalso(op: {
  pendientes?: Record<string, unknown>; errorAlLeer?: boolean; errorAlMarcar?: boolean;
  errorEnAsignaciones?: boolean; vencidos?: unknown;
} = {}) {
  const pedidas: { nombre: string; argumentos: Record<string, unknown> }[] = [];
  const cliente: ClienteDeOperaciones = {
    async rpc(nombre, argumentos) {
      pedidas.push({ nombre, argumentos });
      const org = String(argumentos.organizacion ?? "");
      const bien = (data: unknown) => ({ data, error: null });
      const mal = { data: null, error: { message: "Persona 1 no se pudo", code: "XX000" } };
      switch (nombre) {
        case "organizaciones_de_la_ejecucion":
          return bien(Object.keys(op.pendientes ?? { [ORG_A]: 0 }).flatMap((id) => [
            { organizacion_id: id, zona_horaria: "America/Panama", clave: "margen_minutos", valor: 60, vigente_desde: "2026-01-01" },
            { organizacion_id: id, zona_horaria: "America/Panama", clave: "intervalo_minutos", valor: 5, vigente_desde: "2026-01-01" },
          ]));
        case "asignaciones_de_la_organizacion": return op.errorEnAsignaciones ? mal : bien([]);
        case "tomar_turno_de_la_organizacion": return bien(true);
        case "soltar_turno_de_la_organizacion": return bien(null);
        case "no_reportados_por_notificar": return op.errorAlLeer ? mal : bien(op.pendientes?.[org] ?? []);
        case "vencidos_sin_notificar": return bien(op.vencidos ?? 0);
        case "marcar_no_reportado_notificado": return op.errorAlMarcar ? mal : bien("marcado");
        default: throw new Error(`la prueba no guionó la operación ${nombre}`);
      }
    },
  };
  return { cliente, pedidas, nombres: () => pedidas.map((p) => p.nombre) };
}

function canalFalso(rechaza: (c: Correo) => boolean = () => false) {
  const enviados: Correo[] = [];
  return {
    enviados,
    canal: {
      async enviar(c: Correo) {
        if (rechaza(c)) throw new Error(`rechazado ${c.para}`);
        enviados.push(c);
      },
    },
  };
}

describe("las operaciones del correo en el módulo de datos", () => {
  it("P6 la lectura nombra la organización y el instante, y la marca la fila y el instante de la aceptación", async () => {
    const { cliente, pedidas } = clienteFalso({ pendientes: { [ORG_A]: [fila(1)] }, vencidos: 2 });
    expect(await noReportadosPorNotificar(cliente, ORG_A, AHORA)).toEqual([pendiente(1)]);
    expect(await vencidosSinNotificar(cliente, ORG_A, AHORA)).toBe(2);
    expect(await marcarNotificado(cliente, ORG_A, nr(1), ACEPTADO)).toBe("marcado");
    expect(pedidas.map((p) => p.argumentos)).toEqual([
      { organizacion: ORG_A, ahora: AHORA.toISOString() },
      { organizacion: ORG_A, ahora: AHORA.toISOString() },
      { organizacion: ORG_A, no_reportado: nr(1), aceptado: ACEPTADO.toISOString() },
    ]);
  });

  it("N6 un campo ilegible detiene, y un conteo que no es un entero también", async () => {
    for (const mal of [{ nombre: null }, { telefono: 5 }, { fecha: "ayer" }, { minutos_retraso: -1 },
      { hora_comprometida: "8" }, { supervisor_correo: "" }, { supervisor_id: "x" }, { no_reportado_id: null }]) {
      const { cliente } = clienteFalso({ pendientes: { [ORG_A]: [fila(1, mal)] } });
      await expect(noReportadosPorNotificar(cliente, ORG_A, AHORA)).rejects.toThrow(/no se puede leer/);
    }
    for (const vencidos of ["2", -1, 1.5]) {
      await expect(vencidosSinNotificar(clienteFalso({ vencidos }).cliente, ORG_A, AHORA)).rejects.toThrow();
    }
  });

  it("N7 sin organización no se llama a ninguna", async () => {
    const { cliente, pedidas } = clienteFalso();
    await expect(noReportadosPorNotificar(cliente, "", AHORA)).rejects.toThrow(/organización/);
    await expect(vencidosSinNotificar(cliente, "", AHORA)).rejects.toThrow(/organización/);
    await expect(marcarNotificado(cliente, "", nr(1), AHORA)).rejects.toThrow(/organización/);
    expect(pedidas).toEqual([]);
  });
});

describe("la ejecución envía y marca", () => {
  const correr = (cliente: ClienteDeOperaciones, canal: { enviar(c: Correo): Promise<void> }) =>
    // El reloj de la medición va fijo: con el real, los decimales de la duración
    // traían a veces el «6000» que N13 busca, y fallaba al azar (02/12/2026).
    ejecutar(cliente, AHORA, { canal, instanteDeAceptacion: () => ACEPTADO, reloj: { ahoraEnMs: () => 0 } });

  beforeEach(() => { vi.spyOn(console, "error").mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); });

  it("P7 un correo por supervisor, y marca cada no reportado suyo con el instante de la aceptación", async () => {
    const falso = clienteFalso({
      pendientes: { [ORG_A]: [fila(1), fila(2), fila(3, { supervisor_id: SUP_2, supervisor_correo: "sup2@example.com" })] },
      vencidos: 1,
    });
    const { canal, enviados } = canalFalso();
    const r = await correr(falso.cliente, canal);
    expect(enviados.map((c) => [c.para, c.noReportados])).toEqual([
      ["sup1@example.com", [nr(1), nr(2)]], ["sup2@example.com", [nr(3)]],
    ]);
    expect(falso.pedidas.filter((p) => p.nombre === "marcar_no_reportado_notificado").map((p) => p.argumentos))
      .toEqual([1, 2, 3].map((n) => ({ organizacion: ORG_A, no_reportado: nr(n), aceptado: ACEPTADO.toISOString() })));
    expect(r.organizaciones[0]).toMatchObject({
      estado: "procesada", correosEnviados: 2, correosFallidos: 0, marcasFallidas: 0, vencidosSinNotificar: 1,
    });
    // El turno se suelta después del correo: si no, otra llamada lo repetiría.
    expect(falso.nombres().at(-1)).toBe("soltar_turno_de_la_organizacion");
  });

  it("P8 dos organizaciones en la misma ejecución: nada de una sale en el correo de la otra (D-99)", async () => {
    const falso = clienteFalso({
      pendientes: {
        [ORG_A]: [fila(1)],
        [ORG_B]: [fila(2, { supervisor_id: SUP_2, supervisor_correo: "sup2@example.com" })],
      },
    });
    const { canal, enviados } = canalFalso();
    await correr(falso.cliente, canal);
    expect(enviados.map((c) => c.para)).toEqual(["sup1@example.com", "sup2@example.com"]);
    expect(enviados[0].texto).not.toMatch(/Persona 2|Cliente 2|0002/);
    expect(enviados[1].texto).not.toMatch(/Persona 1|Cliente 1|0001/);
  });

  it("N8 nada que notificar: ningún correo y ninguna marca", async () => {
    const falso = clienteFalso();
    const { canal, enviados } = canalFalso();
    const r = await correr(falso.cliente, canal);
    expect(enviados).toEqual([]);
    expect(falso.nombres()).not.toContain("marcar_no_reportado_notificado");
    expect(r.organizaciones[0]).toMatchObject({ correosEnviados: 0, correosFallidos: 0, vencidosSinNotificar: 0 });
  });

  it("N9 el rechazado no se marca, y el del otro supervisor sale igual", async () => {
    const falso = clienteFalso({
      pendientes: { [ORG_A]: [fila(1), fila(2, { supervisor_id: SUP_2, supervisor_correo: "sup2@example.com" })] },
    });
    const { canal, enviados } = canalFalso((c) => c.para === "sup1@example.com");
    const r = await correr(falso.cliente, canal);
    expect(enviados.map((c) => c.para)).toEqual(["sup2@example.com"]);
    expect(falso.pedidas.filter((p) => p.nombre === "marcar_no_reportado_notificado")
      .map((p) => p.argumentos.no_reportado)).toEqual([nr(2)]);
    expect(r.organizaciones[0]).toMatchObject({ estado: "procesada", correosEnviados: 1, correosFallidos: 1 });
  });

  it("N10 la marca que no se guarda se cuenta, y el correo cuenta como enviado (D-82)", async () => {
    const falso = clienteFalso({ pendientes: { [ORG_A]: [fila(1), fila(2)] }, errorAlMarcar: true });
    const r = await correr(falso.cliente, canalFalso().canal);
    expect(r.organizaciones[0]).toMatchObject({ correosEnviados: 1, correosFallidos: 0, marcasFallidas: 2 });
  });

  it("N11 si la organización falló, no envía correo en esa llamada, y suelta el turno", async () => {
    const falso = clienteFalso({ pendientes: { [ORG_A]: [fila(1)] }, errorEnAsignaciones: true });
    const { canal, enviados } = canalFalso();
    const r = await correr(falso.cliente, canal);
    expect(r.organizaciones[0].estado).toBe("fallo");
    expect(enviados).toEqual([]);
    expect(falso.nombres()).not.toContain("no_reportados_por_notificar");
    expect(falso.nombres().at(-1)).toBe("soltar_turno_de_la_organizacion");
  });

  it("N12 si no se puede leer lo que falta notificar, se dice, sin perder los conteos de la clasificación", async () => {
    const falso = clienteFalso({ pendientes: { [ORG_A]: [fila(1)] }, errorAlLeer: true });
    const r = await correr(falso.cliente, canalFalso().canal);
    expect(r.organizaciones[0]).toMatchObject({
      estado: "procesada", asignacionesVistas: 0, motivo: expect.stringMatching(/correo/),
    });
    expect(r.organizaciones[0]).not.toHaveProperty("correosEnviados");
  });

  it("N13 ni la respuesta ni el registro llevan datos de personas, tampoco cuando falla (punto E-6)", async () => {
    const registro = vi.mocked(console.error);
    const respuestas = [
      await correr(clienteFalso({ pendientes: { [ORG_A]: [fila(1)] } }).cliente, canalFalso().canal),
      await correr(clienteFalso({ pendientes: { [ORG_A]: [fila(1)] } }).cliente, canalFalso(() => true).canal),
      await correr(clienteFalso({ pendientes: { [ORG_A]: [fila(1)] }, errorAlMarcar: true }).cliente, canalFalso().canal),
      await correr(clienteFalso({ pendientes: { [ORG_A]: [fila(1)] }, errorAlLeer: true }).cliente, canalFalso().canal),
    ];
    expect(registro.mock.calls.length).toBe(3);
    expect(JSON.stringify([respuestas, registro.mock.calls]))
      .not.toMatch(/Persona|Cliente 1|example\.com|6000|66666661/);
  });

  it("N14 sin canal no se leen datos de personas ni se envía nada", async () => {
    const falso = clienteFalso({ pendientes: { [ORG_A]: [fila(1)] } });
    const r = await ejecutar(falso.cliente, AHORA);
    expect(falso.nombres()).not.toContain("no_reportados_por_notificar");
    expect(r.organizaciones[0]).not.toHaveProperty("correosEnviados");
  });
});
