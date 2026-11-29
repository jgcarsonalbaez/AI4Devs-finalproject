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
import { exigirPermiso } from "@/lib/autorizacion/exigir";
import { RUTA_DE_ENTRADA } from "@/lib/sesion/desvio";
import { textoDeLaEntrada, textoDelCierre, type Tono } from "@/lib/sesion/mensajes";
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

/**
 * Cierra la sesión de este navegador. A la pantalla de entrada se va solo si
 * el cierre se logró.
 *
 * Si no se pudo cerrar, la persona se queda donde está y ve el aviso: el
 * escenario «el cierre falla y la sesión sigue abierta» pide que no se le diga
 * que quedó cerrada. Llevarla a la pantalla de entrada con la sesión viva era
 * decírselo sin palabras, y además podía volver a `/inicio` sin escribir nada.
 */
// No declara parámetros a propósito: `useActionState` le pasa el estado
// anterior y el formulario, y el cierre no usa ninguno de los dos.
export async function accionDeCerrar(): Promise<EstadoDeLaEntrada> {
  // HU-02.2: pasa por el lugar de autorización, como toda acción del servidor
  // que no sea la entrada. Si la sesión ya no está vigente, desvía a la
  // pantalla de entrada en vez de intentar cerrar lo que no está abierto.
  await exigirPermiso("cerrar la sesión");
  const origen = (await headers()).get("origin");
  const { direccionPublica } = configuracionDelServidor();
  const resultado = await cerrar(await clienteDeLaPeticion(), origen, direccionPublica);
  const aviso = textoDelCierre(resultado);
  if (!aviso) redirect(RUTA_DE_ENTRADA);
  return aviso;
}
