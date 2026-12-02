"use server";
// HU-06.4 · La acción del botón «Inicio de Actividades».
// Origen: openspec/specs/aviso-inicio/spec.md, «Registrar el aviso» (punto 1:
// el servidor toma UN instante al recibir la petición) y «Pantalla del
// consultor» (HU-06.CA-10, CA-11); openspec/specs/acceso/spec.md, «Peticiones
// que vienen de otro sitio» y «Autorización en el código».
// Pruebas: tests/unit/aviso-accion.test.ts.
import { headers } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { ErrorSinPermiso, exigirPermiso } from "@/lib/autorizacion/exigir";
import { avisar } from "@/lib/aviso/avisar";
import { NO_REGISTRADO, type RespuestaDelAviso } from "@/lib/aviso/pantalla";
import { clienteDeLaPeticion, configuracionDelServidor } from "@/lib/sesion/peticion";
import { ORIGEN_RECHAZADO, vieneDelPropioSitio } from "@/lib/sesion/reglas";

export async function accionDeAvisar(
  _anterior: RespuestaDelAviso | null,
  datos: FormData,
): Promise<RespuestaDelAviso> {
  // LO PRIMERO, antes de esperar nada: la hora del aviso es la de recibir el
  // toque, no la de después de comprobar la sesión (HU-06.CA-2, D-55).
  const recibidoEn = new Date();
  try {
    const origen = (await headers()).get("origin");
    if (!vieneDelPropioSitio(origen, configuracionDelServidor().direccionPublica)) {
      return { tipo: "informacion", texto: ORIGEN_RECHAZADO.mensaje };
    }
    // «propio»: la petición no dice de quién es la asignación. Que de verdad sea
    // suya lo decide `avisar` con lo leído, y lo vuelve a comprobar la base.
    const quien = await exigirPermiso("registrar el aviso", "propio");
    if (!quien) throw new Error("Registrar el aviso exige una sesión, y la compuerta no devolvió quién pregunta.");
    // Solo estos dos datos. Lo demás que traiga la petición se ignora.
    const peticion = {
      asignacionId: String(datos.get("asignacion") ?? ""),
      dia: String(datos.get("dia") ?? ""),
    };
    return await avisar(await clienteDeLaPeticion(), quien, peticion, recibidoEn);
  } catch (error) {
    // El desvío a la entrada y el 404 son excepciones de Next: siguen su camino.
    unstable_rethrow(error);
    if (error instanceof ErrorSinPermiso) return { tipo: "informacion", texto: error.message };
    // El detalle queda en el registro del servidor y no llega a la persona.
    console.error("Un aviso no quedó registrado:", error);
    return NO_REGISTRADO;
  }
}
