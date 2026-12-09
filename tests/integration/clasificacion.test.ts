// HU-07.5 · La clasificación de punta a punta, con reloj controlado: de la ruta
// que llama el disparador a la base real y al buzón de prueba.
//
// Origen: ticket HU-07.5 con el ajuste del recorte v6 (sin el aviso posterior ni
// la concurrencia); openspec/specs/no-reportados/spec.md, «Clasificación de no
// reportados» y «Recuperación tras una caída» (HU-07.CA-1, CA-3, CA-4, CA-11, CA-15).
//
// EL RELOJ. La ruta toma `new Date()` una sola vez, así que se congela `Date` y
// nada más: los temporizadores siguen siendo los reales.
//
// POR QUÉ FECHAS DE 2025. La ejecución recorre TODAS las organizaciones. La base
// crea los parámetros de cada una con la fecha en que nace, así que en 2025 solo
// los tienen las de esta suite, sembradas a propósito, y a las demás la ejecución no
// les toma el turno. Se comprueba al empezar y ANTES DE CADA llamada con el secreto
// (N2 llama sin él y la ruta no llega a recorrer nada): si otra organización tiene
// un parámetro vigente en 2025, la suite se detiene sin llamar a la ruta. Y después
// de cada una de esas llamadas, I2 comprueba con lo que respondió que ninguna ajena
// salió procesada; I1, en P1, exige además que la única procesada sea la suya.
// Visto el 03/12/2026 con una organización ajena sembrada: sin esta comprobación la
// ejecución la procesó. Hasta el 08/12/2026 se miraba una sola vez, al empezar, y
// una ajena sembrada después salía «procesada» con la suite en verde (hallazgo 3 de
// la ronda 1 del tramo 10). LÍMITE: entre la comprobación y la llamada queda una
// ventana que una prueba no puede cerrar. Lo que nazca ahí no se impide; si sale
// procesada, I2 lo pone en rojo, pero si sale en «fallo» —por ejemplo, porque su
// lectura falla después de tomarle el turno— no se ve, aunque se le haya tomado y
// soltado el turno.
//
// LO QUE NO PRUEBA, DICHO. El aviso se siembra por INSERT directo, con el retraso
// que calcula la regla de la aplicación: `public.registrar_aviso_inicio` exige un
// instante a menos de 5 minutos del reloj de la base (D-127) y no admite uno
// simulado. Esa operación la prueba tests/base/prueba-registro-de-aviso.py. El
// turno usa el reloj de la base y aquí no se prueba su caducidad. Y no hay un servidor
// levantado: se llama a `middleware` y a la ruta en el mismo orden que Next, así que
// el `matcher` y el enrutado de Next no se prueban aquí. Por HTTP, con el servidor en
// marcha, se llamó a mano el 02/12/2026 (readme.md, sección 2.6).
//
// MUTANTES, MEDIDOS EL 02/12/2026: 7 de 8 cazados, todos por una aserción. Los
// cazados: 09:00 exactas como tardío; los minutos contados desde el vencimiento;
// la ruta sin el canal; la ruta sin exigir la credencial; contar de más los
// creados; clasificar el día anterior; y un instante de detección que no es el de
// la llamada. SOBREVIVE, y es un límite de esta suite: que la regla no mire los
// avisos, porque la base los vuelve a mirar con el candado puesto y responde
// «ya-aviso». Esa condición de la regla la prueba tests/unit/no-reportado.test.ts.
//
// LA LIMPIEZA. Un aviso y un no reportado no se pueden borrar por ninguna vía
// normal, así que la hace el superusuario de la base LOCAL con
// `session_replication_role = replica`, como tests/base/prueba-candados-concurrencia.py.
// Al final se cuenta lo que quedó: cualquier resto es fallo de la suite.
//
//   CT_BASE_LOCAL=1 pnpm vitest run tests/integration/clasificacion.test.ts
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { middleware } from "@/middleware";
import { POST } from "@/app/api/ejecucion/no-reportados/route";
import { clasificar } from "@/lib/aviso/regla";
import { CABECERA_DE_LA_CREDENCIAL } from "@/lib/no-reportado/ejecucion";

const ACTIVA = process.env.CT_BASE_LOCAL === "1";
const EXIGIDA = process.env.CT_INTEGRACION_EXIGIDA === "1";
const RAIZ = join(__dirname, "..", "..");
const BUZON = "http://127.0.0.1:54324/api/v1";
const ZONA = "America/Panama"; // UTC-5 todo el año
const SECRETO = `${randomUUID()}${randomUUID()}`;

