// HU-06.2 · La regla del aviso de inicio: qué asignación toca, por qué no hay
// botón, y si un aviso es puntual o llegada tardía.
// Origen: openspec/specs/aviso-inicio/spec.md, sección «Vocabulario» (día de
// la asignación, inicio y fin comprometidos de hoy, vencimiento del margen y
// cambio de hora) y requisitos «Asignación pendiente de aviso» (HU-06.CA-4,
// CA-8; RF-6, D-44), «Motivo cuando no hay botón» (HU-06.CA-8), «Cuál
// asignación toca» (HU-06.CA-9, D-40; punto E-7, riesgo aceptado en D-58) y
// «Puntual o llegada tardía» (HU-06.CA-5, CA-6; RF-9, RF-13, D-68,
// HU-07.CA-2).
// Pruebas: tests/unit/aviso.test.ts.
//
// Es el único lugar del código que decide estas tres cosas. Quien registra el
// aviso (HU-06.3) y la pantalla del consultor (HU-06.4) lo llaman; no repiten
// la regla.
//
// DOS COSAS ENTRAN COMO PARÁMETRO, A PROPÓSITO
//   - El instante actual (`ahora`): ninguna función de aquí mira el reloj del
//     sistema, para que los bordes se puedan probar y para que una misma
//     petición decida con un solo instante de principio a fin.
//   - El margen en minutos: vive en la tabla `parametro`, que crea HU-07.1.
//     Quién lo lee y con qué fecha rige lo decide HU-07.2, en
//     `lib/no-reportado/regla.ts`.
//
// CUATRO PIEZAS SE EXPORTAN PARA HU-07.2, y no es conveniencia: su regla de
// clasificación tiene las mismas condiciones de fecha que esta —el día en una
// zona, la vigencia, el día laborable, la fecha comprobada antes de compararla
// como texto— y escribirlas dos veces sería tener la regla en dos sitios, que
// es justo lo que la cabecera de arriba promete que no pasa. Son `diaEnZona`,
// `diaBienEscrito`, `vigenciaEn` y `esDiaLaborable`. Si aparece un tercer
// consumidor, estas primitivas se ganan su propio módulo de fechas; con dos,
// moverlas costaría más que lo que aclara.
//
// LÍMITES DECLARADOS
//   - El día y la hora se calculan con el motor de zonas horarias del entorno
//     (Intl), que es el mismo que usa la base (`now() AT TIME ZONE zona`).
//     Si el entorno se construyera sin datos de zonas, `diaDeLaAsignacion`
//     rechazaría toda zona con mensaje nuestro en vez de dar una fecha
//     equivocada.
//   - Punto E-7 (D-58): cuando las asignaciones de una persona tienen clientes
//     en días distintos, «la primera del día» no está definida por el backlog.
//     Aquí se comparan los inicios comprometidos como instantes, sin mirar la
//     fecha local de cada uno, y ante un empate gana la de identificador
//     menor. El resultado es siempre el mismo para el mismo instante; no se
//     afirma que sea el que la persona espera en ese caso.

/** Una asignación, con lo que esta regla necesita de ella y de su cliente. */
export interface Asignacion {
  id: string;
  clienteId: string;
  /** Para la pantalla: de qué cliente es el aviso (HU-06.CA-9). */
  aliasDelCliente: string;
  zonaHorariaDelCliente: string;
  /** Primer día de vigencia, AAAA-MM-DD. */
  inicio: string;
  /** Último día de vigencia, AAAA-MM-DD; null es «sin fecha de fin». */
  fin: string | null;
  /** HH:MM o HH:MM:SS, hora local del cliente. */
  horaInicio: string;
  horaFin: string;
  /** De 1 (lunes) a 7 (domingo). */
  diasLaborables: number[];
}

/** Un aviso ya registrado, como lo guarda la base. */
export interface AvisoDelDia {
  asignacionId: string;
  /** El día de la asignación en que se recibió, AAAA-MM-DD. */
  fecha: string;
  recibidoEn: Date;
}

/** Los seis motivos por los que no hay botón, y ninguno más (HU-06.CA-8). */
export type Motivo =
  | "sin-asignacion"
  | "ya-aviso"
  | "horario-terminado"
  | "no-es-dia-laborable"
  | "todavia-no-empieza"
  | "ya-termino";

export type QueToca =
  | { estado: "pendiente"; asignacion: Asignacion; inicioComprometido: Date }
  | { estado: "sin-boton"; motivo: Motivo; asignacion?: Asignacion; aviso?: AvisoDelDia };

const HORA_VALIDA = /^([01][0-9]|2[0-3]):([0-5][0-9])(:([0-5][0-9]))?$/;
const FECHA_VALIDA = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$/;
const MINUTO_MS = 60 * 1000;

