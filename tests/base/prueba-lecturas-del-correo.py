#!/usr/bin/env python3
"""
Prueba con datos, en dos organizaciones, de las dos operaciones por las que la
ejecución recurrente lee lo que falta notificar (HU-07.4, tramo 9).
Origen: openspec/specs/no-reportados/spec.md, requisitos «Correo agrupado al
supervisor» (HU-07.CA-5 a CA-8, CA-10; D-47, D-82) y «Contenido mínimo del
correo» (HU-07.CA-2, CA-17; D-84); D-125, D-126, D-148 y D-150.

La credencial del sistema omite las reglas de la base, así que el filtro de
organización de cada operación es la ÚNICA capa. Por eso hay datos en las dos.

Los instantes son fijos: el resultado depende de ellos y no del reloj, y el
borde de las 24 horas se fija al microsegundo.

Nada queda escrito: cada caso corre en una transacción que se deshace. Las
cuentas del servicio de autenticación se quitan al terminar.

Uso:  python3 tests/base/prueba-lecturas-del-correo.py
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

AHORA = "'2026-12-02 14:05:00+00'"
EN_EL_BORDE = "'2026-12-01 14:05:00+00'"
PASADO_EL_BORDE = "'2026-12-01 14:04:59.999999+00'"
DESPUES = "'2026-12-02 14:05:00.000001+00'"
TOTAL = 22


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    resultados = []

    def caso(nombre: str, ok: bool, detalle) -> None:
        resultados.append(bool(ok))
        print(f"{'✓' if ok else '✗'} {nombre}: {detalle}")

    ids = {lado: {k: str(uuid.uuid4()) for k in ("org", "cliente", "asig", "nr")} for lado in "ab"}
    gente = {}

    def setup(detectado: str = EN_EL_BORDE, extra: str = "") -> str:
        lineas = []
        for lado in "ab":
            i, cons, sup = ids[lado], gente[lado + "cons"], gente[lado + "sup"]
            lineas.append(
                f"insert into public.organizacion (id, nombre, zona_horaria) values "
                f"('{i['org']}', 'Organización {i['org']}', 'America/Panama');"
                f"insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
                f"('{cons['id']}', '{i['org']}', 'Consultor {lado}', '{cons['correo']}', '+507 6000-000{'ab'.index(lado)}'), "
                f"('{sup['id']}', '{i['org']}', 'Supervisor {lado}', '{sup['correo']}', '+507 6111-0000');"
                f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                f"('{cons['id']}', '{i['org']}', 'consultor'), ('{sup['id']}', '{i['org']}', 'supervisor');"
                f"insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
                f"('{i['cliente']}', '{i['org']}', 'Cliente {lado}', 'America/Panama');"
                f"insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, cliente_id, "
                f"inicio, hora_inicio, hora_fin) values ('{i['asig']}', '{i['org']}', '{cons['id']}', "
                f"'{sup['id']}', '{i['cliente']}', '2026-01-01', '08:00', '17:00');"
                f"insert into public.no_reportado (id, organizacion_id, asignacion_id, fecha, detectado_en, "
                f"minutos_retraso) values ('{i['nr']}', '{i['org']}', '{i['asig']}', '2026-12-01', {detectado}, 65);")
        return "\n".join(lineas) + "\n" + extra

    def correr(sql: str, quien="sistema", **kw):
        if quien == "sistema":
            piel = "set local role service_role;"
        elif quien is None:
            piel = "set local role anon;"
        else:
            piel = ("set local role authenticated;\n"
                    f"set local request.jwt.claims = '{json.dumps(gente[quien]['pase'])}';")
        return psql(f"begin;\n{setup(**kw)}\n{piel}\n{sql}\nrollback;\n")

    def por_notificar(org: str, ahora: str = AHORA, **kw):
        return correr(f"select 'fila=' || row_to_json(x)::text from public.no_reportados_por_notificar("
                      f"{org}, {ahora}::timestamptz) x;", **kw)

    def vencidos(org: str, ahora: str = AHORA, **kw):
        return correr(f"select 'vencidos=' || public.vencidos_sin_notificar({org}, {ahora}::timestamptz)::text;", **kw)

    def filas(r) -> list:
        return [json.loads(x[5:]) for x in r.stdout.splitlines() if x.startswith("fila=")]

    def ninguna(nombre: str, r) -> None:
        caso(nombre, r.returncode == 0 and filas(r) == [], filas(r) if r.returncode == 0 else r.stderr.strip()[:160])

    def cuenta(nombre: str, r, esperado: int) -> None:
        caso(nombre, r.returncode == 0 and f"vencidos={esperado}" in r.stdout.splitlines(),
             r.stdout.strip() if r.returncode == 0 else r.stderr.strip()[:160])

    def se_detiene(nombre: str, r, texto: str) -> None:
        ok = r.returncode != 0 and texto in r.stderr and "fila=" not in r.stdout and "vencidos=" not in r.stdout
        caso(nombre, ok, r.stderr.strip().splitlines()[:1] or f"no se detuvo: {r.stdout.strip()[:160]}")

    try:
        for q in ("acons", "asup", "bcons", "bsup"):
            ident, correo, clave = crear_cuenta()
            gente[q] = {"id": ident, "correo": correo, "clave": clave}
        for d in gente.values():
            d["pase"] = contenido(entrar(d["correo"], d["clave"]))
        a, b = f"'{ids['a']['org']}'", f"'{ids['b']['org']}'"

        # ---- Lo que falta notificar ----------------------------------------
        for lado, org in (("a", a), ("b", b)):
            r = por_notificar(org)
            caso(f"P1{lado} · en el borde exacto de 24 horas sale, con sus datos exactos y solo los suyos",
                 filas(r) == [{
                     "no_reportado_id": ids[lado]["nr"], "fecha": "2026-12-01", "minutos_retraso": 65,
                     "nombre": f"Consultor {lado}", "telefono": f"+507 6000-000{'ab'.index(lado)}",
                     "alias_del_cliente": f"Cliente {lado}", "hora_comprometida": "08:00:00",
                     "supervisor_id": gente[lado + "sup"]["id"],
                     "supervisor_correo": gente[lado + "sup"]["correo"]}],
                 filas(r) or r.stderr.strip()[:200])
        ninguna("N1 · un microsegundo pasado el borde: no sale", por_notificar(a, detectado=PASADO_EL_BORDE))
        # D-150. Hacia adelante no hay tope: callarlo hasta esa hora sería un silencio.
        r = por_notificar(a, detectado=DESPUES)
        caso("P6 · detectado un microsegundo después del instante: sale",
             [f["no_reportado_id"] for f in filas(r)] == [ids["a"]["nr"]], filas(r) or r.stderr.strip()[:200])
        ninguna("N2 · el ya notificado: no sale",
                por_notificar(a, extra=f"update public.no_reportado set notificado_en = {AHORA} where id = '{ids['a']['nr']}';"))
        ninguna("N3 · con el supervisor inactivo: no sale",
                por_notificar(a, extra=f"update public.usuario set activo = false where id = '{gente['asup']['id']}';"))
        ninguna("N4 · una organización que no existe: ninguna fila", por_notificar(f"'{uuid.uuid4()}'"))

        # D-148. El candado del rol solo deja quitarlo con la asignación terminada,
        # así que se termina primero. El supervisor queda con el rol de consultor.
        termina = f"update public.asignacion set fin = '2026-12-01' where id = '{ids['a']['asig']}';"
        sin_rol = (termina + f"delete from public.usuario_rol where usuario_id = '{gente['asup']['id']}' and rol = 'supervisor';"
                   f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                   f"('{gente['asup']['id']}', '{ids['a']['org']}', 'consultor');")
        r = por_notificar(a, extra=termina)
        caso("P4 · asignación terminada y supervisor con el rol: sale",
             [f["no_reportado_id"] for f in filas(r)] == [ids["a"]["nr"]], filas(r) or r.stderr.strip()[:200])
        ninguna("N14 · el supervisor activo que ya no tiene el rol, y conserva otro: no sale", por_notificar(a, extra=sin_rol))
        cuenta("P5 · y pasado el borde cuenta como vencido",
               vencidos(a, detectado=PASADO_EL_BORDE, extra=sin_rol), 1)

        # ---- Los vencidos --------------------------------------------------
        cuenta("P2 · pasado el borde cuenta uno, y no el de la otra organización", vencidos(a, detectado=PASADO_EL_BORDE), 1)
        cuenta("N5 · en el borde exacto no está vencido", vencidos(a), 0)
        cuenta("N15 · el detectado después del instante tampoco", vencidos(a, detectado=DESPUES), 0)
        cuenta("N6 · el vencido que sí se notificó no cuenta",
               vencidos(a, detectado=PASADO_EL_BORDE,
                        extra=f"update public.no_reportado set notificado_en = {AHORA} where id = '{ids['a']['nr']}';"), 0)

        # ---- Quién no ------------------------------------------------------
        se_detiene("N7 · un supervisor con sesión no ejecuta la lectura", por_notificar(a, quien="asup"), "permission denied for function")
        se_detiene("N8 · sin sesión tampoco", por_notificar(a, quien=None), "permission denied for function")
        se_detiene("N9 · ni el conteo", vencidos(a, quien="asup"), "permission denied for function")

        # ---- Lo que no entiende --------------------------------------------
        se_detiene("N10 · sin organización", por_notificar("null"), "necesita la organización")
        se_detiene("N11 · el conteo sin organización", vencidos("null"), "necesita la organización")
        se_detiene("N12 · un instante infinito", por_notificar(a, "'infinity'"), "tiene que ser un instante real")
        se_detiene("N13 · el conteo sin instante", vencidos(a, "null"), "tiene que ser un instante real")

        r = psql("select string_agg(proname || '|' || proisstrict::text || '|' || provolatile::text || '|' "
                 "|| prosecdef::text || '|' || coalesce(array_to_string(proconfig, ','), '-'), ' ' order by proname) "
                 "from pg_proc where pronamespace = 'public'::regnamespace "
                 "and proname in ('no_reportados_por_notificar', 'vencidos_sin_notificar');")
        caso("P3 · LÍMITE · las dos: no STRICT, STABLE, SECURITY DEFINER y search_path vacío",
             r.stdout.strip() == 'no_reportados_por_notificar|false|s|true|search_path="" '
                                 'vencidos_sin_notificar|false|s|true|search_path=""', r.stdout.strip() or "no existen")
    finally:
        for d in gente.values():
            quitar_cuenta(d["id"])

    total, bien = len(resultados), sum(resultados)
    print(f"Lecturas del correo (HU-07.4): {bien} de {total} casos dieron lo esperado.")
    return 0 if bien == total == TOTAL else 1


if __name__ == "__main__":
    sys.exit(main())
