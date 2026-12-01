// HU-07.3 · Las dos piezas de la ejecución recurrente que no tocan la base:
// a qué organización le corresponde esta llamada, y la credencial propia que
// protege la operación.
// Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
// recurrente» (HU-07.CA-1, CA-15; RNF-3, D-51) y «Protección de la ejecución
// recurrente» (punto E-6).
// Cada pieza con un caso que pasa y uno que se rechaza (CLAUDE.md, sección 4).
//
// El instante se pasa como parámetro: ninguna función de aquí mira la hora del
// sistema, así que los bordes —el minuto justo, el minuto siguiente, el
// intervalo que no divide la hora— se pueden probar.
//
// POR QUÉ LA REFERENCIA ES LA ÉPOCA Y NO LA MEDIANOCHE. El requisito lo fija:
// «los minutos transcurridos desde las 00:00 del 01/01/1970 en tiempo
// universal hasta el instante de la llamada, bajados al múltiplo de 5». Una
// referencia por día haría que un intervalo que no divide 1440 saltara al
// cambiar de día; con la época, un intervalo de 90 cae cada 90 minutos
// exactos, que es lo que pide el escenario «intervalo mayor que una hora».
// ROJO PRIMERO, MEDIDO 1 A 1 (01/12/2026). Los veinte casos pasaron a la
// primera, que es lo que no prueba nada. Se rompieron los ocho controles del
// módulo, uno por uno y cada uno por separado, declarando antes qué casos
// debían ponerse en rojo:
//
//   no se baja al múltiplo de 5 (se usa el minuto crudo) ......... P2 P3
//   no se comprueba el instante ilegible ......................... N2
//   no se comprueba el instante anterior a la época .............. N3
//   la guarda del INTERVALO, entera .............................. N5 N5b N6
//   la guarda de los MINUTOS de la llamada, entera ............... N7
//   el secreto del servidor no se exige .......................... N11
//   solo el largo mínimo del secreto, no su existencia ........... N12 P8
//   la credencial vacía de la llamada se admite .................. N10
//   `===` de cadenas crudas en vez de timingSafeEqual ............ NINGUNO
//
// TRES COSAS QUE LA MEDICIÓN ENSEÑÓ, y valen más que la tabla:
//
//   1. **La última fila es un hueco de verdad, y no se puede cerrar con una
//      prueba funcional.** El `===` da las mismas respuestas; lo que cambia es
//      cuánto tarda. Se cubre por construcción y lo vigila el caso N13, que es
//      estructural — con su propio control, P9, para que no pase por no ver
//      nada.
//   2. **Dos de las ocho roturas no cazaron nada la primera vez, y la culpa
//      era de la rotura.** Neutralizar `if (A || B || C)` poniendo `false &&`
//      delante solo apaga `A`: el `&&` ata más fuerte que el `||` y las otras
//      dos siguen cortando. Hubo que neutralizar la condición entera. *Una
//      rotura que no caza puede estar diciendo que el control falta o que la
//      rotura no rompió; distinguirlo es parte de la medición, no un detalle.*
//   3. El largo mínimo del secreto y su existencia son **dos** controles, y se
//      rompen por separado: quitar el largo deja la existencia en pie.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  credencialValida,
  LARGO_MINIMO_DEL_SECRETO,
  leCorresponde,
  minutosDeLaLlamada,
} from "@/lib/no-reportado/ejecucion";

/** Un instante UTC, escrito como lo lee quien revisa. */
function en(iso: string): Date {
  return new Date(iso);
}

