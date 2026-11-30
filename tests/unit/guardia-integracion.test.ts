/**
 * Que NINGUNA suite de `tests/integration/` pueda saltarse en silencio.
 *
 * Hallazgo **B8** de la revisión interna del tramo 7. La integración continua
 * pasó a correr el directorio entero en vez de nombrar los ficheros uno a
 * uno, que es lo correcto —una suite nueva entra sola—, pero abrió un hueco:
 * las dos suites de hoy llevan su guardia de obligatoriedad escrita a mano, y
 * nada comprueba que la lleve la tercera. Una suite sin ella se saltaría
 * entera donde la base SÍ está levantada, y el trabajo quedaría en verde
 * diciendo que la integración pasó.
 *
 * La guardia es el patrón `describe.runIf(EXIGIDA)` FUERA de cualquier
 * `skipIf`: donde se exige la base, falla si la suite no está activa. Este
 * fichero no la reimplementa; comprueba que esté, leyendo el texto de cada
 * suite. Es una comprobación de forma, a propósito: la de fondo la hace la
 * propia guardia cuando corre.
 *
 * LÍMITE DECLARADO, y lo que se endureció (hallazgo 5 de la ronda 1 de
 * Thibaut sobre el tramo 7, 30/11/2026). La comprobación corría sobre el texto
 * EN CRUDO y buscaba la guardia en cualquier parte, así que una suite sin ella
 * pasaba con solo mencionarla en un comentario. Ahora se quitan los
 * comentarios antes de mirar y la guardia se exige en el NIVEL SUPERIOR del
 * fichero, lo que además descarta una aparición anidada dentro de otro bloque
 * o en código muerto indentado.
 *
 * Lo que esto sigue sin poder probar, dicho con claridad: que la guardia sea
 * ALCANZABLE. Es una comprobación de texto, no un analizador de sintaxis. El
 * contraejemplo exacto, nombrado por la ronda 2 de Thibaut, es
 * `if (false) {` y la guardia en la línea siguiente: empieza la línea, así que
 * pasa el ancla de nivel superior, y nunca se ejecuta.
 *
 * Eso lo prueba el trabajo de la base con un paso propio, que corre **cada
 * suite por separado** con `CT_INTEGRACION_EXIGIDA=1` y **sin**
 * `CT_BASE_LOCAL` y **exige que CADA UNA falle**: la que pase no ejecutó su
 * guardia. Antes corría el directorio de una vez, y entonces el contraejemplo
 * de arriba quedaba tapado por el fallo de la otra suite —la regla es universal
 * y la medición era existencial—; corregido el 30/11/2026 por esa ronda. Las
 * dos piezas son complementarias —una avisa al escribir, la otra mide al
 * correr—, no sustitutas, y es la segunda la que cierra este límite.
 *
 * Qué recibe y qué devuelve: lee los `*.test.ts` de `tests/integration/`. Si
 * el directorio no existe, o no trae ninguna suite, el caso **falla** — no
 * pasa por vacío, que sería la misma familia del defecto que vigila.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CARPETA = join(process.cwd(), "tests", "integration");

/**
 * El texto del fichero SIN sus comentarios.
 *
 * Hace falta por el hallazgo 5 de la ronda 1 de Thibaut sobre el tramo 7
 * (30/11/2026): la comprobación corría sobre el texto EN CRUDO, así que una
 * suite sin guardia pasaba con solo mencionarla en un comentario —el ejemplo
 * del hallazgo es literal: `// Esta suite debería usar describe.runIf(EXIGIDA)`—.
 * Un comentario no se ejecuta, así que no puede valer como guardia.
 *
 * Qué recibe y qué devuelve: cualquier `string`. Quita los comentarios de
 * bloque y de línea y deja el resto tal cual, con los saltos de línea en su
 * sitio para que la comprobación de nivel superior siga pudiendo mirar el
 * principio de cada línea. No es un analizador de sintaxis —lo dice el límite
 * declarado de abajo—: un `//` dentro de una cadena se trataría como
 * comentario. En estas suites no hay ninguno, y si lo hubiera el efecto es
 * quitar texto, nunca añadirlo, así que el error posible es exigir la guardia
 * donde ya está, no darla por buena donde falta.
 */
function sinComentarios(texto: string): string {
  return texto
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:])\/\/[^\n]*/g, "$1");
}

