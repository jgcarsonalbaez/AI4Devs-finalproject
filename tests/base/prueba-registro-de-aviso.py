#!/usr/bin/env python3
"""
Prueba con datos de la operación de registro del aviso (HU-06.3, tramo 8).
Origen: openspec/specs/aviso-inicio/spec.md, requisito «Registrar el aviso»
(HU-06.CA-2, HU-06.CA-13, D-55, D-86, D-118 y **D-124**).

**Qué se prueba aquí, y por qué está partido así.** D-124 dejó el cálculo
—qué asignación toca, la fecha, la hora y la clasificación— en
`lib/aviso/regla.ts`, y dejó en la base lo que no es cálculo. Esta prueba
cubre **solo lo de la base**, que es lo que la operación hace cumplir ella
misma:

1. Que registre el aviso que le mandan registrar, puntual o tardío.
2. Que una petición repetida devuelva el aviso ya hecho y no cree otro.
3. Que rechace un «puntual» cuando ya existe el no reportado de esa
   asignación y ese día — la comprobación nueva de D-124, la que conserva la
   garantía de HU-07.CA-20 ahora que el instante se toma antes del candado.
4. Que solo registre el consultor de la asignación **que conserva el rol**
   (D-118), con usuario activo y sesión vigente, y nadie más.
5. Que ante un argumento que no entiende **se detenga con mensaje propio**, en
   vez de rellenarlo o interpretarlo (control F4).

El cálculo en sí —cuál toca, los seis motivos, los minutos de retraso— se
prueba en `tests/unit/aviso.test.ts`, que es donde vive. Aquí no se repite.

**Por qué la operación tiene que comprobarlo ella misma, medido.** La función
es `SECURITY DEFINER` y su dueño es `postgres`, que en esta plataforma tiene
`rolbypassrls` **verdadero** (medido el 01/12/2026 en la base local: `postgres`
y `service_role` lo tienen, `authenticated` no). Es decir: **dentro de la
función las reglas de la base no se aplican**, así que sus propias
comprobaciones son la ÚNICA capa. Por eso los casos de identidad de la
sección 3 no son redundantes con las reglas por rol: son lo único que hay.
Y es también la razón de que la función exista: `authenticated` tiene solo
`SELECT` en `public.aviso_inicio` y no hay regla permisiva de `INSERT`, así
que ninguna persona puede insertar un aviso por fuera (medido el mismo día).

**ROJO PRIMERO.** Esta suite se escribió antes de la migración, con la función
sin existir: **0 de 23** (medido el 01/12/2026), con «function
public.registrar_aviso_inicio does not exist» en los veinte de comportamiento y
el catálogo vacío en los tres de límite. Son 9 positivos (P1 a P9) y 14
negativos (N1 a N14). Eso prueba que la suite llega a la función, no que distinga
sus comportamientos, así que después de la migración cada control se rompe por
separado y se declara antes qué caso tiene que caer. La tabla 1 a 1 está al
final de este comentario.

**La tabla es LO MEDIDO, no lo que declaré.** Cada mutante se aplicó al cuerpo
vivo con `pg_get_functiondef`, sin los post-chequeos del bloque `DO`, para
medir lo que caza LA SUITE y no lo que caza la migración (01/12/2026):

| Control que se rompe | Cayeron |
|---|---|
| M1 · quitar la comprobación del no reportado con «puntual» | N1 |
| M2 · quitar `tengo_rol('consultor')` | N4 |
| M3 · quitar `consultor_id = auth.uid()` | N2 |
| M3b · quitar los dos anteriores a la vez | N2, N3, N4 |
| M4 · quitar `es_mi_organizacion(...)` | N6, y desde el 01/12/2026 también N21 y N22 (sesión cerrada y pasada de `sesion_dias`; hallazgo 8 de la ronda 1 del tramo 8) |
| M4b · quitar `es_mi_organizacion` y `consultor_id` a la vez | N2, N5, N6 |
| M5 · declarar la función `STRICT` | ~~16 casos~~ **33 casos** (vuelto a medir el 01/12/2026 con la suite de 44): todos los que llaman con `minutos_retraso` nulo, más P7. Los 16 eran de la suite de 23 |
| MT · ensanchar mil veces la mitad de arriba de la tolerancia (`+ tolerancia * 1000`) | ~~N23 (y solo N23; medido el 01/12/2026, revisión interna del tramo 8, MEDIO-2)~~ **N23 y N26** (vuelto a medir el 01/12/2026 con N26 en la suite; revisión interna de las correcciones de la ronda 2, MEDIO-2) |
| MD · volver a elegir el margen con el día del cliente (`vigente_desde <= dia`) | P10, N24 y P11 (y solo esos; medido el 01/12/2026, ALTO-1 y BAJO-7). Con la función anterior a `20261202003000` cayeron igual, con la organización detrás y delante de su cliente. Desde la ronda 2 de Thibaut caen también P14 y N27 |
| MT10 · la tolerancia ensanchada a 10 minutos | N25 y N26 (y solo esos; medido el 01/12/2026, hallazgo 4 de la ronda 2 de Thibaut del tramo 8) |
| MT4 · la tolerancia estrechada a 4 minutos | P12 y P13 (y solo esos; mismo día y hallazgo) |
| MG · el margen con `greatest(hoy_de_la_organizacion, dia)`: bien con la organización delante, mal con ella detrás | P14 y N27 **a cualquier hora**; P10 y N24 solo si la corrida es antes de las 10 UTC (medido a la 01:14 UTC del 02/12/2026, hallazgo 3 de la ronda 2). La cobertura a toda hora de P14 es por construcción, comprobada contra el motor en las 24 horas UTC |
| Quitar el `FOR NO KEY UPDATE` | ninguno de ESTA suite — ver abajo. **Lo tumba N3 de `tests/base/prueba-candados-concurrencia.py`** (dos peticiones a la vez de punta a punta: sin el candado la segunda muere por la unicidad), medido el 01/12/2026 por el hallazgo 9 de la ronda 1 del tramo 8 |

**Lo que la medición corrigió, y es lo que hay que leer de esta tabla.** Yo
había declarado que M3 tumbaría N2 **y N3**, y M4 N5 **y N6**. Es falso, y la
razón es buena: **N3 (el supervisor) y N5 (alguien de otra organización) están
protegidos por DOS controles independientes cada uno.** Al supervisor lo paran
por separado el vínculo y el rol —no tiene el rol `consultor`—; al de otra
organización, el vínculo y la organización. Por eso ningún mutante simple los
tumba, y hacen falta M3b y M4b para verlos caer. **No es un hueco de la suite:
es defensa en profundidad, y antes de medirlo yo no sabía que estaba ahí.** La
lección es la de siempre con los mutantes: un caso que no cae puede significar
que el control sobra, o que hay otro detrás; solo la mutación combinada lo
distingue.

De M5 también salió más de lo declarado: yo esperaba que solo cayeran los
positivos, y cayeron 16 casos. El motivo es que una función `STRICT` no ejecuta
el cuerpo cuando cualquier argumento es nulo, de modo que los negativos que
llaman con `minutos_retraso` nulo dejan de dar error y pasan a «no se detuvo».
P7 cae también, que es justo para lo que existe.

**El rojo de P4b, medido el 01/12/2026** (hasta ese día estaba declarado como NO
medido). Comprueba la mitad de HU-06.CA-7 que pide que «mi registro en el
reporte no se borra», así que su mutante es una operación que, antes de
insertar el aviso, **borra** el no reportado del día. Dos corridas, base local:

- **MB**, con el disparador `no_reportado_se_conserva` encendido: caen **P4 y
  P4b** (42 de 44). El disparador rechaza el borrado y falla la llamada entera.
- **MB0**, con ese disparador apagado: cae **solo P4b** (43 de 44). El aviso se
  registra y el no reportado ya no está: es el rojo limpio de P4b.

Al terminar, la función quedó idéntica, el disparador encendido y la suite en
44 de 44. El gate de la máquina pide la autorización de la Dirección para un
borrado, y el script se había escrito para que lo corriera ella; lo corrió el
agente por instrucción expresa suya. El gate no intervino: el borrado va dentro
del archivo del script, no en el texto del comando.

La última fila de la tabla está a propósito: es un control **que esta suite no
puede poner en rojo**, porque no tiene concurrencia. Lo observa
`tests/base/prueba-candados-concurrencia.py` (P2, desde `H-5`), y que el
candado esté en el cuerpo lo comprueban P9 de aquí, el post-chequeo de la
migración y su validación 1 a 1.

**Nada queda escrito en la base.** Cada caso corre en una transacción que se
deshace; es obligatorio aquí, porque un aviso no se puede borrar por diseño
(HU-06.CA-13). Lo único que se crea de verdad son las cuentas del servicio de
autenticación, y se quitan al terminar.

Uso:  python3 tests/base/prueba-registro-de-aviso.py
Sale con 0 si todos los casos dan lo esperado, y con 1 si alguno falla.
"""
import json
import sys
import time
import uuid
from pathlib import Path

