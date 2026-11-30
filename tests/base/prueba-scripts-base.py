#!/usr/bin/env python3
"""
Prueba de los scripts de la base (scripts/base/) que deciden si la
integración continua queda en verde, sin necesitar la base:

- analizar() de comprobar-estructura.py: qué salida acepta como «sin fallas»
  y cuál rechaza (sin RESUMEN, cero tablas, líneas mal formadas).
- sin_pareja() de correr-validaciones.py: cada migración con su validación
  y ninguna validación huérfana.
- leer_sql() de base_local.py: un fichero que falta se informa con nuestro
  mensaje, no con un error de Python.
- main() de cada script: que la decisión de la integración continua use de
  verdad esas piezas (se le cambia de dónde lee y qué le responde la base).

Un caso que debe pasar y uno que debe rechazarse por pieza (CLAUDE.md §4).

Uso:  python3 tests/base/prueba-scripts-base.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import contextlib
import importlib.util
import io
import sys
import tempfile
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import leer_sql  # noqa: E402


def cargar(nombre: str):
    spec = importlib.util.spec_from_file_location(nombre.replace("-", "_"), RAIZ / "scripts" / "base" / f"{nombre}.py")
    modulo = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(modulo)
    return modulo


comprobar = cargar("comprobar-estructura")
validaciones = cargar("correr-validaciones")

RESUMEN_BUENO = "RESUMEN\t1\t1\t0\t2"
FALLA_BUENA = "FALLA\tpublic.t\tsin-organizacion_id\tla tabla no tiene la columna organizacion_id\t"


def main() -> int:
    resultados = []

    def caso(nombre: str, ok: bool, detalle: str):
        resultados.append(ok)
        print(f"{'✓' if ok else '✗'} {nombre}: {detalle}")

    # analizar()
    f, r, e = comprobar.analizar(RESUMEN_BUENO + "\n")
    caso("P1 salida sin fallas y con una tabla recorrida", not f and not e and r["tablas"] == 1, f"errores {e}")
    f, r, e = comprobar.analizar(FALLA_BUENA + "\n" + RESUMEN_BUENO + "\n")
    caso("P2 una falla bien formada se lee como falla", f == [["public.t", "sin-organizacion_id",
                                                              "la tabla no tiene la columna organizacion_id"]]
         and not e, f"fallas {f}, errores {e}")
    _, _, e = comprobar.analizar("")
    caso("N1 sin línea RESUMEN no se aprueba", bool(e), f"errores {e}")
    _, _, e = comprobar.analizar("RESUMEN\t3\t0\t0\t0\n")
    caso("N2 cero tablas recorridas no se aprueba", bool(e), f"errores {e}")
    _, _, e = comprobar.analizar("FALLA\tpublic.evasora\tx\tsin-organizacion_id\texplicación\t\n" + RESUMEN_BUENO)
    caso("N3 una FALLA con campos de más no se ignora", bool(e), f"errores {e}")
    _, _, e = comprobar.analizar("FALLA\tpublic.evas\n" + "ora\tsin-organizacion_id\tx\t\n" + RESUMEN_BUENO)
    caso("N4 una FALLA partida por un salto de línea no se ignora", bool(e), f"errores {e}")
    _, _, e = comprobar.analizar("RESUMEN\tuno\t1\t0\t0\n")
    caso("N5 un RESUMEN sin números no se aprueba", bool(e), f"errores {e}")

    # sin_pareja()
    h = validaciones.sin_pareja(["20261123170000_organizacion.sql"], ["20261123170000_organizacion.sql"])
    caso("P3 cada migración con su validación", h == [], f"sin pareja {h}")
    h = validaciones.sin_pareja(["20261123170000_organizacion.sql", "20261130000000_usuario.sql"],
                                ["20261123170000_organizacion.sql"])
    caso("N6 una migración sin validación", len(h) == 1 and "20261130000000_usuario.sql" in h[0], f"sin pareja {h}")
    h = validaciones.sin_pareja(["20261123170000_organizacion.sql"],
                                ["20261123170000_organizacion.sql", "20261130000000_usuario.sql"])
    caso("N7 una validación sin migración", len(h) == 1 and "20261130000000_usuario.sql" in h[0], f"sin pareja {h}")

    # leer_sql()
    with tempfile.TemporaryDirectory() as tmp:
        existe = Path(tmp) / "existe.sql"
        existe.write_text("select 1;", encoding="utf-8")
        caso("P4 lee un fichero que existe", leer_sql(existe) == "select 1;", "leído")
        try:
            leer_sql(Path(tmp) / "no-existe.sql")
            caso("N8 un fichero que falta se informa con mensaje propio", False, "no se detuvo")
        except SystemExit as salida:
            mensaje = str(salida.code)
            caso("N8 un fichero que falta se informa con mensaje propio",
                 mensaje.startswith("ERROR: no existe") and "no-existe.sql" in mensaje, mensaje)

    # main() de cada script: que la decisión de la integración continua use de
    # verdad las piezas anteriores. Se le cambia de dónde lee y qué le responde
    # la base, sin base de verdad.
    def correr_main(modulo, *args):
        salida = io.StringIO()
        try:
            with contextlib.redirect_stdout(salida):
                codigo = modulo.main(*args)
        except SystemExit as e:
            return f"salió: {e.code}", salida.getvalue()
        return codigo, salida.getvalue()

    with tempfile.TemporaryDirectory() as tmp:
        migraciones, carpeta = Path(tmp) / "migrations", Path(tmp) / "validaciones"
        migraciones.mkdir()
        carpeta.mkdir()
        (migraciones / "20261130000000_usuario.sql").write_text("select 1;", encoding="utf-8")
        originales = (validaciones.MIGRACIONES, validaciones.CARPETA)
        validaciones.MIGRACIONES, validaciones.CARPETA = migraciones, carpeta
        try:
            codigo, texto = correr_main(validaciones, [])
            caso("N9 correr-validaciones, sin argumentos, falla con una migración sin validación",
                 codigo == 1 and "20261130000000_usuario.sql" in texto, f"código {codigo}")
            (carpeta / "20261130000000_usuario.sql").write_text("select 1;", encoding="utf-8")
            (carpeta / "20261201000000_huerfana.sql").write_text("select 1;", encoding="utf-8")
            codigo, texto = correr_main(validaciones, [])
            caso("N10 correr-validaciones, sin argumentos, falla con una validación sin migración",
                 codigo == 1 and "20261201000000_huerfana.sql" in texto, f"código {codigo}")
        finally:
            validaciones.MIGRACIONES, validaciones.CARPETA = originales

    originales = (comprobar.psql_ok, comprobar.leer_sql, comprobar.COMPROBACION)
    comprobar.leer_sql = lambda fichero: "select 1;"
    try:
        comprobar.psql_ok = lambda sql: RESUMEN_BUENO + "\n"
        codigo, _ = correr_main(comprobar)
        caso("P5 comprobar-estructura aprueba una salida sin fallas", codigo == 0, f"código {codigo}")
        comprobar.psql_ok = lambda sql: "RESUMEN\t3\t0\t0\t0\n"
        codigo, _ = correr_main(comprobar)
        caso("N11 comprobar-estructura no aprueba si no recorrió ninguna tabla", codigo == 1, f"código {codigo}")
        comprobar.psql_ok = lambda sql: "FALLA\tpublic.evas\nora\tsin-organizacion_id\tx\t\n" + RESUMEN_BUENO
        codigo, _ = correr_main(comprobar)
        caso("N12 comprobar-estructura no aprueba una falla partida", codigo == 1, f"código {codigo}")
        comprobar.leer_sql = originales[1]
        comprobar.COMPROBACION = Path(tempfile.gettempdir()) / f"no-existe-{uuid.uuid4()}.sql"
        codigo, _ = correr_main(comprobar)
        caso("N13 comprobar-estructura informa con mensaje propio si falta su SQL",
             isinstance(codigo, str) and "ERROR: no existe" in codigo, str(codigo))
    finally:
        comprobar.psql_ok, comprobar.leer_sql, comprobar.COMPROBACION = originales

    # -------------------------------------------------------------------
    # `limpiar()` y `limpieza_incompleta()`: un positivo y un negativo.
    #
    # Deciden si una prueba entera va a rojo, y entraron en la ronda 1 del
    # tramo 6 con una sola evidencia: un mutante manual. La regla propia es un
    # positivo y un negativo POR PIEZA, automáticos; lo cazó la revisión
    # interna del paso 7 (29/11/2026). Son dos casos sin base: `limpiar` se
    # prueba con su `psql` sustituido, porque lo que se mide es su decisión, no
    # que el motor responda.
    # -------------------------------------------------------------------
    import base_local  # noqa: PLC0415 — se importa aquí para poder sustituir su psql

    psql_original, fallidas_original = base_local.psql, list(base_local._LIMPIEZAS_FALLIDAS)
    try:
        base_local._LIMPIEZAS_FALLIDAS.clear()

        class Respuesta:
            def __init__(self, codigo, error=""):
                self.returncode, self.stdout, self.stderr = codigo, "", error

        base_local.psql = lambda sql, **kw: Respuesta(0)
        ok = base_local.limpiar("delete from public.nada;", "algo que sí se borra")
        caso("P6 limpiar() da por buena la limpieza que funcionó, y no deja constancia",
             ok is True and base_local.limpieza_incompleta() == [], str(base_local.limpieza_incompleta()))

        base_local.psql = lambda sql, **kw: Respuesta(1, 'ERROR:  relation "x" does not exist')
        salida = io.StringIO()
        real, sys.stdout = sys.stdout, salida
        try:
            ok = base_local.limpiar("delete from public.x;", "lo que no se pudo borrar")
        finally:
            sys.stdout = real
        caso("N14 limpiar() devuelve falso, lo dice con nuestro mensaje y DEJA CONSTANCIA "
             "para que el cierre de la prueba la ponga en rojo",
             ok is False
             and base_local.limpieza_incompleta() == ["lo que no se pudo borrar"]
             and "LIMPIEZA FALLIDA" in salida.getvalue()
             and "relation" in salida.getvalue(),
             f"devolvió {ok}, constancia {base_local.limpieza_incompleta()}")

        # El control de los dos: la constancia se ACUMULA y `limpieza_incompleta`
        # devuelve una COPIA. Sin esto, una lista compartida dejaría que quien la
        # lea la vacíe sin querer, y el cierre no vería nada.
        base_local.limpiar("delete from public.y;", "otra que tampoco")
        copia = base_local.limpieza_incompleta()
        copia.append("inventada")
        caso("P7 control: la constancia se acumula y limpieza_incompleta() devuelve una copia",
             len(base_local.limpieza_incompleta()) == 2 and "inventada" not in base_local.limpieza_incompleta(),
             str(base_local.limpieza_incompleta()))
    finally:
        base_local.psql = psql_original
        base_local._LIMPIEZAS_FALLIDAS.clear()
        base_local._LIMPIEZAS_FALLIDAS.extend(fallidas_original)

    # -------------------------------------------------------------------
    # `esquemas_ajenos()`: un positivo y tres negativos.
    #
    # Es la pieza del hallazgo B7: la lista de esquemas ajenos deja de estar
    # copiada en las pruebas y se LEE de estructura.sql. Lo que hay que medir
    # no es solo que lea bien, sino que ante un fichero que no entiende se
    # DETENGA — una lista vacía o a medias no se nota: haría pasar por «de
    # negocio» a esquemas del motor, o dejaría tablas de negocio fuera de la
    # matriz, y en los dos casos en silencio.
    # -------------------------------------------------------------------
    estructura_original = base_local.ESTRUCTURA
    try:
        leida = base_local.esquemas_ajenos()
        caso("P8 esquemas_ajenos() lee la lista cerrada de estructura.sql",
             isinstance(leida, tuple) and len(leida) >= 10
             and "auth" in leida and "supabase_migrations" in leida
             and "public" not in leida,
             f"{len(leida)} esquemas: {', '.join(leida)}")

        with tempfile.TemporaryDirectory() as carpeta:
            malos_ficheros = [
                ("N15", "no existe", Path(carpeta) / "no-existe.sql", None,
                 "no encuentro"),
                ("N16", "ya no declara el bloque", Path(carpeta) / "sin-bloque.sql",
                 "select 1;\n", "ya no declara el bloque"),
                ("N17", "trae el bloque vacío", Path(carpeta) / "bloque-vacio.sql",
                 "WITH\najenos(esquema, categoria) AS (VALUES\n)\nselect 1;\n",
                 "no trae\nningún esquema".replace("\n", " ")),
            ]
            for ident, que, ruta, contenido_sql, esperado in malos_ficheros:
                if contenido_sql is not None:
                    ruta.write_text(contenido_sql, encoding="utf-8")
                base_local.ESTRUCTURA = ruta
                salida = io.StringIO()
                real, sys.stderr = sys.stderr, salida
                try:
                    base_local.esquemas_ajenos()
                    motivo, paro = "DEVOLVIÓ una lista en vez de detenerse", False
                except SystemExit as e:
                    motivo, paro = str(e), esperado in str(e).replace("\n", " ")
                finally:
                    sys.stderr = real
                caso(f"{ident} esquemas_ajenos() se detiene con nuestro mensaje si el "
                     f"fichero {que}", paro, motivo.replace("\n", " "))

            # ---------------------------------------------------------------
            # Hallazgo 4 de la ronda 1 de Thibaut sobre el tramo 7
            # (30/11/2026). El lector no entendía el bloque: con
            # `re.findall` cogía cualquier texto con forma de fila, también
            # DENTRO DE UN COMENTARIO. PostgreSQL ignora esa fila y el lector
            # la incluía, así que las dos fuentes decían cosas distintas: la
            # comprobación SQL trataría esas tablas como de negocio y las dos
            # baterías Python las excluirían en silencio. P2 tampoco lo vería,
            # porque esas tablas nunca entrarían en su catálogo.
            # ---------------------------------------------------------------
            cabecera = "WITH\najenos(esquema, categoria) AS (VALUES\n"
            comentada = Path(carpeta) / "fila-comentada.sql"
            comentada.write_text(
                cabecera
                + "  ('auth', 'servicio de autenticación'),\n"
                + "  -- ('mi_esquema', 'categoria')\n"
                + "  ('supabase_migrations', 'propio motor')\n)\nselect 1;\n",
                encoding="utf-8")
            base_local.ESTRUCTURA = comentada
            try:
                leida_c = base_local.esquemas_ajenos()
                detalle_c = f"leyó {len(leida_c)}: {', '.join(leida_c)}"
                ok_c = "mi_esquema" not in leida_c and "auth" in leida_c \
                    and "supabase_migrations" in leida_c
            except SystemExit as e:
                leida_c, ok_c, detalle_c = (), False, f"se detuvo: {e}"
            caso("N18 esquemas_ajenos() NO lee una fila comentada, y sí las de alrededor "
                 "(el motor ignora la comentada: las dos fuentes tienen que coincidir)",
                 ok_c, detalle_c)

            # Y la otra mitad del hallazgo: que una lectura que no entiende una
            # línea **se detenga** en vez de degradarse en parte y en silencio.
            rara = Path(carpeta) / "linea-rara.sql"
            rara.write_text(
                cabecera
                + "  ('auth', 'servicio de autenticación'),\n"
                + "  esto no es una fila que yo entienda,\n"
                + "  ('supabase_migrations', 'propio motor')\n)\nselect 1;\n",
                encoding="utf-8")
            base_local.ESTRUCTURA = rara
            try:
                base_local.esquemas_ajenos()
                motivo_r, paro_r = "DEVOLVIÓ una lista en vez de detenerse", False
            except SystemExit as e:
                motivo_r = str(e).replace("\n", " ")
                paro_r = "no entiendo" in motivo_r
            caso("N19 esquemas_ajenos() se detiene con nuestro mensaje ante una línea del "
                 "bloque que no entiende, en vez de leer el resto a medias",
                 paro_r, motivo_r)

            # ---------------------------------------------------------------
            # LOS SEPARADORES, que N18 y N19 no podían ver (hallazgo de
            # `_FILA_AJENA` de la ronda 2 de Thibaut sobre el tramo 7,
            # 30/11/2026). Las dos comprueban la forma de UNA línea, y estos
            # dos errores viven ENTRE dos líneas: la coma que falta y la que
            # sobra. Con la coma opcional en toda línea el lector aceptaba los
            # dos, y PostgreSQL rechaza los dos —comprobado contra el motor el
            # 30/11/2026: «syntax error at or near "("» y «at or near ")"»—,
            # así que el lector leía algo que el motor no llega a ejecutar.
            # ---------------------------------------------------------------
            falta_coma = Path(carpeta) / "falta-coma.sql"
            falta_coma.write_text(
                cabecera
                + "  ('auth', 'servicio de autenticación')\n"
                + "  ('supabase_migrations', 'propio motor')\n)\nselect 1;\n",
                encoding="utf-8")
            base_local.ESTRUCTURA = falta_coma
            try:
                leida_f = base_local.esquemas_ajenos()
                motivo_f = f"DEVOLVIÓ {len(leida_f)} esquemas: {', '.join(leida_f)}"
                paro_f = False
            except SystemExit as e:
                motivo_f = str(e).replace("\n", " ")
                paro_f = "falta la coma" in motivo_f
            caso("N20 esquemas_ajenos() se detiene si falta la coma entre dos filas, que es "
                 "un `VALUES` que PostgreSQL rechaza (el error vive entre dos líneas)",
                 paro_f, motivo_f)

            coma_sobra = Path(carpeta) / "coma-de-mas.sql"
            coma_sobra.write_text(
                cabecera
                + "  ('auth', 'servicio de autenticación'),\n"
                + "  ('supabase_migrations', 'propio motor'),\n)\nselect 1;\n",
                encoding="utf-8")
            base_local.ESTRUCTURA = coma_sobra
            try:
                leida_s = base_local.esquemas_ajenos()
                motivo_s = f"DEVOLVIÓ {len(leida_s)} esquemas: {', '.join(leida_s)}"
                paro_s = False
            except SystemExit as e:
                motivo_s = str(e).replace("\n", " ")
                paro_s = "última fila acaba en coma" in motivo_s
            caso("N21 esquemas_ajenos() se detiene si la última fila acaba en coma, que el "
                 "motor también rechaza",
                 paro_s, motivo_s)

            # Control de N20 y N21: que el bloque BIEN puntuado siga leyéndose
            # entero. Sin esto, un lector que rechazara todo pasaría los dos
            # negativos de arriba y nadie lo notaría: es la familia del
            # hallazgo 4, un caso que pasa por el motivo equivocado.
            bien = Path(carpeta) / "separadores-correctos.sql"
            bien.write_text(
                cabecera
                + "  ('auth', 'servicio de autenticación'),\n"
                + "  ('storage', 'servicio de archivos'),\n"
                + "  ('supabase_migrations', 'propio motor')\n)\nselect 1;\n",
                encoding="utf-8")
            base_local.ESTRUCTURA = bien
            try:
                leida_b = base_local.esquemas_ajenos()
                ok_b = leida_b == ("auth", "storage", "supabase_migrations")
                detalle_b = f"leyó {len(leida_b)}: {', '.join(leida_b)}"
            except SystemExit as e:
                ok_b, detalle_b = False, f"se detuvo: {e}"
            caso("P9 control de N20 y N21: el bloque bien puntuado se lee entero, en orden "
                 "y sin perder ninguna fila",
                 ok_b, detalle_b)
    finally:
        base_local.ESTRUCTURA = estructura_original

    malos = resultados.count(False)
    print(f"prueba-scripts-base: {len(resultados) - malos} de {len(resultados)} casos dan lo esperado.")
    return 1 if malos else 0


if __name__ == "__main__":
    sys.exit(main())
