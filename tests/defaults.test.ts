// The default hidden list on a mechanism that lacks some of the default hubs, and on a small one.
import { describe, expect, it } from 'vitest';
import { defaultHidden, MIN_SPECIES_LEFT } from '../src/core/defaults';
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
