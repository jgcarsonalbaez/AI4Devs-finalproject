"use server";
// HU-01.3 · Las dos acciones que una persona hace con la sesión: entrar y
// cerrar. Llaman a la regla (lib/sesion/vigente.ts) y no la repiten.
// Origen: openspec/specs/acceso/spec.md, requisitos «Entrar con cuenta
// activa», «Mensaje único ante credenciales incorrectas», «Cerrar la sesión» y
// «Peticiones que vienen de otro sitio» (las dos cambian la sesión del
// navegador, así que las dos comprueban el origen).
//
// El origen se toma de la cabecera de la petición y se compara con la
// dirección pública, que es un dato de configuración: no con lo que el
// servidor vea detrás de un intermediario.
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { RUTA_DE_ENTRADA } from "@/lib/sesion/desvio";
import { textoDeLaEntrada, type Tono } from "@/lib/sesion/mensajes";
import { clienteDeLaPeticion, configuracionDelServidor } from "@/lib/sesion/peticion";
import { cerrar, entrar } from "@/lib/sesion/vigente";

/** Lo que la pantalla de entrada muestra tras un intento. */
export type EstadoDeLaEntrada = { tono: Tono; texto: string } | null;

/** La dirección a la que se llega al entrar. El grupo (dentro) exige sesión. */
const RUTA_DENTRO = "/inicio";

export async function accionDeEntrar(_anterior: EstadoDeLaEntrada, datos: FormData): Promise<EstadoDeLaEntrada> {
  const correo = String(datos.get("correo") ?? "");
  const contrasena = String(datos.get("contrasena") ?? "");
  const origen = (await headers()).get("origin");
  const { direccionPublica } = configuracionDelServidor();

  const resultado = await entrar(await clienteDeLaPeticion(), { correo, contrasena }, origen,
                                 direccionPublica);
  if (resultado.estado === "dentro") redirect(RUTA_DENTRO);
  return textoDeLaEntrada(resultado);
}

export async function accionDeCerrar(): Promise<void> {
  const origen = (await headers()).get("origin");
  const { direccionPublica } = configuracionDelServidor();
  await cerrar(await clienteDeLaPeticion(), origen, direccionPublica);
  // Se vuelve a la entrada en los tres casos. Si el cierre no se pudo hacer, la
  // comprobación de «Sesión vigente» de la petición siguiente lo vuelve a
  // intentar; y si la sesión sigue viva, esa comprobación la deja entrar otra
  // vez, que es lo que de verdad pasó.
  redirect(RUTA_DE_ENTRADA);
}