RAIZ = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RAIZ / "scripts" / "base"))
from base_local import psql  # noqa: E402
from api_local import contenido, crear_cuenta, entrar, quitar_cuenta  # noqa: E402

# Quién es quién:
#   cons1    consultor de a1, con su rol. Es quien registra en los positivos.
#   cons2    consultor con rol, SIN asignación: el vínculo es lo que le falta.
#   sup1     supervisor de las tres asignaciones. Ve el aviso, no lo registra.
#   exrol    consultor de a2 que PERDIÓ el rol: tiene el vínculo y nada más (D-118).
#   inactivo consultor de a3 con su rol, pero su usuario no está activo.
#   otra_org consultor con rol y asignación en la otra organización.
PERSONAS = ("cons1", "cons2", "sup1", "exrol", "inactivo", "otra_org", "sup_b")
ROLES = {
    "cons1": ["consultor"], "cons2": ["consultor"], "sup1": ["supervisor"],
    "inactivo": ["consultor"], "otra_org": ["consultor"], "sup_b": ["supervisor"],
    # «exrol» no aparece: su rol se inserta aparte, para poder no insertarlo.
}
INACTIVOS = ("inactivo",)
# nombre: (consultor, supervisor, cliente)
ASIGNACIONES = {
    "a1": ("cons1", "sup1", "c1"),
    "a2": ("exrol", "sup1", "c2"),
    "a3": ("inactivo", "sup1", "c3"),
    "ab": ("otra_org", "sup_b", "cb"),
}

# El margen vigente NO lo siembra esta suite: lo siembra el producto. Crear una
# organización dispara `organizacion_parametros_de_arranque`, que inserta
# `margen_minutos = 60` con `vigente_desde` = hoy en la zona de la organización.
#
# Sembrar aquí una fila propia fue un error que costó una corrida: con
# `vigente_desde = current_date - 365` perdía contra la del disparador en el
# `ORDER BY vigente_desde DESC` de la operación, así que el margen real seguía
# siendo 60 y los casos tardíos de 20 minutos salían «puntual». Medido el
# 01/12/2026. ~~Con la misma fecha habría empatado, que es peor: el desempate
# no está definido.~~ *Falso: con la misma fecha NO empata, porque la tabla
# tiene `UNIQUE (organizacion_id, clave, vigente_desde)` (no-reportados/spec.md)
# y el INSERT se rechaza. Para dejar a la organización sin margen vigente se
# MUEVE el `vigente_desde` a mañana (el parámetro `sin_margen`), y para tener
# dos márgenes se usan dos fechas distintas (P10 y N24). Revisión interna de
# las correcciones del tramo 8, MEDIO-5.*
MARGEN_SEMBRADO_POR_EL_PRODUCTO = 60

# El atraso de los casos tardíos. Tiene que pasar del margen de arriba para que
# la clasificación sea «llegada tardía» y no «puntual».
ATRASO_TARDIO = 90

# LA ZONA DE LOS CLIENTES SE ELIGE EN CADA CORRIDA, Y NO ES DECORATIVO.
#
# El inicio comprometido se siembra como «la hora local de ahora menos N
# minutos», que es la única forma de tener un atraso de valor CONOCIDO cuando
# el instante del aviso ya no se puede elegir (D-127 lo clava al reloj de la
# base). Con una zona fija eso se rompe durante los primeros N minutos del día
# local: `(hora local - 20 min)::time` da 23:4x, y el inicio comprometido
# —día de hoy más esa hora— se va al FINAL del día en vez de 20 minutos atrás.
# La suite daría rojo una vez al día, por el reloj y no por el código.
#
# Eligiendo la zona para que la hora local sea ~12:00 el problema desaparece:
# no hay ventana. `Etc/GMT±N` invierte el signo (POSIX): `Etc/GMT-3` es UTC+3.
# Medido contra el motor el 01/12/2026 a las 22:00 UTC: la expresión dio
# `Etc/GMT+10`, hora local 12:18, fecha local IGUAL a `current_date`, e inicio
# sembrado a las 11:58. Que las dos fechas coincidan es lo que deja intactos
# los casos que pasan `dia = current_date`.
ZONA_DEL_CLIENTE = """(select case
        when 12 - u = 0 then 'UTC'
        when 12 - u > 0 then 'Etc/GMT-' || (12 - u)
        else 'Etc/GMT+' || (u - 12) end
      from (select extract(hour from now() at time zone 'UTC')::integer as u) h)"""

