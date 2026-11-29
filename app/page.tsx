// La raíz del sistema no muestra nada: lleva al inicio, que vive dentro del
// grupo de rutas con sesión (app/(dentro)/inicio) y exige la sesión antes de
// mostrar cualquier cosa (HU-01.3).
//
// Antes de HU-01.3 este fichero era la página provisional del ticket H-2, que
// existía para que la aplicación compilara.
//
// Un desvío no filtra nada: quien llega sin cookie de sesión ya fue desviado
// por middleware.ts a la pantalla de entrada, y quien llega con una cookie que
// no vale cae en la comprobación de las tres condiciones del layout.
//
// HU-02.2: pasa por el lugar de autorización como toda ruta, aunque su regla
// sea «cualquiera, con o sin sesión». No es ceremonia: es lo que hace que un
// cambio futuro en esta página no se salte la compuerta sin que nadie lo note.
// Al no exigir sesión ni rol, la decisión no toca la base ni el servicio.
import { redirect } from "next/navigation";
import { exigirPermiso } from "@/lib/autorizacion/exigir";

export default async function Raiz() {
  await exigirPermiso("ver la raíz");
  redirect("/inicio");
}
