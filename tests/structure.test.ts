// SMILES reading and the average carbon oxidation state. Expected oxidation states by hand:
// +1 per bond to O, N or S, -1 per hydrogen, plus the formal charge, averaged over the carbons.
import { describe, expect, it } from 'vitest';
import { carbonOxidationState, parseSmiles } from '../src/core/structure';

describe('parseSmiles', () => {
  it('fills in implicit hydrogens, also on aromatic atoms', () => {
    expect(parseSmiles('Cc1ccccc1').atoms.map((atom) => atom.hydrogens)).toEqual([3, 0, 1, 1, 1, 1, 1]);
    expect(parseSmiles('CC(=O)O[O]').atoms.map((atom) => atom.hydrogens)).toEqual([3, 0, 0, 0, 0]);
  });

  it('reads bracket atoms with isotope, hydrogen count and charge, ring closures and branches', () => {
    expect(parseSmiles('CO[N+](=O)[O-]').atoms).toEqual([
      { element: 'C', hydrogens: 3, charge: 0, aromatic: false },
      { element: 'O', hydrogens: 0, charge: 0, aromatic: false },
      { element: 'N', hydrogens: 0, charge: 1, aromatic: false },
      { element: 'O', hydrogens: 0, charge: 0, aromatic: false },
      { element: 'O', hydrogens: 0, charge: -1, aromatic: false },
    ]);
    expect(parseSmiles('[222Rn]').atoms).toEqual([{ element: 'Rn', hydrogens: 0, charge: 0, aromatic: false }]);
    expect(parseSmiles('[NH2]').atoms[0].hydrogens).toBe(2);
    expect(parseSmiles('OCC1(C)OC1CO').bonds).toHaveLength(8);
    expect(parseSmiles('C=C').bonds).toEqual([{ a: 0, b: 1, order: 2 }]);
  });

  it('throws on what it cannot read', () => {
    expect(() => parseSmiles('')).toThrow("SMILES '': cannot read it");
    expect(() => parseSmiles('CX')).toThrow("SMILES 'CX': cannot read it");
    expect(() => parseSmiles('C[Na+2+]')).toThrow("cannot read the atom [Na+2+]");
    expect(() => parseSmiles('C(C')).toThrow('unclosed branch or ring');
    expect(() => parseSmiles('C1CC')).toThrow('unclosed branch or ring');
    expect(() => parseSmiles('C)C')).toThrow("')' without '('");
    expect(() => parseSmiles('1CC')).toThrow('ring bond 1 without an atom');
  });
});

describe('carbonOxidationState', () => {
  const osc = (smiles: string) => carbonOxidationState(parseSmiles(smiles));

  it('gives the mean oxidation state of the carbons', () => {
    expect(osc('C')).toBe(-4); // methane
    expect(osc('O=C=O')).toBe(4);
    expect(osc('C=O')).toBe(0); // formaldehyde
    expect(osc('OC=O')).toBe(2); // formic acid
    expect(osc('[C-]#[O+]')).toBe(2); // CO: three bonds to O, charge -1
    expect(osc('CC(=C)C=C')).toBeCloseTo(-8 / 5, 12); // isoprene
    expect(osc('Cc1ccccc1')).toBeCloseTo(-8 / 7, 12); // toluene
    expect(osc('[H]C([H])([H])[H]')).toBe(-4); // explicit hydrogen atoms
  });

  it('is exact for peroxides, nitrates and sulfur, where 2 O/C - H/C is not', () => {
    expect(osc('CO[O]')).toBe(-2); // CH3O2; the estimate gives +1
    expect(osc('COO')).toBe(-2); // CH3OOH; the estimate gives 0
    expect(osc('CC(=O)OO[N+](=O)[O-]')).toBe(0); // PAN; the estimate gives +3.5
    expect(osc('CO[N+](=O)[O-]')).toBe(-2); // methyl nitrate; the estimate gives +3
    expect(osc('CS(=O)(=O)O')).toBe(-2); // MSA
  });

  it('is null without carbon and throws for a carbon bonded to an element it does not know', () => {
    expect(osc('OO')).toBeNull();
    expect(osc('[222Rn]')).toBeNull();
    expect(() => osc('C[Na]')).toThrow('no electronegativity for Na');
  });
});
