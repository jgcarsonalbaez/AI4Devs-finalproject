// HU-02.2 · Autorización en el código: el único lugar que decide qué puede
// cada rol, y el catálogo de las operaciones que la aplicación expone.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el
// código» (HU-02.CA-2, CA-5, CA-7, CA-8, CA-9; D-67) y «Matriz de permisos»,
// cuya parte de OPERACIONES —una fila por ruta y por acción del servidor— es
// de este ticket.
// Pruebas: tests/unit/autorizacion.test.ts.
//
// Este fichero es PURO a propósito: no importa nada de Next ni toca la base,
// así que la decisión se puede probar entera sin levantar nada. La compuerta
// que la usa —con el desvío, el 404 y el mensaje— vive en
// lib/autorizacion/exigir.ts, y los roles de quien pregunta salen de la base
// por `misRoles`, que consulta por el módulo de separación (HU-03.2) y no por
// su cuenta.
//
// LAS DOS RESPUESTAS DISTINTAS, que es lo que pide el requisito:
//   · Dato que la persona no puede ver —de otra organización, de otro
//     consultor, de los supervisados de otro—: responde igual que si no
//     existiera (D-67). Se reutiliza NO_EXISTE del módulo de separación, para
//     que esa respuesta sea UNA en todo el sistema y no dos parecidas.
//   · Operación que su rol no permite: responde con un mensaje en español que
//     dice que no tiene permiso, y no deja ningún cambio.
//
// POR QUÉ SE PREGUNTA PRIMERO POR EL ROL Y DESPUÉS POR EL DATO. La respuesta
// del rol no depende del dato, así que darla primero no revela nada de él. Al
// revés sí: a quien su rol no le permite la operación se le estaría
// contestando «no existe» o «no tienes permiso» según si el dato está ahí, y
// eso es justo lo que D-67 quiere evitar. El caso P3 de la prueba lo fija.
//
// NADA SE PERMITE POR OMISIÓN. Una operación que no está en el catálogo no se
// decide: se detiene con nuestro mensaje. Es el mismo criterio que la lista
// cerrada de tablas de HU-03.2 y que la comprobación de estructura: lo que no
// está declarado no pasa.
import {
  NO_EXISTE,
  consultar,
  type Filtrable,
  type Identidad,
  type VariasFilas,
} from "@/lib/datos/separacion";

/** Los tres roles del sistema. Una persona puede tener más de uno (D-56, HU-02.CA-10). */
export const ROLES = ["consultor", "supervisor", "direccion"] as const;
export type Rol = (typeof ROLES)[number];

/** Quién pregunta: su identidad, de la sesión vigente, y sus roles, de la base. */
export interface QuienPregunta extends Identidad {
  roles: readonly Rol[];
}

/**
 * Qué relación tiene el dato con quien pregunta. Son las situaciones de la
 * matriz de permisos, no los roles: el permiso depende también del dato.
 * `ajeno` cubre lo de otra organización y lo que está fuera de su alcance
 * dentro de la suya; las dos cosas responden igual (D-67).
 */
export type Relacion = "propio" | "supervisado" | "organizacion" | "ajeno";

/** Hasta dónde llega una operación sobre los datos. `ninguno`: no actúa sobre un dato. */
export type Alcance = "ninguno" | "propio" | "supervisados" | "organizacion";

const ALCANCES: Record<Exclude<Alcance, "ninguno">, readonly Relacion[]> = {
  propio: ["propio"],
  supervisados: ["propio", "supervisado"],
  organizacion: ["propio", "supervisado", "organizacion"],
};

/** Las dos excepciones que el requisito «Matriz de permisos» permite, por nombre. */
export const EXCEPCIONES = ["la entrada", "la ejecución recurrente"] as const;
export type Excepcion = (typeof EXCEPCIONES)[number];

/** Deja pasar. */
export const PERMITIDO = Object.freeze({ estado: "permitido" } as const);

