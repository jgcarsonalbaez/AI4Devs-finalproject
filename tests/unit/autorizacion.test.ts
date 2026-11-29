// HU-02.2 · Autorización en el código, en un solo lugar.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el
// código» (HU-02.CA-2, CA-5, CA-7, CA-8, CA-9; D-67) y «Matriz de permisos»
// —su parte de OPERACIONES, una fila por ruta y por acción del servidor—.
// Cada pieza con un caso que pasa y uno que se rechaza.
//
// Las dos respuestas distintas son el corazón de este ticket, y se prueban
// por separado: un dato que la persona no puede ver responde como inexistente
// (D-67) y una operación que su rol no permite responde con mensaje de falta
// de permiso. Confundirlas es el defecto que estas pruebas vigilan.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { NO_EXISTE, type Identidad } from "@/lib/datos/separacion";
import {
  EXCEPCIONES,
  OPERACIONES,
  SIN_PERMISO,
  SIN_SESION,
  accionesDelServidor,
  misRoles,
  pasaPorLaAutorizacion,
  puede,
  rutaDeArchivo,
  type QuienPregunta,
} from "@/lib/autorizacion/permisos";

const ORG_A = "11111111-1111-4111-8111-111111111111";
const ORG_B = "22222222-2222-4222-8222-222222222222";
const YO = "44444444-4444-4444-8444-444444444444";

const identidad: Identidad = { usuarioId: YO, organizacionId: ORG_A };
const consultor: QuienPregunta = { ...identidad, roles: ["consultor"] };
const supervisor: QuienPregunta = { ...identidad, roles: ["supervisor"] };
const direccion: QuienPregunta = { ...identidad, roles: ["direccion"] };
// HU-02.CA-10: quien supervisa y además tiene asignación propia lleva los dos
// roles (D-88, punto 36). Es la situación que los datos de arranque traen.
const supervisorConAsignacion: QuienPregunta = { ...identidad, roles: ["supervisor", "consultor"] };

describe("puede: las dos respuestas distintas, que no se confunden", () => {
  it("P1 una operación que su rol permite se permite", () => {
    expect(puede(consultor, "ver el inicio")).toEqual({ estado: "permitido" });
    expect(puede(direccion, "cerrar la sesión")).toEqual({ estado: "permitido" });
  });

  it("N1 una operación que su rol NO permite responde falta de permiso, en español y con 403", () => {
    expect(puede(supervisor, "registrar el aviso", "propio")).toBe(SIN_PERMISO);
    // Qué es esa respuesta, comprobado sobre la constante que se devolvió.
    expect(SIN_PERMISO.codigo).toBe(403);
    expect(SIN_PERMISO.mensaje).toMatch(/permiso/i);
    // Y no se confunde con «no existe»: es la distinción que pide el requisito.
    expect(SIN_PERMISO.codigo).not.toBe(NO_EXISTE.codigo);
    expect(SIN_PERMISO.mensaje).not.toBe(NO_EXISTE.mensaje);
  });

  it("P2 quien supervisa y además es consultor sí puede lo del consultor (HU-02.CA-10)", () => {
    expect(puede(supervisorConAsignacion, "registrar el aviso", "propio")).toEqual({ estado: "permitido" });
  });

  it("N2 un dato que no puede ver responde como INEXISTENTE, no como falta de permiso (D-67)", () => {
    // El rol sí permite la operación; lo que falla es la relación con el dato.
    const r = puede(consultor, "registrar el aviso", "ajeno");
    expect(r).toBe(NO_EXISTE);
    expect(r).not.toBe(SIN_PERMISO);
    expect(NO_EXISTE.codigo).toBe(404);
  });

  it("P3 el orden es rol primero y dato después, y por eso no se filtra nada", () => {
    // A quien su rol no le permite la operación se le responde lo mismo
    // exista o no el dato: nunca aprende si el dato está ahí.
    expect(puede(supervisor, "registrar el aviso", "propio")).toBe(SIN_PERMISO);
    expect(puede(supervisor, "registrar el aviso", "ajeno")).toBe(SIN_PERMISO);
  });
});

