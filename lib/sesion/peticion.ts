// HU-01.3 · El cliente del servicio de esta petición: une el cliente oficial
// (lib/sesion/cliente.ts) con las cookies del entorno y con la configuración
// del servidor (lib/sesion/entorno.ts).
// Origen: openspec/specs/acceso/spec.md, decisión de diseño «Identidad ante la
// base»: cada petición consulta con el pase de la persona que la hace.
//
// Solo en el servidor: `cookies()` no existe en el navegador, y la
// configuración no sale del entorno del navegador. No tiene prueba unitaria
// propia porque no decide nada: es el cableado. Lo que se decide con él lo
// prueban tests/unit/sesion.test.ts (con un cliente falso) y, con el cliente
// oficial y la base local, tests/integration/sesion.test.ts.
import { cookies } from "next/headers";
import { crearCliente, type Galletero, type OpcionesDeCookie } from "@/lib/sesion/cliente";
import { leerConfiguracion } from "@/lib/sesion/entorno";

/** La configuración, leída una vez por petición. Si falta algo, no se sigue. */
export function configuracionDelServidor() {
  return leerConfiguracion(process.env as Record<string, string | undefined>);
}

/**
 * El cliente de esta petición.
 *
 * Al mostrar una página, el entorno no deja escribir cookies: un intento
 * lanza. Ahí no hay nada que escribir —leer la sesión no la renueva— así que
 * el intento se traga y se sigue. En una acción del servidor sí se puede
 * escribir, y es donde entrar y cerrar las escriben.
 */
export async function clienteDeLaPeticion() {
  const galletas = await cookies();
  const galletero: Galletero = {
    getAll: () => galletas.getAll().map(({ name, value }) => ({ name, value })),
    set: (nombre: string, valor: string, opciones: OpcionesDeCookie) => {
      try {
        galletas.set(nombre, valor, opciones);
      } catch {
        // Mostrando una página no se pueden escribir cookies, y no hace falta.
      }
    },
  };
  return crearCliente(configuracionDelServidor(), galletero);
}
