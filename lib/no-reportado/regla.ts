// HU-07.2 · El núcleo de la regla de clasificación de no reportados: qué
// parámetro rige hoy en cada organización, y quién entra y quién no al vencer
// el margen, con sus minutos de retraso.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Parámetro vigente»
// (HU-07.CA-13; RF-14, D-81, punto E-1) y «Clasificación de no reportados»
// (HU-07.CA-1, CA-2, CA-3, CA-4, CA-9; RF-9, D-35, D-68).
// Pruebas: tests/unit/no-reportado.test.ts.
//
// Es el único lugar del código que decide estas dos cosas. La ejecución
// recurrente (HU-07.3) las llama; no repite la regla.
//
// NADA DE AQUÍ MIRA EL RELOJ NI LA BASE. El instante entra como parámetro, y
// los datos —parámetros, avisos, no reportados de hoy— entran como listas ya
// leídas. Así los bordes se pueden probar con reloj controlado, y una misma
// llamada decide con un solo instante de principio a fin, como manda el
// requisito («El instante de la ejecución es el de la llamada»).
//
// LO QUE ESTE TICKET NO TRAE, y está declarado:
//   - Quién lee la base, en qué orden y con qué candado: HU-07.3. Esta regla no
//     sabe cuándo se leyeron sus listas, y ahí hay una condición que depende de
//     eso (ver `clasificarAsignacion`, condición 3).
//   - Los bordes de HU-07.6: dos asignaciones el mismo día y el aviso que llega
//     junto con la ejecución (HU-07.CA-16, CA-20). Esta regla clasifica UNA
//     asignación; que se la llame por cada una es de quien ejecuta.
//   - El riesgo aceptado D-79 sigue en pie y aquí se ve: todo se evalúa en el
//     día de la asignación, así que un margen que vence pasada su medianoche no
//     se reporta. No hay turnos nocturnos en esta entrega.

import {
  type Asignacion,
  type AvisoDelDia,
  clasificar,
  diaBienEscrito,
  diaDeLaAsignacion,
  diaEnZona,
  esDiaLaborable,
  vigenciaEn,
} from "@/lib/aviso/regla";

/** Las dos claves que admite la tabla `parametro`, con su CHECK en la base. */
export type Clave = "margen_minutos" | "intervalo_minutos";

/** Una organización, con lo que esta regla necesita de ella. */
export interface Organizacion {
  id: string;
  /** Nombre de la lista estándar de zonas; la base lo comprueba al insertar. */
  zonaHoraria: string;
}

/** Una fila de `parametro`, como la guarda la base. */
export interface Parametro {
  organizacionId: string;
  clave: Clave;
  valor: number;
  /** Primer día en que rige, AAAA-MM-DD. */
  vigenteDesde: string;
}

/** Un no reportado ya creado, con lo justo para no volver a crearlo. */
export interface NoReportadoDelDia {
  asignacionId: string;
  /** El día de la asignación al que corresponde, AAAA-MM-DD. */
  fecha: string;
}

/**
 * El resultado de buscar un parámetro vigente. **No lanza cuando falta**, y esa
 * es la decisión de diseño: el requisito manda que una organización sin
 * parámetro vigente no se clasifique, que **las demás sí**, y que se diga con un
 * mensaje propio. Lanzar pondría el radio del fallo en toda la llamada; con dos
 * resultados el radio es una organización, que es el que la especificación pide.
 */
export type Vigente =
  | { hay: true; valor: number; vigenteDesde: string }
  | { hay: false; mensaje: string };

/** Por qué una asignación no entra al reporte. Uno solo, el suyo. */
export type MotivoDeNoReportar =
  | "todavia-no-empieza"
  | "ya-termino"
  | "no-es-dia-laborable"
  | "ya-reportado"
  | "ya-aviso"
  | "margen-no-vencido";

/**
 * Qué hacer con una asignación en el instante de la ejecución. `fecha` viaja en
 * los dos casos: es el día de la asignación, lo que va en la columna `fecha` del
 * no reportado y lo que el registro necesita para decir de qué día habla.
 */
export type Clasificacion =
  | { reportar: true; fecha: string; minutosRetraso: number }
  | { reportar: false; fecha: string; motivo: MotivoDeNoReportar };

/**
 * La fecha de hoy de una organización: la de su propia zona horaria, no la del
 * servidor, que corre en UTC y para una organización de América cambia de día
 * por la tarde (punto E-1, D-81).
 *
 * Es la única fecha con la que se eligen los parámetros de esa organización. El
 * riesgo de que una asignación con cliente en otra zona vea el cambio unas horas
 * antes o después de su propia medianoche está aceptado en D-48 y D-58.
 */
