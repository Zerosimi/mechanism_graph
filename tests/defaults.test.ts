// The default kinds, the default hidden list on a mechanism that lacks some of the default hubs and
// on a small one, and the limit on the size of a view.
import { describe, expect, it } from 'vitest';
import { checkDrawnSize, defaultHidden, defaultKinds, MAX_DRAWN_NODES, MIN_SPECIES_LEFT } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';

/**
 * O, the default hubs O3 and NO (OH, HO2, NO2 and NO3 are not declared), the fixed O2, a chain
 * S1 -> S2 -> … -> Sn of kind C, and UNUSED, which is declared but in no reaction.
 */
function mechanismWithChain(n: number) {
  const chain = Array.from({ length: n }, (_, i) => `S${i + 1}`);
  const spc = ['#DEFVAR', 'O = O ;', 'O3 = 3O ;', 'NO = N + O ;', ...chain.map((s) => `${s} = IGNORE ;`), 'UNUSED = IGNORE ;', '#DEFFIX', 'O2 = 2O ;'];
  const eqn = ['<R1> O + O2 = O3 : k;', '<R2> NO + O3 = NO + O : k;', ...chain.slice(1).map((s, i) => `<C${i + 1}> ${chain[i]} = ${s} : k;`)];
  return buildMechanism(spc.join('\n'), eqn.join('\n'));
}

describe('defaultHidden', () => {
  it('holds the #DEFFIX species and only the hubs that the mechanism declares', () => {
    // O and S1 to S9 are left: 10 species.
    expect(MIN_SPECIES_LEFT).toBe(10);
    expect([...defaultHidden(mechanismWithChain(9))]).toEqual(['O2', 'NO', 'O3']);
  });

  it('holds only the #DEFFIX species if hiding the hubs would leave fewer than 10, not counting unused ones', () => {
    // O and S1 to S8 are left: 9 species; UNUSED does not count.
    expect([...defaultHidden(mechanismWithChain(8))]).toEqual(['O2']);
  });

  it('is accepted by buildGraph', () => {
    const mechanism = mechanismWithChain(9);
    const graph = buildGraph(mechanism, { activeKinds: new Set(['R']), hidden: defaultHidden(mechanism) });
    expect(graph.species.map((node) => node.name)).toEqual(['O']);
  });
});

describe('defaultKinds', () => {
  it('ticks J and R as far as the mechanism has them', () => {
    // Kinds R and C: C is left out, and the missing J is not added.
    expect([...defaultKinds(mechanismWithChain(3))]).toEqual(['R']);
  });

  it('ticks every kind if the mechanism has neither J nor R', () => {
    const mechanism = buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;', '<G1> A = B : k;\n<K1> B = A : k;\n<G2> B = A : k;');
    expect([...defaultKinds(mechanism)]).toEqual(['G', 'K']);
  });
});

describe('checkDrawnSize', () => {
  const nodes = (species: number, reactions: number) => ({ species: Array(species).fill(0), reactions: Array(reactions).fill(0) });

  it('accepts a view of up to MAX_DRAWN_NODES nodes, species and reactions together', () => {
    expect(() => checkDrawnSize(nodes(MAX_DRAWN_NODES / 2, MAX_DRAWN_NODES / 2))).not.toThrow();
    expect(() => checkDrawnSize(nodes(0, 0))).not.toThrow();
  });

  it('rejects one node more and says how many there are', () => {
    expect(() => checkDrawnSize(nodes(MAX_DRAWN_NODES / 2 + 1, MAX_DRAWN_NODES / 2)))
      .toThrow(`this view has ${MAX_DRAWN_NODES + 1} nodes (${MAX_DRAWN_NODES / 2 + 1} species and ${MAX_DRAWN_NODES / 2} reactions), more than the ${MAX_DRAWN_NODES}`);
  });

  it('counts the drawn graph, so hiding species or kinds can bring a mechanism under the limit', () => {
    // The chain S1 -> … -> Sn has n species and n - 1 reactions of kind C.
    const n = MAX_DRAWN_NODES / 2 + 1;
    const mechanism = mechanismWithChain(n);
    const all = buildGraph(mechanism, { activeKinds: new Set(['C']), hidden: new Set() });
    expect(all.species.length + all.reactions.length).toBe(MAX_DRAWN_NODES + 1);
    expect(() => checkDrawnSize(all)).toThrow('tick fewer reaction kinds, hide more species or split fewer hubs');
    const lessOne = buildGraph(mechanism, { activeKinds: new Set(['C']), hidden: new Set([`S${n}`]) });
    expect(() => checkDrawnSize(lessOne)).not.toThrow();
    expect(() => checkDrawnSize(buildGraph(mechanism, { activeKinds: new Set(['R']), hidden: new Set() }))).not.toThrow();
  });
});
