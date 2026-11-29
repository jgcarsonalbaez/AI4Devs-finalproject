// HU-01.3 · La configuración del cliente del servicio, leída del entorno del
// servidor. Es el único lugar que lee esas variables.
// Origen: openspec/specs/acceso/spec.md, decisión de diseño «Identidad ante la
// base» y requisito «Peticiones que vienen de otro sitio» (la dirección
// pública es un dato de configuración, no lo que el servidor vea detrás de un
// intermediario).
// Pruebas: tests/unit/entrada.test.ts.
//
// Los nombres de las tres variables viven en .env.example, sin valores
// (CLAUDE.md, sección 2). Ningún valor entra al repositorio.
//
// Si falta algo, se dice qué variable y qué hacer. Quien exige esto antes de
// servir la primera petición es instrumentation.ts, al arrancar: aquí se
// comprueba además en cada petición, como segunda capa. Mientras solo estaba
// esta capa, el servidor arrancaba y la pantalla de entrada se mostraba, y el
// error aparecía recién al enviar el formulario — un servicio a medias con
// otro nombre.
import type { Configuracion } from "@/lib/sesion/cliente";

export const VARIABLES = {
  url: "CT_SERVICIO_URL",
  clave: "CT_SERVICIO_CLAVE_PUBLICA",
  direccionPublica: "CT_DIRECCION_PUBLICA",
} as const;

/**
 * Los dos formatos de clave del servicio, verificados en su documentación el
 * 27/11/2026 y no de memoria: la publicable pasa por las reglas de la base y
 * la secreta las omite por completo. El cliente oficial no distingue una de
 * otra —no las menciona en su código—, así que distinguirlas es nuestro
 * trabajo. Los pases antiguos dicen su rol en el propio pase: `anon` es la
 * pública y `service_role` la del sistema.
 */
const PREFIJO_PUBLICABLE = "sb_publishable_";
const PREFIJO_SECRETA = "sb_secret_";

/** Lo que dice un pase, si es que lo es; null si no tiene esa forma. */
function contenidoDeUnPase(valor: string): Record<string, unknown> | null {
  const partes = valor.split(".");
  if (partes.length !== 3) return null;
  try {
    const leido: unknown = JSON.parse(Buffer.from(partes[1], "base64url").toString("utf8"));
    return typeof leido === "object" && leido !== null ? (leido as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function exigir(entorno: Record<string, string | undefined>, nombre: string): string {
  const valor = (entorno[nombre] ?? "").trim();
  if (valor === "") {
    throw new Error(`Falta la variable de entorno ${nombre}. Está en .env.example; cópiala a .env.local con su valor.`);
  }
  return valor;
}

function exigirDireccion(entorno: Record<string, string | undefined>, nombre: string): string {
  const valor = exigir(entorno, nombre);
  try {
    new URL(valor);
  } catch {
    throw new Error(`La variable de entorno ${nombre} no se puede leer como dirección: «${valor}». Debe llevar esquema, por ejemplo https://.`);
  }
  return valor;
}

/**
 * La clave del servicio, que tiene que ser la pública: la de las personas.
 *
 * SE ACEPTA LO RECONOCIDO, NO SE RECHAZA LO CONOCIDO. La lista es de lo que
 * vale —el pase con rol `anon` y la clave `sb_publishable_…`—, no de lo que no
 * vale. Los dos errores no cuestan igual: una clave pública legítima de un
 * formato futuro que aquí se rechace detiene el arranque con un mensaje que
 * dice qué se esperaba, y eso se ve enseguida; una clave secreta de un formato
 * futuro que aquí se acepte viaja al navegador y omite las reglas de la base,
 * y eso no se ve nunca. Ante esa asimetría, la lista cerrada va del lado de lo
 * aceptado.
 */
function exigirClavePublica(valor: string): string {
  const rol = contenidoDeUnPase(valor)?.role;
  if (rol === "service_role" || valor.startsWith(PREFIJO_SECRETA)) {
    throw new Error(`La variable ${VARIABLES.clave} trae la credencial del sistema, que omite las reglas de la base. Pon la clave pública del servicio.`);
  }
  if (rol === "anon" || valor.startsWith(PREFIJO_PUBLICABLE)) return valor;
  throw new Error(`La variable ${VARIABLES.clave} no se reconoce como la clave pública del servicio: se espera la que empieza por «${PREFIJO_PUBLICABLE}» o el pase cuyo rol es «anon». No se arranca con una clave que no se puede identificar, porque podría omitir las reglas de la base.`);
}

/**
 * La configuración del cliente, a partir del entorno del servidor.
 *
 * Si falta una variable, si una dirección no se puede leer o si la clave no es
 * reconociblemente la pública, no se arranca.
 */
export function leerConfiguracion(entorno: Record<string, string | undefined>): Configuracion {
  const url = exigirDireccion(entorno, VARIABLES.url);
  const clave = exigirClavePublica(exigir(entorno, VARIABLES.clave));
  const direccionPublica = exigirDireccion(entorno, VARIABLES.direccionPublica);
  return { url, clave, direccionPublica };
}
