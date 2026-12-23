import { describe, expect, it } from 'vitest';
import { classifyEndpoints } from '../src/core/classify';
import { buildMechanism } from '../src/core/mechanism';

// SRC is only lost, END only produced, MID both; OH appears on both sides of R2.
// H2O is fixed and only produced; EMISSION feeds SRC through an E reaction.
const SPC = '#DEFVAR\nSRC = IGNORE ;\nMID = IGNORE ;\nEND = IGNORE ;\nOH = IGNORE ;\n'
  + '#DEFFIX\nH2O = IGNORE ;\nEMISSION = IGNORE ;';
const EQN = '<R1> SRC + OH = MID : k;\n<R2> MID + OH = END + OH + H2O : k;\n<E1> EMISSION = SRC : k;';
const mechanism = buildMechanism(SPC, EQN);

function classify(kinds: string[]) {
  const { start, end } = classifyEndpoints(mechanism, new Set(kinds));
  return { start: [...start].sort(), end: [...end].sort() };
}

describe('classifyEndpoints', () => {
  it('finds start and end species and never counts fixed species', () => {
    expect(classify(['R'])).toEqual({ start: ['SRC'], end: ['END'] });
  });

  it('counts only active kinds', () => {
    expect(classify(['R', 'E'])).toEqual({ start: [], end: ['END'] });
  });

  it('throws on a kind that does not occur in the mechanism', () => {
    expect(() => classify(['R', 'X'])).toThrow('unknown reaction kinds: X (the mechanism has R, E)');
  });
});