describe("puede: la sesión y el alcance sobre el dato", () => {
  it("P4 una operación que no exige sesión se permite sin ella", () => {
    expect(puede(null, "ver la raíz")).toEqual({ estado: "permitido" });
  });

  it("N3 sin sesión, una operación que la exige responde «sin sesión», no «sin permiso»", () => {
    const r = puede(null, "ver el inicio");
    expect(r).toBe(SIN_SESION);
    expect(r).not.toBe(SIN_PERMISO);
    expect(r).not.toBe(NO_EXISTE);
  });

  it("P5 el alcance «propio» acepta lo propio y rechaza lo supervisado y lo de la organización", () => {
    expect(puede(consultor, "registrar el aviso", "propio")).toEqual({ estado: "permitido" });
    expect(puede(consultor, "registrar el aviso", "supervisado")).toBe(NO_EXISTE);
    expect(puede(consultor, "registrar el aviso", "organizacion")).toBe(NO_EXISTE);
  });

  it("N4 no se decide sobre un dato sin decir la relación, ni se pasa una relación donde no hay dato", () => {
    // Las dos direcciones del mismo error del lado seguro: antes de autorizar
    // sobre un dato hay que decir qué relación tiene con quien pregunta, y una
    // operación sin dato no admite una relación que nadie va a mirar.
    expect(() => puede(consultor, "registrar el aviso")).toThrow(/relación/i);
    expect(() => puede(consultor, "ver el inicio", "propio")).toThrow(/no actúa sobre un dato/i);
  });
});

describe("puede: nada se permite por omisión", () => {
  it("N5 una operación que no está en el catálogo no se permite: se detiene", () => {
    expect(() => puede(consultor, "borrar la organización")).toThrow(/no está en el catálogo/i);
  });

  it("N6 las dos excepciones no se deciden aquí: preguntar por ellas se detiene", () => {
    // Tienen fila porque el requisito lo exige, pero por definición no pasan
    // por este lugar: la entrada no puede (quien entra no tiene sesión ni
    // roles) y la ejecución recurrente corre con la credencial del sistema.
    // Preguntar por ellas aquí es un error de programación, no una respuesta.
    expect(() => puede(direccion, "la ejecución recurrente")).toThrow(/excepción/i);
    expect(() => puede(null, "ver la pantalla de entrada")).toThrow(/excepción/i);
    expect(() => puede(consultor, "entrar")).toThrow(/excepción/i);
  });

  it("P6b una regla escrita antes que su operación sí se decide: para eso se escribe", () => {
    // «Registrar el aviso» no existe hasta HU-06.3, y su regla ya se decide
    // hoy. Es lo que pide el límite declarado del requisito: la regla queda
    // escrita y se prueba cuando la operación se construya.
    expect(OPERACIONES.find((o) => o.nombre === "registrar el aviso")?.construida).toBe(false);
    expect(puede(consultor, "registrar el aviso", "propio")).toEqual({ estado: "permitido" });
  });

  it("P6 el catálogo no tiene nombres repetidos y sus dos excepciones son las del requisito", () => {
    const nombres = OPERACIONES.map((o) => o.nombre);
    expect(new Set(nombres).size).toBe(nombres.length);
    expect([...EXCEPCIONES]).toEqual(["la entrada", "la ejecución recurrente"]);
    // Toda fila marcada como excepción nombra una de las dos, y ninguna otra
    // fila se salta el lugar de autorización.
    for (const o of OPERACIONES) {
      if (o.excepcion) expect(EXCEPCIONES).toContain(o.excepcion);
      else expect(o.porLaAutorizacion).toBe(true);
    }
  });
});

