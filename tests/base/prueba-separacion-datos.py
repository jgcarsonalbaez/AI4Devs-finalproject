#!/usr/bin/env python3
"""Separación por organización, probada CON DATOS en las dos organizaciones.

HU-03.3, capa de la base. Es el ticket que cierra el límite declarado de
HU-03.1 en `openspec/specs/acceso/spec.md`, requisito «Separación por
organización en la base»:

    «la comprobación de estructura prueba que la regla existe y que está
    escrita como se pide (restrictiva, para toda orden y todo rol, con la
    función de organización al leer y al escribir), NO que se comporte bien.
    Que no deje pasar datos lo prueban los escenarios con dos organizaciones.»

Esos escenarios son estos. `prueba-comprobacion-estructura.py` prueba que la
regla existe; `prueba-matriz-permisos.py` que nadie escribe; este fichero
prueba lo que faltaba: **que la regla de verdad no deja ver filas ajenas.**

**La pareja de casos por tabla, y por qué son dos y no uno.** Por cada tabla y
por cada lado se comprueban DOS cosas: que la dirección ve **al menos una**
fila de su organización, y que ve **cero** de la otra. El cero solo prueba algo
acompañado del positivo: una tabla vacía, un pase sin permiso de lectura o un
filtro mal escrito dan cero igual que una regla que funciona, y el caso pasaría
sin probar nada. Es la regla del proyecto: un cero no es evidencia hasta que se
comprueba el control.

**Y por los dos lados.** La dirección de A mira B, y la de B mira A. Una regla
que dejara fija la organización de los datos de arranque, o que comparara al
revés, pasaría el caso de un solo lado.

**De dónde sale la lista de tablas: del CATÁLOGO**, con la misma regla de
exclusión que `supabase/comprobaciones/estructura.sql`, igual que la matriz de
HU-02.4. No de una lista escrita aquí. Así una tabla de negocio nueva entra
sola en el recorrido. **Y P2 exige que toda tabla del catálogo tenga dato
sembrado en las DOS organizaciones**, y falla nombrando la que no lo tenga: sin
eso, una tabla nueva entraría al recorrido y pasaría «por vacío», que es el
falso verde que el párrafo de arriba describe. Por eso la frase del ticket
—«cada tabla posterior agrega su caso en el ticket que la crea»— se cumple
sola: lo que el ticket de la tabla nueva tiene que agregar es su DATO, y si no
lo agrega, esta prueba lo canta por su nombre.

**Por qué el mirador es la dirección.** Es el único rol que ve las ocho tablas
de su organización, así que da un recorrido uniforme y el argumento más fuerte:
si el rol más amplio no cruza, ninguno cruza. Lo que cada rol ve DENTRO de su
organización no es de este ticket —lo prueban las reglas por rol de HU-02.1 y
sus pruebas por tabla—; aquí se prueba la separación por organización, que es
el alcance de HU-03.

**Qué NO prueba este fichero, declarado.**

- **La parte «ni cambia nada» de los escenarios de la spec.** En esta entrega
  nadie escribe en ninguna tabla de negocio, y lo corta el PRIVILEGIO antes de
  mirar filas: un intento de cambiar una fila ajena y uno de cambiar una propia
  fallan igual, con `permission denied`, así que el caso no distinguiría
  organizaciones y sería vacuo. Eso ya lo prueban las celdas de
  `prueba-matriz-permisos.py` (HU-02.4), nueve por tabla de negocio. Cuando una tabla admita escritura, su
  ticket agrega aquí el caso de cruce al cambiar.
- **La capa de la aplicación.** La prueba `tests/integration/separacion.test.ts`,
  del mismo ticket, con el módulo `lib/datos/separacion.ts` y la base real.
- **Las condiciones de la sesión una por una** (sesión de otra cuenta, sin
  identificador, rol distinto, fin fijado). Las prueba
  `prueba-acceso-organizacion.py` sobre `sesion_abierta()`, la función de la
  que dependen las ocho reglas. Aquí se comprueba el efecto con datos de las
  dos que el requisito nombra como escenario: el usuario desactivado y la
  sesión cerrada.

Crea cuentas de prueba con correo de example.com y las quita al terminar. Los
datos viven solo dentro de la transacción de cada caso, que se deshace.

Necesita la base local levantada (`supabase start`) con las migraciones.

Uso:  python3 tests/base/prueba-separacion-datos.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import esquemas_ajenos, limpieza_incompleta, psql  # noqa: E402
from api_local import api, contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# La lista cerrada de esquemas ajenos, LEÍDA de estructura.sql. Antes estaba
# copiada aquí, y una copia que nadie compara excluye tablas en silencio: es
# el hallazgo B7. Ahora hay una sola fuente y esta prueba la lee.
ESQUEMAS_AJENOS = esquemas_ajenos()

# Las tablas de negocio que hay al construir este ticket. No es la fuente del
# recorrido —esa es el catálogo—: es el acotador de P1, para que una tabla que
# aparece o desaparece se decida a propósito y no en silencio.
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

# Las tablas de negocio QUE NO LLEVAN DATO DE NADIE Y QUE NADIE LEE. Entran en
# TABLAS_CONOCIDAS —P1 tiene que verlas, o aparecer en silencio sería posible—
# pero se quedan fuera del recorrido por organizaciones, y en su lugar llevan
# el control que sí les toca (sección 2b).
#
# `public.turno_de_ejecucion` (HU-07.3): guarda qué organización está siendo
# procesada AHORA por la ejecución recurrente. No es dato de negocio: es un
# turno de trabajo, nace y muere dentro de una llamada, y **ninguna identidad
# tiene privilegio sobre ella** —ni las personas ni la credencial del sistema—.
# Solo entran sus dos operaciones, que son DEFINER.
#
# POR QUÉ NO SE LA SIEMBRA Y SE LA RECORRE COMO A LAS DEMÁS, que sería lo
# cómodo: P2 exige dato en las dos organizaciones y el recorrido exige que una
# persona vea sus propias filas. Las dos cosas serían FALSAS aquí y, peor,
# conseguirlas pediría darle a `authenticated` un `SELECT` que el diseño le
# niega a propósito. Un control no se satisface debilitando lo que vigila.
# El recorrido se queda sin su pareja de casos para esta tabla, así que la
# sección 2b pone en su lugar lo que de verdad hay que sostener: que NADIE la
# lee. Es un control más fuerte que el que se deja de aplicar, no una excusa.
SIN_DATO_DE_PERSONAS = ("public.turno_de_ejecucion",)

# `organizacion` no lleva la columna porque es la organización misma: su regla
# compara `id`. La comprobación de estructura exige esa excepción y ninguna más,
# así que toda otra tabla de negocio tiene `organizacion_id` garantizado — y es
# lo que permite que el recorrido salga del catálogo sin saber la forma de cada
# tabla.
SIN_COLUMNA = "public.organizacion"

CATALOGO = """
SELECT n.nspname || '.' || c.relname
FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
WHERE c.relkind IN ('r', 'p')
  AND n.nspname NOT IN ({ajenos})
  AND n.nspname !~ '^pg_(toast_)?temp_[0-9]+$'
