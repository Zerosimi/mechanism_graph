// The moguntia numbers were counted independently with Python's csv module.
import { describe, expect, it } from 'vitest';
import dictionaryText from '../mechanisms/species_dictionary.csv?raw';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { parseCsv, parseSpeciesDictionary } from '../src/core/speciesDictionary';

const HEADER = 'mechanism_name,formula,common_name,category,notes';
const DECLARED = new Set(['ISOP', 'MVK']);

describe('parseCsv', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks, and \\r\\n line ends', () => {
    expect(parseCsv('a,"b, c","say ""hi""",\r\n\r\nd,"x\ny",e,f\r\n')).toEqual([['a', 'b, c', 'say "hi"', ''], ['d', 'x\ny', 'e', 'f']]);
  });

  it('throws on an unclosed quote', () => {
    expect(() => parseCsv('a,"b\n')).toThrow('a quoted field is not closed');
  });
});

describe('parseSpeciesDictionary', () => {
  it('maps names to formula, common name and category, ignoring other columns', () => {
    const map = parseSpeciesDictionary(`${HEADER}\nISOP,C5H8,isoprene,"VOC (biogenic)",emitted\nMVK,,methyl vinyl ketone,VOC,\n`, DECLARED);
    expect([...map]).toEqual([
      ['ISOP', { formula: 'C5H8', commonName: 'isoprene', category: 'VOC (biogenic)' }],
      ['MVK', { formula: '', commonName: 'methyl vinyl ketone', category: 'VOC' }],
    ]);
  });

  it('throws on a missing column, a ragged row, a repeated or empty name, and an undeclared species', () => {
    expect(() => parseSpeciesDictionary('mechanism_name,formula,category\nISOP,C5H8,VOC', DECLARED)).toThrow("no column 'common_name'");
    expect(() => parseSpeciesDictionary(`${HEADER}\nISOP,C5H8,isoprene,VOC`, DECLARED)).toThrow('row 2: 4 fields, the header has 5');
    expect(() => parseSpeciesDictionary(`${HEADER}\nISOP,C5H8,a,b,\nISOP,C5H8,a,b,`, DECLARED)).toThrow('row 3: ISOP appears twice');
    expect(() => parseSpeciesDictionary(`${HEADER}\n ,C5H8,a,b,`, DECLARED)).toThrow('row 2: empty mechanism_name');
    expect(() => parseSpeciesDictionary(`${HEADER}\nXX,C,a,b,`, DECLARED)).toThrow('row 2: XX is not a species of the mechanism');
  });
});

describe('moguntia species dictionary', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const map = parseSpeciesDictionary(dictionaryText, new Set(mechanism.species.keys()));

  it('has 96 entries, 4 of them without a formula', () => {
    expect(map.size).toBe(96);
    expect([...map].filter(([, info]) => info.formula === '').map(([name]) => name).sort()).toEqual(['MACRNO3', 'MVKNO3', 'PB210', 'RN222']);
    expect(map.get('C2O3')).toEqual({ formula: 'C2H3O3', commonName: 'acetylperoxy radical (CH3C(O)O2)', category: 'acyl peroxy radical' });
    expect(map.get('TERP')).toEqual({ formula: 'C10H16', commonName: 'monoterpenes (lumped surrogate)', category: 'VOC (biogenic, lumped surrogate)' });
  });

  it('describes every species of the default view', () => {
    const graph = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });
    expect(graph.species.filter((node) => !map.has(node.name)).map((node) => node.name)).toEqual([]);
  });
});
