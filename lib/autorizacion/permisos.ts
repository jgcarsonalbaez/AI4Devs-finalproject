// HU-02.2 · Autorización en el código: el único lugar que decide qué puede
// cada rol, y el catálogo de las operaciones que la aplicación expone.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el
// código» (HU-02.CA-2, CA-5, CA-7, CA-8, CA-9; D-67) y «Matriz de permisos»,
// cuya parte de OPERACIONES —una fila por ruta y por acción del servidor— es
// de este ticket.
// Pruebas: tests/unit/autorizacion.test.ts.
//
// LA DECISIÓN DE ESTE FICHERO ES PURA, y el fichero NO LO ES DEL TODO: no
// importa nada de Next, no abre ninguna conexión y no conoce ningún cliente
// —todo lo que decide es función de sus argumentos—, así que la decisión se
// prueba entera sin levantar nada. Pero `misRoles` hace una lectura de la base
// POR EL CLIENTE QUE SE LE PASA, y por ahí puede fallar: eso es E/S, con
// cliente inyectado, no una función pura.
//
// Decirlo así es una corrección de la ronda 1 del tramo 6 (hallazgo 6 de la
// corrida 1): aquí decía «es PURO... ni toca la base», y esa frase afirmaba más
// de lo que el fichero sostiene. Lo que vale, y es lo que se quería decir: la
// decisión no necesita la base ni Next para probarse, y la única frontera de
// E/S está en `misRoles`, con su cliente por argumento y su error declarado.
// La compuerta que usa la decisión —con el desvío, el 404 y el mensaje— vive en
// lib/autorizacion/exigir.ts, y `misRoles` consulta por el módulo de separación
// (HU-03.2) y no por su cuenta.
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

/**
 * LAS OPERACIONES QUE NO PASAN POR EL LUGAR DE AUTORIZACIÓN, enumeradas una por
 * una. No es una cuenta: es la lista, y el caso P11 exige que el catálogo no
 * tenga ni una más ni una menos.
 *
 * Por qué enumerada y no contada: P11 solo pedía «al menos dos», así que una
 * TERCERA operación podía declararse con `excepcion: "la entrada"` y
 * `porLaAutorizacion: false`, saltarse la compuerta y dejar la batería entera en
 * verde —N11 la excluye por tener excepción, y P6 solo comprueba que el nombre
 * de la excepción sea uno de los dos—. Eso rompe «Hay dos excepciones y no hay
 * más». Hallazgo 3 de la corrida 1 de la ronda 1 del tramo 6. Es el mismo
 * criterio de las nueve celdas por tabla: lo que importa se enumera.
 *
 * `la entrada` cubre DOS filas —la pantalla y la acción—, que son dos
 * operaciones de la misma excepción del requisito; la ejecución recurrente es
 * una.
 */
export const FUERA_DE_LA_AUTORIZACION = [
  "ver la pantalla de entrada",
  "entrar",
  "la ejecución recurrente",
] as const;

/** Deja pasar. */
export const PERMITIDO = Object.freeze({ estado: "permitido" } as const);

/** No hay sesión y la operación la exige. Lo resuelve el desvío a la entrada. */
export const SIN_SESION = Object.freeze({
  estado: "sin-sesion",
  codigo: 401,
  mensaje: "Tu sesión no está abierta. Vuelve a entrar.",
} as const);

