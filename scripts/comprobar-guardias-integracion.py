#!/usr/bin/env python3
"""
Que la guardia de obligatoriedad de CADA suite de `tests/integration/` se
EJECUTE de verdad, y que lo que falla sea ESA guardia y no otra cosa.

Por qué existe, y por qué no es una línea de bash
-------------------------------------------------
`tests/unit/guardia-integracion.test.ts` comprueba la FORMA —que la guardia
esté escrita, fuera de comentarios y al principio de línea— y dice su límite:
no puede probar que sea ALCANZABLE. Eso lo prueba correrla.

El paso de integración continua lo intentó dos veces antes, y las dos se
quedaron cortas:

  1. Corría `tests/integration` de una vez. `vitest` devuelve UN código para
     todo el directorio, así que bastaba que UNA suite fallara para dar «OK»:
     la regla es universal —toda suite ejecuta su guardia— y la medición era
     existencial (hallazgo de la guardia de la ronda 2 de Thibaut, 30/11/2026).

  2. Corregido a una llamada por suite, seguía tomando CUALQUIER código
     distinto de cero como prueba de que la guardia se ejecutó. Y no lo es: un
     error de importación, una dependencia que falta, un fallo de
     transformación o un fichero sin ningún `describe` **también** salen con 1.
     Una suite sin guardia ninguna pasaba el control con solo estar rota por
     otro motivo — justo el contraejemplo que la corrección perseguía
     (hallazgo H2 de la revisión interna del paso 7, 30/11/2026).

De ahí las dos cosas que este script hace y que el bash no hacía:

  · **Mira POR QUÉ falló**, no si falló. Lee el informe JSON de `vitest` y
    exige un caso en estado `failed` que **PERTENEZCA** al bloque de la guardia
    —su `ancestorTitles[0]`, el `describe` de primer nivel, es exactamente el
    nombre de la guardia—. Un fallo de carga no produce ese caso, así que ya no
    cuenta como prueba de nada.
    *Decía «cuyo nombre completo empiece por el del bloque de la guardia», que
    es la semántica del DEFECTO que cerró el hallazgo 1 —ALTO— de la ronda 3 de
    Thibaut el 30/11/2026: un prefijo no demuestra pertenencia, y un bloque
    llamado «<guardia> auxiliar» que fallara por cualquier otra razón contaba
    como la guardia. La frase sobrevivió a la corrección, a cien líneas del
    comentario nuevo que ya decía «PERTENENCIA, no prefijo» (hallazgo 5 —ALTO—
    de la revisión interna del paso 7). Caso N10.*
  · **Encuentra las suites RECURSIVAMENTE.** El glob `tests/integration/*.test.ts`
    era de un solo nivel, y `vitest.config.ts` declara
    `tests/integration/**/*.test.ts`: una suite en un subdirectorio la corría
    el paso de integración y era invisible a los dos guardias (hallazgo H3 de
    la misma revisión).

Qué recibe y qué devuelve
-------------------------
Acepta **un** argumento, opcional: `--raiz <ruta>` o `--raiz=<ruta>`, el árbol
donde buscar las suites; por omisión, el repositorio. Existe para que este
control se pueda probar (ver el comentario de `RAIZ`). Cualquier otro argumento
detiene el control con nuestro mensaje, en vez de ignorarse.
*Esta línea decía «No toma argumentos», y lo decía en el mismo commit que
convirtió `--raiz` en un argumento validado — hallazgo 5 —ALTO— de la revisión
interna del paso 7, 30/11/2026.*

Lee las suites de `tests/integration/` y las corre una a
una con `CT_INTEGRACION_EXIGIDA=1` y **sin** `CT_BASE_LOCAL`, que es el estado
en el que toda guardia tiene que hacer fallar a su suite.

Sale con 0 solo si TODAS las suites ejecutaron su guardia y falló por ella.
Sale con 1 en cualquier otro caso, incluido no encontrar ninguna suite: pasar
en vacío sería la misma familia del defecto que vigila. Todos los mensajes, de
éxito y de error, son nuestros; del motor solo se usa el informe.
"""
from __future__ import annotations  # el Python de estas máquinas es 3.9: `str | None` es 3.10

import json
import os
import re
import subprocess
import sys
import tempfile
from pathlib import Path

