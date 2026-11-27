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
// Si falta algo, el sistema no arranca a medias: se dice qué variable y qué
// hacer. Un arranque a medias dejaría la pantalla de entrada rechazando todo
// sin que nadie sepa por qué.
import type { Configuracion } from "@/lib/sesion/cliente";

export const VARIABLES = {
  url: "CT_SERVICIO_URL",
  clave: "CT_SERVICIO_CLAVE_PUBLICA",
  direccionPublica: "CT_DIRECCION_PUBLICA",
} as const;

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
 * La configuración del cliente, a partir del entorno del servidor.
 *
 * La clave tiene que ser la pública, la de las personas. Si lo que llega es un
 * pase que dice ser la credencial del sistema, no se arranca: esa credencial
 * omite las reglas de la base, y el cliente la enviaría al navegador. Una
 * clave que no tiene la forma de un pase se acepta tal cual; no se adivina qué
 * es.
 */
export function leerConfiguracion(entorno: Record<string, string | undefined>): Configuracion {
  const url = exigirDireccion(entorno, VARIABLES.url);
  const clave = exigir(entorno, VARIABLES.clave);
  const direccionPublica = exigirDireccion(entorno, VARIABLES.direccionPublica);

  const rol = contenidoDeUnPase(clave)?.role;
  if (rol === "service_role") {
    throw new Error(`La variable ${VARIABLES.clave} trae la credencial del sistema, que omite las reglas de la base. Pon la clave pública del servicio.`);
  }
  return { url, clave, direccionPublica };
}