# UNA ORGANIZACIÓN EN OTRA FECHA QUE SU CLIENTE, en cualquier hora de la corrida.
#
# El margen se elige con la fecha de hoy de la ORGANIZACIÓN (D-81, requisito
# «Parámetro vigente» de no-reportados), y la base lo elegía con el día del
# CLIENTE (revisión interna del tramo 8, ALTO-1, 01/12/2026). Ninguna prueba
# podía verlo: todas sembraban la organización y el cliente con la misma fecha.
# Un caso que no pone las dos fechas distintas no prueba nada aquí.
#
# Con el cliente a las ~12:mm locales de la fecha UTC D (ZONA_DEL_CLIENTE),
# siendo `u` la hora UTC:
#   - u >= 10 → `Etc/GMT-14` (UTC+14): la organización está a las u+14 ≥ 24,
#     es decir, en D+1;
#   - u < 10  → `Etc/GMT+12` (UTC−12): está a las u−12 < 0, es decir, en D−1.
# Las dos fechas son distintas a toda hora, y la expresión se evalúa con el
# `now()` de la transacción, así que es la misma en la siembra y en la llamada.
ZONA_DE_LA_ORGANIZACION_EN_OTRA_FECHA = """(select case
        when u >= 10 then 'Etc/GMT-14'
        else 'Etc/GMT+12' end
      from (select extract(hour from now() at time zone 'UTC')::integer as u) h)"""

# LA ORGANIZACIÓN DETRÁS DE SU CLIENTE, EN CADA CORRIDA (P14 y N27).
#
# P10 y N24 recorren la rama «detrás» solo si la suite corre antes de las 10
# UTC, y P11 fija la rama «delante». Así, una corrida de después de las 10 UTC
# no tenía ningún caso con la organización detrás, y un mutante que eligiera
# el margen con `greatest(hoy_de_la_organizacion, dia)` —bien cuando la
# organización va delante, mal cuando va detrás— quedaba verde (hallazgo 3
# —MEDIO— de la ronda 2 de Thibaut del tramo 8).
#
# Las dos zonas se eligen a cada hora `u` de la corrida para que:
#   - el cliente esté a la 01:mm local —desplazamiento c = 1 − u, o 25 − u
#     desde las 12 UTC—: con el inicio sembrado 45 minutos atrás, la hora no da
#     la vuelta al día anterior (el problema que ZONA_DEL_CLIENTE explica);
#   - la organización esté dos horas detrás, a las 23:mm del día ANTERIOR.
# c va de −10 a +13 y la organización de −12 a +11: todas son zonas `Etc/GMT`
# que existen. Sin cambio de hora, así que la diferencia es exacta.
_DESPLAZAMIENTO_DEL_CLIENTE_A_LA_UNA = (
    "(select case when u <= 11 then 1 - u else 25 - u end "
    "from (select extract(hour from now() at time zone 'UTC')::integer as u) h)")


def _zona_etc(desplazamiento: str) -> str:
    """La zona `Etc/GMT` de un desplazamiento en horas (POSIX invierte el signo)."""
    return (f"(select case when d = 0 then 'UTC' when d > 0 then 'Etc/GMT-' || d "
            f"else 'Etc/GMT+' || (-d) end from (select {desplazamiento} as d) x)")