/** Las partes de un instante en una zona, con reloj de 24 horas. */
function partesEnZona(instante: Date, zona: string): {
  anio: number; mes: number; dia: number; hora: number; minuto: number; segundo: number;
} {
  // El instante se comprueba ANTES de formatear: si no, el `catch` de abajo
  // envuelve su fallo como «la zona no existe» y culpa a una zona que sí
  // existe. Corregido por la revisión interna del tramo 7 (30/11/2026), con el
  // caso N21 de `tests/unit/no-reportado.test.ts` visto fallar primero.
  if (Number.isNaN(instante.getTime())) {
    throw new Error(
      "El instante que se recibió no es una fecha válida, así que no se puede saber "
      + `qué día es en «${zona}». No se repara: se detiene.`,
    );
  }
  let partes;
  try {
    partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: zona,
      hourCycle: "h23",
      year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", second: "2-digit",
    }).formatToParts(instante);
  } catch {
    throw new Error(`La zona horaria «${zona}» no existe. La base solo acepta nombres de la lista estándar.`);
  }
  const de = (tipo: Intl.DateTimeFormatPartTypes): number => {
    const parte = partes.find((p) => p.type === tipo);
    if (!parte) throw new Error(`La zona horaria «${zona}» no dio la ${tipo} de la fecha.`);
    return Number(parte.value);
  };
  return {
    anio: de("year"), mes: de("month"), dia: de("day"),
    hora: de("hour"), minuto: de("minute"), segundo: de("second"),
  };
}

/** El mismo instante, leído como si su hora local fuera UTC. Sirve para comparar y para el desfase. */
function comoSiFueraUTC(instante: Date, zona: string): number {
  const p = partesEnZona(instante, zona);
  return Date.UTC(p.anio, p.mes - 1, p.dia, p.hora, p.minuto, p.segundo);
}

/** Minutos que la zona lleva respecto a UTC en ese instante. */
function desfase(instante: Date, zona: string): number {
  const sinMilisegundos = instante.getTime() - (instante.getTime() % 1000 + 1000) % 1000;
  return (comoSiFueraUTC(instante, zona) - sinMilisegundos) / MINUTO_MS;
}

/**
 * La fecha, AAAA-MM-DD, de un instante en una zona horaria. Es la primitiva de
 * toda regla que diga «hoy», y hay dos zonas distintas que la piden: la del
 * cliente, para el día de una asignación (abajo), y la de la organización, para
 * su fecha de hoy (HU-07.2, punto E-1 de D-81). Ninguna de las dos escribe su
 * propia aritmética.
 *
 * Se devuelve con relleno de ceros a propósito: la fecha se compara como texto
 * en varios sitios, y «2026-9-30» rompería esa comparación en silencio.
 */
export function diaEnZona(instante: Date, zona: string): string {
  const p = partesEnZona(instante, zona);
  const dos = (n: number) => String(n).padStart(2, "0");
  return `${String(p.anio).padStart(4, "0")}-${dos(p.mes)}-${dos(p.dia)}`;
}

/**
 * El día de la asignación: la fecha, AAAA-MM-DD, en la zona horaria de su
 * cliente. Toda regla que diga «hoy» sobre una asignación usa esta función y
 * ninguna otra (Vocabulario).
 */
export function diaDeLaAsignacion(asignacion: Asignacion, ahora: Date): string {
  return diaEnZona(ahora, asignacion.zonaHorariaDelCliente);
}

/** Días de cada mes en un año no bisiesto, de enero a diciembre. */
const DIAS_POR_MES = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * El año más bajo que `diaBienEscrito` acepta.
 *
 * No es una regla de dominio: es el borde exacto donde `Date.UTC` deja de
 * reinterpretar el año. Con 0 a 99 lo lee como 1900 a 1999; con 100 lo lee como
 * 100. La razón entera, con la medición contra el motor, está en la cabecera de
 * `diaBienEscrito`.
 */
const ANIO_MINIMO = 100;

/**
 * Si un año es bisiesto. Aritmética pura sobre el año proléptico gregoriano:
 * divisible por 4, salvo los múltiplos de 100 que no lo son de 400. No usa
 * `Date` a propósito — ver la cabecera de `diaBienEscrito`.
 *
 * Dominio: cualquier entero. Devuelve `true` o `false` para todos; no lanza.
 */
function esBisiesto(anio: number): boolean {
  return anio % 4 === 0 && (anio % 100 !== 0 || anio % 400 === 0);
}

