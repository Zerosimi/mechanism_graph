// Expected moguntia counts come from verification/02-graph-view/reference_graph.py.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph, reactionLabel, reactionTitle, type MechanismGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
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

  it('throws on a hidden name that is not a species', () => {
    expect(() => graphOf(fixture, ['R'], ['OH', 'XX'])).toThrow('hidden species not declared in the .spc file: XX');
  });
});

describe('reactionTitle', () => {
  it('lists every reactant, hv last, then the hidden products', () => {
    const titles = Object.fromEntries(graphOf(fixture, ['J', 'R'], HIDDEN).reactions.map((node) => [node.reaction.tag, reactionTitle(node)]));
    expect(titles).toEqual({ J1: 'SRC + hv → HO2', R1: 'SRC + OH →', R2: 'MID + OH → OH + H2O', R3: 'MID →', R5: 'MID → HO2' });
  });

  it('shows coefficients other than 1, summed for a repeated species', () => {
    const mechanism = buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nOH = IGNORE ;', '<R1> A + A = 0.1 OH + B + 0.2 OH : k;');
    expect(reactionTitle(graphOf(mechanism, ['R'], ['OH']).reactions[0])).toBe('2 A → 0.3 OH');
  });
});

describe('moguntia graph', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);
  const ALL_KINDS = ['J', 'R', 'H', 'D', 'E', 'TI', 'TO'];

  function counts(graph: MechanismGraph) {
    return [graph.species.length, graph.reactions.length, graph.edges.length, graph.omitted.length];
  }

  it('default view: J+R+H with #DEFFIX and the hubs hidden', () => {
    const graph = graphOf(mechanism, DEFAULT_ACTIVE_KINDS, defaultHidden(mechanism));
    expect(counts(graph)).toEqual([89, 262, 734, 12]);
    expect(graph.omitted).toEqual(['J003', 'J004', 'J005', 'R001', 'R002', 'R003', 'R006', 'R007', 'R008', 'R009', 'R020', 'H001']);
    expect(graph.species.filter((node) => node.role === 'start')).toHaveLength(10);
    expect(graph.species.filter((node) => node.role === 'end')).toHaveLength(5);
    expect(graph.reactions.filter((node) => reactionLabel(node) === '')).toHaveLength(19);
  });

  it('other views', () => {
    expect(counts(graphOf(mechanism, DEFAULT_ACTIVE_KINDS, fixed))).toEqual([95, 274, 1145, 0]);
    expect(counts(graphOf(mechanism, ALL_KINDS, fixed))).toEqual([95, 613, 1484, 0]);
    expect(counts(graphOf(mechanism, ALL_KINDS, []))).toEqual([102, 613, 1838, 0]);
  });
});