ZONA_DEL_CLIENTE_A_LA_UNA = _zona_etc(_DESPLAZAMIENTO_DEL_CLIENTE_A_LA_UNA)
ZONA_DE_LA_ORGANIZACION_DETRAS = _zona_etc(f"({_DESPLAZAMIENTO_DEL_CLIENTE_A_LA_UNA}) - 2")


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
    """Los datos de prueba y la forma de llamar la operación como cada persona.

    El escenario no existe en la base: es el texto SQL que lo crea, y que cada
    caso vuelve a correr dentro de su propia transacción, que se deshace.
    """

    def __init__(self):
        self.org = {"a": str(uuid.uuid4()), "b": str(uuid.uuid4())}
        self.cliente = {n: str(uuid.uuid4()) for n in ("c1", "c2", "c3", "cb")}
        self.asignacion = {n: str(uuid.uuid4()) for n in ASIGNACIONES}
        self.gente = {}
        self.claims = {}

    # ---- preparación (lo único que se escribe de verdad: las cuentas) ----

    def crear_cuentas(self) -> None:
        for quien in PERSONAS:
            ident, correo, clave = crear_cuenta()
            self.gente[quien] = {"id": ident, "correo": correo, "clave": clave}
        for quien, datos in self.gente.items():
            self.claims[quien] = contenido(entrar(datos["correo"], datos["clave"]))

    def quitar_cuentas(self) -> None:
        for datos in self.gente.values():
            quitar_cuenta(datos["id"])

    def de(self, quien: str) -> str:
        return "b" if quien in ("otra_org", "sup_b") else "a"

    # ---- el escenario, como SQL ----

    def setup(self, con_rol_de_exrol: bool = False, aviso_en_a1: bool = False,
              no_reportado_en_a1: bool = False, atraso_en_minutos: int = 0,
              sin_margen: bool = False, org_a_en_otra_fecha: bool = False,
              zona_de_los_clientes: str = None, zona_de_la_org_a: str = None,
              extra: str = "") -> str:
        """El SQL que crea los datos.

        `con_rol_de_exrol` le deja a «exrol» su rol de consultor. **La
        asignación a2 se termina SIEMPRE**, con rol o sin él, y esa es la razón
        de que el interruptor exista: el disparador de HU-02.1 no deja quitar
        un rol en uso, así que para tener el vínculo sin el rol hay que
        terminar la asignación primero. Si solo la termináramos en la rama sin
        rol, N4 y su control P5 diferirían en DOS cosas —el rol y el fin— y
        ninguno diría qué lo cortó. Terminándola en las dos, la única
        diferencia es el rol, que es lo que D-118 afirma.

        Que una asignación terminada SÍ registre no es un descuido: la base no
        comprueba vigencia, a propósito. Quién está pendiente lo decide el
        servidor (los seis motivos del requisito); la base comprueba identidad,
        rol, organización, unicidad y el no reportado.
        """
        # `org_a_en_otra_fecha` pone a la organización A en otra fecha que sus
        # clientes (P10 y N24). Va en el INSERT y no en un UPDATE posterior: el
        # disparador de arranque siembra el margen con el hoy de la zona que
        # tenga la organización al crearse.
        # `zona_de_la_org_a` y `zona_de_los_clientes` fijan las dos zonas a mano
        # (P11), para tener una rama concreta en cualquier hora de la corrida.
        zona_a = zona_de_la_org_a or (ZONA_DE_LA_ORGANIZACION_EN_OTRA_FECHA if org_a_en_otra_fecha
                                      else "'America/Panama'")
        zona_c = zona_de_los_clientes or ZONA_DEL_CLIENTE
        lineas = [
            "insert into public.organizacion (id, nombre, zona_horaria) values "
            f"('{self.org['a']}', 'Organización A {self.org['a']}', {zona_a}), "
            f"('{self.org['b']}', 'Organización B {self.org['b']}', 'America/Lima');",
            "insert into public.usuario (id, organizacion_id, nombre, correo, telefono, activo) values "
            + ", ".join(
                f"('{d['id']}', '{self.org[self.de(q)]}', '{q}', '{d['correo']}', '+507 6000-0000', "
                f"{'false' if q in INACTIVOS else 'true'})"
                for q, d in self.gente.items()) + ";",
        ]
        # «exrol» entra con su rol SIEMPRE: sin él el disparador de HU-02.1 no
        # deja crear su asignación. Si el caso lo pide, se le quita después.
        roles = [f"('{self.gente[q]['id']}', '{self.org[self.de(q)]}', '{rol}')"
                 for q, lista in ROLES.items() for rol in lista]
        roles.append(f"('{self.gente['exrol']['id']}', '{self.org['a']}', 'consultor')")
        lineas.append("insert into public.usuario_rol (usuario_id, organizacion_id, rol) values "
                      + ", ".join(roles) + ";")
        lineas.append(
            "insert into public.cliente (id, organizacion_id, alias, zona_horaria) values "
            f"('{self.cliente['c1']}', '{self.org['a']}', 'Cliente c1', {zona_c}), "
            f"('{self.cliente['c2']}', '{self.org['a']}', 'Cliente c2', {zona_c}), "
            f"('{self.cliente['c3']}', '{self.org['a']}', 'Cliente c3', {zona_c}), "
            f"('{self.cliente['cb']}', '{self.org['b']}', 'Cliente cb', {zona_c});")
        # El margen no se siembra aquí: lo pone el disparador de arranque al
        # crear cada organización. Ver MARGEN_SEMBRADO_POR_EL_PRODUCTO.
        asignaciones = []
        for nombre, (consultor, supervisor, cliente) in ASIGNACIONES.items():
            org = self.org[self.de(consultor)]
            asignaciones.append(
                f"('{self.asignacion[nombre]}', '{org}', '{self.gente[consultor]['id']}', "
                f"'{self.gente[supervisor]['id']}', '{self.cliente[cliente]}', current_date - 30, null, "
                # La hora de inicio se siembra HACIA ATRÁS desde la hora local
                # de ahora, para que el atraso real valga exactamente
                # `atraso_en_minutos`. Con 0 el inicio es ahora mismo, así que
                # el aviso es puntual (0 <= el margen). La hora de fin se deja
                # muy adelante: esta operación no comprueba vigencia ni fin de
                # jornada —eso lo decide el servidor— pero el modelo exige
                # fin > inicio.
                f"((now() at time zone {zona_c}) "
                f"- make_interval(mins => {atraso_en_minutos}))::time, "
                "'23:59')")
        lineas.append("insert into public.asignacion (id, organizacion_id, consultor_id, supervisor_id, "
                      "cliente_id, inicio, fin, hora_inicio, hora_fin) values "
                      + ", ".join(asignaciones) + ";")
        # a2 se termina en las dos ramas: ver la explicación de arriba.
        lineas.append("update public.asignacion set fin = current_date - 1 "
                      f"where id = '{self.asignacion['a2']}';")
        if not con_rol_de_exrol:
            lineas.append("delete from public.usuario_rol where usuario_id = "
                          f"'{self.gente['exrol']['id']}' and rol = 'consultor';")
        if aviso_en_a1:
            lineas.append(
                "insert into public.aviso_inicio (organizacion_id, asignacion_id, fecha, recibido_en, "
                "minutos_retraso) select organizacion_id, id, current_date, now() - interval '1 hour', 7 "
                f"from public.asignacion where id = '{self.asignacion['a1']}';")
        if no_reportado_en_a1:
            lineas.append(
                "insert into public.no_reportado (organizacion_id, asignacion_id, fecha, detectado_en, "
                "minutos_retraso) select organizacion_id, id, current_date, now(), 65 "
                f"from public.asignacion where id = '{self.asignacion['a1']}';")
        if sin_margen:
            # El margen lo siembra el producto con `vigente_desde` = hoy; se
            # mueve a mañana para que la organización A no tenga margen vigente
            # hoy. Mover y no quitar: la fila sigue existiendo, y la operación
            # tiene que detenerse por no tener uno VIGENTE, que es lo que
            # filtra (N20). Todo dentro de la transacción que se revierte.
            lineas.append("update public.parametro set vigente_desde = current_date + 1 "
                          f"where organizacion_id = '{self.org['a']}' and clave = 'margen_minutos';")
        # Lo que un caso necesita cambiar además, como dueño y antes de ponerse
        # en la piel de nadie (N21 y N22). Va al final: actúa sobre lo sembrado.
        lineas.append(extra)
        return "\n".join(x for x in lineas if x)

    # ---- llamar la operación ----

    def como(self, quien: str) -> str:
        """Ponerse en la piel de una persona: su rol de la base y lo que dice su pase."""
        return ("set local role authenticated;\n"
                f"set local request.jwt.claims = '{json.dumps(self.claims[quien])}';\n")

    def piel(self, quien) -> str:
        if quien is None:
            return "set local role anon;\n"
        if quien == "sistema":
            return "set local role service_role;\n"
        if isinstance(quien, dict):
            # Un pase entero, ya armado por el caso (N22 cambia la hora de la
            # entrada). El rol sigue siendo el de una persona con sesión.
            return ("set local role authenticated;\n"
                    f"set local request.jwt.claims = '{json.dumps(quien)}';\n")
        return self.como(quien)

    @staticmethod
    def inicio_de(asignacion: str, dia: str = "current_date") -> str:
        """El inicio comprometido, como lo calcularía el servidor.

        La prueba lo compone con la dirección AMBIGUA de `AT TIME ZONE` —de
        hora local a instante—, que es la que el producto hace en TypeScript y
        la que la base NO usa. Aquí es correcto justamente porque la zona que
        siembra esta suite es de desplazamiento fijo (`Etc/GMT±N`): sin cambio
        de hora, las dos direcciones coinciden exactamente, y el ida y vuelta
        que comprueba la base da la hora de inicio sin holgura.
        """
        return (f"(select (({dia}) + a.hora_inicio) at time zone c.zona_horaria "
                "from public.asignacion a join public.cliente c on c.id = a.cliente_id "
                f"where a.id = {asignacion})")

    def registrar(self, asignacion: str, quien, dia: str = "current_date",
                  recibido: str = "now()", minutos: str = "null", inicio: str = None,
                  verboso: bool = False, **kw):
        """Llama la operación y devuelve (proceso, SQL) para poder leer el error.

        `verboso` pide a psql el detalle del error, que es lo ÚNICO que trae el
        SQLSTATE: sin `\\set VERBOSITY verbose` el cliente solo imprime el
        mensaje, así que un caso que compruebe el código de error sin esto da
        rojo teniendo el código bien puesto. Medido el 01/12/2026 con N1b.
        """
        if inicio is None:
            inicio = self.inicio_de(asignacion, dia)
        llamada = (f"select coalesce(ya_existia::text, 'nulo') || '|' "
                   f"|| coalesce(aviso_minutos_retraso::text, '-') || '|' "
                   f"|| (aviso_fecha = current_date)::text "
                   f"from public.registrar_aviso_inicio({asignacion}, {dia}, {recibido}, "
                   f"{minutos}, {inicio});")
        detalle = "\\set VERBOSITY verbose\n" if verboso else ""
        sql = f"{detalle}begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{llamada}\nrollback;\n"
        return psql(sql), llamada

    def registrar_y_contar(self, asignacion: str, quien, minutos: str = "null", **kw):
        """Como `registrar`, pero además cuenta las filas de la asignación al final."""
        llamada = (f"select coalesce(ya_existia::text, 'nulo') || '|' "
                   f"|| coalesce(aviso_minutos_retraso::text, '-') "
                   f"from public.registrar_aviso_inicio({asignacion}, current_date, now(), "
                   f"{minutos}, {self.inicio_de(asignacion)});")
        cuenta = ("reset role;\nselect count(*)::text from public.aviso_inicio "
                  f"where asignacion_id = {asignacion};")
        sql = f"begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{llamada}\n{cuenta}\nrollback;\n"
        return psql(sql)

    def registrar_y_ver_el_reporte(self, asignacion: str, quien, minutos: str, **kw):
        """Registra y luego cuenta los no reportados de esa asignación.

        Es la mitad de HU-06.CA-7 que faltaba: el criterio pide que el aviso
        tardío se acepte **y** que «mi registro en el reporte no se borra».
        Comprobar solo lo primero dejaría pasar una operación que, al aceptar
        el tardío, quitara el no reportado — que es lo que el criterio
        prohíbe, y lo que los disparadores de HU-07.1 ya impiden. Una
        comprobación que no mira el efecto prohibido no prueba el criterio.
        """
        llamada = (f"select coalesce(aviso_minutos_retraso::text, '-') "
                   f"from public.registrar_aviso_inicio({asignacion}, current_date, now(), "
                   f"{minutos}, {self.inicio_de(asignacion)});")
        cuenta = ("reset role;\nselect count(*)::text from public.no_reportado "
                  f"where asignacion_id = {asignacion} and fecha = current_date;")
        sql = f"begin;\n{self.setup(**kw)}\n{self.piel(quien)}\n{llamada}\n{cuenta}\nrollback;\n"
        return psql(sql)