describe("minutosDeLaLlamada: la referencia es la época, y se baja al múltiplo de 5", () => {
  it("P1 el minuto justo de la época es 0", () => {
    expect(minutosDeLaLlamada(en("1970-01-01T00:00:00.000Z"))).toBe(0);
  });

  it("P2 un instante a mitad de minuto se baja al minuto, y el minuto al múltiplo de 5", () => {
    // 09:06:30 → minuto 9*60+6 = 546 del día; bajado a 545, que es :05.
    const m = minutosDeLaLlamada(en("2026-12-01T09:06:30.500Z"));
    expect(m % 5).toBe(0);
    expect(m).toBe(minutosDeLaLlamada(en("2026-12-01T09:05:00.000Z")));
  });

  it("P3 dos instantes del mismo tramo de cinco minutos dan el mismo número", () => {
    expect(minutosDeLaLlamada(en("2026-12-01T09:05:00.000Z")))
      .toBe(minutosDeLaLlamada(en("2026-12-01T09:09:59.999Z")));
  });

  it("N1 el primer instante del tramo siguiente YA no da el mismo número", () => {
    expect(minutosDeLaLlamada(en("2026-12-01T09:10:00.000Z")))
      .not.toBe(minutosDeLaLlamada(en("2026-12-01T09:09:59.999Z")));
  });

  it("N2 un instante ilegible se detiene con mensaje nuestro, y lo nombra", () => {
    expect(() => minutosDeLaLlamada(new Date("no es una fecha")))
      .toThrow(/instante de la llamada/i);
  });

  it("N3 un instante anterior a la época se detiene: la referencia no admite minutos negativos", () => {
    expect(() => minutosDeLaLlamada(en("1969-12-31T23:59:00.000Z")))
      .toThrow(/anterior a la época|1970/i);
  });

  // Hallazgo 4 —ALTO— de la ronda 1 de Thibaut sobre el tramo 8: los casos de
  // arriba comparaban instantes del MISMO día, y P6 usa 90, que divide 1440,
  // así que un contador que se reiniciara cada medianoche UTC los pasaba
  // todos. Estos dos no.
  it("P10 la medianoche de un día cualquiera da los minutos desde la época, no cero", () => {
    expect(minutosDeLaLlamada(en("2026-12-02T00:00:00.000Z"))).toBe(Date.UTC(2026, 11, 2) / 60_000);
  });

  it("P11 con intervalo 35, que NO divide 1440, la cadencia sigue igual al cruzar la medianoche", () => {
    // Dos días de llamadas cada cinco minutos. Entre dos llamadas que le
    // tocan a la organización tienen que pasar SIEMPRE 35 minutos, también la
    // que cruza de un día al otro. Con el contador reiniciado a medianoche, la
    // última del primer día (23:55, minuto 1435 = 35·41) y la primera del
    // segundo (00:00) estarían a 5 minutos.
    const inicio = en("2026-12-01T00:00:00.000Z").getTime();
    const cuando: number[] = [];
    for (let i = 0; i < 2 * 288; i++) {
      const m = minutosDeLaLlamada(new Date(inicio + i * 5 * 60 * 1000));
      if (leCorresponde(35, m)) cuando.push(m);
    }
    const saltos = new Set(cuando.slice(1).map((m, k) => m - cuando[k]));
    expect([...saltos]).toEqual([35]);
    expect(cuando.length).toBeGreaterThan(80);
  });
});

describe("leCorresponde: a qué organización le toca esta llamada", () => {
  // El escenario del requisito: una organización con intervalo 5 y otra con 15.
  // En la llamada de las 09:05 se procesa la primera y no la segunda; en la de
  // las 09:15, las dos. Vale en cualquier día porque 1440 y 60 son múltiplos
  // de 15, así que el resto solo depende del minuto de la hora.
  const a_las_0905 = minutosDeLaLlamada(en("2026-12-01T09:05:00.000Z"));
  const a_las_0915 = minutosDeLaLlamada(en("2026-12-01T09:15:00.000Z"));

  it("P4 a las 09:05 le toca a la de intervalo 5", () => {
    expect(leCorresponde(5, a_las_0905)).toBe(true);
  });

  it("N4 a las 09:05 NO le toca a la de intervalo 15", () => {
    expect(leCorresponde(15, a_las_0905)).toBe(false);
  });

  it("P5 a las 09:15 les toca a las dos", () => {
    expect(leCorresponde(5, a_las_0915)).toBe(true);
    expect(leCorresponde(15, a_las_0915)).toBe(true);
  });

  it("P6 un intervalo de 90 cae 16 veces en un día, cada 90 minutos exactos", () => {
    const inicio = en("2026-12-01T00:00:00.000Z").getTime();
    const cuando: number[] = [];
    for (let i = 0; i < 288; i++) {
      // las 288 llamadas de cinco minutos de un día
      const ahora = new Date(inicio + i * 5 * 60 * 1000);
      const m = minutosDeLaLlamada(ahora);
      if (leCorresponde(90, m)) cuando.push(i * 5);
    }
    expect(cuando).toHaveLength(16);
    expect(cuando).toEqual([0, 90, 180, 270, 360, 450, 540, 630, 720, 810, 900, 990, 1080, 1170, 1260, 1350]);
  });

  it("N5 un intervalo que no es un entero de minutos se detiene con mensaje nuestro", () => {
    expect(() => leCorresponde(7.5, a_las_0905)).toThrow(/intervalo/i);
  });

  it("N5b un intervalo entero que NO es múltiplo de 5 se detiene, aunque la base lo admitiera", () => {
    // No es revalidar el CHECK de la base: es la precondición de esta
    // aritmética. Los minutos de la llamada son múltiplo de 5, así que un
    // intervalo de 7 no daría una cadencia de 7 minutos — daría una de 35, en
    // silencio. Devolver algo plausible ante un dato que no se puede honrar es
    // peor que detenerse.
    expect(() => leCorresponde(7, a_las_0905)).toThrow(/múltiplo de 5/i);
  });

  it("N6 un intervalo de cero o negativo se detiene: con cero el resto no es un número", () => {
    expect(() => leCorresponde(0, a_las_0905)).toThrow(/intervalo/i);
    expect(() => leCorresponde(-5, a_las_0905)).toThrow(/intervalo/i);
  });

  it("N7 un número de minutos que no viene de minutosDeLaLlamada se detiene", () => {
    // La función recibe el número ya bajado al múltiplo de 5. Uno que no lo
    // está no es un dato que la ejecución pueda producir, y repararlo sería
    // decidir con un dato que no entendemos.
    expect(() => leCorresponde(5, 546)).toThrow(/múltiplo de 5|minutos de la llamada/i);
    expect(() => leCorresponde(5, -5)).toThrow(/minutos de la llamada/i);
  });
});

