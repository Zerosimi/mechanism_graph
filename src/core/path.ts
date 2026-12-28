// Shortest routes from one species to another, along the edges reactant -> reaction -> product.
import type { MechanismGraph } from './graph';
import { adjacency, edgeCounts } from './neighbourhood';

export interface Routes {
  /** Reaction steps of every shortest route. */
  steps: number;
  /** Ids of the nodes on any shortest route. */
  nodes: Set<string>;
  /** Number of shortest routes. */
  count: number;
  /** The first `max` routes in edge order, each the node ids from start to target. */
  routes: string[][];
}

/**
 * All shortest routes from species `fromId` to species `toId`, or null if there is none. A node
 * is on a shortest route if its distance from the start plus its distance to the target is the
 * route length. Throws if the ids are the same, or not species nodes of the graph.
 */
export function shortestRoutes(graph: MechanismGraph, fromId: string, toId: string, max: number): Routes | null {
  const species = new Set(graph.species.map((node) => node.id));
  const unknown = [fromId, toId].filter((id) => !species.has(id));
  if (unknown.length > 0) throw new Error(`not a species node of the graph: ${unknown.join(', ')}`);
  if (fromId === toId) throw new Error('start and target are the same species');
  const down = adjacency(graph, 'down');
  const fromStart = edgeCounts(down, [fromId], Infinity);
  const length = fromStart.get(toId);
  if (length === undefined) return null;
  const toTarget = edgeCounts(adjacency(graph, 'up'), [toId], Infinity);
  const nodes = new Set([...fromStart].filter(([id, edges]) => edges + (toTarget.get(id) ?? Infinity) === length).map(([id]) => id));
  // One edge further along a shortest route; every such step ends at the target after `length` edges.
  const next = (id: string) => (down.get(id) ?? []).filter((to) => nodes.has(to) && fromStart.get(to) === (fromStart.get(id) ?? 0) + 1);
  return { steps: length / 2, nodes, count: countRoutes(nodes, fromStart, next, toId), routes: listRoutes([fromId], toId, next, max) };
}

/** Routes to each node, summed over the nodes one edge closer to the start. */
function countRoutes(nodes: Set<string>, fromStart: Map<string, number>, next: (id: string) => string[], toId: string): number {
  const counts = new Map<string, number>();
  const order = [...nodes].sort((a, b) => (fromStart.get(a) ?? 0) - (fromStart.get(b) ?? 0));
  counts.set(order[0], 1); // the start, the only node at distance 0
  for (const id of order) for (const to of next(id)) counts.set(to, (counts.get(to) ?? 0) + (counts.get(id) ?? 0));
  return counts.get(toId) ?? 0;
}

/** Depth-first, in edge order, until `max` routes are found. */
function listRoutes(route: string[], toId: string, next: (id: string) => string[], max: number, found: string[][] = []): string[][] {
  const last = route[route.length - 1];
  if (last === toId) found.push(route);
  else for (const to of next(last)) if (found.length < max) listRoutes([...route, to], toId, next, max, found);
  return found;
}
