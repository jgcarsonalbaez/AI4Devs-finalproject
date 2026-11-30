"""Matriz de permisos: las nueve celdas de ESCRITURA de cada tabla de negocio.

HU-02.4, y la parte de **tablas** del requisito «Matriz de permisos» de
`openspec/specs/acceso/spec.md`: por cada tabla de negocio, un intento
rechazado de insertar, uno de editar y uno de quitar **con cada uno de los
tres roles de persona**. Nueve celdas por tabla.

**Qué prueba exactamente, y qué no.** Prueba que lo corta el PRIVILEGIO: que
el rechazo diga `permission denied`, no cualquier error. Es la afirmación que
la especificación hace de la fila «Cambia: nadie» —«así se ve que se cumple
por privilegio»— y la que la batería no comprobaba hasta el hallazgo 4 del
ticket de deuda del tramo 5. Que las reglas no dejen VER de más es otra cosa y
la prueban los casos con dos organizaciones (HU-03.3) y las pruebas por tabla.

**De dónde sale la lista de tablas: del catálogo**, con la misma regla de
exclusión que `supabase/comprobaciones/estructura.sql` — toda tabla de
cualquier esquema salvo los ajenos de la lista cerrada. No de una lista
escrita aquí. Así una tabla de negocio nueva entra sola en la matriz, que es
lo que el requisito pide: «una tabla de negocio que falte hace fallar la
batería». El caso **P2** la cruza además contra la lista conocida, para que
una tabla que aparece o desaparece se decida a propósito y no en silencio.

**Por qué las sentencias no dependen de la forma de cada tabla.** El motor
comprueba el privilegio ANTES de mirar filas o restricciones, así que
`... where false` basta para intentar la operación sin tocar un solo dato y
sin tener que saber las columnas de cada tabla. Esa es la razón de que la
lista pueda venir del catálogo: si las sentencias se escribieran a mano, la
lista volvería a ser una copia que se desactualiza.

**Las tres operaciones y los tres roles son literales, y el caso P1 los
clava.** Si saliera de aquí el conjunto esperado, quitar una operación
encogería los dos lados de la resta y la matriz pasaría igual con un hueco:
ese es el hallazgo 4, y P1 existe para que no se repita en este fichero.

**Límite declarado.** Los tres roles de persona comparten el mismo rol de la
base, `authenticated`. Las nueve celdas de una tabla son, por tanto, la misma
comprobación de privilegio repetida tres veces. Se hacen igual, y valen igual,
porque lo que vigilan es que mañana nadie abra ese privilegio —a los tres a la
vez o a uno—, que es la única palanca que el requisito les reconoce.

**Y el límite es MÁS ancho de lo que decía (corregido por la revisión interna
del tramo 7, 30/11/2026).** La versión anterior lo justificaba con que «el rol
de la aplicación viaja en el pase, no en la conexión», y eso es FALSO: el rol
de la aplicación lo lee `public.tengo_rol(text)` de la tabla
`public.usuario_rol` por `auth.uid()` —migración `20261127140000_usuario_rol.sql`,
leída el 30/11/2026—, y el pase solo trae `role: "authenticated"`, que es el rol
de la BASE. Además, en este fichero las tres cuentas **no se insertan en
`public.usuario` ni en `public.usuario_rol`**, así que ninguna tiene rol de
aplicación: los tres nombres del identificador de cada caso
(`…direccion.insertar`) rotulan un rol que el caso no establece. Las 72 celdas
siguen midiendo lo que dicen medir —el privilegio del rol de la base—, pero
NO ejercitan «con cada uno de los tres roles» como pide la letra del
requisito. Darlo por cubierto con una razón equivocada era el verdadero
defecto: la razón es la que sostenía que no hacía falta más.

Uso:  python3 tests/base/prueba-matriz-permisos.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql  # noqa: E402
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# Literales del requisito «Matriz de permisos». No se derivan de nada: el caso
# P1 los compara contra el texto escrito aquí mismo, de modo que cambiarlos
# pone la batería en rojo y nombra el cambio.
OPERACIONES = ("insertar", "editar", "quitar")
ROLES_DE_PERSONA = ("consultor", "supervisor", "direccion")

# Las ocho tablas de negocio al 29/11/2026. No manda la matriz —la lista la da
# el catálogo—, manda el caso P2: si el catálogo trae una que no está aquí, o
# deja de traer una que sí está, la batería se pone roja y la nombra.
TABLAS_CONOCIDAS = (
    "public.asignacion",
    "public.aviso_inicio",
    "public.cliente",
    "public.no_reportado",
    "public.organizacion",
    "public.parametro",
    "public.usuario",
    "public.usuario_rol",
)

# La misma lista cerrada de esquemas ajenos de estructura.sql. Está copiada, y
# eso es una copia que puede desactualizarse: lo que lo acota es P2, que
# compara el resultado contra las tablas conocidas.
ESQUEMAS_AJENOS = (
    "auth", "pg_catalog", "information_schema", "pg_toast", "storage",
    "realtime", "_realtime", "supabase_functions", "extensions", "graphql",
    "graphql_public", "net", "vault", "pgbouncer", "supabase_migrations",
)

# Una columna por tabla para la orden de editar: la primera que no sea
# generada ni de identidad. Cuál sea da igual —el privilegio se comprueba
# antes—, pero tiene que existir para que la orden sea válida.
CATALOGO = """
SELECT n.nspname || '.' || c.relname,
       (SELECT a.attname FROM pg_attribute a
         WHERE a.attrelid = c.oid AND a.attnum > 0 AND NOT a.attisdropped
           AND a.attgenerated = '' AND a.attidentity = ''
         ORDER BY a.attnum LIMIT 1)
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p')
  AND n.nspname NOT IN ({ajenos})
  AND n.nspname !~ '^pg_(toast_)?temp_[0-9]+$'
