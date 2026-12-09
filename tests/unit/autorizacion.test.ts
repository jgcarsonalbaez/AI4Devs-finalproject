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
  FUERA_DE_LA_AUTORIZACION,
  OPERACIONES,
  ROLES,
  SIN_PERMISO,
  SIN_SESION,
  accionesDelServidor,
  misRoles,
  necesitaRoles,
  pasaPorLaAutorizacion,
  puede,
  rutaDeArchivo,
  type QuienPregunta,
  type Relacion,
  type Rol,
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

  it("N1 una operación que su rol NO permite devuelve falta de permiso, en español y con el código 403", () => {
    expect(puede(supervisor, "registrar el aviso", "propio")).toBe(SIN_PERMISO);
    // Qué es esa respuesta, comprobado sobre la constante que se devolvió.
    // OJO CON LO QUE ESTE CASO PRUEBA Y LO QUE NO: prueba que la DECISIÓN lleva
    // el código 403 y el mensaje, no que la respuesta HTTP sea un 403 — eso
    // depende de una pantalla que todavía no existe (HU-02.3), y el límite está
    // escrito en `ErrorSinPermiso`. El título decía «responde ... con 403» y
    // eso se leía como lo segundo: ronda 1 del tramo 6, hallazgo 1 de la
    // corrida 1 y 2 de la corrida 2.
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

  it("P6b la regla que se escribió antes que su operación vale igual con la operación construida", () => {
    // «Registrar el aviso» tuvo su regla desde HU-02.2 y su acción desde
    // HU-06.4. Es lo que pedía el límite declarado del requisito: la regla
    // queda escrita y se prueba cuando la operación se construya.
    expect(OPERACIONES.find((o) => o.nombre === "registrar el aviso")).toMatchObject({
      construida: true, archivo: "app/(dentro)/inicio/acciones.ts", roles: ["consultor"], alcance: "propio",
    });
    expect(puede(consultor, "registrar el aviso", "propio")).toEqual({ estado: "permitido" });
  });

  it("P15 necesitaRoles dice sí exactamente cuando la decisión los mira, operación por operación", () => {
    // La compuerta lee los roles de la base solo si `necesitaRoles` dice sí, y
    // cuando dice no le pasa a `puede` una lista vacía. Ese atajo solo es
    // honesto si las dos condiciones son LA MISMA, y eso se comprueba aquí para
    // todas las operaciones del catálogo, no para las que se nos ocurran.
    // Hallazgo 4 de la corrida 2 de la ronda 1 del tramo 6.
    for (const o of OPERACIONES) {
      expect(necesitaRoles(o.nombre)).toBe(o.roles !== "cualquiera");
    }
    // Y hay operaciones de las dos clases: si todas fueran de «cualquiera», el
    // bucle de arriba pasaría sin probar la mitad interesante.
    expect(OPERACIONES.some((o) => o.roles === "cualquiera")).toBe(true);
    expect(OPERACIONES.some((o) => o.roles !== "cualquiera")).toBe(true);
    // Una operación que no está en el catálogo se detiene, no contesta «no».
    expect(() => necesitaRoles("borrar la organización")).toThrow(/no está en el catálogo/i);
  });

  it("P16 control de P15: donde no se leen los roles, la respuesta de `puede` no depende de ellos", () => {
    // POR QUÉ P15 NO BASTA, y lo cazó la revisión interna del paso 7 (29/11/2026):
    // P15 compara `necesitaRoles` con la expresión que ES su implementación, así
    // que es tautológico y no fija la propiedad que la compuerta de verdad usa.
    // La compuerta le pasa a `puede` una lista VACÍA cuando no leyó los roles, y
    // eso solo es honesto si la respuesta no depende de ellos. Esa es una
    // propiedad de COMPORTAMIENTO, y es la que se comprueba aquí: si mañana
    // `puede` mirara los roles por otra razón —al resolver el alcance, por
    // ejemplo—, P15 seguiría verde y la compuerta decidiría con una lista que no
    // es la de la persona.
    const conjuntos: readonly (readonly Rol[])[] = [
      [], ["consultor"], ["supervisor"], ["direccion"], ["supervisor", "consultor"], [...ROLES],
    ];
    const sinRoles = OPERACIONES.filter((o) => !o.excepcion && !necesitaRoles(o.nombre));
    for (const o of sinRoles) {
      const relaciones: (Relacion | undefined)[] =
        o.alcance === "ninguno" ? [undefined] : ["propio", "supervisado", "organizacion", "ajeno"];
      for (const relacion of relaciones) {
        const conVacia = puede({ ...identidad, roles: [] }, o.nombre, relacion);
        for (const roles of conjuntos) {
          expect(puede({ ...identidad, roles }, o.nombre, relacion)).toBe(conVacia);
        }
      }
    }
    // Y hay operaciones que entran en el bucle: con cero, el bucle de arriba
    // pasaría sin mirar nada, que es el defecto de familia que este proyecto
    // persigue.
    expect(sinRoles.length).toBeGreaterThanOrEqual(3);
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
  // Cada acción con SU ARCHIVO, y el cruce por el par. Antes se cruzaba solo por
  // el nombre: una acción nueva en otro archivo, con el nombre de una ya
  // catalogada y sin pasar por la autorización, pasaba N10 y P10 con la fila de
  // la otra, y N11 miraba el archivo de esa fila. Hallazgo 2 de la ronda 2 del
  // tramo 10; visto el 09/12/2026 con una homónima temporal en `app/page.tsx`:
  // 32 de 32 en verde antes, N10 en rojo nombrándola después.
  const accionesDelCodigo = delApp.flatMap(({ rel, texto }) =>
    accionesDelServidor(texto).map((accion) => ({ archivo: `app/${rel}`, accion })),
  );
  const nombrar = (a: { archivo: string; accion: string }) => `${a.archivo} · ${a.accion}`;

  const construidas = OPERACIONES.filter((o) => o.construida);

  it("P9 toda ruta que la aplicación expone tiene su fila en el catálogo", () => {
    // La fila vale por su RUTA, sea su clase «pagina» o «interna». Antes se
    // exigía «pagina», y eso daba por sentado que solo las páginas tienen
    // ruta: HU-07.3 trajo una operación interna CON ruta —la que el
    // disparador llama—, y con la condición vieja no había forma de
    // declararla sin llamarla página, que es mentir sobre lo que es.
    // Lo que el control mide no se debilita: sigue siendo que ninguna ruta del
    // código se salte el catálogo. Lo que se quita es una condición sobre la
    // CLASE que no era parte de lo que medía.
    const sinFila = rutasDelCodigo.filter(
      (r) => !construidas.some((o) => o.clase !== "accion" && o.ruta === r),
    );
    expect(sinFila).toEqual([]);
    // Y hay rutas de verdad: si el recorrido no encontrara ninguna, la
    // comprobación de arriba pasaría sin mirar nada.
    expect(rutasDelCodigo.length).toBeGreaterThanOrEqual(3);
  });

  it("N10 toda acción del servidor tiene su fila en el catálogo", () => {
    const sinFila = accionesDelCodigo.filter(
      (a) => !construidas.some((o) => o.clase === "accion" && o.accion === a.accion && o.archivo === a.archivo),
    );
    expect(sinFila.map(nombrar)).toEqual([]);
    expect(accionesDelCodigo.length).toBeGreaterThanOrEqual(2);
  });

  it("P10 y al revés: toda fila construida del catálogo existe en el código (sin huérfanas)", () => {
    // El cruce en las dos direcciones: P9 caza lo que se salta el catálogo, y
    // esta caza una fila que quedó nombrando algo que ya no está.
    //
    // ⚠️ SE CRUZA POR LO QUE LA FILA DECLARA, NO POR SU CLASE. Antes decía
    // «si es pagina, por ruta; si no, por acción», y eso dejaba sin cruzar una
    // fila interna CON ruta —la de la ejecución recurrente, HU-07.3—: se
    // buscaba su `accion`, que es indefinida, y la fila salía huérfana
    // siempre. El cruce tiene que mirar lo mismo en las dos direcciones, o uno
    // de los dos lados afirma más de lo que comprueba.
    const huerfanas = construidas.filter((o) => {
      if (o.ruta !== undefined) return !rutasDelCodigo.includes(o.ruta);
      if (o.accion !== undefined) {
        return !accionesDelCodigo.some((a) => a.accion === o.accion && a.archivo === o.archivo);
      }
      // Ni ruta ni acción: no hay nada en el código con que cruzarla, así que
      // no se puede decir que exista. Se cuenta como huérfana en vez de
      // pasarla por alto — un cruce que calla lo que no sabe comprobar es el
      // que aparenta más de lo que dice.
      return true;
    });
    expect(huerfanas.map((o) => o.nombre)).toEqual([]);
    // Y el cruce mira filas de verdad: si `construidas` quedara vacía, lo de
    // arriba pasaría sin comprobar nada.
    expect(construidas.length).toBeGreaterThanOrEqual(4);
  });

  it("N11 toda operación construida pasa por el lugar de autorización, salvo las excepciones por nombre", () => {
    const fuera = construidas
      .filter((o) => !o.excepcion)
      .filter((o) => !pasaPorLaAutorizacion(leer(o.archivo!), o.accion))
      .map((o) => o.nombre);
    expect(fuera).toEqual([]);
  });

  it("P11 las operaciones que NO pasan por el lugar de autorización son exactamente las enumeradas", () => {
    // ENUMERADAS, NO CONTADAS. Este caso pedía `length >= 2`, y con eso una
    // TERCERA operación podía declararse con `excepcion: "la entrada"` y
    // `porLaAutorizacion: false`, saltarse la compuerta y quedar todo en verde:
    // N11 la excluye por tener excepción y P6 solo mira que el nombre sea uno
    // de los dos. Rompía «Hay dos excepciones y no hay más». Hallazgo 3 de la
    // corrida 1 de la ronda 1 del tramo 6.
    const saltan = OPERACIONES.filter((o) => o.excepcion !== null || !o.porLaAutorizacion)
      .map((o) => o.nombre)
      .sort();
    expect(saltan).toEqual([...FUERA_DE_LA_AUTORIZACION].sort());
    // Cada una dice CUÁL de las dos excepciones del requisito es.
    for (const nombre of FUERA_DE_LA_AUTORIZACION) {
      const o = OPERACIONES.find((x) => x.nombre === nombre);
      expect(o).toBeDefined();
      expect(EXCEPCIONES).toContain(o!.excepcion);
      expect(o!.porLaAutorizacion).toBe(false);
    }
    // Y QUÉ OPERACIÓN ES CADA EXCEPCIÓN, no solo que las dos estén
    // representadas. Enumerar la lista sin atar su contenido dejaba el hueco a
    // dos líneas del mismo fichero: una operación más con `excepcion: "la
    // entrada"` y su nombre añadido a la lista pasaba los 31 casos. Ahora cada
    // excepción dice exactamente de qué operaciones se compone, así que una
    // tercera que se declare «la entrada» rompe este caso aunque se añada a la
    // lista. Lo cazó la revisión interna del paso 7 (29/11/2026).
    const porExcepcion = new Map<string, string[]>();
    for (const nombre of FUERA_DE_LA_AUTORIZACION) {
      const o = OPERACIONES.find((x) => x.nombre === nombre)!;
      porExcepcion.set(o.excepcion!, [...(porExcepcion.get(o.excepcion!) ?? []), nombre].sort());
    }
    expect(Object.fromEntries(porExcepcion)).toEqual({
      // La entrada son dos: la pantalla, que quien no ha entrado tiene que ver,
      // y la acción de entrar, que no puede pasar por la compuerta porque quien
      // entra todavía no tiene sesión ni roles.
      "la entrada": ["entrar", "ver la pantalla de entrada"],
      // La ejecución recurrente es UNA, y corre con la credencial del sistema.
      "la ejecución recurrente": ["la ejecución recurrente"],
    });
    // Y las dos del requisito están, ninguna de más.
    expect([...porExcepcion.keys()].sort()).toEqual([...EXCEPCIONES].sort());
  });

  it("N15 ningún módulo de acciones del servidor vive fuera de app/, que es lo único que se recorre", () => {
    // El recorrido de arriba solo mira `app/`. Una acción expuesta desde otro
    // sitio —`lib/`, por ejemplo— no entraría en el catálogo, no tendría fila y
    // N10/N11 seguirían pasando; y las celdas de HU-02.4 tampoco la cerrarían,
    // porque una operación que nadie descubre no genera celda. El alcance no
    // estaba declarado: ahora se declara Y se vigila. Hallazgo 2 de la corrida
    // 1 y 3 de la corrida 2 de la ronda 1 del tramo 6.
    // Lo que se salta es la carpeta `app` DE LA RAÍZ, no cualquiera con ese
    // nombre a cualquier profundidad: el recorrido del catálogo arranca en
    // RAIZ/app, así que un módulo en `lib/app/acciones.ts` quedaría fuera de los
    // dos y nadie lo vería. Lo cazó la revisión interna del paso 7 (29/11/2026).
    const SALTAR_SIEMPRE = ["node_modules", ".next", ".git", ".vercel"];
    const fuera: string[] = [];
    function recorrer(dir: string): void {
      for (const nombre of readdirSync(dir)) {
        if (SALTAR_SIEMPRE.includes(nombre)) continue;
        const ruta = join(dir, nombre);
        if (dir === RAIZ && nombre === "app") continue;
        if (statSync(ruta).isDirectory()) recorrer(ruta);
        else if (/\.(ts|tsx)$/.test(ruta) && accionesDelServidor(readFileSync(ruta, "utf8")).length > 0) {
          fuera.push(relative(RAIZ, ruta).split(sep).join("/"));
        }
      }
    }
    recorrer(RAIZ);
    expect(fuera).toEqual([]);
    // Y el control: el detector no está ciego. Sobre el módulo que SÍ tiene
    // acciones, encuentra las dos. Sin esto, un detector roto daría la lista
    // vacía de arriba y este caso pasaría sin mirar nada.
    expect(accionesDelServidor(leer("app/entrar/acciones.ts")).sort())
      .toEqual(["accionDeCerrar", "accionDeEntrar"]);
  });

  it("N16 la credencial del sistema solo la tocan los tres archivos de la ejecución recurrente", () => {
    // D-158 cuenta como cobertura que las operaciones de una persona actúan con
    // su sesión, y que la credencial del sistema —que salta las reglas por fila—
    // solo la usa la ejecución recurrente. Eso estaba buscado a mano y nada lo
    // vigilaba: un helper o una acción que empezara a construir ese cliente
    // dejaba todo en verde. Hallazgo 3 de la ronda 2 del tramo 10; visto fallar
    // el 09/12/2026 con una importación temporal en la acción de avisar.
    //
    // Qué cuenta como tocarla: nombrar la variable de entorno de la clave,
    // importar por CUALQUIER RUTA —alias, relativa, con extensión— los dos
    // módulos que la leen y la usan, importar algo del paquete con que se crea
    // ese cliente (`@supabase/supabase-js`, también con otro nombre; el de la
    // sesión viene de `@supabase/ssr`), o llamar a `createClient`. Un archivo
    // que solo importara un tipo de ese paquete también saldría: es el lado
    // seguro. Se recorre todo el código de la raíz, menos las pruebas, que la
    // tocan a propósito.
    // Corregido el mismo 09/12/2026 por la revisión interna de la ronda 2: el
    // patrón de importación solo veía el alias `@/lib/no-reportado/` y `./`, y
    // una importación relativa desde otra carpeta, o `createClient` importado
    // con otro nombre, dejaban N16 en verde (los dos vistos así, y en rojo
    // después).
    // LÍMITE: es una búsqueda en el texto, como N15. No ve un nombre de variable
    // armado en tiempo de ejecución ni una clave secreta pasada por otra
    // variable; lo segundo lo corta también el arranque, que rechaza una clave
    // secreta donde va la pública (`lib/sesion/entorno.ts`).
    const TOCA = [
      /CT_SERVICIO_CLAVE_SISTEMA/,
      /["'`][^"'`\n]*\b(?:cliente|entorno)-del-sistema(?:\.[cm]?[jt]sx?)?["'`]/,
      /["'`]@supabase\/supabase-js["'`]/,
      /\bcreateClient\s*\(/,
    ];
    const SALTAR_SIEMPRE = ["node_modules", ".next", ".git", ".vercel"];
    const tocan: string[] = [];
    function recorrer(dir: string): void {
      for (const nombre of readdirSync(dir)) {
        if (SALTAR_SIEMPRE.includes(nombre)) continue;
        if (dir === RAIZ && nombre === "tests") continue;
        const ruta = join(dir, nombre);
        if (statSync(ruta).isDirectory()) recorrer(ruta);
        else if (/\.(ts|tsx|js|jsx|mjs|cjs|mts|cts)$/.test(ruta)) {
          const texto = readFileSync(ruta, "utf8");
          if (TOCA.some((r) => r.test(texto))) tocan.push(relative(RAIZ, ruta).split(sep).join("/"));
        }
      }
    }
    recorrer(RAIZ);
    // La lista exacta, no un «al menos».
    const ESPERADOS = [
      "app/api/ejecucion/no-reportados/route.ts",
      "lib/no-reportado/cliente-del-sistema.ts",
      "lib/no-reportado/entorno-del-sistema.ts",
    ];
    expect(tocan.sort()).toEqual(ESPERADOS);
    // Y el control del detector, PATRÓN POR PATRÓN: que aparezcan los tres
    // archivos no lo prueba, porque cada uno sale por más de un patrón y uno
    // ciego quedaría tapado por otro (revisión interna de la ronda 2). Cada
    // patrón tiene que reconocer al menos uno de los esperados.
    const ciegos = TOCA.filter((r) => !ESPERADOS.some((a) => r.test(leer(a)))).map(String);
    expect(ciegos, "patrones de N16 que no reconocen ninguno de los archivos esperados").toEqual([]);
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
