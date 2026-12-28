// The example mechanism in mechanisms/, the one that comes with the repository. The expected
// values come from an independent Python read of the files, by grep or by hand.
import { describe, expect, it } from 'vitest';
import { classifyEndpoints } from '../src/core/classify';
import descText from '../mechanisms/example.desc.csv?raw';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { defaultHidden } from '../src/core/defaults';
import { parseFormula } from '../src/core/formula';
import { buildGraph } from '../src/core/graph';
import { buildMechanism, reactionKinds } from '../src/core/mechanism';
import { flowDepth } from '../src/core/neighbourhood';
import { parseSpeciesDictionary } from '../src/core/speciesDictionary';
import { splitHubs, suggestHubs } from '../src/core/split';
import { parseSmiles } from '../src/core/structure';
import type { Reaction, Term } from '../src/core/types';
import { toViewData } from '../src/view/viewData';

const mechanism = buildMechanism(spcText, eqnText);
const dictionary = parseSpeciesDictionary(descText, new Set(mechanism.species.keys()));
/** The kinds of the chemistry; the others are emission, deposition and transport. */
const CHEMISTRY = ['J', 'R', 'H'];
const graph = buildGraph(mechanism, { activeKinds: new Set(CHEMISTRY), hidden: defaultHidden(mechanism) });

function reaction(tag: string): Reaction {
  const found = mechanism.reactions.find((r) => r.tag === tag);
  if (!found) throw new Error(`no reaction <${tag}>`);
  return found;
}

function terms(side: Reaction['reactants']): Record<string, number> {
  return Object.fromEntries(side.map((t) => [t.species, t.coefficient]));
}

describe('example mechanism: reactions', () => {
  it('has 33 species and lists the kinds in file order, with their count and first reaction', () => {
    expect(mechanism.species.size).toBe(33);
    expect(mechanism.reactions).toHaveLength(49);
    expect(reactionKinds(mechanism).map(({ kind, count, first }) => `${kind} ${count} ${first.tag}`)).toEqual([
      'J 7 J001', 'R 25 R001', 'H 1 H001', 'E 6 E001', 'D 4 D001', 'TI 3 TI001', 'TO 3 TO001',
    ]);
  });

  it('leaves out the commented-out reaction, whose product is not declared', () => {
    expect(mechanism.reactions.some((r) => r.tag === 'R106')).toBe(false);
  });

  it('reads the hand-checked reactions correctly', () => {
    expect(reaction('J001')).toMatchObject({ photolysis: true, equation: 'O3 + hv = O1D', line: 7 });
    expect(terms(reaction('R002').products)).toEqual({ OH: 2 });
    expect(terms(reaction('R010').reactants)).toEqual({ HO2: 2 });
    expect(terms(reaction('R104').reactants)).toEqual({ CH3OOH: 1, OH: 1 });
    expect(terms(reaction('R104').products)).toEqual({ CH3O2: 0.6, HCHO: 0.4, OH: 0.4 });
    expect(reaction('R013')).toMatchObject({ equation: 'SO2 + OH = H2SO4 + HO2', rateExpression: 'K_SO2_OH' });
    expect(reaction('TI001')).toMatchObject({ kind: 'TI', reactants: [{ species: 'TRANSPORT', coefficient: 1 }] });
  });
});

