import { describe, expect, it } from 'vitest';
import { buildMechanism, reactionKinds } from '../src/core/mechanism';

const SPC = '#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\n#DEFFIX\nM = IGNORE ;';

describe('buildMechanism', () => {
  it('combines species and reactions', () => {
    const mechanism = buildMechanism(SPC, '<R1> A + M = B : k;');
    expect([...mechanism.species.keys()]).toEqual(['A', 'B', 'M']);
    expect(mechanism.reactions.map((r) => r.tag)).toEqual(['R1']);
  });

  it('throws on a species missing from the .spc and names it, the tag and the line', () => {
    expect(() => buildMechanism(SPC, '#EQUATIONS\n<R1> A = C : k;')).toThrow(
      ".eqn: line 2: species 'C' in <R1> is not declared in the .spc file (declare it there; a placeholder such as a sink goes under #DEFFIX)",
    );
  });

  it('adds the file name to parser errors', () => {
    expect(() => buildMechanism('A = IGNORE ;', '')).toThrow(/^\.spc: line 1:/);
    expect(() => buildMechanism(SPC, '<R1> A = B : k')).toThrow(/^\.eqn: line 1:/);
  });
});

describe('reactionKinds', () => {
  it('lists kinds in order of first appearance, with their count and first reaction', () => {
    const mechanism = buildMechanism(SPC, '<R1> A = B : k;\n<J1> A + hv = B : j;\n<R2> B = A : k;\n<TI1> M = A : k;');
    expect(reactionKinds(mechanism).map(({ kind, count, first }) => [kind, count, first.tag])).toEqual([
      ['R', 2, 'R1'], ['J', 1, 'J1'], ['TI', 1, 'TI1'],
    ]);
  });
});
