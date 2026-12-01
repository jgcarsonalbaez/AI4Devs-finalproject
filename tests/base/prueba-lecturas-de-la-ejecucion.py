#!/usr/bin/env python3
"""
Prueba con datos de las cinco operaciones por las que lee la ejecución
recurrente, y del turno (HU-07.3, tramo 8).
Origen: openspec/specs/no-reportados/spec.md, requisitos «Ejecución
recurrente» (HU-07.CA-1, CA-15, RNF-3, D-51) y «Protección de la ejecución
recurrente» (punto E-6, puntos 4 y 5).
Decisión que las manda: **D-126**, aprobada por la Dirección el 01/12/2026.

**QUÉ MIDE ESTA SUITE, Y POR QUÉ NO LO MIDE NINGUNA OTRA.** Los envoltorios de
`lib/datos/separacion.ts` se prueban contra un cliente falso
(`tests/unit/separacion-sistema.test.ts`): ahí se comprueba que el código
NOMBRE la organización y que lea bien lo que vuelve. Lo que un cliente falso no
puede decir es si la operación de verdad **devuelve solo las filas de la
organización que se le pide**, ni si la credencial del sistema puede
ejecutarla, ni si el turno excluye. Eso pide el motor, y es esto.

⚠️ **PARA ESTA CREDENCIAL NO HAY SEGUNDA CAPA, Y DE AHÍ SALE EL VALOR DE LA
SUITE.** `service_role` tiene `rolbypassrls` (medido el 01/12/2026), así que
las reglas de las tablas no la cortan: lo único que separa las organizaciones
es el `WHERE` de cada operación. En las demás tablas, un filtro que faltara lo
taparía la regla de la base; aquí no lo taparía nada, lo dejaría pasar. Por eso
cada operación lleva su positivo —ve lo suyo— y su negativo —no ve lo ajeno—,
con datos sembrados en DOS organizaciones: sin dato en las dos, el cero de la
ajena se cumpliría solo porque no hay filas en ninguna parte.

**LO QUE ESTA SUITE NO PRUEBA.** El recorrido, que vive en
`lib/no-reportado/orquestacion.ts` y se prueba en
`tests/unit/orquestacion.test.ts`. Ni el cálculo, que es D-124 y vive en la
regla. Ni dos llamadas de verdad simultáneas sobre el mismo turno: eso pide
dos sesiones a la vez, y son los casos P3, P4 y N2 de
`tests/base/prueba-candados-concurrencia.py`. Aquí el turno se ejercita en
secuencia, que es lo que caza si caduca mal o si deja pasar a dos.
*Corregido el 01/12/2026: esta frase ya citaba aquel archivo cuando no tenía
ningún caso del turno (hallazgo 3 —ALTO— de la ronda 1 de Thibaut sobre el
tramo 8). Los casos se escribieron entonces y se vieron en rojo contra un turno
que retomaba siempre.*

**Nada queda escrito en la base.** Cada caso corre en una transacción que se
deshace. Lo único que se crea de verdad son las cuentas del servicio de
autenticación —la base exige que el correo del usuario sea el de su cuenta—, y
se quitan al terminar.

Uso:  python3 tests/base/prueba-lecturas-de-la-ejecucion.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql  # noqa: E402
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

PERSONAS = ("cons1", "sup1")

# Las cinco firmas, tal como la migración las crea. Se escriben aquí, no se
# derivan: si una cambia, esta suite lo dice en vez de adaptarse en silencio.
FIRMAS = (
    "public.organizaciones_de_la_ejecucion()",
    "public.asignaciones_de_la_organizacion(uuid)",
    "public.movimientos_de_la_organizacion(uuid,date,date)",
    "public.tomar_turno_de_la_organizacion(uuid,integer)",
    "public.soltar_turno_de_la_organizacion(uuid)",
)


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
    """DOS organizaciones completas: es lo que hace que el cero signifique algo."""

    def __init__(self):
        self.org = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
        self.cliente = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
        self.asignacion = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
        self.gente = {}
        self.claims = {}

    def crear_cuentas(self) -> None:
        for lado in ("a", "b"):
            for quien in PERSONAS:
                ident, correo, clave = crear_cuenta()
                self.gente[(lado, quien)] = {"id": ident, "correo": correo, "clave": clave}
        for llave, datos in self.gente.items():
            self.claims[llave] = contenido(entrar(datos["correo"], datos["clave"]))

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])

    def _de_un_lado(self, lado: str, zona: str, zona_del_cliente: str = None) -> list:
        """`zona_del_cliente` distinta de `zona` deja ver de qué tabla sale la zona."""
        zona_del_cliente = zona_del_cliente or zona
        org, cli, asg = self.org[lado], self.cliente[lado], self.asignacion[lado]
        cons = self.gente[(lado, "cons1")]
        sup = self.gente[(lado, "sup1")]
        return [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{org}', 'Organización {org}', '{zona}');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(f"('{d['id']}', '{org}', '{q}', '{d['correo']}', '+507 6000-0000')"
                        for q, d in ((k[1], v) for k, v in self.gente.items() if k[0] == lado))
            + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            f"('{cons['id']}', '{org}', 'consultor'), ('{sup['id']}', '{org}', 'supervisor');",
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{cli}', '{org}', 'Cliente de {lado.upper()}', '{zona_del_cliente}');",
            "insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
            "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
            f"('{asg}', '{org}', '{cons['id']}', '{sup['id']}', '{cli}', current_date - 30, "
            "null, '08:00', '17:00');",
            # Parámetros: A con los dos, y uno de ellos con una vigencia FUTURA,
            # para que la operación tenga que devolver las dos filas y sea el
            # código —no la base— quien elija la vigente (D-124).
            "insert into public.parametro (organizacion_id, clave, valor, vigente_desde) values "
            f"('{org}', 'margen_minutos', 30, current_date - 10), "
            f"('{org}', 'intervalo_minutos', 5, current_date - 10), "
            f"('{org}', 'margen_minutos', 45, current_date + 10);",
            "insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en) "
            f"values ('{org}', '{asg}', current_date, now());",
            "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, "
            "detectado_en, minutos_retraso) values "
            f"('{org}', '{asg}', current_date - 1, now() - interval '1 day', 65);",
        ]

    def setup(self, sin_parametros_en_b: bool = False) -> str:
        # El cliente de A en OTRA zona que su organización: sin eso P4 no podría
        # distinguir la zona del cliente de la de la organización (hallazgo 11
        # —MEDIO— de la ronda 1 de Thibaut sobre el tramo 8). Bogotá, como
        # Panamá y Lima, no tiene cambio de hora.
        lineas = self._de_un_lado("a", "America/Panama", "America/Bogota")
        lineas += self._de_un_lado("b", "America/Lima")
        if sin_parametros_en_b:
            lineas.append(f"delete from public.parametro where organizacion_id = '{self.org['b']}';")
        return "\n".join(lineas)

    def piel(self, quien) -> str:
        """Con qué identidad corre el caso.

        `quien` es None (sin sesión), "sistema" (la credencial), o la pareja
        (lado, persona) — por ejemplo ("a", "cons1")—. La pareja NO se
        simplifica a la persona a secas: hay un cons1 en cada organización, y
        cuál de los dos pregunta es justo lo que distingue el positivo del
        negativo en esta suite.
        """
        if quien is None:
            return "set local role anon;\n"
        if quien == "sistema":
            return "set local role service_role;\n"
        if quien not in self.claims:
            raise KeyError(
                f"«{quien}» no es una identidad de este escenario. Se espera None, «sistema» "
                f"o una pareja (lado, persona), por ejemplo ('a', 'cons1'). Hay: "
                f"{sorted(self.claims)}")
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(self.claims[quien])}';\n")

    def correr(self, consultas: str, quien="sistema", **kw):
        """Corre las consultas con una identidad, dentro de una transacción.

        ⚠️ **SIN `detener_en_error=False`, Y ES LO QUE HACE QUE LOS NEGATIVOS
        SIGNIFIQUEN ALGO.** Con esa bandera puesta, psql sigue adelante tras un
        error y termina devolviendo 0, así que `rechazo()` —que mira el código
        de salida— leía «no se detuvo» en TODOS los casos que sí se detenían:
        diecinueve rojos que no eran del código sino del arnés, medidos el
        01/12/2026. Es la familia de falla que más caro sale: un control que
        aparenta medir y mide al revés.
        """
        sql = f"begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{consultas}\nrollback;\n"
        return psql(sql)


def primera(texto: str) -> str:
    return texto.strip().splitlines()[0] if texto.strip() else "(sin mensaje)"


def catalogo(consulta: str) -> str:
    """Una consulta al catálogo que NO tumba la suite si la función no existe."""
    r = psql(consulta, detener_en_error=False)
    if r.returncode != 0 or not r.stdout.strip():
        return f"no se pudo leer el catálogo: {primera(r.stderr)}"
    return r.stdout.strip()


def rechazo(r, motivo: str = None):
    """¿La llamada se detuvo, y con nuestras palabras?"""
    if r.returncode == 0:
        return False, f"la operación NO se detuvo: devolvió «{r.stdout.strip()}»"
    error = primera(r.stderr)
    if motivo and motivo.lower() not in error.lower():
        return False, f"se detuvo, pero no por «{motivo}»: {error}"
    return True, error


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    p = Prueba("Lecturas de la ejecución recurrente (HU-07.3)")
    e = Escenario()
    try:
        e.crear_cuentas()

        # ==============================================================
        # 1. Las cinco existen, con sus propiedades. Sin esto, un fallo de
        #    abajo se leería como «la operación filtra mal» cuando sería
        #    «la operación no está».
        # ==============================================================
        for firma in FIRMAS:
            # Las tres propiedades se piden ya traducidas a palabras nuestras,
            # en vez de dejar que el motor elija cómo escribir un booleano:
            # `prosecdef::text` da «true», no «t», y un esperado escrito a ojo
            # como «t» falla por la forma del texto y no por la propiedad, que
            # es un rojo que no enseña nada (medido el 01/12/2026).
            propiedades = catalogo(
                "select case when p.oid is null then '(no existe)' else "
                "  p.provolatile::text"
                "  || case when p.prosecdef then '|definer' else '|INVOKER' end"
                "  || case when p.proisstrict then '|STRICT' else '|sin-strict' end"
                # El `search_path` fijado, que es la cuarta propiedad de una
                # función DEFINER y faltaba (hallazgo 7 —ALTO— de la ronda 1
                # del tramo 8): sin él, un nombre sin esquema del cuerpo podría
                # resolverse a otro objeto con los privilegios del dueño.
                "  || '|' || coalesce(array_to_string(p.proconfig, ','), 'sin search_path') end "
                f"from (select to_regprocedure('{firma}') as oid) q "
                "left join pg_proc p on p.oid = q.oid;")
            esperado = ('v|definer|sin-strict|search_path=""' if "turno" in firma
                        else 's|definer|sin-strict|search_path=""')
            p.caso(f"P1.{firma} existe, con su volatilidad, DEFINER, sin STRICT y search_path vacío",
                   propiedades == esperado,
                   f"esperado {esperado} · encontrado {propiedades}")

            # La matriz de quién la ejecuta, completa: las dos identidades de
            # personas NO, la credencial del sistema SÍ. Estaba a medias —un
            # rol en unas, ninguno en `soltar_turno`— (hallazgo 2 —ALTO— de la
            # ronda 1 del tramo 8). Es una prueba de LÍMITE: lee el catálogo.
            privilegios = catalogo(
                f"select has_function_privilege('anon', '{firma}', 'execute')::text || '|' "
                f"|| has_function_privilege('authenticated', '{firma}', 'execute')::text || '|' "
                f"|| has_function_privilege('service_role', '{firma}', 'execute')::text;")
            p.caso(f"N17.{firma} LÍMITE · no la ejecutan anon ni authenticated; sí la credencial "
                   "del sistema", privilegios == "false|false|true",
                   f"anon|authenticated|service_role = {privilegios}")

        # Lo que devuelve la única operación sin filtro de organización, columna
        # por columna: ninguna de persona (hallazgo 5 —ALTO— de la ronda 1 del
        # tramo 8). P2 miraba tres columnas y habría pasado con una columna de
        # persona añadida; esto la caza, sea cual sea su nombre.
        devuelve = catalogo("select pg_get_function_result("
                            "'public.organizaciones_de_la_ejecucion()'::regprocedure);")
        esperado = ("TABLE(organizacion_id uuid, zona_horaria text, clave text, valor integer, "
                    "vigente_desde date)")
        p.caso("P13 LÍMITE · organizaciones_de_la_ejecucion devuelve exactamente cinco columnas, "
               "y ninguna es de persona", devuelve == esperado, devuelve)

        # ==============================================================
        # 2. organizaciones_de_la_ejecucion: la única sin organización
        # ==============================================================
        # El conteo de filas NO se clava: cada organización nace con dos
        # parámetros que le pone el disparador
        # `organizacion_parametros_de_arranque` (migración 20261129011200), así
        # que a los 3 que siembra esta suite se suman esos 2 y salen 5 por
        # lado. **Medido, no supuesto, el 01/12/2026:** este caso se escribió
        # esperando 6 en total y el motor devolvió 10.
        # Clavar «10» sería atar la suite a cuántos parámetros de arranque haya
        # hoy, y eso la pondría roja el día que se añada uno sin que nada esté
        # mal. Se comprueba lo que el caso de verdad sostiene: que salen LAS
        # DOS organizaciones, con su zona, y que la fila de vigencia FUTURA
        # viene incluida — porque elegir la vigente es del código (D-124), no
        # de la operación.
        r = e.correr(
            "select count(distinct organizacion_id)::text"
            " || '|' || count(*) filter (where vigente_desde > current_date)::text"
            " || '|' || count(distinct zona_horaria)::text "
            "from public.organizaciones_de_la_ejecucion() "
            f"where organizacion_id in ('{e.org['a']}', '{e.org['b']}');")
        p.caso("P2 devuelve LAS DOS organizaciones con su zona, e incluye la fila de vigencia "
               "FUTURA sin elegir por nosotros (D-124: elegir la vigente es del código)",
               r.returncode == 0 and r.stdout.strip() == "2|2|2",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            "select count(*)::text from public.organizaciones_de_la_ejecucion() "
            f"where organizacion_id = '{e.org['b']}' and clave is null;",
            sin_parametros_en_b=True)
        p.caso("P3 una organización SIN parámetros aparece igual, con los campos del parámetro "
               "en nulo (hay que poder NOMBRARLA como fallida)",
               r.returncode == 0 and r.stdout.strip() == "1",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr("select count(*)::text from public.organizaciones_de_la_ejecucion();",
                     quien=("a", "cons1"))
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N1 una persona con sesión NO la puede ejecutar (es una lectura sin filtro de "
               "organización)", ok, detalle)

        r = e.correr("select count(*)::text from public.organizaciones_de_la_ejecucion();",
                     quien=None)
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N2 sin sesión tampoco", ok, detalle)

        # ==============================================================
        # 3. asignaciones_de_la_organizacion: el positivo y el negativo
        # ==============================================================
        # La zona se LEE: el caso lo prometía y su consulta no la miraba
        # (hallazgo 11 —MEDIO— de la ronda 1 del tramo 8). Bogotá es la del
        # cliente; Panamá, la de su organización: una operación que devolviera
        # la de la organización da rojo aquí.
        r = e.correr(
            "select count(*)::text || '|' || coalesce(max(alias_del_cliente), '-') "
            "|| '|' || coalesce(max(zona_horaria_del_cliente), '-') "
            f"from public.asignaciones_de_la_organizacion('{e.org['a']}');")
        p.caso("P4 ve la asignación de A, con el alias y la zona de su cliente",
               r.returncode == 0 and r.stdout.strip() == "1|Cliente de A|America/Bogota",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            "select count(*) filter (where asignacion_id = '%s')::text "
            f"from public.asignaciones_de_la_organizacion('{e.org['a']}');"
            % e.asignacion["b"])
        p.caso("N3 pidiendo A no aparece NINGUNA fila de B "
               "(y aquí no hay regla de la base que lo tape: el filtro es la única capa)",
               r.returncode == 0 and r.stdout.strip() == "0",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr("select count(*)::text from public.asignaciones_de_la_organizacion(null);")
        ok, detalle = rechazo(r, "sin nombrar la organización")
        p.caso("N4 un nulo NO significa «todas»: se detiene con NUESTRO mensaje", ok, detalle)

        r = e.correr(
            f"select count(*)::text from public.asignaciones_de_la_organizacion('{uuid.uuid4()}');")
        p.caso("P5 una organización que no existe devuelve cero filas, igual que una vacía "
               "(D-67: lo ajeno y lo inexistente responden igual)",
               r.returncode == 0 and r.stdout.strip() == "0",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            f"select count(*)::text from public.asignaciones_de_la_organizacion('{e.org['a']}');",
            quien=("a", "sup1"))
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N5 una persona con sesión no la ejecuta: devolvería las asignaciones de la "
               "organización que le pidieran, saltándose las reglas", ok, detalle)

        # ==============================================================
        # 4. movimientos_de_la_organizacion: los dos tipos y el rango
        # ==============================================================
        r = e.correr(
            "select string_agg(tipo || ':' || count::text, ' ' order by tipo) from ("
            "  select tipo, count(*) as count from public.movimientos_de_la_organizacion("
            f"    '{e.org['a']}', current_date - 1, current_date) group by tipo) q;")
        p.caso("P6 devuelve los dos tipos del rango, con su etiqueta: un aviso de hoy y un "
               "no reportado de ayer",
               r.returncode == 0 and r.stdout.strip() == "aviso:1 no-reportado:1",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            "select count(*)::text from public.movimientos_de_la_organizacion("
            f"  '{e.org['a']}', current_date, current_date);")
        p.caso("P7 el rango acota de verdad: pidiendo solo hoy, el no reportado de ayer no sale",
               r.returncode == 0 and r.stdout.strip() == "1",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            "select count(*) filter (where asignacion_id = '%s')::text "
            "from public.movimientos_de_la_organizacion('%s', current_date - 1, current_date);"
            % (e.asignacion["b"], e.org["a"]))
        p.caso("N6 pidiendo A no sale ningún movimiento de B",
               r.returncode == 0 and r.stdout.strip() == "0",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            "select count(*)::text from public.movimientos_de_la_organizacion("
            f"  '{e.org['a']}', current_date, current_date - 1);")
        ok, detalle = rechazo(r, "al revés")
        p.caso("N7 un rango al revés se detiene: no se reordena ni se devuelve vacío, porque un "
               "vacío haría que se reporte a quien SÍ avisó", ok, detalle)

        r = e.correr(
            "select count(*)::text from public.movimientos_de_la_organizacion("
            f"  '{e.org['a']}', null, current_date);")
        ok, detalle = rechazo(r, "primer día del rango")
        p.caso("N8 un nulo en el rango se detiene con nuestro mensaje", ok, detalle)

        r = e.correr(
            "select count(*)::text from public.movimientos_de_la_organizacion("
            f"  '{e.org['a']}', current_date, current_date);",
            quien=("a", "cons1"))
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N9 una persona con sesión no la ejecuta "
               "(en aviso_inicio NINGUNA identidad tiene SELECT por privilegio)", ok, detalle)

        # ==============================================================
        # 5. El turno: el punto 5 de «Protección de la ejecución recurrente»
        # ==============================================================
        # ⚠️ LOS BOOLEANOS SE COMPARAN CON «true» Y «false», no con «t» y «f»:
        # es como los escribe este psql, y escribirlo a ojo del otro modo pone
        # el caso rojo por la forma del texto y no por la propiedad (medido el
        # 01/12/2026, el mismo tropiezo que P1).
        r = e.correr(
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text || '|' || "
            f"       public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;")
        p.caso("P8 el primero se queda con el turno y el SEGUNDO NO: una organización no se "
               "procesa dos veces a la vez (punto 5)",
               r.returncode == 0 and r.stdout.strip() == "true|false",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.correr(
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text || '|' || "
            f"       public.tomar_turno_de_la_organizacion('{e.org['b']}', 15)::text;")
        p.caso("P9 el turno es POR organización: tener el de A no bloquea el de B",
               r.returncode == 0 and r.stdout.strip() == "true|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        # `soltar_turno_de_la_organizacion` devuelve `void`, que NO es nulo: un
        # `select … is null` da «false» y no prueba nada. Lo que prueba que
        # soltó es que el turno se pueda volver a tomar, así que es eso lo que
        # se mira (medido el 01/12/2026: el `is null` daba «f» y el caso caía
        # por la pregunta, no por el comportamiento).
        r = e.correr(
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;\n"
            f"select public.soltar_turno_de_la_organizacion('{e.org['a']}');\n"
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;")
        tomas = [l for l in r.stdout.strip().splitlines() if l.strip() != ""]
        p.caso("P10 soltado, el turno se vuelve a tomar",
               r.returncode == 0 and tomas == ["true", "true"],
               "|".join(tomas) if r.returncode == 0 else primera(r.stderr))

        # La caducidad, medida de verdad: se envejece la fila del turno y el
        # siguiente lo retoma. Sin este caso, un turno que no caducara dejaría
        # a su organización sin procesar para siempre después de una caída, y
        # nada lo diría.
        r = e.correr(
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;\n"
            "reset role;\n"
            "update public.turno_de_ejecucion set tomado_en = tomado_en - interval '16 minutes' "
            f"where organizacion_id = '{e.org['a']}';\n"
            "set local role service_role;\n"
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;")
        p.caso("P11 un turno MÁS VIEJO que su caducidad se retoma: una llamada que se cayó sin "
               "soltarlo no deja a su organización fuera para siempre",
               r.returncode == 0 and r.stdout.strip().split("\n") == ["true", "true"],
               r.stdout.strip().replace("\n", "|") if r.returncode == 0 else primera(r.stderr))

        # Y el control del caso anterior: que el «t» de arriba venga de la
        # caducidad y no de que el turno nunca excluya. Mismo montaje, sin
        # envejecer la fila más allá del plazo.
        r = e.correr(
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;\n"
            "reset role;\n"
            "update public.turno_de_ejecucion set tomado_en = tomado_en - interval '5 minutes' "
            f"where organizacion_id = '{e.org['a']}';\n"
            "set local role service_role;\n"
            f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;")
        p.caso("N10 control de P11: un turno que NO ha caducado sigue sin dejar pasar al segundo",
               r.returncode == 0 and r.stdout.strip().split("\n") == ["true", "false"],
               r.stdout.strip().replace("\n", "|") if r.returncode == 0 else primera(r.stderr))

        r = e.correr(f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 0)::text;")
        ok, detalle = rechazo(r, "entero positivo")
        p.caso("N11 una caducidad de cero se detiene: el turno nacería caducado y dos "
               "ejecuciones procesarían a la vez", ok, detalle)

        r = e.correr(f"select public.tomar_turno_de_la_organizacion('{uuid.uuid4()}', 15)::text;")
        ok, detalle = rechazo(r)
        p.caso("N12 el turno de una organización que no existe se detiene (lo corta su llave "
               "ajena): no es «no», es un dato que no se entiende", ok, detalle)

        r = e.correr(f"select public.soltar_turno_de_la_organizacion('{e.org['a']}');")
        p.caso("P12 soltar un turno que nadie tenía NO es un error: la situación final es la misma",
               r.returncode == 0,
               "no se quejó" if r.returncode == 0 else primera(r.stderr))

        r = e.correr("select public.soltar_turno_de_la_organizacion(null);")
        ok, detalle = rechazo(r, "sin nombrar la organización")
        p.caso("N13b soltar con un nulo SÍ se detiene: esconder a quien llama con un dato roto "
               "es distinto de soltar lo que ya estaba soltado", ok, detalle)

        r = e.correr(f"select public.tomar_turno_de_la_organizacion('{e.org['a']}', 15)::text;",
                     quien=("a", "cons1"))
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N13 una persona con sesión no toma turnos: podría bloquear la ejecución de una "
               "organización entera", ok, detalle)

        # ==============================================================
        # 6. LA FRONTERA DE D-126, contra el motor
        # ==============================================================
        r = e.correr(f"select count(*)::text from public.organizacion where id = '{e.org['a']}';")
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N14 LA FRONTERA: la credencial del sistema NO puede leer public.organizacion "
               "por su cuenta, solo por la operación", ok, detalle)

        for tabla in ("parametro", "asignacion", "cliente", "aviso_inicio"):
            r = e.correr(f"select count(*)::text from public.{tabla};")
            ok, detalle = rechazo(r, "permission denied")
            p.caso(f"N15.{tabla} tampoco public.{tabla}", ok, detalle)

        r = e.correr(f"select count(*)::text from public.turno_de_ejecucion;")
        ok, detalle = rechazo(r, "permission denied")
        p.caso("N16 ni la tabla del turno: se toma por la operación, no leyéndola", ok, detalle)

    finally:
        e.quitar_cuentas()

    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