describe('example mechanism: element balance', () => {
  // Braces in a reaction hold species left out of it, such as O2 and M; read them in to count their atoms.
  const withBraces = buildMechanism(spcText, eqnText.replace(/^<.*$/gm, (line) => line.replace(/[{}]/g, ' ')));
  const PLACEHOLDERS = new Set(['EMISSION', 'DEPOSITION', 'TRANSPORT']);

  /** Atoms of one side; IGNORE species (M, radon, lead) have none. */
  function atoms(side: Term[]): Map<string, number> {
    const total = new Map<string, number>();
    for (const { species, coefficient } of side) {
      const composition = withBraces.species.get(species)?.composition ?? '';
      if (composition === 'IGNORE') continue;
      for (const [, count, element] of composition.matchAll(/(\d*)([A-Z][a-z]?)/g)) {
        total.set(element, (total.get(element) ?? 0) + coefficient * Number(count || 1));
      }
    }
    return total;
  }

  it('balances every reaction without a placeholder species', () => {
    const checked = withBraces.reactions.filter((r) => ![...r.reactants, ...r.products].some((term) => PLACEHOLDERS.has(term.species)));
    const unbalanced = checked.filter((r) => {
      const [left, right] = [atoms(r.reactants), atoms(r.products)];
      return [...new Set([...left.keys(), ...right.keys()])].some((e) => Math.abs((left.get(e) ?? 0) - (right.get(e) ?? 0)) > 1e-9);
    });
    expect(checked).toHaveLength(33);
    expect(unbalanced.map((r) => r.tag)).toEqual([]);
  });
});

describe('example mechanism: start and end species', () => {
  const START = ['C2H6', 'CH4', 'RN222', 'SO2'];
  const END = ['H2SO4', 'HNO3', 'PB210'];

  function classify(kinds: string[]) {
    const { start, end } = classifyEndpoints(mechanism, new Set(kinds));
    return { start: [...start].sort(), end: [...end].sort() };
  }

  it('J+R+H', () => {
    expect(classify(CHEMISTRY)).toEqual({ start: START, end: END });
  });

  it('J+R+H+D: every end species deposits', () => {
    expect(classify([...CHEMISTRY, 'D'])).toEqual({ start: START, end: [] });
  });

  it('J+R+H+E: every start species is emitted', () => {
    expect(classify([...CHEMISTRY, 'E'])).toEqual({ start: [], end: END });
  });

  it('all kinds: no start or end species', () => {
    expect(classify([...CHEMISTRY, 'E', 'D', 'TI', 'TO'])).toEqual({ start: [], end: [] });
  });
});

describe('example mechanism: views', () => {

  it('gives the expected J+R+H view, with start and end species', () => {
    expect([graph.species.length, graph.reactions.length, graph.edges.length]).toEqual([19, 30, 51]);
    expect(graph.omitted).toEqual(['R004', 'R005', 'R006']);
    const withRole = (role: string) => graph.species.filter((node) => node.role === role).map((node) => node.name).sort();
    expect(withRole('start')).toEqual(['C2H6', 'CH4', 'RN222', 'SO2']);
    expect(withRole('end')).toEqual(['H2SO4', 'HNO3', 'PB210']);
  });

  it('suggests hubs, and splitting them gives one copy per reaction', () => {
    const hubs = suggestHubs(graph, 4);
    expect(hubs).toEqual(['CH3O2', 'HCHO', 'CO', 'CH3CO3']);
    const split = splitHubs(graph, new Set(hubs));
    expect(split.copyOf.size).toBe(6 + 6 + 5 + 4);
    const { nodes, links } = toViewData(split, split.copyOf, flowDepth(graph), dictionary, []);
    expect([nodes.length, links.length]).toEqual([19 - 4 + 21 + 30, 51]);
  });

  it('describes every species that is not fixed, with a SMILES that agrees with the formula where there is one', () => {
    const variable = [...mechanism.species.values()].filter((species) => !species.fixed).map((species) => species.name);
    expect([...dictionary.keys()].sort()).toEqual(variable.sort());
    for (const [name, { formula, smiles }] of dictionary) {
      if (formula === '') continue; // the radionuclides
      const counts = new Map<string, number>();
      const add = (element: string, n: number) => { if (n > 0) counts.set(element, (counts.get(element) ?? 0) + n); };
      for (const atom of parseSmiles(smiles).atoms) { add(atom.element, 1); add('H', atom.hydrogens); }
      expect(Object.fromEntries(counts), name).toEqual(Object.fromEntries(parseFormula(formula)));
    }
  });
});