/**
 * La misma fecha, después de comprobar que tiene la forma AAAA-MM-DD y que
 * **existe en el calendario**. La usan
 * LAS TRES comparaciones del módulo que son entre cadenas y no entre instantes:
 * las dos de vigencia (`vigenciaEn`) y la del día del aviso (`avisoDeHoy`). Las
 * tres fallan en silencio y en la dirección peligrosa con una fecha mal
 * escrita, cada una hacia su lado: las de vigencia dejan activa una asignación
 * terminada, y la del aviso vuelve a ofrecer el botón el mismo día.
 *
 * Se exporta desde HU-07.2, que compara como texto dos fechas más —la
 * `vigente_desde` de un parámetro y la `fecha` de un no reportado— y cae en el
 * mismo agujero por el mismo motivo. La comprobación vive aquí una sola vez.
 *
 * `cual` nombra el campo en el mensaje —«del inicio», «del fin», «del aviso»—
 * para que quien lo lea sepa qué arreglar, y el caso N26 lo exige: sin él los
 * tres mensajes eran indistinguibles.
 *
 * RADIO DEL FALLO, declarado a propósito: una sola asignación con una fecha
 * imposible **detiene el cálculo de todas** y el consultor pierde el botón que
 * tenía. Se acepta así porque es un dato que la base no puede producir —las tres
 * columnas son `date`— y porque seguir adelante significaría decidir con un dato
 * que no entendemos. Por lo mismo un `fin` **`undefined`** (una consulta que no
 * pidió la columna) lanza en vez de leerse como «sin fecha de fin»: el tipo dice
 * `string | null`, y `undefined` es un error de quien consulta, no un valor.
 *
 * EL CALENDARIO SE COMPRUEBA, Y NO BASTA LA FORMA (30/11/2026, hallazgo 2 de
 * la ronda 1 de Thibaut sobre el tramo 7). `FECHA_VALIDA` admite el día 31 en
 * cualquier mes, así que «2026-02-31» pasaba y el contrato de esta función
 * —que la spec de `aviso-inicio` ya daba por cumplido, y que el control F4 del
 * charter nombra con «el 30 de febrero»— era falso. La comprobación es
 * **aritmética**: tabla de días por mes y regla bisiesta. No se usa `Date` por
 * dos razones, y la segunda es la grave: un `Date` es un instante, así que mete
 * una zona que el dato no tenía; y **repara en silencio**, porque
 * `Date.UTC(2026, 1, 31)` devuelve el 3 de marzo. Reparar es decidir con un
 * dato que no entendemos.
 *
 * Y EL AÑO TIENE PISO, 0100 (30/11/2026, sospecha de la ronda 2 de Thibaut
 * sobre el tramo 7, confirmada contra el motor). `FECHA_VALIDA` admite `\d{4}`,
 * así que `0000-02-29` pasaba la forma Y el calendario —el año 0 es bisiesto en
 * el proléptico gregoriano, y `esBisiesto` lo dice bien—, y después
 * `diaDeLaSemana` lo entregaba a `Date.UTC(0, 1, 29)`. **JavaScript mapea los
 * años 0 a 99 a 1900-1999**, de modo que eso devuelve `1900-03-01`: mueve el
 * año un milenio y además repara el día, porque 1900 no es bisiesto. Medido con
 * Node `v26.5.0` el 30/11/2026: `Date.UTC(0,1,29)` → `1900-03-01T00:00:00.000Z`,
 * `Date.UTC(99,11,31)` → `1999-12-31`, `Date.UTC(100,0,1)` → `0100-01-01`. El
 * corte es exacto en 100, así que el piso es el límite del motor y no una regla
 * de dominio inventada.
 *
 * **Se rechaza aquí, en la puerta única**, y no en cada función que usa
 * `Date.UTC`. Si cada una se defendiera por su cuenta volveríamos al defecto
 * que cerró el hallazgo 2 de la ronda 1: una garantía que una función hermana se
 * salta no es una garantía. Las comparaciones de texto (`vigenciaEn`,
 * `avisoDeHoy` y las tres de `lib/no-reportado/regla.ts`) no necesitarían el
 * piso, pero un solo contrato para todos los llamadores vale más que un piso
 * ajustado por función.
 *
 * **LO QUE EL PISO NO CUBRE, Y HAY QUE DECIRLO** (hallazgo H4 de la revisión
 * interna del paso 7, 30/11/2026; la versión anterior de este párrafo decía
 * «las dos funciones que usan `Date.UTC`» y son **tres**). Las que reciben una
 * cadena —`diaDeLaSemana` e `instanteDe`— pasan por aquí. **`comoSiFueraUTC`
 * no**: toma su año de `partesEnZona`, es decir de `Intl`, no de una cadena, y
 * por ahí no hay puerta que cruzar. En el borde que este piso declara seguro eso
 * se nota: `instanteDe` sondea `deseado ± 1 día`, y para `0100-01-01` el sondeo
 * de `0099-12-31` da un desfase de **999 302 081,87 minutos** —unos 1900 años—
 * porque `Date.UTC(99, …)` se lee como 1999. **El resultado observable sale
 * bien**, porque el filtro de igualdad exacta descarta ese candidato y siempre
 * queda un sondeo limpio (medido el 30/11/2026: `inicioComprometido` con inicio
 * `0100-01-01` da `0100-01-01T05:18:08.000Z`), pero es un cálculo que **adivina
 * en silencio** dentro de un módulo que promete detenerse, y eso es lo que el
 * control F4 del charter prohíbe. Queda declarado, no corregido: la corrección
 * mínima de esta ronda es el piso, y arreglar `comoSiFueraUTC` es un cambio de
 * otro tamaño.
 *
 * DOMINIO COMPLETO, por si sirve de contrato: con cualquier `string` esta
 * función o devuelve esa misma cadena —forma correcta, año ≥ 0100 y día que
 * existe— o lanza, con el mensaje nombrando la fecha y el campo. No hay tercera
 * salida y no devuelve nada reparado. Como `FECHA_VALIDA` ya acota el mes a
 * 01-12 y el día a 01-31, la tabla se indexa siempre dentro de rango y el día es
 * siempre ≥ 1: lo que queda por comprobar es el piso del año y el techo del mes.
 *
 * RADIO DEL FALLO: el mismo que ya declara D-110 —detiene el cálculo de toda la
 * pantalla, no solo de la asignación que trae el dato—. **Y el piso SÍ lo
 * ensancha** (hallazgo H5 de la misma revisión; aquí decía que no lo ensanchaba
 * «porque las fechas vienen de columnas `date`», y era falso). PostgreSQL acepta
 * esos años sin problema —`'0099-12-31'::date` y `'0001-01-01'::date` son
 * válidos, comprobado contra el motor el 30/11/2026— y ninguno de los CHECK de
 * las tablas implicadas acota el año: los que hay son `asignacion_fin_check`,
 * `asignacion_horario_check`, `parametro_vigente_desde_finita_check` y
 * `no_reportado_fecha_finita_check`, y `isfinite` no mira el año. Así que una
 * columna `date` **puede** traer un año menor que 0100, y entonces este piso
 * detiene la pantalla entera. Se acepta dentro de D-110, que ya acepta ese radio
 * para una fecha imposible: lo que cambia es que ahora también lo tiene una
 * fecha que existe pero que el motor de JavaScript no sabe leer. Cerrarlo de
 * verdad es la misma pieza que D-110 deja para versiones futuras —un tipo de
 * fecha que no se pueda construir mal— y, mientras no exista, un CHECK de año
 * en las columnas lo haría imposible de traer; no se añade aquí por corrección
 * mínima.
 */
