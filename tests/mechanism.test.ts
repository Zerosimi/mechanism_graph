import { describe, expect, it } from 'vitest';
import { buildMechanism } from '../src/core/mechanism';

const SPC = '#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\n#DEFFIX\nM = IGNORE ;';

describe('buildMechanism', () => {
  it('combines species and reactions', () => {
    const mechanism = buildMechanism(SPC, '<R1> A + M = B : k;');
    expect([...mechanism.species.keys()]).toEqual(['A', 'B', 'M']);
    expect(mechanism.reactions.map((r) => r.tag)).toEqual(['R1']);
  });

  it('throws on a species missing from the .spc and names it, the tag and the line', () => {
    expect(() => buildMechanism(SPC, '#EQUATIONS\n<R1> A = C : k;')).toThrow(
      ".eqn: line 2: species 'C' in <R1> is not declared in the .spc file",
    );
  });

  it('adds the file name to parser errors', () => {
    expect(() => buildMechanism('A = IGNORE ;', '')).toThrow(/^\.spc: line 1:/);
    expect(() => buildMechanism(SPC, 'A = B : k;')).toThrow(/^\.eqn: line 1:/);
  });
});
