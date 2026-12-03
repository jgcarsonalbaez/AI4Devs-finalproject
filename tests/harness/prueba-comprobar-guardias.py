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
import re
import subprocess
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

    Cada par es (estado, nombre completo). El bloque de primer nivel se deduce
    del nombre completo con `bloque_de()`, salvo que el par traiga un tercer
    elemento con el bloque explícito.

    LAS CLAVES QUE EL CONTROL LEE, NO LA FORMA COMPLETA. Este doble emite
    CUATRO: `status`, `fullName`, `ancestorTitles` y `title`. Un caso real de
    `vitest` 4.1.12 trae ocho —`['ancestorTitles', 'duration',
    'failureMessages', 'fullName', 'meta', 'status', 'tags', 'title']`, leído
    de una corrida real el 03/12/2026— y uno en estado `skipped` trae siete,
    sin `duration`. La 3.2.7 (30/11/2026) no traía `tags`. Las cuatro que
    faltan (`duration`, `failureMessages`, `meta`, `tags`) **no las mira
    `guardia_fallada()`**, así que emitirlas no añadiría poder de detección y su
    ausencia no esconde nada: eso es el límite de este doble, dicho.

    *Esta cabecera se titulaba «LA FORMA, COMPLETA» y la forma no era completa
    —hallazgo 12 —MEDIO— de la revisión interna del paso 7, 30/11/2026—: una
    frase universal que es falsa dentro del mismo JSON del que se leyó. El
    título venía de corregir un defecto real: hasta la ronda 3 el doble emitía
    SOLO `status` y `fullName`, y por eso **ningún caso de esta batería podía
    ver el defecto que el control tenía** —daba por cierta la premisa de que el
    nombre completo bastaba—. Lo que se añadió fue `ancestorTitles`, que es la
    clave que el control nuevo lee; llamar «completa» a esa forma fue decir más
    de lo hecho.*
    """
    def entrada(c):
        estado, nombre = c[0], c[1]
        bloque = c[2] if len(c) > 2 else bloque_de(nombre)
        return {"status": estado, "fullName": nombre, "ancestorTitles": [bloque],
                "title": nombre[len(bloque):].strip()}
    return {"testResults": [{"assertionResults": [entrada(c) for c in casos]}]}


def bloque_de(nombre: str) -> str:
    """El bloque de primer nivel de un nombre completo de los que usa esta
    batería: todo menos el identificador del caso y su texto, que empiezan en
    el primer « I» o « G» seguido de dígito. Solo para armar dobles."""
    m = re.search(r" (?=[IG]\d)", nombre)
    return nombre[:m.start()] if m else nombre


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

    # N10 y N11 son el hallazgo 1 (ALTO) de la ronda 3 de Thibaut, 30/11/2026.
    # `guardia_fallada()` preguntaba si el nombre completo EMPEZABA por el de la
    # guardia, y eso no demuestra pertenencia: cualquier bloque cuyo nombre sea
    # el de la guardia más algo contaba como la guardia. Combinado con el límite
    # declarado de la comprobación de forma —que acepta una guardia en código
    # muerto sin indentar, caso P3—, una suite con la guardia inalcanzable y un
    # bloque hermano de nombre parecido que falla por otra razón pasaba el
    # control. La corrección mira `ancestorTitles[0]`, que es pertenencia exacta
    # al bloque de primer nivel.
    caso("N10 un bloque cuyo nombre EMPIEZA por el de la guardia no es la guardia",
         control.guardia_fallada(
             informe(("failed", f"{GUARDIA} auxiliar I1 falla por otra razón",
                      f"{GUARDIA} auxiliar")),
             GUARDIA) is False,
         "no la cuenta: pertenece a otro bloque")

    # N11 mide el LÍMITE declarado, y es el ÚNICO caso de esta batería que no
    # respalda una corrección. Hay que leerlo sabiendo las dos cosas:
    #
    #   1. NO DISCRIMINA entre el control viejo y el nuevo. Con esta entrada los
    #      dos devuelven True, así que revertir la corrección no lo pone rojo.
    #      Eso no lo invalida: un caso de límite fija lo que el control HACE con
    #      una entrada que no puede resolver bien, y lo que avisa es un cambio
    #      FUTURO de ese comportamiento, no la ausencia del defecto pasado. La
    #      que respalda la corrección del hallazgo 1 es N10, que pasa de True a
    #      False al aplicarla (comprobado reconstruyendo el control viejo el
    #      30/11/2026).
    #   2. SU ENTRADA TIENE QUE TENER LOS DOS BLOQUES, y hasta el 30/11/2026 no
    #      los tenía: traía un solo caso fallado cuyo bloque era la guardia, que
    #      para `guardia_fallada()` es indistinguible de P1. Su nombre decía
    #      «dos bloques» y su entrada tenía uno, así que afirmaba una cobertura
    #      que no existía — el defecto H1 por tercera vez en el tramo, esta vez
    #      en el caso escrito para cerrarlo. Lo cazó la revisión interna del
    #      paso 7 (hallazgo 4, ALTO).
    #
    # La entrada de ahora es la del límite de verdad: la guardia REAL está en el
    # informe y NO falló —se saltó, que es lo que hace sin base—, y un segundo
    # bloque de primer nivel con el MISMO nombre falla por otra razón. El
    # informe de vitest no los distingue, porque `ancestorTitles[0]` es el mismo
    # texto para los dos, así que el control da la guardia por fallada cuando la
    # que falló fue la otra: un FALSO POSITIVO, y por eso este caso espera True.
    # No es alcanzable sin escribir dos veces el mismo `describe`, y la
    # comprobación de forma exige que el de la guardia sea
    # `describe.runIf(EXIGIDA)`.
    caso("N11 LÍMITE (no discrimina la corrección): con dos bloques homónimos, el fallo "
         "del ajeno cuenta aunque la guardia real no haya fallado",
         control.guardia_fallada(
             informe(("skipped", f"{GUARDIA} I7 la guardia real, saltada sin base", GUARDIA),
                     ("failed", f"{GUARDIA} I1 el homónimo, falla por otra razón", GUARDIA)),
             GUARDIA) is True,
         "cuenta: falso positivo, y el límite está escrito en guardia_fallada()")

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

    # ---------------------------------------------------------------------
    # Los argumentos. Va en subproceso porque `--raiz` se analiza al IMPORTAR
    # el módulo, así que desde aquí —que ya lo importó— no se puede ejercitar.
    # Es justo el hueco que el hallazgo 6 (MEDIO) de la ronda 3 de Thibaut
    # nombró el 30/11/2026: «ninguno de los 13 casos lo detecta», y era cierto
    # porque esta batería importaba el módulo sin probar su análisis de
    # argumentos.
    # ---------------------------------------------------------------------
    for bandera, etiqueta in ((["--raiz"], "N12 «--raiz» sin nada detrás"),
                              (["--raiz", "--otra"], "N13 «--raiz» seguido de otra bandera")):
        p = subprocess.run([sys.executable, str(CONTROL), *bandera],
                           capture_output=True, text=True, cwd=RAIZ)
        salida = p.stdout + p.stderr
        caso(f"{etiqueta} se detiene con NUESTRO mensaje, no con un traceback",
             p.returncode == 1 and "ERROR: «--raiz» necesita una ruta" in salida
             and "Traceback" not in salida,
             f"código {p.returncode} y mensaje propio")

    # N14 a N16 y P5 son el hallazgo 6 (MEDIO) de la revisión interna del paso
    # 7, 30/11/2026, y la causa de fondo es PEOR que el caso que lo destapó: el
    # análisis preguntaba `if "--raiz" in sys.argv`, que solo reconoce la
    # bandera SEPARADA, así que `--raiz=/ruta` no se reconocía y el control
    # **salía con 0 midiendo el repositorio** — peor que el `IndexError` que
    # N12 y N13 cerraron, porque el traceback al menos se veía. Y la causa que
    # lo permitía es que el script IGNORABA EN SILENCIO lo que no entendía: con
    # solo añadir la forma con `=`, un `--raíz` con tilde o un `-raiz`
    # volverían a medir el árbol equivocado sin decirlo. Por eso ahora todo
    # argumento que no se entienda detiene el control (control F4 del charter:
    # una operación que ante un dato que no entiende adivina, en vez de
    # detenerse, no es aceptable).
    for bandera, etiqueta, fragmento in (
        (["--raiz=/tmp/ct-no-existe-jamas"], "N14 «--raiz=ruta» se RECONOCE y mide ese árbol",
         "no existe"),
        (["--raiz="], "N15 «--raiz=» sin valor detrás", "ERROR: «--raiz» necesita una ruta"),
        (["--arbol", "/tmp"], "N16 un argumento que no se entiende", "ERROR: no entiendo"),
    ):
        p = subprocess.run([sys.executable, str(CONTROL), *bandera],
                           capture_output=True, text=True, cwd=RAIZ)
        salida = p.stdout + p.stderr
        caso(f"{etiqueta} se detiene con NUESTRO mensaje, no en silencio ni con un traceback",
             p.returncode == 1 and fragmento in salida and "Traceback" not in salida,
             f"código {p.returncode} y mensaje propio")

    # P5 es el control de N14, y el que de verdad prueba que la forma con `=`
    # SE USA: un árbol con `tests/integration/` VACÍO. El control tiene que
    # decir que ahí no hay ninguna suite —su mensaje de «no paso en vacío»—, y
    # eso solo puede decirlo si miró ese árbol: el repositorio sí tiene suites,
    # así que con la bandera ignorada esta salida sería otra.
    with tempfile.TemporaryDirectory() as tmp:
        (Path(tmp) / "tests" / "integration").mkdir(parents=True)
        p = subprocess.run([sys.executable, str(CONTROL), f"--raiz={tmp}"],
                           capture_output=True, text=True, cwd=RAIZ)
        salida = p.stdout + p.stderr
        caso("P5 «--raiz=ruta» con un árbol válido mide ESE árbol y no el repositorio",
             p.returncode == 1 and "no trae ninguna suite" in salida and "Traceback" not in salida,
             f"código {p.returncode}: vio el árbol vacío que se le pidió")

    malos = resultados.count(False)
    print(f"\nprueba-comprobar-guardias: {len(resultados) - malos} de {len(resultados)} "
          "casos dan lo esperado.")
    return 1 if malos else 0


if __name__ == "__main__":
    sys.exit(main())