export function diaBienEscrito(fecha: string, cual: string): string {
  const partes = FECHA_VALIDA.exec(fecha);
  if (!partes) {
    throw new Error(`La fecha «${fecha}» ${cual} no tiene la forma AAAA-MM-DD.`);
  }
  const anio = Number(partes[1]);
  const mes = Number(partes[2]);
  const dia = Number(partes[3]);
  if (anio < ANIO_MINIMO) {
    throw new Error(
      // El piso se escribe con los cuatro dígitos, como el año que se rechaza:
      // un «menor que 100» junto a un año escrito «0000» se lee como otra cosa.
      // Se rellena aquí, desde la constante, para no tener el mismo número
      // escrito dos veces y que una copia se quede atrás.
      // Y la razón se enuncia como lo que es —el piso de ESTA comprobación, una
      // sola para todos los llamadores—, no como si el peligro alcanzara a
      // todos. No alcanza: de aquí salen tanto los cálculos que pasan por
      // `Date.UTC` como las comparaciones de texto, y a estas últimas un año
      // bajo no les hace nada. Decirles a ellas que «devolvería el día de otra
      // fecha» sería falso, y era lo que decía este mensaje (hallazgo H7 de la
      // revisión interna del paso 7, 30/11/2026).
      `La fecha «${fecha}» ${cual} tiene el año ${partes[1]}, menor que `
      + `${String(ANIO_MINIMO).padStart(4, "0")}, que es el piso de esta comprobación. `
      + `El piso existe porque «Date.UTC» lee los años 0 a 99 como 1900 a 1999, y por aquí `
      + `pasan los cálculos que lo usan: con un año así devolverían el día de otra fecha. `
      + `Se exige a todos los campos por igual, para no tener dos contratos. `
      + `No se repara: se detiene.`,
    );
  }
  const diasDelMes = mes === 2 && esBisiesto(anio) ? 29 : DIAS_POR_MES[mes - 1];
  if (dia > diasDelMes) {
    throw new Error(
      `La fecha «${fecha}» ${cual} no existe en el calendario: el mes ${partes[2]} de ${anio} `
      + `tiene ${diasDelMes} días. No se repara: se detiene.`,
    );
  }
  return fecha;
}

