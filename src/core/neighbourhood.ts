// Neighbourhoods and flow depth, following the edge directions of the drawn graph.
// One reaction step is species -> reaction -> species, i.e. two edges.
import type { MechanismGraph } from './graph';

export type Direction = 'down' | 'up' | 'both';

/**
 * Ids of the nodes within `depth` reaction steps of the start nodes, start nodes included.
 * 'both' is the union of the downstream and upstream sets, not an undirected search.
 * Pass Infinity for no limit.
 */
export function neighbourhood(graph: MechanismGraph, startIds: string[], direction: Direction, depth: number): Set<string> {
  if (!(depth >= 0)) throw new Error(`depth must be 0 or more, got ${depth}`);
  const known = new Set([...graph.species, ...graph.reactions].map((node) => node.id));
  const unknown = startIds.filter((id) => !known.has(id));
  if (unknown.length > 0) throw new Error(`not in the graph: ${unknown.join(', ')}`);
  if (direction === 'both') {
    return new Set([...neighbourhood(graph, startIds, 'down', depth), ...neighbourhood(graph, startIds, 'up', depth)]);
  }
  return new Set(edgeCounts(adjacency(graph, direction), startIds, 2 * depth).keys());
}

/**
 * Downstream distance in reaction steps from the nearest start species: species get whole
 * steps, reactions half steps. Nodes that no start species reaches are absent.
 */
export function flowDepth(graph: MechanismGraph): Map<string, number> {
  const starts = graph.species.filter((node) => node.role === 'start').map((node) => node.id);
  const counts = edgeCounts(adjacency(graph, 'down'), starts, Infinity);
  return new Map([...counts].map(([id, edges]) => [id, edges / 2]));
}

/** Node id -> ids one edge further, along the edges ('down') or against them ('up'), in edge order. */
export function adjacency(graph: MechanismGraph, direction: 'down' | 'up'): Map<string, string[]> {
  const next = new Map<string, string[]>();
  for (const edge of graph.edges) {
    const [from, to] = direction === 'down' ? [edge.source, edge.target] : [edge.target, edge.source];
    const list = next.get(from) ?? [];
    list.push(to);
    next.set(from, list);
  }
  return next;
}

/** Breadth-first search: node id -> number of edges from the nearest start node, up to maxEdges. */
export function edgeCounts(next: Map<string, string[]>, startIds: string[], maxEdges: number): Map<string, number> {
  const counts = new Map(startIds.map((id) => [id, 0]));
  let frontier = [...startIds];
  for (let edges = 1; frontier.length > 0 && edges <= maxEdges; edges++) {
    const reached: string[] = [];
    for (const id of frontier) {
      for (const to of next.get(id) ?? []) {
        if (counts.has(to)) continue;
        counts.set(to, edges);
        reached.push(to);
      }
    }
    frontier = reached;
  }
  return counts;
}
