#!/usr/bin/env python3
"""
Prueba con datos de lo que HU-07.1 (tramo 6) pone en la base: el modelo del no
reportado y de los parámetros, con sus reglas por rol.

Origen: openspec/specs/no-reportados/spec.md, sección «Datos» (tablas
`parametro` y `no_reportado`) y requisitos «Parámetro vigente» (el disparador
que crea los dos parámetros de toda organización nueva, con la fecha de hoy de
la organización; HU-07.CA-13, RF-14, D-81), «Un no reportado por asignación y
día» (HU-07.CA-6, RF-10) y «El no reportado se conserva» (HU-07.CA-14, RF-13);
y openspec/specs/acceso/spec.md, requisito «Reglas por rol en la base», las dos
filas que faltaban: `parametro` («los de su organización, si es dirección») y
`no_reportado` («los de las asignaciones que supervisa **quien tiene el rol
supervisor** · todos los de su organización si es dirección», y **el consultor no
los ve, tampoco los suyos**, D-62).

Con estas dos tablas llegan los dos escenarios que hasta hoy no tenían caso:
**«el consultor y el reporte»** y la parte de `parametro` del escenario **«un
consultor y los datos de sus compañeros»**; y la parte de no reportados de los
escenarios «un supervisor frente a los supervisados de otro», «la dirección ve
su organización» y «supervisor con asignación propia», que antes solo se podían
comprobar sobre avisos y asignaciones.

**Nada queda escrito en la base.** Cada caso corre dentro de una transacción
que crea los datos, consulta o intenta cambiar, y se deshace — el mismo
criterio de tests/base/prueba-usuario-rol.py, y por la misma razón: un no
reportado no se puede quitar por diseño, así que si se dejara escrito no habría
manera de limpiarlo sin rodear el control que esta prueba comprueba. Lo único
que se crea de verdad son las cuentas del servicio de autenticación —la base
exige que el correo del usuario sea el de su cuenta—, y se quitan al terminar.

**Las celdas de «Cambia: nadie» exigen el mensaje `permission denied`, no
cualquier error.** Es el hallazgo 4 del ticket de deuda del tramo 5: un rechazo
cualquiera no distingue «lo rechazó el privilegio» de «lo rechazó otra cosa», y
una celda que acepta cualquier error pasa igual con los privilegios abiertos.
Aquí las nueve celdas de cada tabla nueva se generan de una lista literal y
exigen ese mensaje, así que no heredan el defecto. **Esto no se adelanta a
D-108:** la ampliación de las 45 celdas de las cinco tablas de los tramos 2 a 4
sigue siendo de HU-02.4 (tramo 7) y va después de corregir ese hallazgo; lo que
esta prueba trae son las celdas de sus propias tablas, que la Definition of
Done de Migración/DB pide en el mismo ticket que las crea.

Lo que NO prueba, y por qué:
  - **La regla de clasificación** (quién entra al vencer el margen, los minutos
    de retraso, el día laborable, la vigencia) es HU-07.2, y el **parámetro
    vigente** como cálculo —el valor cuya `vigente_desde` es la más reciente que
    no pasa de hoy— también. Aquí se prueba el modelo que esa regla necesita: el
    disparador que crea los dos parámetros de arranque, las restricciones de las
    dos tablas y quién ve qué. HU-07.2 se construyó el 30/11/2026 en
    `lib/no-reportado/regla.ts`, con sus casos en
    `tests/unit/no-reportado.test.ts`: lo de aquí sigue siendo lo de aquí.
  - **`minutos_retraso` no lleva CHECK:** la especificación no lo pide y quien
    lo calcula es HU-07.2. Queda declarado, no olvidado.
  - La **ejecución recurrente** y su credencial son HU-07.3. De la credencial
    del sistema se prueba aquí solo lo que esta tabla afirma: que marca el
    notificado y que no puede quitar ni alterar la fila.

Uso:  python3 tests/base/prueba-no-reportado.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql, psql_ok  # noqa: E402
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# Dos zonas de los extremos del mundo: una por delante del servidor (UTC) y
# otra por detrás. A cualquier hora, AL MENOS UNA de las dos está en una fecha
# distinta de la del servidor, y es la que discrimina si el disparador toma la
# fecha de la organización o la del servidor. Ninguna sola bastaría: cada una
# coincide con el servidor parte del día.
#
# CORREGIDO EN LA RONDA 1 DEL TRAMO 6 (hallazgo 7 de la corrida 1, 6 de la
# corrida 2): este comentario decía «exactamente una», y es falso. Medido sobre
# los 1.440 minutos del día: en 1.380 difiere exactamente una, y entre las
# 10:00 y las 10:59 UTC difieren LAS DOS —Kiritimati (UTC+14) ya está en el día
# siguiente y Niue (UTC-11) todavía en el anterior—. Lo que el caso necesita es
# «al menos una», que sí es cierto los 1.440 minutos; «exactamente una» afirmaba
# más de lo que hace falta, y de lo que es verdad.
ADELANTE = "Pacific/Kiritimati"  # UTC+14
ATRAS = "Pacific/Niue"           # UTC-11

# Las dos organizaciones de los datos de arranque (H-3), para el único caso que
# mira el dato real y no el escenario de la transacción.
ALFA = "11111111-1111-4111-8111-111111111111"
BETA = "22222222-2222-4222-8222-222222222222"

# Lo que toda organización tiene desde su creación (sección «Datos»).
ARRANQUE = (("margen_minutos", 60), ("intervalo_minutos", 5))

# Quién es quién. «supcons» es el supervisor que además es consultor de una
# asignación propia: sobre él se comprueba que el consultor no ve ni los suyos.
PERSONAS = ("cons1", "cons2", "sup1", "sup2", "dir1", "supcons", "otra_org", "otra_org_2", "dir2")
ROLES = {
    "cons1": ["consultor"], "cons2": ["consultor"],
    "sup1": ["supervisor"], "sup2": ["supervisor"],
    "dir1": ["direccion"], "dir2": ["direccion"],
    "supcons": ["supervisor", "consultor"],
    "otra_org": ["consultor"], "otra_org_2": ["supervisor"],
}
EN_B = ("otra_org", "otra_org_2", "dir2")
# nombre: (consultor, supervisor, cliente)
ASIGNACIONES = {
    "a1": ("cons1", "sup1", "c1"),
    "a2": ("cons2", "sup2", "c2"),      # de otro supervisor de la misma organización
    "a3": ("supcons", "sup1", "c3"),    # la asignación propia del supervisor
    "a4": ("cons2", "supcons", "c4"),   # la que supcons sí supervisa
    "ab": ("otra_org", "otra_org_2", "cb"),
}
# Las tres operaciones y los tres roles de las celdas de «Cambia: nadie». La
# lista es literal, copiada del requisito, y no se deriva de los casos.
OPERACIONES = ("insertar", "editar", "quitar")
ROLES_DE_PERSONA = ("cons1", "sup1", "dir1")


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


class Escenario:
    """Los datos de prueba y la forma de consultarlos como cada persona.

    El escenario no existe en la base: es el texto SQL que lo crea, y que cada
    caso vuelve a correr dentro de su propia transacción, que se deshace.
    """

    def __init__(self):
        self.org = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
        self.cliente = {n: str(uuid.uuid4()) for n in ("c1", "c2", "c3", "c4", "cb")}
        self.asignacion = {n: str(uuid.uuid4()) for n in ASIGNACIONES}
        self.no_reportado = {n: str(uuid.uuid4()) for n in ASIGNACIONES}
        self.gente = {}
        self.claims = {}

    # ---- preparación (lo único que se escribe de verdad: las cuentas) ----

    def crear_cuentas(self) -> None:
        for quien in PERSONAS:
            ident, correo, clave = crear_cuenta()
            self.gente[quien] = {"id": ident, "correo": correo, "clave": clave}
        for quien, datos in self.gente.items():
            self.claims[quien] = contenido(entrar(datos["correo"], datos["clave"]))

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])

    def de(self, quien: str) -> str:
        return "b" if quien in EN_B else "a"

    # ---- el escenario, como SQL ----

    def setup(self, con_aviso: str = "") -> str:
        """El escenario completo. `con_aviso` registra además el aviso de hoy de esa asignación."""
        lineas = [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{self.org['a']}', 'Organización A {self.org['a']}', 'America/Panama'), "
            f"('{self.org['b']}', 'Organización B {self.org['b']}', 'America/Lima');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(f"('{d['id']}', '{self.org[self.de(q)]}', '{q}', '{d['correo']}', '+507 6000-0000')"
                        for q, d in self.gente.items()) + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            + ", ".join(f"('{self.gente[q]['id']}', '{self.org[self.de(q)]}', '{rol}')"
                        for q, lista in ROLES.items() for rol in lista) + ";",
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{self.cliente['c1']}', '{self.org['a']}', 'Cliente c1', 'America/Panama'), "
            f"('{self.cliente['c2']}', '{self.org['a']}', 'Cliente c2', 'America/Panama'), "
            f"('{self.cliente['c3']}', '{self.org['a']}', 'Cliente c3', 'America/Panama'), "
            f"('{self.cliente['c4']}', '{self.org['a']}', 'Cliente c4', 'America/Panama'), "
            f"('{self.cliente['cb']}', '{self.org['b']}', 'Cliente cb', 'America/Lima');",
        ]
        asignaciones = []
        for nombre, (consultor, supervisor, cliente) in ASIGNACIONES.items():
            org = self.org[self.de(consultor)]
            asignaciones.append(
                f"('{self.asignacion[nombre]}', '{org}', '{self.gente[consultor]['id']}', "
                f"'{self.gente[supervisor]['id']}', '{self.cliente[cliente]}', current_date - 30, null, "
                "'08:00', '17:00')")
        lineas.append("insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
                      "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
                      + ", ".join(asignaciones) + ";")
        # Un no reportado por asignación, con el día de hoy. Los minutos y el
        # instante los pondrá HU-07.2; aquí son el dato que el modelo guarda.
        for nombre in ASIGNACIONES:
            lineas.append(
                "insert into public.no_reportado (id, organizacion_id, asignacion_id, fecha, "
                "detectado_en, minutos_retraso) select '%s', organizacion_id, id, current_date, "
                "now(), 65 from public.asignacion where id = '%s';"
                % (self.no_reportado[nombre], self.asignacion[nombre]))
        if con_aviso:
            lineas.append(
                "insert into public.aviso_inicio (id, organizacion_id, asignacion_id, fecha, recibido_en) "
                "select gen_random_uuid(), organizacion_id, id, current_date, now() "
                "from public.asignacion where id = '%s';" % self.asignacion[con_aviso])
        return "\n".join(lineas)

    # ---- consultar y cambiar ----

    def como(self, quien: str) -> str:
        """Ponerse en la piel de una persona: su rol de la base y lo que dice su pase."""
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(self.claims[quien])}';\n")

    def piel(self, quien) -> str:
        """`quien` es una persona, 'anon', 'service_role', o None para el rol de las migraciones."""
        if quien is None:
            return ""
        if quien in ("anon", "service_role"):
            return f"set local role {quien};\n"
        return self.como(quien)

    def leer(self, quien, consultas: list, **kw) -> list:
        """Corre varias consultas de una línea como `quien`, en una transacción que se deshace."""
        sql = f"begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n" + "\n".join(consultas) + "\nrollback;\n"
        r = psql(sql)
        if r.returncode != 0:
            return [f"error: {primera(r.stderr)}"] * len(consultas)
        lineas = r.stdout.splitlines()
        if len(lineas) != len(consultas):
            return [f"salida inesperada ({len(lineas)} líneas para {len(consultas)} consultas)"] * len(consultas)
        return lineas

    def intentar(self, sentencias: str, quien=None, **kw):
        """Intenta un cambio como `quien` (None = el rol de las migraciones, dueño de la tabla)."""
        return psql(f"begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{sentencias}\nrollback;\n")

    def rechaza(self, sentencias: str, quien=None, motivo: str = "", **kw):
        """¿La base dio error, y por el motivo que el caso quiere probar?

        `motivo` es un trozo del mensaje del motor —el nombre de la
        restricción, normalmente—. Sin él, un rechazo CUALQUIERA cuenta como
        bueno, y entonces el caso puede pasar por la razón equivocada: es el
        hallazgo 4 del tramo 5, que en este fichero seguía abierto.

        **Lo que NO es la razón, medido.** Al corregir el hallazgo B10 escribí
        que los casos de parámetros podían estar pasando por la UNIQUE en vez
        de por su restricción, porque siembran `vigente_desde` con
        `current_date` —la fecha del SERVIDOR— mientras el disparador la pone
        con el «hoy» de la ORGANIZACIÓN, y el escenario tiene una zona UTC+14.
        Es falso, y lo midió el propio motor: insertada una fila que viola a
        la vez la restricción de valor y la UNIQUE, PostgreSQL 17.6 reporta la
        restricción (comprobado el 30/11/2026 en la base local). La
        restricción se evalúa al formar la fila; el índice, después. Así que
        esos casos no estaban pasando por la razón equivocada.

        El motivo se pone igual, y por la razón de siempre: una afirmación que
        el caso hace —«lo rechaza ESTA restricción»— tiene que ser la que se
        comprueba, no una que se deduzca del orden en que el motor evalúa.
        """
        r = self.intentar(sentencias, quien, **kw)
        if r.returncode == 0:
            return False, "la base aceptó la orden"
        detalle = primera(r.stderr)
        if motivo and motivo not in detalle:
            return False, f"rechazado, pero NO por «{motivo}»: {detalle}"
        return True, detalle

    def rechaza_por_privilegio(self, sentencias: str, quien: str, **kw):
        """Como rechaza(), pero EXIGE «permission denied»: que lo corte el privilegio.

        Un rechazo cualquiera no sirve: las órdenes de editar y quitar las
        cortaría también un disparador, así que aceptar cualquier error dejaría
        pasar la celda con el privilegio abierto (hallazgo 4 del tramo 5).
        """
        ok, detalle = self.rechaza(sentencias, quien, **kw)
        if not ok:
            return False, detalle
        if "permission denied" not in detalle:
            return False, f"rechazado, pero NO por el privilegio: {detalle}"
        return True, detalle


def primera(texto: str) -> str:
    return texto.strip().splitlines()[0] if texto.strip() else "(sin mensaje)"


def lista(ids: str) -> list:
    return sorted(x for x in ids.split(",") if x and x != "(ninguno)")


def sin_sesion(leido: str) -> bool:
    """Sin sesión no se ve nada: o la lista viene vacía, o el privilegio lo corta."""
    return leido in ("(ninguno)", "0") or "permission denied" in leido


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    p = Prueba("prueba-no-reportado")
    e = Escenario()
    g = e.gente

    # ------------------------------------------------------------------
    # 0. Que las dos tablas estén. Si no, 0 casos y se dice por qué.
    # ------------------------------------------------------------------
    faltan = [t for t in ("parametro", "no_reportado")
              if psql_ok(f"select count(*) from information_schema.tables "
                         f"where table_schema = 'public' and table_name = '{t}';").strip() != "1"]
    if faltan:
        print(f"prueba-no-reportado: 0 casos corridos. Faltan en la base las tablas: {', '.join(faltan)}. "
              "Las crea la migración de HU-07.1; corre `supabase db reset` después de aplicarla.")
        return 1

    e.crear_cuentas()
    try:
        r = e.intentar("select 1;")
        if r.returncode != 0:
            print(f"✗ preparación: el escenario no se pudo crear: {primera(r.stderr)}")
            print("prueba-no-reportado: 0 casos corridos; las tablas o sus reglas no están como se espera.")
            return 1

        # ==================================================================
        # 1. `parametro`: el disparador de la organización y las restricciones
        # ==================================================================
        # Toda organización tiene desde su creación un margen de 60 y un
        # intervalo de 5, puestos por un disparador: así no depende de que la
        # carga se acuerde de crearlos (sección «Datos»).
        leido = e.leer(None, ["select coalesce(string_agg(clave || '=' || valor, ',' order by clave), "
                              f"'(ninguno)') from public.parametro where organizacion_id = '{e.org['a']}';"])
        p.caso("P1 al crear una organización nacen sus dos parámetros de arranque",
               leido[0] == "intervalo_minutos=5,margen_minutos=60", leido[0])

        # La fecha de vigencia es la de HOY DE LA ORGANIZACIÓN, no la del
        # servidor, que corre en UTC. A cualquier hora, al menos una de las dos
        # zonas de los extremos está en otra fecha que el servidor: las dos
        # juntas fijan de quién es la fecha, y ninguna sola lo haría.
        # Ya no se lee ninguna fecha por adelantado: lo hacía un `hoy` que
        # quedaba vivo para compararlo después, y era la carrera que P2 y P6
        # arrastraban. Ninguna fecha de este fichero sale de una transacción
        # distinta de la que escribe o lee la fila.
        #
        # EL ESPERADO SE CALCULA DENTRO DE LA MISMA TRANSACCIÓN QUE EL INSERT, y
        # de `now()`, que es el instante en que esa transacción empezó — el mismo
        # que lee el disparador. Calcularlo antes, en otra transacción, dejaba
        # una carrera: si el día cambiaba en esa zona entre las dos llamadas, el
        # caso se ponía rojo con el código correcto. Hallazgo 7 de la corrida 1 y
        # 6 de la corrida 2 de la ronda 1 del tramo 6; es el control F4 aplicado
        # a la prueba y no solo al código que prueba.
        for etiqueta, zona in (("adelante", ADELANTE), ("atras", ATRAS)):
            una = str(uuid.uuid4())
            leido = psql(f"begin;\ninsert into public.organizacion (id, nombre, zona_horaria) values "
                         f"('{una}', 'Organización {etiqueta} {una}', '{zona}');\n"
                         f"select coalesce(min(vigente_desde)::text, '(ninguno)'), "
                         f"coalesce(max(vigente_desde)::text, '(ninguno)'), "
                         f"(now() at time zone '{zona}')::date::text, current_date::text "
                         f"from public.parametro where organizacion_id = '{una}';\nrollback;\n")
            if leido.returncode != 0:
                p.caso(f"P2.{etiqueta} vigente_desde es la fecha de hoy de la organización ({zona})",
                       False, f"error: {primera(leido.stderr)}")
                continue
            campos = leido.stdout.strip().split("\t")
            menor, mayor, de_la_zona, del_servidor = campos
            p.caso(f"P2.{etiqueta} vigente_desde es la fecha de hoy de la organización ({zona}), "
                   f"no la del servidor ({del_servidor})",
                   menor == de_la_zona and mayor == de_la_zona,
                   f"esperado {de_la_zona}/{de_la_zona} (de la misma transacción), encontrado {menor}/{mayor}")

        # El mismo disparador, sobre el dato real de los datos de arranque.
        leido = psql_ok("select coalesce(string_agg(organizacion_id::text || ':' || clave || '=' || valor, "
                        "',' order by organizacion_id, clave), '(ninguno)') from public.parametro "
                        f"where organizacion_id in ('{ALFA}', '{BETA}');").strip()
        esperado = ",".join(f"{o}:{c}={v}" for o in (ALFA, BETA) for c, v in sorted(ARRANQUE))
        p.caso("P3 las dos organizaciones de los datos de arranque tienen sus dos parámetros",
               leido == esperado, leido)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_horas', 2, current_date);",
                                motivo="parametro_clave_check")
        p.caso("N1 una clave distinta de las dos del sistema se rechaza", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_minutos', 0, current_date + 1);",
                                motivo="parametro_margen_check")
        p.caso("N2 un margen de 0 minutos se rechaza (tiene que ser mayor que 0)", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'intervalo_minutos', 7, current_date + 1);",
                                motivo="parametro_intervalo_check")
        p.caso("N3 un intervalo de 7 minutos se rechaza (tiene que ser múltiplo de 5)", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'intervalo_minutos', 0, current_date + 1);",
                                motivo="parametro_intervalo_check")
        p.caso("N4 un intervalo de 0 minutos se rechaza (tiene que ser de 5 o más)", ok, detalle)

        # El control de N3 y N4: el CHECK no rechaza TODO intervalo.
        r = e.intentar("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                       f"values ('{e.org['a']}', 'intervalo_minutos', 10, current_date + 1);")
        p.caso("P4 control de N3 y N4: un intervalo de 10 minutos se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        # LA FECHA DE LA ORGANIZACIÓN, NO LA DEL SERVIDOR.
        #
        # El parámetro con el que este caso quiere chocar lo sembró el disparador
        # `crear_parametros_de_organizacion`, que pone
        # `vigente_desde = (now() AT TIME ZONE NEW.zona_horaria)::date` — el «hoy»
        # de la organización. Con `current_date` (la fecha del SERVIDOR, en UTC)
        # las dos fechas coinciden solo parte del día: desde la medianoche UTC y
        # hasta que la organización cruza la suya, el insert lleva el día
        # siguiente, NO choca con la UNIQUE y el caso se pone rojo sin que haya
        # ningún defecto. La CI corre en UTC, así que cualquier verificación
        # entre las 00:00 y las 05:00 UTC lo veía rojo.
        #
        # La zona se LEE de la fila de la organización en vez de escribirla a
        # mano: así el caso vale para cualquier zona que tenga el escenario, y no
        # hay una segunda copia del dato que se desactualice.
        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                "select o.id, 'margen_minutos', 30, "
                                "(now() at time zone o.zona_horaria)::date "
                                f"from public.organizacion o where o.id = '{e.org['a']}';",
                                motivo="parametro_organizacion_id_clave_vigente_desde_key")
        p.caso("N5 la misma organización, clave y fecha de vigencia dos veces se rechaza", ok, detalle)

        # El control de N5: lo que la UNIQUE corta es la fecha repetida, no el
        # cambio de valor. Un margen que rige mañana sí se puede guardar.
        r = e.intentar("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                       f"values ('{e.org['a']}', 'margen_minutos', 30, current_date + 1);")
        p.caso("P5 control de N5: la misma clave con otra fecha de vigencia se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{uuid.uuid4()}', 'margen_minutos', 60, current_date);",
                                motivo="parametro_organizacion_fkey")
        p.caso("N6 un parámetro de una organización que no existe se rechaza", ok, detalle)

        # 'infinity' es un valor del tipo `date`, no un día del calendario: con
        # él, la regla del parámetro vigente —«la vigente_desde más reciente que
        # no pasa de hoy»— no compara nada real. Control F4: el tipo no deja
        # construir el valor imposible. Hallazgo 8 de la corrida 1 de la ronda 1
        # del tramo 6.
        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_minutos', 45, 'infinity');")
        p.caso("N6b una fecha de vigencia infinita se rechaza (no es un día del calendario)", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_minutos', 45, '-infinity');")
        p.caso("N6c una fecha de vigencia infinita hacia atrás también se rechaza", ok, detalle)

        # ==================================================================
        # 2. `no_reportado`: lo que el modelo guarda y lo que no acepta
        # ==================================================================
        # El esperado se compara DENTRO de la misma transacción que escribió la
        # fila: el escenario la inserta con `current_date`, y comparar contra un
        # `current_date` leído en otra transacción es la misma carrera de
        # medianoche que se corrigió en P2 noventa líneas más arriba. Quedó
        # abierta aquí, en el mismo fichero, y la cazó la revisión interna del
        # paso 7 (29/11/2026): la corrección de P2 se había declarado completa
        # cuando cubría una de las dos. Ahora la fila dice si su fecha es la de
        # hoy, y no qué fecha es, así que no hay nada que se pueda quedar viejo.
        leido = e.leer(None, ["select case when fecha = current_date then 'hoy' "
                              "else 'otra fecha: ' || fecha::text end || '/' || minutos_retraso || '/' || "
                              "case when notificado_en is null then 'sin notificar' else 'notificado' end "
                              f"from public.no_reportado where id = '{e.no_reportado['a1']}';"])
        p.caso("P6 el no reportado queda con la fecha de hoy, sus minutos y sin notificar",
               leido[0] == "hoy/65/sin notificar", leido[0])

        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date, now(), 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("N7 un segundo no reportado de la misma asignación y día se rechaza", ok, detalle)

        r = e.intentar(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date - 1, now(), 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("P7 control de N7: la misma asignación en otro día se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) values ('{e.org['b']}', '{e.asignacion['a1']}', current_date - 2, now(), 70);")
        p.caso("N8 un no reportado cuya asignación es de otra organización se rechaza "
               "(la llave foránea es compuesta)", ok, detalle)

        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date - 3, null, 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("N9 un no reportado sin detectado_en se rechaza", ok, detalle)

        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date - 4, now(), null "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("N10 un no reportado sin minutos_retraso se rechaza", ok, detalle)

        # Los infinitos del tipo, en las tres columnas de fecha e instante. Con
        # un `detectado_en` infinito el límite de 24 horas del requisito «Correo
        # agrupado al supervisor» (HU-07.4) no se puede
        # calcular y la fila no cae en ninguna clasificación temporal; con un
        # `notificado_en` infinito la marca diría que el correo se aceptó en un
        # instante que no existe. Control F4 (el tipo no construye el valor
        # imposible) y hallazgo 8 de la corrida 1 de la ronda 1 del tramo 6.
        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, 'infinity', now(), 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("N10b un no reportado con la fecha infinita se rechaza", ok, detalle)

        ok, detalle = e.rechaza(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date - 5, 'infinity', 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("N10c un no reportado con el instante de detección infinito se rechaza", ok, detalle)

        # Como dueño de la tabla, no como la credencial del sistema: desde D-129
        # esa credencial no tiene UPDATE, así que con ella este caso pasaría por
        # el privilegio y no por el CHECK que quiere probar.
        ok, detalle = e.rechaza(f"update public.no_reportado set notificado_en = 'infinity' "
                                f"where id = '{e.no_reportado['a1']}';", None,
                                motivo="no_reportado_notificado_en_finito_check")
        p.caso("N10d marcar el notificado con un instante infinito se rechaza por su CHECK, aunque "
               "sea el dueño de la tabla y aunque ese sea el único cambio que el disparador acepta",
               ok, detalle)

        # El control de N10b y N10c: lo que esos dos CHECK cortan es el infinito,
        # no todo valor. Sin esto, un CHECK escrito al revés —que rechazara
        # todo— pasaría los dos negativos.
        #
        # OJO, Y LO CAZÓ LA REVISIÓN INTERNA DEL PASO 7: este caso NO controla
        # N10d. Inserta sin `notificado_en`, o sea nulo, así que un CHECK mutado
        # a «solo nulo» pasaría N10d y pasaría esto también. El control de ese
        # tercer CHECK es **P8**, que marca con `now()` y exige que la fila
        # quede escrita. Declararlo como control de los tres era una pareja
        # equivocada para uno de ellos.
        r = e.intentar(
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
            f"minutos_retraso) select organizacion_id, id, current_date - 6, now(), 70 "
            f"from public.asignacion where id = '{e.asignacion['a1']}';")
        p.caso("P6b control de N10b y N10c: con una fecha y un instante reales se acepta "
               "(el control de N10d es P8, que sí escribe la marca)",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        # ==================================================================
        # 3. El no reportado se conserva (requisito «El no reportado se conserva»)
        # ==================================================================
        # Primero el único cambio que SÍ se acepta: es el control de los nueve
        # negativos que siguen. Sin él, un disparador que rechazara todo los
        # pasaría todos.
        # NO BASTA QUE NO DÉ ERROR: la marca tiene que QUEDAR ESCRITA, y en una
        # sola fila. Este caso comprobaba solo el código de salida, y así un
        # disparador mutado que devolviera NULL en la rama permitida cancelaba el
        # cambio en silencio —un disparador BEFORE que devuelve NULL salta la
        # fila— y P8 seguía verde: «un cero sin su control» en una prueba propia,
        # justo la familia que este proyecto persigue. Hallazgo 4 de la corrida 1
        # de la ronda 1 del tramo 6. El RETURNING cuenta las filas que el motor
        # de verdad cambió: con el mutante son 0 y el caso se pone rojo.
        # DESDE D-129 (01/12/2026) ESTOS CASOS SE CORREN COMO DUEÑO DE LA TABLA.
        # Antes los corría la credencial del sistema, con su `UPDATE` directo.
        # Esa credencial ya no tiene ningún privilegio sobre la tabla —marca por
        # `marcar_no_reportado_notificado`, casos P18 a N33 de abajo—, así que
        # corridos con ella pasarían TODOS por el privilegio y ninguno probaría
        # el disparador. El dueño es la identidad más fuerte que existe aquí: si
        # el disparador lo detiene a él, detiene a la operación, que corre con
        # sus privilegios.
        marcado = psql(f"begin;\n{e.setup()}\n"
                       f"with marcadas as (update public.no_reportado set notificado_en = now() "
                       f"where id = '{e.no_reportado['a1']}' returning notificado_en)\n"
                       f"select count(*)::text || '/' || count(notificado_en)::text from marcadas;\n"
                       f"rollback;\n")
        visto = marcado.stdout.strip() if marcado.returncode == 0 else f"error: {primera(marcado.stderr)}"
        p.caso("P8 el disparador acepta pasar notificado_en de nulo a un instante, Y la marca queda "
               "escrita en una sola fila (filas cambiadas / con marca)",
               visto == "1/1", visto)

        ok, detalle = e.rechaza(f"delete from public.no_reportado where id = '{e.no_reportado['a1']}';")
        p.caso("N11 el dueño de la tabla intenta quitarlo: el disparador lo rechaza",
               ok and "no se quita" in detalle, detalle)

        ok, detalle = e.rechaza(f"delete from public.no_reportado where id = '{e.no_reportado['a1']}';",
                                "service_role")
        p.caso("N12 la credencial del sistema intenta quitarlo: la base lo rechaza "
               "(aquí por privilegio: no tiene DELETE)",
               ok and "permission denied" in detalle, detalle)

        for etiqueta, columna, valor in (
                ("N13", "minutos_retraso", "999"),
                ("N14", "detectado_en", "now() - interval '1 day'"),
                ("N15", "fecha", "current_date - 1"),
                ("N16", "asignacion_id", f"'{e.asignacion['a2']}'")):
            ok, detalle = e.rechaza(f"update public.no_reportado set {columna} = {valor} "
                                    f"where id = '{e.no_reportado['a1']}';", None)
            p.caso(f"{etiqueta} cambiar {columna} se rechaza: solo cambia notificado_en",
                   ok and "no cambia" in detalle, detalle)

        ok, detalle = e.rechaza(f"update public.no_reportado set notificado_en = now() "
                                f"where id = '{e.no_reportado['a1']}';\n"
                                f"update public.no_reportado set notificado_en = now() + interval '1 hour' "
                                f"where id = '{e.no_reportado['a1']}';", None)
        p.caso("N17 cambiar un notificado_en que ya tiene valor se rechaza: la marca se pone una vez",
               ok and "una sola vez" in detalle, detalle)

        ok, detalle = e.rechaza(f"update public.no_reportado set notificado_en = now() "
                                f"where id = '{e.no_reportado['a1']}';\n"
                                f"update public.no_reportado set notificado_en = null "
                                f"where id = '{e.no_reportado['a1']}';", None)
        p.caso("N18 devolver notificado_en a nulo se rechaza", ok, detalle)

        # ==================================================================
        # 3b. La marca, por su operación (D-129)
        # ==================================================================
        # La credencial del sistema ya no toca la tabla: escribe por
        # `registrar_no_reportado`, lee por `movimientos_de_la_organizacion` y
        # marca por `marcar_no_reportado_notificado`. Hallazgos 2 y 3 de la
        # corrida 1 y 1 de la corrida 2, ronda 1 del tramo 8.
        nr_a1, org_a, org_b = e.no_reportado["a1"], e.org["a"], e.org["b"]
        marca = (f"select public.marcar_no_reportado_notificado('{org_a}', '{nr_a1}', now());")
        estado_de_a1 = ("reset role;\nselect coalesce(notificado_en::text, 'nulo') "
                        f"from public.no_reportado where id = '{nr_a1}';")

        r = psql(f"begin;\n{e.setup()}\nset local role service_role;\n{marca}\n"
                 f"reset role;\nselect (notificado_en is not null)::text from public.no_reportado "
                 f"where id = '{nr_a1}';\nrollback;\n")
        visto = r.stdout.strip().replace("\n", "|") if r.returncode == 0 else f"error: {primera(r.stderr)}"
        p.caso("P18 la credencial del sistema marca por la operación: responde «marcado» Y la marca "
               "queda escrita (respuesta|con marca)", visto == "marcado|true", visto)

        # La segunda vez no cambia nada: es el reintento de D-82. Se compara el
        # valor de la marca DESPUÉS de las dos llamadas con el de la primera.
        r = psql(f"begin;\n{e.setup()}\nset local role service_role;\n{marca}\n"
                 "reset role;\ncreate temp table primera_marca on commit drop as "
                 f"select notificado_en from public.no_reportado where id = '{nr_a1}';\n"
                 f"set local role service_role;\n"
                 f"select public.marcar_no_reportado_notificado('{org_a}', '{nr_a1}', "
                 f"now() + interval '1 hour');\n"
                 "reset role;\nselect (n.notificado_en = m.notificado_en)::text "
                 f"from public.no_reportado n, primera_marca m where n.id = '{nr_a1}';\nrollback;\n")
        visto = r.stdout.strip().replace("\n", "|") if r.returncode == 0 else f"error: {primera(r.stderr)}"
        p.caso("P19 marcar otra vez responde «ya-estaba» y no cambia la marca (1.ª|2.ª|igual)",
               visto == "marcado|ya-estaba|true", visto)

        # La organización es parámetro explícito (D-125): un no reportado de A
        # no se marca diciendo que es de B. Y la fila queda sin marca.
        r = psql(f"begin;\n{e.setup()}\nset local role service_role;\n"
                 f"select public.marcar_no_reportado_notificado('{org_b}', '{nr_a1}', now());\n"
                 "rollback;\n")
        ok = r.returncode != 0 and "no existe en esa organización" in r.stderr
        sigue = e.leer(None, [estado_de_a1.split("\n", 1)[1]])
        p.caso("N28 marcar un no reportado nombrando otra organización se detiene, con mensaje propio "
               "que no repite el identificador, y la fila sigue sin marca",
               ok and nr_a1 not in r.stderr and sigue[0] == "nulo",
               f"{primera(r.stderr) if r.returncode else 'NO se detuvo'} · marca: {sigue[0]}")

        r = psql(f"begin;\n{e.setup()}\nset local role service_role;\n"
                 f"select public.marcar_no_reportado_notificado('{org_a}', '{nr_a1}', 'infinity');\n"
                 "rollback;\n")
        p.caso("N29 marcar con un instante infinito se detiene con mensaje propio",
               r.returncode != 0 and "instante real" in r.stderr,
               primera(r.stderr) if r.returncode else "NO se detuvo")

        # Y la credencial del sistema ya no toca la tabla por su cuenta. Con
        # `rechaza_por_privilegio`: un rechazo cualquiera no sirve, porque el
        # UPDATE de una columna que no sea la marca lo cortaría el disparador.
        for etiqueta, orden in (
                ("N30", f"select count(*) from public.no_reportado;"),
                ("N31", "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
                        f"minutos_retraso) values ('{org_a}', '{e.asignacion['a2']}', current_date - 3, now(), 70);"),
                ("N32", f"update public.no_reportado set notificado_en = now() where id = '{nr_a1}';")):
            ok, detalle = e.rechaza_por_privilegio(orden, "service_role")
            p.caso(f"{etiqueta} la credencial del sistema no puede «{orden.split()[0]}» directo en "
                   "no_reportado: lo corta el privilegio (D-129)", ok, detalle)

        ok, detalle = e.rechaza_por_privilegio(marca, "sup1")
        p.caso("N33 una persona con sesión no puede marcar: la operación es solo de la credencial "
               "del sistema", ok, detalle)

        ok, detalle = e.rechaza("truncate public.no_reportado;")
        p.caso("N19 vaciar la tabla se rechaza: TRUNCATE no dispara el control por fila, "
               "y por eso hay uno de sentencia", ok and "no se quita" in detalle, detalle)

        # El aviso posterior no toca la fila (escenario «aviso posterior»): el
        # no reportado es el registro de que, al vencer el margen, nadie avisó.
        leido = e.leer(None, [f"select asignacion_id::text = '{e.asignacion['a1']}' and fecha = current_date "
                              f"and minutos_retraso = 65 from public.no_reportado "
                              f"where id = '{e.no_reportado['a1']}';"], con_aviso="a1")
        p.caso("P9 el aviso posterior no cambia la asignación, la fecha ni los minutos del no reportado",
               leido[0] == "t", leido[0])

        # ==================================================================
        # 4. Reglas por rol: quién ve qué (requisito «Reglas por rol en la base»)
        # ==================================================================
        cuantos_parametros = ("select count(*) from public.parametro "
                              f"where organizacion_id = '{e.org['a']}';")
        los_parametros = ("select coalesce(string_agg(organizacion_id::text, ',' order by clave), "
                          "'(ninguno)') from public.parametro;")

        # `parametro`: «los de su organización, si es dirección». Para el
        # consultor, ninguno — es la parte de `parametro` del escenario «un
        # consultor y los datos de sus compañeros».
        leido = e.leer("cons1", [cuantos_parametros])
        p.caso("N20 el consultor no ve ningún parámetro de su organización", leido[0] == "0", leido[0])

        leido = e.leer("dir1", [cuantos_parametros])
        p.caso("P10 control de N20: la dirección ve los dos parámetros de su organización",
               leido[0] == "2", leido[0])

        leido = e.leer("sup1", [cuantos_parametros])
        p.caso("N21 el supervisor tampoco ve ningún parámetro: la tabla dice «si es dirección»",
               leido[0] == "0", leido[0])

        leido = e.leer("dir2", [cuantos_parametros])
        p.caso("N22 la dirección de la otra organización no ve los parámetros de esta",
               leido[0] == "0", leido[0])

        leido = e.leer("dir2", [f"select count(*) from public.parametro "
                                f"where organizacion_id = '{e.org['b']}';"])
        p.caso("P11 control de N22: esa misma dirección sí ve los de la suya", leido[0] == "2", leido[0])

        leido = e.leer("anon", [los_parametros])
        p.caso("N23 sin sesión no se ve ningún parámetro", sin_sesion(leido[0]), leido[0])

        # `no_reportado`: el escenario que esta tabla estrena.
        mios = ("select coalesce(string_agg(asignacion_id::text, ',' order by asignacion_id), '(ninguno)') "
                "from public.no_reportado;")
        leido = e.leer("cons1", [mios])
        p.caso("N24 «el consultor y el reporte»: el consultor reportado hoy no ve ninguna fila",
               leido[0] == "(ninguno)", leido[0])

        leido = e.leer("sup1", [mios])
        visto = lista(leido[0])
        p.caso("P12 control de N24: el supervisor de esa asignación sí lo ve, y ve solo los que supervisa "
               "(a1 y a3)",
               visto == sorted([e.asignacion["a1"], e.asignacion["a3"]]), leido[0])

        leido = e.leer("sup2", [mios])
        p.caso("P13 «un supervisor frente a los supervisados de otro»: el otro supervisor ve solo a2",
               lista(leido[0]) == [e.asignacion["a2"]], leido[0])

        leido = e.leer("dir1", [mios])
        p.caso("P14 «la dirección ve su organización»: los cuatro de la suya y ninguno de la otra",
               lista(leido[0]) == sorted(e.asignacion[n] for n in ("a1", "a2", "a3", "a4")), leido[0])

        leido = e.leer("supcons", [mios])
        p.caso("P15 «supervisor con asignación propia»: ve el de la asignación que supervisa (a4) "
               "y NO el de la suya como consultor (a3)",
               lista(leido[0]) == [e.asignacion["a4"]], leido[0])

        leido = e.leer("otra_org_2", [f"select count(*) from public.no_reportado "
                                      f"where organizacion_id = '{e.org['a']}';"])
        p.caso("N25 desde la otra organización no se ve ningún no reportado de esta",
               leido[0] == "0", leido[0])

        leido = e.leer("otra_org_2", [mios])
        p.caso("P16 control de N25: ese mismo pase sí ve el de su organización",
               lista(leido[0]) == [e.asignacion["ab"]], leido[0])

        leido = e.leer("anon", [mios])
        p.caso("N26 sin sesión no se ve ningún no reportado", sin_sesion(leido[0]), leido[0])

        # EL ROL SE EXIGE, NO SE DEDUCE DEL VÍNCULO.
        #
        # El candado de HU-02.1 solo impide quitar el rol supervisor MIENTRAS la
        # asignación no haya terminado; al terminar se puede quitar, y el vínculo
        # histórico `supervisor_id` queda. Sin `tengo_rol('supervisor')` en la
        # regla, quien quedara solo con rol consultor seguiría viendo los no
        # reportados de esas asignaciones, contra D-62. Y la regla de
        # `asignacion` no lo rescata: también autoriza por el vínculo, sin pedir
        # rol, así que el EXISTS pasa igual. Hallazgo 1 de la corrida 2 de la
        # ronda 1 del tramo 6; la corrida 1 lo trajo como sospecha que no podía
        # demostrar con los fragmentos entregados.
        #
        # El camino es el realista: terminar sus asignaciones, darle el rol
        # consultor y quitarle el de supervisor. Los pasos van con el rol de las
        # migraciones, antes de ponerse en su piel. Se terminan TODAS las que
        # supervisa (a1 y a3), no solo a1: el candado de HU-02.1 no deja quitar
        # el rol mientras quede una sin terminar, y terminar solo una lo hacía
        # fallar por el candado y no por la regla que este caso mide.
        #
        # Y «terminada» la mide el disparador contra la zona del CLIENTE
        # (`a.fin >= (now() AT TIME ZONE c.zona_horaria)::date`), no contra la
        # del servidor. Con `current_date - 1` el ayer del servidor es el HOY del
        # cliente desde la medianoche UTC, así que la asignación seguía sin
        # terminar, el candado de HU-02.1 cortaba el paso y el caso se ponía rojo
        # por el candado y no por la regla que mide. La fecha se calcula por fila
        # con la zona de su propio cliente: exacta para cada asignación, sin
        # suponer que todas comparten zona.
        def como_ex_supervisor(quitarle_el_rol: bool) -> str:
            pasos = [f"update public.asignacion a "
                     f"set fin = (now() at time zone c.zona_horaria)::date - 1 "
                     f"from public.cliente c "
                     f"where c.id = a.cliente_id and a.supervisor_id = '{g['sup1']['id']}';",
                     "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                     f"('{g['sup1']['id']}', '{e.org['a']}', 'consultor');"]
            if quitarle_el_rol:
                pasos.append("delete from public.usuario_rol "
                             f"where usuario_id = '{g['sup1']['id']}' "
                             f"and organizacion_id = '{e.org['a']}' and rol = 'supervisor';")
            r = psql(f"begin;\n{e.setup()}\n" + "\n".join(pasos)
                     + f"\n{e.como('sup1')}\n{mios}\nrollback;\n")
            return r.stdout.strip() if r.returncode == 0 else f"error: {primera(r.stderr)}"

        visto = como_ex_supervisor(quitarle_el_rol=True)
        p.caso("N26b el antiguo supervisor —asignaciones terminadas y solo rol consultor— no ve "
               "ningún no reportado: el rol se exige, no se deduce del vínculo (D-62)",
               visto == "(ninguno)", visto)

        # El control de N26b: sin quitarle el rol, y con las asignaciones igual
        # de terminadas, SÍ los ve. Sin este caso, N26b pasaría también si lo que
        # lo oculta fuera el fin de la asignación y no la falta del rol.
        visto = como_ex_supervisor(quitarle_el_rol=False)
        p.caso("P16b control de N26b: con las asignaciones terminadas pero el rol supervisor intacto, "
               "los sigue viendo (a1 y a3)",
               lista(visto) == sorted([e.asignacion["a1"], e.asignacion["a3"]]), visto)

        # ==================================================================
        # 5. «Cambia: nadie», y que lo corte el PRIVILEGIO
        # ==================================================================
        # Las nueve celdas de cada tabla nueva: tres operaciones por tres roles,
        # generadas de una lista literal, exigiendo `permission denied`.
        ordenes = {
            ("parametro", "insertar"):
                ("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                 f"values ('{e.org['a']}', 'margen_minutos', 30, current_date + 1);"),
            ("parametro", "editar"):
                f"update public.parametro set valor = 90 where organizacion_id = '{e.org['a']}';",
            ("parametro", "quitar"):
                f"delete from public.parametro where organizacion_id = '{e.org['a']}';",
            ("no_reportado", "insertar"):
                ("insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
                 f"minutos_retraso) values ('{e.org['a']}', '{e.asignacion['a1']}', current_date - 5, "
                 "now(), 70);"),
            ("no_reportado", "editar"):
                (f"update public.no_reportado set minutos_retraso = 1 "
                 f"where id = '{e.no_reportado['a1']}';"),
            ("no_reportado", "quitar"):
                f"delete from public.no_reportado where id = '{e.no_reportado['a1']}';",
        }
        for tabla in ("parametro", "no_reportado"):
            for quien in ROLES_DE_PERSONA:
                for operacion in OPERACIONES:
                    ok, detalle = e.rechaza_por_privilegio(ordenes[(tabla, operacion)], quien)
                    p.caso(f"N27.{tabla}.{quien}.{operacion} «Cambia: nadie»: el privilegio lo corta",
                           ok, detalle)
        # Que estas celdas sean las nueve, y no una muestra: el conjunto sale de
        # las dos listas literales de arriba, no de los casos corridos.
        esperadas = {(t, o) for t in ("parametro", "no_reportado") for o in OPERACIONES}
        p.caso("P17 las órdenes cubren las tres operaciones de las dos tablas",
               set(ordenes) == esperadas,
               f"{len(ordenes)} órdenes · faltan {sorted(esperadas - set(ordenes))}")
    finally:
        e.quitar_cuentas()

    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
