"use client";
// HU-01.3 · El formulario de la pantalla de entrada. Lo único que una persona
// usa sin sesión.
// Origen: openspec/specs/acceso/spec.md, requisitos «Entrar con cuenta activa»
// y «Mensaje único ante credenciales incorrectas».
//
// Primero para teléfono, como el resto de las pantallas del producto (RNF del
// PRD): una columna, campos grandes y un solo botón.
import { useActionState } from "react";
import { accionDeEntrar, type EstadoDeLaEntrada } from "@/app/entrar/acciones";

const SIN_AVISO: EstadoDeLaEntrada = null;

export function Formulario() {
  const [aviso, enviar, enviando] = useActionState(accionDeEntrar, SIN_AVISO);

  return (
    <form action={enviar} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Correo</span>
        <input
          type="email"
          name="correo"
          autoComplete="username"
          required
          className="rounded border px-3 py-2 text-base"
        />
      </label>

      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Contraseña</span>
        <input
          type="password"
          name="contrasena"
          autoComplete="current-password"
          required
          className="rounded border px-3 py-2 text-base"
        />
      </label>

      {aviso && (
        // El tono cambia el color, no el texto: el texto del rechazo es el
        // mismo exista o no la cuenta (D-59).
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
        className="rounded bg-slate-900 px-3 py-2 text-base font-medium text-white disabled:opacity-60"
      >
        {enviando ? "Entrando…" : "Entrar"}
      </button>
    </form>
  );
}