def primera(texto: str) -> str:
    return texto.strip().splitlines()[0] if texto.strip() else "(sin mensaje)"


def catalogo(consulta: str) -> str:
    """Una consulta al catálogo que NO tumba la suite si falla.

    Los tres casos de límite preguntan por propiedades de la función, así que
    si la función no existe la consulta da error. Con `psql_ok` eso aborta el
    guión y la suite no reporta nada — ni siquiera los casos que ya corrieron.
    Visto al correr el rojo de esta suite el 01/12/2026: los 20 primeros casos
    salieron y el cierre no, porque P7 levantó la excepción.
    """
    r = psql(consulta, detener_en_error=False)
    if r.returncode != 0 or not r.stdout.strip():
        return f"no se pudo leer el catálogo: {primera(r.stderr)}"
    return r.stdout.strip()


def rechazo(r, motivo: str = None):
    """¿La llamada se detuvo? Y, si se pide, ¿lo dijo con nuestras palabras?

    Un rechazo aquí es siempre un error del motor: la operación escribe, así
    que «no pasó nada en silencio» no es una respuesta posible — o inserta, o
    se detiene. Por eso no hace falta la rama de «el dato siguió igual» que sí
    necesita tests/base/prueba-usuario-rol.py.
    """
    if r.returncode == 0:
        return False, f"la operación NO se detuvo: devolvió «{r.stdout.strip()}»"
    error = primera(r.stderr)
    if motivo and motivo.lower() not in error.lower():
        return False, f"se detuvo, pero no por «{motivo}»: {error}"
    return True, error