/** Día de la semana de una fecha, de 1 (lunes) a 7 (domingo). No depende de ninguna zona. */
function diaDeLaSemana(fecha: string): number {
  // Pasa por `diaBienEscrito` y no por `FECHA_VALIDA` a secas: `Date.UTC`
  // REPARA el día imposible —«2026-02-31» se vuelve el 3 de marzo— y esta
  // función devolvía entonces el día de la semana de OTRA fecha, sin avisar.
  // Una respuesta equivocada es peor que un fallo, y una garantía que una
  // función hermana se salta no es una garantía (caso N31; hallazgo 2 de la
  // ronda 1 de Thibaut sobre el tramo 7, 30/11/2026).
  const m = FECHA_VALIDA.exec(diaBienEscrito(fecha, "del día de la semana"));
  if (!m) throw new Error(`La fecha «${fecha}» no tiene la forma AAAA-MM-DD.`);
  const domingoCero = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  return domingoCero === 0 ? 7 : domingoCero;
}

/** Dónde cae un día respecto a la vigencia de una asignación. */
export type Vigencia = "vigente" | "todavia-no-empieza" | "ya-termino";

/**
 * Si un día está dentro de la vigencia de una asignación, y de qué lado queda
 * si no. Un `fin` nulo es «sin fecha de fin».
 *
 * LAS TRES FECHAS SE VALIDAN AQUÍ, y no es adorno: la comparación es de texto,
 * así que una fecha sin relleno de ceros falla al revés y en silencio
 * («2026-11-25» NO es mayor que «2026-9-30» porque '1' < '9'), y una asignación
 * terminada pasaría por activa OFRECIENDO el botón. El día evaluado se
 * comprueba también, aunque hoy sus dos únicos orígenes son `diaEnZona`, que ya
 * rellena los ceros: la función es exportada y no puede confiar en quien la
 * llame. Casos N23, N24 y P23.
 *
 * Se comparte con HU-07.2, que tiene la misma condición 1 de su regla —el día
 * dentro de la vigencia— con otros motivos alrededor. El que decide está aquí,
 * una sola vez; cada regla nombra el resultado a su manera.
 */
export function vigenciaEn(asignacion: Asignacion, dia: string): Vigencia {
  const hoy = diaBienEscrito(dia, "del día evaluado");
  if (hoy < diaBienEscrito(asignacion.inicio, "del inicio")) return "todavia-no-empieza";
  if (asignacion.fin !== null && hoy > diaBienEscrito(asignacion.fin, "del fin")) return "ya-termino";
  return "vigente";
}

/**
 * Si un día es uno de los días laborables de una asignación. Compartida con
 * HU-07.2 por el mismo motivo que `vigenciaEn`.
 */
export function esDiaLaborable(asignacion: Asignacion, dia: string): boolean {
  return asignacion.diasLaborables.includes(diaDeLaSemana(dia));
}

/**
 * El instante de una hora local de una zona, en un día dado.
 *
 * Cambio de hora (decidido en la spec): si esa hora no existe ese día, se toma
 * el primer instante válido posterior —el del salto—; si existe dos veces, la
 * primera. Así cada asignación tiene cada día un solo inicio y un solo fin.
 */