/**
 * Su rol no permite la operación. Mensaje en español, y no se deja ningún
 * cambio porque se corta antes de hacerlo.
 *
 * `codigo: 403` ES EL CÓDIGO QUE ESTA DECISIÓN LLEVA, NO LA RESPUESTA HTTP.
 * Convertirlo en el estado de la respuesta es trabajo de la pantalla del
 * rechazo, que es HU-02.3 y que el recorte v5 dejó fuera (HU-02.CA-11). Lo
 * dicho hasta ahora —«la operación que su rol no permite responde con mensaje
 * en español y 403»— afirmaba más de lo que el código sostiene: ver el límite
 * declarado de `ErrorSinPermiso` en lib/autorizacion/exigir.ts. Corregido en la
 * ronda 1 del tramo 6 (hallazgo 1 de la corrida 1 y 2 de la corrida 2, en las
 * dos).
 */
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
  // La única operación de escritura de esta entrega que hace una persona. Su
  // regla —solo el consultor, y solo sobre lo propio— se escribió en HU-02.2,
  // antes que la operación; la acción la construyó HU-06.4.
  {
    nombre: "registrar el aviso",
    clase: "accion",
    accion: "accionDeAvisar",
    archivo: "app/(dentro)/inicio/acciones.ts",
    exige: "sesion",
    roles: ["consultor"],
    alcance: "propio",
    porLaAutorizacion: true,
    excepcion: null,
    construida: true,
    ticket: "HU-06.4",
  },
  // La segunda excepción del requisito. No es la acción de una persona: corre
  // sola, con la credencial del sistema, y no pasa por aquí porque no hay
  // quien pregunte — su compuerta es el secreto del disparador, no un rol.
  //
  // ⚠️ ESTA FILA DECÍA «No es una ruta ni una acción de una persona», Y LA
  // PRIMERA MITAD RESULTÓ FALSA. Al construir HU-07.3 el 01/12/2026 la
  // ejecución SÍ necesitó una ruta: el disparador programado la llama por
  // HTTP, así que hay una puerta que la aplicación expone y que tiene que
  // estar en el catálogo como cualquier otra. Sigue sin ser de una persona, y
  // por eso su clase es «interna» y no «pagina»: lo que cambió es que una
  // operación interna también puede tener ruta.
  // Lo cazó el caso P9, que exige que toda ruta del código tenga su fila.
  {
    nombre: "la ejecución recurrente",
    clase: "interna",
    ruta: "/api/ejecucion/no-reportados",
    archivo: "app/api/ejecucion/no-reportados/route.ts",
    exige: "ninguna",
    roles: "cualquiera",
    alcance: "ninguno",
    porLaAutorizacion: false,
    excepcion: "la ejecución recurrente",
    construida: true,
    ticket: "HU-07.3",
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

/**
 * Si la decisión de esta operación necesita los roles de quien pregunta.
 *
 * Es la MISMA condición que usa `puede` para mirarlos (`roles !== "cualquiera"`),
 * y los casos P15 y P16 lo comprueban operación por operación: así la compuerta no lee
 * de la base algo que la decisión no va a consultar. Leerlo de todos modos no
 * cambiaría ninguna respuesta y sí añade un modo de falla —un error de la base
 * negando una operación que su rol siempre permite—, que es justo lo que pasaba
 * con cerrar la sesión (hallazgo 4 de la corrida 2 de la ronda 1 del tramo 6).
 */
export function necesitaRoles(nombre: string): boolean {
  return operacion(nombre).roles !== "cualquiera";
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
 * función flecha, forma que esta entrega no usa. Y quien lo llama —la batería
 * de tests/unit/autorizacion.test.ts— solo recorre `app/`: una acción expuesta
 * desde otro sitio no tendría fila y la batería seguiría en verde.
 *
 * QUÉ RESPALDA ESE HUECO, dicho con precisión desde la ronda 1 del tramo 6
 * (hallazgo 2 de la corrida 1, 3 de la corrida 2): no son las celdas de
 * HU-02.4. Una operación que nadie descubre no genera ninguna celda, así que
 * las celdas no cierran el hueco del descubrimiento —aquí se decía que sí—.
 *
 * Lo que respalda son LAS REGLAS POR ROL DE LA BASE **cuando la acción actúa
 * con la sesión de la persona**, que es como actúan todas las construidas que
 * exigen sesión: ahí la regla corta sin necesidad de descubrir la acción. (Decía
 * «todas las construidas»; la entrada no exige sesión y la ejecución recurrente
 * usa la credencial del sistema. Precisado el 09/12/2026, revisión interna de la
 * ronda 2 del tramo 10.) **Y NO RESPALDAN NADA
 * frente a la credencial del sistema**, que lleva `rolbypassrls` y por
 * definición se salta las reglas de fila: una acción no descubierta que la
 * usara no la corta ninguna regla. Hoy eso no puede ocurrir por otra razón —la
 * aplicación rechaza al arrancar una clave secreta en el cliente
 * (lib/sesion/entorno.ts)—, que es un hecho del arranque, no de las reglas, y
 * la única operación prevista con esa credencial es la ejecución recurrente,
 * que está en el catálogo como excepción. *La primera redacción de esta
 * corrección decía «ninguna acción del servidor puede escribir lo que la regla
 * prohíbe», sin más: lo cazó la revisión interna del paso 7 midiendo
 * `rolbypassrls` en el motor, y era la misma familia que esta ronda castigó.*
 *
 * Lo que vigila el límite del directorio es el caso N15, que falla si aparece
 * un módulo de acciones fuera de `app/`.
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
 * separaría. Lo acota que cada operación tiene su fila, y que las reglas por
 * rol de la base cortan a quien actúa con su sesión. Aquí decía también «y que
 * HU-02.4 prueba celda por celda»: sus celdas son de escritura sobre las
 * tablas, no de operaciones, y la tabla de operaciones por situación es un
 * riesgo aceptado (D-158, 09/12/2026).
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
