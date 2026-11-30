"""
Acceso a la base local para scripts/base/ y para las pruebas de tests/base/.

La base local la levanta `supabase start` (ver readme.md). Este módulo no
abre conexiones propias: le pasa el SQL al cliente psql que viene dentro del
contenedor de la base, que se llama `supabase_db_<project_id>`; el project_id
se lee de supabase/config.toml. Así sirve igual en la máquina y en la
integración continua, sin instalar psql.

Todo mensaje de error lo redactamos nosotros: si el contenedor no está, o
psql falla, se dice qué pasó y cómo seguir.
"""
import re
import subprocess
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
CONFIG = RAIZ / "supabase" / "config.toml"
ESTRUCTURA = RAIZ / "supabase" / "comprobaciones" / "estructura.sql"


def _ruta_corta(ruta: Path) -> str:
    """La ruta relativa al repo si lo es, y entera si no.

    `Path.relative_to` LANZA cuando la ruta cae fuera, y con ella lanzaría el
    propio mensaje de error que íbamos a dar: el usuario vería el reproche de
    `pathlib` en vez del nuestro. Lo cazó el caso N15 al apuntar la lectura a
    una carpeta temporal fuera del repo.
    """
    try:
        return str(ruta.relative_to(RAIZ))
    except ValueError:
        return str(ruta)


# Una fila del bloque `ajenos`, entera y sola en su línea: el esquema, su
# categoría, la coma separadora —CAPTURADA, grupo 3— y un comentario al final
# si lo lleva —el motor también lo acepta ahí, y si no lo admitiéramos las dos
# fuentes dejarían de coincidir por una nota—. Nada más pasa.
#
# LA COMA SE CAPTURA PORQUE HAY QUE COMPROBAR LOS SEPARADORES, no solo la forma
# de cada fila (hallazgo de `_FILA_AJENA` de la ronda 2 de Thibaut sobre el
# tramo 7, 30/11/2026). Con la coma opcional en TODA línea, el lector aceptaba
# dos bloques que PostgreSQL rechaza: filas sin coma entre ellas y una coma
# detrás de la última. Aceptar lo que el motor rechaza es el mismo defecto que
# cerró el hallazgo 4 —que las dos fuentes dejen de coincidir—, solo que al
# revés: allí el lector veía filas donde el motor no veía ninguna. Validar la
# forma de cada línea por separado nunca puede ver un error que está ENTRE dos
# líneas; por eso la comprobación es de la secuencia, en `esquemas_ajenos()`.
_FILA_AJENA = re.compile(r"^\s*\(\s*'([^']*)'\s*,\s*'([^']*)'\s*\)\s*(,?)\s*(?:--.*)?$")