function instanteDe(fecha: string, hora: string, zona: string): Date {
  // Igual que `diaDeLaSemana`: por `diaBienEscrito`, porque el `Date.UTC` de
  // abajo repararía el día imposible y daría el instante de otro día.
  const f = FECHA_VALIDA.exec(diaBienEscrito(fecha, "del instante pedido"));
  if (!f) throw new Error(`La fecha «${fecha}» no tiene la forma AAAA-MM-DD.`);
  const h = HORA_VALIDA.exec(hora);
  if (!h) throw new Error(`La hora «${hora}» no tiene la forma HH:MM o HH:MM:SS.`);
  const deseado = Date.UTC(Number(f[1]), Number(f[2]) - 1, Number(f[3]),
                           Number(h[1]), Number(h[2]), Number(h[4] ?? 0));

  // Dos candidatos: la misma hora local resuelta con el desfase de antes y con
  // el de después del posible cambio de hora de ese día. Se mira un día entero
  // a cada lado; en una zona sin cambio ese día, los dos candidatos son el
  // mismo.
  //
  // El desfase NO se puede tomar del propio instante deseado leído como UTC:
  // en una zona adelantada a UTC ese punto ya cae del otro lado del cambio, y
  // entonces la primera de las dos ocurrencias no se genera nunca y se
  // devuelve la segunda. Así fallaba Madrid el 25/10/2026 a las 02:30, que
  // daba 01:30Z en vez de 00:30Z.
  //
  // POR QUÉ UN DÍA Y NO MEDIO. El punto que se sondea no es `deseado ± X`: es
  // ese punto leído con el desfase de la zona, o sea `deseado ± X + desfase`.
  // Con media jornada, una zona a +12 o más deja los dos sondeos del mismo
  // lado del cambio y vuelve el mismo defecto: Auckland el 05/04/2026 a las
  // 02:30 daba 14:30Z en vez de 13:30Z. El desfase máximo de la lista estándar
  // es +14, así que un día a cada lado cubre toda zona. Comprobado por fuerza
  // bruta contra el motor del entorno en las zonas con cambio de hora.
  const UN_DIA = 24 * 60 * MINUTO_MS;
  const candidatos = [deseado - UN_DIA, deseado + UN_DIA]
    .map((punto) => new Date(deseado - desfase(new Date(punto), zona) * MINUTO_MS));
  const validos = candidatos
    .filter((c) => comoSiFueraUTC(c, zona) === deseado)
    .map((c) => c.getTime());
  // La hora existe (una o dos veces): la primera.
  if (validos.length > 0) return new Date(Math.min(...validos));

  // No existe: el primer instante cuya hora local llega o pasa la pedida.
  // Se busca al segundo, dentro de una ventana que contiene el salto.
  const DOS_HORAS = 120 * MINUTO_MS;
  const momentos = candidatos.map((c) => c.getTime());
  let bajo = Math.min(...momentos) - DOS_HORAS;
  let alto = Math.max(...momentos) + DOS_HORAS;
  if (comoSiFueraUTC(new Date(alto), zona) < deseado) {
    throw new Error(`No se pudo situar la hora «${hora}» del ${fecha} en la zona «${zona}».`);
  }
  while (alto - bajo > 1000) {
    const medio = bajo + Math.floor((alto - bajo) / 2000) * 1000;
    if (medio <= bajo) break;
    if (comoSiFueraUTC(new Date(medio), zona) >= deseado) alto = medio;
    else bajo = medio;
  }
  return new Date(alto);
}

/** El inicio comprometido de hoy: la hora de inicio en el día de la asignación (Vocabulario). */
export function inicioComprometido(asignacion: Asignacion, ahora: Date): Date {
  return instanteDe(diaDeLaAsignacion(asignacion, ahora), asignacion.horaInicio,
                    asignacion.zonaHorariaDelCliente);
}

/** El fin de hoy: igual, con la hora de fin (Vocabulario). */
export function finDeHoy(asignacion: Asignacion, ahora: Date): Date {
  return instanteDe(diaDeLaAsignacion(asignacion, ahora), asignacion.horaFin,
                    asignacion.zonaHorariaDelCliente);
}

/** Un margen en minutos: entero no negativo, o no es un margen. */
/**
 * El margen, o se detiene. Dominio: **entero no negativo**, 0 incluido.
 *
 * Es MÁS ancho que el del modelo de datos, que exige `CHECK margen > 0`, y la
 * diferencia es deliberada: esta función no revalida los rangos que la base ya
 * garantiza, solo la FORMA del número, que es lo que el tipo `number` deja
 * pasar. Los dos dominios están fijados por pruebas —P24 de
 * `tests/unit/no-reportado.test.ts` el de aquí, y N2 de
 * `tests/base/prueba-no-reportado.py` el de la base—, para que ninguno de los
 * dos se mueva en silencio (hallazgo C6 de la revisión interna del tramo 7).
 */
function margenValido(margenEnMinutos: number): number {
  if (!Number.isInteger(margenEnMinutos) || margenEnMinutos < 0) {
    throw new Error(`El margen «${margenEnMinutos}» no es un número entero de minutos no negativo.`);
  }
  return margenEnMinutos;
}

/** El vencimiento del margen: el inicio comprometido más el margen vigente (Vocabulario). */
export function vencimientoDelMargen(asignacion: Asignacion, ahora: Date, margenEnMinutos: number): Date {
  return new Date(inicioComprometido(asignacion, ahora).getTime()
                  + margenValido(margenEnMinutos) * MINUTO_MS);
}

/** El aviso de esa asignación en su día de hoy, si lo hay. */
function avisoDeHoy(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): AvisoDelDia | undefined {
  const hoy = diaDeLaAsignacion(asignacion, ahora);
  return avisos.find(
    (a) => a.asignacionId === asignacion.id && diaBienEscrito(a.fecha, "del aviso") === hoy,
  );
}

