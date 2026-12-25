// The default hidden list on a mechanism that lacks some of the default hubs.
import { describe, expect, it } from 'vitest';
import { defaultHidden } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';

describe('defaultHidden', () => {
  // O3 and NO are default hubs; OH, HO2, NO2 and NO3 are not declared.
  const mechanism = buildMechanism(
    '#DEFVAR\nO = O ;\nO3 = 3O ;\nNO = N + O ;\n#DEFFIX\nO2 = 2O ;',
    '<R1> O + O2 = O3 : k;\n<R2> NO + O3 = NO + O : k;',
  );

  it('holds the #DEFFIX species and only the hubs that the mechanism declares', () => {
    expect([...defaultHidden(mechanism)]).toEqual(['O2', 'NO', 'O3']);
  });

  it('is accepted by buildGraph', () => {
    const graph = buildGraph(mechanism, { activeKinds: new Set(['R']), hidden: defaultHidden(mechanism) });
    expect(graph.species.map((node) => node.name)).toEqual(['O']);
  });
});
