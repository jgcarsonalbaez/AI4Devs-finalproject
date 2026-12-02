#!/usr/bin/env python3
"""
Prueba con datos de la operación que entrega el margen a la pantalla del
consultor (HU-06.4, tramo 9).
Origen: D-143 y D-146; openspec/specs/aviso-inicio/spec.md, requisito
«Registrar el aviso», y openspec/specs/no-reportados/spec.md, requisito
«Parámetro vigente» (D-81).

QUÉ SE PRUEBA
  1. Que entregue el margen vigente de la organización de quien llama, elegido
     con la fecha de ESA organización en el instante que recibe, en los dos
     lados exactos de su medianoche.
  2. Que no entregue el margen de otra organización ni el otro parámetro.
  3. Que solo lo entregue a un consultor activo, con su rol y su sesión.
  4. Que ante un instante que no entiende, o sin margen vigente, se detenga con
     mensaje propio: no supone un margen (control F4).

POR QUÉ LAS FECHAS SON FIJAS Y NO «HOY»
  El resultado depende del instante que se le pasa y de los datos, no del reloj
  (D-146). Con fechas fijas la prueba da lo mismo a cualquier hora, y el borde
  se fija al microsegundo.

ROJO PRIMERO. Escrita antes de la migración: 0 de 16, con «function
public.margen_vigente does not exist» (02/12/2026). Después, cada control roto
por separado sobre el cuerpo vivo, el mismo día, y lo que cayó:

| Control que se rompe | Cayeron |
|---|---|
| quitar `tengo_rol('consultor')` | N1, N2 |
| quitar `es_mi_organizacion(...)` | N3, N4 |
| quitar el filtro de organización | P4 |
| quitar el filtro de clave | P2 |
| elegir con la fecha UTC | P2 |
| `vigente_desde <` en vez de `<=` | P1, P3, P4 |
| usar `now()` en vez del instante recibido | P3, P4, N11 |
| no detenerse sin margen vigente | N11 |
| quitar el piso de años · el techo | N10 · N9 |
| declararla `STRICT` | N7, P5 |
| quitar `isfinite` | ninguno: es equivalente, ±infinito cae en el piso o en el techo |

Nada queda escrito: cada caso corre en una transacción que se deshace. Lo único
que se crea de verdad son las cuentas del servicio de autenticación, y se
quitan al terminar.

Uso:  python3 tests/base/prueba-margen-vigente.py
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

FIRMA = "public.margen_vigente(timestamptz)"

# nombre: (organización, rol, activo)
PERSONAS = {
    "cons_a": ("a", "consultor", True),
    "cons_b": ("b", "consultor", True),
    "sup_a": ("a", "supervisor", True),
    "dir_a": ("a", "direccion", True),
    "inactivo": ("a", "consultor", False),
}

# La organización A está en Panamá (UTC−5, sin cambio de hora): su 15/06/2030
# empieza a las 05:00 UTC. A las 04:59:59.999999 UTC ya es día 15 en UTC y
# todavía 14 en Panamá, así que quien elija con la fecha UTC cae en P2.
ANTES_DE_SU_MEDIANOCHE = "'2030-06-15 04:59:59.999999+00'"
SU_MEDIANOCHE = "'2030-06-15 05:00:00+00'"
# Antes del primer margen: el disparador de arranque lo siembra con la fecha en
# que se crea la organización, que es la de la corrida.
ANTES_DE_TODO_MARGEN = "'2020-01-01 12:00:00+00'"

BIEN, MAL = "✓", "✗"


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    resultados = []

    def caso(nombre: str, ok: bool, detalle) -> None:
        resultados.append(bool(ok))
        print(f"{BIEN if ok else MAL} {nombre}: {detalle}")

    org = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
    gente, claims = {}, {}

    def setup(extra: str = "") -> str:
        """Dos organizaciones con márgenes distintos, y sus personas con su rol."""
        usuarios = ", ".join(
            f"('{gente[q]['id']}', '{org[o]}', '{q}', '{gente[q]['correo']}', "
            f"'+507 6000-0000', {str(activo).lower()})"
            for q, (o, _rol, activo) in PERSONAS.items())
        roles = ", ".join(f"('{gente[q]['id']}', '{org[o]}', '{rol}')"
                          for q, (o, rol, _activo) in PERSONAS.items())
        # El margen de 60 lo siembra el disparador de arranque. Desde el
        # 15/06/2030 rigen 45 en A y 15 en B. `intervalo_minutos` lleva una
        # fecha posterior a la del margen de 60 y anterior a la del de 45: si
        # la operación no filtrara por clave, P2 recibiría 10.
        return "\n".join([
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{org['a']}', 'Organización A {org['a']}', 'America/Panama'), "
            f"('{org['b']}', 'Organización B {org['b']}', 'America/Panama');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono, activo) "
            f"values {usuarios};",
            f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) values {roles};",
            "insert into public.parametro (organizacion_id, clave, valor, vigente_desde) values "
            f"('{org['a']}', 'margen_minutos', 45, '2030-06-15'), "
            f"('{org['a']}', 'intervalo_minutos', 10, '2030-06-14'), "
            f"('{org['b']}', 'margen_minutos', 15, '2030-06-15');",
            extra,
        ])

    def piel(quien) -> str:
        if quien is None:
            return "set local role anon;"
        if quien == "sistema":
            return "set local role service_role;"
        pase = quien if isinstance(quien, dict) else claims[quien]
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(pase)}';")

    def pedir(quien, instante: str, extra: str = ""):
        return psql(f"begin;\n{setup(extra)}\n{piel(quien)}\n"
                    f"select 'margen=' || coalesce(public.margen_vigente({instante}::timestamptz)::text, "
                    "'nulo');\nrollback;\n")

    def entrega(nombre: str, r, esperado: int) -> None:
        salida = r.stdout.strip()
        ok = r.returncode == 0 and f"margen={esperado}" in salida.splitlines()
        caso(nombre, ok, salida if r.returncode == 0 else r.stderr.strip().splitlines()[:1])

    def se_detiene(nombre: str, r, texto: str) -> None:
        """Se detuvo con ese mensaje y no entregó ningún valor."""
        ok = r.returncode != 0 and texto in r.stderr and "margen=" not in r.stdout
        caso(nombre, ok, r.stderr.strip().splitlines()[:1] or f"no se detuvo: {r.stdout.strip()}")

    NO_ES_CONSULTOR = "lo pide un consultor"
    ILEGIBLE = "tiene que ser un instante real"

    try:
        for q in PERSONAS:
            ident, correo, clave = crear_cuenta()
            gente[q] = {"id": ident, "correo": correo, "clave": clave}
        for q, d in gente.items():
            claims[q] = contenido(entrar(d["correo"], d["clave"]))

        # ---- 1. Lo que entrega ---------------------------------------------
        entrega("P1 · con el instante de ahora, el margen de arranque",
                pedir("cons_a", "now()"), 60)
        entrega("P2 · un microsegundo antes de la medianoche de la organización rige el de 60",
                pedir("cons_a", ANTES_DE_SU_MEDIANOCHE), 60)
        entrega("P3 · en la medianoche exacta de la organización rige el de 45",
                pedir("cons_a", SU_MEDIANOCHE), 45)
        entrega("P4 · al consultor de B, en el mismo instante, el de B",
                pedir("cons_b", SU_MEDIANOCHE), 15)

        # ---- 2. A quién no -------------------------------------------------
        se_detiene("N1 · el supervisor sin rol de consultor: se detiene",
                   pedir("sup_a", "now()"), NO_ES_CONSULTOR)
        se_detiene("N2 · la dirección sin rol de consultor: se detiene",
                   pedir("dir_a", "now()"), NO_ES_CONSULTOR)
        se_detiene("N3 · el consultor inactivo: se detiene",
                   pedir("inactivo", "now()"), NO_ES_CONSULTOR)
        se_detiene("N4 · con la sesión cerrada y el pase sin expirar: se detiene",
                   pedir("cons_a", "now()",
                         f"delete from auth.sessions where id = '{claims['cons_a']['session_id']}';"),
                   NO_ES_CONSULTOR)
        se_detiene("N5 · sin sesión (anon): no tiene el privilegio",
                   pedir(None, "now()"), "permission denied for function margen_vigente")
        se_detiene("N6 · la credencial del sistema: no tiene el privilegio",
                   pedir("sistema", "now()"), "permission denied for function margen_vigente")

        # ---- 3. Lo que no entiende -----------------------------------------
        se_detiene("N7 · sin instante: se detiene", pedir("cons_a", "null"), ILEGIBLE)
        se_detiene("N8 · un instante infinito: se detiene", pedir("cons_a", "'infinity'"), ILEGIBLE)
        se_detiene("N9 · un instante posterior al año 9999: se detiene con mensaje nuestro",
                   pedir("cons_a", "'294276-12-31 23:59:59+00'"), ILEGIBLE)
        se_detiene("N10 · un instante anterior al año 1: se detiene con mensaje nuestro",
                   pedir("cons_a", "'4713-01-02 00:00:00+00 BC'"), ILEGIBLE)
        se_detiene("N11 · sin margen vigente en esa fecha: se detiene, no supone uno",
                   pedir("cons_a", ANTES_DE_TODO_MARGEN), "no tiene margen vigente")

        # ---- 4. Las propiedades del objeto (paso 6 de G6) ------------------
        r = psql("select proisstrict::text || '|' || provolatile::text || '|' || prosecdef::text "
                 "|| '|' || coalesce(array_to_string(proconfig, ','), 'sin search_path') "
                 f"from pg_proc where oid = to_regprocedure('{FIRMA}');")
        propiedades = r.stdout.strip()
        # STRICT devolvería nulo ante un instante nulo, sin error: N7 lo cubre
        # por comportamiento y esta fila lo fija en el catálogo.
        caso("P5 · LÍMITE · no es STRICT, es STABLE, es SECURITY DEFINER y fija search_path",
             propiedades == 'false|s|true|search_path=""', f"catálogo: {propiedades or 'no existe'}")
    finally:
        for d in gente.values():
            quitar_cuenta(d["id"])

    total, bien = len(resultados), sum(resultados)
    print(f"Margen vigente para el consultor: {bien} de {total} casos dieron lo esperado.")
    return 0 if bien == total and total == 16 else 1


if __name__ == "__main__":
    sys.exit(main())
