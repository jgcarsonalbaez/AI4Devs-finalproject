// Configuración del entorno. Las cabeceras contra marcos de otro sitio son de
// HU-01.3; lo que dicen y por qué está en lib/sesion/cabeceras.ts, con su
// prueba en tests/unit/entrada.test.ts.
// La importación va por ruta relativa, no por el alias «@»: este fichero lo
// carga el entorno con su propio cargador, antes de que el alias del proyecto
// esté en juego.
import type { NextConfig } from "next";
import { cabecerasParaElEntorno } from "./lib/sesion/cabeceras";

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:ruta*", headers: cabecerasParaElEntorno() }];
  },
};

export default nextConfig;
