// HU-03.3 · Separación por organización, capa de la APLICACIÓN, con la base
// real y dos organizaciones.
//
// Origen: openspec/specs/acceso/spec.md, requisito «Separación por organización
// en el código», que lo dejó escrito como límite al construir HU-03.2:
//
//     «Límite declarado: se prueba con un cliente falso; con la base real y dos
//     organizaciones lo prueba HU-03.3.»
//
// Esta suite es ese límite cerrado. `tests/unit/separacion.test.ts` prueba la
// REGLA del código con un cliente falso que anota los filtros; aquí las mismas
// funciones corren contra la base local, con una sesión de verdad y filas de
// dos organizaciones, así que lo que se comprueba es el resultado: que por esta
// puerta no sale una fila ajena. La otra puerta —la consulta directa a la
// base— la prueba `tests/base/prueba-separacion-datos.py`, del mismo ticket.
//
// **La lista de tablas la da el MÓDULO, no este fichero.** Se recorre la
// constante `TABLAS` que exporta `lib/datos/separacion.ts`: el módulo solo
// consulta las tablas que las personas pueden leer hoy, y si mañana añade una,
// entra sola **en el recorrido**. Es el mismo principio que el catálogo en la
// capa de la base.
//
// Pero «entra sola en el recorrido» no es «queda cubierta sola», y la cabecera
// lo prometía (hallazgo C10). La siembra del escenario se escribe a mano, así
// que la primera tabla nueva entra en el bucle SIN dato y pone en rojo el caso
// de su pareja. El fallo es ruidoso, que es lo correcto —nadie se entera tarde—;
// lo que no era correcto es la frase, que hacía pensar que no habría nada que
// hacer. Hay que sembrar la tabla nueva en el mismo cambio que la añade.
//
// **LÍMITE DECLARADO, Y ESTÁ MEDIDO, NO SUPUESTO (30/11/2026).** Con el filtro
// de organización de `consultar` QUITADO POR COMPLETO, esta suite sigue en
// verde: la regla de la base tapa el defecto, porque las dos capas protegen lo
// mismo y la de abajo no se puede apagar desde arriba. Así que esta suite **no
// prueba que el código filtre**. Lo prueba `tests/unit/separacion.test.ts` con
// un cliente falso, que con esa misma rotura pone cuatro casos en rojo (P1, P2,
// P3 y P6); y la regla de la base por sí sola la prueba
// `tests/base/prueba-separacion-datos.py`, cuyo control P3 la quita y entonces
// sí ve la fila ajena. Se intentó además con la clave de servicio en lugar de
// la anónima y la suite siguió verde, porque el rol lo fija el pase del
// Authorization y no la apikey.
//
// Lo que esta suite SÍ prueba, y ninguna de las otras dos: el resultado de
// punta a punta con el cableado real —entrar con el cliente oficial, las
// cookies, la identidad que sale de la sesión y el pase de verdad contra la
// base—, y que por esa puerta llegan las filas propias y ninguna ajena. Es la
// única de las tres que corre las dos capas juntas, así que es la que puede
// cazar un defecto que aparezca en la unión y no en ninguna de las partes. Por
// eso sus positivos importan tanto como sus negativos: si el cableado se
// rompiera, caerían.
//
// **La pareja de casos, y por qué son dos.** Por cada tabla se comprueba que
// llega al menos una fila propia y que ninguna de las que llegan es de la otra
// organización. El segundo solo prueba algo con el primero al lado: una tabla
// sin filas sembradas, o un error de la consulta, darían «ninguna ajena» igual
// que un filtro que funciona. El caso P1 lo cierra por delante exigiendo dato
// en las dos organizaciones.
//
// Necesita la base local levantada (scripts/base/levantar-base.sh) y la
// variable CT_BASE_LOCAL=1; sin ella no corre, para que `pnpm test` siga
// sirviendo sin Docker.
//
//   CT_BASE_LOCAL=1 pnpm vitest run tests/integration/separacion.test.ts
//
// La corre también la integración continua, en el trabajo de la base, que es el
// que levanta la base. Allí se pone además CT_INTEGRACION_EXIGIDA=1: sin ese
// guardia una suite saltada sale en verde y no prueba nada, y el caso I0 lo
// impide (es el mismo control que I7 de `sesion.test.ts`).
//
// Crea cuentas de prueba con correo de example.com y dos organizaciones de
// prueba, que quita al terminar **y comprueba que quitó**: si queda resto, la
// suite falla. Antes esta frase decía solo «que quita al terminar», y era una
// promesa sin control —el borrado podía no ocurrir y la suite terminaba verde—;
// el detalle está en el `afterAll`.
import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearCliente, type Galletero, type OpcionesDeCookie } from "@/lib/sesion/cliente";
import { entrar } from "@/lib/sesion/vigente";
import {
  NO_EXISTE,
  TABLAS,
  asignacionesDelConsultor,
  avisosDelConsultor,
  buscarPorId,
  consultar,
  margenVigente,
  type Identidad,
  type Tabla,
} from "@/lib/datos/separacion";

