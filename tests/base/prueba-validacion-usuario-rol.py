#!/usr/bin/env python3
"""
Prueba de la validación 1 a 1 de la migración de los roles (HU-02.1, tramo 5):
la base tal como queda debe dar todo OK, y cada desvío de la spec debe
aparecer como FALLA en su fila. Misma forma que
tests/base/prueba-validacion-sesion.py.

Cada desvío se hace dentro de una transacción que se deshace al final, como
superusuario de la base local. No deja nada en la base.

Uso:  python3 tests/base/prueba-validacion-usuario-rol.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import sys
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql  # noqa: E402

VALIDACION = RAIZ / "supabase" / "validaciones" / "20261127140000_usuario_rol.sql"

TABLA = "tabla usuario_rol"
PK = "llave primaria de usuario_rol"
FK = "llave foránea de usuario_rol a usuario"
CHECK = "CHECK del rol de usuario_rol"
REGLAS = "reglas de usuario_rol activadas y forzadas"
SEPARACION = "regla restrictiva usuario_rol_separacion"
R_ROL = "regla permisiva usuario_rol_propio_o_direccion"
R_USUARIO = "regla permisiva usuario_por_rol"
R_CLIENTE = "regla permisiva cliente_por_rol"
R_ASIGNACION = "regla permisiva asignacion_por_rol"
R_AVISO = "regla permisiva aviso_inicio_por_rol"
CERRADA = "reglas permisivas de las cinco tablas (lista cerrada)"
F_ROL = "función public.tengo_rol(text)"
F_SUPERVISA = "función public.supervisa_a(uuid)"
F_ASIGNACION = "función public.puedo_ver_asignacion(uuid)"
F_CLIENTE = "función public.puedo_ver_cliente(uuid)"
D_ASIGNACION = "disparador asignacion_roles_coherentes"
D_ROL = "disparador usuario_rol_en_uso"
CANDADOS = "los candados se toman en orden de identificador y sin tocar la llave"
P_AUTH = "privilegios de authenticated (solo leer)"
P_ANON = "privilegios de anon (ninguno)"
P_SISTEMA = "privilegios de service_role (sin tocar aviso_inicio)"

FILAS = {TABLA, PK, FK, CHECK, REGLAS, SEPARACION, R_ROL, R_USUARIO, R_CLIENTE, R_ASIGNACION, R_AVISO,
         CERRADA, F_ROL, F_SUPERVISA, F_ASIGNACION, F_CLIENTE, D_ASIGNACION, D_ROL, CANDADOS,
         P_AUTH, P_ANON, P_SISTEMA}

# (nombre, desvío, None si todo debe dar OK o la fila que debe dar FALLA)
CASOS = [
    ("P1 la base tal como queda tras la migración", "", None),

    # ---- la tabla y sus restricciones
    # El rol no puede admitir nulo —es parte de la llave primaria y la base no
    # deja quitarle el NOT NULL—, así que el desvío que sí se puede provocar es
    # cambiarle el tipo.
    ("N1 el rol deja de ser text",
     "alter table public.usuario_rol alter column rol type varchar(20);", TABLA),
    ("N2 usuario_rol admite una organización nula",
     "alter table public.usuario_rol alter column organizacion_id drop not null;", TABLA),
    ("N3 sin la llave primaria (usuario_id, rol)",
     "alter table public.usuario_rol drop constraint usuario_rol_pkey cascade;", PK),
    # Desde H-3 la base trae datos de arranque, y entre ellos hay una persona
    # con DOS roles —quien supervisa y además tiene asignación propia, que es
    # justo lo que D-56 y HU-02.CA-10 exigen—. Con esa fila, una llave primaria
    # de solo el usuario la rechaza el dato y no la estructura, así que el caso
    # no probaría nada. El desvío empieza dejando un rol por persona; el
    # disparador que impide quitar un rol en uso se apaga antes, porque esa
    # persona tiene una asignación que no ha terminado. Todo dentro de la misma
    # transacción que se deshace: no queda nada en la base.
    ("N4 la llave primaria pasa a ser solo el usuario",
     "alter table public.usuario_rol disable trigger usuario_rol_en_uso;"
     "delete from public.usuario_rol where (usuario_id, rol) not in "
     "(select usuario_id, min(rol) from public.usuario_rol group by usuario_id);"
     "alter table public.usuario_rol drop constraint usuario_rol_pkey cascade;"
     "alter table public.usuario_rol add constraint usuario_rol_pkey primary key (usuario_id);", PK),
    ("N5 la llave foránea no lleva la organización",
     "alter table public.usuario_rol drop constraint usuario_rol_usuario_fkey;"
     "alter table public.usuario_rol add constraint usuario_rol_usuario_fkey "
     "foreign key (usuario_id) references public.usuario (id);", FK),
    ("N6 sin el CHECK de los tres roles",
     "alter table public.usuario_rol drop constraint usuario_rol_rol_check;", CHECK),
    ("N7 el CHECK admite un cuarto rol",
     "alter table public.usuario_rol drop constraint usuario_rol_rol_check;"
     "alter table public.usuario_rol add constraint usuario_rol_rol_check "
     "check (rol in ('consultor', 'supervisor', 'direccion', 'gerente'));", CHECK),

    # ---- reglas de la base
    ("N8 las reglas de usuario_rol no están forzadas para el dueño",
     "alter table public.usuario_rol no force row level security;", REGLAS),
    ("N9 las reglas de usuario_rol están apagadas",
     "alter table public.usuario_rol disable row level security;", REGLAS),
    ("N10 sin la regla restrictiva de separación en usuario_rol",
     "drop policy usuario_rol_separacion on public.usuario_rol;", SEPARACION),
    ("N11 la regla de separación de usuario_rol pasa a permisiva",
     "drop policy usuario_rol_separacion on public.usuario_rol;"
     "create policy usuario_rol_separacion on public.usuario_rol as permissive for all to public "
     "using (public.es_mi_organizacion(organizacion_id)) "
     "with check (public.es_mi_organizacion(organizacion_id));", SEPARACION),

    # ---- las cinco reglas por rol
    ("N12 sin la regla de usuario_rol por rol",
     "drop policy usuario_rol_propio_o_direccion on public.usuario_rol;", R_ROL),
    ("N13 la regla de usuario_rol deja ver los roles de toda la organización a cualquiera",
     "drop policy usuario_rol_propio_o_direccion on public.usuario_rol;"
     "create policy usuario_rol_propio_o_direccion on public.usuario_rol for select to authenticated "
     "using (true);", R_ROL),
    ("N14 la regla de usuario deja ver a cualquier compañero, no solo a los supervisados",
     "drop policy usuario_por_rol on public.usuario;"
     "create policy usuario_por_rol on public.usuario for select to authenticated using (true);", R_USUARIO),
    ("N15 sin la regla de cliente por rol", "drop policy cliente_por_rol on public.cliente;", R_CLIENTE),
    ("N16 la regla de asignacion deja ver las de los compañeros",
     "drop policy asignacion_por_rol on public.asignacion;"
     "create policy asignacion_por_rol on public.asignacion for select to authenticated using (true);",
     R_ASIGNACION),
    ("N17 la regla de aviso_inicio pasa a permitir también escribir",
     "drop policy aviso_inicio_por_rol on public.aviso_inicio;"
     "create policy aviso_inicio_por_rol on public.aviso_inicio for all to authenticated "
     "using (public.puedo_ver_asignacion(asignacion_id));", R_AVISO),
    ("N18 una regla permisiva de más, que abre una tabla entera",
     "create policy otra on public.asignacion for select to authenticated using (true);", CERRADA),
    ("N19 una regla permisiva de más en una tabla sin reglas por rol",
     "create policy otra on public.organizacion for select to anon using (true);", CERRADA),

    # ---- las cuatro funciones auxiliares
    ("N20 tengo_rol deja de correr con los privilegios de su dueño",
     "alter function public.tengo_rol(text) security invoker;", F_ROL),
    # Esta validación comprueba las propiedades de cada función, no su cuerpo:
    # una que respondiera «sí» a cualquier rol conservando volatilidad,
    # privilegios, search_path y permisos pasaría por aquí. Lo que hace cada
    # función con datos lo prueba tests/base/prueba-usuario-rol.py (con un
    # `select true` en tengo_rol, P4, P9 y P14 fallarían).
    ("N21 sin la función tengo_rol", "drop function public.tengo_rol(text) cascade;", F_ROL),
    ("N22 supervisa_a deja de ser STABLE",
     "create or replace function public.supervisa_a(consultor uuid) returns boolean language sql volatile "
     "security definer set search_path = '' as 'select false';", F_SUPERVISA),
    ("N23 supervisa_a pierde el search_path vacío",
     "alter function public.supervisa_a(uuid) reset search_path;", F_SUPERVISA),
    ("N24 puedo_ver_asignacion se vuelve STRICT y un nulo deja de responder «no»",
     "alter function public.puedo_ver_asignacion(uuid) strict;", F_ASIGNACION),
    ("N25 puedo_ver_cliente la puede ejecutar quien no ha entrado",
     "grant execute on function public.puedo_ver_cliente(uuid) to anon;", F_CLIENTE),

    # ---- los dos disparadores
    ("N26 sin el disparador que comprueba los roles de la asignación",
     "drop trigger asignacion_roles_coherentes on public.asignacion;", D_ASIGNACION),
    ("N27 el disparador de la asignación solo corre al insertar, no al cambiar",
     "drop trigger asignacion_roles_coherentes on public.asignacion;"
     "create trigger asignacion_roles_coherentes after insert on public.asignacion "
     "for each row execute function public.comprobar_roles_de_asignacion();", D_ASIGNACION),
    ("N27b el disparador de la asignación se adelanta a las restricciones de la tabla",
     "drop trigger asignacion_roles_coherentes on public.asignacion;"
     "create trigger asignacion_roles_coherentes before insert or update on public.asignacion "
     "for each row execute function public.comprobar_roles_de_asignacion();", D_ASIGNACION),
    ("N28 el disparador de la asignación queda apagado",
     "alter table public.asignacion disable trigger asignacion_roles_coherentes;", D_ASIGNACION),
    ("N29 sin el disparador que retiene el rol en uso",
     "drop trigger usuario_rol_en_uso on public.usuario_rol;", D_ROL),
    ("N30 el disparador del rol solo corre al quitar, no al cambiarlo por otro",
     "drop trigger usuario_rol_en_uso on public.usuario_rol;"
     "create trigger usuario_rol_en_uso before delete on public.usuario_rol "
     "for each row execute function public.impedir_quitar_rol_en_uso();", D_ROL),
    ("N31 el disparador de la asignación deja de tomar los candados en orden de identificador",
     "create or replace function public.comprobar_roles_de_asignacion() returns trigger "
     "language plpgsql set search_path = '' as $f$ begin return new; end; $f$;", CANDADOS),
    ("N32 el disparador del rol deja de tomar el candado del usuario",
     "create or replace function public.impedir_quitar_rol_en_uso() returns trigger "
     "language plpgsql set search_path = '' as $f$ begin return old; end; $f$;", CANDADOS),
    # N31b y N32b no QUITAN el candado como N31 y N32: lo RETROCEDEN a
    # FOR UPDATE, que es el defecto concreto que la corrección del tramo 5
    # quitó. Hacen falta aparte porque la fila 19 es, desde esa corrección, la
    # ÚNICA pieza automática que fija el modo —la prueba de concurrencia toma
    # los candados a mano y no lo fija—, y hasta aquí esa detección solo se
    # había comprobado con un experimento de un uso, sin artefacto en el
    # repositorio (hallazgo del paso 7 de G6, 28/11/2026).
    ("N31b el disparador de la asignación retrocede el modo del candado a FOR UPDATE",
     "create or replace function public.comprobar_roles_de_asignacion() returns trigger "
     "language plpgsql set search_path = '' as $f$ begin "
     "perform 1 from public.usuario u where u.id in (new.consultor_id, new.supervisor_id) "
     "order by u.id for update; return new; end; $f$;", CANDADOS),
    ("N32b el disparador del rol retrocede el modo del candado a FOR UPDATE",
     "create or replace function public.impedir_quitar_rol_en_uso() returns trigger "
     "language plpgsql set search_path = '' as $f$ begin "
     "perform 1 from public.usuario u where u.id = old.usuario_id for update; "
     "return old; end; $f$;", CANDADOS),

    # ---- privilegios
    ("N33 las personas pueden insertar roles", "grant insert on public.usuario_rol to authenticated;", P_AUTH),
    ("N34 las personas pueden editar asignaciones", "grant update on public.asignacion to authenticated;",
     P_AUTH),
    ("N35 a las personas les falta leer una de las cinco tablas",
     "revoke select on public.cliente from authenticated;", P_AUTH),
    ("N36 quien no ha entrado puede leer los roles", "grant select on public.usuario_rol to anon;", P_ANON),
    ("N37 la credencial del sistema recibe permiso de insertar avisos",
     "grant insert on public.aviso_inicio to service_role;", P_SISTEMA),
]


def correr(desvio: str):
    r = psql(f"begin;\n{desvio}\n{VALIDACION.read_text(encoding='utf-8')}\nrollback;\n",
             usuario="supabase_admin")
    if r.returncode != 0:
        return None, None, r.stderr.strip()
    filas, nombres = {}, []
    for linea in r.stdout.splitlines():
        partes = linea.split("\t")
        if len(partes) == 4:
            filas[partes[0]] = partes[3]
            nombres.append(partes[0])
        else:
            nombres.append(f"(fila mal formada: {linea!r})")
    return filas, nombres, None


def decidir(filas: dict, nombres: list, fila) -> tuple:
    """¿La salida es la esperada? Exactamente las filas de FILAS, sin repetidas; todo OK, o FALLA en `fila`."""
    if not filas:
        return False, "la validación no devolvió filas"
    if len(nombres) != len(FILAS) or set(nombres) != FILAS:
        return False, (f"no da exactamente las {len(FILAS)} filas esperadas: dio {len(nombres)}; "
                       f"faltan {sorted(FILAS - set(nombres))}, sobran {sorted(set(nombres) - FILAS)}")
    fallas = sorted(k for k, v in filas.items() if v != "OK")
    if fila is None:
        return (not fallas), ("todo OK" if not fallas else f"fallas inesperadas: {fallas}")
    return (filas.get(fila) == "FALLA"), (f"marca «{fila}»" if filas.get(fila) == "FALLA"
                                          else f"no marca «{fila}»; marcó {fallas}")


def main() -> int:
    if not VALIDACION.is_file():
        print(f"FALLA: no existe {VALIDACION.relative_to(RAIZ)}.")
        return 1
    malos = 0
    for nombre, desvio, fila in CASOS:
        filas, nombres, error = correr(desvio)
        if error is not None:
            malos += 1
            print(f"✗ {nombre}: la base rechazó el caso.\n  {error.splitlines()[0]}")
            continue
        ok, detalle = decidir(filas, nombres, fila)
        malos += 0 if ok else 1
        print(f"{'✓' if ok else '✗'} {nombre}: {detalle}")
    # Cada fila tiene al menos un desvío que la marca.
    sin_caso = sorted(FILAS - {f for _, _, f in CASOS if f})
    ok = not sin_caso
    malos += 0 if ok else 1
    print(f"{'✓' if ok else '✗'} N38 cada fila tiene un desvío que la marca: "
          f"{'sí' if ok else 'faltan ' + ', '.join(sin_caso)}")
    total = len(CASOS) + 1
    print(f"prueba-validacion-usuario-rol: {total - malos} de {total} casos dan lo esperado.")
    return 1 if malos else 0


if __name__ == "__main__":
    sys.exit(main())