describe("misRoles: los roles de quien pregunta salen de la base, por el módulo de separación", () => {
  type Crudo = { data: unknown; error: { message: string } | null };

  function clienteFalso(resultado: Crudo) {
    const anotado = { tabla: "", columnas: "", filtros: [] as [string, string][] };
    const consulta = {
      eq(columna: string, valor: string) {
        anotado.filtros.push([columna, valor]);
        return consulta;
      },
      then<R>(alCumplirse: (v: Crudo) => R): PromiseLike<R> {
        return Promise.resolve(alCumplirse(resultado));
      },
    };
    const cliente = {
      from(tabla: string) {
        anotado.tabla = tabla;
        return {
          select(columnas = "*") {
            anotado.columnas = columnas;
            return consulta;
          },
        };
      },
    };
    return { cliente, anotado };
  }

  it("P7 lee usuario_rol filtrado por su organización y por su propio usuario", async () => {
    const { cliente, anotado } = clienteFalso({
      data: [{ rol: "supervisor" }, { rol: "consultor" }],
      error: null,
    });
    expect(await misRoles(cliente, identidad)).toEqual(["supervisor", "consultor"]);
    expect(anotado.tabla).toBe("usuario_rol");
    expect(anotado.filtros).toEqual([
      ["organizacion_id", ORG_A],
      ["usuario_id", YO],
    ]);
  });

  it("N7 un rol que no es de los tres no se acepta, y sin filas la lista queda vacía", async () => {
    const { cliente } = clienteFalso({ data: [{ rol: "administrador" }, { rol: "consultor" }], error: null });
    expect(await misRoles(cliente, identidad)).toEqual(["consultor"]);
    const vacio = clienteFalso({ data: [], error: null });
    expect(await misRoles(vacio.cliente, identidad)).toEqual([]);
  });

  it("N8 un error de la base no se devuelve como «sin roles»: se informa con mensaje nuestro", async () => {
    const { cliente } = clienteFalso({ data: null, error: { message: "detalle interno del motor" } });
    // Devolver «sin roles» sería negar permisos por una falla pasajera, y peor,
    // con el mismo texto que un permiso de verdad ausente.
    await expect(misRoles(cliente, identidad)).rejects.toThrow(/No se pudieron leer tus permisos/);
  });

  it("N9 sin una organización válida no se leen roles: lo corta el módulo de separación", async () => {
    const { cliente } = clienteFalso({ data: [], error: null });
    await expect(misRoles(cliente, { usuarioId: YO, organizacionId: "" })).rejects.toThrow(
      /sin la organización/i,
    );
  });

  it("P8 la organización de otra persona no cambia el filtro: el filtro es siempre el de quien pregunta", async () => {
    const { cliente, anotado } = clienteFalso({ data: [{ rol: "direccion" }], error: null });
    await misRoles(cliente, { usuarioId: YO, organizacionId: ORG_B });
    expect(anotado.filtros).toEqual([
      ["organizacion_id", ORG_B],
      ["usuario_id", YO],
    ]);
  });
});

describe("matriz de permisos, parte de operaciones: ninguna ruta ni acción se salta el catálogo", () => {
  const RAIZ = join(__dirname, "..", "..");
  const APP = join(RAIZ, "app");

  function archivos(dir: string): string[] {
    let salida: string[] = [];
    for (const nombre of readdirSync(dir)) {
      const ruta = join(dir, nombre);
      if (statSync(ruta).isDirectory()) salida = salida.concat(archivos(ruta));
      else salida.push(ruta);
    }
    return salida;
  }

  const delApp = archivos(APP).map((ruta) => ({
    rel: relative(APP, ruta).split(sep).join("/"),
    texto: /\.(ts|tsx)$/.test(ruta) ? readFileSync(ruta, "utf8") : "",
  }));

  const rutasDelCodigo = delApp
    .map(({ rel }) => rutaDeArchivo(rel))
    .filter((r): r is string => r !== null);
  const accionesDelCodigo = delApp.flatMap(({ texto }) => accionesDelServidor(texto));

  const construidas = OPERACIONES.filter((o) => o.construida);

  it("P9 toda ruta que la aplicación expone tiene su fila en el catálogo", () => {
    const sinFila = rutasDelCodigo.filter(
      (r) => !construidas.some((o) => o.clase === "pagina" && o.ruta === r),
    );
    expect(sinFila).toEqual([]);
    // Y hay rutas de verdad: si el recorrido no encontrara ninguna, la
    // comprobación de arriba pasaría sin mirar nada.
    expect(rutasDelCodigo.length).toBeGreaterThanOrEqual(3);
  });

  it("N10 toda acción del servidor tiene su fila en el catálogo", () => {
    const sinFila = accionesDelCodigo.filter(
      (a) => !construidas.some((o) => o.clase === "accion" && o.accion === a),
    );
    expect(sinFila).toEqual([]);
    expect(accionesDelCodigo.length).toBeGreaterThanOrEqual(2);
  });

  it("P10 y al revés: toda fila construida del catálogo existe en el código (sin huérfanas)", () => {
    // El cruce en las dos direcciones: la de arriba caza lo que se salta el
    // catálogo, y esta caza una fila que quedó nombrando algo que ya no está.
    const huerfanas = construidas.filter((o) =>
      o.clase === "pagina" ? !rutasDelCodigo.includes(o.ruta!) : !accionesDelCodigo.includes(o.accion!),
    );
    expect(huerfanas.map((o) => o.nombre)).toEqual([]);
  });

  it("N11 toda operación construida pasa por el lugar de autorización, salvo las excepciones por nombre", () => {
    const fuera = construidas
      .filter((o) => !o.excepcion)
      .filter((o) => !pasaPorLaAutorizacion(leer(o.archivo!), o.accion))
      .map((o) => o.nombre);
    expect(fuera).toEqual([]);
  });

  it("P11 control: las excepciones son las que de verdad no pasan por ahí, y se sabe por qué", () => {
    const excepciones = construidas.filter((o) => o.excepcion);
    expect(excepciones.length).toBeGreaterThanOrEqual(2);
    for (const o of excepciones) expect(o.porLaAutorizacion).toBe(false);
  });

  function leer(archivo: string): string {
    return readFileSync(join(RAIZ, archivo), "utf8");
  }
});

