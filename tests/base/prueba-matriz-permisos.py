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
`insert ... default values`, `update ... set c = null where false` y
`delete ... where false` bastan para intentar la operación sin tener que saber
las columnas de cada tabla. Esa es la razón de que la lista pueda venir del catálogo: si
las sentencias se escribieran a mano, la lista volvería a ser una copia que se
desactualiza. **Cada sentencia pide un solo privilegio**, y esa condición es
la corrección del hallazgo B2 —la razón está en `orden()`—: una sentencia que
pide dos privilegios no puede decir cuál de los dos la cortó.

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
de la BASE.

**LOS TRES ROLES SE ESTABLECEN DE VERDAD (hallazgo de la matriz de la ronda 2 de
Thibaut, 30/11/2026).** Hasta esa ronda las tres cuentas existían solo en el
servicio de autenticación —no se insertaban en `public.usuario` ni en
`public.usuario_rol`—, así que ninguna tenía rol de aplicación y los nombres de
los casos (`…direccion.insertar`) rotulaban un rol que el caso no establecía.
La corrección de la ronda 1 **reconoció** esa ausencia en este mismo párrafo, y
reconocerla no la cierra: el requisito pide los intentos «con cada rol», no una
nota diciendo que no se hacen. Ahora la batería crea una organización, mete a las
tres personas en `public.usuario` y le da a cada una su fila de
`public.usuario_rol`, y el caso **P6** lo comprueba **antes** de medir una sola
celda, con el pase de cada persona y a través de `public.tengo_rol` —el camino por
el que la aplicación lee el rol—, en sus dos caras: que cada una tenga el suyo y
que no tenga los otros dos. Visto fallar primero sin el alta de roles: las tres
daban `f, f, f`. Así las etiquetas de las celdas corresponden al estado probado
(eran 72 con ocho tablas; con nueve son 81, y N2 las cuenta del catálogo).

**El límite que SÍ queda, y es el de arriba:** los tres roles de persona
comparten el rol de la base `authenticated`, así que las nueve celdas de una
tabla siguen midiendo el mismo privilegio tres veces. Eso no es un hueco: es lo
que el requisito les reconoce como palanca, y lo que vigilan es que mañana nadie
la abra. Lo que cambió es que ahora el estado que se mide es el que el nombre
dice. *Darlo por cubierto con una razón equivocada era el defecto de la ronda 1;
darlo por cerrado habiéndolo solo escrito era el de la ronda 2.*

Uso:  python3 tests/base/prueba-matriz-permisos.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import esquemas_ajenos, limpiar, limpieza_incompleta, psql  # noqa: E402
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# Literales del requisito «Matriz de permisos». No se derivan de nada: el caso
# P1 los compara contra el texto escrito aquí mismo, de modo que cambiarlos
# pone la batería en rojo y nombra el cambio.
OPERACIONES = ("insertar", "editar", "quitar")
ROLES_DE_PERSONA = ("consultor", "supervisor", "direccion")

# El privilegio de la base que corresponde a cada operación del requisito. Lo
# usa el control P4 para abrirlo. P1 comprueba que cubre las tres operaciones
# y ninguna más, para que este diccionario no se quede atrás si cambian.
PRIVILEGIO = {"insertar": "insert", "editar": "update", "quitar": "delete"}

# Las NUEVE tablas de negocio al 01/12/2026. No manda la matriz —la lista la da
# el catálogo—, manda el caso P2: si el catálogo trae una que no está aquí, o
# deja de traer una que sí está, la batería se pone roja y la nombra.
#
# `turno_de_ejecucion` entró con HU-07.3 (D-126) y aquí NO lleva excepción
# ninguna, al revés que en prueba-separacion-datos.py: lo que esta batería
# comprueba —que ninguna persona pueda insertar, editar ni quitar— es
# exactamente lo que de esa tabla hay que sostener, y además con más holgura
# que en las demás, porque no tiene ningún privilegio para nadie.
TABLAS_CONOCIDAS = (
    "public.asignacion",
    "public.aviso_inicio",
    "public.cliente",
    "public.no_reportado",
    "public.organizacion",
    "public.parametro",
    "public.turno_de_ejecucion",
    "public.usuario",
    "public.usuario_rol",
)

