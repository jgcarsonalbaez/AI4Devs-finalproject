// HU-07.3 · El cliente del servicio con la credencial del sistema: el que usa
// la ejecución recurrente, y nadie más.
// Origen: openspec/specs/no-reportados/spec.md, requisito «Protección de la
// ejecución recurrente» (punto E-6) y D-126.
// Pruebas: tests/unit/orquestacion.test.ts.
//
// ============================================================
// POR QUÉ ESTE CLIENTE NO SE PARECE AL DE LAS PERSONAS
// ============================================================
// El de lib/sesion/cliente.ts lleva las cookies de quien hace la petición, y
// consulta con SU pase: las reglas de la base lo cortan. Este no tiene
// persona: lleva la credencial del sistema, que OMITE las reglas de la base
// (medido el 01/12/2026: `service_role` tiene `rolbypassrls`).
//
// Por eso se construye con tres cosas apagadas a propósito:
//   · sin guardar sesión, sin refrescarla y sin leer nada de la URL. No hay
//     persona que mantener, y un cliente del sistema que guardara sesión en
//     algún sitio sería un pase del sistema fuera del entorno del servidor.
//
// Y POR ESO SOLO SE LE PIDEN OPERACIONES, NUNCA TABLAS (D-126). La credencial
// no tiene lectura de tablas, así que una consulta suya responde «permission
// denied»; lo que puede es ejecutar las cinco operaciones de la ejecución.
// Quien se las pide es lib/datos/separacion.ts, que es donde P5 lo vigila.
//
// ⚠️ ESTE MÓDULO NO SE IMPORTA DESDE NINGÚN COMPONENTE DE PÁGINA. Vive para la
// ruta de la ejecución, que corre en el servidor. Si apareciera en un árbol
// que llega al navegador, la credencial del sistema viajaría con él.
import { createClient } from "@supabase/supabase-js";
import type { ConfiguracionDelSistema } from "@/lib/no-reportado/entorno-del-sistema";
import type { ClienteDeOperaciones } from "@/lib/datos/separacion";

/**
 * El cliente de la ejecución recurrente.
 *
 * QUÉ DEVUELVE EN TODO SU DOMINIO: un cliente que sabe ejecutar operaciones.
 * Se declara como `ClienteDeOperaciones` —y no como el tipo del cliente
 * oficial— a propósito: así el resto del código solo puede pedirle
 * operaciones, y pedirle una tabla no compila. El límite se vuelve del tipo,
 * no de la disciplina.
 *
 * NO SE DETIENE: la configuración ya viene comprobada por
 * `leerConfiguracionDelSistema`, que es quien se detiene si falta algo.
 */
export function crearClienteDelSistema(config: ConfiguracionDelSistema): ClienteDeOperaciones {
  return createClient(config.url, config.claveDelSistema, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
  }) as unknown as ClienteDeOperaciones;
}