def esquemas_ajenos() -> tuple:
    """La lista cerrada de esquemas ajenos, LEÍDA de `estructura.sql`.

    Hallazgo B7 de la revisión interna del tramo 7: la lista vivía en tres
    copias —esta comprobación y dos pruebas— y nada las comparaba. El
    acotador que había (los casos que cruzan las tablas de negocio contra la
    lista conocida) solo cubre una dirección: un esquema que estuviera en la
    copia y no en `estructura.sql` excluiría sus tablas **en silencio**, que
    es justo el modo en que una tabla de negocio se escaparía de la matriz.

    Así que no hay tres copias ni una comparación entre ellas: hay una
    fuente, el fichero SQL, y las pruebas la leen. Si el bloque no se puede
    leer la función **se detiene**; no devuelve una lista vacía, que haría
    pasar por «de negocio» a todos los esquemas del motor.
    """
    if not ESTRUCTURA.is_file():
        sys.exit(f"ERROR: no encuentro {_ruta_corta(ESTRUCTURA)}; "
                 "de ahí sale la lista de esquemas ajenos.")
    texto = ESTRUCTURA.read_text(encoding="utf-8")
    bloque = re.search(r"ajenos\(esquema,\s*categoria\)\s*AS\s*\(VALUES(.*?)\n\)", texto, re.S)
    if not bloque:
        sys.exit(f"ERROR: {_ruta_corta(ESTRUCTURA)} ya no declara el bloque "
                 "`ajenos(esquema, categoria) AS (VALUES ...)`. Sin él no sé qué esquemas "
                 "son ajenos, y adivinarlo dejaría tablas fuera de las pruebas sin avisar.")
    # EL BLOQUE SE LEE LÍNEA A LÍNEA Y CON UN PATRÓN CERRADO, no con un
    # `findall` sobre el texto (hallazgo 4 de la ronda 1 de Thibaut sobre el
    # tramo 7, 30/11/2026). El `findall` no entendía el `VALUES`: cogía
    # cualquier texto con forma de fila, también dentro de un comentario, así
    # que `-- ('mi_esquema', 'categoria')` entraba en la lista mientras
    # PostgreSQL lo ignoraba. Las dos fuentes decían entonces cosas distintas:
    # la comprobación SQL trataría esas tablas como de negocio y las dos
    # baterías Python las excluirían EN SILENCIO.
    #
    # Dos reglas, y la segunda es la que importa: un comentario de línea
    # entera se salta —igual que lo salta el motor, para que las dos fuentes
    # coincidan— y **cualquier otra línea que el patrón no reconozca detiene
    # la lectura**. No se lee a medias: una lista parcial no se nota, y
    # adivinar qué quiso decir una línea es decidir con un dato que no
    # entendemos.
    #
    # TERCERA REGLA, la de los SEPARADORES: en un `VALUES` toda fila menos la
    # última lleva coma, y la última no lleva ninguna. La forma de una línea
    # suelta no puede decir nada de eso —el error vive ENTRE dos líneas—, así
    # que se comprueba sobre la secuencia: cuando llega una fila nueva, la
    # anterior tenía que acabar en coma.
    nombres = []
    sin_coma = None  # la fila anterior, si no acabó en coma
    ultima_con_coma = False  # si la última fila leída acabó en coma
    for linea in bloque.group(1).splitlines():
        if not linea.strip() or linea.lstrip().startswith("--"):
            continue
        fila = _FILA_AJENA.match(linea)
        if not fila:
            sys.exit(f"ERROR: en el bloque `ajenos` de {_ruta_corta(ESTRUCTURA)} hay una "
                     f"línea que no entiendo:\n  {linea.strip()}\n"
                     "Cada fila va como ('esquema', 'categoria'), una por línea. Me detengo "
                     "en vez de leer el resto: una lista a medias no se nota, y dejaría "
                     "tablas fuera de las pruebas sin avisar.")
        if sin_coma is not None:
            sys.exit(f"ERROR: en el bloque `ajenos` de {_ruta_corta(ESTRUCTURA)} falta la coma "
                     f"que separa dos filas:\n  {sin_coma}\n  {linea.strip()}\n"
                     "PostgreSQL rechaza ese `VALUES`, así que leerlo yo dejaría a las dos "
                     "fuentes diciendo cosas distintas: yo vería los esquemas y el motor no "
                     "llegaría a ejecutar la comprobación. Me detengo.")
        nombres.append(fila.group(1))
        ultima_con_coma = bool(fila.group(3))
        sin_coma = None if ultima_con_coma else linea.strip()
    if ultima_con_coma:
        sys.exit(f"ERROR: en el bloque `ajenos` de {_ruta_corta(ESTRUCTURA)} la última fila "
                 "acaba en coma, y PostgreSQL rechaza ese `VALUES`. Misma razón que la coma "
                 "que falta: lo que yo lea tiene que ser lo que el motor ejecuta. Me detengo.")
    nombres = tuple(nombres)
    if not nombres:
        sys.exit(f"ERROR: el bloque `ajenos` de {_ruta_corta(ESTRUCTURA)} no trae "
                 "ningún esquema. Una lista vacía haría pasar por «de negocio» a todos "
                 "los esquemas del motor.")
    return nombres


def contenedor() -> str:
    """Nombre del contenedor de la base, a partir del project_id."""
    if not CONFIG.is_file():
        sys.exit(f"ERROR: no encuentro {CONFIG.relative_to(RAIZ)}; sin él no sé qué base usar.")
    m = re.search(r'^project_id\s*=\s*"([^"]+)"', CONFIG.read_text(encoding="utf-8"), re.M)
    if not m:
        sys.exit("ERROR: supabase/config.toml no declara project_id; no sé qué base usar.")
    return f"supabase_db_{m.group(1)}"


