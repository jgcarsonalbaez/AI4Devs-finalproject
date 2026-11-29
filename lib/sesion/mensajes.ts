// HU-01.3 · Qué texto ve quien no entra.
// Origen: openspec/specs/acceso/spec.md, requisitos «Mensaje único ante
// credenciales incorrectas» (HU-01.CA-3, D-59) y «Entrar con cuenta activa»
// (HU-01.CA-4), cuyo límite declarado dejó a este ticket distinguir en la
// pantalla una indisponibilidad del servicio.
// Pruebas: tests/unit/entrada.test.ts y tests/unit/sesion.test.ts (N38, N38b).
//
// POR QUÉ ESTO NO ROMPE EL MENSAJE ÚNICO
//   El mensaje único existe para que nadie averigüe, probando correos, si una
//   cuenta existe o está activa (D-59). El texto de abajo no habla de la
//   cuenta: dice que el servicio no contesta, y sale igual exista o no el
//   correo, porque el servicio no llegó a comprobar nada. Lo que se distingue
//   es el estado del sistema, no el de la persona.
//
//   El límite que queda (D-77, riesgo aceptado): el tiempo de respuesta no es
//   el mismo en todos los casos.
import type { ResultadoDeCerrar, ResultadoDeEntrar } from "@/lib/sesion/vigente";

// La constante vive con sus hermanas en lib/sesion/reglas.ts —el mensaje
// único, el origen rechazado y el cierre que no se pudo hacer—, para que
// lib/sesion/vigente.ts la use sin que estos dos ficheros se importen en
// círculo. Aquí se reexporta, que es donde se explica por qué existe.
export { SERVICIO_NO_DISPONIBLE } from "@/lib/sesion/reglas";

/** Cómo se muestra el aviso: un rechazo de la entrada, o el servicio que no está. */
export type Tono = "rechazo" | "servicio";

/**
 * El aviso que la pantalla de entrada muestra, o null si se entró.
 *
 * Los tres rechazos —credenciales incorrectas, cuenta desactivada y petición
 * que no viene del propio sitio— llevan su propio texto ya decidido en la
 * regla; esta función no lo reescribe, solo dice con qué tono se muestra.
 */
export function textoDeLaEntrada(
  resultado: ResultadoDeEntrar,
): { tono: Tono; texto: string } | null {
  if (resultado.estado === "dentro") return null;
  if (resultado.estado === "servicio-no-disponible") {
    return { tono: "servicio", texto: resultado.mensaje };
  }
  return { tono: "rechazo", texto: resultado.mensaje };
}

/**
 * El aviso que se muestra tras pedir el cierre, o null si la sesión quedó
 * cerrada y se puede ir a la pantalla de entrada.
 *
 * POR QUÉ ESTA FUNCIÓN EXISTE. El escenario «el cierre falla y la sesión sigue
 * abierta» exige que no se le diga a la persona que quedó cerrada: ve un aviso
 * para intentarlo de nuevo. `cerrar` ya distingue los tres casos; quien la
 * llama tiene que mirar el resultado, y antes no lo miraba: iba a la pantalla
 * de entrada en los tres, con lo que un cierre fallido se veía igual que uno
 * logrado mientras la sesión seguía viva.
 */
export function textoDelCierre(
  resultado: ResultadoDeCerrar,
): { tono: Tono; texto: string } | null {
  if (resultado.estado === "cerrada") return null;
  if (resultado.estado === "no-cerrada") return { tono: "servicio", texto: resultado.mensaje };
  return { tono: "rechazo", texto: resultado.mensaje };
}