export function hoyDeLaOrganizacion(organizacion: Organizacion, ahora: Date): string {
  return diaEnZona(ahora, organizacion.zonaHoraria);
}

/**
 * El valor vigente de una clave en una organización: el de la `vigente_desde`
 * más reciente que no pasa de la fecha de hoy de esa organización. Un valor con
 * `vigente_desde` de mañana no afecta a ninguna ejecución de hoy.
 *
 * TRES COSAS QUE DECIDE, Y POR QUÉ ASÍ:
 *
 *   - **Filtra por organización**, aunque quien llame deba pasarle solo los
 *     parámetros de esa organización. Un filtro de más cuesta una línea; un
 *     parámetro de otra organización aplicado a esta no se detectaría nunca.
 *   - **Comprueba la forma de `vigente_desde` antes de compararla**, porque la
 *     comparación es de texto y una fecha sin relleno de ceros elegiría el valor
 *     equivocado en silencio. Solo las de la clave que se le pide: el radio es la
 *     pregunta que se le hizo, no todo lo que haya en la lista. Una fecha
 *     imposible **lanza**, con mensaje nuestro: es un dato que la base no puede
 *     producir —la columna es `date`— y repararlo sería decidir con un dato que
 *     no entendemos. Su radio es la organización que lo trae **si quien ejecuta
 *     aísla cada organización**, como le exige el escenario «una organización
 *     falla»; si no la aísla, es toda la llamada.
 *   - **Ante dos filas con la misma `vigente_desde`, gana el valor menor.** No
 *     puede pasar viniendo de la base —UNIQUE (`organizacion_id`, `clave`,
 *     `vigente_desde`)—, y el desempate no está porque se espere, sino para que
 *     la respuesta no dependa del orden en que llegó la lista. Una función que
 *     devuelve una cosa u otra según el orden de sus filas no es determinista
 *     (control F4).
 *   - **Un valor que no es un entero de minutos se rechaza antes de ordenar.**
 *     Es la otra mitad de lo anterior, y FALTABA: con un valor no numérico el
 *     comparador devolvía `NaN`, el motor lo trata como `0`, `sort` es estable
 *     y ganaba la primera de la lista — mismo estado, dos respuestas. La
 *     cabecera afirmaba determinismo y el código no lo daba; lo cazó la
 *     revisión interna del tramo 7 (30/11/2026) y lo fijan N20 y P23, los dos
 *     vistos fallar contra el código sin corregir. Su radio es el de la fecha
 *     imposible, y por el mismo motivo: dato que la base no puede producir.
 *
 * NO REVALIDA LOS RANGOS del valor —margen mayor que 0, intervalo de 5 o más y
 * múltiplo de 5—: los garantizan los CHECK de la base, y volver a escribirlos
 * aquí sería tener la misma regla en dos sitios que pueden discrepar. Lo que sí
 * se comprueba es que el valor SEA un entero, que no es un rango sino la forma
 * del dato, igual que la forma de la fecha. Quien comprueba después que el
 * margen es un entero no negativo es `clasificar` (en `margenValido`), no
 * `vencimientoDelMargen`: esa función vive en `lib/aviso/regla.ts` y este
 * módulo NO la importa ni la llama *(decía lo contrario; corregido por la misma
 * revisión)*.
 */
export function parametroVigente(
  organizacion: Organizacion,
  parametros: Parametro[],
  clave: Clave,
  ahora: Date,
): Vigente {
  const hoy = hoyDeLaOrganizacion(organizacion, ahora);
  const candidatos = parametros
    .filter((p) => p.organizacionId === organizacion.id && p.clave === clave)
    .filter((p) => {
      if (!Number.isInteger(p.valor)) {
        throw new Error(
          `El valor «${p.valor}» de ${clave} de la organización «${organizacion.id}» no es un `
          + "número entero de minutos. La base no puede producirlo, así que no se repara: se "
          + "detiene, porque seguir sería decidir con un dato que no entendemos.",
        );
      }
      return diaBienEscrito(p.vigenteDesde, `de la vigencia de ${clave}`) <= hoy;
    })
    .sort((x, y) => {
      if (x.vigenteDesde !== y.vigenteDesde) return x.vigenteDesde < y.vigenteDesde ? 1 : -1;
      return x.valor - y.valor;
    });

  const elegido = candidatos[0];
  if (!elegido) {
    return {
      hay: false,
      mensaje: `La organización «${organizacion.id}» no tiene ${clave} vigente al ${hoy}: `
        + "no se clasifica, y no se usa ningún valor supuesto.",
    };
  }
  return { hay: true, valor: elegido.valor, vigenteDesde: elegido.vigenteDesde };
}

