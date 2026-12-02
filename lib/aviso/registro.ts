/**
 * HU-06.3 · Qué hace el servidor con la petición de aviso.
 *
 * La petición nombra dos cosas —la asignación y el día que la pantalla
 * ofreció— y nada más (HU-06.CA-10). Con eso, este módulo decide **una de seis
 * respuestas**. La séptima la decide la base, ya con el candado puesto, porque
 * solo ahí se sabe: que la clasificación diga «puntual» cuando ya existe el no
 * reportado de ese día (D-124, y `public.registrar_aviso_inicio`).
 *
 * QUÉ RECIBE Y QUÉ DEVUELVE, EN TODO SU DOMINIO (control F4)
 *   Recibe la petición, los datos ya leídos —las asignaciones de ese consultor,
 *   los avisos que cuentan y el margen vigente de su organización— y el
 *   instante en que el sistema recibió el toque. Devuelve siempre una de las
 *   seis respuestas, o **se detiene** con mensaje propio si un dato no se puede
 *   leer: un día mal escrito o imposible, un instante ilegible, un margen que
 *   no es un entero no negativo. No repara ni interpreta ninguno de los tres:
 *   reparar es decidir con un dato que no entendemos.
 *
 * RADIO DEL FALLO
 *   Una petición. Esta función decide sobre la petición de una persona y no
 *   recorre nada: si se detiene, se detiene esa petición, y la pantalla puede
 *   reintentar (HU-06.CA-11).
 *
 * POR QUÉ NO VUELVE A ESCRIBIR LA REGLA
 *   El cálculo vive en `./regla` y aquí se LLAMA. En particular, el motivo de
 *   la asignación nombrada se obtiene llamando a `cualToca` **con esa sola
 *   asignación** en vez de derivar el motivo otra vez: `motivoDe` no se
 *   exporta a propósito, y duplicarlo sería tener la misma regla en dos sitios
 *   que pueden discrepar. Es el mismo argumento con el que D-124 sacó el
 *   cálculo de la base.
 *
 * LO QUE ESTE MÓDULO NO HACE
 *   No lee de la base ni escribe en ella: recibe lo leído y devuelve la
 *   decisión. Quien lee y quien llama a la operación es la ruta de HU-06.4,
 *   que es la que tiene la sesión. Así los bordes —el instante exacto del
 *   vencimiento, el día que ya no es el de hoy— se prueban sin base.
 */
import { NO_EXISTE } from "@/lib/datos/separacion";

import type { Asignacion, AvisoDelDia, Motivo } from "./regla";
import {
  clasificar, cualToca, diaBienEscrito, diaDeLaAsignacion, inicioComprometido,
} from "./regla";

/** Lo que la pantalla nombra, y nada más (HU-06.CA-10). */
export interface Peticion {
  asignacionId: string;
  /** El día de la asignación que la pantalla ofreció, AAAA-MM-DD. */
  dia: string;
}

/** Lo ya leído que la decisión necesita. */
export interface DatosDelConsultor {
  /** Las asignaciones de ese consultor, ya filtradas por su organización. */
  asignaciones: Asignacion[];
  /** Los avisos que cuentan para esas asignaciones. */
  avisos: AvisoDelDia[];
  /**
   * El margen vigente de su organización, en minutos, elegido con la fecha de
   * hoy de la ORGANIZACIÓN en el instante del toque —`parametroVigente`, D-81—,
   * no con el día de la asignación, que es el del cliente. La base lo
   * recomprueba con esa misma fecha (`20261202003000`): si quien lee lo elige
   * con otra, la base rechaza avisos legítimos el día que entra un margen nuevo.
   */
  margenEnMinutos: number;
}

/** Las seis respuestas que decide el servidor, y ninguna más. */
export type Decision =
  | {
      accion: "registrar";
      asignacionId: string;
      dia: string;
      recibidoEn: Date;
      /** Nulo es puntual; un número, los minutos de la llegada tardía. */
      minutosRetraso: number | null;
      /**
       * El inicio comprometido con el que se clasificó (D-128).
       *
       * Viaja con la decisión porque la base lo COMPRUEBA: la operación
       * verifica que ese instante, leído como hora local del cliente, sea el
       * día del aviso a la hora de inicio de la asignación, y que los minutos
       * cuadren con él y con el margen vigente. Así la base puede negarse a
       * creer una clasificación falsa sin calcularla ella —que es lo que
       * D-124 prohíbe, porque `AT TIME ZONE` y la especificación discrepan el
       * día de un cambio de hora—.
       */
      inicioComprometido: Date;
    }
  | { accion: "ya-avisado"; aviso: AvisoDelDia }
  | { accion: "pantalla-vieja"; mensaje: string }
  | { accion: "no-es-la-que-toca"; toca: Asignacion; mensaje: string }
  | { accion: "sin-boton"; motivo: Motivo; toca?: Asignacion; mensaje: string }
  | { accion: "no-existe"; codigo: number; mensaje: string };

