// The app against the separate Python references in tests/reference/, on the example mechanism:
// the .eqn parser against parse.py, and the derived quantities against derived.py. After a
// change to the example, regenerate the reference outputs with the commands in their docstrings.
import { describe, expect, it } from 'vitest';
import descText from '../mechanisms/example.desc.csv?raw';
import eqnText from '../mechanisms/example.eqn?raw';
import { formulaQuantities } from '../src/core/formula';
import { parseEqn } from '../src/core/parseEqn';
import { parseCsv } from '../src/core/speciesDictionary';
import { carbonOxidationState, parseSmiles } from '../src/core/structure';
import type { Term } from '../src/core/types';
import derivedText from './reference/example.derived.txt?raw';
import parseText from './reference/example.parse.txt?raw';

const TOLERANCE = 1e-12;

interface ReferenceReaction {
  tag: string;
  photolysis: boolean;
  reactants: Map<string, number>;
  products: Map<string, number>;
}

function readReference(text: string): ReferenceReaction[] {
  return text.trim().split('\n').map((line) => {
    const [tag, photolysis, reactants, products] = line.split('\t');
    return { tag, photolysis: photolysis === '1', reactants: readTerms(reactants), products: readTerms(products) };
  });
}

function readTerms(text: string): Map<string, number> {
  return new Map(text.split(' ').map((item) => {
    const [species, coefficient] = item.split(':');
    return [species, Number(coefficient)];
  }));
}

function expectSameTerms(terms: Term[], reference: Map<string, number>, label: string): void {
  expect(terms.map((t) => t.species).sort(), label).toEqual([...reference.keys()].sort());
  for (const term of terms) {
    const difference = Math.abs(term.coefficient - (reference.get(term.species) ?? NaN));
    expect(difference, `${label} ${term.species}`).toBeLessThan(TOLERANCE);
  }
}

describe('the .eqn parser against parse.py', () => {
  it('agrees on every reaction of the example', () => {
    const reference = readReference(parseText);
    const reactions = parseEqn(eqnText);
    expect(reference).toHaveLength(49);
    expect(reactions.map((r) => r.tag)).toEqual(reference.map((r) => r.tag));
    reactions.forEach((reaction, i) => {
      expect(reaction.photolysis, reaction.tag).toBe(reference[i].photolysis);
      expectSameTerms(reaction.reactants, reference[i].reactants, `<${reaction.tag}> reactants`);
      expectSameTerms(reaction.products, reference[i].products, `<${reaction.tag}> products`);
    });
  });
});

describe('the derived quantities against derived.py', () => {
  const [header, ...rows] = parseCsv(descText);
  const column = (row: string[], name: string) => row[header.indexOf(name)];
  // Split at newlines only: trim() would also remove the empty last fields of the last row.
  const reference = new Map(derivedText.split('\n').filter((line) => line !== '').map((line) => {
    const [name, ...values] = line.split('\t');
    return [name, values.map((value) => (value === '' ? null : Number(value)))];
  }));

  it('covers every species of the description', () => {
    expect([...reference.keys()].sort()).toEqual(rows.map((row) => column(row, 'mechanism_name')).sort());
  });

  for (const row of rows) {
    const name = column(row, 'mechanism_name');
    it(name, () => {
      const formula = column(row, 'formula');
      const smiles = column(row, 'smiles');
      const fromFormula = formula ? formulaQuantities(formula) : null;
      const actual = [
        fromFormula?.molarMass ?? null,
        fromFormula && fromFormula.oxygenToCarbon !== null ? fromFormula.carbonNumber : null,
        fromFormula?.oxygenToCarbon ?? null,
        smiles ? carbonOxidationState(parseSmiles(smiles)) : null,
      ];
      const expected = reference.get(name) ?? [];
      expect(expected).toHaveLength(4);
      actual.forEach((value, i) => {
        if (expected[i] === null) expect(value).toBeNull();
        else expect(value).toBeCloseTo(expected[i] as number, 9);
      });
    });
  }
});
