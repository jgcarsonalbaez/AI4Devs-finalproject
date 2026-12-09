#!/usr/bin/env python3
"""
Prueba con datos de lo que HU-02.1 (tramo 5) pone en la base.
Origen: openspec/specs/acceso/spec.md, requisitos «Roles» (D-56, HU-02.CA-10) y
«Reglas por rol en la base» (HU-02.CA-1 a CA-8 y CA-10; D-62); y
openspec/specs/aviso-inicio/spec.md, requisito «La asignación es coherente en
la base» (los roles del consultor y del supervisor, con sus candados).

Dos cosas se prueban aquí:

1. **Qué ve y qué cambia cada rol**, con una consulta directa a la base y el
   pase real de cada persona, que es el camino que la regla tiene que cortar
   aunque el filtro del código faltara. La tabla del requisito dice, por tabla,
   lo que cada rol ve; su columna «Cambia» dice «nadie» en esta entrega, así
   que todo cambio hecho con la sesión de una persona se rechaza.
2. **Los disparadores de los roles de la asignación:** no se crea una
   asignación cuyo supervisor no tenga el rol `supervisor` ni cuyo consultor no
   tenga el rol `consultor`, y no se quita ninguno de esos roles mientras la
   persona tenga una asignación que no ha terminado, contada en el día de la
   asignación, que es la fecha en la zona horaria de su cliente.

**Nada queda escrito en la base.** Cada caso corre dentro de una transacción
que crea los datos, consulta o intenta cambiar, y se deshace. Es la única forma
limpia: un aviso no se puede quitar por diseño (HU-06.CA-13), así que si se
dejara escrito no habría manera de limpiarlo sin rodear ese control. Lo único
que se crea de verdad son las cuentas del servicio de autenticación —la base
exige que el correo del usuario sea el de su cuenta—, y se quitan al terminar.

Lo que NO prueba, y por qué:
  - `parametro` y `no_reportado`, que las crea HU-07.1 (tramo 6) con sus reglas
    por rol en la misma migración, por la Definition of Done de Migración/DB.
    Sus filas de «Reglas por rol en la base» se prueban en
    tests/base/prueba-no-reportado.py, y con ellas el escenario «el consultor y
    el reporte» y la parte de `parametro` del escenario «un consultor y los
    datos de sus compañeros».
  - `usuario` y `organizacion` en su parte «la propia» ya las prueba
    tests/base/prueba-sesion.py (HU-01.2); aquí se prueba lo que HU-02.1
    agrega: los consultores que supervisa y la organización completa para la
    dirección.
  - Los candados no se prueban aquí. Que el disparador los tome, en orden de
    identificador y en el modo que no toca la llave, lo comprueba la validación
    1 a 1 sobre el cuerpo de la función
    (supabase/validaciones/20261127140000_usuario_rol.sql); que ese modo sea el
    que de verdad no se bloquea en cruz lo comprueba, con dos sesiones a la vez,
    tests/base/prueba-candados-concurrencia.py.

Uso:  python3 tests/base/prueba-usuario-rol.py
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
# distinta de la del servidor, y es la que discrimina si el disparador cuenta el
# día en la zona del cliente o en la del servidor. Ninguna sola bastaría: cada
# una coincide con el servidor parte del día.
#
# CORREGIDO EN LA RONDA 1 DEL TRAMO 6: decía «exactamente una», y es falso.
# Medido sobre los 1.440 minutos del día, en 1.380 difiere exactamente una y
# entre las 10:00 y las 10:59 UTC difieren LAS DOS. El hallazgo lo señaló sobre
# tests/base/prueba-no-reportado.py (hallazgo 7 de la corrida 1, 6 de la
# corrida 2); aquí estaba la misma frase, y la caza el paso 2 del control G6.
ADELANTE = "Pacific/Kiritimati"  # UTC+14
ATRAS = "Pacific/Niue"           # UTC-11

# Quién es quién. «supcons» es el supervisor que además es consultor de una
# asignación propia (HU-02.CA-10); «sinrol» no tiene ningún rol ni asignación.
PERSONAS = ("cons1", "cons2", "cons3", "sup1", "sup2", "dir1", "supcons", "sinrol", "otra_org")
ROLES = {
    "cons1": ["consultor"], "cons2": ["consultor"], "cons3": ["consultor"],
    "sup1": ["supervisor"], "sup2": ["supervisor"], "dir1": ["direccion"],
    "supcons": ["supervisor", "consultor"], "otra_org": ["consultor", "supervisor"],
}
# nombre: (consultor, supervisor, cliente)
ASIGNACIONES = {
    "a1": ("cons1", "sup1", "c1"),
    "a2": ("cons2", "sup2", "c2"),
    "a3": ("supcons", "sup1", "c3"),   # la asignación propia del supervisor
    "a4": ("cons3", "supcons", "c4"),  # el supervisado de supcons
    "ab": ("otra_org", "otra_org_2", "cb"),
}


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
        self.aviso = {n: str(uuid.uuid4()) for n in ASIGNACIONES}
        self.gente = {}
        self.claims = {}

    # ---- preparación (lo único que se escribe de verdad: las cuentas) ----

    def crear_cuentas(self) -> None:
        for quien in PERSONAS + ("otra_org_2",):
            ident, correo, clave = crear_cuenta()
            self.gente[quien] = {"id": ident, "correo": correo, "clave": clave}
        for quien, datos in self.gente.items():
            self.claims[quien] = contenido(entrar(datos["correo"], datos["clave"]))

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])

    def de(self, quien: str) -> str:
        return "b" if quien in ("otra_org", "otra_org_2") else "a"

    # ---- el escenario, como SQL ----

    def setup(self, zona_de_c2: str = "America/Panama", fin_de_a2: str = "null") -> str:
        lineas = [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{self.org['a']}', 'Organización A {self.org['a']}', 'America/Panama'), "
            f"('{self.org['b']}', 'Organización B {self.org['b']}', 'America/Lima');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(f"('{d['id']}', '{self.org[self.de(q)]}', '{q}', '{d['correo']}', '+507 6000-0000')"
                        for q, d in self.gente.items()) + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            + ", ".join(f"('{self.gente[q]['id']}', '{self.org[self.de(q)]}', '{rol}')"
                        for q, lista in ROLES.items() for rol in lista)
            + f", ('{self.gente['otra_org_2']['id']}', '{self.org['b']}', 'supervisor');",
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{self.cliente['c1']}', '{self.org['a']}', 'Cliente c1', 'America/Panama'), "
            f"('{self.cliente['c2']}', '{self.org['a']}', 'Cliente c2', '{zona_de_c2}'), "
            f"('{self.cliente['c3']}', '{self.org['a']}', 'Cliente c3', 'America/Panama'), "
            f"('{self.cliente['c4']}', '{self.org['a']}', 'Cliente c4', 'America/Panama'), "
            f"('{self.cliente['cb']}', '{self.org['b']}', 'Cliente cb', 'America/Lima');",
        ]
        asignaciones = []
        for nombre, (consultor, supervisor, cliente) in ASIGNACIONES.items():
            org = self.org[self.de(consultor)]
            fin = fin_de_a2 if nombre == "a2" else "null"
            asignaciones.append(
                f"('{self.asignacion[nombre]}', '{org}', '{self.gente[consultor]['id']}', "
                f"'{self.gente[supervisor]['id']}', '{self.cliente[cliente]}', current_date - 30, {fin}, "
                "'08:00', '17:00')")
        lineas.append("insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
                      "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
                      + ", ".join(asignaciones) + ";")
        lineas.append("insert into public.aviso_inicio (id, organizacion_id, asignacion_id, fecha, recibido_en) "
                      "select '%s', organizacion_id, id, current_date, now() from public.asignacion "
                      "where id = '%s';" % (self.aviso["a1"], self.asignacion["a1"]))
        for nombre in ("a2", "a3", "a4", "ab"):
            lineas.append("insert into public.aviso_inicio (id, organizacion_id, asignacion_id, fecha, "
                          "recibido_en) select '%s', organizacion_id, id, current_date, now() "
                          "from public.asignacion where id = '%s';"
                          % (self.aviso[nombre], self.asignacion[nombre]))
        return "\n".join(lineas)

    # ---- consultar y cambiar ----

    def como(self, quien: str) -> str:
        """Ponerse en la piel de una persona: su rol de la base y lo que dice su pase."""
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(self.claims[quien])}';\n")

    def leer(self, quien, consultas: list, **kw) -> list:
        """Corre varias consultas de una línea como `quien`, en una transacción que se deshace.

        `quien` es el nombre de una persona, o None para el rol de quien no ha
        entrado (`anon`): sin sesión no se ve ningún dato.
        """
        piel = self.como(quien) if quien else "set local role anon;\n"
        sql = f"begin;\n{self.setup(**kw)}\n{piel}\n" + "\n".join(consultas) + "\nrollback;\n"
        r = psql(sql)
        if r.returncode != 0:
            return [f"error: {r.stderr.strip().splitlines()[0]}"] * len(consultas)
        lineas = r.stdout.splitlines()
        if len(lineas) != len(consultas):
            return [f"salida inesperada ({len(lineas)} líneas para {len(consultas)} consultas)"] * len(consultas)
        return lineas

    def intentar(self, sentencias: str, quien: str = None, **kw):
        """Intenta un cambio (como `quien`, o como el rol de las migraciones). Devuelve el proceso."""
        piel = self.como(quien) if quien else ""
        return psql(f"begin;\n{self.setup(**kw)}\n{piel}\n{sentencias}\nrollback;\n")

    def rechaza(self, sentencias: str, quien: str, comprobacion: str, esperado: str,
                motivo: str = None, **kw):
        """¿La base rechazó el cambio? Devuelve (sí o no, qué pasó).

        Rechazado quiere decir una de dos: la base dio error, o no dio error y
        el dato siguió igual. Un cambio que la regla corta sin error no deja
        huella, y comprobarlo es la única forma de distinguirlo de uno que pasó.

        `motivo` exige ADEMÁS que el error diga eso, sin distinguir mayúsculas.
        Sin él cualquier error cuenta como rechazo, que es lo que corresponde
        cuando lo que corta es un disparador o una regla, con su mensaje propio
        (N13 a N18, N23 a N27). Con él —«permission denied» en la matriz de
        `usuario_rol`— se distingue «lo rechazó el privilegio» de «lo rechazó
        otra cosa», que es lo que la especificación afirma de esas nueve celdas
        y la batería no comprobaba: hallazgo 4 de la revisión interna del
        tramo 5.

        Y CON `motivo`, «sin error y el dato siguió igual» NO cuenta como
        rechazo. Ahí el motivo no se puede comprobar —no hay error que leer—,
        así que darlo por bueno es exactamente el hallazgo 4 en la otra rama de
        esta misma función: `usuario_rol` no tiene regla permisiva de UPDATE ni
        de DELETE, de modo que esas órdenes no cambian ninguna fila y NO dan
        error cualquiera sea el privilegio, y seis de las nueve celdas pasaban
        en verde con el privilegio ABIERTO. Visto fallar antes de corregirlo
        (revisión interna del tramo 7, 30/11/2026): la función devolvía True
        con «sin error, pero el dato siguió igual (7)» y «permission denied»
        sin mirar. Sin `motivo` el comportamiento no cambia.
        """
        piel = self.como(quien) if quien else ""
        r = psql(f"begin;\n{self.setup(**kw)}\n{piel}\n{sentencias}\n{comprobacion}\nrollback;\n")
        if r.returncode != 0:
            error = primera(r.stderr)
            if motivo and motivo.lower() not in error.lower():
                return False, f"rechazado, pero no por «{motivo}»: {error}"
            return True, error
        encontrado = r.stdout.strip().splitlines()
        if len(encontrado) != 1:
            return False, f"la comprobación no dio una sola línea: {encontrado}"
        if encontrado[0] == esperado:
            if motivo:
                return False, (f"sin error: no se puede comprobar que lo cortara «{motivo}» "
                               f"(el dato siguió igual, {encontrado[0]})")
            return True, f"sin error, pero el dato siguió igual ({encontrado[0]})"
        return False, f"la base aceptó el cambio: esperado «{esperado}», encontrado «{encontrado[0]}»"


def lista(ids: str) -> list:
    return sorted(x for x in ids.split(",") if x)


def primera(texto: str) -> str:
    return texto.strip().splitlines()[0] if texto.strip() else "(sin mensaje)"


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    p = Prueba("prueba-usuario-rol")
    e = Escenario()
    g = e.gente

    fechas = psql_ok(f"select (now() at time zone '{ADELANTE}')::date, "
                     f"(now() at time zone '{ATRAS}')::date, current_date;").strip().split("\t")
    hoy = {"adelante": fechas[0], "atras": fechas[1], "servidor": fechas[2]}

    e.crear_cuentas()
    try:
        # ---------------------------------------------------------------
        # 1. La tabla usuario_rol y lo que acepta (requisito «Roles»).
        # ---------------------------------------------------------------
        r = e.intentar("select 1;")
        if r.returncode != 0:
            print(f"✗ preparación: el escenario no se pudo crear: {primera(r.stderr)}")
            print("prueba-usuario-rol: 0 casos corridos; la tabla usuario_rol o sus reglas no están.")
            return 1
        p.caso("P1 se guardan los tres roles, y una persona puede tener más de uno (D-56)", True,
               "el escenario con los tres roles se crea")

        cuantos = e.leer("dir1", [f"select count(*) from public.usuario_rol "
                                 f"where usuario_id = '{g['supcons']['id']}';"])
        p.caso("P2 la persona con dos roles tiene sus dos filas", cuantos[0] == "2", cuantos[0])

        r = e.intentar(f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) "
                       f"values ('{g['sinrol']['id']}', '{e.org['a']}', 'gerente');")
        p.caso("N1 un rol distinto de los tres se rechaza", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")

        r = e.intentar(f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) "
                       f"values ('{g['sinrol']['id']}', '{e.org['b']}', 'consultor');")
        p.caso("N2 un rol con la organización equivocada se rechaza (llave compuesta)", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")

        r = e.intentar(f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) "
                       f"values ('{g['cons1']['id']}', '{e.org['a']}', 'consultor');")
        p.caso("N3 el mismo rol dos veces a la misma persona se rechaza (llave primaria)", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")

        # ---------------------------------------------------------------
        # 2. Qué ve cada rol (consulta directa a la base con su pase).
        # ---------------------------------------------------------------
        TODAS = {
            "usuario": "select coalesce(string_agg(id::text, ',' order by id), '') from public.usuario;",
            "usuario_rol": "select coalesce(string_agg(usuario_id::text || ':' || rol, ',' "
                           "order by usuario_id, rol), '') from public.usuario_rol;",
            "cliente": "select coalesce(string_agg(id::text, ',' order by id), '') from public.cliente;",
            "asignacion": "select coalesce(string_agg(id::text, ',' order by id), '') from public.asignacion;",
            "aviso_inicio": "select coalesce(string_agg(id::text, ',' order by id), '') "
                            "from public.aviso_inicio;",
        }
        orden = ["usuario", "usuario_rol", "cliente", "asignacion", "aviso_inicio"]

        def visto(quien: str) -> dict:
            salida = e.leer(quien, [TODAS[t] for t in orden])
            return dict(zip(orden, salida))

        def iguales(obtenido: str, esperado: list) -> bool:
            return lista(obtenido) == sorted(esperado)

        v = visto("cons1")
        p.caso("P3 un consultor sigue viendo solo su propio usuario",
               iguales(v["usuario"], [g["cons1"]["id"]]), v["usuario"])
        p.caso("P4 un consultor ve solo sus propios roles",
               iguales(v["usuario_rol"], [f"{g['cons1']['id']}:consultor"]), v["usuario_rol"])
        p.caso("P5 un consultor ve el cliente de su asignación y ninguno más",
               iguales(v["cliente"], [e.cliente["c1"]]), v["cliente"])
        p.caso("P6 un consultor ve su asignación y ninguna más",
               iguales(v["asignacion"], [e.asignacion["a1"]]), v["asignacion"])
        p.caso("P7 un consultor frente a otro: recibe solo su aviso",
               iguales(v["aviso_inicio"], [e.aviso["a1"]]), v["aviso_inicio"])
        p.caso("N4 un consultor no ve los datos de sus compañeros: ni su usuario, ni sus roles, ni su "
               "cliente, ni su asignación, ni su aviso",
               all(g["cons2"]["id"] not in v[t] and e.cliente["c2"] not in v[t]
                   and e.asignacion["a2"] not in v[t] and e.aviso["a2"] not in v[t] for t in orden),
               {t: v[t][:60] for t in orden})

        v = visto("sup1")
        p.caso("P8 un supervisor ve su propio usuario y los de los consultores que supervisa",
               iguales(v["usuario"], [g["sup1"]["id"], g["cons1"]["id"], g["supcons"]["id"]]), v["usuario"])
        p.caso("P9 un supervisor ve solo sus propios roles, no los de sus supervisados",
               iguales(v["usuario_rol"], [f"{g['sup1']['id']}:supervisor"]), v["usuario_rol"])
        p.caso("P10 un supervisor ve los clientes de las asignaciones que supervisa",
               iguales(v["cliente"], [e.cliente["c1"], e.cliente["c3"]]), v["cliente"])
        p.caso("P11 un supervisor frente a los supervisados de otro: solo las asignaciones que supervisa",
               iguales(v["asignacion"], [e.asignacion["a1"], e.asignacion["a3"]]), v["asignacion"])
        p.caso("P12 un supervisor frente a los supervisados de otro: solo los avisos de los suyos",
               iguales(v["aviso_inicio"], [e.aviso["a1"], e.aviso["a3"]]), v["aviso_inicio"])
        p.caso("N5 un supervisor no ve nada del supervisado de otro supervisor",
               all(g["cons2"]["id"] not in v[t] and e.asignacion["a2"] not in v[t]
                   and e.aviso["a2"] not in v[t] for t in orden), {t: v[t][:60] for t in orden})

        v = visto("dir1")
        de_a = [q for q in PERSONAS if e.de(q) == "a"]
        p.caso("P13 la dirección ve todos los usuarios de su organización",
               iguales(v["usuario"], [g[q]["id"] for q in de_a]), v["usuario"][:80])
        p.caso("P14 la dirección ve todos los roles de su organización",
               iguales(v["usuario_rol"], [f"{g[q]['id']}:{rol}" for q in de_a for rol in ROLES.get(q, [])]),
               v["usuario_rol"][:80])
        p.caso("P15 la dirección ve todos los clientes de su organización",
               iguales(v["cliente"], [e.cliente[c] for c in ("c1", "c2", "c3", "c4")]), v["cliente"][:80])
        p.caso("P16 la dirección ve todas las asignaciones de su organización",
               iguales(v["asignacion"], [e.asignacion[a] for a in ("a1", "a2", "a3", "a4")]),
               v["asignacion"][:80])
        p.caso("P17 la dirección ve su organización: todos sus avisos",
               iguales(v["aviso_inicio"], [e.aviso[a] for a in ("a1", "a2", "a3", "a4")]),
               v["aviso_inicio"][:80])
        p.caso("N6 la dirección no ve nada de otra organización",
               all(g["otra_org"]["id"] not in v[t] and e.cliente["cb"] not in v[t]
                   and e.asignacion["ab"] not in v[t] and e.aviso["ab"] not in v[t] for t in orden),
               {t: v[t][:40] for t in orden})

        v = visto("supcons")
        p.caso("P18 el supervisor con asignación propia ve la suya y la que supervisa, y ninguna más",
               iguales(v["asignacion"], [e.asignacion["a3"], e.asignacion["a4"]]), v["asignacion"])
        p.caso("P19 el supervisor con asignación propia ve el aviso de la suya y los de sus supervisados, "
               "y ninguno más",
               iguales(v["aviso_inicio"], [e.aviso["a3"], e.aviso["a4"]]), v["aviso_inicio"])
        p.caso("P20 el supervisor con asignación propia ve su usuario y el de su supervisado",
               iguales(v["usuario"], [g["supcons"]["id"], g["cons3"]["id"]]), v["usuario"])

        v = visto("sinrol")
        p.caso("P21 quien no tiene rol ni asignación sigue viendo su propio usuario",
               iguales(v["usuario"], [g["sinrol"]["id"]]), v["usuario"])
        p.caso("N7 quien no tiene rol ni asignación no ve ningún rol, cliente, asignación ni aviso",
               all(v[t] == "" for t in ("usuario_rol", "cliente", "asignacion", "aviso_inicio")),
               {t: v[t] for t in orden})

        # ---------------------------------------------------------------
        # 2b. D-118: el ROL se exige ADEMÁS del vínculo (HU-06.3, tramo 8).
        # ---------------------------------------------------------------
        # Qué agujero cierran estos cuatro casos. El candado de HU-02.1 solo
        # impide quitar el rol MIENTRAS la asignación no haya terminado. Al
        # terminar, el rol se puede quitar y el vínculo histórico queda en la
        # fila: antes de D-118, `asignacion_por_rol` y
        # `public.puedo_ver_asignacion(uuid)` autorizaban por ese vínculo sin
        # pedir rol, así que un antiguo supervisor que quedara solo con rol
        # consultor seguía viendo las asignaciones que supervisó y sus avisos.
        # Es la misma forma que la ronda 1 del tramo 6 cazó en
        # `no_reportado_por_rol` (N26b y P16b de tests/base/prueba-no-reportado.py).
        #
        # EL CAMINO ES EL REALISTA, y cada paso está por una razón:
        #   1. Terminar TODAS las suyas por ese lado del vínculo, no una: el
        #      candado no deja quitar el rol mientras quede una sin terminar, y
        #      si quedara, el caso se pondría rojo por el candado y no por la
        #      regla que mide.
        #   2. Y «terminada» la mide el disparador contra la zona del CLIENTE
        #      de cada asignación, no contra la del servidor: `current_date - 1`
        #      es el HOY del cliente que va por detrás desde la medianoche UTC.
        #      La fecha se calcula por fila, con la zona de su propio cliente.
        #   3. Darle el OTRO rol antes de quitarle el suyo. Así el caso mide que
        #      falta EL ROL QUE TOCA y no que la persona se quedó sin ninguno:
        #      sin este paso pasaría también si lo que la ciega fuera no tener
        #      rol alguno, que es lo que ya fija N7.
        #
        # LO QUE ESTOS CASOS NO AFIRMAN, Y SE DICE: la columna `cliente` sigue
        # viéndose. `cliente_por_rol` delega en `public.puedo_ver_cliente(uuid)`,
        # que autoriza por el vínculo SIN pedir rol igual que hacían estas dos
        # —misma forma, en 20261127140000_usuario_rol.sql, bloque 5—. D-118 no
        # la nombra, el paso 4 del control G6 manda corrección mínima, y la
        # Dirección la aceptó como riesgo (D-136). Va en el detalle de cada caso
        # para que se vea, no para que se afirme.
        D118 = ("asignacion", "aviso_inicio", "cliente")

        def como_ex(quien: str, pierde: str, gana: str, quitarle_el_rol: bool) -> dict:
            columna = "consultor_id" if pierde == "consultor" else "supervisor_id"
            pasos = [
                f"update public.asignacion a "
                f"set fin = (now() at time zone c.zona_horaria)::date - 1 "
                f"from public.cliente c where c.id = a.cliente_id "
                f"and a.{columna} = '{g[quien]['id']}';",
                "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                f"('{g[quien]['id']}', '{e.org['a']}', '{gana}');",
            ]
            if quitarle_el_rol:
                pasos.append("delete from public.usuario_rol "
                             f"where usuario_id = '{g[quien]['id']}' "
                             f"and organizacion_id = '{e.org['a']}' and rol = '{pierde}';")
            r = psql(f"begin;\n{e.setup()}\n" + "\n".join(pasos) + f"\n{e.como(quien)}\n"
                     + "\n".join(TODAS[t] for t in D118) + "\nrollback;\n")
            if r.returncode != 0:
                return {t: f"error: {primera(r.stderr)}" for t in D118}
            lineas = r.stdout.splitlines()
            if len(lineas) != len(D118):
                return {t: f"salida inesperada ({len(lineas)} líneas)" for t in D118}
            return dict(zip(D118, lineas))

        # --- El lado del consultor: cons1 era el consultor de a1 ---
        v = como_ex("cons1", pierde="consultor", gana="supervisor", quitarle_el_rol=True)
        p.caso("N31 el antiguo consultor —asignación terminada y solo rol supervisor— no ve la "
               "asignación que fue suya ni su aviso: el rol se exige, no se deduce del vínculo (D-118)",
               v["asignacion"] == "" and v["aviso_inicio"] == "",
               f"asignacion={v['asignacion'] or '(ninguna)'} · aviso={v['aviso_inicio'] or '(ninguno)'} "
               f"· cliente={v['cliente'] or '(ninguno)'} (el cliente no lo cubre D-118)")

        v = como_ex("cons1", pierde="consultor", gana="supervisor", quitarle_el_rol=False)
        p.caso("P26 control de N31: con la asignación igual de terminada pero el rol consultor intacto, "
               "sigue viendo a1 y su aviso",
               lista(v["asignacion"]) == [e.asignacion["a1"]]
               and lista(v["aviso_inicio"]) == [e.aviso["a1"]],
               f"asignacion={v['asignacion']} · aviso={v['aviso_inicio']}")

        # --- El lado del supervisor: sup1 supervisaba a1 y a3 ---
        v = como_ex("sup1", pierde="supervisor", gana="consultor", quitarle_el_rol=True)
        p.caso("N32 el antiguo supervisor —asignaciones terminadas y solo rol consultor— no ve las "
               "asignaciones que supervisó ni sus avisos (D-118)",
               v["asignacion"] == "" and v["aviso_inicio"] == "",
               f"asignacion={v['asignacion'] or '(ninguna)'} · aviso={v['aviso_inicio'] or '(ninguno)'} "
               f"· cliente={v['cliente'] or '(ninguno)'} (el cliente no lo cubre D-118)")

        v = como_ex("sup1", pierde="supervisor", gana="consultor", quitarle_el_rol=False)
        p.caso("P27 control de N32: con las asignaciones igual de terminadas pero el rol supervisor "
               "intacto, sigue viendo a1 y a3 y sus avisos",
               lista(v["asignacion"]) == sorted([e.asignacion["a1"], e.asignacion["a3"]])
               and lista(v["aviso_inicio"]) == sorted([e.aviso["a1"], e.aviso["a3"]]),
               f"asignacion={v['asignacion']} · aviso={v['aviso_inicio']}")

        # Las cuatro funciones auxiliares, preguntadas de frente.
        # Hoy ninguna regla las llama con nulo —`asignacion_id` y `cliente_id`
        # son NOT NULL—, pero son funciones de autorización: una pregunta sin
        # sujeto no puede responder «sí». Antes `puedo_ver_asignacion(null)` y
        # `puedo_ver_cliente(null)` respondían «sí» a la dirección, porque la
        # condición no miraba el argumento. Por qué ahora no, y qué no se puede
        # afirmar del orden de evaluación: especificación de acceso, «Las cuatro
        # funciones auxiliares» (H-6, D-155, precisado el 08/12/2026).
        directas = e.leer("dir1", [
            "select public.tengo_rol('direccion')::text;",
            "select public.tengo_rol(null)::text;",
            "select public.supervisa_a(null)::text;",
            "select public.puedo_ver_asignacion(null)::text;",
            "select public.puedo_ver_cliente(null)::text;",
        ])
        p.caso("P21b la dirección preguntada por su propio rol responde «sí»",
               directas[0] == "true", directas[0])
        p.caso("N7b con argumento nulo las cuatro funciones responden «no», también a la dirección",
               directas[1:] == ["false"] * 4, directas[1:])

        # Sin sesión: el rol de quien no entró no ve ninguna fila.
        # Una consulta por transacción: el primer error aborta la transacción,
        # así que juntas solo probarían la primera tabla.
        for tabla in orden:
            salida = e.leer(None, [TODAS[tabla]])[0]
            p.caso(f"N8.{tabla} sin sesión no se ve ninguna fila de {tabla}",
                   salida == "" or salida.startswith("error:"), salida[:90])

        # ---------------------------------------------------------------
        # 3. «Cambia: nadie» — ninguna persona escribe con su sesión.
        # ---------------------------------------------------------------
        # La comprobación corre dentro de la misma transacción, con el rol de
        # las migraciones, para ver el dato sin que ninguna regla lo esconda.
        VER = "reset role; reset request.jwt.claims;\n"
        cuantos_avisos = (VER + "select count(*)::text from public.aviso_inicio "
                          f"where organizacion_id = '{e.org['a']}';")
        cuantos_roles = (VER + "select count(*)::text from public.usuario_rol "
                         f"where organizacion_id = '{e.org['a']}';")
        cuantas_asignaciones = (VER + "select count(*)::text from public.asignacion "
                                f"where organizacion_id = '{e.org['a']}';")
        cuantos_clientes = (VER + "select count(*)::text from public.cliente "
                            f"where organizacion_id = '{e.org['a']}';")
        rol_de_cons1 = (VER + "select coalesce(string_agg(rol, ','), '(ninguno)') from public.usuario_rol "
                        f"where usuario_id = '{g['cons1']['id']}';")
        hora_de_a1 = (VER + "select hora_inicio::text from public.asignacion "
                      f"where id = '{e.asignacion['a1']}';")
        alias_de_c1 = VER + f"select alias from public.cliente where id = '{e.cliente['c1']}';"

        nuevo_aviso = ("insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en) "
                       f"values ('{e.org['a']}', '{e.asignacion['a1']}', current_date - 1, now());")
        for quien, etiqueta in (("cons1", "el consultor dueño de la asignación"),
                                ("sup1", "su supervisor"), ("dir1", "la dirección")):
            ok, detalle = e.rechaza(nuevo_aviso, quien, cuantos_avisos, "4")
            p.caso(f"N9.{quien} ninguna persona escribe un aviso directo en la base: tampoco {etiqueta}",
                   ok, detalle)

        cambios = [
            ("N10 la dirección no inserta roles con su sesión", "dir1",
             f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) "
             f"values ('{g['sinrol']['id']}', '{e.org['a']}', 'consultor');", cuantos_roles, "8"),
            ("N11 la dirección no quita roles con su sesión", "dir1",
             f"delete from public.usuario_rol where usuario_id = '{g['cons1']['id']}';",
             cuantos_roles, "8"),
            ("N12 el consultor no cambia su propio rol", "cons1",
             f"update public.usuario_rol set rol = 'direccion' where usuario_id = '{g['cons1']['id']}';",
             rol_de_cons1, "consultor"),
            ("N13 el consultor no cambia el horario de su asignación", "cons1",
             f"update public.asignacion set hora_inicio = '06:00' where id = '{e.asignacion['a1']}';",
             hora_de_a1, "08:00:00"),
            ("N14 la dirección no quita una asignación con su sesión", "dir1",
             f"delete from public.asignacion where id = '{e.asignacion['a2']}';", cuantas_asignaciones, "4"),
            ("N15 la dirección no inserta asignaciones con su sesión", "dir1",
             "insert into public.asignacion (organizacion_id, consultor_id, supervisor_id, cliente_id, "
             f"inicio, hora_inicio, hora_fin) values ('{e.org['a']}', '{g['cons1']['id']}', "
             f"'{g['sup2']['id']}', '{e.cliente['c1']}', current_date, '08:00', '17:00');",
             cuantas_asignaciones, "4"),
            ("N16 el consultor no cambia el alias de su cliente", "cons1",
             f"update public.cliente set alias = 'Otro' where id = '{e.cliente['c1']}';",
             alias_de_c1, "Cliente c1"),
            ("N17 la dirección no inserta clientes con su sesión", "dir1",
             f"insert into public.cliente (organizacion_id, alias, zona_horaria) "
             f"values ('{e.org['a']}', 'Nuevo', 'America/Panama');", cuantos_clientes, "4"),
            ("N18 la dirección no quita un cliente con su sesión", "dir1",
             f"delete from public.cliente where id = '{e.cliente['c4']}';", cuantos_clientes, "4"),
        ]
        for nombre, quien, sentencia, comprobacion, esperado in cambios:
            ok, detalle = e.rechaza(sentencia, quien, comprobacion, esperado)
            p.caso(nombre, ok, detalle)

        # LA MATRIZ DE usuario_rol, ENUMERADA.
        # El requisito «Matriz de permisos» pide, por tabla de negocio, un
        # intento rechazado de insertar, uno de editar y uno de quitar CON CADA
        # ROL, y su escenario «tabla sin sus casos de consulta directa» pide que
        # la batería falle nombrando la celda que falte. Para `usuario_rol`, que
        # es la tabla que crea este ticket, las nueve celdas se enumeran aquí en
        # vez de escribirse a mano: así una celda que falte la delata el conteo,
        # no la vista. Antes había tres de las nueve —N10, N11 y N12—, elegidas a
        # ojo; se conservan porque la respuesta de la ronda las cita, y el bucle
        # vuelve a cubrir esas mismas tres al enumerar.
        OPERACIONES = {
            "insertar": (f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) "
                         f"values ('{g['sinrol']['id']}', '{e.org['a']}', 'consultor');",
                         cuantos_roles, "8"),
            "editar": (f"update public.usuario_rol set rol = 'direccion' "
                       f"where usuario_id = '{g['cons1']['id']}';",
                       rol_de_cons1, "consultor"),
            "quitar": (f"delete from public.usuario_rol where usuario_id = '{g['cons1']['id']}';",
                       cuantos_roles, "8"),
        }
        QUIENES = {"cons1": "el consultor", "sup1": "el supervisor", "dir1": "la dirección"}
        # La lista literal de la especificación («Matriz de permisos», estado en
        # HU-02.1): las tres operaciones por cada uno de los tres roles, y el
        # rechazo por «permission denied», no por una regla. Se escribe aquí a
        # propósito, SEPARADA de los diccionarios que generan los casos: cuando
        # el conjunto esperado salía de ellos, quitar una operación encogía los
        # dos lados de la resta y N30 pasaba igual —medido por mutación el
        # 28/11: verde imprimiendo «6 de 9 celdas», el veredicto contradiciendo
        # el dato que él mismo imprime—. Hallazgo 4 de la revisión interna del
        # tramo 5, condición previa de las 45 celdas de D-108.
        MATRIZ_SEGUN_LA_SPEC = {(q, o) for q in ("cons1", "sup1", "dir1")
                                for o in ("insertar", "editar", "quitar")}
        celdas = set()
        for quien, etiqueta in QUIENES.items():
            for operacion, (sentencia, comprobacion, esperado) in OPERACIONES.items():
                ok, detalle = e.rechaza(sentencia, quien, comprobacion, esperado,
                                        motivo="permission denied")
                p.caso(f"N29.{quien}.{operacion} usuario_rol: {etiqueta} no puede {operacion} con su sesión",
                       ok, detalle)
                if ok:
                    celdas.add((quien, operacion))
        faltan = sorted(MATRIZ_SEGUN_LA_SPEC - celdas)
        p.caso("N30 la matriz de usuario_rol está completa: las tres operaciones por cada rol",
               not faltan,
               f"{len(celdas)} de {len(MATRIZ_SEGUN_LA_SPEC)} celdas"
               + (f"; falta {faltan}" if faltan else ""))

        # ---------------------------------------------------------------
        # 4. Los disparadores de los roles de la asignación.
        # ---------------------------------------------------------------
        def nueva_asignacion(consultor: str, supervisor: str, cliente: str, inicio="current_date - 1",
                             fin="null") -> str:
            return ("insert into public.asignacion (organizacion_id, consultor_id, supervisor_id, "
                    "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
                    f"('{e.org['a']}', '{g[consultor]['id']}', '{g[supervisor]['id']}', "
                    f"'{e.cliente[cliente]}', {inicio}, {fin}, '08:00', '17:00');")

        r = e.intentar(nueva_asignacion("cons1", "cons2", "c1"))
        p.caso("N19 no se crea una asignación cuyo supervisor no tiene el rol supervisor", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base la aceptó")
        r = e.intentar(nueva_asignacion("sinrol", "sup1", "c1"))
        p.caso("N20 no se crea una asignación cuyo consultor no tiene el rol consultor", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base la aceptó")
        r = e.intentar(nueva_asignacion("cons2", "sup1", "c2"))
        p.caso("P22 control de N19 y N20: con los dos roles, la asignación se crea", r.returncode == 0,
               "creada" if r.returncode == 0 else primera(r.stderr))

        # El disparador comprueba DESPUÉS de escribir, para no adelantarse a
        # las restricciones propias de la tabla. Estos dos casos lo fijan: con
        # el disparador en BEFORE, el mensaje habría sido el del rol.
        r = e.intentar(nueva_asignacion("supcons", "supcons", "c3"))
        p.caso("N19b la misma persona como consultor y supervisor se rechaza por la restricción de la "
               "tabla, no por el rol (supcons tiene los dos roles)",
               r.returncode != 0 and "asignacion_supervisor_distinto_check" in r.stderr, primera(r.stderr))
        r = e.intentar("insert into public.asignacion (organizacion_id, consultor_id, supervisor_id, "
                       "cliente_id, inicio, hora_inicio, hora_fin) values "
                       f"('{e.org['a']}', null, '{g['sup1']['id']}', '{e.cliente['c1']}', "
                       "current_date, '08:00', '17:00');")
        p.caso("N19c un consultor nulo se rechaza por el NOT NULL de la columna, no por el rol",
               r.returncode != 0 and "not-null" in r.stderr, primera(r.stderr))
        r = e.intentar(f"update public.asignacion set supervisor_id = '{g['cons2']['id']}' "
                       f"where id = '{e.asignacion['a1']}';")
        p.caso("N21 tampoco se cambia una asignación para poner un supervisor sin el rol", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(f"update public.asignacion set consultor_id = '{g['sinrol']['id']}' "
                       f"where id = '{e.asignacion['a1']}';")
        p.caso("N22 ni para poner un consultor sin el rol", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")

        def quitar_rol(quien: str, rol: str) -> str:
            return (f"delete from public.usuario_rol where usuario_id = '{g[quien]['id']}' "
                    f"and rol = '{rol}';")

        r = e.intentar(quitar_rol("sup1", "supervisor"))
        p.caso("N23 no se quita el rol supervisor a quien supervisa una asignación vigente", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(quitar_rol("cons1", "consultor"))
        p.caso("N24 no se quita el rol consultor a quien tiene una asignación vigente", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(f"update public.usuario_rol set rol = 'direccion' "
                       f"where usuario_id = '{g['sup1']['id']}' and rol = 'supervisor';")
        p.caso("N25 tampoco se cambia ese rol por otro con una orden de edición", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(quitar_rol("supcons", "consultor"))
        p.caso("N26 a quien es supervisor y consultor no se le quita el rol consultor mientras tenga su "
               "asignación propia", r.returncode != 0,
               primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(nueva_asignacion("cons2", "sup2", "c2", inicio="current_date + 7")
                       + quitar_rol("sup2", "supervisor"))
        p.caso("N27 no se quita el rol a quien supervisa una asignación que empieza la semana que viene",
               r.returncode != 0, primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")
        r = e.intentar(quitar_rol("sup2", "supervisor"), fin_de_a2="current_date - 10")
        p.caso("P23 control de N23 a N27: con su única asignación ya terminada, el rol se quita",
               r.returncode == 0, "quitado" if r.returncode == 0 else primera(r.stderr))
        r = e.intentar(quitar_rol("dir1", "direccion"))
        p.caso("P24 el rol dirección se quita sin estorbo: no lo retiene ninguna asignación",
               r.returncode == 0, "quitado" if r.returncode == 0 else primera(r.stderr))

        # --- El último día lo marca el cliente, no el servidor.
        for etiqueta, zona in (("adelante del servidor", ADELANTE), ("atrás del servidor", ATRAS)):
            r = e.intentar(quitar_rol("sup2", "supervisor"), zona_de_c2=zona,
                           fin_de_a2=f"(now() at time zone '{zona}')::date")
            p.caso(f"N28.{zona} con fin hoy en la zona del cliente ({etiqueta}) el rol no se quita",
                   r.returncode != 0, primera(r.stderr) if r.returncode != 0 else "la base lo aceptó")

        # El discriminador: la zona cuya fecha hoy NO es la del servidor. A
        # cualquier hora existe AL MENOS una de las dos —entre las 10:00 y las
        # 10:59 UTC, las dos; ver ADELANTE y ATRAS—, así que esta comprobación
        # nunca se salta en silencio. *Hasta el 03/12/2026 este comentario
        # decía «exactamente una»: la ronda 1 del tramo 6 corrigió esa frase
        # arriba y no aquí.*
        #
        # LAS FECHAS SE VUELVEN A LEER DENTRO DE LA TRANSACCIÓN DEL CASO
        # (candidato 9 de la ficha de deuda del tramo 5, `H-6`). `hoy` se lee al
        # empezar la prueba, en otra transacción, y decide qué zona y qué
        # sentencia se mandan; si entre las dos pasaba la medianoche de la zona
        # o del servidor, el caso se ponía rojo con el código correcto y sin
        # decir por qué. Dentro de una transacción `now()` y `current_date` no
        # se mueven, y son los que lee el disparador (`a.fin >= (now() AT TIME
        # ZONE c.zona_horaria)::date`, `public.impedir_quitar_rol_en_uso`,
        # migración 20261127140000_usuario_rol.sql, líneas 510 y 522, leída el
        # 03/12/2026): lo que se lee ahí es lo que decide. Si la relación ya no
        # es la que se supuso, el caso dice que NO DISCRIMINÓ —en rojo, con esa
        # razón— en vez de achacárselo a la base. Visto el 03/12/2026 con una
        # medianoche simulada: antes daba rojo con «(sin mensaje)»; ahora lo da
        # diciendo que no discriminó.
        distintas = [(z, f) for z, f in ((ADELANTE, hoy["adelante"]), (ATRAS, hoy["atras"]))
                     if f != hoy["servidor"]]
        if not distintas:
            p.caso("P25 el día lo cuenta la zona del cliente y no la del servidor", False,
                   f"ninguna de las dos zonas difiere hoy del servidor ({hoy}); el caso no discrimina")
        else:
            zona, fecha = distintas[0]
            adelante = fecha > hoy["servidor"]
            lectura = f"select (now() at time zone '{zona}')::date, current_date;\n"
            if adelante:
                # El cliente va por delante: con fin en la fecha del servidor,
                # para el cliente la asignación terminó ayer → el rol se quita.
                r = e.intentar(lectura + quitar_rol("sup2", "supervisor"), zona_de_c2=zona,
                               fin_de_a2="current_date")
                ok, dicho = r.returncode == 0, "el rol se quita"
            else:
                # El cliente va por detrás: con fin ayer para el servidor, para
                # el cliente todavía es hoy → el rol no se quita.
                r = e.intentar(lectura + quitar_rol("sup2", "supervisor"), zona_de_c2=zona,
                               fin_de_a2="current_date - 1")
                ok, dicho = r.returncode != 0, "el rol no se quita"
            leido = r.stdout.strip().split("\t") if r.stdout.strip() else []
            if len(leido) != 2:
                ok, detalle = False, f"no se pudieron leer las fechas dentro del caso: {primera(r.stderr)}"
            elif leido[0] == leido[1] or (leido[0] > leido[1]) != adelante:
                ok, detalle = False, (
                    f"el caso NO DISCRIMINÓ: dentro de su transacción la zona dio {leido[0]} y el "
                    f"servidor {leido[1]}, y la sentencia se eligió con {fecha} y {hoy['servidor']}; "
                    "pasó una medianoche entre la lectura y el caso: repetir la prueba")
            else:
                detalle = "como se espera" if ok else (primera(r.stderr) or "la base decidió al revés")
            p.caso(f"P25 el día lo cuenta la zona del cliente ({zona}, {fecha}) y no la del servidor "
                   f"({hoy['servidor']}): {dicho}", ok, detalle)
    finally:
        e.quitar_cuentas()

    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
