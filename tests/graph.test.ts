// Expected counts for the example mechanism come from an independent Python computation.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { defaultHidden } from '../src/core/defaults';
import { buildGraph, isReactionId, nameOf, reactionId, reactionLabel, speciesId, type MechanismGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { splitHubs } from '../src/core/split';
import type { Mechanism } from '../src/core/types';

// SRC is only lost and END only produced. MID is on both sides of R3.
// R4 has only hidden species. E1 is inactive unless E is switched on.
const SPC = '#DEFVAR\nSRC = IGNORE ;\nMID = IGNORE ;\nEND = IGNORE ;\nOH = IGNORE ;\nHO2 = IGNORE ;\n'
  + '#DEFFIX\nH2O = IGNORE ;\nEMISSION = IGNORE ;';
const EQN = [
  '<J1> SRC + hv = MID + HO2 : j;',
  '<R1> SRC + OH = MID : k;',
  '<R2> MID + OH = END + OH + H2O : k;',
  '<R3> MID = MID + END : k;',
  '<R4> OH + HO2 = H2O : k;',
  '<R5> MID = END + HO2 : k;',
  '<E1> EMISSION = SRC : k;',
].join('\n');
const fixture = buildMechanism(SPC, EQN);
const HIDDEN = ['OH', 'HO2', 'H2O', 'EMISSION'];

function graphOf(mechanism: Mechanism, kinds: string[], hidden: Iterable<string>): MechanismGraph {
  return buildGraph(mechanism, { activeKinds: new Set(kinds), hidden: new Set(hidden) });
}

function labels(graph: MechanismGraph): Record<string, string> {
  return Object.fromEntries(graph.reactions.map((node) => [node.reaction.tag, reactionLabel(node)]));
}

describe('buildGraph', () => {
  const graph = graphOf(fixture, ['J', 'R'], HIDDEN);

  it('draws visible species with their role, in order of first appearance', () => {
    expect(graph.species).toEqual([
      { id: 's:SRC', name: 'SRC', role: 'start' },
      { id: 's:MID', name: 'MID', role: 'other' },
      { id: 's:END', name: 'END', role: 'end' },
    ]);
  });

  it('labels reaction nodes with hidden species and hv, and omits reactions with only hidden species', () => {
    expect(labels(graph)).toEqual({ J1: 'hv → HO2', R1: 'OH →', R2: 'OH → OH + H2O', R3: '', R5: '→ HO2' });
    expect(graph.omitted).toEqual(['R4']);
  });

  it('connects reactants to the reaction and the reaction to products, both ways for MID in R3', () => {
    expect(graph.edges.map((edge) => edge.id)).toEqual([
      's:SRC->r:J1', 'r:J1->s:MID',
      's:SRC->r:R1', 'r:R1->s:MID',
      's:MID->r:R2', 'r:R2->s:END',
      's:MID->r:R3', 'r:R3->s:MID', 'r:R3->s:END',
      's:MID->r:R5', 'r:R5->s:END',
    ]);
  });

  it('includes only active kinds, and classifies roles on them', () => {
    const withEmission = graphOf(fixture, ['J', 'R', 'E'], HIDDEN);
    expect(labels(withEmission).E1).toBe('EMISSION →');
    expect(withEmission.species.find((node) => node.name === 'SRC')?.role).toBe('other');
  });

  it('draws every species of the active reactions when nothing is hidden, fixed species included', () => {
    const all = graphOf(fixture, ['J', 'R'], []);
    expect(all.species.map((node) => node.name)).toEqual(['SRC', 'MID', 'HO2', 'OH', 'END', 'H2O']);
    expect(all.omitted).toEqual([]);
  });

  it('draws a product with a negative coefficient as a loss, once also if it is a reactant', () => {
    // KPP: P is consumed beyond its reactant share, C is consumed although written as a product.
    const mechanism = buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nC = IGNORE ;\nP = IGNORE ;', '<R1> P + A = B - 0.5 P - 0.2 C : k;');
    const graph = graphOf(mechanism, ['R'], []);
    expect(graph.edges.map((edge) => edge.id)).toEqual(['s:P->r:R1', 's:A->r:R1', 's:C->r:R1', 'r:R1->s:B']);
    expect(graph.species.map((node) => `${node.name} ${node.role}`)).toEqual(['P start', 'A start', 'C start', 'B end']);
    expect(labels(graphOf(mechanism, ['R'], ['C']))).toEqual({ R1: 'C →' });
  });

  it('throws on a hidden name that is not a species', () => {
    expect(() => graphOf(fixture, ['R'], ['OH', 'XX'])).toThrow('hidden species not declared in the .spc file: XX');
  });
});

describe('node ids', () => {
  it('tell reactions from species and hub copies, and give back the name or tag', () => {
    const copies = [...splitHubs(graphOf(fixture, ['J', 'R'], HIDDEN), new Set(['MID'])).copyOf.keys()];
    expect(copies.length).toBeGreaterThan(0);
    expect(copies.map(isReactionId)).toEqual(copies.map(() => false));
    expect([speciesId('SRC'), reactionId('R1')].map(isReactionId)).toEqual([false, true]);
    expect([nameOf(speciesId('SRC')), nameOf(reactionId('R1'))]).toEqual(['SRC', 'R1']);
  });
});

describe('example mechanism graph', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);
  const CHEMISTRY = ['J', 'R', 'H'];
  const ALL_KINDS = [...CHEMISTRY, 'E', 'D', 'TI', 'TO'];

  function counts(graph: MechanismGraph) {
    return [graph.species.length, graph.reactions.length, graph.edges.length, graph.omitted.length];
  }

  it('J+R+H with #DEFFIX and the hubs hidden', () => {
    const graph = graphOf(mechanism, CHEMISTRY, defaultHidden(mechanism));
    expect(counts(graph)).toEqual([19, 30, 51, 3]);
    expect(graph.omitted).toEqual(['R004', 'R005', 'R006']);
    expect(graph.species.filter((node) => node.role === 'start')).toHaveLength(4);
    expect(graph.species.filter((node) => node.role === 'end')).toHaveLength(3);
    expect(graph.reactions.filter((node) => reactionLabel(node) === '')).toHaveLength(2);
  });

  it('other views', () => {
    expect(counts(graphOf(mechanism, CHEMISTRY, fixed))).toEqual([25, 33, 102, 0]);
    expect(counts(graphOf(mechanism, ALL_KINDS, fixed))).toEqual([25, 49, 118, 0]);
    expect(counts(graphOf(mechanism, ALL_KINDS, []))).toEqual([33, 49, 143, 0]);
  });
});
