// The reaction lists of the details panel. Expected moguntia values come from an independent
// Python read of the .eqn file: verification/05-details/reference_details.py.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { speciesReactions } from '../src/core/details';
import { buildMechanism } from '../src/core/mechanism';
import type { Mechanism } from '../src/core/types';

// The fixture of tests/graph.test.ts: MID is on both sides of R3, and E1 emits SRC.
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

function tags(mechanism: Mechanism, name: string, kinds: Iterable<string>) {
  const { loss, production, unticked } = speciesReactions(mechanism, name, new Set(kinds));
  return { loss: loss.map((r) => r.tag), production: production.map((r) => r.tag), unticked };
}

describe('speciesReactions on the fixture', () => {
  it('puts a species on both sides of a reaction in both lists', () => {
    expect(tags(fixture, 'MID', ['J', 'R'])).toEqual({ loss: ['R2', 'R3', 'R5'], production: ['J1', 'R1', 'R3'], unticked: [] });
  });

  it('counts the reactions of unticked kinds, and lists them once their kind is ticked', () => {
    expect(tags(fixture, 'SRC', ['J', 'R'])).toEqual({ loss: ['J1', 'R1'], production: [], unticked: [['E', 1]] });
    expect(tags(fixture, 'SRC', ['J', 'R', 'E'])).toEqual({ loss: ['J1', 'R1'], production: ['E1'], unticked: [] });
  });

  it('throws on a name that is not a species', () => {
    expect(() => tags(fixture, 'XX', ['R'])).toThrow("'XX' is not a species of the mechanism");
  });
});

describe('speciesReactions on moguntia, kinds J, R, H', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const of = (name: string) => tags(mechanism, name, DEFAULT_ACTIVE_KINDS);

  it('ISOP: lost in three reactions, also emitted and transported', () => {
    expect(of('ISOP')).toEqual({ loss: ['R141', 'R142', 'R143'], production: [], unticked: [['E', 1], ['TI', 1], ['TO', 1]] });
  });

  it('HCHO: 4 losses and 65 productions, the 69 reactions that suggestHubs counts', () => {
    const hcho = of('HCHO');
    expect(hcho.loss).toEqual(['J011', 'J012', 'R033', 'R034']);
    expect(hcho.production).toHaveLength(65);
    expect(hcho.production.slice(0, 5)).toEqual(['J013', 'J014', 'J016', 'J021', 'J022']);
    expect(hcho.unticked).toEqual([['D', 1], ['E', 1], ['TI', 1], ['TO', 1]]);
  });

  it('ELVOC: only produced', () => {
    expect(of('ELVOC')).toEqual({ loss: [], production: ['R141', 'R143', 'R176', 'R178'], unticked: [['E', 1], ['TI', 1], ['TO', 1]] });
  });
});