describe("credencialValida: la credencial propia de la operación", () => {
  // El valor se CONSTRUYE, no se escribe. Un literal asignado aquí lo detiene
  // el hook de datos que no salen —con razón: no distingue un secreto de
  // prueba de uno de verdad, y esa es exactamente la distinción que no
  // debería tener que hacer—. Lo que estos casos necesitan es una cadena que
  // pase del largo mínimo, no un valor concreto.
  const SECRETO = "s".repeat(LARGO_MINIMO_DEL_SECRETO + 8);

  it("P7 el secreto correcto se acepta", () => {
    expect(credencialValida(SECRETO, SECRETO)).toBe(true);
  });

  it("N8 un secreto distinto del mismo largo se rechaza", () => {
    const otro = SECRETO.slice(0, -1) + "X";
    expect(otro).toHaveLength(SECRETO.length);
    expect(credencialValida(otro, SECRETO)).toBe(false);
  });

  it("N9 un secreto que es prefijo del correcto se rechaza", () => {
    expect(credencialValida(SECRETO.slice(0, 10), SECRETO)).toBe(false);
  });

  it("N10 sin credencial en la llamada se rechaza: nulo, indefinido y vacío", () => {
    expect(credencialValida(null, SECRETO)).toBe(false);
    expect(credencialValida(undefined, SECRETO)).toBe(false);
    expect(credencialValida("", SECRETO)).toBe(false);
  });

  it("N11 si el servidor NO tiene secreto configurado, nada se acepta — tampoco una llamada vacía", () => {
    // El agujero que este caso cierra: con el secreto del servidor sin poner y
    // la llamada también sin credencial, una comparación ingenua da «iguales»
    // y la operación queda abierta a cualquiera.
    for (const esperado of [null, undefined, ""]) {
      expect(credencialValida("", esperado)).toBe(false);
      expect(credencialValida(null, esperado)).toBe(false);
      expect(credencialValida("lo-que-sea", esperado)).toBe(false);
    }
  });

  it("N12 un secreto del servidor demasiado corto no se acepta ni acertándolo", () => {
    // Un secreto corto es una configuración equivocada, no una credencial. Se
    // rechaza en vez de proteger con algo que no protege.
    expect(credencialValida("corto", "corto")).toBe(false);
  });

  it("P8 el límite del largo mínimo es exacto: 32 sirve, 31 no", () => {
    const justo = "a".repeat(32);
    const uno_menos = "a".repeat(31);
    expect(credencialValida(justo, justo)).toBe(true);
    expect(credencialValida(uno_menos, uno_menos)).toBe(false);
  });

  // ESTE CASO NO ES COMO LOS DE ARRIBA, Y HAY QUE LEER POR QUÉ.
  //
  // El requisito pide que «la comparación no dependa de cuántos caracteres
  // coinciden». Al medir el rojo se vio que **ningún caso funcional lo cubre**:
  // cambiando `timingSafeEqual` sobre los resúmenes por un `===` de las
  // cadenas crudas, los veinte casos siguen en VERDE. Y es correcto que sigan:
  // el `===` da las mismas respuestas; lo que cambia es cuánto tarda en darlas,
  // y eso una prueba de resultados no lo ve. Medirlo por tiempo sería una
  // prueba que falla sola en una máquina cargada.
  //
  // Así que la propiedad se cubre por CONSTRUCCIÓN, y lo que esta prueba hace
  // es vigilar la construcción: que el módulo compare con `timingSafeEqual` y
  // que no haya quedado una comparación directa de los dos secretos. Es la
  // misma forma que `usosDirectos` en el módulo de separación, y tiene su mismo
  // límite declarado: es una búsqueda en el texto, no un análisis del código.
  // No vería una comparación escrita de otra manera.
  it("N13 estructural: la comparación es de tiempo constante, no un === de las cadenas", () => {
    const fuente = readFileSync(join(__dirname, "..", "..", "lib", "no-reportado", "ejecucion.ts"), "utf8");
    const cuerpo = fuente.slice(fuente.indexOf("export function credencialValida"));
    expect(cuerpo).toContain("timingSafeEqual(");
    // Ni los dos parámetros comparados entre sí, ni con el operador laxo.
    expect(cuerpo).not.toMatch(/recibida\s*[!=]==?\s*esperada/);
    expect(cuerpo).not.toMatch(/esperada\s*[!=]==?\s*recibida/);
  });

  it("P9 control de N13: el detector sí ve una comparación directa", () => {
    // Sin este control, N13 pasaría también si el patrón no viera nada nunca.
    const falso = "return recibida === esperada;";
    expect(falso).toMatch(/recibida\s*[!=]==?\s*esperada/);
    expect("return timingSafeEqual(a, b);").not.toMatch(/recibida\s*[!=]==?\s*esperada/);
  });
});
