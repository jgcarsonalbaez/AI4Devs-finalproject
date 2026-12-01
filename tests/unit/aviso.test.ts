// HU-06.2 · Regla de la asignación pendiente de aviso: cuál toca, los seis
// motivos por los que no hay botón, puntual o llegada tardía con sus minutos,
// y el instante exacto del vencimiento.
// Origen: openspec/specs/aviso-inicio/spec.md, sección «Vocabulario» (día de
// la asignación, inicio y fin comprometidos de hoy, vencimiento del margen y
// cambio de hora) y requisitos «Asignación pendiente de aviso»
// (HU-06.CA-4, CA-8; RF-6, D-44), «Motivo cuando no hay botón» (HU-06.CA-8),
// «Cuál asignación toca» (HU-06.CA-9, D-40, punto E-7 de D-58) y «Puntual o
// llegada tardía» (HU-06.CA-5, CA-6; RF-9, RF-13, D-68, HU-07.CA-2).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// El reloj se pasa como parámetro: ninguna función de esta regla mira la hora
// del sistema, para que los bordes —el instante exacto del vencimiento, el
// primer segundo después, el cambio de hora— se puedan probar.
//
// El margen también entra como parámetro: vive en `parametro`, que crea
// HU-07.1 (tramo 6). Quién lo lee y con qué fecha rige lo decide HU-07.2, y se
// prueba en `tests/unit/no-reportado.test.ts`.
//
// LOS 58 CASOS QUE HABÍA EN HU-07.2 FUERON LA RED DE UN REFACTOR: el módulo
// pasó a exportar cuatro primitivas de fecha —`diaEnZona`, `diaBienEscrito`,
// `vigenciaEn` y `esDiaLaborable`— y `diaDeLaAsignacion` y `motivoDe` quedaron
// escritas sobre ellas. Ninguno de esos 58 cambió entonces, a propósito: que
// siguieran en verde es lo que probó que el comportamiento no se movió.
//
// HOY SON 66, Y DOS DE ELLOS SÍ CAMBIARON (hallazgos 7 y 8 —MEDIO— de la
// revisión interna del paso 7, 30/11/2026). Esta cabecera decía «ESTOS 58
// CASOS» y «ninguno de estos casos cambió» en el commit que reescribió **N32 y
// P29** para mover el piso del año a su propia puerta; el 58 se corrigió en el
// readme y en dos sitios de la especificación, y se quedó justo aquí, en el
// fichero que se estaba editando. Y la cuenta de primitivas exportadas es
// **cinco** desde esa misma ronda: la quinta es `diaParaCalculo`, y su único
// consumidor de fuera del módulo es este fichero de pruebas — está dicho en la
// cabecera de `lib/aviso/regla.ts`, con por qué se deja así.
import { describe, expect, it } from "vitest";
import {
  type Asignacion,
  type AvisoDelDia,
  clasificar,
  cualToca,
  diaBienEscrito,
  diaDeLaAsignacion,
  diaParaCalculo,
  esDiaLaborable,
  estaPendiente,
  finDeHoy,
  inicioComprometido,
  vencimientoDelMargen,
} from "@/lib/aviso/regla";

const PANAMA = "America/Panama"; // UTC-5 todo el año, sin cambio de hora
const MADRID = "Europe/Madrid";  // con cambio de hora
const SANTIAGO = "America/Santiago";
const AUCKLAND = "Pacific/Auckland"; // GMT+13 en verano, GMT+12 en invierno

/** Una asignación de lunes a viernes, de 08:00 a 17:00, con cliente en Panamá. */
function asignacion(cambios: Partial<Asignacion> = {}): Asignacion {
  return {
    id: "a1",
    clienteId: "c1",
    aliasDelCliente: "Cliente A",
    zonaHorariaDelCliente: PANAMA,
    inicio: "2026-01-01",
    fin: null,
    horaInicio: "08:00:00",
    horaFin: "17:00:00",
    diasLaborables: [1, 2, 3, 4, 5],
    ...cambios,
  };
}

/** El aviso de una asignación en un día, como lo guarda la base. */
function aviso(asignacionId: string, fecha: string, recibidoEn: string): AvisoDelDia {
  return { asignacionId, fecha, recibidoEn: new Date(recibidoEn) };
}

// Miércoles 25/11/2026. En Panamá, 13:00 es 18:00 UTC.
const MIERCOLES_0630 = new Date("2026-11-25T11:30:00Z");
const MIERCOLES_1300 = new Date("2026-11-25T18:00:00Z");
const MIERCOLES_1701 = new Date("2026-11-25T22:01:00Z");
const SABADO_1000 = new Date("2026-11-28T15:00:00Z");

describe("el día de la asignación es la fecha en la zona de su cliente", () => {
  it("P1 toma la fecha del cliente, no la del servidor", () => {
    // 2026-11-26T02:00Z es todavía el 25 en Panamá.
    expect(diaDeLaAsignacion(asignacion(), new Date("2026-11-26T02:00:00Z"))).toBe("2026-11-25");
  });

  it("P2 con un cliente al otro lado del mundo, el día es otro", () => {
    const a = asignacion({ zonaHorariaDelCliente: "Pacific/Kiritimati" }); // UTC+14
    expect(diaDeLaAsignacion(a, new Date("2026-11-25T18:00:00Z"))).toBe("2026-11-26");
  });

  it("N1 una zona que no existe se rechaza con mensaje nuestro", () => {
    const a = asignacion({ zonaHorariaDelCliente: "Marte/Olympus" });
    expect(() => diaDeLaAsignacion(a, MIERCOLES_1300)).toThrow(/zona horaria/i);
  });

  // N28 guarda el CAMBIO DE COMPORTAMIENTO del 30/11/2026, declarado como
  // deliberado: hasta la revisión interna del tramo 7, un instante inválido
  // llegaba a `Intl.DateTimeFormat`, caía en el `catch` y se informaba como
  // «la zona no existe» —culpando a una zona que sí existe—. Ahora se detiene
  // antes y el error nombra el instante. Los 58 casos anteriores siguieron en
  // verde porque NINGUNO cubría esta entrada: por eso el verde de los 58 no
  // probaba equivalencia, que es el hallazgo 8 de la ronda 1 de Thibaut.
  // El caso vive aquí, en el módulo de avisos, porque la garantía es de
  // `partesEnZona` y la alcanza cualquier función de este módulo; N21 de
  // `tests/unit/no-reportado.test.ts` la cubre desde el otro lado.
  it("N28 un instante inválido NO se le achaca a la zona: el error nombra el instante", () => {
    const a = asignacion({ zonaHorariaDelCliente: "America/Panama" }); // zona que SÍ existe
    expect(() => diaDeLaAsignacion(a, new Date("no-es-una-fecha")))
      .toThrow(/no es una fecha válida/i);
    // Y lo que no debe pasar: que el mensaje acuse a la zona.
    expect(() => diaDeLaAsignacion(a, new Date("no-es-una-fecha")))
      .not.toThrow(/la zona horaria «America\/Panama» no existe/i);
  });
});