function entorno(): Record<string, string> {
  const salida = execFileSync("supabase", ["status", "-o", "env"], { cwd: RAIZ, encoding: "utf8" });
  return Object.fromEntries(
    salida.split("\n").filter((l) => l.includes("=")).map((l) => {
      const i = l.indexOf("=");
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
    }),
  );
}

function psql(sql: string, usuario = "postgres"): string {
  const proyecto = /^project_id\s*=\s*"([^"]+)"/m.exec(
    readFileSync(join(RAIZ, "supabase", "config.toml"), "utf8"),
  )?.[1];
  return execFileSync(
    "docker",
    ["exec", "-i", `supabase_db_${proyecto}`, "psql", "-U", usuario, "-d", "postgres",
      "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1"],
    { input: sql, encoding: "utf8" },
  ).trim();
}

/**
 * Una llamada como la del disparador: sin cookie y por la puerta de la aplicación.
 * `middleware.ts` la deja pasar o la desvía, y solo si pasa llega a la ruta. Sin
 * este paso la suite daba verde con la ejecución inalcanzable por HTTP (02/12/2026).
 */
async function llamar(cabeceras: Record<string, string>): Promise<Response> {
  const peticion = new NextRequest("http://localhost:3000/api/ejecucion/no-reportados", {
    method: "POST", headers: cabeceras,
  });
  const puerta = middleware(peticion);
  if (puerta.headers.get("x-middleware-next") !== "1") return puerta;
  return POST(peticion);
}

/** El instante de una hora local de Panamá en un día de 2025. */
const a = (dia: string, hora: string): Date => new Date(`${dia}T${hora}:00-05:00`);

describe.runIf(EXIGIDA)("esta suite no se salta donde es obligatoria", () => {
  it("I0 donde se exige, la base local está declarada y la suite corre", () => {
    expect(ACTIVA).toBe(true);
  });
});