def psql(sql: str, *, detener_en_error: bool = True, usuario: str = "postgres") -> subprocess.CompletedProcess:
    """Corre `sql` en la base local. Devuelve el proceso completo.

    Por defecto como postgres, el rol con el que corren las migraciones. Las
    pruebas que necesitan fabricar un estado que postgres no puede crear (por
    ejemplo, cambiar un rol reservado) pasan usuario="supabase_admin", el
    superusuario de la base local; nunca se usa para comprobar.
    Salida sin alineación, separada por tabuladores y sin encabezados (-At).
    """
    orden = ["docker", "exec", "-i", contenedor(), "psql", "-U", usuario, "-d", "postgres",
             "-X", "-q", "-At", "-F", "\t"]
    if detener_en_error:
        orden += ["-v", "ON_ERROR_STOP=1"]
    try:
        return subprocess.run(orden, input=sql, capture_output=True, text=True, timeout=120)
    except FileNotFoundError:
        sys.exit("ERROR: no encuentro docker. La base local corre en Docker: ábrelo y corre `supabase start`.")
    except subprocess.TimeoutExpired:
        sys.exit("ERROR: la base local no respondió en 120 segundos.")


def leer_sql(fichero: Path) -> str:
    """Lee un fichero SQL del repositorio, con nuestro mensaje si no se puede."""
    try:
        return fichero.read_text(encoding="utf-8")
    except FileNotFoundError:
        sys.exit(f"ERROR: no existe {fichero}; sin él no hay qué comprobar.")
    except (OSError, UnicodeDecodeError) as e:
        sys.exit(f"ERROR: no se puede leer {fichero} ({type(e).__name__}: {e}).")


# Las limpiezas que fallaron en esta corrida. Es estado del módulo a propósito:
# así cada limpieza se escribe en una línea y el cierre de la prueba no tiene
# que acarrear una lista por todas sus funciones.
_LIMPIEZAS_FALLIDAS: list = []


def anotar_limpieza_fallida(que: str) -> None:
    """Deja constancia de una limpieza que no se hizo, sin pasar por psql.

    La usan las limpiezas que no son SQL —quitar una cuenta del servicio de
    autenticación, por ejemplo—, para que acaben en el mismo sitio que las de
    `limpiar()` y el cierre de la prueba las vea. Antes esas se limitaban a
    imprimir un aviso y la prueba salía en verde dejando cuentas atrás; lo cazó
    la revisión interna del paso 7 el 29/11/2026, midiendo `auth.users`.
    """
    _LIMPIEZAS_FALLIDAS.append(que)


def limpiar(sql: str, que: str) -> bool:
    """Una limpieza de prueba que NO SE CALLA si falla.

    Por qué existe (hallazgo 7 de la corrida 2 de la ronda 1 del tramo 6): las
    limpiezas del `finally` se escribían con `psql()` sin mirar el resultado. Si
    una fallaba, la siguiente también podía fallar —una organización no se borra
    mientras sus filas la retengan— y la prueba terminaba en VERDE dejando datos
    atrás; la de después corría sobre una base contaminada y podía fallar por
    duplicados o, peor, pasar usando filas residuales. Es la familia del
    pendiente #14: una limpieza que falla sin decirlo parece hecha.

    No usa `sys.exit` ni lanza, porque corre dentro de un `finally`: cortar ahí
    taparía el resultado de los casos, que es lo que la prueba fue a averiguar.
    Lo que hace es dejar constancia, y `limpieza_incompleta()` pone la prueba en
    rojo al cerrar — el fallo tiene radio, y el radio es la prueba, no la
    corrida entera.
    """
    r = psql(sql)
    if r.returncode == 0:
        return True
    motivo = (r.stderr.strip().splitlines() or ["(sin mensaje)"])[0]
    _LIMPIEZAS_FALLIDAS.append(que)
    print(f"✗ LIMPIEZA FALLIDA ({que}): {motivo[:200]}")
    print("  La base queda con datos de prueba: las pruebas siguientes corren sobre un estado sucio. "
          "Rehaz la base con `supabase db reset` antes de volver a creerlas.")
    return False


def limpieza_incompleta() -> list:
    """Las limpiezas que fallaron, para que el cierre de la prueba las nombre."""
    return list(_LIMPIEZAS_FALLIDAS)


def psql_ok(sql: str) -> str:
    """Como psql(), pero detiene la prueba con nuestro mensaje si falla."""
    r = psql(sql)
    if r.returncode != 0:
        if "No such container" in r.stderr or "is not running" in r.stderr:
            sys.exit(f"ERROR: la base local no está levantada (contenedor {contenedor()}). "
                     "Corre `supabase start` y repite.")
        sys.exit(f"ERROR: la base rechazó la consulta.\n--- motivo del motor ---\n{r.stderr.strip()}")
    return r.stdout
