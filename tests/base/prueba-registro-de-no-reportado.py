#!/usr/bin/env python3
"""
Prueba con datos de la operación que escribe el no reportado (HU-07.3, tramo 8).
Origen: openspec/specs/no-reportados/spec.md, requisitos «Clasificación de no
reportados» (el candado compartido y la condición 3), «Un no reportado por
asignación y día» (HU-07.CA-6, RF-10) y «Ejecución recurrente» (HU-07.CA-1,
CA-15); openspec/specs/aviso-inicio/spec.md, «Registrar el aviso» (HU-07.CA-20).

**POR QUÉ ESTA OPERACIÓN EXISTE, QUE NO ES PARA ESCRIBIR.** La credencial del
sistema ya tiene `INSERT` en `public.no_reportado` y se salta las reglas de la
base (medido el 01/12/2026: `service_role` tiene `rolbypassrls`), así que
podría insertar sin ninguna función. Lo que NO puede hacer desde el cliente
oficial es lo que el requisito exige: **cada asignación en su propia
transacción**, **con el candado** que comparte con el registro del aviso, y
**leyendo los avisos dentro de esa transacción** —la condición 3 es la
excepción al instante único—. Eso solo se puede hacer dentro del motor. La
operación existe por el candado y por la lectura, no por el permiso.
*(Así era al escribirse, el 01/12/2026. **Desde D-129**
—`20261201231500_marca_de_notificado`— la credencial del sistema **ya no
tiene** `SELECT`, `INSERT` ni `UPDATE` sobre `public.no_reportado`, así que hoy
la operación es además la única vía por la que se escribe un no reportado. Lo
fija la validación de esa migración. Revisión interna de las correcciones del
tramo 8, MEDIO-3.)*

**EL REPARTO ES EL MISMO QUE FIJÓ D-124, visto desde el otro lado.** El cálculo
—si el margen venció, si es día laborable, si la asignación está vigente,
cuántos minutos de retraso— vive en `lib/no-reportado/regla.ts` y la operación
lo recibe hecho. Lo que la operación comprueba, ya con el candado, es DATO:
que no haya un no reportado de esa asignación y ese día, y que no haya un
aviso de esa asignación y ese día. Es la cara simétrica de lo que hace
`public.registrar_aviso_inicio`, y por el mismo motivo: la regla en un solo
sitio.

**POR QUÉ ES SECURITY DEFINER, Y LO QUE ESTA SUITE ENSEÑÓ AL MEDIRLO.** La
función se escribió primero como `SECURITY INVOKER`, con el argumento de que no
necesitaba los privilegios del dueño porque la credencial del sistema ya tiene
`INSERT` en `public.no_reportado`. **El argumento era falso**, y lo destapó
esta suite: los siete casos de comportamiento cayeron con `permission denied
for table asignacion`. Medido el 01/12/2026, `service_role` tiene `SELECT`
solo en `parametro` y `no_reportado`; **no** lo tiene en `organizacion`,
`asignacion`, `cliente` ni `aviso_inicio`. *(Desde D-129 tampoco lo tiene en
`no_reportado`: ver la nota de arriba.)*

Y `DEFINER` es aquí la opción de **menos** privilegio: la credencial del
sistema recibe `EXECUTE` sobre la operación y nada más, así que sigue sin poder
leer esas tablas por su cuenta. La alternativa —darle `SELECT` sobre cuatro
tablas— le abriría la lectura de los datos de todas las organizaciones, que es
lo que una clave filtrada aprovecharía.

✅ **La pregunta abierta que esta suite dejó, YA ESTÁ RESUELTA.** Decía: el
resto de la ejecución recurrente también tiene que leer `organizacion`,
`asignacion`, `cliente` y `aviso_inicio`, y hoy no puede; o cada lectura pasa
por una operación como ésta, o la credencial recibe `SELECT`. **Lo resolvió
D-126, aprobada por la Dirección el 01/12/2026: cada lectura pasa por una
operación, y la credencial no recibe lectura de tablas.** Las cinco
operaciones están en `20261201161500_lecturas_de_la_ejecucion.sql` y su prueba
con datos es `tests/base/prueba-lecturas-de-la-ejecucion.py`.

~~⚠️ **Lo único que queda de aquella frontera, dicho aquí para que no se
pierda:** la credencial conserva el `SELECT` de `no_reportado`, que la marca de
notificado necesita hasta que tenga su propia operación, en el tramo 9.~~
**Cerrado el mismo 01/12/2026 por D-129:** la marca tiene su operación,
`marcar_no_reportado_notificado`, y la credencial ya no tiene ningún privilegio
sobre `no_reportado` (migración `20261201231500_marca_de_notificado`). Los
casos P8, N10d y N13 a N18 de `tests/base/prueba-no-reportado.py` prueban desde
entonces el disparador como dueño de la tabla, y P18, P19 y N28 a N33 la
operación y los privilegios.

**Nada queda escrito en la base.** Cada caso corre en una transacción que se
deshace. Lo único que se crea de verdad son las cuentas del servicio de
autenticación —la base exige que el correo del usuario sea el de su cuenta—, y
se quitan al terminar.

Uso:  python3 tests/base/prueba-registro-de-no-reportado.py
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
FIRMA = "public.registrar_no_reportado(uuid,date,timestamptz,integer)"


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
    """Una organización, un consultor, un supervisor y una asignación."""

    def __init__(self):
        self.org = str(uuid.uuid4())
        self.cliente = str(uuid.uuid4())
        self.asignacion = str(uuid.uuid4())
        self.gente = {}
        self.claims = {}

    def crear_cuentas(self) -> None:
        for quien in PERSONAS:
            ident, correo, clave = crear_cuenta()
            self.gente[quien] = {"id": ident, "correo": correo, "clave": clave}
        for quien, datos in self.gente.items():
            self.claims[quien] = contenido(entrar(datos["correo"], datos["clave"]))

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])

    def setup(self, no_reportado: bool = False, aviso_de_hoy: bool = False,
              aviso_de_ayer: bool = False) -> str:
        lineas = [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{self.org}', 'Organización {self.org}', 'America/Panama');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(f"('{d['id']}', '{self.org}', '{q}', '{d['correo']}', '+507 6000-0000')"
                        for q, d in self.gente.items()) + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            f"('{self.gente['cons1']['id']}', '{self.org}', 'consultor'), "
            f"('{self.gente['sup1']['id']}', '{self.org}', 'supervisor');",
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{self.cliente}', '{self.org}', 'Cliente', 'America/Panama');",
            "insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
            "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
            f"('{self.asignacion}', '{self.org}', '{self.gente['cons1']['id']}', "
            f"'{self.gente['sup1']['id']}', '{self.cliente}', current_date - 30, null, "
            "'08:00', '17:00');",
        ]
        if no_reportado:
            lineas.append(
                "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, "
                "detectado_en, minutos_retraso) values "
                f"('{self.org}', '{self.asignacion}', current_date, now() - interval '1 hour', 65);")
        if aviso_de_hoy:
            lineas.append(
                "insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en) "
                f"values ('{self.org}', '{self.asignacion}', current_date, now());")
        if aviso_de_ayer:
            lineas.append(
                "insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en) "
                f"values ('{self.org}', '{self.asignacion}', current_date - 1, now() - interval '1 day');")
        return "\n".join(lineas)

    def piel(self, quien) -> str:
        if quien is None:
            return "set local role anon;\n"
        if quien == "sistema":
            return "set local role service_role;\n"
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(self.claims[quien])}';\n")

    def clasificar(self, asignacion: str, quien="sistema", dia: str = "current_date",
                   detectado: str = "now()", retraso: str = "65", verboso: bool = False, **kw):
        llamada = ("select resultado || '|' || (no_reportado_id is not null)::text "
                   f"from {FIRMA.split('(')[0]}({asignacion}, {dia}, {detectado}, {retraso});")
        detalle = "\\set VERBOSITY verbose\n" if verboso else ""
        sql = f"{detalle}begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{llamada}\nrollback;\n"
        return psql(sql)

    def clasificar_y_contar(self, asignacion: str, retraso: str = "65", **kw):
        llamada = ("select resultado "
                   f"from {FIRMA.split('(')[0]}({asignacion}, current_date, now(), {retraso});")
        cuenta = ("reset role;\nselect count(*)::text || '|' || "
                  "coalesce(max(minutos_retraso)::text, '-') from public.no_reportado "
                  f"where asignacion_id = {asignacion} and fecha = current_date;")
        sql = (f"begin;\n{self.setup(**kw)}\n{self.piel('sistema')}\n{llamada}\n{cuenta}\nrollback;\n")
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
    p = Prueba("Registro del no reportado (HU-07.3)")
    e = Escenario()
    # `crear_cuentas` DENTRO del `try`: si una creación falla a medias, el
    # `finally` quita las que sí se crearon (`gente` se llena de a una). Estaba
    # fuera, y un fallo parcial dejaba cuentas residuales (hallazgo 12 —MEDIO—
    # de la ronda 1 de Thibaut sobre el tramo 8).
    try:
        e.crear_cuentas()
        a = f"'{e.asignacion}'::uuid"

        # ---- 1. Lo que escribe --------------------------------------------
        r = e.clasificar(a)
        p.caso("P1 · el sistema registra el no reportado, y devuelve su identificador",
               r.returncode == 0 and r.stdout.strip() == "creado|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.clasificar_y_contar(a, retraso="80", no_reportado=True)
        lineas = r.stdout.strip().splitlines()
        p.caso("P2 · ejecución siguiente: una sola fila, con sus minutos ORIGINALES",
               r.returncode == 0 and lineas == ["ya-estaba", "1|65"],
               lineas if r.returncode == 0 else primera(r.stderr))

        # ---- 2. La condición 3, leída CON EL CANDADO ----------------------
        r = e.clasificar_y_contar(a, aviso_de_hoy=True)
        lineas = r.stdout.strip().splitlines()
        p.caso("P3 · con el aviso de hoy puesto: no reporta y no crea nada",
               r.returncode == 0 and lineas == ["ya-aviso", "0|-"],
               lineas if r.returncode == 0 else primera(r.stderr))

        r = e.clasificar_y_contar(a, aviso_de_ayer=True)
        lineas = r.stdout.strip().splitlines()
        p.caso("P4 · control de P3: un aviso de OTRO día no lo salva",
               r.returncode == 0 and lineas == ["creado", "1|65"],
               lineas if r.returncode == 0 else primera(r.stderr))

        # El orden importa: si ya está reportado Y además avisó tarde, la fila
        # del reporte se conserva (HU-06.CA-7) y la respuesta lo dice como
        # «ya-estaba», no como «ya-aviso».
        r = e.clasificar(a, no_reportado=True, aviso_de_hoy=True)
        p.caso("P5 · reportado Y con aviso tardío: responde «ya-estaba» y conserva la fila",
               r.returncode == 0 and r.stdout.strip() == "ya-estaba|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        # ---- 3. Quién puede ejecutarla ------------------------------------
        r = e.clasificar(a, quien="cons1")
        p.caso("N1 · una persona con sesión no la puede ejecutar",
               *rechazo(r, "permission denied"))

        r = e.clasificar(a, quien=None)
        p.caso("N2 · sin sesión tampoco", *rechazo(r, "permission denied"))

        # ---- 4. El dominio de los argumentos (F4) -------------------------
        r = e.clasificar("null::uuid")
        p.caso("N3 · asignación nula: se detiene", *rechazo(r, "asignación"))

        r = e.clasificar(f"'{uuid.uuid4()}'::uuid")
        p.caso("N4 · asignación que no existe: se detiene", *rechazo(r, "asignación"))

        r = e.clasificar(a, dia="null::date")
        p.caso("N5 · día nulo: se detiene", *rechazo(r, "día"))

        r = e.clasificar(a, detectado="null::timestamptz")
        p.caso("N6 · instante nulo: se detiene", *rechazo(r, "instante"))

        r = e.clasificar(a, detectado="'infinity'::timestamptz")
        p.caso("N7 · instante infinito: se detiene", *rechazo(r, "instante"))

        # Los minutos del no reportado son NOT NULL en la tabla: a diferencia
        # del aviso, aquí un nulo NO significa nada y es un dato que no se
        # entiende. Por eso esta operación sí puede exigirlos.
        r = e.clasificar(a, retraso="null")
        p.caso("N8 · minutos nulos: se detiene (aquí nulo no significa «puntual»)",
               *rechazo(r, "minutos"))

        r = e.clasificar(a, retraso="-1")
        p.caso("N9 · minutos negativos: se detiene", *rechazo(r, "minutos"))

        # ---- 5. Las propiedades del objeto (paso 6 del control G6) --------
        props = catalogo(
            "select proisstrict::text || '|' || provolatile::text || '|' || prosecdef::text "
            "|| '|' || coalesce(array_to_string(proconfig, ','), 'sin search_path') "
            f"from pg_proc where oid = '{FIRMA}'::regprocedure;")
        p.caso("P6 · LÍMITE · no strict, volatile, SECURITY DEFINER y search_path vacío",
               props == 'false|v|true|search_path=""', f"catálogo: {props}")

        privs = catalogo(
            f"select has_function_privilege('service_role', '{FIRMA}', 'execute')::text || '|' "
            f"|| has_function_privilege('authenticated', '{FIRMA}', 'execute')::text || '|' "
            f"|| has_function_privilege('anon', '{FIRMA}', 'execute')::text;")
        p.caso("P7 · LÍMITE · solo la credencial del sistema la ejecuta",
               privs == "true|false|false",
               f"service_role|authenticated|anon = {privs}")

        cuerpo = catalogo(
            f"select case when pg_get_functiondef('{FIRMA}'::regprocedure) "
            "~* 'for no key update' then 'toma el candado' else 'SIN CANDADO' end;")
        p.caso("P8 · LÍMITE · el cuerpo toma el candado con FOR NO KEY UPDATE",
               cuerpo == "toma el candado", cuerpo)
    finally:
        e.quitar_cuentas()
    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
