// HU-01.3 · El botón de cerrar la sesión.
// Origen: openspec/specs/acceso/spec.md, requisito «Cerrar la sesión»
// (HU-01.CA-7) y «Peticiones que vienen de otro sitio»: el cierre cambia la
// sesión del navegador, así que va por una acción del servidor que comprueba
// el origen, no por un enlace.
//
// El recorte v4 deja fuera cerrar las demás sesiones (HU-01.CA-11): se cierra
// solo la de este navegador, y el botón no promete otra cosa.
import { accionDeCerrar } from "@/app/entrar/acciones";

export function BotonDeSalir() {
  return (
    <form action={accionDeCerrar}>
      <button type="submit" className="rounded border px-3 py-2 text-sm font-medium">
        Cerrar sesión
      </button>
    </form>
  );
}