/** No hay sesión y la operación la exige. Lo resuelve el desvío a la entrada. */
export const SIN_SESION = Object.freeze({
  estado: "sin-sesion",
  codigo: 401,
  mensaje: "Tu sesión no está abierta. Vuelve a entrar.",
} as const);

/** Su rol no permite la operación. Mensaje en español, y no se deja ningún cambio. */
export const SIN_PERMISO = Object.freeze({
  estado: "sin-permiso",
  codigo: 403,
  mensaje: "No tienes permiso para hacer esto.",
} as const);

export type Permiso = typeof PERMITIDO | typeof SIN_SESION | typeof SIN_PERMISO | typeof NO_EXISTE;

/** Una fila del catálogo: una ruta o una acción del servidor que la aplicación expone. */
export interface Operacion {
  /** Cómo se la nombra en el catálogo y en la matriz. Único. */
  nombre: string;
  clase: "pagina" | "accion" | "interna";
  /** La ruta, si es página. */
  ruta?: string;
  /** El nombre de la función exportada, si es acción del servidor. */
  accion?: string;
  /** El fichero que la expone, para que la prueba pueda leerlo. */
  archivo?: string;
  exige: "sesion" | "ninguna";
  /** Qué roles la pueden hacer. `cualquiera` no quiere decir sin sesión: eso lo dice `exige`. */
  roles: "cualquiera" | readonly Rol[];
  alcance: Alcance;
  /** Si pasa por este lugar. Falso solo en las dos excepciones del requisito. */
  porLaAutorizacion: boolean;
  /** Cuál de las dos excepciones es, si lo es. */
  excepcion: Excepcion | null;
  /** Si ya existe en el código. Una fila puede escribirse antes que su operación. */
  construida: boolean;
  /** De qué ticket es. */
  ticket: string;
}

/**
 * EL CATÁLOGO. Toda ruta y toda acción del servidor que la aplicación expone
 * tiene aquí su fila, y la prueba recorre el código en las dos direcciones:
 * lo que se salta el catálogo y la fila que quedó huérfana.
 *
 * Las filas con `construida: false` están escritas antes que su operación, a
 * propósito: el requisito «Autorización en el código» dice que la regla queda
 * escrita y se prueba cuando cada operación se construya, y el de la matriz
 * nombra la ejecución recurrente como excepción. Escribirlas hoy es lo que
 * permite probar la regla hoy; la prueba sabe que no debe encontrarlas en el
 * código.
 */
export const OPERACIONES: readonly Operacion[] = Object.freeze([
  {
    nombre: "ver la raíz",
    clase: "pagina",
    ruta: "/",
    archivo: "app/page.tsx",
    exige: "ninguna",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: true,
    excepcion: null,
    construida: true,
    ticket: "HU-01.3",
  },
  // La entrada es la primera de las dos excepciones del requisito: tiene fila,
  // pero no pasa por aquí. No puede: quien entra todavía no tiene sesión ni
  // roles. Se protege como dice «Sin sesión no se ve ni se registra nada».
  {
    nombre: "ver la pantalla de entrada",
    clase: "pagina",
    ruta: "/entrar",
    archivo: "app/entrar/page.tsx",
    exige: "ninguna",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: false,
    excepcion: "la entrada",
    construida: true,
    ticket: "HU-01.3",
  },
  {
    nombre: "entrar",
    clase: "accion",
    accion: "accionDeEntrar",
    archivo: "app/entrar/acciones.ts",
    exige: "ninguna",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: false,
    excepcion: "la entrada",
    construida: true,
    ticket: "HU-01.3",
  },
  {
    nombre: "ver el inicio",
    clase: "pagina",
    ruta: "/inicio",
    archivo: "app/(dentro)/inicio/page.tsx",
    exige: "sesion",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: true,
    excepcion: null,
    construida: true,
    ticket: "HU-01.3",
  },
  {
    nombre: "cerrar la sesión",
    clase: "accion",
    accion: "accionDeCerrar",
    archivo: "app/entrar/acciones.ts",
    exige: "sesion",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: true,
    excepcion: null,
    construida: true,
    ticket: "HU-01.3",
  },
  // La única operación de escritura de esta entrega, y todavía no existe: la
  // construye HU-06.3 en el tramo 8. Su regla ya está escrita y probada —solo
  // el consultor, y solo sobre lo propio—, que es lo que pide el límite
  // declarado del requisito.
  {
    nombre: "registrar el aviso",
    clase: "accion",
    accion: "accionDeAvisar",
    archivo: "",
    exige: "sesion",
    roles: ["consultor"],
    alcance: "propio",
    porLaAutorizacion: true,
    excepcion: null,
    construida: false,
    ticket: "HU-06.3",
  },
  // La segunda excepción del requisito. No es una ruta ni una acción de una
  // persona: corre sola, con la credencial del sistema, y no pasa por aquí
  // porque no hay quien pregunte. La construye HU-07.x.
  {
    nombre: "la ejecución recurrente",
    clase: "interna",
    exige: "ninguna",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: false,
    excepcion: "la ejecución recurrente",
    construida: false,
    ticket: "HU-07.4",
  },
]);