ORDER BY 1;
"""

# El nombre de la regla restrictiva de cada tabla se LEE del catálogo, no se
# escribe aquí: lo necesita el control P3, que la quita a propósito.
RESTRICTIVAS = """
SELECT schemaname || '.' || tablename, policyname
FROM pg_policies
WHERE schemaname NOT IN ({ajenos}) AND permissive = 'RESTRICTIVE'
ORDER BY 1, 2;
"""

# Las reglas que llevan la separación por organización, CON SU CLASE. En siete
# tablas es solo la restrictiva; en `organizacion` el mismo predicado está
# además en su ÚNICA permisiva, y por eso quitar la restrictiva no bastaba para
# que la fila ajena apareciera (hallazgo B9).
#
# La clase viene en la consulta porque el control P3 las necesita SEPARADAS
# (hallazgo 3 —ALTO— de la ronda 1 de Thibaut sobre el tramo 7, 30/11/2026).
# Quitándolas TODAS a la vez se medía el efecto CONJUNTO, no cuál separaba, y
# quedaba este verde falso concreto: si la restrictiva de `organizacion` pasara
# a `USING (true)` —ineficaz— mientras su permisiva propia siguiera filtrando,
# los casos normales seguirían viendo cero filas ajenas, el control quitaría la
# permisiva que de verdad filtraba, vería la fila ajena y pasaría en verde con
# la restrictiva sin separar nada.
SEPARACION_POR_CLASE = """
SELECT schemaname || '.' || tablename, permissive, policyname
FROM pg_policies
WHERE schemaname NOT IN ({ajenos}) AND qual LIKE '%es_mi_organizacion%'
ORDER BY 1, 2, 3;
"""

LADOS = ("a", "b")
EL_OTRO = {"a": "b", "b": "a"}
# Dos personas por organización: la dirección, que además supervisa, y un
# consultor. Son dos porque una asignación exige consultor y supervisor
# distintos, y la dirección necesita a alguien a quien supervisar.
PAPELES = ("dir", "cons")
ROLES = (("dir", "direccion"), ("dir", "supervisor"), ("cons", "consultor"))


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


def del_catalogo(consulta: str) -> list:
    """Corre una consulta al catálogo con la lista de esquemas ajenos puesta."""
    ajenos = ", ".join(f"'{e}'" for e in ESQUEMAS_AJENOS)
    r = psql(consulta.format(ajenos=ajenos))
    if r.returncode != 0:
        raise SystemExit(f"no se pudo leer el catálogo: {primera(r.stderr)}")
    return [linea.split("\t") for linea in r.stdout.strip().splitlines() if linea.strip()]


def cuantas(tabla: str, organizacion: str) -> str:
    """Cuántas filas de esa organización ve quien consulta, tabla por tabla."""
    columna = "id" if tabla == SIN_COLUMNA else "organizacion_id"
    return f"select count(*) from {tabla} where {columna} = '{organizacion}';"


class Escenario:
    """Las dos organizaciones con dato en todas las tablas, y los pases.

    El escenario no existe en la base: es el texto SQL que lo crea, y que cada
    caso vuelve a correr dentro de su propia transacción, que se deshace.
    """

    def __init__(self):
        self.org = {lado: str(uuid.uuid4()) for lado in LADOS}
        self.cliente = {lado: str(uuid.uuid4()) for lado in LADOS}
        self.asignacion = {lado: str(uuid.uuid4()) for lado in LADOS}
        self.gente = {}
        self.claims = {}
        # Una cuenta aparte para el caso de la sesión cerrada: cerrarla de
        # verdad deja su pase inservible, y no debe arrastrar a los demás casos.
        self.cerrada = None

    # ---- preparación: lo único que se escribe de verdad son las cuentas ----

    def crear_cuentas(self) -> None:
        for lado in LADOS:
            for papel in PAPELES:
                ident, correo, clave = crear_cuenta()
                self.gente[(lado, papel)] = {"id": ident, "correo": correo, "clave": clave}
        for quien, datos in self.gente.items():
            self.claims[quien] = contenido(entrar(datos["correo"], datos["clave"]))
        ident, correo, clave = crear_cuenta()
        pase = entrar(correo, clave)
        self.cerrada = {"id": ident, "correo": correo, "clave": clave,
                        "claims": contenido(pase), "pase": pase}

    def cerrar_la_sesion(self) -> bool:
        """Cierra de verdad la sesión de la cuenta aparte. Su pase sigue sin expirar."""
        codigo, _ = api("POST", "/auth/v1/logout?scope=local", {}, pase=self.cerrada["pase"])
        return codigo in (204, 200)

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])
        if self.cerrada:
            quitar_cuenta(self.cerrada["id"])

    # ---- el escenario, como SQL ----

    def setup(self, desactivar=None, con_sesion_cerrada: bool = False) -> str:
        """Las dos organizaciones con dato en las ocho tablas.

        `desactivar` es una persona que queda con `activo` en falso.
        `con_sesion_cerrada` añade la cuenta aparte como dirección de A.
        """
        personas = dict(self.gente)
        usuarios = [
            f"('{d['id']}', '{self.org[lado]}', '{papel}-{lado}', '{d['correo']}', '+507 6000-0000')"
            for (lado, papel), d in personas.items()
        ]
        roles = [
            f"('{self.gente[(lado, papel)]['id']}', '{self.org[lado]}', '{rol}')"
            for lado in LADOS for papel, rol in ROLES
        ]
        if con_sesion_cerrada:
            usuarios.append(
                f"('{self.cerrada['id']}', '{self.org['a']}', 'sesion-cerrada', "
                f"'{self.cerrada['correo']}', '+507 6000-0000')")
            roles.append(f"('{self.cerrada['id']}', '{self.org['a']}', 'direccion')")

        lineas = [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{self.org['a']}', 'Organización A {self.org['a']}', 'America/Panama'), "
            f"('{self.org['b']}', 'Organización B {self.org['b']}', 'America/Lima');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(usuarios) + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            + ", ".join(roles) + ";",
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{self.cliente['a']}', '{self.org['a']}', 'Cliente A', 'America/Panama'), "
            f"('{self.cliente['b']}', '{self.org['b']}', 'Cliente B', 'America/Lima');",
            "insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
            "cliente_id, inicio, hora_inicio, hora_fin) values "
            + ", ".join(
                f"('{self.asignacion[lado]}', '{self.org[lado]}', "
                f"'{self.gente[(lado, 'cons')]['id']}', '{self.gente[(lado, 'dir')]['id']}', "
                f"'{self.cliente[lado]}', current_date - 30, '08:00', '17:00')"
                for lado in LADOS) + ";",
            # La fecha la pone la zona del CLIENTE, no `current_date`: el día del
            # servidor y el del cliente no son el mismo desde la medianoche UTC.
            "insert into public.aviso_inicio (id, organizacion_id, asignacion_id, fecha, recibido_en) "
            "select gen_random_uuid(), a.organizacion_id, a.id, "
            "(now() at time zone c.zona_horaria)::date, now() "
            "from public.asignacion a join public.cliente c on c.id = a.cliente_id "
            f"where a.id in ('{self.asignacion['a']}', '{self.asignacion['b']}');",
            "insert into public.no_reportado (id, organizacion_id, asignacion_id, fecha, "
            "detectado_en, minutos_retraso) "
            "select gen_random_uuid(), a.organizacion_id, a.id, "
            "(now() at time zone c.zona_horaria)::date, now(), 65 "
            "from public.asignacion a join public.cliente c on c.id = a.cliente_id "
            f"where a.id in ('{self.asignacion['a']}', '{self.asignacion['b']}');",
        ]
        # `parametro` no se siembra: sus dos filas por organización las crea el
        # disparador al insertar la organización. Que estén es lo que mide P2.
        if desactivar is not None:
            lineas.append("update public.usuario set activo = false where id = "
                          f"'{self.gente[desactivar]['id']}';")
        return "\n".join(lineas)

    # ---- consultar ----

    def como(self, claims: dict) -> str:
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(claims)}';\n")

    def leer(self, claims: dict, consultas: list, antes: str = "", **kw) -> list:
        """Corre varias consultas de una línea con ese pase, en una transacción que se deshace.

        `antes` corre con el rol de las migraciones, dentro de la misma
        transacción: es por donde el control P3 quita una regla.
        """
        sql = (f"begin;\n{self.setup(**kw)}\n{antes}\n{self.como(claims)}\n"
               + "\n".join(consultas) + "\nrollback;\n")
        r = psql(sql)
        if r.returncode != 0:
            return [f"error: {primera(r.stderr)}"] * len(consultas)
        lineas = r.stdout.splitlines()
        if len(lineas) != len(consultas):
            return [f"salida inesperada ({len(lineas)} líneas para {len(consultas)} consultas)"
                    ] * len(consultas)
        return lineas


def main() -> int:
    p = Prueba("prueba-separacion-datos")
    tablas = [fila[0] for fila in del_catalogo(CATALOGO)]
    # Todas las reglas restrictivas de cada tabla, no una. `dict()` colapsaba
    # los duplicados y se quedaba con la última, con un orden que además no
    # era total: cuál se quitaba quedaba al azar del motor, y quitar una de
    # dos deja la otra puesta (hallazgo B9). Ahora el control las quita todas.
    restrictivas = {}
    for _tabla, _politica in del_catalogo(RESTRICTIVAS):
        restrictivas.setdefault(_tabla, []).append(_politica)
    # Las de separación, partidas por clase: el control P3 quita primero unas
    # y después las otras, y por eso no puede tenerlas en una sola lista.
    sep_permisivas, sep_restrictivas = {}, {}
    for _tabla, _clase, _politica in del_catalogo(SEPARACION_POR_CLASE):
        destino = sep_restrictivas if _clase == "RESTRICTIVE" else sep_permisivas
        destino.setdefault(_tabla, []).append(_politica)

    # ------------------------------------------------------------------
    # 1. La lista del recorrido, antes de recorrerla
    # ------------------------------------------------------------------
    p.caso("P1 las tablas de negocio del catálogo son las conocidas "
           "(una que aparezca o desaparezca se decide a propósito)",
           tablas == sorted(TABLAS_CONOCIDAS),
           f"{len(tablas)} tablas · sobran {sorted(set(tablas) - set(TABLAS_CONOCIDAS))} · "
           f"faltan {sorted(set(TABLAS_CONOCIDAS) - set(tablas))}")

    # P1b: la lista de excepciones no puede nombrar algo que no está. Sin este
    # caso, una excepción se quedaría escrita después de borrarse su tabla y
    # seguiría sacando del recorrido a una tabla… que ya no existe — o peor, a
    # una futura que reutilizara el nombre.
    p.caso("P1b toda excepción declarada existe de verdad en el catálogo "
           "(una excepción huérfana saca del recorrido sin que nadie lo note)",
           set(SIN_DATO_DE_PERSONAS) <= set(tablas),
           f"declaradas {sorted(SIN_DATO_DE_PERSONAS)} · "
           f"no están {sorted(set(SIN_DATO_DE_PERSONAS) - set(tablas))}")

    # Desde aquí, el recorrido va sobre las tablas CON dato de personas. Las
    # otras llevan su propio control en la sección 2b.
    tablas = [t for t in tablas if t not in SIN_DATO_DE_PERSONAS]

    # Las cuentas se crean DENTRO del try (hallazgo B5): son nueve, y si falla
    # la novena el finally tiene que llevarse las ocho anteriores. Creadas
    # fuera, un fallo a mitad las dejaba en el servicio de autenticación.
    e = Escenario()
    try:
        e.crear_cuentas()
        # --------------------------------------------------------------
        # 2. Toda tabla tiene DATO en las dos organizaciones
        # --------------------------------------------------------------
        # Sin esto, una tabla nueva entra al recorrido y pasa «por vacío»: el
        # cero de la ajena se cumpliría solo porque no hay filas en ninguna.
        # Se mira con el rol de las migraciones, que ve todo: aquí no se está
        # probando ninguna regla, se está comprobando el escenario.
        conteos = psql(f"begin;\n{e.setup()}\n"
                       + "\n".join(f"select '{t}' || '\t' || "
                                   + ("count(*) filter (where id = '%s')" % e.org['a']
                                      if t == SIN_COLUMNA else
                                      "count(*) filter (where organizacion_id = '%s')" % e.org['a'])
                                   + " || '\t' || "
                                   + ("count(*) filter (where id = '%s')" % e.org['b']
                                      if t == SIN_COLUMNA else
                                      "count(*) filter (where organizacion_id = '%s')" % e.org['b'])
                                   + f" from {t};"
                                   for t in tablas)
                       + "\nrollback;\n")
        sin_dato = []
        if conteos.returncode != 0:
            sin_dato = [f"no se pudo contar: {primera(conteos.stderr)}"]
        else:
            for linea in conteos.stdout.strip().splitlines():
                tabla, en_a, en_b = linea.split("\t")
                if int(en_a) < 1 or int(en_b) < 1:
                    sin_dato.append(f"{tabla} (A={en_a}, B={en_b})")
        p.caso("P2 toda tabla del catálogo tiene dato sembrado en LAS DOS organizaciones "
               "(sin dato, el cero de la ajena no probaría nada)",
               not sin_dato, "todas con dato" if not sin_dato else f"sin dato: {sin_dato}")

        # --------------------------------------------------------------
        # 2b. Las tablas sin dato de personas: NADIE las lee
        # --------------------------------------------------------------
        # Es lo que sostiene su excepción del recorrido. Si alguna identidad
        # ganara `SELECT` aquí, la excepción pasaría de «no hay nada que
        # separar» a «hay algo y no lo estamos mirando», y este caso lo dice.
        for tabla in SIN_DATO_DE_PERSONAS:
            privilegios = psql(
                "select r.rol || '\t' || coalesce(string_agg(p.priv, ',' order by p.priv), 'ninguno')\n"
                "from (values ('anon'), ('authenticated'), ('service_role')) r(rol)\n"
                "left join (values ('SELECT'), ('INSERT'), ('UPDATE'), ('DELETE'),\n"
                "                  ('TRUNCATE'), ('TRIGGER'), ('REFERENCES')) p(priv)\n"
                f"  on has_table_privilege(r.rol, '{tabla}', p.priv)\n"
                "group by r.rol order by r.rol;\n")
            if privilegios.returncode != 0:
                p.caso(f"P2b.{tabla} ninguna identidad tiene privilegio sobre ella",
                       False, f"no se pudo consultar: {primera(privilegios.stderr)}")
                continue
            con_privilegio = [
                linea.replace("\t", ": ")
                for linea in privilegios.stdout.strip().splitlines()
                if linea.split("\t")[1] != "ninguno"
            ]
            p.caso(f"P2b.{tabla} NINGUNA identidad tiene privilegio sobre ella "
                   "(es lo que sostiene su excepción del recorrido)",
                   not con_privilegio,
                   "ninguna" if not con_privilegio else f"con privilegio: {con_privilegio}")

        # --------------------------------------------------------------
        # 3. El recorrido: la pareja de casos por tabla y por lado
        # --------------------------------------------------------------
        for lado in LADOS:
            otro = EL_OTRO[lado]
            claims = e.claims[(lado, "dir")]
            consultas = []
            for tabla in tablas:
                consultas.append(cuantas(tabla, e.org[lado]))
                consultas.append(cuantas(tabla, e.org[otro]))
            leido = e.leer(claims, consultas)
            for i, tabla in enumerate(tablas):
                propias, ajenas = leido[2 * i], leido[2 * i + 1]
                p.caso(f"S.{tabla}.{lado} la dirección de {lado.upper()} ve sus propias filas "
                       "(el positivo sin el que el cero de abajo no prueba nada)",
                       propias.isdigit() and int(propias) >= 1, f"{propias} filas")
                p.caso(f"N.{tabla}.{lado} la dirección de {lado.upper()} NO ve ninguna fila de "
                       f"{otro.upper()}",
                       ajenas == "0", f"{ajenas} filas")

        # --------------------------------------------------------------
        # 4. El control: que lo que corta sea la regla, no el vacío
        # --------------------------------------------------------------
        # Quitada la regla restrictiva de una tabla, dentro de la transacción
        # que se deshace, la misma consulta SÍ devuelve la fila ajena. Sin este
        # caso, los dieciséis ceros de arriba pasarían igual si la regla no
        # existiera y lo que ocultara las filas fuera otra cosa.
        # Corregido por el hallazgo B9: antes controlaba UNA tabla de ocho, y
        # las otras siete tenían sus ceros sin control. Ahora las ocho.
        sin_regla = [t for t in tablas if not restrictivas.get(t)]
        p.caso("P3a toda tabla de negocio tiene al menos una regla restrictiva que quitar "
               "(sin ella, el control de su tabla no quitaría nada y pasaría por vacío)",
               not sin_regla,
               f"{len(tablas) - len(sin_regla)} de {len(tablas)} tablas"
               + (f"; sin regla restrictiva {sin_regla}" if sin_regla else ""))

        # EL CONTROL VA EN DOS PASOS, y es lo que lo hace discriminar
        # (hallazgo 3 —ALTO— de la ronda 1 de Thibaut sobre el tramo 7).
        # Antes quitaba de golpe TODAS las reglas de separación y ponía una
        # permisiva abierta: con eso la fila ajena aparecía, sí, pero por el
        # efecto CONJUNTO de lo quitado — no quedaba probado que la restrictiva
        # fuera la causa del aislamiento.
        #
        #   PASO 1 (P3b) · se abren las PERMISIVAS y se MANTIENE la restrictiva.
        #     Se quitan las permisivas que separan y se añade una permisiva
        #     abierta, así que la capa permisiva deja pasar todo —las
        #     permisivas se combinan con O—. Si la fila ajena SIGUE OCULTA, lo
        #     único que puede estar ocultándola es la restrictiva. Ese cero es
        #     la medición que señala a la restrictiva, y es la que faltaba.
        #   PASO 2 (P3c) · se quita ADEMÁS la restrictiva. La fila tiene que
        #     APARECER. Esto cierra el razonamiento por los dos lados, porque
        #     además prueba que la permisiva abierta del paso 1 funcionaba: si
        #     no funcionara, aquí seguiría saliendo cero. Sin el paso 2, el cero
        #     del paso 1 podría venir de una capa permisiva cerrada; sin el
        #     paso 1, el uno del paso 2 podría venir de cualquiera de las dos.
        #
        # El verde falso que esto cierra: una restrictiva en `USING (true)` con
        # su permisiva propia filtrando pasaba el control viejo y suspende el
        # paso 1, porque al abrir las permisivas la fila ajena aparecería.
        for tabla in tablas:
            abrir_permisivas = "".join(f"drop policy {politica} on {tabla};\n"
                                       for politica in sep_permisivas.get(tabla, []))
            abrir_permisivas += (f"create policy control_abierto on {tabla} "
                                 "for select to authenticated using (true);\n")
            quitar_restrictivas = "".join(f"drop policy {politica} on {tabla};\n"
                                          for politica in sep_restrictivas.get(tabla, []))

            # Paso 1: la restrictiva PUESTA. La fila ajena sigue oculta.
            leido = e.leer(e.claims[("a", "dir")], [cuantas(tabla, e.org["b"])],
                           antes=abrir_permisivas)
            p.caso(f"P3b.{tabla} aislamiento de la restrictiva, paso 1: abiertas las permisivas "
                   "y PUESTA la restrictiva, la dirección de A NO ve filas de B",
                   leido[0] == "0",
                   f"{leido[0]} filas (se esperan 0: las oculta la restrictiva) · "
                   f"permisivas quitadas: {', '.join(sep_permisivas.get(tabla, [])) or '(ninguna)'}"
                   f" · restrictiva puesta: "
                   f"{', '.join(sep_restrictivas.get(tabla, [])) or '(ninguna)'}")

            # Paso 2: fuera también la restrictiva. La fila ajena aparece.
            leido = e.leer(e.claims[("a", "dir")], [cuantas(tabla, e.org["b"])],
                           antes=abrir_permisivas + quitar_restrictivas)
            p.caso(f"P3c.{tabla} aislamiento de la restrictiva, paso 2: quitada ADEMÁS la "
                   "restrictiva, la dirección de A SÍ ve filas de B",
                   leido[0].isdigit() and int(leido[0]) >= 1,
                   f"{leido[0]} filas (con las reglas puestas son 0) · quitadas: "
                   + (", ".join(sep_permisivas.get(tabla, [])
                                + sep_restrictivas.get(tabla, [])) or "(ninguna)"))

        # --------------------------------------------------------------
        # 5. El usuario desactivado, con el pase que conserva
        # --------------------------------------------------------------
        # Escenario «usuario desactivado con pase vigente» del requisito. No es
        # que no vea las ajenas: no ve NINGUNA, tampoco las suyas.
        leido = e.leer(e.claims[("a", "dir")],
                       [cuantas(tabla, e.org["a"]) for tabla in tablas],
                       desactivar=("a", "dir"))
        for tabla, visto in zip(tablas, leido):
            p.caso(f"X.{tabla} la dirección de A desactivada, con su pase todavía vigente, "
                   "no ve ninguna fila de su propia organización",
                   visto == "0", f"{visto} filas")

        # --------------------------------------------------------------
        # 6. La sesión cerrada, con el pase que todavía no expira
        # --------------------------------------------------------------
        # Escenario «pase de una sesión cerrada o vencida». La sesión se cierra
        # de verdad, por el servicio; el pase sigue sin expirar.
        #
        # Control de Y, por el hallazgo B3 de la revisión interna del tramo 7.
        # Las ocho celdas de Y son CEROS, y un cero no dice por qué es cero:
        # la misma cuenta, con la sesión abierta, también vería cero si no
        # tuviera fila en `public.usuario`, si la siembra no hubiera corrido o
        # si la consulta estuviera mal escrita. Este caso corre ANTES de
        # cerrar la sesión, con la MISMA cuenta, el MISMO pase y la MISMA
        # siembra: si no viera filas aquí, los ocho ceros de abajo no probarían
        # nada. Es la regla que este fichero ya se impone —ningún cero sin su
        # control— aplicada al único bloque que se había quedado sin él.
        abierta = e.leer(e.cerrada["claims"],
                         [cuantas(tabla, e.org["a"]) for tabla in tablas],
                         con_sesion_cerrada=True)
        sin_dato = [t for t, v in zip(tablas, abierta) if v != "0" and v.isdigit() and int(v) > 0]
        p.caso("P4 control de Y: la cuenta aparte, con la sesión TODAVÍA abierta, "
               "sí ve filas de su organización en las ocho tablas",
               len(sin_dato) == len(tablas),
               f"{len(sin_dato)} de {len(tablas)} tablas con filas visibles"
               + ("" if len(sin_dato) == len(tablas)
                  else f"; sin filas {[t for t in tablas if t not in sin_dato]} "
                       f"→ {dict(zip(tablas, abierta))}"))

        p.caso("Y0 la sesión de la cuenta aparte se cerró de verdad en el servicio",
               e.cerrar_la_sesion(), "cerrada")
        leido = e.leer(e.cerrada["claims"],
                       [cuantas(tabla, e.org["a"]) for tabla in tablas],
                       con_sesion_cerrada=True)
        for tabla, visto in zip(tablas, leido):
            p.caso(f"Y.{tabla} una dirección de A que cerró su sesión, con el pase que "
                   "todavía no expira, no ve ninguna fila de su propia organización",
                   visto == "0", f"{visto} filas")

        # --------------------------------------------------------------
        # 7. La dirección tampoco cruza por el identificador de la fila
        # --------------------------------------------------------------
        # Escenario «la dirección tampoco cruza»: no por un filtro de
        # organización, sino pidiendo la fila ajena por su propio identificador,
        # que es como la pediría quien ya lo conoce.
        leido = e.leer(e.claims[("a", "dir")], [
            f"select count(*) from public.cliente where id = '{e.cliente['b']}';",
            f"select count(*) from public.cliente where id = '{e.cliente['a']}';",
        ])
        p.caso("D1 la dirección de A pide el cliente de B por su identificador y no lo recibe",
               leido[0] == "0", f"{leido[0]} filas")
        p.caso("D2 control de D1: el mismo tipo de consulta sobre su propio cliente sí lo recibe",
               leido[1] == "1", f"{leido[1]} filas")
    finally:
        e.quitar_cuentas()

    # El cierre mira la limpieza (hallazgo B5). Ver el comentario gemelo en
    # `prueba-matriz-permisos.py`: la constancia existía y nadie la consultaba.
    sucias = limpieza_incompleta()
    if sucias:
        resultado = p.cierre()
        print("prueba-separacion-datos: ROJO por la limpieza, no por los casos — "
              f"quedó sin hacer: {', '.join(sucias)}.")
        return 1 if resultado == 0 else resultado
    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
