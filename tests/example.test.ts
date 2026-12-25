// The example mechanism in mechanisms/, the one that comes with the repository. The expected
// values come from an independent Python read of the files.
import { describe, expect, it } from 'vitest';
import descText from '../mechanisms/example.desc.csv?raw';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { parseFormula } from '../src/core/formula';
import { buildGraph } from '../src/core/graph';
import { buildMechanism, reactionKinds } from '../src/core/mechanism';
import { flowDepth } from '../src/core/neighbourhood';
import { parseSpeciesDictionary } from '../src/core/speciesDictionary';
import { splitHubs, suggestHubs } from '../src/core/split';
import { parseSmiles } from '../src/core/structure';
import { toViewData } from '../src/view/viewData';

const mechanism = buildMechanism(spcText, eqnText);
const dictionary = parseSpeciesDictionary(descText, new Set(mechanism.species.keys()));
const graph = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });

describe('example mechanism', () => {
  it('has 30 species and the expected reactions per kind', () => {
    expect(mechanism.species.size).toBe(30);
    expect(reactionKinds(mechanism).map(({ kind, count }) => [kind, count])).toEqual([['J', 7], ['R', 24], ['H', 1], ['E', 5], ['D', 3]]);
  });

  it('gives the expected default view, with start and end species', () => {
    expect([graph.species.length, graph.reactions.length, graph.edges.length]).toEqual([17, 29, 49]);
    expect(graph.omitted).toEqual(['R004', 'R005', 'R006']);
    const withRole = (role: string) => graph.species.filter((node) => node.role === role).map((node) => node.name).sort();
    expect(withRole('start')).toEqual(['C2H6', 'CH4', 'SO2']);
    expect(withRole('end')).toEqual(['H2SO4', 'HNO3']);
  });

  it('suggests hubs, and splitting them gives one copy per reaction', () => {
    const hubs = suggestHubs(graph, 4);
    expect(hubs).toEqual(['CH3O2', 'HCHO', 'CO', 'CH3CO3']);
    const split = splitHubs(graph, new Set(hubs));
    expect(split.copyOf.size).toBe(6 + 6 + 5 + 4);
    const { nodes, links } = toViewData(split, split.copyOf, flowDepth(graph), dictionary, []);
    expect([nodes.length, links.length]).toEqual([17 - 4 + 21 + 29, 49]);
  });

  it('describes every species that is not fixed, with a SMILES that agrees with the formula', () => {
    const variable = [...mechanism.species.values()].filter((species) => !species.fixed).map((species) => species.name);
    expect([...dictionary.keys()].sort()).toEqual(variable.sort());
    for (const [name, { formula, smiles }] of dictionary) {
      const counts = new Map<string, number>();
      const add = (element: string, n: number) => { if (n > 0) counts.set(element, (counts.get(element) ?? 0) + n); };
      for (const atom of parseSmiles(smiles).atoms) { add(atom.element, 1); add('H', atom.hydrogens); }
      expect(Object.fromEntries(counts), name).toEqual(Object.fromEntries(parseFormula(formula)));
    }
  });
});
