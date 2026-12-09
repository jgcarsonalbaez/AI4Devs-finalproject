#!/usr/bin/env python3
"""
Prueba de los datos de arranque (H-3, tramo 6) — supabase/seed.sql.

Dos secciones:

  1. **Validación 1 a 1, de solo lectura:** una fila por comprobación, con
     objeto · esperado · encontrado · estado, como manda el estándar de
     scripts auto-verificables. El esperado se copió del ticket H-3 y de la
     especificación, no de la base. Vive aquí y no en
     supabase/validaciones/ porque esa carpeta es de las migraciones y
     scripts/base/correr-validaciones.py falla si encuentra ahí un fichero
     que no corresponde a ninguna migración.

  2. **Casos con el motor y con el servicio de autenticación:** un positivo
     y un negativo por pieza. Lo que se prueba aquí es que los datos están,
     que son coherentes, que las cuentas **de verdad entran**, y que la
     identidad con la que se cargan es la que decidió D-109.

Lo que NO comprueba: la matriz de permisos rol por operación con un caso
permitido y uno rechazado por celda. Eso es HU-02.4, en el tramo 7, y nace
con sus propios casos; estos datos son lo que esa matriz usará. (Al día el
09/12/2026: HU-02.4 hizo las celdas de escritura sobre las tablas; la de
operaciones por situación quedó como riesgo aceptado, D-158.)

Nada de esta prueba escribe en la base: lo que necesita escribir va en una
transacción que se deshace.

Uso:  python3 tests/base/prueba-datos-de-arranque.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import leer_sql, psql, psql_ok  # noqa: E402
from api_local import api, con_pase, contenido, entrar, responde  # noqa: E402

SEMILLA = RAIZ / "supabase" / "seed.sql"

# La contraseña de arranque, tal como la fija supabase/seed.sql. Está en claro
# a propósito, con su límite declarado en ese fichero: vale para la base local
# y para la demostración, no para el despliegue.
CLAVE = "Arranque-2026"

ALFA = "11111111-1111-4111-8111-111111111111"
BETA = "22222222-2222-4222-8222-222222222222"
LAS_DOS = f"('{ALFA}', '{BETA}')"

DIRECCION_ALFA = "direccion.alfa@example.com"
SUPERVISION_ALFA = "supervision.alfa@example.com"
SUPCONS_ALFA = "supervision.con.asignacion.alfa@example.com"
CONSULTORIA_ALFA = "consultoria.alfa@example.com"
SUPERVISION_BETA = "supervision.beta@example.com"
CONSULTORIA_BETA = "consultoria.beta@example.com"
CORREOS = (DIRECCION_ALFA, SUPERVISION_ALFA, SUPCONS_ALFA, CONSULTORIA_ALFA,
           SUPERVISION_BETA, CONSULTORIA_BETA)

ASIGNACION_DEL_SUPCONS = "d0000000-0000-4000-8000-000000000003"


# ----------------------------------------------------------------------------
# 1. Validación 1 a 1 (objeto · esperado · encontrado · estado)
# ----------------------------------------------------------------------------
# (objeto, esperado, consulta de solo lectura que devuelve un solo valor)
COMPROBACIONES = [
    ("organizaciones de arranque", "2",
     f"select count(*) from public.organizacion where id in {LAS_DOS};"),
    ("cuentas en el servicio, con contraseña y correo confirmado", "6",
     "select count(*) from auth.users u where u.email in "
     f"({', '.join(repr(c) for c in CORREOS)}) "
     "and u.encrypted_password is not null and u.email_confirmed_at is not null;"),
    # Las tres que, en nulo, dejan a la cuenta sin poder entrar (GoTrue
    # v2.192.0; el límite está declarado en supabase/seed.sql).
    ("cuentas con los tres campos de token sin nulo", "6",
     "select count(*) from auth.users u where u.email in "
     f"({', '.join(repr(c) for c in CORREOS)}) "
     "and u.confirmation_token is not null and u.recovery_token is not null "
     "and u.email_change_token_new is not null;"),
    ("identidades de correo de esas cuentas", "6",
     "select count(*) from auth.identities i join auth.users u on u.id = i.user_id "
     f"where i.provider = 'email' and u.email in ({', '.join(repr(c) for c in CORREOS)});"),
    ("usuarios de arranque", "6",
     f"select count(*) from public.usuario where organizacion_id in {LAS_DOS};"),
    ("usuarios en Alfa", "4",
     f"select count(*) from public.usuario where organizacion_id = '{ALFA}';"),
    ("usuarios en Beta", "2",
     f"select count(*) from public.usuario where organizacion_id = '{BETA}';"),
    ("usuarios cuyo correo NO es el de su cuenta", "0",
     "select count(*) from public.usuario s join auth.users u on u.id = s.id "
     f"where s.organizacion_id in {LAS_DOS} and lower(s.correo) <> lower(u.email);"),
    ("roles de arranque", "7",
     f"select count(*) from public.usuario_rol where organizacion_id in {LAS_DOS};"),
    ("roles DISTINTOS en Alfa (los tres del sistema)", "3",
     f"select count(distinct rol) from public.usuario_rol where organizacion_id = '{ALFA}';"),
    # HU-02.CA-10 y D-88 punto 36: quien supervisa y además es consultor de una
    # asignación lleva los dos roles.
    ("personas con los dos roles, supervisor y consultor", "1",
     "select count(*) from (select usuario_id from public.usuario_rol "
     f"where organizacion_id = '{ALFA}' and rol in ('supervisor', 'consultor') "
     "group by usuario_id having count(*) = 2) as q;"),
    ("clientes de arranque", "3",
     f"select count(*) from public.cliente where organizacion_id in {LAS_DOS};"),
    # El límite declarado del ticket H-3: todos en una sola zona horaria.
    ("zonas horarias DISTINTAS entre los clientes", "1",
     f"select count(distinct zona_horaria) from public.cliente where organizacion_id in {LAS_DOS};"),
    ("asignaciones de arranque", "4",
     f"select count(*) from public.asignacion where organizacion_id in {LAS_DOS};"),
    # Ninguna termina: así están vigentes cualquier día en que se levante la
    # base, sin que la fecha de hoy entre en el cálculo (control F4).
    ("asignaciones que no terminan (fin nulo)", "4",
     f"select count(*) from public.asignacion where organizacion_id in {LAS_DOS} and fin is null;"),
    ("consultores con DOS asignaciones", "1",
     "select count(*) from (select consultor_id from public.asignacion "
     f"where organizacion_id in {LAS_DOS} group by consultor_id having count(*) = 2) as q;"),
    ("asignaciones cuyo supervisor es también su consultor", "0",
     f"select count(*) from public.asignacion where organizacion_id in {LAS_DOS} "
     "and supervisor_id = consultor_id;"),
    # D-86, punto 32: los datos de arranque no traen avisos.
    ("avisos de arranque", "0",
     f"select count(*) from public.aviso_inicio where organizacion_id in {LAS_DOS};"),
]


def main() -> int:
    fallas = 0

    print("Validación 1 a 1 de los datos de arranque (solo lectura):")
    for objeto, esperado, consulta in COMPROBACIONES:
        encontrado = psql_ok(consulta).strip()
        if encontrado == esperado:
            print(f"  ✓ {objeto}\t{esperado}\t{encontrado}\tOK")
        else:
            fallas += 1
            print(f"  ✗ {objeto}\t{esperado}\t{encontrado}\tFALLA")

    print("\nCasos con el motor y con el servicio de autenticación:")

    def caso(nombre: str, condicion: bool, detalle: str) -> None:
        nonlocal fallas
        if condicion:
            print(f"✓ {nombre}: {detalle}")
        else:
            fallas += 1
            print(f"✗ {nombre}: {detalle}")

    # ---- las cuentas entran de verdad -------------------------------------
    # Es el caso que ninguna comprobación en SQL puede hacer: el fichero de
    # datos no puede llamar al servicio. Y es el que cazó que tres campos de
    # token en nulo dejan la cuenta sin poder entrar.
    pases, entraron = {}, 0
    for correo in CORREOS:
        codigo, cuerpo = api("POST", "/auth/v1/token?grant_type=password",
                             {"email": correo, "password": CLAVE})
        if codigo == 200:
            entraron += 1
            pases[correo] = contenido(cuerpo["access_token"])
    caso("P1 las seis cuentas de arranque entran con su contraseña",
         entraron == 6, f"entraron {entraron} de 6")
    if entraron != 6:
        print("prueba-datos-de-arranque: sin los seis pases no se pueden correr los demás casos.")
        return 1

    codigo, _ = api("POST", "/auth/v1/token?grant_type=password",
                    {"email": DIRECCION_ALFA, "password": CLAVE + "-no"})
    caso("N1 una cuenta de arranque no entra con otra contraseña",
         codigo == 400, f"el servicio respondió {codigo}")

    # ---- la organización propia y la del otro lado ------------------------
    r = con_pase("authenticated", pases[DIRECCION_ALFA], f"select public.es_mi_organizacion('{ALFA}');")
    caso("P2 quien entra en Alfa reconoce su organización", responde(r) == "t", responde(r))
    r = con_pase("authenticated", pases[DIRECCION_ALFA], f"select public.es_mi_organizacion('{BETA}');")
    caso("N2 quien entra en Alfa NO reconoce la organización del otro lado",
         responde(r) == "f", responde(r))

    # ---- usuarios: la dirección ve los suyos y ninguno del otro lado ------
    # Es lo que hacen falta dos organizaciones para poder ver: con datos a un
    # solo lado, una regla demasiado amplia no se nota.
    r = con_pase("authenticated", pases[DIRECCION_ALFA],
                 f"select count(*) from public.usuario where organizacion_id = '{ALFA}';")
    caso("P3 la dirección de Alfa ve los 4 usuarios de Alfa", responde(r) == "4", responde(r))
    r = con_pase("authenticated", pases[DIRECCION_ALFA],
                 f"select count(*) from public.usuario where organizacion_id = '{BETA}';")
    caso("N3 la dirección de Alfa no ve ningún usuario de Beta", responde(r) == "0", responde(r))

    # ---- asignaciones: las propias, y no las de otro consultor ------------
    r = con_pase("authenticated", pases[CONSULTORIA_ALFA],
                 "select count(*) from public.asignacion;")
    caso("P4 el consultor de Alfa ve sus DOS asignaciones", responde(r) == "2", responde(r))
    r = con_pase("authenticated", pases[CONSULTORIA_ALFA],
                 f"select count(*) from public.asignacion where id = '{ASIGNACION_DEL_SUPCONS}';")
    caso("N4 el consultor de Alfa no ve la asignación del otro consultor de su organización",
         responde(r) == "0", responde(r))
    r = con_pase("authenticated", pases[SUPCONS_ALFA],
                 f"select count(*) from public.asignacion where id = '{ASIGNACION_DEL_SUPCONS}';")
    caso("P5 quien supervisa y tiene asignación propia ve la suya (HU-02.CA-10)",
         responde(r) == "1", responde(r))

    # ---- con qué identidad se cargan estos datos (D-109) ------------------
    # El negativo es la razón de ser de la decisión: la credencial del sistema
    # no puede escribir roles, así que los datos de arranque no pueden ir con
    # ella. El positivo es su control: con el rol de las migraciones sí entra.
    alta = (f"insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            f"((select id from public.usuario where correo = '{DIRECCION_ALFA}'), '{ALFA}', 'consultor');")
    r = psql(f"begin;\nset local role service_role;\n{alta}\nrollback;\n")
    caso("N5 la credencial del sistema NO puede escribir un rol (D-109)",
         r.returncode != 0 and "permission denied" in r.stderr,
         (r.stderr.strip().splitlines() or ["se aceptó"])[0])
    r = psql(f"begin;\n{alta}\nrollback;\n")
    caso("P6 control de N5: el rol de las migraciones sí puede escribirlo",
         r.returncode == 0, "se aceptó" if r.returncode == 0 else r.stderr.strip())

    # ---- cargarlos dos veces se detiene con nuestro mensaje ---------------
    # El estándar pide que un dato propio que ya existe sea una anomalía que
    # detiene, no un INSERT que se intenta y que el motor rechaza con su propio
    # mensaje.
    r = psql(leer_sql(SEMILLA))
    caso("N6 cargar los datos de arranque por segunda vez se detiene con nuestro mensaje",
         r.returncode != 0 and "ABORTA: los datos de arranque ya están cargados" in r.stderr,
         (r.stderr.strip().splitlines() or ["se aceptó"])[0])

    total = len(COMPROBACIONES) + 12
    if fallas:
        print(f"prueba-datos-de-arranque: {fallas} de {total} casos no dan lo esperado.")
        return 1
    print(f"prueba-datos-de-arranque: {total} de {total} casos dan lo esperado.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