/**
 * Si una asignación entra al reporte en el instante de la ejecución, y con
 * cuántos minutos de retraso. Las cuatro condiciones del requisito, todas
 * evaluadas en el día de la asignación:
 *
 *   1. el día está dentro de su vigencia y es uno de sus días laborables;
 *   2. el instante de la ejecución es **posterior** al vencimiento del margen
 *      (en el instante exacto todavía no: D-68);
 *   3. no hay aviso de esa asignación para ese día;
 *   4. no hay ya un no reportado de esa asignación para ese día.
 *
 * LA CONDICIÓN 2 Y LOS MINUTOS SON EL MISMO CÁLCULO que «puntual o llegada
 * tardía» del aviso, y se toman de allí en vez de repetirse: `clasificar`
 * devuelve null hasta el vencimiento incluido y los minutos desde el inicio
 * comprometido después, que es exactamente lo que piden D-68 y el requisito. Un
 * solo lugar decide dónde está ese umbral; si se moviera, se movería para los
 * dos. Lo fijan los casos N7 y N9.
 *
 * LA CONDICIÓN 3 ES LA EXCEPCIÓN AL INSTANTE ÚNICO, y aquí no se puede
 * garantizar: el requisito manda comprobar el aviso con lo que hay en la base
 * **al tomar el candado**, no en el instante de la llamada. Esta función
 * comprueba lo que haya en la lista que le pasen, así que cumplir esa parte es de
 * quien ejecuta (HU-07.3): le toca leer los avisos dentro de la transacción de
 * esa asignación. Queda declarado porque desde aquí no se ve si lo hizo.
 *
 * EL ORDEN DE LOS MOTIVOS LO MANDA LA ESPECIFICACIÓN, no esta cabecera: está
 * en el requisito «Clasificación de no reportados» de `no-reportados`, con su
 * tabla de seis motivos, por decisión **D-115** (30/11/2026). Hasta esa fecha
 * esta cabecera lo justificaba citando **D-107**, que es del requisito «Motivo
 * cuando no hay botón» de `aviso-inicio` — otra capability y otra decisión: el
 * parecido de forma no es autoridad, y el hallazgo C1 de la revisión interna
 * del tramo 7 lo señaló. Lo que sigue explica cómo se aplica aquí:
 *
 *   - **Condición previa:** si el día no es un día de esta asignación —fuera de
 *     su vigencia, o no laborable— no hay nada más que mirar. Una asignación que
 *     terminó ayer no tiene aviso de hoy que valorar ni margen de hoy que vencer.
 *   - **Sobre un día que sí es suyo**, en este orden: `ya-reportado`, `ya-aviso`,
 *     `margen-no-vencido`. De lo que ya está escrito y no se deshace, a lo que
 *     puede cambiar en la próxima ejecución. El no reportado va primero porque
 *     nunca se borra (requisito «El no reportado se conserva»): una vez puesto,
 *     fija el resultado del resto del día. El margen va último porque es el único
 *     motivo que dejará de ser cierto hoy mismo.
 *
 * El motivo no cambia lo que se hace —en los seis casos no se crea nada—: es lo
 * que el registro de la ejecución puede decir. Por eso cada caso da un solo
 * motivo, el suyo, y no la lista de todo lo que se cumpla por ahí.
 *
 * NO SIEMPRE DEVUELVE UNA CLASIFICACIÓN: lanza, con mensaje propio y nombrando
 * el campo, en SEIS FAMILIAS de caso —y las tres primeras se descomponen en
 * tres motivos cada una, con mensaje distinto, así que «seis» cuenta por dónde
 * entra el dato y no por cuántos mensajes hay—. Las tres primeras familias las
 * declaraba ya; las otras tres FALTABAN, y las añadió la revisión interna del
 * tramo 7 (30/11/2026) —una cabecera que dice «qué devuelve en todo su dominio»
 * y se queda corta es peor que no tenerla, porque se lee como completa:
 *
 *   1. El inicio o el fin de la asignación **no pasan `diaBienEscrito`**, que
 *      son TRES motivos distintos y con tres mensajes distintos, no uno:
 *      *(a)* el año no cabe en cuatro dígitos —el techo—, *(b)* la cadena no
 *      tiene la forma AAAA-MM-DD, o *(c)* la tiene pero el día **no existe en
 *      el calendario** (el 31 de febrero). *Este punto decía solo «no tienen la
 *      forma AAAA-MM-DD», y con eso se quedaba corto en los otros dos: el
 *      techo entró en la ronda 3 y el calendario en la ronda 1, y la
 *      enumeración no los recogió — hallazgo 13 —MEDIO— de la revisión interna
 *      del paso 7, que nombró el techo; el calendario faltaba desde antes y
 *      sale al corregirlo. El piso del año NO entra aquí: vive en
 *      `diaParaCalculo`, y esta regla solo compara texto.*
 *   2. La fecha de uno de sus avisos, por los mismos tres motivos.
 *   3. La fecha de uno de sus no reportados, por los mismos tres.
 *   4. `horaInicio` u `horaFin` no tienen la forma HH:MM o HH:MM:SS.
 *   5. `zonaHorariaDelCliente` no es un nombre de zona que el entorno conozca,
 *      o `ahora` no es una fecha válida — dos mensajes distintos desde la
 *      corrección de `partesEnZona` (caso N21).
 *   6. `margenEnMinutos` no es un entero no negativo. **Y este llega TARDE:**
 *      lo comprueba `clasificar`, que es lo último que se evalúa, así que el
 *      mismo margen inválido lanza o no según datos que no tienen que ver con
 *      él —con un sábado devuelve `no-es-dia-laborable` y no lanza—. Queda
 *      DECLARADO, no corregido: adelantarlo cambiaría qué motivo devuelven
 *      casos que hoy están probados, y eso es cambio de comportamiento, no
 *      corrección (regla de corrección mínima). Entra como candidato a H-5.
 *
 * El radio está declarado en `diaBienEscrito` y en `vigenciaEn`: con esta regla
 * llamada una vez por asignación, lo que se pierde es la clasificación de esa
 * asignación **si quien ejecuta la aísla**, y toda la llamada si no.
 */