# La lista cerrada de esquemas ajenos, LEÍDA de estructura.sql. Antes estaba
# copiada aquí, y una copia que nadie compara excluye tablas en silencio: es
# el hallazgo B7. Ahora hay una sola fuente y esta prueba la lee.
ESQUEMAS_AJENOS = esquemas_ajenos()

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
    """La sentencia que intenta la operación, y SOLO la operación.

    Cada sentencia pide **un solo** privilegio, y eso hay que construirlo: el
    motor dice `permission denied for table t` sin nombrar cuál faltó, así que
    una sentencia que pida dos deja pasar la celda con el de escritura
    abierto. Las dos formas que había lo incumplían:

    - insertar con `select * from t where false` necesita INSERT **y** SELECT
      (hallazgo B2 de la revisión interna). Ahora `default values`.
    - editar con `set {columna} = {columna}` LEE la columna, así que necesita
      UPDATE **y** SELECT (hallazgo 1 de la ronda 1 de Thibaut, que cazó que
      B2 solo había arreglado la mitad). Ahora `set {columna} = null`: la
      constante no se lee de ninguna parte. No la rechaza un NOT NULL porque
      `where false` no forma ninguna fila.
    - quitar con `delete from t where false` ya pedía solo DELETE.

    Medido el 30/11/2026 sobre `public.cliente`, cada una dentro de una
    transacción deshecha, con su privilegio de escritura abierto y SELECT
    revocado: con las formas viejas el rechazo seguía siendo `permission
    denied` y la celda pasaba en verde; con estas, la orden se acepta o la
    corta otra cosa, y la celda se pone roja. Con el privilegio cerrado —el
    estado de hoy— todas dan lo mismo: las 72 celdas no se movieron.
    """
    if operacion == "insertar":
        return f"insert into {tabla} default values;"
    if operacion == "editar":
        return f"update {tabla} set {columna} = null where false;"
    return f"delete from {tabla} where false;"