function operacion(nombre: string): Operacion {
  const o = OPERACIONES.find((x) => x.nombre === nombre);
  if (!o) {
    throw new Error(
      `La operación «${nombre}» no está en el catálogo de operaciones: nada se permite por omisión.`,
    );
  }
  return o;
}

/**
 * LA DECISIÓN. Devuelve una de cuatro respuestas y no mezcla dos de ellas.
 *
 * Se detiene, en vez de contestar, cuando la pregunta está mal hecha: una
 * operación que no está en el catálogo, una de las dos excepciones —que por
 * definición no se decide aquí—, o un dato sin su relación. Son errores de
 * programación, no respuestas para quien pregunta, y callarlos sería permitir
 * por omisión.
 */
export function puede(
  quien: QuienPregunta | null,
  nombre: string,
  relacion?: Relacion,
): Permiso {
  const op = operacion(nombre);
  if (op.excepcion) {
    throw new Error(
      `La operación «${nombre}» es la excepción «${op.excepcion}» y no pasa por el lugar de autorización.`,
    );
  }
  if (op.alcance === "ninguno" && relacion !== undefined) {
    throw new Error(`La operación «${nombre}» no actúa sobre un dato: no se le pasa una relación.`);
  }
  if (op.alcance !== "ninguno" && relacion === undefined) {
    throw new Error(
      `La operación «${nombre}» actúa sobre un dato: hay que decir la relación de ese dato con quien pregunta.`,
    );
  }
  if (op.exige === "sesion" && !quien) return SIN_SESION;
  if (op.roles !== "cualquiera") {
    const suyos = quien?.roles ?? [];
    if (!op.roles.some((r) => suyos.includes(r))) return SIN_PERMISO;
  }
  if (op.alcance !== "ninguno" && !ALCANCES[op.alcance].includes(relacion as Relacion)) {
    return NO_EXISTE;
  }
  return PERMITIDO;
}

/** Si una operación se puede decidir aquí sin tocar la base ni la sesión. */
export function sePuedeDecidirSola(nombre: string): boolean {
  const op = operacion(nombre);
  return op.exige === "ninguna" && op.roles === "cualquiera" && op.alcance === "ninguno";
}

type Crudo = { data: unknown; error: { message: string } | null };

function esRol(valor: unknown): valor is Rol {
  return typeof valor === "string" && (ROLES as readonly string[]).includes(valor);
}

/**
 * Los roles de quien pregunta, leídos de la base por el módulo de separación:
 * filtrados por su organización (lo hace `consultar`) y por su propio usuario.
 * La regla de la base también corta, y es la que manda; este filtro es la
 * segunda capa, igual que en HU-03.2.
 *
 * Un rol que no es de los tres se descarta en vez de aceptarse: un valor
 * inesperado no debe convertirse en un permiso. Y un error de la base NO se
 * devuelve como «sin roles»: eso negaría permisos por una falla pasajera, y
 * con la misma cara que un permiso de verdad ausente.
 */
