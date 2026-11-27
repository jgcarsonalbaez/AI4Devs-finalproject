// HU-01.3 · La pantalla de entrada.
// Origen: openspec/specs/acceso/spec.md, requisito «Sin sesión no se ve ni se
// registra nada»: su pantalla y la operación que recibe el correo y la
// contraseña son la única excepción, lo único que una persona usa sin sesión.
//
// Fuera del grupo (dentro): no exige sesión, a propósito. El recorte v4 deja
// fuera el enlace para fijar la contraseña y la recuperación (HU-01.4 y
// HU-01.5), así que aquí no hay ningún enlace a eso.
import { Formulario } from "@/app/entrar/formulario";

export const metadata = { title: "Entrar · Controlador de Tiempo" };

export default function Entrar() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 p-6">
      <header>
        <h1 className="text-xl font-semibold">Controlador de Tiempo</h1>
        <p className="mt-1 text-sm text-slate-600">Entra con tu correo y tu contraseña.</p>
      </header>
      <Formulario />
    </main>
  );
}
