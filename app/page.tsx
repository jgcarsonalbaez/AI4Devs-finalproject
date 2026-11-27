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
import { redirect } from "next/navigation";

export default function Raiz() {
  redirect("/inicio");
}