export function clasificarAsignacion(
  asignacion: Asignacion,
  avisos: AvisoDelDia[],
  yaReportados: NoReportadoDelDia[],
  margenEnMinutos: number,
  ahora: Date,
): Clasificacion {
  const fecha = diaDeLaAsignacion(asignacion, ahora);

  // Condición 1, como condición previa: el día tiene que ser un día de esta
  // asignación antes de que las demás condiciones signifiquen algo.
  const vigencia = vigenciaEn(asignacion, fecha);
  if (vigencia !== "vigente") return { reportar: false, fecha, motivo: vigencia };
  if (!esDiaLaborable(asignacion, fecha)) {
    return { reportar: false, fecha, motivo: "no-es-dia-laborable" };
  }

  // Condición 4, y después la 3. Las dos comparan fechas como texto, y por eso
  // cada fecha que SE MIRA pasa antes por su comprobación de forma: una fecha
  // mal escrita no coincidiría y se crearía un no reportado de más, que la
  // base rechazaría por su UNIQUE cuando ya es tarde para decir por qué.
  //
  // Lo que NO se puede decir —y la cabecera decía, hallazgo C9—: que se
  // comprueben TODAS. `some` corta en el primer verdadero, así que si la
  // primera fila ya coincide, las siguientes no se miran y su forma no se
  // valida. El efecto es inocuo: la decisión ya está tomada y es la misma. La
  // afirmación de más no lo era, porque convertía «se valida lo que se usa» en
  // «se valida todo», que es una garantía que este código no da.
  const reportado = yaReportados.some(
    (r) => r.asignacionId === asignacion.id
      && diaBienEscrito(r.fecha, "del no reportado") === fecha,
  );
  if (reportado) return { reportar: false, fecha, motivo: "ya-reportado" };

  const aviso = avisos.some(
    (a) => a.asignacionId === asignacion.id && diaBienEscrito(a.fecha, "del aviso") === fecha,
  );
  if (aviso) return { reportar: false, fecha, motivo: "ya-aviso" };

  // Condición 2 y los minutos, en el mismo cálculo que el aviso.
  const { minutosRetraso } = clasificar(ahora, asignacion, margenEnMinutos);
  if (minutosRetraso === null) return { reportar: false, fecha, motivo: "margen-no-vencido" };

  return { reportar: true, fecha, minutosRetraso };
}
