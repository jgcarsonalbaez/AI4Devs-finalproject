#!/usr/bin/env python3
"""
Prueba con dos sesiones de verdad del MODO de los candados que toman los
disparadores de HU-02.1 (tramo 5).
Origen: openspec/specs/aviso-inicio/spec.md, requisito «La asignación es
coherente en la base» (los candados); supabase/migrations/20261127140000_usuario_rol.sql,
sección «POR QUÉ LOS CANDADOS».

QUÉ PRUEBA, Y POR QUÉ EXISTE

Los dos disparadores —`comprobar_roles_de_asignacion` sobre `asignacion` y
`impedir_quitar_rol_en_uso` sobre `usuario_rol`— toman un candado sobre la
fila del usuario para que una asignación nueva y un rol quitado a la vez no se
cuelen entre las dos comprobaciones. Lo que importa no es solo el orden en que
se toman: es el MODO.

Las llaves foráneas de esas mismas escrituras ya dejan un `FOR KEY SHARE`
sobre la fila del usuario. `FOR UPDATE` choca con el `FOR KEY SHARE` de otra
transacción, así que dos transacciones que tocaran a las mismas personas se
quedaban cada una con su `KEY SHARE` esperando el `FOR UPDATE` de la otra: un
bloqueo cruzado, que el motor rompe abortando una. El orden de identificador no
lo evitaba, porque el candado en conflicto se toma ANTES de que el disparador
corra. `FOR NO KEY UPDATE` es compatible con `KEY SHARE` y sigue siendo
exclusivo entre los dos disparadores, que es lo único que hace falta.

Los tres casos comprueban exactamente eso, con dos sesiones abiertas a la vez:

  P1 — `FOR NO KEY UPDATE` pasa aunque otra sesión tenga `FOR KEY SHARE`.
  P2 — dos `FOR NO KEY UPDATE`, uno tras otro, no abortan: no hay bloqueo
       cruzado. **Lo que P2 NO observa es que la segunda espere:** `bloqueadas()`
       se mide una sola vez, después de la petición de s1, y después de la de s2
       no se mide nada; la única afirmación de P2 es que ninguna sesión fue
       abortada. Con `for key share` —que no excluye nada— P2 pasa igual.
  N1 — `FOR UPDATE` tras el `FOR KEY SHARE` de otra sesión se queda esperando,
       y con las dos direcciones a la vez el motor declara el bloqueo cruzado.
       Este caso es el defecto que la corrección quita: demuestra POR QUÉ el
       modo importa.

LO QUE ESTA PRUEBA NO HACE, dicho sin rodeos. Dos cosas, y las dos se
afirmaron de más antes de decirlas así:

  1. **No falla si alguien vuelve a poner `FOR UPDATE` en un disparador.** Los
     modos van escritos a mano en el SQL de cada caso; la prueba no lee el
     cuerpo de las funciones ni dispara ningún disparador. Lo que demuestra es
     una PROPIEDAD del motor, no qué modo usa nuestro código. Un retroceso del
     modo lo caza la validación 1 a 1 (fila 19), y que la validación lo caza lo
     fijan los casos N31b y N32b de
     tests/base/prueba-validacion-usuario-rol.py, que recrean cada función con
     `FOR UPDATE` y exigen que la fila la marque.
  2. **No observa que la segunda sesión espere**, que es la otra mitad de por
     qué `FOR NO KEY UPDATE` sirve. Esa mitad se apoya en la matriz de
     compatibilidad del motor —dos `NO KEY UPDATE` sobre la misma fila entran
     en conflicto— y NO en esta prueba. Está escrita así a propósito: medirlo
     con `bloqueadas()` tal como está no valdría, porque cuenta cualquier
     espera del clúster (ver el hallazgo 5 de la revisión interna, en ticket
     propio); cuando ese contador filtre por los `pid` de las dos sesiones,
     P2 puede ganar la medición y entonces sí podrá afirmarlo.

Las dos frases anteriores de esta cabecera —«falla si alguien vuelve a poner
`FOR UPDATE`» y «la segunda espera»— eran falsas. La primera contradecía el
límite que esta misma cabecera declara abajo (hallazgo 2 de la revisión
interna); la segunda nació AL CORREGIR la primera, y la cazó la revisión del
paso 7 siguiente.

LÍMITE DECLARADO, y es importante: el experimento toma los candados a mano
sobre una fila de `public.organizacion` que esta prueba crea y borra, no
disparando los disparadores con un escenario de negocio completo. La
compatibilidad entre modos de candado de fila es del motor y no depende de la
tabla, así que probarla así es estable y rápido; que los disparadores usen ese
modo, en ese orden, lo comprueba la validación 1 a 1 leyendo el cuerpo de las
dos funciones (supabase/validaciones/20261127140000_usuario_rol.sql, fila 19).
Las dos piezas juntas cubren la propiedad; ninguna sola la cubre.

Nada queda escrito: la organización de prueba se borra al terminar, también si
un caso falla.

Uso:  python3 tests/base/prueba-candados-concurrencia.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import subprocess
import sys
import time
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import contenedor, limpiar, limpieza_incompleta, psql, psql_ok  # noqa: E402

# Cuánto se le da a una sesión para bloquearse antes de mirar si lo hizo. El
# detector de bloqueos cruzados del motor espera 1 s por omisión, así que este
# margen va por encima para que el motor llegue a decidir.
ESPERA = 2.0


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


class Sesion:
    """Una sesión psql abierta, a la que se le mandan sentencias de a una.

    No se lee la respuesta sentencia por sentencia a propósito: una sentencia
    que se bloquea no responde, y eso es justo lo que hay que poder provocar.
    Lo que dijo la sesión se lee al cerrarla, con `cerrar()`.
    """

    def __init__(self, nombre: str):
        self.nombre = nombre
        self.proceso = subprocess.Popen(
            ["docker", "exec", "-i", contenedor(), "psql", "-U", "postgres", "-d", "postgres",
             "-X", "-q", "-At", "-F", "\t", "-v", "ON_ERROR_STOP=0"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)

    def manda(self, sql: str) -> None:
        """Manda una sentencia y sigue, sin esperar su respuesta."""
        self.proceso.stdin.write(sql + "\n")
        self.proceso.stdin.flush()

    def viva(self) -> bool:
        """¿La sesión sigue trabajando (o esperando un candado)?"""
        return self.proceso.poll() is None

    def cerrar(self) -> str:
        """Cierra la sesión y devuelve todo lo que dijo, salida y errores."""
        try:
            salida, errores = self.proceso.communicate(input="\\q\n", timeout=30)
        except subprocess.TimeoutExpired:
            self.proceso.kill()
            salida, errores = self.proceso.communicate()
            return f"(la sesión {self.nombre} no cerró en 30 s) {salida} {errores}"
        return f"{salida}\n{errores}".strip()


def bloqueadas() -> int:
    """Cuántas sesiones están esperando un candado ahora mismo."""
    salida = psql_ok("select count(*) from pg_stat_activity "
                     "where wait_event_type = 'Lock' and backend_type = 'client backend';")
    return int(salida.strip() or 0)


def experimento(modo: str, org: str) -> tuple:
    """Dos sesiones sobre la misma fila, cada una con su KEY SHARE, pidiendo `modo`.

    Devuelve (se bloqueó la primera, lo que dijeron las dos sesiones).
    """
    s1, s2 = Sesion("s1"), Sesion("s2")
    try:
        # Las dos toman el candado que deja una llave foránea. Son compatibles
        # entre sí, así que ninguna espera.
        for s in (s1, s2):
            s.manda("begin;")
            s.manda(f"select 1 from public.organizacion where id = '{org}' for key share;")
        time.sleep(0.5)

        # La primera pide el candado del disparador. Con FOR UPDATE choca con
        # el KEY SHARE de la otra y se queda esperando.
        s1.manda(f"select 1 from public.organizacion where id = '{org}' {modo};")
        time.sleep(ESPERA)
        espero_s1 = bloqueadas() > 0

        # La segunda pide el mismo candado: si la primera estaba esperando a la
        # segunda, aquí se cierra el círculo y el motor aborta una.
        s2.manda(f"select 1 from public.organizacion where id = '{org}' {modo};")
        time.sleep(ESPERA)

        for s in (s1, s2):
            s.manda("commit;")
        return espero_s1, f"{s1.cerrar()} | {s2.cerrar()}"
    finally:
        for s in (s1, s2):
            if s.viva():
                s.proceso.kill()


def main() -> int:
    p = Prueba("prueba-candados-concurrencia")
    org = str(uuid.uuid4())

    r = psql(f"insert into public.organizacion (id, nombre, zona_horaria) "
             f"values ('{org}', 'Concurrencia {org[:8]}', 'America/Panama');")
    if r.returncode != 0:
        print(f"✗ preparación: no se pudo crear la organización de prueba: {r.stderr.strip()[:200]}")
        print("prueba-candados-concurrencia: 0 casos corridos.")
        return 1

    try:
        # --- El modo que usan los disparadores ---
        espero, dijeron = experimento("for no key update", org)
        p.caso("P1 con FOR NO KEY UPDATE la primera no espera al KEY SHARE de la otra",
               not espero, f"esperó={espero}")
        p.caso("P2 con FOR NO KEY UPDATE no hay bloqueo cruzado: ninguna sesión se aborta",
               "deadlock" not in dijeron.lower(), dijeron[:160] or "(sin mensajes)")

        # --- El modo que tenían antes, y por el que esta prueba existe ---
        espero, dijeron = experimento("for update", org)
        p.caso("N1 con FOR UPDATE la primera se queda esperando el KEY SHARE de la otra, "
               "y las dos a la vez dan bloqueo cruzado",
               espero and "deadlock" in dijeron.lower(), f"esperó={espero} · {dijeron[:160]}")
    finally:
        # Los parámetros que el disparador de HU-07.1 le crea a toda
        # organización, antes de la organización: la llave foránea la retiene.
        limpiar(f"delete from public.parametro where organizacion_id = '{org}';",
                "parámetros de la organización de prueba")
        limpiar(f"delete from public.organizacion where id = '{org}';",
                f"organización de prueba {org}")

    sucias = limpieza_incompleta()
    if sucias:
        resultado = p.cierre()
        print(f"prueba-candados-concurrencia: ROJO por la limpieza, no por los casos — "
              f"quedó sin hacer: {', '.join(sucias)}.")
        return 1 if resultado == 0 else resultado
    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