ORDER BY 1;
"""


class Prueba:
    """Lleva la cuenta de los casos, como las demás pruebas de tests/base/."""

    def __init__(self, titulo: str):
        self.titulo = titulo
        self.resultados = []

    def caso(self, nombre: str, ok: bool, detalle) -> None:
        self.resultados.append(bool(ok))
        print(f"{'✓' if ok else '✗'} {nombre}: {detalle}")

    def cierre(self) -> int:
        total, bien = len(self.resultados), sum(self.resultados)
        print(f"{self.titulo}: {bien} de {total} casos dieron lo esperado.")
        return 0 if bien == total else 1


def primera(texto: str) -> str:
    return texto.strip().splitlines()[0] if texto.strip() else "(sin mensaje)"


def tablas_de_negocio() -> dict:
    """Las tablas de negocio del catálogo, con una columna editable de cada una."""
    ajenos = ", ".join(f"'{e}'" for e in ESQUEMAS_AJENOS)
    r = psql(CATALOGO.format(ajenos=ajenos))
    if r.returncode != 0:
        raise SystemExit(f"no se pudo leer el catálogo: {primera(r.stderr)}")
    tablas = {}
    for linea in r.stdout.strip().splitlines():
        nombre, columna = linea.split("\t")
        tablas[nombre] = columna
    return tablas


def orden(tabla: str, columna: str, operacion: str) -> str:
    """La sentencia que intenta la operación sin tocar ningún dato."""
    if operacion == "insertar":
        return f"insert into {tabla} select * from {tabla} where false;"
    if operacion == "editar":
        return f"update {tabla} set {columna} = {columna} where false;"
    return f"delete from {tabla} where false;"


def rechaza_por_privilegio(sentencia: str, claims: dict):
    """¿La cortó el privilegio? Exige «permission denied», no cualquier error.

    Un rechazo cualquiera no sirve: a las órdenes de editar y quitar las
    cortaría también un disparador, así que aceptar cualquier error dejaría
    pasar la celda con el privilegio abierto (hallazgo 4 del tramo 5).
    """
    sql = ("begin;\n"
           "set local role authenticated;\n"
           f"set local request.jwt.claims = '{json.dumps(claims)}';\n"
           f"{sentencia}\n"
           "rollback;\n")
    r = psql(sql)
    if r.returncode == 0:
        return False, "la base ACEPTÓ la orden: el privilegio no la corta"
    detalle = primera(r.stderr)
    if "permission denied" not in detalle:
        return False, f"rechazada, pero NO por el privilegio: {detalle}"
    return True, detalle


def main() -> int:
    p = Prueba("prueba-matriz-permisos")

    p.caso("P1 las operaciones y los roles son los literales del requisito",
           OPERACIONES == ("insertar", "editar", "quitar")
           and ROLES_DE_PERSONA == ("consultor", "supervisor", "direccion"),
           f"{len(OPERACIONES)} operaciones × {len(ROLES_DE_PERSONA)} roles = "
           f"{len(OPERACIONES) * len(ROLES_DE_PERSONA)} celdas por tabla")

    tablas = tablas_de_negocio()
    sobran = sorted(set(tablas) - set(TABLAS_CONOCIDAS))
    faltan_tablas = sorted(set(TABLAS_CONOCIDAS) - set(tablas))
    p.caso("P2 el catálogo trae las tablas de negocio conocidas, ni una más ni una menos",
           not sobran and not faltan_tablas,
           f"{len(tablas)} tablas"
           + (f"; sin celdas declaradas {sobran}" if sobran else "")
           + (f"; ya no están {faltan_tablas}" if faltan_tablas else ""))

    sin_columna = sorted(t for t, c in tablas.items() if not c)
    p.caso("P3 toda tabla tiene una columna editable con la que intentar la orden",
           not sin_columna, f"sin columna: {sin_columna}" if sin_columna else "todas")

    gente, claims = {}, {}
    for rol in ROLES_DE_PERSONA:
        ident, correo, clave = crear_cuenta()
        gente[rol] = ident
        claims[rol] = contenido(entrar(correo, clave))

    try:
        celdas = set()
        for tabla in sorted(tablas):
            for rol in ROLES_DE_PERSONA:
                for operacion in OPERACIONES:
                    ok, detalle = rechaza_por_privilegio(
                        orden(tabla, tablas[tabla], operacion), claims[rol])
                    p.caso(f"N1.{tabla}.{rol}.{operacion} «Cambia: nadie»: lo corta el privilegio",
                           ok, detalle)
                    if ok:
                        celdas.add((tabla, rol, operacion))

        # La completitud se mide contra el catálogo y los literales, NO contra
        # lo que el bucle acaba de recorrer: si saliera de ahí, una celda que
        # no se intentó encogería los dos lados de la resta (hallazgo 4).
        # Control de N1: que esas 72 celdas midan algo. Con el privilegio
        # abierto —dentro de una transacción que se deshace, así que el permiso
        # no sobrevive al caso— la misma orden PASA. Sin este control, un verde
        # de N1 no distinguiría «el privilegio la corta» de «la orden no hacía
        # nada»: es la familia del hallazgo 4, un caso que pasa por el motivo
        # equivocado.
        tabla_control = sorted(tablas)[0]
        r = psql("begin;\n"
                 f"grant insert on {tabla_control} to authenticated;\n"
                 "set local role authenticated;\n"
                 f"{orden(tabla_control, tablas[tabla_control], 'insertar')}\n"
                 "rollback;\n")
        p.caso(f"P4 control de N1: con el privilegio abierto, la orden de insertar en "
               f"{tabla_control} sí pasa",
               r.returncode == 0,
               "la base la aceptó" if r.returncode == 0 else primera(r.stderr))

        esperadas = {(t, r, o) for t in tablas for r in ROLES_DE_PERSONA for o in OPERACIONES}
        faltan = sorted(esperadas - celdas)
        p.caso("N2 la matriz está completa: las nueve celdas de cada tabla de negocio",
               not faltan,
               f"{len(celdas)} de {len(esperadas)} celdas"
               + (f"; falta {faltan}" if faltan else ""))
    finally:
        for ident in gente.values():
            quitar_cuenta(ident)

    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