// `diaBienEscrito` comprobaba la FORMA y no el CALENDARIO: la expresión
// regular acepta el día 31 en cualquier mes, así que «2026-02-31» pasaba. La
// spec de este módulo ya promete que una fecha imposible detiene el cálculo, y
// el control F4 del charter nombra «el 30 de febrero» como el valor que no debe
// poder construirse: era una corrección, no un cambio de contrato.
// Hallazgo 2 (ALTO) de la ronda 1 de Thibaut sobre el tramo 7, 30/11/2026.
// La comprobación es ARITMÉTICA —tabla de días por mes y regla bisiesta—, sin
// `Date`: un `Date` es un instante, mete zona, y además REPARA en silencio
// (`Date.UTC(2026, 1, 31)` devuelve el 3 de marzo), que es justo el defecto.
describe("una fecha imposible no pasa la comprobación de escritura", () => {
  it("P28 los días que sí existen pasan, incluido el 29 de febrero bisiesto", () => {
    expect(diaBienEscrito("2026-11-30", "de prueba")).toBe("2026-11-30");
    expect(diaBienEscrito("2026-01-31", "de prueba")).toBe("2026-01-31");
    expect(diaBienEscrito("2024-02-29", "de prueba")).toBe("2024-02-29"); // bisiesto
    expect(diaBienEscrito("2000-02-29", "de prueba")).toBe("2000-02-29"); // regla de 400
  });

  it("N29 el 31 de febrero se rechaza, nombrando qué fecha es", () => {
    expect(() => diaBienEscrito("2026-02-31", "de la vigencia"))
      .toThrow(/2026-02-31/);
    expect(() => diaBienEscrito("2026-02-31", "de la vigencia"))
      .toThrow(/de la vigencia/);
  });

  it("N30 el 31 de un mes de 30, y el 29 de febrero de un año que no es bisiesto", () => {
    expect(() => diaBienEscrito("2026-04-31", "de prueba")).toThrow(/2026-04-31/);
    expect(() => diaBienEscrito("2026-06-31", "de prueba")).toThrow(/2026-06-31/);
    expect(() => diaBienEscrito("2026-09-31", "de prueba")).toThrow(/2026-09-31/);
    expect(() => diaBienEscrito("2026-11-31", "de prueba")).toThrow(/2026-11-31/);
    expect(() => diaBienEscrito("2026-02-29", "de prueba")).toThrow(/2026-02-29/);
    expect(() => diaBienEscrito("2100-02-29", "de prueba")).toThrow(/2100-02-29/); // siglo no bisiesto
  });

  // El caso que hace falta aparte: `esDiaLaborable` llegaba a `diaDeLaSemana`
  // SIN pasar por `diaBienEscrito`, y `diaDeLaSemana` usa `Date.UTC`, que
  // repara. Con «2026-02-31» no daba error: respondía por el 3 de MARZO. Una
  // respuesta equivocada es peor que un fallo, y una garantía que una función
  // hermana se salta no es una garantía.
  it("N31 el día laborable de una fecha imposible se detiene, no responde por otro día", () => {
    const a = asignacion({ diasLaborables: [1, 2, 3, 4, 5] });
    expect(() => esDiaLaborable(a, "2026-02-31")).toThrow(/2026-02-31/);
  });

  // El hueco que quedaba, y que N29 a N31 NO cubrían: la comprobación del
  // calendario es aritmética y correcta también para el año 0 —es bisiesto en el
  // proléptico gregoriano—, así que «0000-02-29» la pasaba entera. Y después
  // `Date.UTC(0, 1, 29)` devuelve «1900-03-01»: JavaScript lee los años 0 a 99
  // como 1900 a 1999, de modo que movía el año un milenio Y reparaba el día,
  // porque 1900 no es bisiesto. Era la misma familia de N31 —responder por otra
  // fecha— por una puerta que la corrección de la ronda 1 no cerró.
  // Sospecha de la ronda 2 de Thibaut, que él no pudo confirmar porque
  // `FECHA_VALIDA` no estaba en el diff; confirmada contra el motor el
  // 30/11/2026 y corregida con el piso del año.
  // N32 cambió de puerta en la ronda 3 (hallazgo 2, ALTO): el piso del año vive
  // ahora en `diaParaCalculo` y NO en `diaBienEscrito`, porque solo los dos
  // llamadores que usan `Date.UTC` lo necesitan. Las aserciones de antes iban
  // contra `diaBienEscrito` y describían el contrato viejo; dejarlas habría sido
  // medir una regla que ya no existe.
  it("N32 un año menor que 0100 se detiene en la puerta del cálculo: Date.UTC lo leería como 1900-1999", () => {
    expect(() => diaParaCalculo("0000-02-29", "de prueba")).toThrow(/0000-02-29/);
    expect(() => diaParaCalculo("0000-02-29", "de prueba")).toThrow(/0100/);
    expect(() => diaParaCalculo("0099-12-31", "de prueba")).toThrow(/0099-12-31/);
    expect(() => diaParaCalculo("0001-01-01", "del inicio")).toThrow(/del inicio/);
    // Y por la puerta que importaba: el día de la semana ya no responde por otra
    // fecha. Sin el piso, esto devolvía el día del 1 de marzo de 1900.
    const a = asignacion({ diasLaborables: [1, 2, 3, 4, 5] });
    expect(() => esDiaLaborable(a, "0000-02-29")).toThrow(/0000-02-29/);
    // La otra mitad del contrato nuevo, y es la que hace de este caso un
    // control de la separación: por la puerta de TEXTO el mismo año pasa. Si
    // alguien devolviera el piso a `diaBienEscrito` —deshaciendo la corrección
    // del hallazgo 2—, esta línea falla.
    expect(diaBienEscrito("0099-12-31", "de prueba")).toBe("0099-12-31");
    expect(diaBienEscrito("0001-01-01", "del inicio")).toBe("0001-01-01");
  });

  // Control de N32, y TIENE QUE PODER FALLAR: la primera versión de este caso
  // marcaba los SIETE días como laborables, así que `esDiaLaborable` devolvía
  // `true` para cualquier año y no distinguía nada —pasaba igual con el piso
  // quitado, y su comentario afirmaba lo contrario—. Lo cazó la revisión
  // interna del paso 7 (hallazgo H1, 30/11/2026): una prueba que no puede
  // fallar no respalda nada.
  //
  // Lo que lo hace un control de verdad son los días: `0100-01-01` es VIERNES
  // (`getUTCDay()` = 5) y `1900-01-01`, el año al que `Date.UTC` movería un
  // `0100` reinterpretado, es LUNES (= 1). Medido con Node `v26.5.0` el
  // 30/11/2026. Así que con solo el viernes marcado la respuesta es `true`
  // únicamente si el año llegó intacto, y con solo el lunes es `false`
  // únicamente por lo mismo: las dos caras se rompen si el año se mueve.
  it("P29 control de N32: el borde de abajo que sí vale, 0100, pasa y llega sin reinterpretarse", () => {
    // Por la puerta del CÁLCULO, que es la que tiene el piso. Con
    // `diaBienEscrito` esta línea pasaría aunque el piso no existiera —ya no lo
    // aplica—, así que medirlo ahí sería una aserción que no controla nada.
    expect(diaParaCalculo("0100-01-01", "de prueba")).toBe("0100-01-01");

    // 0100-01-01 es viernes. Si se leyera como 1900 —lunes—, esto daría false.
    expect(esDiaLaborable(asignacion({ diasLaborables: [5] }), "0100-01-01")).toBe(true);
    // Y la cara negativa: con solo el lunes, un 0100 reinterpretado como
    // 1900-01-01 daría true. Tiene que dar false.
    expect(esDiaLaborable(asignacion({ diasLaborables: [1] }), "0100-01-01")).toBe(false);

    // Control del control: que esos dos días sean de verdad distintos, para que
    // las dos aserciones de arriba puedan discriminar. Si 0100 y 1900 cayeran
    // en el mismo día de la semana, este caso no probaría nada y había que
    // elegir otra fecha.
    expect(esDiaLaborable(asignacion({ diasLaborables: [1] }), "1900-01-01")).toBe(true);
    expect(esDiaLaborable(asignacion({ diasLaborables: [5] }), "1900-01-01")).toBe(false);
  });

  // N33 cierra el hallazgo 3 (ALTO) de la ronda 3 de Thibaut sobre el tramo 7,
  // 30/11/2026. Al poner el piso del año miramos el borde de ABAJO y nadie
  // preguntó por el de ARRIBA, teniendo el `\d{4}` de `FECHA_VALIDA` delante.
  //
  // El año de cinco dígitos **lo admite el tipo**: `DATE '10000-01-01'` y
  // `DATE '32767-12-31'` son válidos en PostgreSQL 17.6 y se serializan con
  // cinco dígitos (medido contra el motor el 30/11/2026). **Desde nuestras
  // tablas ya no llega**: D-122 puso un CHECK de rango de año en las cinco
  // columnas `date` el 30/11/2026, así que este caso prueba la defensa en
  // profundidad —la entrada que no venga de la base— y no un dato traíble.
  // Mientras ese CHECK no existió, sí era traíble. Y es PEOR que el borde de
  // abajo, por una razón que el hallazgo no nombra y sí mide esta prueba:
  // **el orden textual se rompe**.
  // `'10000-01-01' < '2026-01-01'` es `true` en JavaScript, cuando el año
  // 10000 es POSTERIOR. Así que si se ampliara la forma a cinco dígitos, las
  // siete comparaciones de texto darían una respuesta EQUIVOCADA en silencio
  // en vez de detenerse — justo el defecto que este módulo existe para evitar.
  //
  // Por eso se rechaza, y con mensaje propio: antes caía en el error genérico
  // de forma, que dice «no tiene la forma AAAA-MM-DD» de una fecha que el
  // motor sí produce y que existe en el calendario. Decirle a quien lo lea que
  // su dato está mal escrito, cuando lo que pasa es que no cabe en cuatro
  // dígitos, es mandarlo a buscar al sitio equivocado.
  it("N33 un año de cinco o más dígitos se detiene con mensaje propio, no con el de forma", () => {
    expect(() => diaBienEscrito("10000-01-01", "del inicio")).toThrow(/10000-01-01/);
    expect(() => diaBienEscrito("10000-01-01", "del inicio")).toThrow(/del inicio/);
    // Lo que distingue este caso del error de forma: nombra los cuatro dígitos
    // y NO afirma que la fecha esté mal escrita.
    expect(() => diaBienEscrito("10000-01-01", "del inicio")).toThrow(/cuatro dígitos/);
    expect(() => diaBienEscrito("10000-01-01", "del inicio")).not.toThrow(/forma AAAA-MM-DD/);
    // El borde de arriba que sí vale pasa. Es el control del BORDE —que el
    // techo no se coma el último año válido—, y nada más.
    //
    // ESTA LÍNEA DECÍA MÁS DE LO QUE HACE (hallazgo 9 —MEDIO— de la revisión
    // interna del paso 7, 30/11/2026): afirmaba que «si el rechazo se
    // escribiera por longitud de la cadena en vez de por dígitos del año, esto
    // también fallaría», y no es cierto. `9999-12-31` tiene DIEZ caracteres y
    // `10000-01-01` tiene ONCE, así que un rechazo por longitud separa las dos
    // exactamente igual que el rechazo por año: este caso pasaría con los dos
    // criterios y no distingue ninguno. La aserción vale; la razón no valía.
    expect(diaBienEscrito("9999-12-31", "del fin")).toBe("9999-12-31");
  });
});