/**
 * Si una asignación está pendiente de aviso. Las cuatro condiciones del
 * requisito, evaluadas en el día de la asignación:
 *   1. el día está dentro de su vigencia;
 *   2. el día es uno de sus días laborables;
 *   3. no tiene aviso para ese día;
 *   4. el instante actual no pasó del fin de hoy.
 * Se puede avisar desde que empieza el día, aunque falte para la hora de
 * inicio: no hay condición de «ya empezó».
 *
 * NO SIEMPRE DEVUELVE UN BOOLEANO: lanza, con mensaje propio y nombrando el
 * campo, si el inicio, el fin o la fecha de un aviso de esa asignación no
 * tienen la forma AAAA-MM-DD. Está en la cabecera de `diaBienEscrito`, con su
 * radio declarado; se dice también aquí porque esta es la función exportada y
 * quien la llame no lee las privadas. Casos N23, N24, N25 y N26.
 */
export function estaPendiente(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): boolean {
  return motivoDe(asignacion, avisos, ahora) === null;
}

/**
 * Por qué esta asignación no está pendiente, o null si lo está.
 *
 * DOS TRAMOS, Y EL SEGUNDO ES EL ORDEN DECIDIDO (Dirección, 28/11/2026). La
 * vigencia se comprueba primero, como CONDICIÓN PREVIA: fuera de su vigencia
 * una asignación no tiene horario hoy. Después, para una asignación activa,
 * manda `ORDEN_DE_MOTIVOS` en su mismo orden, así que entre los tres motivos
 * que puede dar una asignación activa gana el mismo que ganaría entre dos
 * asignaciones.
 *
 * CÓMO SE LLEGÓ AQUÍ, en tres pasos el mismo día. Al principio todo el orden de
 * aquí era otro y había dos respuestas posibles para la misma pregunta; estuvo
 * anotado como límite declarado con un solo par nombrado (tener el aviso de hoy
 * y estar fuera de vigencia). La revisión interna del paso 7 encontró otro par
 * sin nombrar que se alcanza **cada fin de semana después de la hora de fin**:
 * no es día laborable y además el horario de hoy ya terminó. Se alineó entonces
 * todo el orden, y al medir la consecuencia salió que una asignación NO vigente
 * pasaba a decir «el horario de hoy ya terminó» todos los días después de la
 * hora de fin: cierto, pero diciendo menos que «ya terminó». De ahí esta forma,
 * que quita el par alcanzable y conserva el mensaje bueno. **Tercer paso:** con
 * esta forma puesta, la especificación declaraba que quedaba un par discrepante
 * e inalcanzable; la tercera revisión interna midió que eran seis y cuatro
 * alcanzables, y la Dirección cerró el requisito (D-107) en vez de cambiar el
 * código, que ya hacía lo correcto.
 *
 * NO QUEDA NINGÚN LÍMITE (D-107, 28/11/2026). Aquí se declaraba uno: que con el
 * aviso de hoy Y fuera de vigencia gana «ya terminó» y no «ya avisó». No era un
 * límite, era el requisito sin terminar de escribir. La especificación dice
 * ahora que **cada asignación da un solo motivo, el suyo**, y que el orden de
 * `ORDEN_DE_MOTIVOS` elige entre los motivos dados, no entre todas las
 * condiciones que se cumplan por ahí: una asignación fuera de su vigencia no
 * tiene aviso de hoy, ni horario de hoy, ni días laborables que aportar. Con
 * eso no hay par discrepante que declarar. Lo destapó la tercera revisión
 * interna del paso 7, midiendo que los pares eran seis y cuatro alcanzables, no
 * uno inalcanzable. **El código no cambió:** ya se comportaba así.
 *
 * Lo fijan los casos N16b —las tres mitades— y N17b, que es el de dos
 * asignaciones.
 */
function motivoDe(asignacion: Asignacion, avisos: AvisoDelDia[], ahora: Date): Motivo | null {
  const hoy = diaDeLaAsignacion(asignacion, ahora);

  // CONDICIÓN PREVIA, no motivo de la lista: fuera de su vigencia la asignación
  // no tiene horario hoy, así que decir «el horario de hoy ya terminó» sería
  // cierto y diría menos. Esta sale antes que el orden decidido, y los dos
  // motivos que da son los dos de `Vigencia` por construcción del tipo.
  // Casos N23, N24 y P23; la validación de las fechas y por qué importa están
  // en `vigenciaEn`.
  const vigencia = vigenciaEn(asignacion, hoy);
  if (vigencia !== "vigente") return vigencia;

  // ASIGNACIÓN ACTIVA: aquí sí manda `ORDEN_DE_MOTIVOS`, en su mismo orden.
  if (avisoDeHoy(asignacion, avisos, ahora)) return "ya-aviso";
  if (ahora.getTime() > finDeHoy(asignacion, ahora).getTime()) return "horario-terminado";
  if (!esDiaLaborable(asignacion, hoy)) return "no-es-dia-laborable";
  return null;
}