#  `--raiz` existe para que este control SE PUEDA PROBAR, igual que en
#  `scripts/verificar-referencias.py`: un control sin prueba propia es el que
#  nadie audita. Por omisión es el repositorio. `tests/harness/` lo apunta a
#  árboles de prueba para ejercitar la búsqueda de suites y la lectura de la
#  guardia sin levantar `vitest`.
#  Y SU AUSENCIA DE VALOR SE DICE CON NUESTRO MENSAJE (hallazgo 6 —MEDIO— de la
#  ronda 3 de Thibaut, 30/11/2026). Antes esto era
#  `sys.argv[sys.argv.index("--raiz") + 1]` a secas, así que `--raiz` sin valor
#  terminaba con un `IndexError: list index out of range` **antes de `main()`**
#  — un traceback del intérprete en un fichero cuya cabecera promete que todos
#  los mensajes, de éxito y de error, son nuestros. El código de salida era 1,
#  que es el correcto; lo que faltaba era decir qué pasó.
#
#  Y LA CORRECCIÓN DE ESO DEJÓ UN DEFECTO PEOR, que cerró el hallazgo 6 —MEDIO—
#  de la revisión interna del paso 7 (30/11/2026): preguntaba
#  `if "--raiz" in sys.argv`, que reconoce la bandera SEPARADA y nada más, así
#  que `--raiz=/ruta` no se reconocía y el control **salía con 0 midiendo el
#  repositorio**. Es peor que el `IndexError`, porque un traceback se ve y un
#  cero no, y porque el mensaje de arriba prometía justo lo contrario: «no voy a
#  mirar el repositorio por omisión cuando me pediste otro árbol».
#
#  LA CAUSA NO ERA LA FORMA CON `=`: ERA IGNORAR EN SILENCIO LO QUE NO SE
#  ENTIENDE. Añadir solo esa forma dejaría que un `--raíz` con tilde o un
#  `-raiz` volvieran a medir el árbol equivocado sin decirlo — la misma familia,
#  esperando. Por eso el análisis es exhaustivo: se aceptan las dos formas de
#  `--raiz` y **cualquier otro argumento detiene el control**. Es el control F4
#  del charter aplicado a los argumentos: ante un dato que no entiende, una
#  operación se detiene, no adivina. Casos N12 a N16 y P5.
RAIZ = Path(__file__).resolve().parents[1]
_FALTA_RUTA = ("ERROR: «--raiz» necesita una ruta detrás. Sin ella no sé dónde buscar las "
               "suites, y no voy a mirar el repositorio por omisión cuando me pediste otro "
               "árbol: eso mediría algo distinto de lo que se pidió.")
_pendientes = sys.argv[1:]
while _pendientes:
    _arg = _pendientes.pop(0)
    if _arg == "--raiz":
        # El valor no puede ser otra bandera: `--raiz --otra` es una ruta que
        # falta, no una ruta llamada «--otra».
        if not _pendientes or _pendientes[0].startswith("-"):
            sys.exit(_FALTA_RUTA)
        RAIZ = Path(_pendientes.pop(0)).resolve()
    elif _arg.startswith("--raiz="):
        _valor = _arg[len("--raiz="):]
        if not _valor:
            sys.exit(_FALTA_RUTA)
        RAIZ = Path(_valor).resolve()
    else:
        sys.exit(f"ERROR: no entiendo el argumento «{_arg}». Este control solo acepta «--raiz "
                 "<ruta>» o «--raiz=<ruta>». No sigo adelante ignorándolo: si lo ignorara "
                 "mediría el repositorio mientras tú crees que mediste otro árbol, y ese es "
                 "exactamente el fallo que esta comprobación existe para no cometer.")
CARPETA = RAIZ / "tests" / "integration"

# El bloque de la guardia, tal como lo exige la comprobación de forma: al
# PRINCIPIO DE LÍNEA —es decir, en el nivel superior del fichero— y con su
# nombre entre comillas, que es lo que se busca después en el informe.
GUARDIA = re.compile(r'^describe\.runIf\(\s*EXIGIDA\s*\)\(\s*["\']([^"\']+)["\']', re.M)


def sin_comentarios(texto: str) -> str:
    """El texto sin comentarios de bloque ni de línea.

    Mismo criterio que `tests/unit/guardia-integracion.test.ts`, y por la misma
    razón: un comentario no se ejecuta, así que no puede valer como guardia.
    No es un analizador de sintaxis; el error posible es exigir la guardia
    donde ya está, nunca darla por buena donde falta.
    """
    return re.sub(r"//[^\n]*", "", re.sub(r"/\*.*?\*/", "", texto, flags=re.S))


def suites() -> list[Path]:
    """Las suites de integración, en cualquier profundidad y en orden estable."""
    if not CARPETA.is_dir():
        sys.exit(f"ERROR: no existe {CARPETA.relative_to(RAIZ)}. O se movió de sitio, o este "
                 "control dejó de medir lo que dice medir: no paso en vacío.")
    return sorted(CARPETA.rglob("*.test.ts"))


def nombre_de_la_guardia(suite: Path) -> str | None:
    """El nombre del bloque de la guardia de esa suite, o None si no lo trae."""
    m = GUARDIA.search(sin_comentarios(suite.read_text(encoding="utf-8")))
    return m.group(1) if m else None