/** Lo que se le dice a quien pide una asignación ajena o inexistente: lo mismo (D-67). */
const AJENA_O_INEXISTENTE: Decision = Object.freeze({
  accion: "no-existe",
  codigo: NO_EXISTE.codigo,
  mensaje: NO_EXISTE.mensaje,
} as const);

/**
 * El orden de las comprobaciones ES el requisito, no una preferencia.
 *
 * «Ya tiene aviso ese día» va ANTES que «el día nombrado ya no es el de hoy»:
 * así un reintento del navegador que nombra el día de ayer, con el aviso de
 * ayer hecho, recibe ESE aviso en vez de «la pantalla quedó vieja». Al revés,
 * un reintento perdería la confirmación de un aviso que sí se registró, que es
 * justo lo que HU-06.CA-3 y HU-06.CA-11 prohíben.
 */
export function queHacerConLaPeticion(
  peticion: Peticion,
  datos: DatosDelConsultor,
  recibidoEn: Date,
): Decision {
  const suya = datos.asignaciones.find((a) => a.id === peticion.asignacionId);
  if (!suya) return AJENA_O_INEXISTENTE;

  // Comprueba la forma del día antes de compararlo como texto: `diaBienEscrito`
  // rechaza lo mal escrito y lo imposible —el 30 de febrero— nombrando el dato.
  const dia = diaBienEscrito(peticion.dia, "de la asignación que la pantalla ofreció");

  const yaAvisado = datos.avisos.find((v) => v.asignacionId === suya.id && v.fecha === dia);
  if (yaAvisado) return { accion: "ya-avisado", aviso: yaAvisado };

  const diaDeHoy = diaDeLaAsignacion(suya, recibidoEn);
  if (dia !== diaDeHoy) {
    return {
      accion: "pantalla-vieja",
      mensaje: "La pantalla quedó vieja: hay que volver a abrirla para avisar.",
    };
  }

  // Dos preguntas a la MISMA regla: si la nombrada está pendiente, y cuál toca.
  const laNombrada = cualToca([suya], datos.avisos, recibidoEn);
  const laQueToca = cualToca(datos.asignaciones, datos.avisos, recibidoEn);
  const toca = laQueToca.estado === "pendiente" ? laQueToca.asignacion : undefined;

  if (laNombrada.estado !== "pendiente") {
    return {
      accion: "sin-boton",
      motivo: laNombrada.motivo,
      ...(toca ? { toca } : {}),
      mensaje: "Esa asignación no admite aviso ahora.",
    };
  }

  if (!toca || toca.id !== suya.id) {
    // `toca` no puede faltar aquí —la nombrada está pendiente, así que alguna
    // lo está—, pero si faltara, responder «no es la que toca» sin decir cuál
    // sería mentir por omisión. Se detiene en vez de inventarlo.
    if (!toca) {
      throw new Error(
        `La asignación «${suya.id}» está pendiente y aun así ninguna toca. Es un estado que la `
        + "regla no puede producir, así que no se interpreta: se detiene.",
      );
    }
    return {
      accion: "no-es-la-que-toca",
      toca,
      mensaje: `Ahora toca la asignación de ${toca.aliasDelCliente}.`,
    };
  }

  const { minutosRetraso } = clasificar(recibidoEn, suya, datos.margenEnMinutos);
  // El mismo inicio comprometido que `clasificar` usó por dentro. Se llama a
  // la regla otra vez en vez de devolverlo desde `clasificar`: así `clasificar`
  // sigue teniendo una sola responsabilidad, y las dos llamadas parten del
  // MISMO instante, así que no pueden discrepar.
  return {
    accion: "registrar",
    asignacionId: suya.id,
    dia,
    recibidoEn,
    minutosRetraso,
    inicioComprometido: inicioComprometido(suya, recibidoEn),
  };
}
