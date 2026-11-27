// HU-01.3 · El grupo de rutas que una persona usa con sesión.
// Origen: openspec/specs/acceso/spec.md, requisito «Sin sesión no se ve ni se
// registra nada» (HU-01.CA-2).
//
// Este layout exige la sesión antes de mostrar nada, así que toda página de
// este grupo queda protegida por construcción: una página nueva aquí dentro no
// puede olvidarse de comprobarla. La pantalla de entrada vive fuera del grupo,
// que es la excepción que el requisito permite.
import { exigirSesion } from "@/lib/sesion/pagina";
import { BotonDeSalir } from "@/app/(dentro)/salir";

export default async function LayoutDentro({ children }: Readonly<{ children: React.ReactNode }>) {
  await exigirSesion();
  return (
    <div className="mx-auto flex min-h-dvh max-w-md flex-col">
      <div className="flex-1">{children}</div>
      <footer className="flex justify-end p-4">
        <BotonDeSalir />
      </footer>
    </div>
  );
}