/**
 * El orden entre asignaciones: la del inicio comprometido de hoy más temprano
 * y, ante un empate, la de identificador menor. Vale para elegir la pendiente
 * («Cuál asignación toca») y para elegir de qué asignación se muestra el
 * motivo («Motivo cuando no hay botón»).
 */
function masTemprana(unas: { asignacion: Asignacion; inicio: Date }[]) {
  return [...unas].sort((x, y) => {
    const porInicio = x.inicio.getTime() - y.inicio.getTime();
    if (porInicio !== 0) return porInicio;
    return x.asignacion.id < y.asignacion.id ? -1 : x.asignacion.id > y.asignacion.id ? 1 : 0;
  })[0];
}

/** El orden de los motivos cuando ninguna asignación está pendiente (decidido en la spec). */
const ORDEN_DE_MOTIVOS: Motivo[] = [
  "ya-aviso", "horario-terminado", "no-es-dia-laborable", "todavia-no-empieza", "ya-termino",
];

/**
 * Qué le toca a un consultor ahora: la asignación pendiente que ofrece el
 * aviso, o el motivo por el que no hay botón.
 *
 * De las pendientes, la del inicio comprometido de hoy más temprano. Si no hay
 * ninguna pendiente, se muestra un solo motivo —el primero que aplique en el
 * orden decidido— y, si ese motivo se refiere a una asignación y varias lo
 * DAN —el suyo, no las condiciones que cumplirían de hecho: D-107—, la de
 * inicio más temprano, con el mismo desempate.
 */
export function cualToca(asignaciones: Asignacion[], avisos: AvisoDelDia[], ahora: Date): QueToca {
  if (asignaciones.length === 0) return { estado: "sin-boton", motivo: "sin-asignacion" };

  const conSuMotivo = asignaciones.map((asignacion) => ({
    asignacion,
    inicio: inicioComprometido(asignacion, ahora),
    motivo: motivoDe(asignacion, avisos, ahora),
  }));

  const pendientes = conSuMotivo.filter((x) => x.motivo === null);
  if (pendientes.length > 0) {
    const elegida = masTemprana(pendientes);
    return { estado: "pendiente", asignacion: elegida.asignacion, inicioComprometido: elegida.inicio };
  }

  for (const motivo of ORDEN_DE_MOTIVOS) {
    const candidatas = conSuMotivo.filter((x) => x.motivo === motivo);
    if (candidatas.length === 0) continue;
    const elegida = masTemprana(candidatas);
    return {
      estado: "sin-boton",
      motivo,
      asignacion: elegida.asignacion,
      // EL AVISO VIAJA SOLO CON SU MOTIVO. Antes se adjuntaba con cualquiera, así
      // que una asignación vencida devolvía «ya terminó» Y el aviso de hoy, que
      // es justo lo que el requisito dice que no aporta: la pantalla podía pintar
      // la hora del aviso bajo «ya terminó». Solo el escenario «ya avisó» manda
      // mostrar esa hora. Lo fija N16b, mitad (b) (cuarta revisión interna).
      aviso: motivo === "ya-aviso" ? avisoDeHoy(elegida.asignacion, avisos, ahora) : undefined,
    };
  }
  // No hay camino hasta aquí: toda asignación da un motivo de la lista o es
  // pendiente. Si el orden se quedara corto, se dice en vez de callar.
  throw new Error("No se pudo decidir el motivo: ninguna asignación está pendiente y ninguna dio un motivo conocido.");
}

/**
 * Puntual o llegada tardía, con la hora del aviso. Es puntual si esa hora
 * llega hasta el instante del vencimiento del margen, incluido ese instante;
 * después es llegada tardía y guarda los minutos de retraso, contados desde el
 * inicio comprometido y sin fracción. El aviso tardío se acepta igual.
 *
 * UN SOLO INSTANTE, EL DEL AVISO. El día de la asignación y su inicio
 * comprometido salen de `recibidoEn`, no de cuándo se clasifique: el requisito
 * «Registrar el aviso» toma un solo instante y con él comprueba todo. Antes
 * entraba además el instante actual, y con el aviso y la clasificación en días
 * distintos del cliente —un aviso de las 23:59 clasificado a las 00:01— el
 * aviso se comparaba contra el inicio del día siguiente y un retraso de
 * dieciséis horas salía puntual.
 */
export function clasificar(
  recibidoEn: Date,
  asignacion: Asignacion,
  margenEnMinutos: number,
): { minutosRetraso: number | null } {
  const inicio = inicioComprometido(asignacion, recibidoEn);
  const vence = inicio.getTime() + margenValido(margenEnMinutos) * MINUTO_MS;
  if (recibidoEn.getTime() <= vence) return { minutosRetraso: null };
  return { minutosRetraso: Math.floor((recibidoEn.getTime() - inicio.getTime()) / MINUTO_MS) };
}
