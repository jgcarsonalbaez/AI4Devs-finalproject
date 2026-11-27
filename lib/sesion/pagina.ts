// HU-01.3 · La compuerta de toda página que usa una persona: sin sesión
// vigente, a la pantalla de entrada, y antes de mostrar ningún dato.
// Origen: openspec/specs/acceso/spec.md, requisito «Sin sesión no se ve ni se
// registra nada» (HU-01.CA-2) y «Sesión vigente» (las tres condiciones, en el
// servidor y en un solo lugar).
//
// Esta es la capa que de verdad decide. lib/sesion/desvio.ts solo mira si hay
// cookie, que es barato; aquí se comprueban las tres condiciones llamando a
// `sesionVigente`, que es el único lugar que las conoce. Una cookie vieja o
// falsificada pasa la primera capa y cae en esta.
//
// La usa el layout del grupo de rutas con sesión —app/(dentro)/layout.tsx—,
// así que toda página de ese grupo queda protegida por construcción, no por
// disciplina de quien la escribe. Una página nueva dentro del grupo no puede
// olvidarse de llamarla.
import { redirect } from "next/navigation";
import { RUTA_DE_ENTRADA } from "@/lib/sesion/desvio";
import { clienteDeLaPeticion } from "@/lib/sesion/peticion";
import { sesionVigente } from "@/lib/sesion/vigente";
import type { Identidad } from "@/lib/datos/separacion";

/** Quién hace esta petición. Sin sesión vigente, no vuelve: desvía a la entrada. */
export async function exigirSesion(): Promise<Identidad> {
  const identidad = await sesionVigente(await clienteDeLaPeticion());
  if (!identidad) redirect(RUTA_DE_ENTRADA);
  return identidad;
}
