#!/usr/bin/env python3
"""
Prueba con dos sesiones de verdad del MODO de los candados que toman los
disparadores de HU-02.1 (tramo 5).
Origen: openspec/specs/aviso-inicio/spec.md, requisito «La asignación es
coherente en la base» (los candados); supabase/migrations/20261127140000_usuario_rol.sql,
sección «POR QUÉ LOS CANDADOS».
Corregida en `H-5` (tramo 8), que cierra el hallazgo 5 de la revisión interna
del paso 7 sobre el tramo 5 (docs/revisiones/ticket-deuda-revision-interna-tramo-5-20261130-v3.md).

AMPLIADA el 01/12/2026 con dos experimentos más, por los hallazgos 3 y 9 de la
ronda 1 de Thibaut sobre el tramo 8: el turno de la ejecución recurrente con
dos llamadas a la vez (P3, P4, N2; requisito «Protección de la ejecución
recurrente», punto 5) y dos peticiones de aviso a la vez de punta a punta (P5,
P6, N3; escenario «dos peticiones a la vez» de aviso-inicio, sin su excepción
del tope de 8 s de la API, D-140, que esta suite no ejecuta). N2 y N3 se
vieron en rojo contra un turno que retomaba siempre y contra la operación del
aviso sin su candado. El de los avisos CONFIRMA datos y se limpia con el
superusuario de la base local: está dicho en `experimento_aviso`.

Y el 01/12/2026, por el hallazgo 2 —ALTO— de la ronda 2 de Thibaut sobre el
tramo 8, una segunda corrida del de los avisos (P7, N4): la segunda petición
manda su instante 4 min 45 s atrás y la primera retiene el candado 30 s. N4 se
vio en rojo contra la función que leía el reloj después del candado —la
segunda murió por la tolerancia en vez de devolver el mismo aviso— y pasa con
20261202013000_reloj_antes_del_candado. Suma ~30 s a la suite, a propósito.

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
  P2 — el segundo `FOR NO KEY UPDATE` **espera** al primero —ahí está la
       exclusividad entre los dos disparadores— y ninguna sesión se aborta: no
       hay bloqueo cruzado. Con `for key share`, que no excluye nada, P2 se
       pone rojo, porque la segunda sesión no esperaría.
  N1 — `FOR UPDATE` tras el `FOR KEY SHARE` de otra sesión se queda esperando,
       y con las dos direcciones a la vez el motor declara el bloqueo cruzado.
       Este caso es el defecto que la corrección quita: demuestra POR QUÉ el
       modo importa.

CÓMO SE MIDE, Y POR QUÉ ASÍ. Tres piezas, y las tres nacen del hallazgo 5:

  1. **Cada sesión dice su `pid` de servidor** al abrirse, y la espera se mide
     SOLO sobre esos dos `pid` (`esperando()`). Antes se contaban las esperas
     de candado de todo el clúster: con una espera ajena —dos sesiones de otra
     prueba, o una consola abierta— P1 se ponía rojo sin que nada de lo que
     prueba hubiese cambiado. Medido el 28/11/2026 y vuelto a medir el
     01/12/2026 con el código sin corregir: con una espera de candado ajena la
     prueba caía a **2 de 3, con P1 en rojo**.
  2. **Cada sesión confirma por dónde va con una marca que se LEE**
     (`marca()` y `resolver()`). Antes se mandaban las sentencias sin leer
     nada y se esperaba un tiempo fijo: si `psql` tardaba más que la espera,
     los dos casos positivos pasaban **con las sesiones sin haber hecho nada**.
     Ahora no hay tiempo fijo: se espera hasta que la sesión está en uno de los
     dos únicos estados posibles —pasó el candado (llegó su marca) o lo está
     esperando (su `pid` aparece esperando un `Lock`)—, y si no llega a ninguno
     el caso se pone rojo diciendo eso.
  3. **El bloqueo cruzado se afirma por su CÓDIGO, `40P01`**, no por la
     palabra «deadlock». El mensaje del motor está en el idioma de
     `lc_messages`: con el servidor en otro idioma, buscar la palabra cambiaba
     de significado sin avisar. El código no cambia con el idioma. Para que
     `psql` lo imprima, las sesiones se abren con `\\set VERBOSITY verbose`.

LO QUE ESTA PRUEBA NO HACE, dicho sin rodeos:

  1. **No falla si alguien vuelve a poner `FOR UPDATE` en un disparador.** Los
     modos van escritos a mano en el SQL de cada caso; la prueba no lee el
     cuerpo de las funciones ni dispara ningún disparador. Lo que demuestra es
     una PROPIEDAD del motor, no qué modo usa nuestro código. Un retroceso del
     modo lo caza la validación 1 a 1 (fila 19), y que la validación lo caza lo
     fijan los casos N31b y N32b de
     tests/base/prueba-validacion-usuario-rol.py, que recrean cada función con
     `FOR UPDATE` y exigen que la fila la marque.
  2. **No afirma CUÁL de las dos sesiones aborta el motor en N1.** El motor
     elige, y no se documenta que elija siempre la misma: afirmarlo sería
     hacer depender la prueba de algo que no está garantizado (control F4). Lo
     que N1 afirma es que la primera esperó y que el bloqueo cruzado ocurrió.

LÍMITE DECLARADO, y es importante: el experimento toma los candados a mano
sobre una fila de `public.organizacion` que esta prueba crea y borra, no
disparando los disparadores con un escenario de negocio completo. La
compatibilidad entre modos de candado de fila es del motor y no depende de la
tabla, así que probarla así es estable y rápido; que los disparadores usen ese
modo, en ese orden, lo comprueba la validación 1 a 1 leyendo el cuerpo de las
dos funciones (supabase/validaciones/20261127140000_usuario_rol.sql, fila 19).
Las dos piezas juntas cubren la propiedad; ninguna sola la cubre.

SEGUNDO LÍMITE DECLARADO, el de la limpieza. Las transacciones de las dos
sesiones se deshacen (`rollback`), así que de ellas no queda nada; pero la
organización sobre la que pelean **se confirma**, y tiene que confirmarse,
porque las dos sesiones no la verían si no. Esa es la diferencia con las
pruebas hermanas, que trabajan enteras dentro de transacciones deshechas: aquí
el borrado del `finally` es la única vía. Lo que lo cubre es que ese borrado
pasa por `limpiar()`, que NO se calla si falla, y por `limpieza_incompleta()`,
que pone la prueba en rojo al cerrar. Si el proceso muere de golpe —una señal,
un corte—, la fila queda: lo delata la corrida siguiente, no esta.

Uso:  python3 tests/base/prueba-candados-concurrencia.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import queue
import subprocess
import sys
import threading
import time
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import (  # noqa: E402
    anotar_limpieza_fallida, contenedor, limpiar, limpieza_incompleta, psql, psql_ok)
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# Cuánto se le da a una sesión para llegar a un estado definido: pasar el
# candado o quedarse esperándolo. No es una espera fija —se sale en cuanto el
# estado se conoce—, es el tope antes de declarar que no se supo. Por encima
# del `deadlock_timeout` del motor (1 s por omisión), para que en N1 el motor
# llegue a declarar el bloqueo cruzado.
LIMITE = 10.0

# Cada cuánto se le pregunta a la base si una sesión está esperando. Cada
# pregunta abre su propio `psql`, así que no se pregunta más rápido que esto.
PASO = 0.15

# Marca de que el flujo de una sesión se cerró. No es un dato de la base.
_FIN = object()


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

    Una sentencia que se bloquea no responde, así que no se puede leer la
    respuesta de cada sentencia y seguir. Lo que se hace es al revés: dos
    hilos vacían la salida y los errores en cuanto llegan, y quien prueba
    espera por lo que le interesa —una marca concreta— sin quedarse colgado de
    una sentencia que nunca va a contestar. Todo lo que dijo la sesión queda
    en `dijo()`.
    """

    def __init__(self, nombre: str):
        self.nombre = nombre
        self._dichos: list = []
        self._candado = threading.Lock()
        self._lineas: queue.Queue = queue.Queue()
        self._pid = None
        self.proceso = subprocess.Popen(
            ["docker", "exec", "-i", contenedor(), "psql", "-U", "postgres", "-d", "postgres",
             "-X", "-q", "-At", "-F", "\t", "-v", "ON_ERROR_STOP=0"],
            stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        self._hilos = [
            threading.Thread(target=self._bombear, args=(self.proceso.stdout, True), daemon=True),
            threading.Thread(target=self._bombear, args=(self.proceso.stderr, False), daemon=True),
        ]
        for h in self._hilos:
            h.start()
        # El código del bloqueo cruzado solo se imprime con esta verbosidad, y
        # es lo que hace que la afirmación de N1 no dependa del idioma.
        self.manda("\\set VERBOSITY verbose")

    def _bombear(self, flujo, a_la_cola: bool) -> None:
        """Vacía un flujo línea a línea, sin dejar que se llene la tubería."""
        try:
            for linea in flujo:
                linea = linea.rstrip("\n")
                with self._candado:
                    self._dichos.append(linea)
                if a_la_cola:
                    self._lineas.put(linea)
        except (ValueError, OSError):
            pass
        finally:
            if a_la_cola:
                self._lineas.put(_FIN)

    def manda(self, sql: str) -> None:
        """Manda una sentencia y sigue, sin esperar su respuesta."""
        try:
            self.proceso.stdin.write(sql + "\n")
            self.proceso.stdin.flush()
        except (BrokenPipeError, ValueError, OSError):
            # La sesión ya se fue. No se repara ni se calla: queda en lo dicho,
            # y el caso que dependa de esta sentencia se pondrá rojo por sí.
            with self._candado:
                self._dichos.append(f"(no se pudo mandar a {self.nombre}: la sesión ya estaba cerrada)")

    def marca(self, etiqueta: str) -> None:
        """Pide una marca: cuando se lee, la sesión llegó hasta aquí."""
        self.manda(f"select '{etiqueta}';")

    def espera_marca(self, etiqueta: str, limite: float) -> bool:
        """Espera hasta `limite` segundos a que la marca salga por la salida."""
        fin = time.monotonic() + limite
        while True:
            resto = fin - time.monotonic()
            if resto <= 0:
                return False
            try:
                linea = self._lineas.get(timeout=min(resto, PASO))
            except queue.Empty:
                continue
            if linea is _FIN:
                return False
            if linea.strip() == etiqueta:
                return True

    def marca_ya_llegada(self, etiqueta: str) -> bool:
        """¿La marca está ya en la cola? No espera: mira y responde."""
        while True:
            try:
                linea = self._lineas.get_nowait()
            except queue.Empty:
                return False
            if linea is _FIN:
                return False
            if linea.strip() == etiqueta:
                return True

    def pid(self) -> int:
        """El `pid` del proceso de servidor de esta sesión.

        Se pregunta una sola vez y se guarda: es el dato con el que se filtra
        la espera, así que sin él la prueba no puede medir nada. Si no llega,
        se detiene con mensaje propio en vez de medir sobre el clúster entero,
        que es justo el defecto que esta corrección quita.
        """
        if self._pid is not None:
            return self._pid
        self.manda("select 'pid=' || pg_backend_pid();")
        fin = time.monotonic() + LIMITE
        while True:
            resto = fin - time.monotonic()
            if resto <= 0:
                sys.exit(f"ERROR: la sesión {self.nombre} no dijo su pid en {LIMITE:.0f} s. "
                         f"Sin él la espera no se puede medir solo sobre esta prueba. Dijo: "
                         f"{self.dijo()[:300]}")
            try:
                linea = self._lineas.get(timeout=min(resto, PASO))
            except queue.Empty:
                continue
            if linea is _FIN:
                sys.exit(f"ERROR: la sesión {self.nombre} se cerró antes de decir su pid. "
                         f"Dijo: {self.dijo()[:300]}")
            if linea.strip().startswith("pid="):
                self._pid = int(linea.strip().split("=", 1)[1])
                return self._pid

    def viva(self) -> bool:
        """¿La sesión sigue trabajando (o esperando un candado)?"""
        return self.proceso.poll() is None

    def dijo(self) -> str:
        """Todo lo que ha dicho hasta ahora, salida y errores, en orden."""
        with self._candado:
            return "\n".join(self._dichos).strip()

    def cerrar(self) -> str:
        """Cierra la sesión y devuelve todo lo que dijo, salida y errores."""
        self.manda("\\q")
        try:
            self.proceso.wait(timeout=30)
        except subprocess.TimeoutExpired:
            self.proceso.kill()
            self.proceso.wait()
            with self._candado:
                self._dichos.append(f"(la sesión {self.nombre} no cerró en 30 s)")
        for h in self._hilos:
            h.join(timeout=5)
        return self.dijo()


def esperando(pids) -> set:
    """De los `pid` dados, los que están esperando un candado AHORA MISMO.

    Filtrar por `pid` es la corrección del hallazgo 5. Antes se contaban las
    esperas de candado de TODO el clúster, así que cualquier espera ajena
    ponía en rojo un caso positivo de esta prueba.
    """
    if not pids:
        return set()
    lista = ", ".join(str(int(p)) for p in pids)
    salida = psql_ok(f"select pid from pg_stat_activity "
                     f"where wait_event_type = 'Lock' and pid in ({lista});")
    return {int(linea) for linea in salida.split() if linea.strip()}


def resolver(sesion: Sesion, etiqueta: str, limite: float = LIMITE) -> str:
    """A qué estado llegó la sesión tras pedir un candado. Tres respuestas:

      'paso'    — pasó: su marca salió por la salida.
      'espera'  — lo está esperando: su `pid` aparece esperando un `Lock`.
      'ninguna' — no se supo dentro del límite. Es un resultado, no un cero:
                  el caso que lo reciba se pone rojo diciendo esto.

    No hay espera fija: se vuelve en cuanto el estado se conoce. Se mira la
    marca antes que la espera porque una sesión que ya pasó no está esperando,
    y así un `psql` lento no se confunde con un candado tomado.
    """
    pid = sesion.pid()
    fin = time.monotonic() + limite
    while time.monotonic() < fin:
        if sesion.marca_ya_llegada(etiqueta):
            return "paso"
        if pid in esperando([pid]):
            return "espera"
        time.sleep(PASO)
    return "paso" if sesion.marca_ya_llegada(etiqueta) else "ninguna"


def espera_codigo(sesiones, codigo: str, limite: float = LIMITE) -> bool:
    """Espera a que alguna de las sesiones informe ese código del motor."""
    fin = time.monotonic() + limite
    while time.monotonic() < fin:
        if any(codigo in s.dijo() for s in sesiones):
            return True
        time.sleep(PASO)
    return any(codigo in s.dijo() for s in sesiones)


def experimento(modo: str, org: str) -> dict:
    """Dos sesiones sobre la misma fila, cada una con su KEY SHARE, pidiendo `modo`.

    Devuelve el estado al que llegó cada una, si el motor declaró bloqueo
    cruzado, y lo que dijeron las dos.
    """
    s1, s2 = Sesion("s1"), Sesion("s2")
    try:
        pids = [s1.pid(), s2.pid()]

        # Las dos toman el candado que deja una llave foránea. Son compatibles
        # entre sí, así que ninguna espera — y se comprueba leyendo su marca,
        # en vez de dar por hecho que llegaron.
        for s in (s1, s2):
            s.manda("begin;")
            s.manda(f"select 1 from public.organizacion where id = '{org}' for key share;")
            s.marca(f"{s.nombre}-key-share")
        for s in (s1, s2):
            if not s.espera_marca(f"{s.nombre}-key-share", LIMITE):
                return {"s1": "ninguna", "s2": "ninguna", "codigo": False,
                        "dijeron": f"la sesión {s.nombre} no llegó a tomar su FOR KEY SHARE | "
                                   f"{s1.dijo()[:200]} | {s2.dijo()[:200]}"}

        # La primera pide el candado del disparador. Con FOR UPDATE choca con
        # el KEY SHARE de la otra y se queda esperando.
        s1.manda(f"select 1 from public.organizacion where id = '{org}' {modo};")
        s1.marca("s1-modo")
        estado1 = resolver(s1, "s1-modo")

        # La segunda pide el mismo candado. Con FOR NO KEY UPDATE espera a la
        # primera —eso es la exclusividad—; con FOR UPDATE se cierra el
        # círculo y el motor aborta una.
        s2.manda(f"select 1 from public.organizacion where id = '{org}' {modo};")
        s2.marca("s2-modo")
        estado2 = resolver(s2, "s2-modo")
        codigo = espera_codigo((s1, s2), "40P01", limite=2.0)

        # `rollback`, no `commit`: estas sesiones solo tomaron candados, no hay
        # nada que confirmar, y así no queda ni la posibilidad de dejar algo.
        # La primera primero, para que la segunda deje de esperar.
        for s in (s1, s2):
            s.manda("rollback;")
        return {"s1": estado1, "s2": estado2, "codigo": codigo,
                "dijeron": f"{s1.cerrar()} | {s2.cerrar()}"}
    finally:
        for s in (s1, s2):
            if s.viva():
                s.proceso.kill()


def lo_que_respondio(sesion: Sesion, etiqueta: str) -> str:
    """La línea que la sesión imprimió justo antes de su marca: la respuesta de
    la sentencia que se mandó antes de pedirla. Vacío si no llegó."""
    lineas = [l.strip() for l in sesion.dijo().splitlines()]
    if etiqueta not in lineas:
        return ""
    i = lineas.index(etiqueta)
    return lineas[i - 1] if i > 0 else ""


def experimento_turno(org: str) -> dict:
    """Dos llamadas de VERDAD simultáneas a `tomar_turno_de_la_organizacion`.

    Hallazgo 3 —ALTO— de la ronda 1 de Thibaut sobre el tramo 8: la cabecera de
    tests/base/prueba-lecturas-de-la-ejecucion.py decía que esta concurrencia
    se probaba aquí, y aquí no había nada del turno. P8 de aquella suite llama
    dos veces EN SECUENCIA, así que no ve una carrera entre la comprobación y
    el `INSERT … ON CONFLICT`.

    La primera toma el turno y NO confirma. La segunda pide el mismo turno: la
    fila de la primera todavía no está confirmada, así que el índice único la
    hace ESPERAR —eso prueba que las dos estaban a la vez dentro—. Cuando la
    primera confirma, la segunda tiene que recibir «no»: el turno no ha
    caducado. Una versión con ventana de carrera daría «sí» a las dos.
    """
    s1, s2 = Sesion("t1"), Sesion("t2")
    try:
        pids = [s1.pid(), s2.pid()]
        del pids
        llamada = f"select public.tomar_turno_de_la_organizacion('{org}', 15)::text;"
        for s in (s1, s2):
            s.manda("begin;")
            s.manda("set local role service_role;")
        s1.manda(llamada)
        s1.marca("t1-turno")
        primera = "paso" if s1.espera_marca("t1-turno", LIMITE) else "ninguna"

        s2.manda(llamada)
        s2.marca("t2-turno")
        segunda = resolver(s2, "t2-turno")

        # La primera confirma: su turno queda tomado de verdad, y la segunda
        # deja de esperar y responde.
        s1.manda("commit;")
        s1.marca("t1-fin")
        s1.espera_marca("t1-fin", LIMITE)
        llego = segunda == "paso" or s2.espera_marca("t2-turno", LIMITE)
        s2.manda("rollback;")
        return {"primera": primera, "respuesta1": lo_que_respondio(s1, "t1-turno"),
                "segunda": segunda, "respuesta2": lo_que_respondio(s2, "t2-turno") if llego else "",
                "dijeron": f"{s1.cerrar()} | {s2.cerrar()}"}
    finally:
        for s in (s1, s2):
            if s.viva():
                s.proceso.kill()


def experimento_aviso(instante_de_la_segunda: str = "now()", retener_segundos: float = 0.0,
                      zona: str = "America/Panama") -> dict:
    """Dos peticiones de aviso de VERDAD simultáneas, de punta a punta.

    Los tres parámetros existen para P7 y N4 (hallazgo 2 —ALTO— de la ronda 2
    de Thibaut del tramo 8): `instante_de_la_segunda` es el instante que manda
    la segunda petición, `retener_segundos` cuánto retiene la primera el
    candado antes de confirmar, y `zona` la del cliente. Con los valores por
    omisión el experimento es el de P5, P6 y N3, sin cambios.

    Hallazgo 9 —ALTO— de la ronda 1 de Thibaut sobre el tramo 8: el escenario
    «dos peticiones a la vez» de aviso-inicio pide que las dos respuestas
    traigan el MISMO aviso, y solo había un reintento en secuencia. Sin el
    candado de la operación, la segunda no esperaría: buscaría el aviso, no lo
    vería —no está confirmado—, intentaría insertarlo y moriría por la unicidad
    en vez de devolver el de la primera.

    ⚠️ ESTE EXPERIMENTO CONFIRMA DATOS, Y POR ESO SE LIMPIA DISTINTO. Para que la
    segunda vea el aviso, la primera tiene que confirmarlo, y un aviso
    confirmado no se puede quitar: los disparadores de aviso_inicio lo impiden
    a todo rol, incluido el dueño de la tabla. La limpieza la hace el
    superusuario de la base LOCAL con `session_replication_role = replica`,
    que no dispara los disparadores de modo `O` —los de aviso_inicio y
    asignacion lo son, medido en pg_trigger el 01/12/2026—. Es el mismo uso de
    ese rol que base_local.py admite: fabricar o retirar un estado de prueba,
    nunca comprobar. En la integración continua la base nace vacía en cada
    corrida.
    """
    org, cli, asg = (str(uuid.uuid4()) for _ in range(3))
    cuentas: dict = {}
    resultado: dict = {"primera": "ninguna", "segunda": "ninguna", "respuesta1": "",
                       "respuesta2": "", "dijeron": ""}
    try:
        for quien in ("cons", "sup"):
            ident, correo, clave = crear_cuenta()
            cuentas[quien] = {"id": ident, "correo": correo, "clave": clave}
        claims = contenido(entrar(cuentas["cons"]["correo"], cuentas["cons"]["clave"]))

        psql_ok("\n".join([
            "begin;",
            f"insert into public.organizacion (id, nombre, zona_horaria) "
            f"values ('{org}', 'Avisos a la vez {org[:8]}', '{zona}');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono) values "
            + ", ".join(f"('{d['id']}', '{org}', '{q}', '{d['correo']}', '+507 6000-0000')"
                        for q, d in cuentas.items()) + ";",
            "insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
            f"('{cuentas['cons']['id']}', '{org}', 'consultor'), "
            f"('{cuentas['sup']['id']}', '{org}', 'supervisor');",
            f"insert into public.cliente (id, organizacion_id, alias, zona_horaria) "
            f"values ('{cli}', '{org}', 'Cliente a la vez', '{zona}');",
            # Inicio a las 00:00 locales: el día del aviso es siempre el de hoy
            # y el inicio comprometido siempre existe, a cualquier hora.
            "insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
            "cliente_id, inicio, fin, hora_inicio, hora_fin, dias_laborables) values "
            f"('{asg}', '{org}', '{cuentas['cons']['id']}', '{cuentas['sup']['id']}', '{cli}', "
            "current_date - 30, null, '00:00', '23:59', '{1,2,3,4,5,6,7}');",
            "commit;"]))
        margen = psql_ok(f"select valor from public.parametro where organizacion_id = '{org}' "
                         "and clave = 'margen_minutos' order by vigente_desde desc limit 1;").strip()

        # Los argumentos, como los calcularía el servidor, con el instante de
        # CADA llamada: cada una pasa por las comprobaciones de D-127 y D-128
        # con el suyo. La zona no tiene cambio de hora, así que la dirección
        # ambigua de la conversión da aquí lo mismo que la otra.
        def llamada_con(instante: str) -> str:
            return (
                "with a0 as (select %(t)s as recibido), "
                "a as (select recibido, (recibido at time zone '%(z)s')::date as dia from a0), "
                "i as (select recibido, dia, (dia + time '00:00') at time zone '%(z)s' as inicio from a) "
                "select r.ya_existia::text || '|' || r.aviso_recibido_en::text from i, "
                "public.registrar_aviso_inicio('%(asg)s', i.dia, i.recibido, "
                "case when i.recibido <= i.inicio + make_interval(mins => %(m)s) then null "
                "else floor(extract(epoch from (i.recibido - i.inicio)) / 60)::integer end, "
                "i.inicio) r;") % {"t": instante, "z": zona, "asg": asg, "m": margen}
        llamada = llamada_con("now()")
        llamada_segunda = llamada_con(instante_de_la_segunda)
        pase = json.dumps(claims)

        s1, s2 = Sesion("a1"), Sesion("a2")
        try:
            s1.pid(), s2.pid()
            for s in (s1, s2):
                s.manda("begin;")
                s.manda("set local role authenticated;")
                s.manda(f"set local request.jwt.claims = '{pase}';")
            s1.manda(llamada)
            s1.marca("a1-aviso")
            resultado["primera"] = "paso" if s1.espera_marca("a1-aviso", LIMITE) else "ninguna"

            s2.manda(llamada_segunda)
            s2.marca("a2-aviso")
            resultado["segunda"] = resolver(s2, "a2-aviso")

            # La espera en el candado, a propósito (P7 y N4). Cero en P5 a N3.
            time.sleep(retener_segundos)
            s1.manda("commit;")
            s1.marca("a1-fin")
            s1.espera_marca("a1-fin", LIMITE)
            llego = resultado["segunda"] == "paso" or s2.espera_marca("a2-aviso", LIMITE)
            s2.manda("rollback;")
            resultado["respuesta1"] = lo_que_respondio(s1, "a1-aviso")
            resultado["respuesta2"] = lo_que_respondio(s2, "a2-aviso") if llego else ""
            resultado["dijeron"] = f"{s1.cerrar()} | {s2.cerrar()}"
        finally:
            for s in (s1, s2):
                if s.viva():
                    s.proceso.kill()
        return resultado
    finally:
        limpia = psql("\n".join([
            "begin;",
            "set local session_replication_role = replica;",
            f"delete from public.aviso_inicio where asignacion_id = '{asg}';",
            f"delete from public.asignacion where id = '{asg}';",
            f"delete from public.cliente where id = '{cli}';",
            f"delete from public.usuario_rol where organizacion_id = '{org}';",
            f"delete from public.usuario where organizacion_id = '{org}';",
            f"delete from public.parametro where organizacion_id = '{org}';",
            f"delete from public.organizacion where id = '{org}';",
            "commit;"]), usuario="supabase_admin")
        if limpia.returncode != 0:
            anotar_limpieza_fallida(f"datos del experimento de avisos a la vez ({org})")
            print(f"✗ LIMPIEZA FALLIDA (avisos a la vez): {limpia.stderr.strip()[:200]}")
        for quien, d in cuentas.items():
            if not quitar_cuenta(d["id"]):
                anotar_limpieza_fallida(f"cuenta de prueba «{quien}» del experimento de avisos")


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
        e = experimento("for no key update", org)
        p.caso("P1 con FOR NO KEY UPDATE la primera no espera al KEY SHARE de la otra",
               e["s1"] == "paso", f"la primera: {e['s1']}")
        p.caso("P2 con FOR NO KEY UPDATE la segunda espera a la primera y ninguna se aborta",
               e["s2"] == "espera" and not e["codigo"],
               f"la segunda: {e['s2']} · bloqueo cruzado: {e['codigo']} · {e['dijeron'][:160]}")

        # --- El modo que tenían antes, y por el que esta prueba existe ---
        e = experimento("for update", org)
        p.caso("N1 con FOR UPDATE la primera se queda esperando el KEY SHARE de la otra, "
               "y las dos a la vez dan bloqueo cruzado (40P01)",
               e["s1"] == "espera" and e["codigo"],
               f"la primera: {e['s1']} · 40P01: {e['codigo']} · {e['dijeron'][:160]}")

        # --- El turno de la ejecución recurrente (hallazgo 3 de la ronda 1 del tramo 8) ---
        t = experimento_turno(org)
        p.caso("P3 el turno: la primera llamada lo toma",
               t["primera"] == "paso" and t["respuesta1"] == "true",
               f"{t['primera']} · respondió «{t['respuesta1']}»")
        p.caso("P4 el turno: la segunda, a la vez, ESPERA a la primera (estaban las dos dentro)",
               t["segunda"] == "espera", f"la segunda: {t['segunda']}")
        p.caso("N2 el turno: cuando la primera confirma, la segunda recibe «no» — una "
               "organización no se procesa dos veces a la vez",
               t["respuesta2"] == "false",
               f"respondió «{t['respuesta2']}» · {t['dijeron'][-160:]}")

        # --- Dos avisos a la vez, de punta a punta (hallazgo 9 de la ronda 1 del tramo 8) ---
        a = experimento_aviso()
        r1, r2 = a["respuesta1"].split("|"), a["respuesta2"].split("|")
        p.caso("P5 los avisos: la primera petición registra el aviso",
               a["primera"] == "paso" and len(r1) == 2 and r1[0] == "false",
               f"{a['primera']} · respondió «{a['respuesta1']}»")
        # «ESPERA a la primera», no «espera su candado»: sin el candado de la
        # operación la segunda espera igual —en el índice único— y muere
        # después; lo que distingue los dos casos es N3, no este (medido el
        # 01/12/2026 contra el mutante sin FOR NO KEY UPDATE).
        p.caso("P6 los avisos: la segunda, a la vez, ESPERA a la primera",
               a["segunda"] == "espera", f"la segunda: {a['segunda']}")
        p.caso("N3 los avisos: al confirmar la primera, la segunda devuelve EL MISMO aviso "
               "—con su hora— y no muere por la unicidad",
               len(r2) == 2 and r2[0] == "true" and len(r1) == 2 and r2[1] == r1[1],
               f"primera «{a['respuesta1']}» · segunda «{a['respuesta2']}» · {a['dijeron'][-200:]}")

        # --- La espera en el candado NO cuenta contra la tolerancia (hallazgo 2
        # —ALTO— de la ronda 2 de Thibaut del tramo 8) ---
        # La operación comparaba el instante del toque con el reloj de la base
        # DESPUÉS de esperar el candado, así que una petición legítima que
        # esperaba lo bastante moría por «antigua» antes de llegar a devolver
        # el aviso que la otra acababa de registrar. Aquí la segunda manda su
        # instante 4 min 45 s atrás —dentro de la tolerancia al llegar— y la
        # primera retiene el candado 30 s: al soltarlo, la segunda ya está
        # fuera de los cinco minutos si se mide después de esperar. Tiene que
        # devolver el MISMO aviso, como N3.
        # La zona del cliente se elige para que allí sean ~las 12:00: así los
        # 4 min 45 s no cambian el día del aviso a ninguna hora de la corrida
        # (el mismo recurso que ZONA_DEL_CLIENTE en prueba-registro-de-aviso.py).
        # ⚠️ EL LÍMITE DE ESTOS DOS, DICHO: las sesiones entran como `postgres`
        # y luego `set local role authenticated`, y un SET ROLE no carga la
        # configuración del rol. Así que aquí la espera NO tiene el tope de 8 s
        # (`statement_timeout` de `authenticator`, D-102, medido solo en local)
        # que tiene por la API, y por eso puede durar 30 s. P7 y N4 prueban que
        # la espera no cuenta contra la tolerancia; NO prueban el camino de la
        # API, donde a los 8 s la base cancela la sentencia con 57014: el
        # tope de la sentencia corta antes que el `lock_timeout`, medido el
        # 01/12/2026 (aviso-inicio/spec.md, «Registrar el aviso»; revisión
        # interna de las correcciones de la ronda 2, ALTO-1, y relectura del
        # paso 3 de G6, que corrigió el 55P03).
        zona_del_mediodia = psql_ok(
            "select case when 12 - u = 0 then 'UTC' when 12 - u > 0 then 'Etc/GMT-' || (12 - u) "
            "else 'Etc/GMT+' || (u - 12) end "
            "from (select extract(hour from now() at time zone 'UTC')::integer as u) h;").strip()
        a = experimento_aviso(instante_de_la_segunda="now() - interval '4 minutes 45 seconds'",
                              retener_segundos=30, zona=zona_del_mediodia)
        r1, r2 = a["respuesta1"].split("|"), a["respuesta2"].split("|")
        p.caso("P7 los avisos: con su instante a 4 min 45 s, la segunda ESPERA a la primera",
               a["primera"] == "paso" and a["segunda"] == "espera",
               f"la primera: {a['primera']} · la segunda: {a['segunda']} · zona {zona_del_mediodia}")
        p.caso("N4 los avisos: tras 30 s de candado, la segunda devuelve EL MISMO aviso y no "
               "muere por la tolerancia del reloj",
               len(r2) == 2 and r2[0] == "true" and len(r1) == 2 and r2[1] == r1[1],
               f"primera «{a['respuesta1']}» · segunda «{a['respuesta2']}» · "
               + next((l.strip()[:220] for l in a["dijeron"].splitlines()
                       if "ERROR:" in l and "25P02" not in l), "sin error"))
    finally:
        limpiar(f"delete from public.turno_de_ejecucion where organizacion_id = '{org}';",
                "turno de la organización de prueba")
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
