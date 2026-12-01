#!/usr/bin/env python3
"""
Prueba de `scripts/comprobar-guardias-integracion.py`: las dos piezas que ese
control añadió, cada una con su positivo y su negativo.

Por qué existe. Ese control nació de dos hallazgos de la revisión interna del
paso 7 (30/11/2026) contra una corrección que ya había pasado por dos intentos:

  · **H2** — el paso anterior tomaba CUALQUIER código distinto de cero como
    prueba de que la guardia se ejecutó. Un error de importación o un fichero
    sin `describe` también salen con 1, así que una suite sin guardia pasaba el
    control con solo estar rota por otro motivo.
  · **H3** — el glob era de un solo nivel y `vitest.config.ts` declara
    `tests/integration/**/*.test.ts`, de modo que una suite en un
    subdirectorio era invisible a los dos guardias.

Las dos correcciones viven en funciones puras —`guardia_fallada()` y
`suites()`—, y esta batería las ejercita sin levantar `vitest`: los informes se
fabrican aquí con la forma que `vitest --reporter=json` produce de verdad,
leída de una corrida real el 30/11/2026. **Lo que esto NO prueba, dicho con
claridad:** que `vitest` siga dando esa forma de informe. Eso se mide corriendo
el control contra las suites reales, que es lo que hace la integración
continua, y se midió a mano el 30/11/2026 (2 de 2).

Uso:  python3 tests/harness/prueba-comprobar-guardias.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
No necesita la base ni la aplicación levantadas.
"""
import importlib.util
import sys
import tempfile
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CONTROL = RAIZ / "scripts" / "comprobar-guardias-integracion.py"

# Se importa por ruta porque el nombre lleva guiones. Es la misma pieza que
# corre en la integración continua, no una copia: una copia que nadie compara
# es el hallazgo B7 en otra forma.
_spec = importlib.util.spec_from_file_location("control_guardias", CONTROL)
if _spec is None or _spec.loader is None:
    sys.exit(f"ERROR: no pude cargar {CONTROL.relative_to(RAIZ)}; sin él no hay nada que probar.")
control = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(control)

GUARDIA = "esta suite no se salta donde es obligatoria"

resultados = []


def caso(nombre: str, ok: bool, detalle: str) -> None:
    resultados.append(ok)
    print(f"{'✓' if ok else '✗'} {nombre}: {detalle}")


def informe(*casos) -> dict:
    """Un informe con la forma que `vitest --reporter=json` produce.

    Cada par es (estado, nombre completo). La forma —`testResults` con
    `assertionResults`, y en cada uno `status` y `fullName`— se leyó de una
    corrida real el 30/11/2026, no de la documentación.
    """
    return {"testResults": [{"assertionResults": [
        {"status": estado, "fullName": nombre} for estado, nombre in casos]}]}


