// HU-02.2 · La compuerta: lo que toda página y toda acción del servidor llama
// antes de hacer nada. La decisión no está aquí —está en
// lib/autorizacion/permisos.ts, que no importa Next ni abre conexiones y se
// prueba entero sin levantar nada—; aquí solo se convierte esa decisión en lo
// que la persona ve.
// Origen: openspec/specs/acceso/spec.md, requisitos «Autorización en el
// código» (D-67) y «Matriz de permisos».
//
// Este fichero es delgado a propósito: importa Next y la petición, así que
// probarlo exige sustituir esos módulos. Todo lo que se puede decidir sin Next
// vive en permisos.ts, con sus pruebas.
//
// SÍ TIENE PRUEBA PROPIA, desde la ronda 1 del tramo 6:
// tests/unit/compuerta.test.ts sustituye Next, la petición, la sesión y
// `misRoles`, y comprueba lo que de verdad decide este fichero —cuándo lee los
// roles, el error con mensaje y el 404—. *Aquí decía «no se puede probar sin
// levantar la aplicación», y lo desmintió el fichero de pruebas que esa misma
// ronda creó: lo cazó la revisión interna del paso 7.* Lo que esa prueba NO
// cubre, y para lo que siguen haciendo falta las páginas que lo llaman, es que
// el desvío y el 404 lleguen de verdad al navegador; eso lo prueba celda por
// celda la matriz de HU-02.4 (tramo 7).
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
  necesitaRoles,
  puede,
  sePuedeDecidirSola,
  type QuienPregunta,
  type Relacion,
  type Rol,
} from "@/lib/autorizacion/permisos";
import type { Identidad } from "@/lib/datos/separacion";

/**
 * Falta de permiso. Se lanza para que no se pueda ignorar por descuido: una
 * compuerta que devolviera un valor se puede no mirar.
 *
 * LÍMITE DECLARADO, Y AHORA DICHO ENTERO: lanzar este error NO hace que el
 * marco responda con estado 403. `codigo` es el código que la decisión lleva,
 * no el de la respuesta: Next trata un error no controlado como un fallo del
 * servidor —estado 500 y, en producción, mensaje genérico—, así que por este
 * camino no llegan a la persona ni el 403 ni el texto en español. Lo que sí
 * está garantizado, y es lo que el escenario «operación no permitida» pide, es
 * que NO SE CREA NADA: se corta antes de hacer el cambio.
 *
 * La única operación construida que se puede rechazar por rol es registrar el
 * aviso, y su acción (HU-06.4, `app/(dentro)/inicio/acciones.ts`) convierte este
 * error en el mensaje que ve la persona. La pantalla del rechazo es HU-02.3, que
 * el recorte v5 dejó fuera (HU-02.CA-11). Quien construya otra operación con
 * regla de rol tiene que hacer lo mismo: el marco no lo hace.
 *
 * Corregido en la ronda 1 del tramo 6: el texto decía «el mensaje llega al
 * manejador de errores del marco», que es cierto, pero los documentos del
 * ticket prometían «mensaje en español y 403» apoyándose en eso. Hallazgo 1 de
 * la corrida 1 y 2 de la corrida 2 — en las dos.
 */
export class ErrorSinPermiso extends Error {
  readonly codigo = SIN_PERMISO.codigo;
  constructor(mensaje: string = SIN_PERMISO.mensaje) {
    super(mensaje);
    this.name = "ErrorSinPermiso";
  }
}

/**
 * Lo que la compuerta devuelve a quien la llama, para que no tenga que volver a
 * leerlo. `null` entero: la operación se decidió sola, sin sesión. `roles:
 * null`: los roles NO SE LEYERON porque la decisión no los necesita — y eso no
 * es lo mismo que «no tiene ninguno», así que no se devuelve una lista vacía
 * que mentiría con la misma cara que un dato de verdad.
 */
export type QuienPaso = (Identidad & { roles: readonly Rol[] | null }) | null;

/**
 * Deja pasar o corta. Devuelve quién pregunta a quien la llama, para que no
 * tenga que volver a leerlo.
 *
 * Una operación que no exige sesión ni rol se decide sin tocar la base ni el
 * servicio: la raíz no paga una lectura por existir.
 *
 * LOS ROLES SE LEEN SOLO SI LA DECISIÓN LOS NECESITA. Antes se leían siempre, y
 * eso rompía cerrar la sesión: es una operación de «cualquiera» rol, así que la
 * lectura no cambiaba la respuesta, pero `misRoles` lanza si la base falla —y
 * entonces el botón de cerrar devolvía un error antes de llegar al cierre,
 * dejando la sesión abierta justo cuando la base no responde. El requisito
 * «Cerrar la sesión» dice que el sistema DEBE permitirlo. Hallazgo 4 de la
 * corrida 2 de la ronda 1 del tramo 6. De paso, una página del grupo con sesión
 * ya no paga esa lectura: el costo declarado abajo baja en una consulta.
 *
 * COSTO DECLARADO, PUESTO AL DÍA: en una página del grupo con sesión se leen la
 * sesión DOS veces —una el layout del grupo, que es la compuerta por
 * construcción, y otra aquí—. Son dos llamadas al servicio de autenticación por
 * página, no una (D-76 valida la sesión en cada petición). **La lectura de los
 * roles la paga aquí solo registrar el aviso**, que es la única con regla de
 * rol; las de «cualquiera» rol, no. *(La página de inicio los lee además por su
 * cuenta, para saber si muestra la pantalla del consultor: HU-06.4.)* *Este
 * párrafo seguía cobrándola después de la corrección: lo cazó la revisión
 * interna del paso 7 (29/11/2026).* Las dos lecturas de
 * sesión se aceptan así en esta entrega, y la salida está escrita: memorizar la
 * lectura por petición, que va a la lista de versiones futuras (D-48). No se
 * quita la compuerta del layout para ahorrarla: es la que hace que una página
 * nueva no pueda olvidarse de la sesión.
 */
export async function exigirPermiso(
  nombre: string,
  relacion?: Relacion,
): Promise<QuienPaso> {
  if (sePuedeDecidirSola(nombre)) {
    puede(null, nombre, relacion);
    return null;
  }

  const identidad = await exigirSesion();
  const leidos = necesitaRoles(nombre)
    ? await misRoles(await clienteDeLaPeticion(), identidad)
    : null;
  // Para decidir se pasa una lista vacía cuando no se leyeron, y nunca importa:
  // `necesitaRoles` es la misma condición con la que `puede` los mira, y el
  // caso P15 lo comprueba operación por operación. Lo que sale de aquí sí
  // distingue «no leídos» de «ninguno».
  const quien: QuienPregunta = { ...identidad, roles: leidos ?? [] };

  const permiso = puede(quien, nombre, relacion);
  if (permiso === SIN_SESION) redirect(RUTA_DE_ENTRADA);
  if (permiso === NO_EXISTE) notFound();
  if (permiso === SIN_PERMISO) throw new ErrorSinPermiso();
  return { ...identidad, roles: leidos };
}
