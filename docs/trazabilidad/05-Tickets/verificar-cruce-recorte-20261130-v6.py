"""Cruza, criterio por criterio, el backlog contra los tickets que ENTRAN en el recorte.
Uso: verificar-cruce-recorte-20261130-v6.py TICKETS BACKLOG
Calcula el estado de cada criterio en la entrega; no lo juzga a ojo.

Versión del recorte v6 y de los tickets v6: su lista ENTRAN incluye `H-6`, que nace
con D-119. Por eso va versionada y no reescribe a `verificar-cruce-recorte.py`: ese
archivo es el que calculó el cruce que publican los TICKETS V5, y los tickets v5 dan
su comando para repetirlo. Reescribirlo cambiaba esa cifra de 24 a 25 y dejaba a un
documento congelado contradiciendo su propia evidencia. Medido el 01/12/2026: las dos
salidas difieren solo en la línea `tickets que entran:`."""
import re
import sys

ENTRAN = {
    "H-1", "H-2", "H-3", "H-4", "H-5", "H-6",
    "HU-01.1", "HU-01.2", "HU-01.3", "HU-01.6",
    "HU-02.1", "HU-02.2", "HU-02.4",
    "HU-03.1", "HU-03.2", "HU-03.3",
    "HU-06.1", "HU-06.2", "HU-06.3", "HU-06.4",
    "HU-07.1", "HU-07.2", "HU-07.3", "HU-07.4", "HU-07.5",
}

# Ajustes declarados en la sección 3 del recorte v6: mueven criterios aunque el ticket entre
AJUSTE_FUERA = {"HU-01.CA-11", "HU-07.CA-20"}
AJUSTE_PARTE = {"HU-07.CA-10", "HU-07.CA-15"}

t = open(sys.argv[1], encoding="utf-8").read()
tl = t.splitlines()
bl = open(sys.argv[2], encoding="utf-8").read().splitlines()

# Criterios del backlog
crit = {}
for l in bl:
    m = re.match(r"^\| (HU-\d\d)\.CA-(\d+) \|", l)
    if m:
        crit.setdefault(m.group(1), set()).add(int(m.group(2)))

# Qué hereda cada ticket de historia
hereda = {}
for l in tl:
    m = re.match(r"^\| (HU-\d\d\.\d+) \|", l)
    if not m:
        continue
    c = [x.strip() for x in l.split("|")][1:-1]
    if len(c) != 6:
        continue
    hereda[m.group(1)] = [int(x) for x in re.findall(r"\d+", c[3])]

# En parte / en espera del PLAN COMPLETO
mp = re.search(r"^### Los (\d+) en parte$", t, re.M)
me = re.search(r"^### Los (\d+) en espera$", t, re.M)
parte_plan = set(re.findall(r"^\| (HU-\d\d\.CA-\d+) \|", t[mp.end():me.start()], re.M))
espera_plan = set(re.findall(r"^\| (HU-\d\d\.CA-\d+) \|", re.split(r"\n##+ ", t[me.end():])[0], re.M))

print("criterios del backlog:", sum(len(v) for v in crit.values()))
print("tickets que entran:", len(ENTRAN), "| de historia:", len([k for k in ENTRAN if k.startswith("HU")]))
print()

filas = []
for h in sorted(crit):
    for n in sorted(crit[h]):
        ident = f"{h}.CA-{n}"
        duenos = [k for k, v in hereda.items() if k.startswith(h + ".") and n in v]
        dentro = [k for k in duenos if k in ENTRAN]
        fuera = [k for k in duenos if k not in ENTRAN]
        if ident in AJUSTE_FUERA:
            estado = "FUERA de la entrega (ajuste del recorte)"
        elif ident in AJUSTE_PARTE:
            estado = "en parte (ajuste del recorte)"
        elif not duenos:
            estado = "en espera (ningún ticket lo hereda)"
        elif not dentro:
            estado = "FUERA de la entrega"
        elif ident in parte_plan:
            estado = "en parte"
        elif fuera:
            estado = "en parte (pierde un ticket)"
        else:
            estado = "completo"
        filas.append((ident, estado, ",".join(sorted(dentro)) or "—", ",".join(sorted(fuera)) or "—"))

res = {}
for ident, estado, d, f in filas:
    h = ident[:5]
    res.setdefault(h, {}).setdefault(estado.split(" (")[0], []).append(ident)

for h in sorted(res):
    print(h, {k: len(v) for k, v in sorted(res[h].items())})
print()
tot = {}
for ident, estado, d, f in filas:
    k = estado.split(" (")[0]
    tot[k] = tot.get(k, 0) + 1
print("TOTAL:", tot, "| suma", sum(tot.values()))
print()
for ident, estado, d, f in filas:
    if estado != "completo":
        print(f"{ident}\t{estado}\tentran: {d}\tfuera: {f}")

# --- El control: la tabla del documento tiene que decir lo mismo que este cálculo ---
# Sin esto el script sería una calculadora, no un verificador: el documento podría
# afirmar otros números y nada lo delataría.
print()
ok = True


def falla(msg):
    global ok
    ok = False
    print("  FALLA:", msg)


ORDEN = ["completo", "en parte", "FUERA de la entrega", "en espera"]


def cuenta(h):
    c = {k: 0 for k in ORDEN}
    for ident, estado, _d, _f in filas:
        if ident[:5] == h:
            c[estado.split(" (")[0]] += 1
    return [len(crit[h])] + [c[k] for k in ORDEN]


visto = set()
for l in tl:
    m = re.match(r"^\| (HU-\d\d) · [^|]*\| (\d+) \| (\d+) \| (\d+) \| (\d+) \| (\d+) \|", l)
    if not m:
        continue
    h = m.group(1)
    visto.add(h)
    doc = [int(x) for x in m.groups()[1:]]
    if doc != cuenta(h):
        falla(f"tabla del cruce, {h}: documento {doc} | calculado {cuenta(h)}")
if visto != set(crit):
    falla(f"tabla del cruce: faltan historias {sorted(set(crit) - visto)}")

mt = re.search(r"^\| \*\*Total\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \| \*\*(\d+)\*\* \|", t, re.M)
if not mt:
    falla("tabla del cruce: no se encuentra la fila de total")
else:
    doc = [int(x) for x in mt.groups()]
    calc = [sum(len(v) for v in crit.values())] + [tot.get(k, 0) for k in ORDEN]
    if doc != calc:
        falla(f"tabla del cruce, total: documento {doc} | calculado {calc}")
    if doc[0] != sum(doc[1:]):
        falla(f"tabla del cruce: el total {doc[0]} no es la suma de sus columnas {sum(doc[1:])}")

print("el cruce del documento coincide con el calculado" if ok else "HAY DIFERENCIAS")
sys.exit(0 if ok else 1)
