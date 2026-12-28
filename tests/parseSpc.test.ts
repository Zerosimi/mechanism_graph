import { describe, expect, it } from 'vitest';
import { parseSpc } from '../src/core/parseSpc';

const SPC = `#include atoms

#DEFVAR
    NO2   = N + 2O ;
    O3S   = IGNORE; {tagged ozone}

#DEFFIX
    M     = IGNORE ;      {third body}
`;

describe('parseSpc', () => {
  it('reads species from both sections with their composition', () => {
    const species = parseSpc(SPC);
    expect([...species.values()]).toEqual([
      { name: 'NO2', fixed: false, composition: 'N + 2O' },
      { name: 'O3S', fixed: false, composition: 'IGNORE' },
      { name: 'M', fixed: true, composition: 'IGNORE' },
    ]);
  });

  it('throws on a definition before any section', () => {
    expect(() => parseSpc('NO2 = N + 2O ;')).toThrow(/line 1: species defined before #DEFVAR or #DEFFIX/);
  });

  it('throws on a species defined twice', () => {
    expect(() => parseSpc('#DEFVAR\nNO = N + O ;\nNO = N + O ;')).toThrow(/line 3: species 'NO' is defined twice/);
  });

  it('throws on a malformed definition', () => {
    expect(() => parseSpc('#DEFVAR\nNO = N + O')).toThrow(/line 2: expected 'NAME = composition ;'/);
  });

  it('accepts directives in any case', () => {
    expect([...parseSpc('#INCLUDE atoms\n#DefVar\nNO = N + O ;\n#deffix\nM = IGNORE ;').values()].map((s) => [s.name, s.fixed])).toEqual([['NO', false], ['M', true]]);
  });

  it('throws on an unsupported directive, and suggests #DEFVAR for the old #DEFRAD', () => {
    expect(() => parseSpc('#DEFVAR\n#LUMP\nNO = N + O ;')).toThrow(/^line 2: unsupported directive '#LUMP'$/);
    expect(() => parseSpc('#DEFRAD\nNO = N + O ;')).toThrow("line 1: unsupported directive '#DEFRAD' (an old KPP section; did you mean #DEFVAR?)");
  });
});
