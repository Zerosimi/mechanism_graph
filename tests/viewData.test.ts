// Conversion of the drawn graph into 3d-force-graph data. The moguntia counts are those of
// tests/neighbourhood.test.ts (89 species, 262 reactions, 734 edges; 197 copies for 4 hubs).
import { describe, expect, it } from 'vitest';
import dictionaryText from '../mechanisms/moguntia.desc.csv?raw';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { flowDepth } from '../src/core/neighbourhood';
import { parseSpeciesDictionary } from '../src/core/speciesDictionary';
import { splitHubs } from '../src/core/split';
import { toViewData, type ViewNode } from '../src/view/viewData';

const mechanism = buildMechanism(spcText, eqnText);
const base = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });
const depth = flowDepth(base);
const dictionary = parseSpeciesDictionary(dictionaryText, new Set(mechanism.species.keys()));
const HUBS = new Set(['HCHO', 'CH3O2', 'CO', 'C2O3']);
const position = (node: ViewNode | undefined) => node && [node.x, node.y, node.z];

describe('toViewData on moguntia', () => {
  const { nodes, links } = toViewData(base, new Map(), depth, dictionary, []);

  it('has one node per species and reaction, and one link per edge', () => {
    expect(nodes.length).toBe(89 + 262);
    expect(links.length).toBe(734);
  });

  it('calls species → reaction links loss and reaction → species links production', () => {
    const loss = links.filter((link) => link.kind === 'loss');
    const production = links.filter((link) => link.kind === 'production');
    expect(loss.every((link) => String(link.source).startsWith('s:') && String(link.target).startsWith('r:'))).toBe(true);
    expect(production.every((link) => String(link.source).startsWith('r:') && String(link.target).startsWith('s:'))).toBe(true);
    expect(loss.length + production.length).toBe(734);
    // A start species is only lost, an end species only produced.
    const kinds = (id: string) => new Set(links.filter((link) => link.source === id || link.target === id).map((link) => link.kind));
    expect(kinds('s:ISOP')).toEqual(new Set(['loss']));
    expect(kinds('s:H2SO4')).toEqual(new Set(['production']));
  });

  it('gives copies of split hubs no flow depth, and keeps it on the other nodes', () => {
    const drawn = splitHubs(base, HUBS);
    const split = toViewData(drawn, drawn.copyOf, depth, dictionary, []).nodes;
    const copies = split.filter((node) => node.kind === 'copy');
    expect(split.length).toBe(282 + 262);
    expect(copies.length).toBe(197);
    expect(copies.every((node) => node.flowDepth === undefined)).toBe(true);
    expect(split.find((node) => node.id === 's:ISOP')?.flowDepth).toBe(0);
  });

  const placed = nodes.map((node, i) => ({ ...node, x: i, y: 2 * i, z: 3 * i }));
  const old = new Map(placed.map((node) => [node.id, node]));

  it('keeps positions across a rebuild and starts a new copy at its reaction', () => {
    const drawn = splitHubs(base, HUBS);
    const rebuilt = new Map(toViewData(drawn, drawn.copyOf, depth, dictionary, placed).nodes.map((node) => [node.id, node]));
    expect(position(rebuilt.get('s:ISOP'))).toEqual(position(old.get('s:ISOP')));
    const copy = [...drawn.copyOf.keys()].find((id) => id.startsWith('s:HCHO@'));
    expect(copy).toBeDefined();
    expect(position(rebuilt.get(copy as string))).toEqual(position(old.get((copy as string).split('@')[1])));
  });

  it('starts a new reaction at its species, and a node without a drawn neighbour nowhere', () => {
    // Switch D on and show O3. <D002> HNO3 = DEPOSITION is new, HNO3 was drawn before.
    // <D001> O3 = DEPOSITION is new, and so is O3, its only drawn neighbour.
    const hidden = new Set([...defaultHidden(mechanism)].filter((name) => name !== 'O3'));
    const wider = buildGraph(mechanism, { activeKinds: new Set([...DEFAULT_ACTIVE_KINDS, 'D']), hidden });
    const rebuilt = new Map(toViewData(wider, new Map(), flowDepth(wider), dictionary, placed).nodes.map((node) => [node.id, node]));
    expect([old.has('r:D002'), old.has('s:HNO3'), old.has('r:D001'), old.has('s:O3')]).toEqual([false, true, false, false]);
    expect(position(rebuilt.get('r:D002'))).toEqual(position(old.get('s:HNO3')));
    expect(position(rebuilt.get('r:D001'))).toEqual([undefined, undefined, undefined]);
  });
});

describe('tooltips', () => {
  const graph = buildGraph(
    buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;', '<R1> A = B : k;'),
    { activeKinds: new Set(['R']), hidden: new Set() },
  );
  const info = new Map([['A', { formula: 'C5H8', commonName: 'a <b> & c', chemicalClass: 'VOC', origin: '', lumped: null, families: [], smiles: '', notes: '' }]]);
  const nodes = toViewData(graph, new Map(), new Map(), info, []).nodes;

  it('shows the dictionary entry with subscript digits, escaping HTML', () => {
    expect(nodes.find((node) => node.id === 's:A')?.tooltip).toBe('<b>A</b> · C₅H₈<br>a &lt;b&gt; &amp; c<br><i>VOC</i><br>start species');
  });

  it('says when a species has no dictionary entry', () => {
    expect(nodes.find((node) => node.id === 's:B')?.tooltip).toBe('<b>B</b><br>no entry in the species dictionary<br>end species');
  });
});