def main() -> int:
    # ---------------------------------------------------------------------
    # guardia_fallada(): la pieza de H2. La pregunta no es «¿falló?», sino
    # «¿falló SU GUARDIA?».
    # ---------------------------------------------------------------------
    caso("P1 un informe donde el caso de la guardia FALLÓ cuenta como guardia ejecutada",
         control.guardia_fallada(
             informe(("failed", f"{GUARDIA} I7 donde se exige, la base local está declarada"),
                     ("skipped", "sesión con el cliente oficial I1 entra con cuenta activa")),
             GUARDIA) is True,
         "lo reconoce")

    # EL CASO DE H2, y es el que el paso de bash daba por bueno: la suite falla
    # —código 1— pero por un error de carga, así que no hay ningún caso de la
    # guardia en el informe. Antes esto se imprimía como «OK: su guardia se
    # ejecutó».
    caso("N1 una suite ROTA por otra cosa no cuenta: no hay ningún caso de la guardia fallado",
         control.guardia_fallada(informe(), GUARDIA) is False,
         "no la cuenta, que es lo que H2 pedía")

    caso("N2 un fallo de OTRO bloque de la misma suite tampoco cuenta",
         control.guardia_fallada(
             informe(("failed", "sesión con el cliente oficial I1 entra con cuenta activa")),
             GUARDIA) is False,
         "no la cuenta: el nombre no es el de la guardia")

    caso("N3 la guardia que PASA no cuenta: sin base tenía que fallar",
         control.guardia_fallada(informe(("passed", f"{GUARDIA} I7 la base está declarada")),
                                 GUARDIA) is False,
         "no la cuenta")

    # ---------------------------------------------------------------------
    # nombre_de_la_guardia(): de dónde sale el nombre que se busca arriba, y
    # qué NO vale como guardia. Mismo criterio que la comprobación de forma.
    # ---------------------------------------------------------------------
    with tempfile.TemporaryDirectory() as tmp:
        carpeta = Path(tmp)

        def suite(texto: str, nombre: str = "s.test.ts") -> Path:
            f = carpeta / nombre
            f.write_text(texto, encoding="utf-8")
            return f

        caso("P2 la guardia en el nivel superior da su nombre",
             control.nombre_de_la_guardia(
                 suite(f'describe.runIf(EXIGIDA)("{GUARDIA}", () => {{}});\n')) == GUARDIA,
             "lo lee del fichero, no de una constante")

        caso("N4 un comentario de línea que la menciona NO es guardia",
             control.nombre_de_la_guardia(
                 suite(f'// describe.runIf(EXIGIDA)("{GUARDIA}", () => {{}});\n')) is None,
             "no la ve")

        caso("N5 un comentario de BLOQUE que empieza una línea con ella tampoco",
             control.nombre_de_la_guardia(
                 suite(f'/*\ndescribe.runIf(EXIGIDA)("{GUARDIA}", () => {{}});\n*/\n')) is None,
             "no la ve")

        caso("N6 una guardia ANIDADA dentro de otro bloque no cuenta",
             control.nombre_de_la_guardia(
                 suite(f'describe.skipIf(X)("fuera", () => {{\n'
                       f'  describe.runIf(EXIGIDA)("{GUARDIA}", () => {{}});\n}});\n')) is None,
             "no la ve: se exige el nivel superior")

        caso("N7 una suite sin guardia ninguna",
             control.nombre_de_la_guardia(suite('describe("algo", () => {});\n')) is None,
             "no la ve")

        # EL CONTRAEJEMPLO DEL HALLAZGO ORIGINAL, y el reparto de trabajo entre
        # las dos piezas: en código muerto SIN indentar, la guardia empieza la
        # línea, así que la lectura de texto SÍ da su nombre —igual que la
        # comprobación de forma lo acepta, y por eso aquella declara su
        # límite—. Lo que lo caza es la CORRIDA: la suite no falla por su
        # guardia, y entonces `guardia_fallada()` de arriba devuelve False.
        caso("P3 en código muerto sin indentar, la LECTURA la da por escrita "
             "(a propósito: eso lo caza la corrida, no el texto)",
             control.nombre_de_la_guardia(
                 suite(f'if (false) {{\ndescribe.runIf(EXIGIDA)("{GUARDIA}", () => {{}});\n}}\n')
             ) == GUARDIA,
             "la lee, y el límite queda donde está declarado")

    # ---------------------------------------------------------------------
    # suites(): la pieza de H3. Recursiva, y no pasa en vacío.
    # ---------------------------------------------------------------------
    with tempfile.TemporaryDirectory() as tmp:
        raiz = Path(tmp)
        integracion = raiz / "tests" / "integration"
        (integracion / "hondo" / "mas").mkdir(parents=True)
        (integracion / "arriba.test.ts").write_text("x", encoding="utf-8")
        (integracion / "hondo" / "medio.test.ts").write_text("x", encoding="utf-8")
        (integracion / "hondo" / "mas" / "fondo.test.ts").write_text("x", encoding="utf-8")
        (integracion / "no-es-suite.ts").write_text("x", encoding="utf-8")

        control.CARPETA = integracion
        halladas = [p.name for p in control.suites()]
        # EL CASO DE H3: con el glob de un solo nivel, las dos de los
        # subdirectorios eran invisibles a los dos guardias y `vitest` sí las
        # corría, porque su `include` lleva `**`.
        caso("P4 suites() encuentra las suites de los SUBDIRECTORIOS, no solo las del primer nivel",
             halladas == ["arriba.test.ts", "fondo.test.ts", "medio.test.ts"],
             f"halló {len(halladas)}: {', '.join(halladas)}")

        caso("N8 suites() no toma por suite un .ts que no acaba en .test.ts",
             "no-es-suite.ts" not in halladas,
             "no lo toma")

        vacia = raiz / "tests" / "vacia"
        vacia.mkdir()
        control.CARPETA = vacia
        caso("N9 un directorio sin ninguna suite devuelve la lista vacía, para que main() "
             "no pase EN VACÍO",
             control.suites() == [],
             "vacía, y main() sale con 1 ante eso")

    malos = resultados.count(False)
    print(f"\nprueba-comprobar-guardias: {len(resultados) - malos} de {len(resultados)} "
          "casos dan lo esperado.")
    return 1 if malos else 0


if __name__ == "__main__":
    sys.exit(main())
