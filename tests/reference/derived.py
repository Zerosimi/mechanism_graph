"""Reference values for the derived quantities of every species in a description CSV.

Molar mass, carbon number and O:C come from the formula column; the average carbon oxidation
state from the SMILES (per carbon: +1 per bond order to a more electronegative neighbour, -1
per bond order to a less electronegative one and per hydrogen, plus the formal charge; mean
over the carbons). Written apart from the app (src/core/formula.ts, structure.ts) to
cross-check it in tests/crosscheck.test.ts. Implicit hydrogens follow OpenSMILES: the lowest
normal valence that is at least the bond order sum (an aromatic atom counts one bond more).

Usage, from the repository root:
  python3 -I tests/reference/derived.py mechanisms/example.desc.csv > tests/reference/example.derived.txt
Output: one line per row, tab-separated: name, molar mass in g/mol, carbon number, O:C, OSc;
empty where the quantity does not exist. Values have 10 significant digits, so that Python
versions agree (since 3.12, sum() of floats is compensated and can differ in the last digit).
"""
import csv
import re
import sys
from collections import Counter

VALENCES = {"B": [3], "C": [4], "N": [3, 5], "O": [2], "P": [3, 5], "S": [2, 4, 6], "F": [1], "Cl": [1], "Br": [1], "I": [1]}
TOKEN = re.compile(r"\[[^\]]+\]|Cl|Br|[BCNOPSFI]|[bcnops]|[-=#:]|[()]|%\d\d|\d|[./\\]")
BOND_ORDER = {"-": 1, "=": 2, "#": 3, ":": 1}

# IUPAC abridged standard atomic weights 2021 (Prohaska et al., 2022), g/mol
WEIGHT = {"H": 1.008, "C": 12.011, "N": 14.007, "O": 15.999, "S": 32.06}
# Pauling electronegativities
EN = {"H": 2.20, "C": 2.55, "N": 3.04, "O": 3.44, "S": 2.58}


def structure(smiles):
    atoms, bonds, stack, prev, bond, rings = [], [], [], None, None, {}
    for tok in TOKEN.findall(smiles):
        if tok in BOND_ORDER:
            bond = tok
        elif tok == "(":
            stack.append(prev)
        elif tok == ")":
            prev = stack.pop()
        elif tok == ".":
            prev = None
        elif tok in "/\\":
            continue
        elif tok[0] == "%" or tok.isdigit():
            if tok in rings:
                other, ring_bond = rings.pop(tok)
                chosen = bond or ring_bond
                bonds.append((other, prev, BOND_ORDER[chosen] if chosen else 1))
            else:
                rings[tok] = (prev, bond)
            bond = None
        else:
            if tok.startswith("["):
                el, h, ch = re.fullmatch(r"\[\d*([A-Z][a-z]?|[bcnops])(?:H(\d*))?([+-]\d*)?\]", tok).groups()
                charge = 0 if not ch else int(ch[1:] or 1) * (1 if ch[0] == "+" else -1)
                atoms.append([el.capitalize(), 0 if h is None else int(h or 1), charge, el.islower()])
            else:
                atoms.append([tok.capitalize(), None, 0, tok.islower()])
            if prev is not None:
                bonds.append((prev, len(atoms) - 1, BOND_ORDER[bond] if bond else 1))
            prev, bond = len(atoms) - 1, None
    used = [0] * len(atoms)
    for a, b, order in bonds:
        used[a] += order
        used[b] += order
    for i, atom in enumerate(atoms):
        if atom[1] is None:
            need = used[i] + (1 if atom[3] else 0)
            fitting = [v for v in VALENCES[atom[0]] if v >= need]
            atom[1] = fitting[0] - need if fitting else 0
    return atoms, bonds


def oxidation_state(smiles):
    atoms, bonds = structure(smiles)
    carbons = [i for i, atom in enumerate(atoms) if atom[0] == "C"]
    if not carbons:
        return None
    total = 0
    for i in carbons:
        total += atoms[i][2] - atoms[i][1]
        for a, b, order in bonds:
            if i in (a, b):
                other = atoms[b if a == i else a][0]
                total += (EN[other] > EN["C"]) * order - (EN[other] < EN["C"]) * order
    return total / len(carbons)


def formula_atoms(text):
    counts = Counter()
    for element, n in re.findall(r"([A-Z][a-z]?)(\d*)", text):
        counts[element] += int(n or 1)
    return counts


def main(path):
    for row in csv.DictReader(open(path)):
        mass = carbons = ratio = osc = ""
        if row["formula"]:
            atoms = formula_atoms(row["formula"])
            mass = f"{sum(WEIGHT[e] * n for e, n in atoms.items()):.10g}"
            if atoms["C"]:
                carbons, ratio = str(atoms["C"]), f"{atoms['O'] / atoms['C']:.10g}"
        if row["smiles"]:
            value = oxidation_state(row["smiles"])
            osc = "" if value is None else f"{value:.10g}"
        print("\t".join([row["mechanism_name"], mass, carbons, ratio, osc]))


if __name__ == "__main__":
    main(sys.argv[1])
