// Reads a sum formula such as C3H7NO3 and derives molar mass, carbon number and O:C ratio.

/**
 * Standard atomic weights in g/mol: IUPAC abridged values (Prohaska et al., 2022, Standard
 * atomic weights of the elements 2021, Pure Appl. Chem. 94, 573), for the elements of
 * atmospheric species.
 */
const ATOMIC_WEIGHT: Record<string, number> = {
  H: 1.008, C: 12.011, N: 14.007, O: 15.999, F: 18.998, P: 30.974, S: 32.06, Cl: 35.45, Br: 79.904, I: 126.9,
};

/** Atom counts of a formula; an element written twice is summed. Throws on an unknown element or other text. */
export function parseFormula(formula: string): Map<string, number> {
  if (!/^([A-Z][a-z]?\d*)+$/.test(formula)) throw new Error(`formula '${formula}': cannot read it`);
  const counts = new Map<string, number>();
  for (const [, element, count] of formula.matchAll(/([A-Z][a-z]?)(\d*)/g)) {
    if (!(element in ATOMIC_WEIGHT)) throw new Error(`formula '${formula}': unknown element ${element}`);
    counts.set(element, (counts.get(element) ?? 0) + Number(count || 1));
  }
  return counts;
}

export interface FormulaQuantities {
  /** g/mol */
  molarMass: number;
  carbonNumber: number;
  /** Atom ratio; null without carbon. */
  oxygenToCarbon: number | null;
}

export function formulaQuantities(formula: string): FormulaQuantities {
  const counts = parseFormula(formula);
  const n = (element: string) => counts.get(element) ?? 0;
  const molarMass = [...counts].reduce((sum, [element, count]) => sum + ATOMIC_WEIGHT[element] * count, 0);
  return { molarMass, carbonNumber: n('C'), oxygenToCarbon: n('C') > 0 ? n('O') / n('C') : null };
}
