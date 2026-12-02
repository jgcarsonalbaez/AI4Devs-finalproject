"use client";
// HU-06.4 · El botón «Inicio de Actividades» y lo que se ve después de tocarlo.
// Origen: openspec/specs/aviso-inicio/spec.md, requisito «Pantalla del
// consultor» (HU-06.CA-1, CA-9, CA-11).
//
// La confirmación sale SOLO de la respuesta del servidor: aquí no se calcula
// ninguna hora. Sin conexión la acción no responde, y por eso se envuelve: la
// persona ve que el aviso no quedó y el botón sigue para reintentar.
// Límite declarado: sin JavaScript en el navegador el botón no envía nada.
import { useActionState } from "react";
import { unstable_rethrow } from "next/navigation";
import { accionDeAvisar } from "./acciones";
import { NO_REGISTRADO, type RespuestaDelAviso } from "@/lib/aviso/pantalla";
import { Confirmado } from "./confirmado";

async function avisarOReintentar(
  anterior: RespuestaDelAviso | null,
  datos: FormData,
): Promise<RespuestaDelAviso> {
  try {
    return await accionDeAvisar(anterior, datos);
  } catch (error) {
    unstable_rethrow(error);
    return NO_REGISTRADO;
  }
}

export function BotonDeAviso(
  { asignacionId, dia, cliente }: Readonly<{ asignacionId: string; dia: string; cliente: string }>,
) {
  const [respuesta, enviar, enviando] = useActionState(avisarOReintentar, null);

  if (respuesta?.tipo === "confirmacion") {
    return (
      <>
        <Confirmado hora={respuesta.hora} cliente={respuesta.cliente} />
        <VolverAAbrir />
      </>
    );
  }
  if (respuesta?.tipo === "informacion") {
    return (
      <>
        <p role="alert" className="text-base text-amber-700">{respuesta.texto}</p>
        <VolverAAbrir />
      </>
    );
  }
  return (
    <form action={enviar} className="flex flex-col gap-4">
      <p className="text-base text-slate-700">Cliente: <strong>{cliente}</strong></p>
      <input type="hidden" name="asignacion" value={asignacionId} />
      <input type="hidden" name="dia" value={dia} />
      {respuesta && !enviando && (
        <p role="alert" className="text-base text-red-700">{respuesta.texto}</p>
      )}
      <button
        type="submit"
        disabled={enviando}
        className="rounded-lg bg-slate-900 px-4 py-6 text-lg font-semibold text-white disabled:opacity-60"
      >
        Inicio de Actividades
      </button>
    </form>
  );
}

/** Carga la página de nuevo entera, para leer qué toca ahora. */
function VolverAAbrir() {
  return (
    <a href="/inicio" className="text-sm underline">Volver a abrir la pantalla</a>
  );
}
