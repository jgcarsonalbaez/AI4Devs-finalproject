// HU-01.3 · Adónde se desvía una petición que llega sin sesión.
// Origen: openspec/specs/acceso/spec.md, requisito «Sin sesión no se ve ni se
// registra nada» (HU-01.CA-2): sin sesión vigente no se muestra ningún dato y
// se lleva a la persona a la pantalla de entrada. Las dos excepciones son la
// entrada misma y la operación interna de la ejecucción recurrente, que no usa
// cookie (especificación no-reportados).
// Pruebas: tests/unit/entrada.test.ts.
//
// ESTA ES LA PRIMERA CAPA, NO LA ÚNICA. Aquí solo se mira si la petición trae
// cookie de sesión, que es barato y evita cargar una página para desviarla
// después. Las tres condiciones de «Sesión vigente» —que el servicio la
// reconozca, que el usuario esté activo y que no haya vencido el plazo— las
// comprueba el servidor en un solo lugar (lib/sesion/vigente.ts), y el grupo de
// rutas con sesión las exige en su layout antes de mostrar nada. Una cookie
// vieja o falsificada pasa por aquí y cae ahí.

/** La pantalla de entrada: lo único que una persona usa sin sesión. */
export const RUTA_DE_ENTRADA = "/entrar";

/**
 * La excepción 2 del requisito: la operación interna de la ejecución recurrente.
 * Su compuerta es el secreto, que comprueba la propia ruta antes de hacer nada.
 */
export const RUTA_DE_LA_EJECUCION = "/api/ejecucion/no-reportados";

/** Prefijos de lo que no es una página del sistema: lo sirve el entorno. */
const DEL_SISTEMA = ["/_next/", "/favicon.ico", "/robots.txt", "/sitemap.xml"];

/** Si la ruta la sirve el entorno y no es una página nuestra. */
export function esRutaDelSistema(ruta: string): boolean {
  return DEL_SISTEMA.some((p) => (p.endsWith("/") ? ruta.startsWith(p) : ruta === p))
    || ruta === "/_next" || ruta.startsWith("/_next/") || ruta === "/_next/image";
}

/**
 * El nombre de la cookie de sesión del cliente oficial, y sus trozos.
 *
 * Leído en el código de @supabase/ssr 0.12.7 y @supabase/supabase-js 2.119.0,
 * no de memoria: la clave es `sb-<referencia del proyecto>-auth-token`, y
 * cuando el pase no cabe en una cookie se parte en `<clave>.0`, `<clave>.1`…
 * (`isChunkLike` en utils/chunker.js). El verificador del flujo de código
 * (`<clave>-code-verifier`) NO es una sesión, y por eso el nombre tiene que
 * terminar ahí.
 */
const COOKIE_DE_SESION = /^sb-.+-auth-token(\.(0|[1-9][0-9]*))?$/;

/** Si la petición trae la cookie de sesión del cliente oficial, por su nombre. */
export function hayCookieDeSesion(nombres: string[]): boolean {
  return nombres.some((n) => COOKIE_DE_SESION.test(n));
}

/**
 * La ruta a la que desviar, o null para dejar pasar. Sin cookie de sesión,
 * toda página va a la entrada; la pantalla de entrada no se desvía a sí misma.
 *
 * La comparación con la ruta de entrada es exacta o por segmento: `/entrarme`
 * es otra página y se desvía. La de la ejecución recurrente es exacta: el
 * disparador no trae cookie, y sin esta línea nunca llegaba a la ruta.
 */
export function decidirDesvio(ruta: string, hayCookieDeSesion: boolean): string | null {
  if (esRutaDelSistema(ruta)) return null;
  if (ruta === RUTA_DE_LA_EJECUCION) return null;
  if (hayCookieDeSesion) return null;
  if (ruta === RUTA_DE_ENTRADA || ruta.startsWith(`${RUTA_DE_ENTRADA}/`)) return null;
  return RUTA_DE_ENTRADA;
}