describe("los dos detectores, con sus controles", () => {
  it("P12 rutaDeArchivo saca la ruta de una página y el grupo entre paréntesis no cuenta", () => {
    expect(rutaDeArchivo("page.tsx")).toBe("/");
    expect(rutaDeArchivo("entrar/page.tsx")).toBe("/entrar");
    expect(rutaDeArchivo("(dentro)/inicio/page.tsx")).toBe("/inicio");
    expect(rutaDeArchivo("(dentro)/reportes/[fecha]/page.tsx")).toBe("/reportes/[fecha]");
  });

  it("N12 control: lo que no expone una ruta devuelve nada", () => {
    expect(rutaDeArchivo("layout.tsx")).toBeNull();
    expect(rutaDeArchivo("(dentro)/salir.tsx")).toBeNull();
    expect(rutaDeArchivo("entrar/acciones.ts")).toBeNull();
    expect(rutaDeArchivo("globals.css")).toBeNull();
    // Una ruta de API también expone una operación, y se reconoce.
    expect(rutaDeArchivo("api/aviso/route.ts")).toBe("/api/aviso");
  });

  it("P13 accionesDelServidor nombra las funciones exportadas de un fichero del servidor", () => {
    const codigo = '"use server";\nexport async function accionDeEntrar() {}\nexport async function accionDeCerrar() {}\n';
    expect(accionesDelServidor(codigo)).toEqual(["accionDeEntrar", "accionDeCerrar"]);
  });

  it("N13 control: sin la marca del servidor no hay acciones, y una función sin exportar tampoco cuenta", () => {
    expect(accionesDelServidor("export async function noEsAccion() {}")).toEqual([]);
    expect(accionesDelServidor('"use server";\nasync function interna() {}')).toEqual([]);
    expect(accionesDelServidor("'use server'\nexport async function conComillaSimple() {}")).toEqual([
      "conComillaSimple",
    ]);
  });

  it("P14 pasaPorLaAutorizacion ve la llamada al lugar de autorización, y su control", () => {
    expect(pasaPorLaAutorizacion('await exigirPermiso("ver el inicio");')).toBe(true);
    expect(pasaPorLaAutorizacion("const x = 1; // sin autorización")).toBe(false);
  });

  it("N14 con el nombre de la acción, mira SOLO el trozo de esa función", () => {
    // Es la diferencia que importa: un fichero con dos acciones, donde solo
    // una llama al lugar de autorización. Mirando el fichero entero las dos
    // pasarían, y una de ellas se habría saltado la compuerta.
    const codigo = [
      '"use server";',
      "export async function conPermiso() {",
      '  await exigirPermiso("cerrar la sesión");',
      "}",
      "export async function sinPermiso() {",
      "  return null;",
      "}",
      "",
    ].join("\n");
    expect(pasaPorLaAutorizacion(codigo)).toBe(true);
    expect(pasaPorLaAutorizacion(codigo, "conPermiso")).toBe(true);
    expect(pasaPorLaAutorizacion(codigo, "sinPermiso")).toBe(false);
    expect(pasaPorLaAutorizacion(codigo, "noExiste")).toBe(false);
  });
});
