// The moguntia numbers were counted independently with Python's csv module.
import { describe, expect, it } from 'vitest';
import dictionaryText from '../mechanisms/moguntia.desc.csv?raw';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { parseCsv, parseSpeciesDictionary } from '../src/core/speciesDictionary';

const HEADER = 'mechanism_name,common_name,formula,class,origin,lumped,families,smiles,notes';
const DECLARED = new Set(['ISOP', 'MVK']);
const EMPTY = { formula: '', commonName: '', chemicalClass: '', origin: '', lumped: null, families: [], smiles: '', notes: '' };

describe('parseCsv', () => {
  it('reads quoted fields with commas, doubled quotes and line breaks, and \\r\\n line ends', () => {
    expect(parseCsv('a,"b, c","say ""hi""",\r\n\r\nd,"x\ny",e,f\r\n')).toEqual([['a', 'b, c', 'say "hi"', ''], ['d', 'x\ny', 'e', 'f']]);
  });

  it('throws on an unclosed quote', () => {
    expect(() => parseCsv('a,"b\n')).toThrow('a quoted field is not closed');
  });
});

describe('parseSpeciesDictionary', () => {
  it('reads every column: lumped as yes, no or empty, families split at semicolons', () => {
    const map = parseSpeciesDictionary(`${HEADER}\nISOP,isoprene,C5H8,alkene,biogenic,no,"a; b;",CC(=C)C=C,"emitted, mostly"\nMVK,,,,,yes,,,\n`, DECLARED);
    expect([...map]).toEqual([
      ['ISOP', { formula: 'C5H8', commonName: 'isoprene', chemicalClass: 'alkene', origin: 'biogenic', lumped: false, families: ['a', 'b'], smiles: 'CC(=C)C=C', notes: 'emitted, mostly' }],
      ['MVK', { ...EMPTY, lumped: true }],
    ]);
  });

  it('needs only mechanism_name, in any column order', () => {
    expect([...parseSpeciesDictionary('notes,mechanism_name\nhello,ISOP\n', DECLARED)]).toEqual([['ISOP', { ...EMPTY, notes: 'hello' }]]);
  });

  it('throws on a missing name column, an unknown column, a ragged row, a repeated or empty name, an undeclared species, a bad lumped value, and an unreadable formula or SMILES', () => {
    expect(() => parseSpeciesDictionary('formula\nC5H8', DECLARED)).toThrow("no column 'mechanism_name'");
    expect(() => parseSpeciesDictionary('mechanism_name,category\nISOP,VOC', DECLARED)).toThrow("unknown column 'category'; known are mechanism_name, common_name, formula");
    expect(() => parseSpeciesDictionary(`${HEADER}\nISOP,isoprene`, DECLARED)).toThrow('row 2: 2 fields, the header has 9');
    expect(() => parseSpeciesDictionary('mechanism_name\nISOP\nISOP', DECLARED)).toThrow('row 3: ISOP appears twice');
    expect(() => parseSpeciesDictionary('mechanism_name,notes\n ,x', DECLARED)).toThrow('row 2: empty mechanism_name');
    expect(() => parseSpeciesDictionary('mechanism_name\nXX', DECLARED)).toThrow('row 2: XX is not a species of the mechanism');
    expect(() => parseSpeciesDictionary('mechanism_name,lumped\nISOP,Yes', DECLARED)).toThrow("row 2: lumped is 'Yes', expected yes, no or empty");
    expect(() => parseSpeciesDictionary('mechanism_name,formula\nISOP,c5h8', DECLARED)).toThrow("row 2: formula 'c5h8': cannot read it");
    expect(() => parseSpeciesDictionary('mechanism_name,smiles\nISOP,CC(=C', DECLARED)).toThrow("row 2: SMILES 'CC(=C': unclosed branch or ring");
  });
});

describe('moguntia species dictionary', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const map = parseSpeciesDictionary(dictionaryText, new Set(mechanism.species.keys()));

  it('has 96 entries, 4 of them without a formula, all saying whether they are lumped', () => {
    expect(map.size).toBe(96);
    expect([...map].filter(([, info]) => info.formula === '').map(([name]) => name).sort()).toEqual(['MACRNO3', 'MVKNO3', 'PB210', 'RN222']);
    expect([...map].filter(([, info]) => info.lumped === null)).toEqual([]);
    expect(map.get('PRV')).toEqual({
      formula: 'C3H4O3', commonName: 'pyruvic acid', chemicalClass: 'carboxylic acid', origin: 'secondary', lumped: false, families: [], smiles: 'CC(=O)C(=O)O',
      notes: 'From MVK and terpene ozonolysis; photolysis gives mainly CH3CHO and CO2',
    });
    expect(map.get('NO2')?.families).toEqual(['NOx', 'NOy', 'Ox']);
  });

  it('uses a short list of classes', () => {
    expect(new Set([...map.values()].map((info) => info.chemicalClass))).toEqual(new Set([
      'inorganic', 'organosulfur', 'radionuclide', 'alkane', 'alkene', 'alkyne', 'aromatic', 'terpene', 'carbonyl', 'alcohol', 'carboxylic acid',
      'peroxy acid', 'epoxide', 'low-volatility organic', 'peroxy radical', 'acyl peroxy radical', 'hydroperoxide', 'organic nitrate', 'peroxy nitrate',
    ]));
  });

  it('describes every species of the default view', () => {
    const graph = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });
    expect(graph.species.filter((node) => !map.has(node.name)).map((node) => node.name)).toEqual([]);
  });
});
