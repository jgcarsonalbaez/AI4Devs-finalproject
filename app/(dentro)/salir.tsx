"use client";
// HU-01.3 · El botón de cerrar la sesión.
// Origen: openspec/specs/acceso/spec.md, requisito «Cerrar la sesión»
// (HU-01.CA-7), su escenario «el cierre falla y la sesión sigue abierta», y
// «Peticiones que vienen de otro sitio»: el cierre cambia la sesión del
// navegador, así que va por una acción del servidor que comprueba el origen,
// no por un enlace.
//
// El recorte v4 deja fuera cerrar las demás sesiones (HU-01.CA-11): se cierra
// solo la de este navegador, y el botón no promete otra cosa.
//
// POR QUÉ ES UN COMPONENTE DE CLIENTE. Cuando el cierre se logra, la acción
// desvía y aquí no se muestra nada. Cuando no se logra, la persona se queda en
// esta página y tiene que ver el aviso: para eso hace falta el estado de la
// acción, igual que en el formulario de la entrada.
import { useActionState } from "react";
import { accionDeCerrar, type EstadoDeLaEntrada } from "@/app/entrar/acciones";

const SIN_AVISO: EstadoDeLaEntrada = null;

export function BotonDeSalir() {
  const [aviso, enviar, enviando] = useActionState(accionDeCerrar, SIN_AVISO);

  return (
    <form action={enviar} className="flex flex-col items-end gap-2">
      {aviso && (
        // El tono cambia el color, no el texto: el texto viene de la regla.
        <p
          role="alert"
          className={aviso.tono === "servicio" ? "text-sm text-amber-700" : "text-sm text-red-700"}
        >
          {aviso.texto}
        </p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="rounded border px-3 py-2 text-sm font-medium disabled:opacity-60"
      >
        {enviando ? "Cerrando…" : "Cerrar sesión"}
      </button>
    </form>
  );
}