def main() -> int:  # noqa: C901 — una prueba con datos es larga por naturaleza
    p = Prueba("Registro del aviso (HU-06.3)")
    e = Escenario()
    # `crear_cuentas` DENTRO del `try`: si una creación falla a medias, el
    # `finally` quita las que sí se crearon (`gente` se llena de a una). Estaba
    # fuera, y un fallo parcial dejaba cuentas residuales (hallazgo 12 —MEDIO—
    # de la ronda 1 de Thibaut sobre el tramo 8).
    try:
        e.crear_cuentas()
        a1 = f"'{e.asignacion['a1']}'::uuid"
        a2 = f"'{e.asignacion['a2']}'::uuid"
        a3 = f"'{e.asignacion['a3']}'::uuid"
        ab = f"'{e.asignacion['ab']}'::uuid"

        # ---- 1. Lo que registra -------------------------------------------
        r, _ = e.registrar(a1, "cons1", minutos="null")
        p.caso("P1 · el consultor registra su aviso puntual",
               r.returncode == 0 and r.stdout.strip() == "false|-|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        # Los minutos ya NO son un literal libre: la siembra pone el inicio
        # comprometido `ATRASO_TARDIO` minutos atrás, así que ese es el único
        # valor que la operación acepta (D-128). Antes este caso decía 62 con
        # un atraso real cualquiera, y pasaba: era una prueba que afirmaba lo
        # que no medía.
        r, _ = e.registrar(a1, "cons1", minutos=str(ATRASO_TARDIO),
                           atraso_en_minutos=ATRASO_TARDIO)
        p.caso("P2 · registra una llegada tardía con sus minutos",
               r.returncode == 0 and r.stdout.strip() == f"false|{ATRASO_TARDIO}|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r = e.registrar_y_contar(a1, "cons1", minutos="null", aviso_en_a1=True)
        lineas = r.stdout.strip().splitlines()
        p.caso("P3 · petición repetida: devuelve el aviso de antes y no crea otro",
               r.returncode == 0 and lineas == ["true|7", "1"],
               lineas if r.returncode == 0 else primera(r.stderr))

        r, _ = e.registrar(a1, "cons1", minutos=str(ATRASO_TARDIO),
                           atraso_en_minutos=ATRASO_TARDIO, no_reportado_en_a1=True)
        p.caso("P4 · tardío con el no reportado del día ya puesto: se registra",
               r.returncode == 0 and r.stdout.strip() == f"false|{ATRASO_TARDIO}|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        # La otra mitad de HU-06.CA-7: «mi registro en el reporte no se borra».
        r = e.registrar_y_ver_el_reporte(a1, "cons1", minutos=str(ATRASO_TARDIO),
                                         atraso_en_minutos=ATRASO_TARDIO,
                                         no_reportado_en_a1=True)
        lineas = r.stdout.strip().splitlines()
        p.caso("P4b · y el no reportado de ese día SIGUE ahí (HU-06.CA-7)",
               r.returncode == 0 and lineas == [str(ATRASO_TARDIO), "1"],
               lineas if r.returncode == 0 else primera(r.stderr))

        # ---- 2. La comprobación nueva de D-124 ----------------------------
        r = e.registrar_y_contar(a1, "cons1", minutos="null", no_reportado_en_a1=True)
        ok, detalle = rechazo(r, "no reportado")
        p.caso("N1 · «puntual» con el no reportado del día: se detiene y no crea nada",
               ok, detalle)

        # Y lo dice con SU PROPIO código, no solo con su texto: es la única de
        # las siete respuestas que decide la base, así que el servidor tiene
        # que poder distinguirla de un fallo cualquiera sin leer el mensaje.
        # Un control que dependiera del texto se rompería al traducirlo.
        r, _ = e.registrar(a1, "cons1", minutos="null", no_reportado_en_a1=True, verboso=True)
        p.caso("N1b · y el rechazo viaja con el SQLSTATE propio CT001",
               r.returncode != 0 and "CT001" in r.stderr,
               primera(r.stderr))

        # Control de N1b: un rechazo DISTINTO no lleva ese código. Sin este
        # caso, N1b pasaría igual con el código puesto en todas las ramas, y
        # entonces no distinguiría nada — que es justo para lo que existe.
        r, _ = e.registrar(a1, "sup1", verboso=True)
        p.caso("P4c · control de N1b: otro rechazo NO lleva CT001",
               r.returncode != 0 and "CT001" not in r.stderr,
               primera(r.stderr))

        # ---- 3. Quién puede registrar -------------------------------------
        r, _ = e.registrar(a1, "cons2")
        p.caso("N2 · otro consultor de la misma organización: se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a1, "sup1")
        p.caso("N3 · el supervisor de esa asignación: se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a2, "exrol")
        p.caso("N4 · conserva el vínculo pero perdió el rol consultor (D-118): se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a2, "exrol", con_rol_de_exrol=True)
        p.caso("P5 · control de N4: con el rol intacto, el mismo vínculo SÍ registra",
               r.returncode == 0 and r.stdout.strip() == "false|-|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r, _ = e.registrar(ab, "otra_org")
        p.caso("P6 · el consultor de la otra organización registra la suya",
               r.returncode == 0 and r.stdout.strip() == "false|-|true",
               r.stdout.strip() if r.returncode == 0 else primera(r.stderr))

        r, _ = e.registrar(a1, "otra_org")
        p.caso("N5 · alguien de otra organización sobre a1: se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a3, "inactivo")
        p.caso("N6 · el consultor con el usuario inactivo: se detiene",
               *rechazo(r, "no es suya"))

        # La sesión vigente, por sus dos caras, con un pase que NO expiró: el
        # escenario «la base no registra sin usuario activo y sesión vigente»
        # nombra las dos y solo estaba el usuario inactivo (hallazgo 8 —ALTO—
        # de la ronda 1 de Thibaut sobre el tramo 8). Las dos cosas se hacen
        # dentro de la transacción del caso, que se deshace.
        sesion_de_cons1 = e.claims["cons1"]["session_id"]
        r, _ = e.registrar(a1, "cons1",
                           extra=f"delete from auth.sessions where id = '{sesion_de_cons1}';")
        p.caso("N21 · sesión CERRADA con el pase sin expirar: se detiene",
               *rechazo(r, "no es suya"))

        # Pasada de `sesion_dias`: la organización la fija en 1 día y el pase
        # dice que se entró con contraseña hace tres. El pase es el mismo,
        # salvo esa hora: lo que la base mira es la hora de la entrada.
        pase_viejo = json.loads(json.dumps(e.claims["cons1"]))
        hace_tres_dias = int(time.time()) - 3 * 86_400
        pase_viejo["amr"] = [{"method": "password", "timestamp": hace_tres_dias}]
        r, _ = e.registrar(a1, pase_viejo,
                           extra=f"update public.organizacion set sesion_dias = 1 "
                                 f"where id = '{e.org['a']}';")
        p.caso("N22 · sesión que pasó de sesion_dias con el pase sin expirar: se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a1, None)
        p.caso("N7 · sin sesión (anon): no tiene privilegio de ejecución",
               *rechazo(r, "permission denied"))

        r, _ = e.registrar(a1, "sistema")
        p.caso("N8 · la credencial del sistema: no tiene privilegio de ejecución",
               *rechazo(r, "permission denied"))

        # ---- 4. El dominio de los argumentos (F4) -------------------------
        r, _ = e.registrar("null::uuid", "cons1")
        p.caso("N9 · asignación nula: se detiene, y con el mismo mensaje que si no existiera",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(f"'{uuid.uuid4()}'::uuid", "cons1")
        p.caso("N10 · asignación que no existe: se detiene",
               *rechazo(r, "no es suya"))

        r, _ = e.registrar(a1, "cons1", dia="null::date")
        p.caso("N11 · día nulo: se detiene con mensaje propio",
               *rechazo(r, "día"))

        r, _ = e.registrar(a1, "cons1", recibido="null::timestamptz")
        p.caso("N12 · instante nulo: se detiene con mensaje propio",
               *rechazo(r, "instante"))

        r, _ = e.registrar(a1, "cons1", recibido="'infinity'::timestamptz")
        p.caso("N13 · instante infinito: se detiene con mensaje propio",
               *rechazo(r, "instante"))

        r, _ = e.registrar(a1, "cons1", minutos="-1")
        p.caso("N14 · minutos de retraso negativos: se detiene con mensaje propio",
               *rechazo(r, "minutos"))

        # ---- 4b. Quien llama NO es el servidor: la base recomprueba -------
        # La operación está concedida a `authenticated`, así que un consultor
        # con sesión puede llamarla DIRECTAMENTE por REST y no pasar por el
        # servidor. Si la base cree lo que le mandan, puede registrar el aviso
        # de mañana —y mañana la clasificación verá «ya avisó» y no creará el
        # no reportado— o declarar puntual una llegada tardía.
        # Hallazgo 1 (CRÍTICO) de la ronda 1 del tramo 8. Estos casos se
        # escribieron ANTES de la corrección y se vieron en rojo contra la
        # función que no recomprobaba nada: es el paso 5 del control G6.
        r, _ = e.registrar(a1, "cons1", recibido="now() - interval '3 hours'")
        p.caso("N15 · instante que no es el del servidor: se detiene",
               *rechazo(r, "instante"))

        r, _ = e.registrar(a1, "cons1", dia="current_date + 1")
        p.caso("N16 · día que no es el del cliente en ese instante: se detiene",
               *rechazo(r, "día"))

        # Y la clasificación tampoco se cree (D-128). Con el inicio sembrado
        # `ATRASO_TARDIO` minutos atrás y el margen del producto en
        # `MARGEN_SEMBRADO_POR_EL_PRODUCTO`, el único valor cierto es
        # `ATRASO_TARDIO`: ni «puntual» ni otro número.
        r, _ = e.registrar(a1, "cons1", minutos="null", atraso_en_minutos=ATRASO_TARDIO)
        p.caso("N17 · «puntual» con el margen ya vencido: se detiene",
               *rechazo(r, "clasificación"))

        r, _ = e.registrar(a1, "cons1", minutos="1", atraso_en_minutos=ATRASO_TARDIO)
        p.caso("N18 · minutos que no son los que da el inicio comprometido: se detiene",
               *rechazo(r, "clasificación"))

        # El inicio comprometido tampoco se cree (D-128, comprobación 3). Con
        # el inicio real `ATRASO_TARDIO` minutos atrás, quien llama lo corre
        # una hora hacia adelante y declara la clasificación que ESE inicio
        # daría —30 minutos, dentro del margen: «puntual»—. La cuenta de la
        # comprobación 4 cuadra con el inicio falso, así que lo único que lo
        # detiene es que ese instante no es la hora de inicio de la asignación.
        r, _ = e.registrar(a1, "cons1", minutos="null", atraso_en_minutos=ATRASO_TARDIO,
                           inicio=f"{e.inicio_de(a1)} + interval '60 minutes'")
        p.caso("N19 · inicio comprometido que no es el de la asignación: se detiene",
               *rechazo(r, "inicio comprometido"))

        # Sin margen vigente la operación no supone uno (D-128, F4).
        # El motivo es «NO TIENE margen vigente», no «margen vigente» a secas:
        # el mensaje de la clasificación también dice «el margen vigente», y
        # con el texto corto este caso pasaba contra una función SIN la
        # detención —con el margen nulo cae en la comprobación 4 y se detiene
        # por otra razón—. Medido el 01/12/2026 con el mutante que la quita.
        r, _ = e.registrar(a1, "cons1", sin_margen=True)
        p.caso("N20 · la organización no tiene margen vigente: se detiene, no supone uno",
               *rechazo(r, "no tiene margen vigente"))

        # La mitad de arriba de la tolerancia (revisión interna del tramo 8,
        # MEDIO-2). N15 solo prueba un instante en el PASADO; la mitad de arriba
        # la cuidaba solo la fila 4 de la validación 1 a 1, que es una expresión
        # regular, y un mutante que ensancha `+ tolerancia` la pasa. Aquí quien
        # llama manda un instante de MAÑANA con todo lo demás coherente —el día,
        # el inicio y la clasificación de mañana—, así que lo único que lo
        # detiene es la comparación con el reloj. Es el «aviso de mañana» de N16
        # por la vía de `recibido`.
        r, _ = e.registrar(a1, "cons1", recibido="now() + interval '1 day'",
                           dia="current_date + 1")
        # El motivo es «reloj de la base», que solo dice el mensaje de la
        # comprobación 1: «instante» a secas lo dicen también el del inicio
        # comprometido y el del inicio nulo, y con él N23 seguiría en verde si
        # se rechazara por otra causa (revisión interna, BAJO-6).
        p.caso("N23 · instante del FUTURO, con el día y el inicio de mañana: se detiene",
               *rechazo(r, "reloj de la base"))

        # LA TOLERANCIA ES DE CINCO MINUTOS, no «alguna» (D-127; hallazgo 4
        # —MEDIO— de la ronda 2 de Thibaut del tramo 8). N15 (3 horas atrás) y
        # N23 (un día adelante) solo prueban que hay un límite: con
        # `interval '10 minutes'` seguían verdes. Aquí, a cada lado, un
        # instante a 4 min 30 s se acepta y uno a 5 min 30 s se detiene.
        #
        # EL LÍMITE DE ESTOS CUATRO, DICHO: fijan la tolerancia entre 4 min
        # 30 s y 5 min 30 s, no al segundo. `now()` es el inicio de la
        # transacción y la base compara con `clock_timestamp()`, después de la
        # siembra; un borde a 4 min 59 s dependería de cuánto tarda la siembra
        # y daría rojo por carga, no por código. Los 30 s de holgura lo cubren.
        for signo, lado, rotulo_p, rotulo_n in (("-", "ATRÁS", "P12", "N25"),
                                                ("+", "ADELANTE", "P13", "N26")):
            r, _ = e.registrar(a1, "cons1", minutos="null",
                               recibido=f"now() {signo} interval '4 minutes 30 seconds'")
            p.caso(f"{rotulo_p} · instante 4 min 30 s {lado} del reloj de la base: dentro de la "
                   "tolerancia, se registra",
                   r.returncode == 0 and r.stdout.strip() == "false|-|true",
                   r.stdout.strip() or primera(r.stderr))
            r, _ = e.registrar(a1, "cons1", minutos="null",
                               recibido=f"now() {signo} interval '5 minutes 30 seconds'")
            p.caso(f"{rotulo_n} · instante 5 min 30 s {lado} del reloj de la base: fuera de la "
                   "tolerancia, se detiene",
                   *rechazo(r, "reloj de la base"))

        # El margen se elige con la fecha de hoy de la ORGANIZACIÓN, no con el
        # día del cliente (D-81; revisión interna del tramo 8, ALTO-1). La
        # organización A queda en otra fecha que su cliente y tiene DOS
        # márgenes: el que siembra el producto (60, desde el hoy de la
        # organización) y uno de 30 desde el día del CLIENTE. Con el atraso en
        # 45 minutos la respuesta depende solo de cuál se elige: con 60 es
        # «puntual», con 30 son 45 de retraso. Pasa a cualquier hora: si la
        # organización va detrás, el de 30 todavía no rige para ella; si va
        # delante, rige el de 60, que es más reciente.
        margen_del_dia_del_cliente = (
            "insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
            f"values ('{e.org['a']}', 'margen_minutos', 30, current_date);")
        r, _ = e.registrar(a1, "cons1", minutos="null", atraso_en_minutos=45,
                           org_a_en_otra_fecha=True, extra=margen_del_dia_del_cliente)
        p.caso("P10 · organización y cliente en fechas distintas: el margen es el del día de la "
               "organización",
               r.returncode == 0 and r.stdout.strip() == "false|-|true",
               r.stdout.strip() or primera(r.stderr))

        r, _ = e.registrar(a1, "cons1", minutos="45", atraso_en_minutos=45,
                           org_a_en_otra_fecha=True, extra=margen_del_dia_del_cliente)
        # «no es la que dan»: solo lo dice el rechazo de la clasificación. El
        # de margen ausente también nombra «la clasificación» (BAJO-6).
        p.caso("N24 · y la clasificación con el margen del día del CLIENTE: se detiene",
               *rechazo(r, "no es la que dan el inicio comprometido"))

        # El segundo modo de fallo del ALTO-1, en CADA corrida: una organización
        # recién creada que va DELANTE de su cliente tiene su único margen desde
        # SU hoy, que para el cliente es mañana. Con el día del cliente la base
        # respondía «no tiene margen vigente» y rechazaba todos sus avisos.
        # P10 y N24 recorren la rama «delante» solo si la suite corre después de
        # las 10 UTC; aquí las zonas son fijas —cliente en UTC−11, organización
        # en UTC+14: 25 horas, así que la organización va siempre por delante—
        # y el día del aviso es el del cliente, que ya no es `current_date`.
        # `con_rol_de_exrol`: con el cliente en UTC−11, a2 —que termina
        # `current_date - 1`— puede no haber terminado en su día, y el
        # disparador de HU-02.1 no deja quitar un rol en uso. a2 no interviene.
        # Revisión interna de las correcciones del tramo 8, BAJO-7.
        dia_del_cliente = "(now() at time zone 'Etc/GMT+11')::date"
        r, _ = e.registrar(a1, "cons1", dia=dia_del_cliente, minutos="null",
                           zona_de_los_clientes="'Etc/GMT+11'", zona_de_la_org_a="'Etc/GMT-14'",
                           con_rol_de_exrol=True)
        p.caso("P11 · organización recién creada DELANTE de su cliente: su único margen ya rige",
               r.returncode == 0 and r.stdout.strip().startswith("false|-|"),
               r.stdout.strip() or primera(r.stderr))

        # Y la otra dirección, también en CADA corrida (hallazgo 3 —MEDIO— de
        # la ronda 2 de Thibaut del tramo 8; ver ZONA_DE_LA_ORGANIZACION_DETRAS).
        # Mismo diseño que P10 y N24: el margen del producto (60) rige desde el
        # hoy de la organización, y uno de 30 desde el día del CLIENTE, que
        # para la organización todavía es mañana. Con 45 minutos de atraso,
        # «puntual» solo es cierto si el margen se elige con la fecha de la
        # organización.
        dia_del_cliente_a_la_una = f"(now() at time zone {ZONA_DEL_CLIENTE_A_LA_UNA})::date"
        margen_del_dia_del_cliente_a_la_una = (
            "insert into public.parametro (organizacion_id, clave, valor, vigente_desde) "
            f"values ('{e.org['a']}', 'margen_minutos', 30, {dia_del_cliente_a_la_una});")
        detras = dict(dia=dia_del_cliente_a_la_una, atraso_en_minutos=45,
                      zona_de_los_clientes=ZONA_DEL_CLIENTE_A_LA_UNA,
                      zona_de_la_org_a=ZONA_DE_LA_ORGANIZACION_DETRAS,
                      con_rol_de_exrol=True, extra=margen_del_dia_del_cliente_a_la_una)
        r, _ = e.registrar(a1, "cons1", minutos="null", **detras)
        p.caso("P14 · organización DETRÁS de su cliente, a cualquier hora: el margen es el de su "
               "día, «puntual»",
               r.returncode == 0 and r.stdout.strip().startswith("false|-|"),
               r.stdout.strip() or primera(r.stderr))
        r, _ = e.registrar(a1, "cons1", minutos="45", **detras)
        p.caso("N27 · y la clasificación con el margen del día del CLIENTE: se detiene",
               *rechazo(r, "no es la que dan el inicio comprometido"))

        # ---- 5. Las propiedades del objeto (paso 6 del control G6) --------
        # Estas tres son pruebas de LÍMITE, no de corrección: no se pueden
        # poner en rojo revirtiendo código, porque describen cómo está
        # declarado el objeto. Se rotulan como tales y se comprueban contra el
        # catálogo, que es la fuente.
        propiedades = catalogo(
            "select proisstrict::text || '|' || provolatile::text || '|' || prosecdef::text "
            "|| '|' || coalesce(array_to_string(proconfig, ','), 'sin search_path') "
            "from pg_proc where oid = 'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'"
            "::regprocedure;").strip()
        p.caso("P7 · LÍMITE · no es STRICT, es VOLATILE, es SECURITY DEFINER y fija search_path",
               # El catálogo guarda la cadena vacía ENTRE COMILLAS:
               # `search_path=""`, no `search_path=`. Medido el 01/12/2026, al
               # caer este caso con el literal sin comillas.
               propiedades == 'false|v|true|search_path=""',
               f"catálogo: {propiedades}")
        # Por qué «no STRICT» es un requisito y no un detalle: `minutos_retraso`
        # nulo SIGNIFICA «puntual», que es el caso normal. Una función STRICT
        # devolvería cero filas sin escribir nada y sin error, así que todos
        # los avisos puntuales se perderían EN SILENCIO. Es el caso que P1 y P4
        # cubren por comportamiento; esta fila lo deja dicho.

        privilegios = catalogo(
            "select has_function_privilege('authenticated',"
            "'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')::text || '|' "
            "|| has_function_privilege('anon', "
            "'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')::text || '|' "
            "|| has_function_privilege('service_role', "
            "'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)', 'execute')::text;").strip()
        p.caso("P8 · LÍMITE · la ejecuta quien tiene sesión; no anon ni la credencial del sistema",
               privilegios == "true|false|false",
               f"authenticated|anon|service_role = {privilegios}")

        cuerpo = catalogo(
            "select case when pg_get_functiondef("
            "'public.registrar_aviso_inicio(uuid,date,timestamptz,integer,timestamptz)'::regprocedure) "
            # `~*`, no `~`: el cuerpo lo escribe en mayúsculas. Con el operador
            # sensible a mayúsculas este caso dio «SIN CANDADO» teniendo el
            # candado puesto (medido el 01/12/2026) — un falso rojo, que en un
            # control de límite es tan malo como un falso verde.
            "~* 'for no key update' then 'toma el candado' else 'SIN CANDADO' end;").strip()
        p.caso("P9 · LÍMITE · el cuerpo toma el candado con FOR NO KEY UPDATE",
               cuerpo == "toma el candado", cuerpo)
    finally:
        e.quitar_cuentas()
    return p.cierre()


if __name__ == "__main__":
    sys.exit(main())
