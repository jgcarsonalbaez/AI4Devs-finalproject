// HU-01.3 · Las cabeceras que lleva toda respuesta del sistema.
// Origen: openspec/specs/acceso/spec.md, requisito «Peticiones que vienen de
// otro sitio»: ninguna página del sistema se deja mostrar dentro de un marco
// de otro sitio. Sin esto, otro sitio podría mostrar la pantalla escondida y
// hacer que la persona toque el botón creyendo tocar otra cosa, y la petición
// saldría del propio sitio y pasaría la regla del origen.
// Pruebas: tests/unit/entrada.test.ts. Las aplica next.config.ts a toda ruta.
//
// Las dos formas, a propósito: `frame-ancestors` es la vigente y la que manda
// donde se entiende; `X-Frame-Options` es la antigua y sigue siendo la que
// aplican los navegadores que no implementan la primera. Decir solo una
// dejaría fuera a unos o a otros.

/** Las cabeceras, por nombre. Toda ruta del sistema las lleva. */
export function cabecerasDelSistema(): Record<string, string> {
  return {
    "X-Frame-Options": "DENY",
    "Content-Security-Policy": "frame-ancestors 'none'",
  };
}

/** Las mismas, con la forma que pide la configuración del entorno. */
export function cabecerasParaElEntorno(): { key: string; value: string }[] {
  return Object.entries(cabecerasDelSistema()).map(([key, value]) => ({ key, value }));
}