def corrida(suite: Path) -> tuple[int, dict]:
    """Corre una suite y devuelve (código de salida, informe ya leído).

    El informe va a un fichero temporal porque `vitest` mezcla su salida
    normal con la del reportero en la consola. Si no se pudo leer, devuelve un
    informe vacío: quien llama lo trata como «no hubo caso fallado», que es la
    lectura segura.
    """
    entorno = dict(os.environ)
    entorno["CT_INTEGRACION_EXIGIDA"] = "1"
    entorno.pop("CT_BASE_LOCAL", None)  # el estado que obliga a la guardia a fallar
    with tempfile.TemporaryDirectory() as tmp:
        informe = Path(tmp) / "informe.json"
        p = subprocess.run(
            ["npx", "vitest", "run", str(suite.relative_to(RAIZ)),
             "--reporter=json", f"--outputFile={informe}"],
            cwd=RAIZ, env=entorno, capture_output=True, text=True)
        try:
            return p.returncode, json.loads(informe.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return p.returncode, {}


def guardia_fallada(informe: dict, nombre: str) -> bool:
    """¿Hay un caso FALLADO que pertenezca al bloque de la guardia?

    Es la pregunta que distingue «su guardia se ejecutó y falló» de «la suite
    está rota»: un fallo de carga no produce ningún caso con este nombre.
    """
    for fichero in informe.get("testResults", []):
        for caso in fichero.get("assertionResults", []):
            # PERTENENCIA, no prefijo (hallazgo 1 —ALTO— de la ronda 3 de
            # Thibaut, 30/11/2026). Antes esto era
            # `fullName.startswith(nombre)`, y un prefijo no demuestra
            # pertenencia: un bloque llamado «<guardia> auxiliar» que fallara
            # por cualquier otra razón contaba como la guardia. Junto con el
            # límite declarado de la comprobación de forma —que acepta una
            # guardia en código muerto sin indentar— eso daba verde a una suite
            # cuya guardia nunca se ejecutó, que es exactamente el contraejemplo
            # que este control persigue.
            #
            # `ancestorTitles[0]` es el `describe` de primer nivel del caso.
            # Leído de una corrida real de `vitest` 4.1.12 el 03/12/2026: las
            # claves de un caso son `ancestorTitles`, `duration`,
            # `failureMessages`, `fullName`, `meta`, `status`, `tags` y
            # `title`. La 3.2.7, leída el 30/11/2026, no traía `tags`.
            #
            # LÍMITE DECLARADO: si una suite tuviera DOS bloques de primer nivel
            # con el mismo nombre, el informe no los distingue y el fallo de
            # cualquiera de los dos cuenta. No es alcanzable sin escribir dos
            # veces el mismo `describe` a propósito, y la comprobación de forma
            # exige que el de la guardia sea `describe.runIf(EXIGIDA)`. Caso N11.
            ancestros = caso.get("ancestorTitles") or []
            if caso.get("status") == "failed" and ancestros and ancestros[0] == nombre:
                return True
    return False


def main() -> int:
    los_ficheros = suites()
    if not los_ficheros:
        print(f"ERROR: {CARPETA.relative_to(RAIZ)} no trae ninguna suite. O se movieron de "
              "sitio, o este control dejó de medir lo que dice medir: no paso en vacío.")
        return 1

    print(f"Suites de integración encontradas (recursivo): {len(los_ficheros)}\n")
    filas = []
    for suite in los_ficheros:
        corto = str(suite.relative_to(RAIZ))
        nombre = nombre_de_la_guardia(suite)
        if nombre is None:
            filas.append((corto, "su guardia falla", "no trae guardia en el nivel superior", False))
            print(f"  FALLO DEL CONTROL: {corto} no trae `describe.runIf(EXIGIDA)(\"…\")` en el "
                  "nivel superior, fuera de comentarios.")
            continue
        codigo, informe = corrida(suite)
        if guardia_fallada(informe, nombre):
            filas.append((corto, "su guardia falla", "su guardia falló", True))
            print(f"  OK: {corto} ejecutó su guardia «{nombre}» y falló, que es lo que se exige.")
        elif codigo == 0:
            filas.append((corto, "su guardia falla", "la suite PASÓ", False))
            print(f"  FALLO DEL CONTROL: {corto} PASÓ, así que su guardia no se ejecuta. "
                  "Puede estar en código muerto.")
        else:
            filas.append((corto, "su guardia falla", "falló por OTRA cosa", False))
            print(f"  FALLO DEL CONTROL: {corto} falló, pero NO por su guardia «{nombre}»: "
                  "ningún caso de ese bloque aparece fallado en el informe. Suele ser un error "
                  "de importación o de transformación, y un fallo así no prueba que la guardia "
                  "se ejecute.")

    print("\nValidación 1 a 1 (solo lectura):\n")
    print(f"{'suite':<46} {'esperado':<18} {'encontrado':<34} estado")
    print("-" * 108)
    malas = 0
    for corto, esperado, encontrado, bien in filas:
        if not bien:
            malas += 1
        print(f"{corto:<46} {esperado:<18} {encontrado:<34} {'OK' if bien else 'FALLA'}")

    print()
    if malas:
        print(f"ESTADO: FALLA — {len(filas) - malas} de {len(filas)} suites ejecutaron su "
              "guardia. Una suite cuya guardia no se ejecuta puede saltarse EN SILENCIO donde "
              "la base sí está levantada, y dejar el trabajo en verde sin haber probado nada.")
        return 1
    print(f"ESTADO: OK — las {len(filas)} suites ejecutaron su guardia y fallaron por ella.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
