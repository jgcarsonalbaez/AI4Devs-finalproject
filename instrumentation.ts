// HU-01.3 · El arranque del servidor comprueba su configuración antes de
// servir la primera petición.
// Origen: openspec/specs/acceso/spec.md, decisión de diseño «Identidad ante la
// base»; y la promesa de .env.example y del readme: si falta una variable, o
// si la clave no es la pública, el servidor NO sirve ninguna página.
// Comprobado el 27/11/2026 con `pnpm start` sin variables: el entorno registra
// «Failed to prepare server» con nuestro mensaje y `/entrar` responde 500. El
// proceso no termina —se queda respondiendo con error a todo—, así que lo que
// se promete es que no hay servicio a medias, no que el proceso muera.
// Pruebas: tests/unit/entrada.test.ts. P3 y N7 cubren `comprobarConfiguracion`;
// **`register`, que es lo que el entorno llama, lo cubren P3b y N7b**, y de los
// dos el que fija el efecto es N7b: con el cuerpo de `register` vacío —el
// defecto posible, porque Next comprueba `if (instrumentation?.register)` y
// omite el hook en silencio si el export se pierde— P3b sigue pasando y N7b se
// pone en rojo. Visto así el 28/11/2026 (hallazgo 8 de la revisión interna).
//
// POR QUÉ AQUÍ Y NO EN UNA PÁGINA. Antes la configuración se leía al crear el
// cliente, dentro de una petición. Con eso el servidor arrancaba, la pantalla
// de entrada se mostraba, y el error solo aparecía al enviar el formulario:
// un arranque a medias con otro nombre. Este es el único punto que corre una
// vez, antes de atender a nadie.
//
// CÓMO LO USA EL ENTORNO, leído en el código de Next 15.5.29 y no de memoria
// (next/dist/server/lib/router-utils/instrumentation-globals.external.js):
// busca `instrumentation` en la raíz, llama a `register()` y, si lanza, vuelve
// a lanzar el error envuelto en «An error occurred while loading
// instrumentation hook» — el servidor no queda sirviendo.
//
// LÍMITE DECLARADO: ese mismo código retorna antes de registrar cuando
// `NEXT_PHASE` es `phase-production-build`, así que la comprobación NO corre
// durante `pnpm build`. Es lo que se quiere: compilar no necesita las
// variables del servicio, arrancar sí. La comprobación por petición de
// `configuracionDelServidor` se queda igual, como segunda capa: lo mismo que
// hace el desvío, donde la capa barata no sustituye a la que manda.
import { leerConfiguracion } from "@/lib/sesion/entorno";

/** Lo que el entorno llama una vez, al arrancar el servidor. */
export async function register(): Promise<void> {
  comprobarConfiguracion(process.env as Record<string, string | undefined>);
}

/**
 * Comprueba la configuración o lanza. Separada de `register` para poder
 * probarla con un entorno dado, sin arrancar un servidor.
 */
export function comprobarConfiguracion(entorno: Record<string, string | undefined>): void {
  leerConfiguracion(entorno);
}
