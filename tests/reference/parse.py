"""Independent reference parser for checking the TypeScript .eqn parser.

Written separately from src/core/parseEqn.ts and with a different approach
(regular expressions over the whole file, no line-by-line validation), so that
agreement between the two in tests/crosscheck.test.ts is evidence that both read the file
correctly.

Prints one tab-separated line per reaction: tag, photolysis flag (0 or 1),
reactants, products. Each side is a space-separated list of NAME:coefficient,
with "hv" removed and repeated species summed.

Usage, from the repository root:
  python3 -I tests/reference/parse.py mechanisms/example.eqn > tests/reference/example.parse.txt
"""
import re
import sys


def parse_side(text):
    totals = {}  # keeps first-appearance order
    for token in text.replace(" ", "").split("+"):
        coefficient, name = re.fullmatch(r"([0-9.]*)(\w+)", token).groups()
        totals[name] = totals.get(name, 0.0) + (float(coefficient) if coefficient else 1.0)
    return totals


def parse(text):
    text = re.sub(r"\{[^}]*\}", "", text)  # brace comments
    for line in text.splitlines():
        line = line.split("//", 1)[0]  # line comments
        match = re.match(r"\s*<(\w+)>(.*)=(.*):(.*);\s*$", line)
        if match:
            tag, lhs, rhs, _rate = match.groups()
            yield tag, parse_side(lhs), parse_side(rhs)


def format_side(totals):
    return " ".join(f"{name}:{coefficient!r}" for name, coefficient in totals.items())


def main(path):
    with open(path) as eqn_file:
        text = eqn_file.read()
    for tag, reactants, products in parse(text):
        photolysis = reactants.pop("hv", None) is not None
        print(f"{tag}\t{int(photolysis)}\t{format_side(reactants)}\t{format_side(products)}")


if __name__ == "__main__":
    main(sys.argv[1])