def rechaza_por_privilegio(sentencia: str, claims: dict, preparacion: str = ""):
    """¿La cortó el privilegio? Exige «permission denied», no cualquier error.

    Un rechazo cualquiera no sirve: a las órdenes de editar y quitar las
    cortaría también un disparador, así que aceptar cualquier error dejaría
    pasar la celda con el privilegio abierto (hallazgo 4 del tramo 5).

    `preparacion` son sentencias que corren DENTRO de la transacción y ANTES
    de cambiar de rol —por eso van ahí y no en el que llama—: es lo que usa el
    control P4 para abrir el privilegio sin que sobreviva al caso.
    """
    sql = ("begin;\n"
           + preparacion
           + "set local role authenticated;\n"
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
           and ROLES_DE_PERSONA == ("consultor", "supervisor", "direccion")
           and tuple(PRIVILEGIO) == OPERACIONES,
           f"{len(OPERACIONES)} operaciones × {len(ROLES_DE_PERSONA)} roles = "
           f"{len(OPERACIONES) * len(ROLES_DE_PERSONA)} celdas por tabla; "
           f"cada operación con su privilegio ({', '.join(PRIVILEGIO.values())})")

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

    # Las cuentas se crean DENTRO del try (hallazgo B5): si la segunda falla,
    # el finally tiene que llevarse la primera. Creadas fuera, un fallo a
    # mitad dejaba cuentas en el servicio de autenticación y sin mensaje.
    gente, claims, correos = {}, {}, {}
    organizacion = None
    try:
        for rol in ROLES_DE_PERSONA:
            ident, correo, clave = crear_cuenta()
            gente[rol] = ident
            correos[rol] = correo
            claims[rol] = contenido(entrar(correo, clave))

        # Y CADA CUENTA NACE CON SU ROL DE APLICACIÓN (hallazgo de la matriz de
        # la ronda 2 de Thibaut sobre el tramo 7, 30/11/2026). Hasta aquí las
        # tres cuentas existían solo en el servicio de autenticación: no estaban
        # en `public.usuario` ni en `public.usuario_rol`, así que ninguna tenía
        # rol de aplicación y los nombres de los casos —`…direccion.insertar`—
        # rotulaban un rol que el caso NO establecía. La ronda 1 corrigió el
        # texto del límite y reconoció la ausencia; reconocerla no la cierra, y
        # el requisito pide los intentos «con cada rol». Ahora los tres roles
        # están puestos de verdad, y P6 lo comprueba antes de medir una celda.
        organizacion = psql(
            "insert into public.organizacion (nombre, zona_horaria) values "
            f"('Matriz de permisos {uuid.uuid4()}', 'America/Panama') returning id;"
        ).stdout.strip()
        if not organizacion:
            print("✗ preparación: no se pudo crear la organización de la matriz.")
            print("prueba-matriz-permisos: 0 casos corridos; la preparación falló.")
            return 1
        alta = psql(
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            # El correo es EL DE LA CUENTA, no uno inventado: la base valida que
            # `public.usuario.correo` sea el de `auth.users` para ese
            # identificador, y con uno inventado el alta se rechaza. Lo dijo el
            # motor al escribir esto, el 30/11/2026.
            + ", ".join(
                f"('{gente[rol]}', '{organizacion}', '{rol.capitalize()}', "
                f"'{correos[rol]}', '+507 6000-000{n}')"
                for n, rol in enumerate(ROLES_DE_PERSONA, start=1))
            + ";")
        if alta.returncode == 0:
            alta = psql(
                "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                + ", ".join(f"('{gente[rol]}', '{organizacion}', '{rol}')"
                            for rol in ROLES_DE_PERSONA)
                + ";")
        if alta.returncode != 0:
            print(f"✗ preparación: no se pudieron poner los roles: {primera(alta.stderr)}")
            print("prueba-matriz-permisos: 0 casos corridos; la preparación falló.")
            return 1

        # P6 va ANTES de las celdas porque es lo que sostiene que sus
        # etiquetas digan la verdad. **No es una compuerta, y conviene no
        # llamarlo así:** si falla, las celdas se miden igual y la batería
        # sale en rojo por P6, no se detiene. Se deja medir a propósito —un
        # rojo con todas las celdas medidas dice más que un rojo solo— y queda
        # dicho aquí porque la versión anterior de este comentario lo llamaba
        # «condición previa», que describe una compuerta que no existe
        # (hallazgo H8 de la revisión interna del paso 7, 30/11/2026).
        #
        # Se comprueba con el pase de cada persona y con `public.tengo_rol`, que
        # es el camino por el que la aplicación lee el rol —de
        # `public.usuario_rol` por `auth.uid()`—, no mirando la tabla como
        # postgres: lo que importa es que el rol llegue por donde la aplicación
        # lo mira. Y comprueba las dos caras: que cada una tenga SU rol y que no
        # tenga los otros dos, porque una fila de más haría que las tres celdas
        # de una tabla midieran lo mismo otra vez.
        #
        # Y es lo ÚNICO que lo sostiene: ninguna de las celdas lee el rol de
        # aplicación —el privilegio es del rol de la base, que los tres
        # comparten, y por eso P4 dice que repetirlo por rol sería la misma
        # medición tres veces—. Si P6 cae, las celdas siguen midiendo bien el
        # privilegio; lo que deja de ser cierto es su rótulo.
        sin_rol = []
        for rol in ROLES_DE_PERSONA:
            esperado = ["t" if otro == rol else "f" for otro in ROLES_DE_PERSONA]
            r = psql("begin;\nset local role authenticated;\n"
                     f"set local request.jwt.claims = '{json.dumps(claims[rol])}';\n"
                     + "select "
                     + ", ".join(f"public.tengo_rol('{otro}')" for otro in ROLES_DE_PERSONA)
                     + ";\nrollback;\n")
            # Separado por TABULADOR, que es lo que da `psql -At`, no por «|».
            dado = r.stdout.strip().split("\t") if r.returncode == 0 else []
            if dado != esperado:
                sin_rol.append(f"{rol}: esperado {esperado}, encontrado "
                               + (f"{dado}" if dado else f"error «{primera(r.stderr)}»"))
        p.caso("P6 cada cuenta tiene SU rol de aplicación y solo el suyo, leído con su pase "
               "por donde lo lee la aplicación (public.tengo_rol)",
               not sin_rol,
               f"los {len(ROLES_DE_PERSONA)} roles puestos y comprobados uno a uno"
               if not sin_rol else "; ".join(sin_rol))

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
        # Control de N1: que esas celdas midan algo. Con el privilegio
        # abierto —dentro de una transacción que se deshace, así que el permiso
        # no sobrevive al caso— la celda DEJA DE DECIR que la cortó el
        # privilegio. Sin este control, un verde de N1 no distinguiría «el
        # privilegio la corta» de «la orden no hacía nada»: es la familia del
        # hallazgo 4, un caso que pasa por el motivo equivocado.
        #
        # Corregido por el hallazgo B4 de la revisión interna del tramo 7, en
        # las tres cosas que le faltaban. (a) Afirmaba que la orden «pasa», y
        # eso solo era cierto porque la sentencia vieja no insertaba ninguna
        # fila: con la de B2 la corta la REGLA, que es un rechazo legítimo y
        # no de privilegio. Lo que el control necesita no es que pase, sino
        # que la celda se ponga roja. (b) Corría sin el pase que N1 sí pone,
        # así que no medía en las mismas condiciones. (c) Controlaba 1 de las
        # sentencias; ahora todas, una por tabla y operación. Los tres roles
        # comparten el rol de la base, así que repetirlo por rol sería la misma
        # medición tres veces: es el límite declarado arriba.
        #
        # EL TOTAL SE CALCULA de las tablas del catálogo y de las operaciones
        # (D-142, H-6). Estaba escrito a mano, «24», de cuando eran ocho tablas;
        # con `turno_de_ejecucion` (HU-07.3, D-126) son nueve y el caso recorría
        # 27 sentencias diciendo «24 de 24». El veredicto era correcto —sale de
        # `sin_control`—; lo falso era el mensaje, y si fallara una celda habría
        # dicho mal cuántas quedan.
        rol_control = ROLES_DE_PERSONA[0]
        sin_control = []
        sentencias = len(tablas) * len(OPERACIONES)
        for tabla in sorted(tablas):
            for operacion in OPERACIONES:
                abierto, _ = rechaza_por_privilegio(
                    orden(tabla, tablas[tabla], operacion), claims[rol_control],
                    preparacion=f"grant {PRIVILEGIO[operacion]} on {tabla} to authenticated;\n")
                if abierto:
                    sin_control.append(f"{tabla}.{operacion}")
        p.caso(f"P4 control de N1: con el privilegio abierto, ninguna de las {sentencias} "
               "sentencias sigue diciendo que la cortó el privilegio",
               not sin_control,
               f"{sentencias - len(sin_control)} de {sentencias} sentencias distinguen "
               f"({len(tablas)} tablas × {len(OPERACIONES)} operaciones)"
               + (f"; NO distinguen {sin_control}" if sin_control else ""))

        # Control del control: que P4 no haya dejado abierto nada. Abre el
        # privilegio una vez por tabla y operación dentro de transacciones que
        # se deshacen, y que se deshicieran es justo lo que nadie volvía a medir
        # (hallazgo B4).
        abiertos = psql(
            "select n.nspname || '.' || c.relname || '.' || p.priv from pg_class c "
            "join pg_namespace n on n.oid = c.relnamespace "
            "cross join (values ('insert'), ('update'), ('delete')) p(priv) "
            "where c.relkind in ('r', 'p') and n.nspname not in ("
            + ", ".join(f"'{e}'" for e in ESQUEMAS_AJENOS)
            + ") and has_table_privilege('authenticated', c.oid, p.priv);")
        quedaron = [l for l in abiertos.stdout.strip().splitlines() if l]
        p.caso("P5 P4 no dejó ningún privilegio de escritura abierto al salir",
               abiertos.returncode == 0 and not quedaron,
               "ninguna tabla de negocio tiene insert, update ni delete para authenticated"
               if not quedaron else f"quedaron abiertos: {quedaron}")

        esperadas = {(t, r, o) for t in tablas for r in ROLES_DE_PERSONA for o in OPERACIONES}
        faltan = sorted(esperadas - celdas)
        p.caso("N2 la matriz está completa: las nueve celdas de cada tabla de negocio",
               not faltan,
               f"{len(celdas)} de {len(esperadas)} celdas"
               + (f"; falta {faltan}" if faltan else ""))
    finally:
        # En orden inverso al alta, porque las llaves lo exigen: primero los
        # roles, luego las personas, después los parámetros y la organización al
        # final. Va por `limpiar()` para que lo que no se pueda quitar quede en
        # la misma constancia que mira el cierre, y no en silencio.
        #
        # LOS PARÁMETROS NO LOS CREA ESTA PRUEBA y hay que borrarlos igual: el
        # disparador `organizacion_parametros_de_arranque` los pone al crear la
        # organización (HU-07.1), y mientras existan retienen la organización.
        # Lo dijo la llave foránea `parametro_organizacion_fkey` al escribir
        # esto, el 30/11/2026; borrar solo lo que uno inserta a mano deja la
        # limpieza a medias.
        if organizacion:
            limpiar(f"delete from public.usuario_rol where organizacion_id = '{organizacion}';",
                    "los roles de la matriz de permisos")
            limpiar(f"delete from public.usuario where organizacion_id = '{organizacion}';",
                    "las personas de la matriz de permisos")
            limpiar(f"delete from public.parametro where organizacion_id = '{organizacion}';",
                    "los parámetros de arranque de la matriz de permisos")
            limpiar(f"delete from public.organizacion where id = '{organizacion}';",
                    "la organización de la matriz de permisos")
        for ident in gente.values():
            quitar_cuenta(ident)

    # El cierre mira la limpieza (hallazgo B5). `quitar_cuenta()` anota lo que
    # no pudo quitar en la misma constancia que `limpiar()`, pero si nadie la
    # consulta la prueba sale en verde dejando cuentas en el servicio de
    # autenticación: el verde diría que los casos están bien, y lo que no está
    # bien es el estado en el que la prueba deja la base.
    sucias = limpieza_incompleta()
    if sucias:
        resultado = p.cierre()
        print("prueba-matriz-permisos: ROJO por la limpieza, no por los casos — "
              f"quedó sin hacer: {', '.join(sucias)}.")
        return 1 if resultado == 0 else resultado
    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
