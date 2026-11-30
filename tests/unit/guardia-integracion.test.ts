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
 * Qué recibe y qué devuelve: lee los `*.test.ts` de `tests/integration/`. Si
 * el directorio no existe, o no trae ninguna suite, el caso **falla** — no
 * pasa por vacío, que sería la misma familia del defecto que vigila.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const CARPETA = join(process.cwd(), "tests", "integration");

/** Las piezas que tiene que traer toda suite de integración. */
const EXIGIDO = [
  { nombre: "la lectura de CT_INTEGRACION_EXIGIDA", patron: /CT_INTEGRACION_EXIGIDA/ },
  { nombre: "la guardia describe.runIf(EXIGIDA)", patron: /describe\.runIf\(\s*EXIGIDA\s*\)/ },
];

describe("toda suite de integración trae su guardia de obligatoriedad", () => {
  const suites = readdirSync(CARPETA).filter((n) => n.endsWith(".test.ts"));

  it("G1 el directorio de integración trae suites que revisar", () => {
    expect(suites.length).toBeGreaterThan(0);
  });

  it.each(suites)("G2 %s lleva la guardia que impide saltarse en silencio", (suite) => {
    const texto = readFileSync(join(CARPETA, suite), "utf8");
    for (const { nombre, patron } of EXIGIDO) {
      expect(patron.test(texto), `${suite} no trae ${nombre}`).toBe(true);
    }
  });
});
