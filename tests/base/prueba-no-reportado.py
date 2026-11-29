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
`no_reportado` («los de las asignaciones que supervisa · todos los de su
organización si es dirección», y **el consultor no los ve, tampoco los suyos**,
D-62).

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
    dos tablas y quién ve qué.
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
# otra por detrás. A cualquier hora, exactamente una de las dos está en una
# fecha distinta de la del servidor, y es la que discrimina si el disparador
# toma la fecha de la organización o la del servidor.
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

    def rechaza(self, sentencias: str, quien=None, **kw):
        """¿La base dio error? Devuelve (sí o no, el mensaje o lo que pasó)."""
        r = self.intentar(sentencias, quien, **kw)
        if r.returncode != 0:
            return True, primera(r.stderr)
        return False, "la base aceptó la orden"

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
        # servidor, que corre en UTC. A cualquier hora, una de las dos zonas de
        # los extremos está en otra fecha que el servidor: las dos juntas fijan
        # de quién es la fecha, y ninguna sola lo haría.
        fechas = psql_ok(f"select (now() at time zone '{ADELANTE}')::date, "
                         f"(now() at time zone '{ATRAS}')::date, current_date;").strip().split("\t")
        hoy = {"adelante": fechas[0], "atras": fechas[1], "servidor": fechas[2]}
        for etiqueta, zona in (("adelante", ADELANTE), ("atras", ATRAS)):
            una = str(uuid.uuid4())
            leido = psql(f"begin;\ninsert into public.organizacion (id, nombre, zona_horaria) values "
                         f"('{una}', 'Organización {etiqueta} {una}', '{zona}');\n"
                         f"select coalesce(min(vigente_desde)::text || '/' || max(vigente_desde)::text, "
                         f"'(ninguno)') from public.parametro where organizacion_id = '{una}';\nrollback;\n")
            visto = leido.stdout.strip() if leido.returncode == 0 else f"error: {primera(leido.stderr)}"
            esperado = f"{hoy[etiqueta]}/{hoy[etiqueta]}"
            p.caso(f"P2.{etiqueta} vigente_desde es la fecha de hoy de la organización ({zona}), "
                   f"no la del servidor ({hoy['servidor']})",
                   visto == esperado, f"esperado {esperado}, encontrado {visto}")

        # El mismo disparador, sobre el dato real de los datos de arranque.
        leido = psql_ok("select coalesce(string_agg(organizacion_id::text || ':' || clave || '=' || valor, "
                        "',' order by organizacion_id, clave), '(ninguno)') from public.parametro "
                        f"where organizacion_id in ('{ALFA}', '{BETA}');").strip()
        esperado = ",".join(f"{o}:{c}={v}" for o in (ALFA, BETA) for c, v in sorted(ARRANQUE))
        p.caso("P3 las dos organizaciones de los datos de arranque tienen sus dos parámetros",
               leido == esperado, leido)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_horas', 2, current_date);")
        p.caso("N1 una clave distinta de las dos del sistema se rechaza", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_minutos', 0, current_date + 1);")
        p.caso("N2 un margen de 0 minutos se rechaza (tiene que ser mayor que 0)", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'intervalo_minutos', 7, current_date + 1);")
        p.caso("N3 un intervalo de 7 minutos se rechaza (tiene que ser múltiplo de 5)", ok, detalle)

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'intervalo_minutos', 0, current_date + 1);")
        p.caso("N4 un intervalo de 0 minutos se rechaza (tiene que ser de 5 o más)", ok, detalle)

        # El control de N3 y N4: el CHECK no rechaza TODO intervalo.
        r = e.intentar("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                       f"values ('{e.org['a']}', 'intervalo_minutos', 10, current_date + 1);")
        p.caso("P4 control de N3 y N4: un intervalo de 10 minutos se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{e.org['a']}', 'margen_minutos', 30, current_date);")
        p.caso("N5 la misma organización, clave y fecha de vigencia dos veces se rechaza", ok, detalle)

        # El control de N5: lo que la UNIQUE corta es la fecha repetida, no el
        # cambio de valor. Un margen que rige mañana sí se puede guardar.
        r = e.intentar("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                       f"values ('{e.org['a']}', 'margen_minutos', 30, current_date + 1);")
        p.caso("P5 control de N5: la misma clave con otra fecha de vigencia se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

        ok, detalle = e.rechaza("insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
                                f"values ('{uuid.uuid4()}', 'margen_minutos', 60, current_date);")
        p.caso("N6 un parámetro de una organización que no existe se rechaza", ok, detalle)

        # ==================================================================
        # 2. `no_reportado`: lo que el modelo guarda y lo que no acepta
        # ==================================================================
        leido = e.leer(None, ["select fecha::text || '/' || minutos_retraso || '/' || "
                              "case when notificado_en is null then 'sin notificar' else 'notificado' end "
                              f"from public.no_reportado where id = '{e.no_reportado['a1']}';"])
        p.caso("P6 el no reportado queda con su fecha, sus minutos y sin notificar",
               leido[0] == f"{hoy['servidor']}/65/sin notificar", leido[0])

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

        # ==================================================================
        # 3. El no reportado se conserva (requisito «El no reportado se conserva»)
        # ==================================================================
        # Primero el único cambio que SÍ se acepta: es el control de los nueve
        # negativos que siguen. Sin él, un disparador que rechazara todo los
        # pasaría todos.
        r = e.intentar(f"update public.no_reportado set notificado_en = now() "
                       f"where id = '{e.no_reportado['a1']}';", "service_role")
        p.caso("P8 la credencial del sistema pasa notificado_en de nulo a un instante: se acepta",
               r.returncode == 0, "aceptado" if r.returncode == 0 else primera(r.stderr))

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
                                    f"where id = '{e.no_reportado['a1']}';", "service_role")
            p.caso(f"{etiqueta} cambiar {columna} se rechaza: solo cambia notificado_en",
                   ok and "no cambia" in detalle, detalle)

        ok, detalle = e.rechaza(f"update public.no_reportado set notificado_en = now() "
                                f"where id = '{e.no_reportado['a1']}';\n"
                                f"update public.no_reportado set notificado_en = now() + interval '1 hour' "
                                f"where id = '{e.no_reportado['a1']}';", "service_role")
        p.caso("N17 cambiar un notificado_en que ya tiene valor se rechaza: la marca se pone una vez",
               ok and "una sola vez" in detalle, detalle)

        ok, detalle = e.rechaza(f"update public.no_reportado set notificado_en = now() "
                                f"where id = '{e.no_reportado['a1']}';\n"
                                f"update public.no_reportado set notificado_en = null "
                                f"where id = '{e.no_reportado['a1']}';", "service_role")
        p.caso("N18 devolver notificado_en a nulo se rechaza", ok, detalle)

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
