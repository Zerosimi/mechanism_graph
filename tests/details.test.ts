// The reaction lists of the details panel. Expected values for the example mechanism come from
// an independent Python read of the .eqn file.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { lossPartners, speciesReactions } from '../src/core/details';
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

/** The chemistry of the example: its kinds J, R and H, with the one H reaction. */
const KINDS = ['J', 'R', 'H'];

describe('speciesReactions on the example mechanism, kinds J, R, H', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const of = (name: string) => tags(mechanism, name, KINDS);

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

/** The loss partners of a species as "P1 + P2 (count)" strings, and the number of groups left out. */
function partners(mechanism: Mechanism, name: string, kinds: Iterable<string>, max = 5) {
  const { groups, more } = lossPartners(speciesReactions(mechanism, name, new Set(kinds)).loss, name, max);
  return { groups: groups.map((group) => `${group.partners.join(' + ')} (${group.count})`), more };
}

describe('lossPartners on made-up mechanisms', () => {
  it('names hv for photolysis, and gives a reaction without other reactants no partner', () => {
    expect(partners(fixture, 'SRC', ['J', 'R'])).toEqual({ groups: ['hv (1)', 'OH (1)'], more: 0 });
    // R3 (MID = MID + END) and R5 (MID = END + HO2) have no partner; most reactions first.
    expect(partners(fixture, 'MID', ['J', 'R'])).toEqual({ groups: [' (2)', 'OH (1)'], more: 0 });
  });

  it('gives a negative product the reactants as partners', () => {
    const mechanism = buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nC = IGNORE ;', '<R1> A = B - 0.2 C : k;');
    expect(partners(mechanism, 'C', ['R'])).toEqual({ groups: ['A (1)'], more: 0 });
  });

  it('groups the same partners written in another order', () => {
    const mechanism = buildMechanism(
      '#DEFVAR\nX = IGNORE ;\nY = IGNORE ;\n#DEFFIX\nO2 = IGNORE ;\nM = IGNORE ;',
      '<R1> X + O2 + M = Y : k;\n<R2> X + M + O2 = Y : k;',
    );
    expect(partners(mechanism, 'X', ['R'])).toEqual({ groups: ['O2 + M (2)'], more: 0 });
  });

  it('shows at most max groups, ties in file order, and counts the rest', () => {
    const names = ['X', 'Y', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'];
    const spc = `#DEFVAR\n${names.map((name) => `${name} = IGNORE ;`).join('\n')}`;
    const eqn = ['P1', 'P1', 'P2', 'P3', 'P4', 'P5', 'P6', 'P7'].map((p, i) => `<R${i + 1}> X + ${p} = Y : k;`).join('\n');
    expect(partners(buildMechanism(spc, eqn), 'X', ['R'])).toEqual({ groups: ['P1 (2)', 'P2 (1)', 'P3 (1)', 'P4 (1)', 'P5 (1)'], more: 2 });
  });
});

describe('lossPartners on the example mechanism, kinds J, R, H', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const of = (name: string) => partners(mechanism, name, KINDS);

  it('HCHO: photolysed in J004a and J004b, and lost by OH in R105', () => {
    expect(of('HCHO')).toEqual({ groups: ['hv (2)', 'OH (1)'], more: 0 });
  });

  it('CH3O2: NO in R102, HO2 in R103', () => {
    expect(of('CH3O2')).toEqual({ groups: ['NO (1)', 'HO2 (1)'], more: 0 });
  });

  it('HO2: its self-reaction R010 names HO2 as partner', () => {
    expect(of('HO2')).toEqual({ groups: ['NO (1)', 'HO2 (1)', 'CH3O2 (1)'], more: 0 });
  });

  it('N2O5: M in R008 and H2O in H001 are in braces, so neither has a partner', () => {
    expect(of('N2O5')).toEqual({ groups: [' (2)'], more: 0 });
  });

  it('O: O2 and M in R003, as written', () => {
    expect(of('O')).toEqual({ groups: ['O2 + M (1)'], more: 0 });
  });
});