describe("inicio y fin comprometidos de hoy", () => {
  it("P3 el inicio de hoy es la hora de inicio en la zona del cliente", () => {
    expect(inicioComprometido(asignacion(), MIERCOLES_1300).toISOString())
      .toBe("2026-11-25T13:00:00.000Z");
  });

  it("P4 el fin de hoy es la hora de fin en la zona del cliente", () => {
    expect(finDeHoy(asignacion(), MIERCOLES_1300).toISOString()).toBe("2026-11-25T22:00:00.000Z");
  });

  it("P5 la hora que no existe ese día pasa al primer instante válido posterior", () => {
    // En Madrid, el 29/03/2026 el reloj salta de las 02:00 a las 03:00.
    const a = asignacion({ zonaHorariaDelCliente: MADRID, horaInicio: "02:30:00", horaFin: "17:00:00" });
    const domingo = new Date("2026-03-29T05:00:00Z"); // 07:00 en Madrid
    // Las 03:00 de Madrid en hora de verano son 01:00 UTC, y es un solo instante.
    expect(inicioComprometido(a, domingo).toISOString()).toBe("2026-03-29T01:00:00.000Z");
  });

  it("P6 la hora que existe dos veces toma la primera", () => {
    // En Santiago, el reloj vuelve atrás en la medianoche del 04 al 05/04/2026:
    // las 23:30 del sábado 04 ocurren dos veces, a las 02:30 UTC del día 05
    // (GMT-3) y a las 03:30 UTC del día 05 (GMT-4). Comprobado con el motor de
    // zonas del entorno.
    const a = asignacion({ zonaHorariaDelCliente: SANTIAGO, horaInicio: "23:30:00", horaFin: "23:59:00" });
    const sabado = new Date("2026-04-04T20:00:00Z"); // 17:00 del sábado 04 en Santiago
    expect(diaDeLaAsignacion(a, sabado)).toBe("2026-04-04");
    expect(inicioComprometido(a, sabado).toISOString()).toBe("2026-04-05T02:30:00.000Z");
  });

  it("P6b la hora repetida toma la primera también en una zona adelantada a UTC", () => {
    // En Madrid, el 25/10/2026 el reloj vuelve de las 03:00 a las 02:00: las
    // 02:30 ocurren dos veces, a las 00:30 UTC (GMT+2) y a las 01:30 UTC
    // (GMT+1). Comprobado con el motor de zonas del entorno.
    // Santiago (P6) no basta: su desfase es negativo, y el defecto solo
    // aparecía donde la zona va adelantada a UTC.
    const a = asignacion({ zonaHorariaDelCliente: MADRID, horaInicio: "02:30:00", horaFin: "17:00:00" });
    const domingo = new Date("2026-10-25T10:00:00Z"); // 11:00 en Madrid, ya en GMT+1
    expect(diaDeLaAsignacion(a, domingo)).toBe("2026-10-25");
    expect(inicioComprometido(a, domingo).toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it("P6c la hora repetida toma la primera también en una zona a UTC+12 o más", () => {
    // En Auckland, el 05/04/2026 el reloj vuelve de las 03:00 a las 02:00: las
    // 02:30 ocurren dos veces, a las 13:30 UTC del día 04 (GMT+13) y a las
    // 14:30 UTC del día 04 (GMT+12). Comprobado con el motor de zonas del
    // entorno.
    // Madrid (P6b) no basta: con un sondeo a ±12 h los dos candidatos caen del
    // mismo lado del cambio en cuanto el desfase llega a +12, y la primera
    // ocurrencia no se genera nunca. Ese defecto quedó vivo tras corregir P6b.
    const a = asignacion({ zonaHorariaDelCliente: AUCKLAND, horaInicio: "02:30:00", horaFin: "17:00:00" });
    const domingo = new Date("2026-04-05T00:00:00Z"); // 12:00 del domingo 05 en Auckland
    expect(diaDeLaAsignacion(a, domingo)).toBe("2026-04-05");
    expect(inicioComprometido(a, domingo).toISOString()).toBe("2026-04-04T13:30:00.000Z");
  });

  it("N2 una hora mal escrita se rechaza con mensaje nuestro", () => {
    const a = asignacion({ horaInicio: "8h" });
    expect(() => inicioComprometido(a, MIERCOLES_1300)).toThrow(/hora/i);
  });
});

describe("el vencimiento del margen", () => {
  it("P7 es el inicio comprometido más el margen", () => {
    expect(vencimientoDelMargen(asignacion(), MIERCOLES_1300, 60).toISOString())
      .toBe("2026-11-25T14:00:00.000Z");
  });

  it("P8 un margen de cero minutos vence en el instante del inicio", () => {
    expect(vencimientoDelMargen(asignacion(), MIERCOLES_1300, 0).toISOString())
      .toBe("2026-11-25T13:00:00.000Z");
  });

  it("N3 un margen que no es un entero no negativo se rechaza", () => {
    expect(() => vencimientoDelMargen(asignacion(), MIERCOLES_1300, -1)).toThrow(/margen/i);
    expect(() => vencimientoDelMargen(asignacion(), MIERCOLES_1300, 1.5)).toThrow(/margen/i);
  });
});

describe("una asignación está pendiente de aviso", () => {
  it("P9 antes de la hora de inicio, ya se puede avisar", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_0630)).toBe(true);
  });

  it("P10 dentro del horario y sin aviso, está pendiente", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_1300)).toBe(true);
  });

  it("P11 en el instante exacto del fin de hoy todavía está pendiente", () => {
    expect(estaPendiente(asignacion(), [], new Date("2026-11-25T22:00:00Z"))).toBe(true);
  });

  it("N4 un minuto después del fin de hoy ya no está pendiente", () => {
    expect(estaPendiente(asignacion(), [], MIERCOLES_1701)).toBe(false);
  });

  it("N5 con el aviso de hoy ya no está pendiente", () => {
    const hoy = aviso("a1", "2026-11-25", "2026-11-25T13:05:00Z");
    expect(estaPendiente(asignacion(), [hoy], MIERCOLES_1300)).toBe(false);
  });

  it("P12 el aviso de otro día no estorba", () => {
    const ayer = aviso("a1", "2026-11-24", "2026-11-24T13:05:00Z");
    expect(estaPendiente(asignacion(), [ayer], MIERCOLES_1300)).toBe(true);
  });

  it("N6 el día no es día laborable de la asignación", () => {
    expect(estaPendiente(asignacion(), [], SABADO_1000)).toBe(false);
  });

  it("P13 un sábado sí lo es cuando la asignación lo incluye", () => {
    expect(estaPendiente(asignacion({ diasLaborables: [6] }), [], SABADO_1000)).toBe(true);
  });

  it("N7 el día es anterior a la vigencia de la asignación", () => {
    expect(estaPendiente(asignacion({ inicio: "2026-12-01" }), [], MIERCOLES_1300)).toBe(false);
  });

  it("N8 el día es posterior a la vigencia de la asignación", () => {
    expect(estaPendiente(asignacion({ fin: "2026-11-24" }), [], MIERCOLES_1300)).toBe(false);
  });

  it("P14 el primer y el último día de vigencia cuentan", () => {
    expect(estaPendiente(asignacion({ inicio: "2026-11-25" }), [], MIERCOLES_1300)).toBe(true);
    expect(estaPendiente(asignacion({ fin: "2026-11-25" }), [], MIERCOLES_1300)).toBe(true);
  });

  // LA VIGENCIA SE COMPARA ENTRE FECHAS, NO ENTRE CADENAS (revisión interna
  // del paso 7, 28/11/2026). La comparación es de texto, así que una fecha sin
  // relleno de ceros da un resultado silencioso y al revés: «2026-11-25» NO es
  // mayor que «2026-9-30» porque '1' < '9'. Sin esta guarda, una asignación
  // terminada hace dos meses pasaba por activa y OFRECÍA el botón del aviso.
  // El resto del módulo ya lanza mensaje propio ante una fecha mal formada
  // (`diaDeLaSemana`, `instanteDe`); estas dos comparaciones no pasaban por
  // ahí, y además deciden ANTES que ellas. **Aquí decía «eran las únicas» y era
  // falso:** la del día del aviso es la tercera, y la cazó la cuarta revisión
  // interna en esta misma frase. La cubren N25, P26 y N26, abajo.
  it("N23 un fin sin relleno de ceros no pasa por activo: lo dice con mensaje propio", () => {
    expect(() => estaPendiente(asignacion({ fin: "2026-9-30" }), [], MIERCOLES_1300))
      .toThrow(/forma AAAA-MM-DD/);
  });

  it("N24 un inicio vacío tampoco se lee como «siempre empezó»", () => {
    expect(() => estaPendiente(asignacion({ inicio: "" }), [], MIERCOLES_1300))
      .toThrow(/forma AAAA-MM-DD/);
  });

  it("P23 control de N23: el MISMO día, bien escrito, sí se lee como terminado", () => {
    expect(estaPendiente(asignacion({ fin: "2026-09-30" }), [], MIERCOLES_1300)).toBe(false);
  });

  // LA FECHA DEL AVISO ES LA TERCERA COMPARACIÓN DE TEXTO, y se nos quedó
  // fuera: la cuarta revisión interna la encontró justo donde habíamos escrito
  // que ya no quedaba ninguna. Un aviso fechado sin relleno de ceros no coincide
  // con el día de hoy, el aviso se ignora y **el botón se vuelve a ofrecer el
  // mismo día** — que es el defecto opuesto al de N23 y del mismo tamaño.
  it("N25 un aviso con la fecha mal escrita no se ignora en silencio", () => {
    const malEscrito = [aviso("a1", "2026-11-5", "2026-11-05T18:00:00Z")];
    const jueves = new Date("2026-11-05T18:00:00Z"); // 13:00 en Panamá
    expect(() => estaPendiente(asignacion(), malEscrito, jueves))
      .toThrow(/forma AAAA-MM-DD/);
  });

  it("P26 control de N25: el mismo aviso, bien fechado, sí cierra el día", () => {
    const bienEscrito = [aviso("a1", "2026-11-05", "2026-11-05T18:00:00Z")];
    const jueves = new Date("2026-11-05T18:00:00Z");
    expect(estaPendiente(asignacion(), bienEscrito, jueves)).toBe(false);
  });

  // Los mensajes NOMBRAN EL CAMPO, y hasta ahora nada lo exigía: las tres
  // guardas del módulo decían «no tiene la forma AAAA-MM-DD» y cualquiera de
  // ellas pasaba por la otra. Un mensaje que no dice qué arreglar no cumple el
  // estándar de mensajes propios.
  it("N26 cada guarda de fecha dice de qué campo habla", () => {
    expect(() => estaPendiente(asignacion({ inicio: "2026-1-1" }), [], MIERCOLES_1300))
      .toThrow(/del inicio/);
    expect(() => estaPendiente(asignacion({ fin: "2026-9-30" }), [], MIERCOLES_1300))
      .toThrow(/del fin/);
    const malEscrito = [aviso("a1", "2026-11-5", "2026-11-05T18:00:00Z")];
    expect(() => estaPendiente(asignacion(), malEscrito, new Date("2026-11-05T18:00:00Z")))
      .toThrow(/del aviso/);
  });

  it("N9 el día lo marca el cliente: para él ya es sábado, aunque en el servidor sea viernes", () => {
    // 2026-11-28T03:00Z: en Panamá es viernes 27 a las 22:00; en Kiritimati,
    // sábado 28 a las 17:00.
    const a = asignacion({ zonaHorariaDelCliente: "Pacific/Kiritimati", horaFin: "23:00:00" });
    expect(diaDeLaAsignacion(a, new Date("2026-11-28T03:00:00Z"))).toBe("2026-11-28");
    expect(estaPendiente(a, [], new Date("2026-11-28T03:00:00Z"))).toBe(false);
  });
});

