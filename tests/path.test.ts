// Shortest routes between two species, and how they light a graph with split hubs. Expected
// values were worked out by hand from the fixture and from mechanisms/example.eqn.
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/example.eqn?raw';
import spcText from '../mechanisms/example.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph } from '../src/core/graph';
import { buildMechanism } from '../src/core/mechanism';
import { shortestRoutes } from '../src/core/path';
import { onSplitGraph, splitHubs } from '../src/core/split';

// The fixture of tests/neighbourhood.test.ts: A -> R1 -> H + B;  H + B -> R2 -> C;  H -> R3 -> D;  C -> R4 -> E.
const fixture = buildGraph(
  buildMechanism('#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nH = IGNORE ;\nC = IGNORE ;\nD = IGNORE ;\nE = IGNORE ;',
    '<R1> A = H + B : k;\n<R2> H + B = C : k;\n<R3> H = D : k;\n<R4> C = E : k;'),
  { activeKinds: new Set(['R']), hidden: new Set() },
);
const sorted = (ids: Set<string>) => [...ids].sort();

describe('shortestRoutes on the fixture', () => {
  it('finds every shortest route, in edge order', () => {
    const routes = shortestRoutes(fixture, 's:A', 's:C', 5);
    expect(routes?.steps).toBe(2);
    expect(routes?.count).toBe(2);
    expect(routes?.routes).toEqual([['s:A', 'r:R1', 's:H', 'r:R2', 's:C'], ['s:A', 'r:R1', 's:B', 'r:R2', 's:C']]);
    expect(sorted(routes?.nodes ?? new Set())).toEqual(['r:R1', 'r:R2', 's:A', 's:B', 's:C', 's:H']);
  });

  it('counts routes through a later step, and leaves out side branches', () => {
    const routes = shortestRoutes(fixture, 's:A', 's:E', 5);
    expect([routes?.steps, routes?.count]).toEqual([3, 2]);
    expect(routes?.nodes.has('s:D')).toBe(false);
    expect(shortestRoutes(fixture, 's:A', 's:D', 5)?.routes).toEqual([['s:A', 'r:R1', 's:H', 'r:R3', 's:D']]);
  });

  it('lists at most max routes, but counts them all', () => {
    const routes = shortestRoutes(fixture, 's:A', 's:C', 1);
    expect([routes?.routes.length, routes?.count]).toEqual([1, 2]);
  });

  it('follows the reaction direction only', () => {
    expect(shortestRoutes(fixture, 's:D', 's:A', 5)).toBeNull();
  });

  it('follows a cycle no more than needed', () => {
    const cycle = buildGraph(
      buildMechanism('#DEFVAR\nX = IGNORE ;\nY = IGNORE ;\nZ = IGNORE ;', '<R1> X = Y : k;\n<R2> Y = X : k;\n<R3> Y = Z : k;'),
      { activeKinds: new Set(['R']), hidden: new Set() },
    );
    expect(shortestRoutes(cycle, 's:X', 's:Z', 5)?.routes).toEqual([['s:X', 'r:R1', 's:Y', 'r:R3', 's:Z']]);
  });

  it('throws on the same species twice, a reaction, or an id not in the graph', () => {
    expect(() => shortestRoutes(fixture, 's:A', 's:A', 5)).toThrow('start and target are the same species');
    expect(() => shortestRoutes(fixture, 's:A', 'r:R1', 5)).toThrow('not a species node of the graph: r:R1');
    expect(() => shortestRoutes(fixture, 's:XX', 's:A', 5)).toThrow('not a species node of the graph: s:XX');
  });
});

describe('shortestRoutes on the example mechanism, default kinds and hidden list', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const base = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });

  it('CH4 -> HCHO: 2 steps through CH3O2; the 3-step route through CH3OOH is not lit', () => {
    const routes = shortestRoutes(base, 's:CH4', 's:HCHO', 5);
    expect([routes?.steps, routes?.count]).toEqual([2, 1]);
    expect(routes?.routes).toEqual([['s:CH4', 'r:R101', 's:CH3O2', 'r:R102', 's:HCHO']]);
    expect(routes?.nodes.has('s:CH3OOH')).toBe(false);
  });

  it('CH4 -> CO: 3 steps, through the three losses of HCHO', () => {
    const routes = shortestRoutes(base, 's:CH4', 's:CO', 5);
    expect([routes?.steps, routes?.count]).toEqual([3, 3]);
    expect(routes?.routes.map((route) => route[5])).toEqual(['r:J004a', 'r:J004b', 'r:R105']);
  });

  it('CO -> CH4 and CH4 -> H2SO4: no route', () => {
    expect(shortestRoutes(base, 's:CO', 's:CH4', 5)).toBeNull();
    expect(shortestRoutes(base, 's:CH4', 's:H2SO4', 5)).toBeNull();
    expect(shortestRoutes(base, 's:H2SO4', 's:CH4', 5)).toBeNull();
  });

  it('lights the copies of split hubs that sit on a route, and only those', () => {
    const drawn = splitHubs(base, new Set(['CH3O2', 'HCHO', 'CO', 'CH3CO3']));
    const routes = shortestRoutes(base, 's:CH4', 's:CO', 5);
    expect(sorted(onSplitGraph(routes?.nodes ?? new Set(), drawn))).toEqual([
      'r:J004a', 'r:J004b', 'r:R101', 'r:R102', 'r:R105',
      's:CH3O2@r:R101', 's:CH3O2@r:R102', 's:CH4',
      's:CO@r:J004a', 's:CO@r:J004b', 's:CO@r:R105',
      's:HCHO@r:J004a', 's:HCHO@r:J004b', 's:HCHO@r:R102', 's:HCHO@r:R105',
    ]);
  });

  it('leaves the ids of an unsplit graph as they are', () => {
    const routes = shortestRoutes(base, 's:CH4', 's:CO', 5);
    const unsplit = { ...base, copyOf: new Map<string, string>() };
    expect(sorted(onSplitGraph(routes?.nodes ?? new Set(), unsplit))).toEqual(sorted(routes?.nodes ?? new Set()));
  });
});
