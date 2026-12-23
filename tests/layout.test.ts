// Layout checks with ELK running in-process. Text width is a fixed 7 px per character.
import ELK from 'elkjs/lib/elk.bundled.js';
import { describe, expect, it } from 'vitest';
import eqnText from '../mechanisms/moguntia.eqn?raw';
import spcText from '../mechanisms/moguntia.spc?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../src/core/defaults';
import { buildGraph, type MechanismGraph, type SpeciesNode } from '../src/core/graph';
import { layoutGraph, type Box, type GraphLayout, type Point } from '../src/core/layout';
import { buildMechanism } from '../src/core/mechanism';
import type { Mechanism } from '../src/core/types';

const elk = new ELK();
const measure = (text: string) => 7 * text.length;

function graphOf(mechanism: Mechanism, kinds: string[], hidden: Iterable<string>): MechanismGraph {
  return buildGraph(mechanism, { activeKinds: new Set(kinds), hidden: new Set(hidden) });
}

/** True if p lies on the border of b, within tol px. */
function onBorder(p: Point, b: Box, tol = 1): boolean {
  const near = (a: number, c: number) => Math.abs(a - c) <= tol;
  const inside = p.x >= b.x - tol && p.x <= b.x + b.width + tol && p.y >= b.y - tol && p.y <= b.y + b.height + tol;
  return inside && (near(p.x, b.x) || near(p.x, b.x + b.width) || near(p.y, b.y) || near(p.y, b.y + b.height));
}

function overlaps(a: Box, b: Box): boolean {
  return a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
}

function box(layout: GraphLayout, id: string): Box {
  const found = layout.nodes.get(id);
  if (!found) throw new Error(`no box for ${id}`);
  return found;
}

describe('layoutGraph on a fixture', async () => {
  const mechanism = buildMechanism(
    '#DEFVAR\nA = IGNORE ;\nB = IGNORE ;\nC = IGNORE ;\nOH = IGNORE ;',
    '<R1> A + OH = B : k;\n<R2> B = C : k;\n<J1> A + hv = C : k;',
  );
  const graph = graphOf(mechanism, ['R', 'J'], ['OH']);
  const layout = await layoutGraph(elk, graph, measure);

  it('gives every node a box of its measured size', () => {
    expect(box(layout, 's:A')).toMatchObject({ width: 7 + 16, height: 22 });
    expect(box(layout, 'r:R1')).toMatchObject({ width: 7 * 'OH →'.length + 12, height: 14 });
    expect(box(layout, 'r:R2')).toMatchObject({ width: 8, height: 8 });
    expect(box(layout, 'r:J1')).toMatchObject({ width: 7 * 'hv →'.length + 12, height: 14 });
  });

  it('routes every edge from the source border to the target border', () => {
    for (const edge of graph.edges) {
      const points = layout.edges.get(edge.id) ?? [];
      expect(points.length).toBeGreaterThanOrEqual(2);
      expect(onBorder(points[0], box(layout, edge.source)), `${edge.id} start`).toBe(true);
      expect(onBorder(points[points.length - 1], box(layout, edge.target)), `${edge.id} end`).toBe(true);
    }
  });
});

describe('layoutGraph on moguntia', () => {
  const mechanism = buildMechanism(spcText, eqnText);
  const fixed = [...mechanism.species.values()].filter((s) => s.fixed).map((s) => s.name);

  async function timedLayout(name: string, graph: MechanismGraph): Promise<GraphLayout> {
    const started = performance.now();
    const layout = await layoutGraph(elk, graph, measure);
    const seconds = ((performance.now() - started) / 1000).toFixed(2);
    console.info(`layout, ${name}: ${seconds} s, ${Math.round(layout.width)} x ${Math.round(layout.height)} px`);
    return layout;
  }

  function checkPlacement(graph: MechanismGraph, layout: GraphLayout): void {
    const boxes = (nodes: SpeciesNode[]) => nodes.map((node) => box(layout, node.id));
    const start = new Set(graph.species.filter((n) => n.role === 'start').map((n) => n.id));
    const end = new Set(graph.species.filter((n) => n.role === 'end').map((n) => n.id));
    const all = [...layout.nodes.entries()];
    const lowestStart = Math.max(...boxes(graph.species.filter((n) => start.has(n.id))).map((b) => b.y + b.height));
    const highestEnd = Math.min(...boxes(graph.species.filter((n) => end.has(n.id))).map((b) => b.y));
    const others = (skip: Set<string>) => all.filter(([id]) => !skip.has(id)).map(([, b]) => b);
    expect(start.size).toBeGreaterThan(0);
    expect(end.size).toBeGreaterThan(0);
    expect(lowestStart).toBeLessThan(Math.min(...others(start).map((b) => b.y)));
    expect(highestEnd).toBeGreaterThan(Math.max(...others(end).map((b) => b.y + b.height)));
    const overlapping = all.flatMap(([a, ba], i) => all.slice(i + 1).filter(([, bb]) => overlaps(ba, bb)).map(([b]) => `${a}/${b}`));
    expect(overlapping).toEqual([]);
  }

  it('default view: start species on top, end species at the bottom, no overlaps, compact, reproducible', async () => {
    const graph = graphOf(mechanism, DEFAULT_ACTIVE_KINDS, defaultHidden(mechanism));
    const layout = await timedLayout('default view', graph);
    checkPlacement(graph, layout);
    // Fitted into a 1600 x 1000 px window, a 4000 px drawing still shows nodes ~5 px tall.
    expect(Math.max(layout.width, layout.height)).toBeLessThanOrEqual(4000);
    const again = await layoutGraph(elk, graph, measure);
    expect([...again.nodes]).toEqual([...layout.nodes]);
    expect([...again.edges]).toEqual([...layout.edges]);
  }, 60_000);

  it('J+R+H with only #DEFFIX hidden: start species on top, end species at the bottom, no overlaps', async () => {
    const graph = graphOf(mechanism, DEFAULT_ACTIVE_KINDS, fixed);
    checkPlacement(graph, await timedLayout('J+R+H, #DEFFIX hidden', graph));
  }, 60_000);

  it('largest view (all kinds, only #DEFFIX hidden) finishes', async () => {
    const graph = graphOf(mechanism, ['J', 'R', 'H', 'D', 'E', 'TI', 'TO'], fixed);
    const layout = await timedLayout('all kinds, #DEFFIX hidden', graph);
    expect(layout.nodes.size).toBe(95 + 613);
  }, 120_000);
});
