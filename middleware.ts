// HU-01.3 · La primera capa del desvío: una petición sin cookie de sesión no
// llega a cargar una página, va a la pantalla de entrada.
// Origen: openspec/specs/acceso/spec.md, requisito «Sin sesión no se ve ni se
// registra nada» (HU-01.CA-2).
//
// Lo que decide está en lib/sesion/desvio.ts, con sus pruebas
// (tests/unit/entrada.test.ts); aquí solo se lee la petición y se responde.
// Las tres condiciones de «Sesión vigente» las comprueba el servidor, en
// lib/sesion/pagina.ts, antes de mostrar nada: una cookie vieja o
// falsificada pasa por aquí y cae ahí.
import { NextResponse, type NextRequest } from "next/server";
import { decidirDesvio, hayCookieDeSesion } from "@/lib/sesion/desvio";

export function middleware(peticion: NextRequest) {
  const nombres = peticion.cookies.getAll().map(({ name }) => name);
  const adonde = decidirDesvio(peticion.nextUrl.pathname, hayCookieDeSesion(nombres));
  if (!adonde) return NextResponse.next();
  const destino = new URL(adonde, peticion.nextUrl.origin);
  return NextResponse.redirect(destino);
}

export const config = {
  // Todo menos lo que sirve el entorno. decidirDesvio lo vuelve a comprobar:
  // si este patrón cambiara, la decisión sigue siendo la misma.
  matcher: ["/((?!_next/|favicon.ico|robots.txt|sitemap.xml).*)"],
};
