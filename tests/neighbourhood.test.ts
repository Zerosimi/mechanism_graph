// Neighbourhoods, flow depth and hub splitting. Expected counts for the example mechanism come
// from an independent Python computation.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { defaultHidden } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { flowDepth, neighbourhood } from '../src/core/neighbourhood';
import { splitHubs, suggestHubs } from '../src/core/split';

// A -> R1 -> H + B;  H + B -> R2 -> C;  H -> R3 -> D;  C -> R4 -> E.  A is the only start species.
const fixture = buildGraph(
  buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nH = IGNORE ;\nC = IGNORE ;\nD = IGNORE ;\nE = IGNORE ;',
    '<R1> A = H + B : k;\n<R2> H + B = C : k;\n<R3> H = D : k;\n<R4> C = E : k;'),
  { activeKinds: new Set(['R']), hidden: new Set() },
);
const sorted = (ids: Set<string>) => [...ids].sort();

describe('neighbourhood', () => {
  it('goes downstream by reaction steps', () => {
    expect(sorted(neighbourhood(fixture, ['s:A'], 'down', 1))).toEqual(['r:R1', 's:A', 's:B', 's:H']);
    expect(neighbourhood(fixture, ['s:A'], 'down', 2).size).toBe(8);
    expect(neighbourhood(fixture, ['s:A'], 'down', Infinity).size).toBe(10);
  });

  it('goes upstream against the edges', () => {
    expect(sorted(neighbourhood(fixture, ['s:C'], 'up', 1))).toEqual(['r:R2', 's:B', 's:C', 's:H']);
    expect(sorted(neighbourhood(fixture, ['s:C'], 'up', 2))).toEqual(['r:R1', 'r:R2', 's:A', 's:B', 's:C', 's:H']);
  });

  it('takes both as the union of up- and downstream, not an undirected search', () => {
    // An undirected search would also reach B through R1 or R2.
    expect(sorted(neighbourhood(fixture, ['s:H'], 'both', 1))).toEqual(['r:R1', 'r:R2', 'r:R3', 's:A', 's:C', 's:D', 's:H']);
  });

  it('throws on an unknown start node or a negative depth', () => {
    expect(() => neighbourhood(fixture, ['s:X'], 'down', 1)).toThrow('not in the graph: s:X');
    expect(() => neighbourhood(fixture, ['s:A'], 'down', -1)).toThrow('depth must be 0 or more');
  });
});

describe('flowDepth', () => {
  it('counts reaction steps from the start species, half steps for reactions', () => {
    expect(Object.fromEntries(flowDepth(fixture))).toEqual({
      's:A': 0, 'r:R1': 0.5, 's:H': 1, 's:B': 1, 'r:R2': 1.5, 'r:R3': 1.5, 's:C': 2, 's:D': 2, 'r:R4': 2.5, 's:E': 3,
    });
  });
});

describe('splitHubs', () => {
  const split = splitHubs(fixture, new Set(['H']));

  it('draws a hub once per reaction and rewires its edges', () => {
    expect(split.species.map((node) => node.id)).toEqual(['s:A', 's:B', 's:C', 's:D', 's:E', 's:H@r:R1', 's:H@r:R2', 's:H@r:R3']);
    expect(split.edges.filter((edge) => edge.id.includes('s:H'))).toEqual([
      { id: 'r:R1->s:H@r:R1', source: 'r:R1', target: 's:H@r:R1' },
      { id: 's:H@r:R2->r:R2', source: 's:H@r:R2', target: 'r:R2' },
      { id: 's:H@r:R3->r:R3', source: 's:H@r:R3', target: 'r:R3' },
    ]);
    expect(split.copyOf.get('s:H@r:R2')).toBe('s:H');
  });

  it('stops neighbourhoods at a split hub, unless they start from it', () => {
    expect(neighbourhood(split, ['s:A'], 'down', Infinity).has('r:R3')).toBe(false);
    const fromHub = neighbourhood(split, [...split.copyOf.keys()], 'down', 1);
    expect(sorted(fromHub)).toEqual(['r:R2', 'r:R3', 's:C', 's:D', 's:H@r:R1', 's:H@r:R2', 's:H@r:R3']);
  });

  it('throws on a hub that is not a species node', () => {
    expect(() => splitHubs(fixture, new Set(['H', 'XX']))).toThrow('cannot split XX: not a species node in this view');
  });
});

describe('suggestHubs', () => {
  it('ranks species by the number of reactions they take part in, equal counts by name', () => {
    // H is in 3 reactions; B and C in 2; A, D and E in 1.
    expect(suggestHubs(fixture, 3)).toEqual(['H', 'B', 'C']);
    expect(suggestHubs(fixture, 10)).toEqual(['H', 'B', 'C', 'A', 'D', 'E']);
    expect(suggestHubs(fixture, 0)).toEqual([]);
  });

  it('counts a species on both sides of a reaction once', () => {
    // Counting A's two edges in R1 separately would tie it with B and put it first by name.
    const graph = buildGraph(buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nC = IGNORE ;', '<R1> A = A + B : k;\n<R2> B = C : k;'),
      { activeKinds: new Set(['R']), hidden: new Set() });
    expect(suggestHubs(graph, 2)).toEqual(['B', 'A']);
  });

  it('throws on a count that is not a whole number of 0 or more', () => {
    expect(() => suggestHubs(fixture, -1)).toThrow('count must be a whole number of 0 or more, got -1');
    expect(() => suggestHubs(fixture, 1.5)).toThrow('got 1.5');
  });
});

describe('example mechanism, kinds J, R, H and the default hidden list', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const graph = buildGraph(mechanism, { activeKinds: new Set(['J', 'R', 'H']), hidden: defaultHidden(mechanism) });
  const split = splitHubs(graph, new Set(['CH3O2', 'HCHO', 'CO', 'CH3CO3']));
  const count = (ids: Set<string>) => [ids.size, [...ids].filter((id) => id.startsWith('s:')).length];

  it('splitting CH3O2, HCHO, CO and CH3CO3 gives 6 + 6 + 5 + 4 copies', () => {
    expect(split.species).toHaveLength(19 - 4 + 21);
    expect(split.edges).toHaveLength(51);
    const copiesOf = (name: string) => [...split.copyOf.values()].filter((id) => id === `s:${name}`).length;
    expect(['CH3O2', 'HCHO', 'CO', 'CH3CO3'].map(copiesOf)).toEqual([6, 6, 5, 4]);
  });

  it('suggests CH3O2, HCHO, CO and CH3CO3 as hubs (6, 6, 5 and 4 reactions; next CH3CHO with 3)', () => {
    expect(suggestHubs(graph, 5)).toEqual(['CH3O2', 'HCHO', 'CO', 'CH3CO3', 'CH3CHO']);
  });

  it('CH4 downstream: nodes and species nodes reached, stopping at the split CH3O2', () => {
    expect([1, 2, 3].map((d) => count(neighbourhood(graph, ['s:CH4'], 'down', d)))).toEqual([[3, 2], [7, 4], [13, 5]]);
    expect([1, 2, 3].map((d) => count(neighbourhood(split, ['s:CH4'], 'down', d)))).toEqual([[3, 2], [3, 2], [3, 2]]);
  });

  it('gives flow depth to every node a start species reaches', () => {
    const depth = flowDepth(graph);
    expect(depth.get('s:CH4')).toBe(0);
    expect(graph.species.filter((node) => !depth.has(node.id)).map((node) => node.name).sort()).toEqual(['H2O2', 'HNO3', 'N2O5', 'O', 'O1D']);
  });
});
