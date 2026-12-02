// HU-06.4 · Une lo que se lee con lo que se decide: abrir la pantalla y avisar.
// Origen: openspec/specs/aviso-inicio/spec.md, requisitos «Pantalla del
// consultor» y «Registrar el aviso» (D-124, D-127, D-128, D-143, D-146).
// Pruebas: tests/unit/pantalla-del-consultor.test.ts.
//
// UN SOLO INSTANTE. Quien llama lo toma y aquí no se mira el reloj: con el mismo
// se elige el margen, se decide qué toca, se clasifica y se registra.
//
// QUÉ DEVUELVE EN TODO SU DOMINIO (control F4): `leerLaPantalla`, una vista;
// `avisar`, una respuesta. Las dos LANZAN si una lectura o el registro fallan,
// o si un dato no se entiende: nunca una confirmación de un aviso que no se vio
// registrado. RADIO: la petición de esa persona.
import {
  asignacionesDelConsultor, avisosDelConsultor, margenVigente, registrarAviso,
  type ClienteDeOperaciones, type Filtrable, type Identidad, type VariasFilas,
} from "@/lib/datos/separacion";

import {
  NO_REGISTRADO, confirmacionDe, textoDelMotivo, vistaDelConsultor,
  type RespuestaDelAviso, type Vista,
} from "./pantalla";
import { queHacerConLaPeticion, type Peticion } from "./registro";
import { diaBienEscrito, diaDeLaAsignacion } from "./regla";

type ClienteDeLectura<Q> = { from(tabla: string): { select(columnas?: string): Q } };

/** Lo que ve el consultor al abrir la aplicación en ese instante. */
export async function leerLaPantalla<Q extends Filtrable<Q> & VariasFilas>(
  cliente: ClienteDeLectura<Q>,
  identidad: Identidad,
  ahora: Date,
): Promise<Vista> {
  const asignaciones = await asignacionesDelConsultor(cliente, identidad);
  const avisos = await avisosDelConsultor(
    cliente, identidad, asignaciones.map((a) => diaDeLaAsignacion(a, ahora)));
  return vistaDelConsultor(asignaciones, avisos, ahora);
}

/** Qué pasa con el toque del botón que llegó en ese instante. */
export async function avisar<Q extends Filtrable<Q> & VariasFilas>(
  cliente: ClienteDeLectura<Q> & ClienteDeOperaciones,
  identidad: Identidad,
  peticion: Peticion,
  recibidoEn: Date,
): Promise<RespuestaDelAviso> {
  // Antes de leer: el día nombrado también es un filtro de la consulta.
  const dia = diaBienEscrito(peticion.dia, "de la asignación que la pantalla ofreció");

  // El margen se pide siempre, también para un aviso que ya existe: es el mismo
  // orden de la base, que se detiene sin margen antes de buscar el aviso.
  const [asignaciones, margenEnMinutos] = await Promise.all([
    asignacionesDelConsultor(cliente, identidad),
    margenVigente(cliente, recibidoEn),
  ]);
  // El día de hoy de cada asignación, y el que nombró la petición: un reintento
  // de ayer tiene que encontrar el aviso de ayer.
  const avisos = await avisosDelConsultor(
    cliente, identidad, [...asignaciones.map((a) => diaDeLaAsignacion(a, recibidoEn)), dia]);

  const decision = queHacerConLaPeticion(
    peticion, { asignaciones, avisos, margenEnMinutos }, recibidoEn);
  const nombrada = asignaciones.find((a) => a.id === peticion.asignacionId);

  switch (decision.accion) {
    case "no-existe":
    case "pantalla-vieja":
    case "no-es-la-que-toca":
      return { tipo: "informacion", texto: decision.mensaje };
    case "sin-boton": {
      const motivo = textoDelMotivo(decision.motivo, nombrada);
      return {
        tipo: "informacion",
        texto: decision.toca
          ? `${motivo} Ahora toca la asignación de ${decision.toca.aliasDelCliente}.`
          : motivo,
      };
    }
    case "ya-avisado":
    case "registrar": {
      // Las dos decisiones nombran una asignación suya, así que está en la lista.
      if (!nombrada) throw new Error("La decisión nombra una asignación que no se leyó. No se confirma nada.");
      if (decision.accion === "ya-avisado") return confirmacionDe(nombrada, decision.aviso.recibidoEn);
      const registro = await registrarAviso(cliente, decision);
      if (registro.estado === "volver-a-pedir") return NO_REGISTRADO;
      return confirmacionDe(nombrada, new Date(registro.aviso.recibidoEn));
    }
  }
}
