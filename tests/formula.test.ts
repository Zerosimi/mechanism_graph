// Molar masses by hand from the IUPAC abridged atomic weights in src/core/formula.ts; they agree
// with the usual values for isoprene (68.12 g/mol), PAN (121.05) and MSA (96.11).
import { describe, expect, it } from 'vitest';
import { formulaQuantities, parseFormula } from '../src/core/formula';

describe('parseFormula', () => {
  it('counts atoms, summing an element written twice', () => {
    expect([...parseFormula('C3H7NO3')]).toEqual([['C', 3], ['H', 7], ['N', 1], ['O', 3]]);
    expect([...parseFormula('CH3COOH')]).toEqual([['C', 2], ['H', 4], ['O', 2]]);
  });

  it('throws on text that is not a formula and on an unknown element', () => {
    for (const bad of ['', 'c5', 'C5 H8', 'C5H8-']) expect(() => parseFormula(bad)).toThrow(`formula '${bad}': cannot read it`);
    expect(() => parseFormula('C5Xx2')).toThrow("formula 'C5Xx2': unknown element Xx");
  });
});

describe('formulaQuantities', () => {
  it('gives molar mass in g/mol, carbon number and O:C', () => {
    const cases: [string, number, number, number | null][] = [
      ['CH2O', 12.011 + 2 * 1.008 + 15.999, 1, 1],
      ['C5H8', 5 * 12.011 + 8 * 1.008, 5, 0],
      ['C2H3NO5', 2 * 12.011 + 3 * 1.008 + 14.007 + 5 * 15.999, 2, 2.5],
      ['CH4O3S', 12.011 + 4 * 1.008 + 3 * 15.999 + 32.06, 1, 3],
      ['HO', 1.008 + 15.999, 0, null],
    ];
    for (const [formula, molarMass, carbonNumber, oxygenToCarbon] of cases) {
      const result = formulaQuantities(formula);
      expect(result.molarMass).toBeCloseTo(molarMass, 10);
      expect([result.carbonNumber, result.oxygenToCarbon]).toEqual([carbonNumber, oxygenToCarbon]);
    }
    expect(formulaQuantities('C5H8').molarMass.toFixed(2)).toBe('68.12');
    expect(formulaQuantities('C2H3NO5').molarMass.toFixed(2)).toBe('121.05');
  });
});