describe("cuál asignación toca", () => {
  const dos = [
    asignacion({ id: "tarde", horaInicio: "14:00:00", horaFin: "20:00:00" }),
    asignacion({ id: "manana", horaInicio: "08:00:00", horaFin: "13:00:00" }),
  ];

  it("P15 de las pendientes, la del inicio comprometido de hoy más temprano", () => {
    const r = cualToca(dos, [], new Date("2026-11-25T12:50:00Z")); // 07:50 en Panamá
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("manana");
    expect(r.asignacion.aliasDelCliente).toBe("Cliente A");
  });

  it("P16 si la primera ya tiene aviso, toca la siguiente", () => {
    const r = cualToca(dos, [aviso("manana", "2026-11-25", "2026-11-25T13:05:00Z")],
                       new Date("2026-11-25T12:50:00Z"));
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("tarde");
  });

  it("P17 ante dos inicios iguales, la de identificador menor", () => {
    const empate = [asignacion({ id: "b" }), asignacion({ id: "a" })];
    const r = cualToca(empate, [], MIERCOLES_1300);
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("a");
  });

  it("P18 compara los inicios como instantes, aunque los clientes estén en días distintos", () => {
    // Punto E-7 (riesgo aceptado en D-58): se comparan los inicios como
    // instantes, sin mirar la fecha local de cada uno. A las 12:00 UTC, en
    // Panamá es el miércoles 25 y en Kiritimati el jueves 26; el inicio de la
    // de Kiritimati (00:30 de su día = 10:30 UTC) cae antes como instante que
    // el de la de Panamá (08:00 de su día = 13:00 UTC).
    const mezcla = [
      asignacion({ id: "panama" }),
      asignacion({
        id: "kiritimati", zonaHorariaDelCliente: "Pacific/Kiritimati",
        horaInicio: "00:30:00", horaFin: "23:00:00",
      }),
    ];
    const r = cualToca(mezcla, [], new Date("2026-11-25T12:00:00Z"));
    expect(r.estado).toBe("pendiente");
    if (r.estado !== "pendiente") return;
    expect(r.asignacion.id).toBe("kiritimati");
  });

  it("N10 sin ninguna asignación, el motivo lo dice", () => {
    const r = cualToca([], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "sin-asignacion" });
  });

  it("N11 ya avisó: el motivo trae el cliente y la hora de su aviso", () => {
    const recibido = "2026-11-25T13:05:00Z";
    const r = cualToca([asignacion()], [aviso("a1", "2026-11-25", recibido)], MIERCOLES_1300);
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("ya-aviso");
    expect(r.asignacion?.aliasDelCliente).toBe("Cliente A");
    expect(r.aviso?.recibidoEn.toISOString()).toBe(new Date(recibido).toISOString());
  });

  it("N12 con aviso en dos asignaciones, muestra siempre el de la de inicio más temprano", () => {
    const avisos = [aviso("tarde", "2026-11-25", "2026-11-25T19:10:00Z"),
                    aviso("manana", "2026-11-25", "2026-11-25T13:05:00Z")];
    const r = cualToca(dos, avisos, new Date("2026-11-25T19:30:00Z"));
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("ya-aviso");
    expect(r.asignacion?.id).toBe("manana");
    expect(r.aviso?.asignacionId).toBe("manana");
  });

  it("N13 el horario de hoy ya terminó", () => {
    const r = cualToca([asignacion()], [], MIERCOLES_1701);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "horario-terminado" });
  });

  it("N14 hoy no es día laborable", () => {
    const r = cualToca([asignacion()], [], SABADO_1000);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "no-es-dia-laborable" });
  });

  it("N15 la asignación todavía no empieza", () => {
    const r = cualToca([asignacion({ inicio: "2026-12-01" })], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "todavia-no-empieza" });
  });

  it("N16 la asignación ya terminó", () => {
    const r = cualToca([asignacion({ fin: "2026-11-20" })], [], MIERCOLES_1300);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
  });

  it("N16b una MISMA asignación con dos motivos: la vigencia primero, y después el orden decidido", () => {
    // Esto es lo que nadie probaba. N17 cubre el conflicto ENTRE asignaciones;
    // dentro de una sola, `motivoDe` decidía por el orden en que comprobaba.
    // Forma decidida por la Dirección el 28/11/2026, en dos pasos: primero
    // alinear todo el orden, y al medir la consecuencia, dejar la vigencia como
    // condición previa. Las TRES mitades de abajo —(a), (b) y (c)— fijan cada
    // una algo distinto, y hay que leerlas sabiendo cuál es cuál. (Decía «dos»:
    // era el rastro del primer paso del día, cuando el caso tenía dos tramos.
    // Lo cazó la revisión interna del paso 7 contando los tramos etiquetados.)
    const sabado = SABADO_1000; // 28/11/2026, sábado, 10:00 en Panamá

    // (a) FIJA EL ORDEN DECIDIDO. No es día laborable Y el horario de hoy ya
    //     terminó, con la asignación vigente: «horario-terminado» (2.º) gana a
    //     «no-es-dia-laborable» (3.º). Este par se alcanza CADA FIN DE SEMANA
    //     después de la hora de fin; no hay que forzar nada para llegar, y es
    //     el que motivó el cambio.
    const finDeSemanaTarde = asignacion({ horaInicio: "06:00:00", horaFin: "09:00:00" });
    expect(cualToca([finDeSemanaTarde], [], sabado))
      .toMatchObject({ estado: "sin-boton", motivo: "horario-terminado" });

    // (b) FIJA EL DISEÑO, y hasta el 28/11 esta mitad decía que fijaba un
    //     «límite declarado» (D-107): ya avisó hoy Y quedó fuera de vigencia,
    //     gana «ya-termino». No es una excepción al orden: es que una
    //     asignación fuera de su vigencia NO TIENE aviso de hoy que aportar al
    //     orden, igual que no tiene horario ni días laborables. El orden elige
    //     entre los motivos que las asignaciones dan, no entre las condiciones
    //     que se cumplen por ahí. No hay riesgo aceptado detrás de esta mitad.
    const vencidaConAviso = asignacion({ fin: "2026-11-20" });
    const suAviso = [aviso("a1", "2026-11-28", "2026-11-28T14:00:00Z")];
    const r = cualToca([vencidaConAviso], suAviso, sabado);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
    //     Y el aviso NO viaja con ese motivo. `toMatchObject` es parcial, así
    //     que sin esta línea el caso era ciego a la mitad que cuenta: devolvía
    //     «ya terminó» Y el aviso que el requisito declara que no aporta, con lo
    //     que la pantalla podría pintar la hora del aviso bajo «ya terminó».
    //     Lo cazó la cuarta revisión interna.
    expect(r.estado === "sin-boton" && r.aviso).toBeUndefined();

    // (c) Y la consecuencia que esta forma evita: una asignación NO vigente,
    //     pasada la hora de fin, sigue diciendo que terminó —no «el horario de
    //     hoy ya terminó», que sería cierto y diría menos—. Con todo el orden
    //     alineado esto devolvía «horario-terminado» todos los días.
    const vencida = asignacion({ fin: "2026-11-20" });
    const miercolesTarde = new Date("2026-11-25T22:01:00Z"); // 17:01 en Panamá
    expect(cualToca([vencida], [], miercolesTarde))
      .toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
    const sinEmpezar = asignacion({ inicio: "2026-12-01" });
    expect(cualToca([sinEmpezar], [], miercolesTarde))
      .toMatchObject({ estado: "sin-boton", motivo: "todavia-no-empieza" });
  });

  it("N17 con varios motivos a la vez, manda el orden decidido en la spec", () => {
    const termino = asignacion({ id: "termino", fin: "2026-11-20" });
    const noEmpieza = asignacion({ id: "no-empieza", inicio: "2026-12-01" });
    const noLaborable = asignacion({ id: "no-laborable", diasLaborables: [6, 7] });
    const horario = asignacion({ id: "horario", horaInicio: "06:00:00", horaFin: "07:00:00" });
    const avisoHecho = asignacion({ id: "aviso-hecho" });
    const yaAviso = [aviso("aviso-hecho", "2026-11-25", "2026-11-25T13:05:00Z")];

    // Las cinco a la vez, con el aviso hecho: gana «ya avisó».
    expect(cualToca([termino, noEmpieza, noLaborable, horario, avisoHecho], yaAviso, MIERCOLES_1300))
      .toMatchObject({ motivo: "ya-aviso" });
    // Sin la que ya avisó: gana «el horario de hoy ya terminó».
    expect(cualToca([termino, noEmpieza, noLaborable, horario], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "horario-terminado" });
    // Sin la del horario: «hoy no es día laborable».
    expect(cualToca([termino, noEmpieza, noLaborable], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "no-es-dia-laborable" });
    // Sin esa: «todavía no empieza».
    expect(cualToca([termino, noEmpieza], [], MIERCOLES_1300))
      .toMatchObject({ motivo: "todavia-no-empieza" });
    // Sola: «ya terminó».
    expect(cualToca([termino], [], MIERCOLES_1300)).toMatchObject({ motivo: "ya-termino" });
    // Y con la que ya avisó presente, pero sin su aviso, hay botón: está pendiente.
    expect(cualToca([termino, noEmpieza, noLaborable, horario, avisoHecho], [], MIERCOLES_1300))
      .toMatchObject({ estado: "pendiente" });
  });

  it("N17b entre asignaciones, el orden elige entre los motivos dados, no entre las condiciones", () => {
    // D-107 (28/11/2026). N17 reparte UNA condición por asignación, así que no
    // puede ver esto: hace falta una asignación que cumpla una condición de
    // vigencia Y ADEMÁS una de las tres altas.
    //
    // Una asignación fuera de su vigencia NO APORTA al orden los motivos que no
    // son el suyo. «vencida» cumple de hecho tres cosas —ya terminó, su horario
    // de hoy pasó y hoy no es su día laborable— y aporta una sola: «ya-termino».
    // Por eso gana el motivo de «viva», que es de quien el consultor quiere
    // saber. Leído al contrario, el orden sacaría «horario-terminado», cierto y
    // vacío, de una asignación muerta.
    const vencida = asignacion({ id: "vencida", fin: "2026-11-20", horaInicio: "06:00:00", horaFin: "09:00:00" });
    const viva = asignacion({ id: "viva" }); // L-V 08:00-17:00
    // Y SE AFIRMA TAMBIÉN DE QUÉ ASIGNACIÓN: «vencida» empieza más temprano
    // (06:00 contra 08:00) y de hecho también cae en sábado, así que leyendo el
    // desempate por «las que cumplen» saldría ella y la pantalla nombraría otro
    // cliente. El desempate es entre las que DAN el motivo, y solo «viva» lo da.
    // Sin esta afirmación el caso era ciego a eso (cuarta revisión interna).
    expect(cualToca([vencida, viva], [], SABADO_1000)).toMatchObject({
      estado: "sin-boton",
      motivo: "no-es-dia-laborable",
      asignacion: { id: "viva" },
    });

    // Lo mismo con el aviso de hoy en la vencida: tampoco lo aporta, aunque
    // «ya-aviso» sea el primero del orden.
    const suAviso = [aviso("vencida", "2026-11-28", "2026-11-28T14:00:00Z")];
    expect(cualToca([vencida, viva], suAviso, SABADO_1000)).toMatchObject({
      estado: "sin-boton",
      motivo: "no-es-dia-laborable",
      asignacion: { id: "viva" },
    });

    // Control: la vencida sola sí da su propio motivo. Sin esto, los dos de
    // arriba podrían estar pasando porque «vencida» no diera motivo alguno.
    expect(cualToca([vencida], [], SABADO_1000))
      .toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
  });

  it("P24 la fila de la tabla de consecuencias: vigente, sábado 18:00, horario 08:00-17:00", () => {
    // La especificación destaca esta combinación —el orden decidido gana a «no
    // es día laborable»— y era la única de sus seis filas que ninguna prueba
    // reproducía con los parámetros que la fila declara: N16b(a) usa sábado
    // 10:00 con horario 06:00-09:00. La midió la tercera revisión interna.
    const sabado1800 = new Date("2026-11-28T23:00:00Z"); // 18:00 en Panamá
    expect(cualToca([asignacion()], [], sabado1800))
      .toMatchObject({ estado: "sin-boton", motivo: "horario-terminado" });
  });

  it("P25 el desempate también vale para los motivos de vigencia", () => {
    // Hueco que señaló la tercera revisión interna: el desempate por inicio
    // comprometido estaba probado para «horario-terminado» (P19) y «ya-aviso»
    // (N12), y no para los dos de vigencia, que son los que la condición previa
    // devuelve. Fuera de vigencia la asignación no tiene MOTIVO de horario, pero
    // sí tiene inicio comprometido de hoy, que es lo que desempata.
    const dosVencidas = [
      asignacion({ id: "tarde", fin: "2026-11-20", horaInicio: "14:00:00", horaFin: "15:00:00" }),
      asignacion({ id: "manana", fin: "2026-11-20", horaInicio: "08:00:00", horaFin: "09:00:00" }),
    ];
    expect(cualToca(dosVencidas, [], MIERCOLES_1300))
      .toMatchObject({ estado: "sin-boton", motivo: "ya-termino", asignacion: { id: "manana" } });

    const dosSinEmpezar = [
      asignacion({ id: "tarde", inicio: "2026-12-01", horaInicio: "14:00:00", horaFin: "15:00:00" }),
      asignacion({ id: "manana", inicio: "2026-12-01", horaInicio: "08:00:00", horaFin: "09:00:00" }),
    ];
    expect(cualToca(dosSinEmpezar, [], MIERCOLES_1300))
      .toMatchObject({ estado: "sin-boton", motivo: "todavia-no-empieza", asignacion: { id: "manana" } });
  });

  it("N27 en una asignación activa, el aviso de hoy gana al horario terminado, y el aviso viaja", () => {
    // El orden entre los TRES motivos de una MISMA asignación activa no tenía
    // ningún caso propio: N16b mide la vigencia contra el orden, y P19 y P24
    // miden un motivo a solas. A las 17:01 con el aviso de hoy las dos
    // condiciones son ciertas a la vez, así que el caso distingue el ORDEN y no
    // solo que el motivo exista.
    //
    // QUÉ MATA ESTE CASO, medido y no razonado (28/11/2026): intercambiar en
    // `motivoDe` la pregunta por el aviso y la del horario. Antes de este caso
    // ese cambio no rompía ninguna prueba. **Lo que NO mata, y conviene decirlo
    // porque yo lo afirmé mal antes de medirlo:** invertir «ya-aviso» y
    // «horario-terminado» en `ORDEN_DE_MOTIVOS` — eso ya lo caza N17, y no
    // podría cazarlo este caso, porque con UNA sola asignación la lista no
    // participa: dentro de una asignación decide el orden de las guardas de
    // `motivoDe`, y la lista solo arbitra ENTRE asignaciones.
    const suAviso = [aviso("a1", "2026-11-25", "2026-11-25T13:05:00Z")];
    const r = cualToca([asignacion()], suAviso, MIERCOLES_1701);
    expect(r).toMatchObject({ estado: "sin-boton", motivo: "ya-aviso" });
    if (r.estado !== "sin-boton") return;
    // Y con el motivo viaja la hora, que es lo que la pantalla pinta.
    expect(r.aviso?.recibidoEn).toEqual(new Date("2026-11-25T13:05:00Z"));

    // Control: sin el aviso, la misma asignación en el mismo instante da el
    // otro motivo. Sin esto, el de arriba pasaría con cualquiera de los dos.
    expect(cualToca([asignacion()], [], MIERCOLES_1701))
      .toMatchObject({ estado: "sin-boton", motivo: "horario-terminado" });
  });

  it("P27 una asignación sin fecha de fin no termina nunca, y ese fin no se comprueba", () => {
    // La guarda del fin vive DETRÁS de `asignacion.fin !== null`, así que el
    // camino del nulo no llega a `diaBienEscrito`. Ninguna prueba miraba ese
    // cortocircuito: comprobar el fin antes de ver si existe rompería a TODA
    // asignación abierta —que son todas mientras nadie las cierre— y el único
    // síntoma sería un error de fecha donde no hay fecha.
    const abierta = asignacion({ fin: null });
    expect(cualToca([abierta], [], MIERCOLES_1300)).toMatchObject({ estado: "pendiente" });
    expect(() => cualToca([abierta], [], MIERCOLES_1300)).not.toThrow();

    // Control: con el fin en el pasado la misma asignación sí termina, y con un
    // fin mal escrito se detiene. El nulo no es ninguna de las dos cosas.
    expect(cualToca([asignacion({ fin: "2026-11-20" })], [], MIERCOLES_1300))
      .toMatchObject({ estado: "sin-boton", motivo: "ya-termino" });
    expect(() => cualToca([asignacion({ fin: "2026-13-01" })], [], MIERCOLES_1300))
      .toThrow(/del fin/);
  });

  it("P19 el motivo que se refiere a una asignación nombra la de inicio más temprano", () => {
    const dosSinHorario = [
      asignacion({ id: "tarde", horaInicio: "14:00:00", horaFin: "15:00:00" }),
      asignacion({ id: "manana", horaInicio: "08:00:00", horaFin: "09:00:00" }),
    ];
    const r = cualToca(dosSinHorario, [], MIERCOLES_1701);
    expect(r.estado).toBe("sin-boton");
    if (r.estado !== "sin-boton") return;
    expect(r.motivo).toBe("horario-terminado");
    expect(r.asignacion?.id).toBe("manana");
  });

  it("N18 el aviso de otra asignación no cuenta como el suyo", () => {
    const r = cualToca([asignacion()], [aviso("otra", "2026-11-25", "2026-11-25T13:05:00Z")],
                       MIERCOLES_1300);
    expect(r.estado).toBe("pendiente");
  });
});