const ACTIVA = process.env.CT_BASE_LOCAL === "1";
const EXIGIDA = process.env.CT_INTEGRACION_EXIGIDA === "1";
const RAIZ = join(__dirname, "..", "..");
const SITIO = "http://localhost:3000";

/** La columna que dice de qué organización es cada fila; `organizacion` es la excepción. */
function columnaDeOrganizacion(tabla: Tabla): string {
  return tabla === "organizacion" ? "id" : "organizacion_id";
}

function entorno(): Record<string, string> {
  const salida = execFileSync("supabase", ["status", "-o", "env"], { cwd: RAIZ, encoding: "utf8" });
  return Object.fromEntries(
    salida
      .split("\n")
      .filter((l) => l.includes("="))
      .map((l) => {
        const i = l.indexOf("=");
        return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, "")];
      }),
  );
}

function psql(sql: string): string {
  const proyecto = /^project_id\s*=\s*"([^"]+)"/m.exec(
    readFileSync(join(RAIZ, "supabase", "config.toml"), "utf8"),
  )?.[1];
  return execFileSync(
    "docker",
    [
      "exec", "-i", `supabase_db_${proyecto}`, "psql", "-U", "postgres", "-d", "postgres",
      "-X", "-q", "-At", "-v", "ON_ERROR_STOP=1",
    ],
    { input: sql, encoding: "utf8" },
  ).trim();
}

/** Las cookies de un navegador, como en `sesion.test.ts`. */
function navegador() {
  const guardadas = new Map<string, { valor: string; opciones: OpcionesDeCookie }>();
  const galletero: Galletero = {
    getAll: () => [...guardadas].map(([name, g]) => ({ name, value: g.valor })),
    set: (nombre, valor, opciones) => {
      if (!valor || opciones.maxAge === 0) guardadas.delete(nombre);
      else guardadas.set(nombre, { valor, opciones });
    },
  };
  return { galletero, guardadas };
}

describe.runIf(EXIGIDA)("esta suite no se salta donde es obligatoria", () => {
  it("I0 donde se exige, la base local está declarada y la suite corre", () => {
    expect(ACTIVA).toBe(true);
  });
});