describe.skipIf(!ACTIVA)("la clasificación de punta a punta, con reloj controlado", () => {
  let env: Record<string, string> = {};
  const cuentas: string[] = [];
  const organizaciones: string[] = [];
  const entornoAnterior = { ...process.env };

  async function crearCuenta(): Promise<{ id: string; correo: string }> {
    const correo = `prueba-${randomUUID()}@example.com`;
    const r = await fetch(`${env.API_URL}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: env.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: correo, password: `Prueba-${randomUUID()}`, email_confirm: true }),
    });
    const cuerpo = await r.json();
    if (!r.ok) throw new Error(`No se pudo crear la cuenta de prueba (${r.status}).`);
    cuentas.push(cuerpo.id);
    return { id: cuerpo.id, correo };
  }

  /**
   * Una organización con margen 60 e intervalo 5 vigentes desde `desde`, un
   * supervisor y un consultor por nombre, cada uno con una asignación de 08:00 a
   * 17:00, de lunes a viernes, entre `desde` y `hasta`.
   */
  async function sembrar(nombres: string[], desde: string, hasta: string) {
    const org = psql(
      `insert into public.organizacion (nombre, zona_horaria) values ('Organización ${randomUUID()}', '${ZONA}') returning id;`,
    );
    organizaciones.push(org);
    const supervisor = await crearCuenta();
    psql(
      `insert into public.parametro (organizacion_id, clave, valor, vigente_desde) values ` +
        `('${org}', 'margen_minutos', 60, '${desde}'), ('${org}', 'intervalo_minutos', 5, '${desde}');` +
        `insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values ('${supervisor.id}', '${org}', 'Supervisión', '${supervisor.correo}', '+507 6111-0000');` +
        `insert into public.usuario_rol (usuario_id, organizacion_id, rol) values ('${supervisor.id}', '${org}', 'supervisor');`,
    );
    const asignaciones: Record<string, string> = {};
    for (const nombre of nombres) {
      const c = await crearCuenta();
      asignaciones[nombre] = psql(
        `insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values ('${c.id}', '${org}', '${nombre}', '${c.correo}', '+507 6000-0000');` +
          `insert into public.usuario_rol (usuario_id, organizacion_id, rol) values ('${c.id}', '${org}', 'consultor');` +
          `with k as (insert into public.cliente (organizacion_id, alias, zona_horaria) values ('${org}', 'Cliente de ${nombre}', '${ZONA}') returning id) ` +
          `insert into public.asignacion (organizacion_id, consultor_id, supervisor_id, cliente_id, inicio, fin, hora_inicio, hora_fin, dias_laborables) ` +
          `select '${org}', '${c.id}', '${supervisor.id}', k.id, '${desde}', '${hasta}', '08:00', '17:00', '{1,2,3,4,5}' from k returning id;`,
      );
    }
    return { org, supervisor: supervisor.correo, asignaciones };
  }

  /** Siembra el aviso con el retraso que da la regla de la aplicación, y lo devuelve. */
  function avisar(org: string, asignacion: string, dia: string, hora: string): number | null {
    const recibido = a(dia, hora);
    const { minutosRetraso } = clasificar(recibido, {
      id: asignacion, clienteId: randomUUID(), aliasDelCliente: "x", zonaHorariaDelCliente: ZONA,
      inicio: "2025-01-01", fin: null, horaInicio: "08:00", horaFin: "17:00", diasLaborables: [1, 2, 3, 4, 5],
    }, 60);
    psql(
      `insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en, minutos_retraso) ` +
        `values ('${org}', '${asignacion}', '${dia}', '${recibido.toISOString()}', ${minutosRetraso ?? "null"});`,
    );
    return minutosRetraso;
  }

  /**
   * Se detiene, sin llamar a la ruta, si alguna organización que esta corrida no
   * sembró tiene parámetros vigentes en 2025: la ejecución la procesaría. Corre al
   * empezar y antes de CADA llamada, no una sola vez: una mirada al empezar dejaba
   * pasar a la que naciera después (hallazgo 3 de la ronda 1 del tramo 10,
   * reproducido el 08/12/2026: sembrada entre la guardia y la llamada, salió
   * «procesada» y la suite siguió en verde).
   */
  function sinOrganizacionesAjenas(): void {
    const propias = organizaciones.map((id) => `'${id}'`).join(", ");
    const ajenas = psql(
      "select distinct organizacion_id from public.parametro where vigente_desde <= '2025-12-31'" +
        (propias === "" ? "" : ` and organizacion_id not in (${propias})`) + " order by 1;",
    );
    if (ajenas !== "") {
      throw new Error(
        `Hay organizaciones con parámetros vigentes en 2025 que no sembró esta corrida, y la ejecución las procesaría: ${ajenas.split("\n").join(", ")}. No se llamó a la ruta. Si son restos de una corrida interrumpida, se quitan volviendo a levantar la base local.`,
      );
    }
  }

  /**
   * Llama a la ruta en ese instante. Devuelve lo que dijo de esa organización, y de todas.
   * Antes, la guardia; después, I2: ninguna organización que esta corrida no sembró
   * salió procesada. La ventana entre las dos, y lo que I2 no ve, en la cabecera.
   */
  async function ejecutarA(org: string, dia: string, hora: string) {
    sinOrganizacionesAjenas();
    vi.useFakeTimers({ toFake: ["Date"], now: a(dia, hora) });
    try {
      const r = await llamar({ [CABECERA_DE_LA_CREDENCIAL]: SECRETO });
      expect(r.status, `responde ${r.headers.get("location") ?? "sin desvío"}`).toBe(200);
      const cuerpo = await r.json();
      expect(cuerpo.instanteDeLaLlamada).toBe(a(dia, hora).toISOString());
      const todas = cuerpo.organizaciones as { organizacionId: string; estado: string; creados?: number; correosEnviados?: number }[];
      const ajenasProcesadas = todas
        .filter((o) => o.estado !== "fallo" && !organizaciones.includes(o.organizacionId))
        .map((o) => o.organizacionId);
      expect(ajenasProcesadas, "I2 · ninguna organización ajena salió procesada en esta llamada").toEqual([]);
      return { suya: todas.find((o) => o.organizacionId === org), todas };
    } finally {
      vi.useRealTimers();
    }
  }

  /** Los no reportados guardados de esa organización: de quién, qué día, cuándo, cuánto y si se notificó. */
  function guardados(org: string): string[] {
    const filas = psql(
      `select u.nombre || ' | ' || n.fecha || ' | ' || to_char(n.detectado_en at time zone '${ZONA}', 'YYYY-MM-DD HH24:MI:SS') ` +
        `|| ' | ' || n.minutos_retraso || ' | ' || coalesce(to_char(n.notificado_en at time zone '${ZONA}', 'YYYY-MM-DD HH24:MI:SS'), 'sin notificar') ` +
        `from public.no_reportado n join public.asignacion a on a.id = n.asignacion_id ` +
        `join public.usuario u on u.id = a.consultor_id where n.organizacion_id = '${org}' order by 1;`,
    );
    return filas === "" ? [] : filas.split("\n");
  }

  /** Los textos de los correos que llegaron al buzón para esa dirección. */
  async function buzonDe(correo: string): Promise<string[]> {
    const hallados = await (await fetch(`${BUZON}/search?query=${encodeURIComponent(`to:${correo}`)}`)).json();
    return Promise.all(hallados.messages.map(async (m: { ID: string }) =>
      (await (await fetch(`${BUZON}/message/${m.ID}`)).json()).Text as string));
  }

  beforeAll(() => {
    // Antes de nada: la ruta recorre todas las organizaciones, y la limpieza de abajo
    // solo conoce las de esta suite.
    sinOrganizacionesAjenas();
    env = entorno();
    Object.assign(process.env, {
      CT_SERVICIO_URL: env.API_URL,
      CT_SERVICIO_CLAVE_SISTEMA: env.SERVICE_ROLE_KEY,
      CT_SECRETO_EJECUCION: SECRETO,
      CT_CORREO_SERVIDOR: "127.0.0.1",
      CT_CORREO_PUERTO: "54325",
      CT_CORREO_CIFRADO: "ninguno",
      CT_CORREO_REMITENTE: "avisos@example.com",
    });
    // A las demás organizaciones les falta el parámetro en 2025, y la ejecución lo
    // escribe en el registro del servidor. Aquí es lo esperado y no aporta.
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  afterEach(() => vi.useRealTimers());

  afterAll(async () => {
    vi.restoreAllMocks();
    for (const clave of Object.keys(process.env)) {
      if (clave.startsWith("CT_") && !(clave in entornoAnterior)) delete process.env[clave];
    }
    Object.assign(process.env, entornoAnterior);
    const problemas: string[] = [];
    const porque = (e: unknown): string => (e instanceof Error ? e.message : String(e));
    const tablas = ["turno_de_ejecucion", "no_reportado", "aviso_inicio", "asignacion", "cliente",
      "usuario_rol", "usuario", "parametro"];
    for (const org of organizaciones) {
      try {
        psql(
          `begin; set local session_replication_role = replica; ` +
            tablas.map((t) => `delete from public.${t} where organizacion_id = '${org}';`).join(" ") +
            ` delete from public.organizacion where id = '${org}'; commit;`,
          "supabase_admin",
        );
        const quedan = psql(
          `select (select count(*) from public.organizacion where id = '${org}')` +
            tablas.map((t) => ` + (select count(*) from public.${t} where organizacion_id = '${org}')`).join("") + ";",
        );
        if (quedan !== "0") problemas.push(`quedaron ${quedan} filas de la organización ${org}`);
      } catch (e) {
        problemas.push(`no se pudo limpiar la organización ${org}: ${porque(e)}`);
      }
    }
    for (const id of cuentas) {
      try {
        const r = await fetch(`${env.API_URL}/auth/v1/admin/users/${id}`, {
          method: "DELETE",
          headers: { apikey: env.SERVICE_ROLE_KEY, Authorization: `Bearer ${env.SERVICE_ROLE_KEY}` },
        });
        if (!r.ok) problemas.push(`el servicio respondió ${r.status} al borrar la cuenta ${id}`);
      } catch (e) {
        problemas.push(`no se pudo pedir el borrado de la cuenta ${id}: ${porque(e)}`);
      }
    }
    if (cuentas.length > 0) {
      const vivas = psql(`select count(*) from auth.users where id in (${cuentas.map((id) => `'${id}'`).join(", ")});`);
      if (vivas !== "0") problemas.push(`quedaron ${vivas} cuentas de autenticación sin borrar`);
    }
    if (problemas.length > 0) {
      throw new Error(`La limpieza de esta suite dejó resto, así que no puede darse por buena:\n  · ${problemas.join("\n  · ")}`);
    }
  });

  it("P1 inicio 08:00, margen 60, intervalo 5: 08:59 y 09:00 puntuales, 09:02 tardío, y solo quien no avisó entra, a las 09:05", async () => {
    const DIA = "2025-03-12"; // miércoles
    const { org, supervisor, asignaciones } = await sembrar(["Ocho59", "Nueve00", "Nueve02", "SinAviso"], DIA, DIA);

    expect(avisar(org, asignaciones.Ocho59, DIA, "08:59")).toBeNull();
    const alas9 = await ejecutarA(org, DIA, "09:00");
    expect(alas9.suya).toMatchObject({ estado: "procesada", creados: 0, correosEnviados: 0 });
    expect(guardados(org)).toEqual([]);

    expect(avisar(org, asignaciones.Nueve00, DIA, "09:00")).toBeNull();
    expect(avisar(org, asignaciones.Nueve02, DIA, "09:02")).toBe(62);

    const alas905 = await ejecutarA(org, DIA, "09:05");
    expect(alas905.suya).toMatchObject({ estado: "procesada", creados: 1, correosEnviados: 1 });
    // El retraso máximo de un intervalo (CA-15): el margen venció a las 09:00.
    const esperado = [`SinAviso | ${DIA} | ${DIA} 09:05:00 | 65 | ${DIA} 09:05:00`];
    expect(guardados(org)).toEqual(esperado);

    const alas910 = await ejecutarA(org, DIA, "09:10");
    expect(alas910.suya).toMatchObject({ estado: "procesada", creados: 0, correosEnviados: 0 });
    expect(guardados(org)).toEqual(esperado);

    const correos = await buzonDe(supervisor);
    expect(correos).toHaveLength(1);
    expect(correos[0]).toContain("SinAviso");
    expect(correos[0]).toContain("Minutos de retraso: 65");
    expect(correos[0]).not.toMatch(/Ocho59|Nueve00|Nueve02/);

    // I1 · ninguna otra organización de la base se procesó en esta llamada.
    const procesadas = alas905.todas.filter((o) => o.estado !== "fallo").map((o) => o.organizacionId);
    expect(procesadas).toEqual([org]);
  });

  it("P2 caída de 08:55 a 10:30: la de las 10:30 lo reporta, con 150 minutos", async () => {
    const DIA = "2025-04-09"; // miércoles
    const { org, supervisor } = await sembrar(["Caida"], DIA, DIA);

    expect((await ejecutarA(org, DIA, "08:55")).suya).toMatchObject({ estado: "procesada", creados: 0 });
    expect(guardados(org)).toEqual([]);
    expect((await ejecutarA(org, DIA, "10:30")).suya).toMatchObject({ estado: "procesada", creados: 1, correosEnviados: 1 });
    expect(guardados(org)).toEqual([`Caida | ${DIA} | ${DIA} 10:30:00 | 150 | ${DIA} 10:30:00`]);
    expect(await buzonDe(supervisor)).toHaveLength(1);
  });

  it("N1 lo de ayer no se recupera: con el sistema caído todo el jueves, el viernes no nace nada del jueves", async () => {
    const JUEVES = "2025-05-08";
    const VIERNES = "2025-05-09";
    const { org, supervisor } = await sembrar(["Ayer"], JUEVES, VIERNES);

    expect((await ejecutarA(org, VIERNES, "08:00")).suya).toMatchObject({ estado: "procesada", creados: 0 });
    expect(guardados(org)).toEqual([]);
    // Control: el mismo viernes, vencido el margen, sí nace el del viernes y solo ese.
    expect((await ejecutarA(org, VIERNES, "09:05")).suya).toMatchObject({ creados: 1 });
    expect(guardados(org)).toEqual([`Ayer | ${VIERNES} | ${VIERNES} 09:05:00 | 65 | ${VIERNES} 09:05:00`]);
    expect(await buzonDe(supervisor)).toHaveLength(1);
  });

  it("N2 sin el secreto la ruta responde 401 y no nace nada", async () => {
    const DIA = "2025-06-11"; // miércoles
    const { org, supervisor } = await sembrar(["SinSecreto"], DIA, DIA);
    vi.useFakeTimers({ toFake: ["Date"], now: a(DIA, "09:05") });
    const r = await llamar({});
    vi.useRealTimers();
    expect(r.status).toBe(401);
    expect(guardados(org)).toEqual([]);
    expect(await buzonDe(supervisor)).toEqual([]);
  });
});
