// HU-02.2 · La compuerta: lo que toda página y toda acción del servidor llama
// antes de hacer nada. La decisión no está aquí —está en
// lib/autorizacion/permisos.ts, que es puro y se prueba entero—; aquí solo se
// convierte esa decisión en lo que la persona ve.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el
// código» (D-67) y «Matriz de permisos».
//
// Este fichero es delgado a propósito: importa Next y la petición, así que no
// se puede probar sin levantar la aplicación. Todo lo que se puede decidir sin
// Next vive en permisos.ts, con sus pruebas. Lo que de verdad hace este
// fichero —el desvío, el 404 y el error con mensaje— lo ejercitan las páginas
// y las acciones que lo llaman, y lo probará celda por celda la matriz de
// HU-02.4 (tramo 7).
//
// LAS TRES SALIDAS, que son las tres respuestas del requisito:
//   · sin sesión  → al desvío de siempre, la pantalla de entrada.
//   · dato ajeno  → `notFound()`: la misma página que un dato que no existe.
//     Es D-67 cumplido por el marco, no por un texto parecido.
//   · sin permiso → se lanza con el mensaje en español, y no se deja ningún
//     cambio porque se corta antes de hacerlo.
import { notFound, redirect } from "next/navigation";
import { RUTA_DE_ENTRADA } from "@/lib/sesion/desvio";
import { exigirSesion } from "@/lib/sesion/pagina";
import { clienteDeLaPeticion } from "@/lib/sesion/peticion";
import { NO_EXISTE } from "@/lib/datos/separacion";
import {
  SIN_PERMISO,
  SIN_SESION,
  misRoles,
  puede,
  sePuedeDecidirSola,
  type QuienPregunta,
  type Relacion,
} from "@/lib/autorizacion/permisos";

/**
 * Falta de permiso. Se lanza para que no se pueda ignorar por descuido: una
 * compuerta que devolviera un valor se puede no mirar.
 *
 * Límite declarado: hoy ninguna operación construida se puede rechazar por
 * rol —todas son de cualquier rol con sesión—, así que este camino no tiene
 * todavía una pantalla propia. La pantalla del rechazo es HU-02.3, que el
 * recorte v4 dejó fuera (HU-02.CA-11); mientras tanto el mensaje llega al
 * manejador de errores del marco. La primera operación con regla de rol es
 * registrar el aviso, en HU-06.3.
 */
export class ErrorSinPermiso extends Error {
  readonly codigo = SIN_PERMISO.codigo;
  constructor(mensaje: string = SIN_PERMISO.mensaje) {
    super(mensaje);
    this.name = "ErrorSinPermiso";
  }
}

/**
 * Deja pasar o corta. Devuelve quién pregunta —con sus roles— a quien la
 * llama, para que no tenga que volver a leerlo.
 *
 * Una operación que no exige sesión ni rol se decide sin tocar la base ni el
 * servicio: la raíz no paga una lectura por existir.
 *
 * COSTO DECLARADO: en una página del grupo con sesión se leen la sesión DOS
 * veces —una el layout del grupo, que es la compuerta por construcción, y otra
 * aquí—, más una lectura de los roles. Son dos llamadas al servicio de
 * autenticación por página, no una (D-76 valida la sesión en cada petición).
 * Se acepta así en esta entrega, y la salida está escrita: memorizar la
 * lectura por petición, que va a la lista de versiones futuras (D-48). No se
 * quita la compuerta del layout para ahorrarla: es la que hace que una página
 * nueva no pueda olvidarse de la sesión.
 */
export async function exigirPermiso(
  nombre: string,
  relacion?: Relacion,
): Promise<QuienPregunta | null> {
  if (sePuedeDecidirSola(nombre)) {
    puede(null, nombre, relacion);
    return null;
  }

  const cliente = await clienteDeLaPeticion();
  const identidad = await exigirSesion();
  const quien: QuienPregunta = { ...identidad, roles: await misRoles(cliente, identidad) };

  const permiso = puede(quien, nombre, relacion);
  if (permiso === SIN_SESION) redirect(RUTA_DE_ENTRADA);
  if (permiso === NO_EXISTE) notFound();
  if (permiso === SIN_PERMISO) throw new ErrorSinPermiso();
  return quien;
}
