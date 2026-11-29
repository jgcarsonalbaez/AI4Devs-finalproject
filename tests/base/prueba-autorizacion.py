#!/usr/bin/env python3
"""
Prueba de la premisa de la que depende toda la compuerta de autorización
(HU-02.2): que una persona, con su propia sesión, pueda leer SUS roles en la
base — y solo los suyos.

Por qué esta prueba existe y no basta la unitaria: `misRoles`, en
lib/autorizacion/permisos.ts, se prueba con un cliente falso, así que esa
prueba comprueba el filtro que el código arma, no que la base lo deje pasar.
Si la regla de `usuario_rol` no dejara a la persona leer sus propios roles, la
compuerta recibiría una lista vacía y negaría permisos a todo el mundo, con
las pruebas unitarias en verde. La consulta que se corre aquí es la misma que
arma `misRoles`: filtro por organización (lo pone `consultar`) y por el propio
usuario.

Usa los datos de arranque (H-3), que traen los tres roles y la persona con dos
(HU-02.CA-10). Si no están cargados, lo dice y no finge.

Lo que NO comprueba: la matriz de permisos rol por operación, que es HU-02.4
(tramo 7).

Uso:  python3 tests/base/prueba-autorizacion.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql_ok  # noqa: E402
from api_local import con_pase, contenido, entrar, responde  # noqa: E402

CLAVE = "Arranque-2026"
ALFA = "11111111-1111-4111-8111-111111111111"
BETA = "22222222-2222-4222-8222-222222222222"

# (correo, roles que debe leer, ordenados)
GENTE = [
    ("consultoria.alfa@example.com", "consultor"),
    ("supervision.alfa@example.com", "supervisor"),
    ("supervision.con.asignacion.alfa@example.com", "consultor,supervisor"),
    ("direccion.alfa@example.com", "direccion"),
]


def consulta_de_mis_roles(organizacion: str, usuario: str) -> str:
    """La misma consulta que arma `misRoles`: por organización y por el propio usuario."""
    return (
        "select coalesce(string_agg(rol, ',' order by rol), '(ninguno)') "
        f"from public.usuario_rol where organizacion_id = '{organizacion}' and usuario_id = '{usuario}';"
    )


def main() -> int:
    fallas = 0

    def caso(nombre: str, condicion: bool, detalle: str) -> None:
        nonlocal fallas
        if condicion:
            print(f"✓ {nombre}: {detalle}")
        else:
            fallas += 1
            print(f"✗ {nombre}: {detalle}")

    cuantos = psql_ok(f"select count(*) from public.usuario_rol where organizacion_id = '{ALFA}';").strip()
    if cuantos != "5":
        print(f"prueba-autorizacion: 0 casos corridos. Se esperaban los 5 roles de Alfa de los datos "
              f"de arranque (H-3) y hay {cuantos}. Levanta la base o corre `supabase db reset`.")
        return 1

    pases = {correo: contenido(entrar(correo, CLAVE)) for correo, _ in GENTE}

    # ---- lo propio: cada quien lee sus roles, y los lee completos ----------
    for correo, esperado in GENTE:
        pase = pases[correo]
        leido = responde(con_pase("authenticated", pase, consulta_de_mis_roles(ALFA, pase["sub"])))
        caso(f"P1.{correo.split('@')[0]} lee sus propios roles con su sesión",
             leido == esperado, f"esperado {esperado}, leído {leido}")

    consultor = pases["consultoria.alfa@example.com"]
    supervision = pases["supervision.alfa@example.com"]
    direccion = pases["direccion.alfa@example.com"]

    # ---- lo ajeno: la consulta del código no abre la puerta a otros --------
    # El consultor no es dirección, así que la regla de usuario_rol solo le
    # deja sus propias filas: preguntar por otro usuario de su organización no
    # devuelve nada. Es el mismo criterio de D-67 en la capa de la base.
    leido = responde(con_pase("authenticated", consultor, consulta_de_mis_roles(ALFA, supervision["sub"])))
    caso("N1 un consultor no lee los roles de otra persona de su organización",
         leido == "(ninguno)", leido)

    # Y el control que impide leer ese cero como un cero de cualquier cosa: la
    # dirección, con la misma consulta y la misma fila, sí los ve.
    leido = responde(con_pase("authenticated", direccion, consulta_de_mis_roles(ALFA, supervision["sub"])))
    caso("P2 control de N1: la dirección sí ve los roles de su organización",
         leido == "supervisor", leido)

    # ---- la otra organización y la falta de sesión ------------------------
    consultor_beta = contenido(entrar("consultoria.beta@example.com", CLAVE))
    leido = responde(con_pase("authenticated", consultor_beta, consulta_de_mis_roles(ALFA, consultor["sub"])))
    caso("N2 desde la otra organización no se lee ningún rol de Alfa",
         leido == "(ninguno)", leido)
    # El propio, para que el cero de arriba no sea «este pase no lee nada».
    leido = responde(con_pase("authenticated", consultor_beta,
                              consulta_de_mis_roles(BETA, consultor_beta["sub"])))
    caso("P3 control de N2: ese mismo pase sí lee sus roles en su organización",
         leido == "consultor", leido)

    leido = responde(con_pase("anon", {"role": "anon"}, consulta_de_mis_roles(ALFA, consultor["sub"])))
    caso("N3 sin sesión no se lee ningún rol", leido == "(ninguno)" or "error" in leido, leido)

    total = len(GENTE) + 5
    if fallas:
        print(f"prueba-autorizacion: {fallas} de {total} casos no dan lo esperado.")
        return 1
    print(f"prueba-autorizacion: {total} de {total} casos dan lo esperado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
