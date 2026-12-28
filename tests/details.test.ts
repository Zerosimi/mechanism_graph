// The reaction lists of the details panel. Expected values for the example mechanism come from
// an independent Python read of the .eqn file.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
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

  it('lists a product with a negative coefficient as a loss', () => {
    const mechanism = buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nC = IGNORE ;', '<R1> A = B - 0.2 C : k;');
    expect(tags(mechanism, 'C', ['R'])).toEqual({ loss: ['R1'], production: [], unticked: [] });
  });

  it('throws on a name that is not a species', () => {
    expect(() => tags(fixture, 'XX', ['R'])).toThrow("'XX' is not a species of the mechanism");
  });
});

describe('speciesReactions on the example mechanism, kinds J, R, H', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const of = (name: string) => tags(mechanism, name, DEFAULT_ACTIVE_KINDS);

  it('CH4: lost in one reaction, also emitted', () => {
    expect(of('CH4')).toEqual({ loss: ['R101'], production: [], unticked: [['E', 1]] });
  });

  it('HCHO: 3 losses and 3 productions, the 6 reactions that suggestHubs counts', () => {
    expect(of('HCHO')).toEqual({ loss: ['J004a', 'J004b', 'R105'], production: ['J005', 'R102', 'R104'], unticked: [] });
  });

  it('O3: hidden by default, but listed, with deposition and transport unticked', () => {
    expect(of('O3')).toEqual({ loss: ['J001', 'R004', 'R006'], production: ['R003'], unticked: [['D', 1], ['TI', 1], ['TO', 1]] });
  });

  it('PB210: only produced', () => {
    expect(of('PB210')).toEqual({ loss: [], production: ['R301'], unticked: [['D', 1]] });
  });
});