describe("puntual o llegada tardía", () => {
  const a = asignacion(); // inicio 08:00 en Panamá = 13:00 UTC

  it("P20 en el instante exacto del vencimiento es puntual", () => {
    expect(clasificar(new Date("2026-11-25T14:00:00Z"), a, 60))
      .toEqual({ minutosRetraso: null });
  });

  it("N19 un segundo después es llegada tardía, con 60 minutos", () => {
    expect(clasificar(new Date("2026-11-25T14:00:01Z"), a, 60))
      .toEqual({ minutosRetraso: 60 });
  });

  it("P21 temprano es puntual", () => {
    expect(clasificar(new Date("2026-11-25T12:10:00Z"), a, 60))
      .toEqual({ minutosRetraso: null });
  });

  it("N20 los minutos se cuentan desde el inicio comprometido y sin fracción", () => {
    // 09:40 en Panamá = 14:40 UTC: 100 minutos desde las 08:00.
    expect(clasificar(new Date("2026-11-25T14:40:00Z"), a, 60))
      .toEqual({ minutosRetraso: 100 });
    // 09:00:59 son 60 minutos y 59 segundos: 60, sin redondear hacia arriba.
    expect(clasificar(new Date("2026-11-25T14:00:59Z"), a, 60))
      .toEqual({ minutosRetraso: 60 });
  });

  it("P22 con margen cero, el instante del inicio sigue siendo puntual", () => {
    expect(clasificar(new Date("2026-11-25T13:00:00Z"), a, 0))
      .toEqual({ minutosRetraso: null });
    expect(clasificar(new Date("2026-11-25T13:00:01Z"), a, 0))
      .toEqual({ minutosRetraso: 0 });
  });

  it("N21 un margen que no es un entero no negativo se rechaza", () => {
    expect(() => clasificar(new Date("2026-11-25T14:00:00Z"), a, -5)).toThrow(/margen/i);
  });

  it("N22 el día sale de la hora del aviso, no de cuándo se clasifique", () => {
    // El aviso llega el martes 24 a las 23:59 de Panamá (04:59 UTC del 25) y
    // se clasifica un par de minutos después, ya con el miércoles 25 empezado
    // allí. El inicio comprometido que manda es el del martes —13:00 UTC del
    // 24—, así que son 959 minutos de retraso. Si se tomara el día de cuándo
    // se clasifica, el aviso saldría puntual, que es justo lo contrario.
    expect(clasificar(new Date("2026-11-25T04:59:00Z"), a, 60))
      .toEqual({ minutosRetraso: 959 });
  });
});
