// HU-06.4 · La pantalla del consultor: el botón único del aviso, la confirmación
// o el motivo por el que no hay botón.
// Origen: openspec/specs/aviso-inicio/spec.md, requisito «Pantalla del
// consultor» (HU-06.CA-1, CA-2, CA-9, CA-12, CA-14, CA-15; D-31, D-62).
//
// Quien no tiene el rol de consultor no tiene aviso que dar y ve solo que su
// sesión está abierta: la pantalla de inicio según rol quedó fuera del recorte
// (HU-02.3 diferido, HU-02.CA-11).
//
// El layout del grupo exige la sesión —la compuerta por construcción— y esta
// página pasa además por el lugar de autorización (HU-02.2). Si una lectura
// falla, la página falla: no muestra un botón ni una hora que no se leyeron.
import { exigirPermiso } from "@/lib/autorizacion/exigir";
import { misRoles } from "@/lib/autorizacion/permisos";
import { leerLaPantalla } from "@/lib/aviso/avisar";
import { clienteDeLaPeticion } from "@/lib/sesion/peticion";
import { BotonDeAviso } from "./boton";
import { Confirmado } from "./confirmado";

export const metadata = { title: "Inicio · Controlador de Tiempo" };

export default async function Inicio() {
  const ahora = new Date();
  const quien = await exigirPermiso("ver el inicio");
  if (!quien) throw new Error("Ver el inicio exige una sesión, y la compuerta no devolvió quién pregunta.");
  const cliente = await clienteDeLaPeticion();
  const esConsultor = (await misRoles(cliente, quien)).includes("consultor");
  const vista = esConsultor ? await leerLaPantalla(cliente, quien, ahora) : null;

  return (
    <main className="flex flex-col gap-4 p-6">
      <h1 className="text-xl font-semibold">Controlador de Tiempo</h1>
      {vista === null && (
        <p className="text-sm text-slate-600">
          Tu sesión está abierta. El aviso de inicio es de quien tiene el rol de consultor.
        </p>
      )}
      {vista?.tipo === "boton" && (
        <BotonDeAviso asignacionId={vista.asignacionId} dia={vista.dia} cliente={vista.cliente} />
      )}
      {vista?.tipo === "confirmacion" && <Confirmado hora={vista.hora} cliente={vista.cliente} />}
      {vista?.tipo === "motivo" && <p className="text-base text-slate-700">{vista.texto}</p>}
    </main>
  );
}