/** Las piezas que tiene que traer toda suite de integración. */
const EXIGIDO = [
  { nombre: "la lectura de CT_INTEGRACION_EXIGIDA", patron: /CT_INTEGRACION_EXIGIDA/ },
  // La guardia se exige al PRINCIPIO DE LÍNEA, es decir en el nivel superior
  // del fichero: así no la satisface una aparición anidada dentro de otro
  // bloque —el `skipIf` que el hallazgo 5 nombra— ni en código muerto
  // indentado. Lo que el ancla NO ve es el código muerto SIN indentar, que es
  // el contraejemplo de la cabecera. Es lo que esta comprobación de forma puede
  // exigir; que la guardia además se EJECUTE lo prueba el trabajo de la base,
  // corriendo CADA SUITE por separado con CT_INTEGRACION_EXIGIDA=1 y sin
  // CT_BASE_LOCAL y exigiendo que cada una falle (sección 1.4 del readme).
  { nombre: "la guardia describe.runIf(EXIGIDA) en el nivel superior del fichero",
    patron: /^describe\.runIf\(\s*EXIGIDA\s*\)/m },
];

describe("toda suite de integración trae su guardia de obligatoriedad", () => {
  const suites = readdirSync(CARPETA).filter((n) => n.endsWith(".test.ts"));

  it("G1 el directorio de integración trae suites que revisar", () => {
    expect(suites.length).toBeGreaterThan(0);
  });

  it.each(suites)("G2 %s lleva la guardia que impide saltarse en silencio", (suite) => {
    const texto = sinComentarios(readFileSync(join(CARPETA, suite), "utf8"));
    for (const { nombre, patron } of EXIGIDO) {
      expect(patron.test(texto), `${suite} no trae ${nombre}`).toBe(true);
    }
  });

  // G3 mide las DOS mitades de la defensa, y cada una tapa un agujero distinto:
  //   · El ancla de nivel superior tapa el ejemplo literal del hallazgo 5, un
  //     comentario de línea que menciona la guardia: ahí `describe.runIf` no
  //     empieza la línea, así que el ancla ya basta.
  //   · Quitar los comentarios tapa el que el ancla NO ve, y es el que queda
  //     si solo se hubiera anclado: un comentario de BLOQUE cuyo interior
  //     empieza una línea con la guardia. Ese pasaba el ancla.
  // Las dos mitades se comprueban aquí midiendo el antes y el después, no
  // dando por bueno que hacen falta.
  it("G3 ni un comentario de línea ni uno de bloque cuentan como guardia", () => {
    const deLinea = "// Esta suite debería usar describe.runIf(EXIGIDA)\n"
      + "describe('algo', () => {});\n";
    expect(EXIGIDO[1].patron.test(deLinea), "el ancla de nivel superior ya lo rechaza")
      .toBe(false);
    // Y la mención suelta de la variable de entorno, que el otro patrón busca
    // sin anclar: en crudo la satisface un comentario; sin comentarios, no.
    expect(EXIGIDO[0].patron.test(deLinea.replace("describe.runIf(EXIGIDA)",
      "CT_INTEGRACION_EXIGIDA"))).toBe(true);
    expect(EXIGIDO[0].patron.test(sinComentarios(
      deLinea.replace("describe.runIf(EXIGIDA)", "CT_INTEGRACION_EXIGIDA")))).toBe(false);

    const deBloque = "/*\ndescribe.runIf(EXIGIDA)('ejemplo de la documentación', () => {});\n*/\n"
      + "describe('algo', () => {});\n";
    expect(EXIGIDO[1].patron.test(deBloque), "en crudo el ancla NO lo veía").toBe(true);
    expect(EXIGIDO[1].patron.test(sinComentarios(deBloque)), "sin comentarios ya no pasa")
      .toBe(false);
  });

  it("G4 una guardia anidada dentro de otro bloque NO cuenta: se exige en el nivel superior", () => {
    const anidada = "describe.skipIf(ALGO)('fuera', () => {\n"
      + "  describe.runIf(EXIGIDA)('dentro', () => {});\n});\n";
    expect(EXIGIDO[1].patron.test(sinComentarios(anidada))).toBe(false);
    expect(EXIGIDO[1].patron.test("describe.runIf(EXIGIDA)('arriba', () => {});\n")).toBe(true);
  });
});
