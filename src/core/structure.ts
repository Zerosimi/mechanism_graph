// Reads a species structure from SMILES and derives its average carbon oxidation state.
// Covers the part of OpenSMILES (http://opensmiles.org/opensmiles.html) that species
// descriptions use: the organic subset with implicit hydrogens, bracket atoms with isotope,
// hydrogen count and charge, bonds (- = # :), branches, ring closures and aromatic atoms.
// Stereo marks (/ \) are read as single bonds. Anything else throws.

export interface Atom {
  element: string;
  hydrogens: number;
  charge: number;
  aromatic: boolean;
}

export interface Bond {
  a: number;
  b: number;
  order: number;
}

export interface Structure {
  atoms: Atom[];
  bonds: Bond[];
}

const TOKEN = /\[[^\]]+\]|Cl|Br|[BCNOPSFI]|[bcnops]|[-=#:]|[()]|%\d\d|\d|[./\\]/g;
const BOND_ORDER: Record<string, number> = { '-': 1, '=': 2, '#': 3, ':': 1 };
/** Normal valences of the organic subset, for implicit hydrogens (OpenSMILES, sect. 3.1.5). */
const VALENCES: Record<string, number[]> = { B: [3], C: [4], N: [3, 5], O: [2], P: [3, 5], S: [2, 4, 6], F: [1], Cl: [1], Br: [1], I: [1] };
/** Pauling electronegativities (CRC Handbook of Chemistry and Physics), to decide each bond of a carbon. */
const ELECTRONEGATIVITY: Record<string, number> = { H: 2.2, B: 2.04, C: 2.55, N: 3.04, O: 3.44, F: 3.98, P: 2.19, S: 2.58, Cl: 3.16, Br: 2.96, I: 2.66 };

type ReadAtom = Omit<Atom, 'hydrogens'> & { hydrogens: number | null };

/** Atoms (with implicit hydrogens filled in) and bonds of a SMILES string. */
export function parseSmiles(smiles: string): Structure {
  const tokens = smiles.match(TOKEN) ?? [];
  if (tokens.join('') !== smiles || tokens.length === 0) throw new Error(`SMILES '${smiles}': cannot read it`);
  const atoms: ReadAtom[] = [];
  const bonds: Bond[] = [];
  const branches: (number | null)[] = [];
  const rings = new Map<string, { atom: number; order: number | null }>();
  let previous: number | null = null;
  let order: number | null = null;
  for (const token of tokens) {
    if (token in BOND_ORDER) order = BOND_ORDER[token];
    else if (token === '(') branches.push(previous);
    else if (token === ')') {
      if (branches.length === 0) throw new Error(`SMILES '${smiles}': ')' without '('`);
      previous = branches.pop() ?? null;
    } else if (token === '.') previous = null;
    else if (token === '/' || token === '\\') continue;
    else if (/^(%\d\d|\d)$/.test(token)) {
      if (previous === null) throw new Error(`SMILES '${smiles}': ring bond ${token} without an atom`);
      const open = rings.get(token);
      if (open) {
        bonds.push({ a: open.atom, b: previous, order: order ?? open.order ?? 1 });
        rings.delete(token);
      } else rings.set(token, { atom: previous, order });
      order = null;
    } else {
      atoms.push(readAtom(token, smiles));
      if (previous !== null) bonds.push({ a: previous, b: atoms.length - 1, order: order ?? 1 });
      previous = atoms.length - 1;
      order = null;
    }
  }
  if (branches.length > 0 || rings.size > 0) throw new Error(`SMILES '${smiles}': unclosed branch or ring`);
  const used = atoms.map(() => 0);
  for (const bond of bonds) {
    used[bond.a] += bond.order;
    used[bond.b] += bond.order;
  }
  return { atoms: atoms.map((atom, i) => ({ ...atom, hydrogens: atom.hydrogens ?? implicitHydrogens(atom, used[i]) })), bonds };
}

function readAtom(token: string, smiles: string): ReadAtom {
  if (!token.startsWith('[')) return { element: capitalise(token), hydrogens: null, charge: 0, aromatic: token === token.toLowerCase() };
  const match = /^\[(\d*)([A-Z][a-z]?|[bcnops])(?:H(\d*))?(?:([+-])(\d*))?\]$/.exec(token);
  if (!match) throw new Error(`SMILES '${smiles}': cannot read the atom ${token}`);
  const [, , element, h, sign, charge] = match;
  return {
    element: capitalise(element),
    hydrogens: h === undefined ? 0 : Number(h || 1),
    charge: sign === undefined ? 0 : (sign === '+' ? 1 : -1) * Number(charge || 1),
    aromatic: element === element.toLowerCase(),
  };
}

/** The lowest normal valence not below the bond order sum, minus that sum; an aromatic atom has one bond more. */
function implicitHydrogens(atom: ReadAtom, bondOrders: number): number {
  const used = bondOrders + (atom.aromatic ? 1 : 0);
  const valence = VALENCES[atom.element].find((v) => v >= used);
  return valence === undefined ? 0 : valence - used;
}

const capitalise = (element: string) => element[0].toUpperCase() + element.slice(1);

/**
 * Average oxidation state of the carbon atoms, or null without carbon. Each carbon counts +1
 * per bond order to a more electronegative atom, -1 per bond order to a less electronegative
 * one and per hydrogen, 0 per bond to carbon, plus its formal charge. OSc is the mean over the
 * carbons (Kroll et al., 2011, Nat. Chem. 3, 133). This is exact for the given structure,
 * unlike their estimate 2 O/C - H/C, which assumes O at -2 and fails for peroxides and nitrates.
 */
export function carbonOxidationState({ atoms, bonds }: Structure): number | null {
  const carbons = atoms.flatMap((atom, i) => (atom.element === 'C' ? [i] : []));
  if (carbons.length === 0) return null;
  let total = 0;
  for (const i of carbons) {
    total += atoms[i].charge - atoms[i].hydrogens;
    for (const bond of bonds) {
      if (bond.a !== i && bond.b !== i) continue;
      const other = atoms[bond.a === i ? bond.b : bond.a].element;
      const electronegativity = ELECTRONEGATIVITY[other];
      if (electronegativity === undefined) throw new Error(`carbon oxidation state: no electronegativity for ${other}`);
      total += Math.sign(electronegativity - ELECTRONEGATIVITY.C) * bond.order;
    }
  }
  return total / carbons.length;
}