export async function misRoles<Q extends Filtrable<Q> & VariasFilas>(
  cliente: { from(tabla: string): { select(columnas?: string): Q } },
  identidad: Identidad,
): Promise<readonly Rol[]> {
  // `.then((v) => v)` y no `await` a secas: la consulta se describe con el
  // `then` del cumplimiento (VariasFilas), que es el que de verdad se usa.
  const { data, error }: Crudo = await consultar(cliente, identidad, "usuario_rol", "rol")
    .eq("usuario_id", identidad.usuarioId)
    .then((v) => v);
  if (error) {
    throw new Error("No se pudieron leer tus permisos. Inténtalo de nuevo en unos minutos.", {
      cause: error,
    });
  }
  const filas = Array.isArray(data) ? (data as { rol?: unknown }[]) : [];
  return filas.map((f) => f?.rol).filter(esRol);
}

// ---------------------------------------------------------------------------
// Los dos detectores que usa la prueba para recorrer el código. Son búsquedas
// en el texto, no un análisis del código: el límite está declarado en cada uno
// y sus controles están en la propia prueba.
// ---------------------------------------------------------------------------

/**
 * La ruta que expone un fichero de `app/`, o nada si no expone ninguna. Solo
 * `page.tsx` y `route.ts` exponen ruta; los grupos entre paréntesis no
 * aparecen en la dirección.
 *
 * Límite declarado: no entiende rutas paralelas (`@slot`) ni interceptadas
 * (`(.)`), que esta entrega no usa. Si alguna llegara, su segmento quedaría en
 * la ruta y la fila del catálogo no coincidiría: la prueba falla, que es el
 * lado seguro.
 */
export function rutaDeArchivo(relativo: string): string | null {
  const partes = relativo.split("/");
  const hoja = partes.pop() ?? "";
  if (!/^(page\.tsx|route\.ts)$/.test(hoja)) return null;
  const segmentos = partes.filter((p) => !/^\(.*\)$/.test(p));
  return "/" + segmentos.join("/");
}

/**
 * Los nombres de las acciones del servidor de un fichero: sus funciones
 * exportadas, si el fichero se declara del servidor.
 *
 * Límite declarado: la marca se busca en el texto y antes del primer `export`,
 * así que un fichero que solo mencione «use server» en un comentario después
 * de un export no cuenta; y no ve una acción definida como constante con una
 * función flecha, forma que esta entrega no usa. Si apareciera, no tendría
 * fila y la prueba no la vería: por eso la matriz de HU-02.4 prueba además
 * celda por celda contra la base.
 */
export function accionesDelServidor(codigo: string): string[] {
  const marca = /["']use server["']/.exec(codigo);
  if (!marca) return [];
  const primerExport = codigo.indexOf("export");
  if (primerExport !== -1 && marca.index > primerExport) return [];
  return [...codigo.matchAll(/^export\s+async\s+function\s+([A-Za-z0-9_$]+)/gm)].map((m) => m[1]);
}

/**
 * Si un texto de código llama al lugar de autorización. Con `accion`, mira
 * solo el trozo de esa función, desde su declaración hasta el siguiente
 * `export` al principio de línea.
 *
 * Límite declarado: es una búsqueda en el texto. Sin `accion`, un fichero con
 * dos acciones pasa si una de las dos llama; con `accion`, el trozo se corta
 * por el siguiente `export`, así que una función envuelta en otra no se
 * separaría. Lo acota que cada operación tiene su fila y que HU-02.4 prueba
 * celda por celda.
 */
export function pasaPorLaAutorizacion(codigo: string, accion?: string): boolean {
  let texto = codigo;
  if (accion) {
    const desde = new RegExp(`^export\\s+async\\s+function\\s+${accion}\\b`, "m").exec(codigo);
    if (!desde) return false;
    const resto = codigo.slice(desde.index + desde[0].length);
    const siguiente = /^export\s/m.exec(resto);
    texto = siguiente ? resto.slice(0, siguiente.index) : resto;
  }
  return /\bexigirPermiso\s*\(/.test(texto);
}