describe.skipIf(!ACTIVA)("separación por organización con la base real y dos organizaciones", () => {
  let env: Record<string, string> = {};
  const org: Record<"a" | "b", string> = { a: "", b: "" };
  const cuentas: string[] = [];
  // Una persona por organización. Entra la de A; la de B existe para que haya
  // filas ajenas de verdad en las tres tablas, no solo en una.
  const gente: Record<"a" | "b", { id: string; correo: string; contrasena: string }> = {
    a: { id: "", correo: `prueba-${randomUUID()}@example.com`, contrasena: `Prueba-${randomUUID()}` },
    b: { id: "", correo: `prueba-${randomUUID()}@example.com`, contrasena: `Prueba-${randomUUID()}` },
  };
  // Y un consultor por organización, con una asignación que supervisa la
  // persona de arriba (HU-06.4: `asignacion` entró a TABLAS).
  const consultor: typeof gente = {
    a: { id: "", correo: `prueba-${randomUUID()}@example.com`, contrasena: `Prueba-${randomUUID()}` },
    b: { id: "", correo: `prueba-${randomUUID()}@example.com`, contrasena: `Prueba-${randomUUID()}` },
  };
  const asignacion: Record<"a" | "b", string> = { a: "", b: "" };
  // Las tablas del módulo que tienen columna `id`, leídas del catálogo y no
  // escritas aquí: `buscarPorId` pide por `id`, y `usuario_rol` no la tiene
  // (su llave es usuario + organización + rol).
  let conId: Tabla[] = [];
  const config = () => ({ url: env.API_URL, clave: env.ANON_KEY, direccionPublica: SITIO });

  async function crearCuenta(correo: string, contrasena: string): Promise<string> {
    const r = await fetch(`${env.API_URL}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        apikey: env.SERVICE_ROLE_KEY,
        Authorization: `Bearer ${env.SERVICE_ROLE_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: correo, password: contrasena, email_confirm: true }),
    });
    const cuerpo = await r.json();
    if (!r.ok) {
      throw new Error(`No se pudo crear la cuenta de prueba (${r.status}): ${JSON.stringify(cuerpo)}`);
    }
    cuentas.push(cuerpo.id);
    return cuerpo.id;
  }

  /** Entra con esa persona y devuelve el cliente ya con su sesión, y su identidad. */
  async function dentro(lado: "a" | "b", quien = gente) {
    const { galletero } = navegador();
    const cliente = crearCliente(config(), galletero);
    const r = await entrar(cliente, quien[lado], SITIO, SITIO);
    if (r.estado !== "dentro") throw new Error(`No se pudo entrar como ${lado}: ${JSON.stringify(r)}`);
    return { cliente, identidad: r.identidad as Identidad };
  }

  /** El identificador de una fila sembrada de esa tabla en esa organización. */
  function idDe(tabla: Tabla, lado: "a" | "b"): string {
    if (tabla === "organizacion") return org[lado];
    return tabla === "asignacion" ? asignacion[lado] : gente[lado].id;
  }

  /** Lo que el módulo entrega de esa tabla: la columna de organización de cada fila. */
  async function filasQueLlegan(
    cliente: Awaited<ReturnType<typeof dentro>>["cliente"],
    identidad: Identidad,
    tabla: Tabla,
  ): Promise<string[]> {
    const columna = columnaDeOrganizacion(tabla);
    const { data, error } = await consultar(cliente, identidad, tabla, columna);
    if (error) throw new Error(`la consulta de ${tabla} falló: ${error.message}`);
    return ((data ?? []) as Record<string, string>[]).map((fila) => fila[columna]);
  }

  beforeAll(async () => {
    env = entorno();
    for (const lado of ["a", "b"] as const) {
      const zona = lado === "a" ? "America/Panama" : "America/Lima";
      org[lado] = psql(
        `insert into public.organizacion (nombre, zona_horaria) values ('Organización ${randomUUID()}', '${zona}') returning id;`,
      );
      gente[lado].id = await crearCuenta(gente[lado].correo, gente[lado].contrasena);
      psql(
        `insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values ('${gente[lado].id}', '${org[lado]}', 'Persona ${lado}', '${gente[lado].correo}', '+507 6000-0000');` +
          `insert into public.usuario_rol (usuario_id, organizacion_id, rol) values ('${gente[lado].id}', '${org[lado]}', 'direccion');`,
      );
      consultor[lado].id = await crearCuenta(consultor[lado].correo, consultor[lado].contrasena);
      asignacion[lado] = psql(
        `insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values ('${consultor[lado].id}', '${org[lado]}', 'Consultor ${lado}', '${consultor[lado].correo}', '+507 6000-0000');` +
          `insert into public.usuario_rol (usuario_id, organizacion_id, rol) values ('${consultor[lado].id}', '${org[lado]}', 'consultor'), ('${gente[lado].id}', '${org[lado]}', 'supervisor');` +
          `with c as (insert into public.cliente (organizacion_id, alias, zona_horaria) values ('${org[lado]}', 'Cliente ${lado.toUpperCase()}', '${zona}') returning id) ` +
          `insert into public.asignacion (organizacion_id, consultor_id, supervisor_id, cliente_id, inicio, hora_inicio, hora_fin) ` +
          `select '${org[lado]}', '${consultor[lado].id}', '${gente[lado].id}', c.id, '2026-01-01', '08:00', '17:00' from c returning id;`,
      );
    }
    const nombres = TABLAS.map((t) => `'${t}'`).join(", ");
    conId = psql(
      `select c.relname from pg_class c join pg_namespace n on n.oid = c.relnamespace ` +
        `join pg_attribute a on a.attrelid = c.oid and a.attname = 'id' and a.attnum > 0 and not a.attisdropped ` +
        `where n.nspname = 'public' and c.relname in (${nombres}) order by 1;`,
    )
      .split("\n")
      .filter((l) => l.trim() !== "") as Tabla[];
  });

  // LA LIMPIEZA SE COMPRUEBA, Y NO SE LE CREE AL «no explotó» (hallazgo 6 de
  // la ronda 1 de Thibaut sobre el tramo 7, 30/11/2026). Tenía dos agujeros,
  // los dos verificados leyendo este mismo bloque antes de tocarlo:
  //
  //   1. El `DELETE` de cada cuenta ignoraba por completo la respuesta. Un 401,
  //      un 500 o un 503 dejaban la cuenta VIVA y la suite terminaba en verde,
  //      contradiciendo lo que afirma de sí misma. Es la familia de B5 en la
  //      batería que no se había tocado.
  //   2. Los dos bloques estaban encadenados: `psql()` usa `execFileSync`, que
  //      lanza si el proceso sale con error, así que un fallo al borrar la
  //      organización A hacía que el bucle de las cuentas NO SE EJECUTARA. El
  //      resto de un fallo era más resto.
  //
  // Ahora son bloques INDEPENDIENTES, cada respuesta se comprueba, y al final
  // se mira el ESTADO —no la respuesta— para decidir si quedó resto: se cuenta
  // en la base y en `auth.users`, que es la prueba de que el borrado ocurrió y
  // no solo de que la petición no falló. Cualquier resto es fallo de la suite.
  afterAll(async () => {
    const problemas: string[] = [];
    const porque = (e: unknown): string => (e instanceof Error ? e.message : String(e));

    // Bloque 1 · la base. Cada lado por separado: un fallo en A no se lleva a B.
    for (const lado of ["a", "b"] as const) {
      if (!org[lado]) continue;
      try {
        // Los parámetros que el disparador de HU-07.1 le crea a toda organización
        // van antes que ella: la llave foránea la retiene.
        // La asignación va la primera: retiene los roles y el cliente. No tiene
        // avisos, que no se podrían quitar (HU-06.CA-13): esta suite no registra.
        psql(
          `delete from public.asignacion where organizacion_id = '${org[lado]}'; ` +
            `delete from public.cliente where organizacion_id = '${org[lado]}'; ` +
            `delete from public.usuario_rol where organizacion_id = '${org[lado]}'; ` +
            `delete from public.usuario where organizacion_id = '${org[lado]}'; ` +
            `delete from public.parametro where organizacion_id = '${org[lado]}'; ` +
            `delete from public.organizacion where id = '${org[lado]}';`,
        );
      } catch (e) {
        problemas.push(`no se pudo borrar la organización ${lado.toUpperCase()} (${org[lado]}): ${porque(e)}`);
      }
    }

    // Bloque 2 · las cuentas del servicio. Independiente del anterior a propósito.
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

    // Bloque 3 · el estado, que es lo único que prueba que se borró. Se lee por
    // `psql` y no por el servicio: así la comprobación no depende de la misma
    // vía que pudo fallar, y `auth.users` es donde el servicio guarda la cuenta.
    try {
      const ids = cuentas.map((id) => `'${id}'`).join(", ");
      if (ids) {
        const vivas = psql(`select count(*) from auth.users where id in (${ids});`).trim();
        if (vivas !== "0") problemas.push(`quedaron ${vivas} cuentas de autenticación sin borrar`);
      }
      for (const lado of ["a", "b"] as const) {
        if (!org[lado]) continue;
        const quedan = psql(
          `select count(*) from public.organizacion where id = '${org[lado]}';`,
        ).trim();
        if (quedan !== "0") {
          problemas.push(`quedó la organización ${lado.toUpperCase()} (${org[lado]}) sin borrar`);
        }
      }
    } catch (e) {
      problemas.push(`no se pudo comprobar si quedó resto: ${porque(e)}`);
    }

    if (problemas.length > 0) {
      throw new Error(
        "La limpieza de esta suite dejó resto, así que la suite NO puede darse por buena: "
        + "lo que queda contamina la corrida siguiente.\n  · "
        + problemas.join("\n  · "),
      );
    }
  });

  it("P1 las tablas del módulo tienen dato en LAS DOS organizaciones (sin esto, «ninguna ajena» no probaría nada)", () => {
    const sinDato: string[] = [];
    for (const tabla of TABLAS) {
      const columna = columnaDeOrganizacion(tabla);
      for (const lado of ["a", "b"] as const) {
        const cuantas = Number(
          psql(`select count(*) from public.${tabla} where ${columna} = '${org[lado]}';`),
        );
        if (cuantas < 1) sinDato.push(`${tabla} en ${lado.toUpperCase()}`);
      }
    }
    expect(sinDato).toEqual([]);
  });

  it("P2 el recorrido de buscarPorId sale del catálogo y no está vacío", () => {
    expect(conId.length).toBeGreaterThan(0);
    expect(conId.every((t) => (TABLAS as readonly string[]).includes(t))).toBe(true);
  });

  for (const lado of ["a", "b"] as const) {
    const otro = lado === "a" ? "b" : "a";

    it(`S.${lado} por cada tabla del módulo llegan filas propias, y ninguna de ${otro.toUpperCase()}`, async () => {
      const { cliente, identidad } = await dentro(lado);
      expect(identidad.organizacionId).toBe(org[lado]);
      for (const tabla of TABLAS) {
        const llegan = await filasQueLlegan(cliente, identidad, tabla);
        // El positivo: si no llegara ninguna, el negativo de abajo no probaría nada.
        expect(llegan.length, `${tabla}: no llegó ninguna fila propia`).toBeGreaterThan(0);
        // El negativo: ninguna de las que llegan es de la otra organización.
        expect(llegan.filter((o) => o === org[otro]), `${tabla}: llegó una fila ajena`).toEqual([]);
        // Y todas son de la propia: no basta con que no haya ajenas conocidas.
        expect(new Set(llegan), `${tabla}: llegó una fila de otra organización`).toEqual(
          new Set([org[lado]]),
        );
      }
    });
  }

  it("D1 una fila ajena por su identificador responde EXACTAMENTE lo mismo que una que no existe", async () => {
    const { cliente, identidad } = await dentro("a");
    const inexistente = randomUUID();
    for (const tabla of conId) {
      const idAjeno = idDe(tabla, "b");
      const ajena = await buscarPorId(cliente, identidad, tabla, idAjeno);
      const noExiste = await buscarPorId(cliente, identidad, tabla, inexistente);
      expect(ajena, `${tabla}: la fila ajena no respondió como inexistente`).toEqual(NO_EXISTE);
      expect(ajena, `${tabla}: la respuesta de lo ajeno difiere de la de lo inexistente`).toEqual(
        noExiste,
      );
    }
  });

  it("D2 control de D1: la fila propia por su identificador sí se recibe", async () => {
    const { cliente, identidad } = await dentro("a");
    for (const tabla of conId) {
      const idPropio = idDe(tabla, "a");
      const propia = await buscarPorId(cliente, identidad, tabla, idPropio);
      expect(propia, `${tabla}: no se recibió la fila propia`).toMatchObject({
        estado: "encontrado",
      });
    }
  });

  // HU-06.4 · Lo que la pantalla del consultor lee por la API de verdad: que la
  // consulta con su cliente y sus avisos dentro existe, y que las reglas de la
  // base la dejan pasar. El cliente falso de la prueba unitaria no lo puede ver.
  // LÍMITE: aquí los avisos llegan vacíos; un aviso sembrado no se podría quitar.
  for (const lado of ["a", "b"] as const) {
    it(`C1.${lado} el consultor lee su asignación con el alias y la zona de su cliente, sus avisos y su margen`, async () => {
      const { cliente, identidad } = await dentro(lado, consultor);
      expect(await asignacionesDelConsultor(cliente, identidad)).toEqual([
        expect.objectContaining({
          id: asignacion[lado],
          aliasDelCliente: `Cliente ${lado.toUpperCase()}`,
          zonaHorariaDelCliente: lado === "a" ? "America/Panama" : "America/Lima",
          inicio: "2026-01-01", fin: null, horaInicio: "08:00:00", horaFin: "17:00:00",
          diasLaborables: [1, 2, 3, 4, 5],
        }),
      ]);
      expect(await avisosDelConsultor(cliente, identidad, ["2026-12-01", "2026-12-02"])).toEqual([]);
      // Mañana ya rige el margen que el arranque sembró con la fecha de hoy.
      expect(await margenVigente(cliente, new Date(Date.now() + 24 * 3600 * 1000))).toBe(60);
    });
  }

  it("C2 quien no es el consultor no recibe la asignación como suya, ni el margen", async () => {
    const { cliente, identidad } = await dentro("a");
    // Su supervisor y dirección la VE (D2), pero no es su consultor.
    expect(await asignacionesDelConsultor(cliente, identidad)).toEqual([]);
    await expect(margenVigente(cliente, new Date())).rejects.toThrow(/No se pudo leer el margen/);
  });
});
