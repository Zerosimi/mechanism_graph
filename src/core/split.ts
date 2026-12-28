// Hub splitting: a hub species is drawn as one small copy at each of its reactions
// instead of one central node, as metabolic maps do with ATP or NADH.
import { makeEdge, type MechanismGraph, type SpeciesNode } from './graph';

export interface SplitGraph extends MechanismGraph {
  /** Copy id -> id of the hub it stands for. */
  copyOf: Map<string, string>;
}

/**
 * Replace each hub by one copy per reaction it takes part in (a hub on both sides of a
 * reaction gets one copy with both edges). Copies keep the hub's name and role, and
 * their ids are `<hub id>@<reaction id>`. Throws if a hub is not a species node of the graph.
 */
export function splitHubs(graph: MechanismGraph, hubs: Set<string>): SplitGraph {
  const hubNodes = new Map(graph.species.filter((node) => hubs.has(node.name)).map((node) => [node.id, node]));
  const names = new Set(graph.species.map((node) => node.name));
  const missing = [...hubs].filter((name) => !names.has(name));
  if (missing.length > 0) throw new Error(`cannot split ${missing.join(', ')}: not a species node in this view`);
  const copyOf = new Map<string, string>();
  const copies: SpeciesNode[] = [];
  const copyAt = (hubId: string, reactionId: string): string => {
    const id = `${hubId}@${reactionId}`;
    const hub = hubNodes.get(hubId);
    if (hub && !copyOf.has(id)) {
      copyOf.set(id, hubId);
      copies.push({ ...hub, id });
    }
    return id;
  };
  const edges = graph.edges.map((edge) => {
    if (hubNodes.has(edge.source)) return makeEdge(copyAt(edge.source, edge.target), edge.target);
    if (hubNodes.has(edge.target)) return makeEdge(edge.source, copyAt(edge.target, edge.source));
    return edge;
  });
  const species = [...graph.species.filter((node) => !hubNodes.has(node.id)), ...copies];
  return { ...graph, species, edges, copyOf };
}

/**
 * The ids of a split graph that stand for the given ids of its unsplit graph. A node that was
 * not split keeps its id; a copy is in if both its hub and its reaction are.
 */
export function onSplitGraph(ids: Set<string>, split: SplitGraph): Set<string> {
  const result = new Set<string>();
  for (const { id } of [...split.species, ...split.reactions]) {
    const hub = split.copyOf.get(id);
    if (hub ? ids.has(hub) && ids.has(id.slice(hub.length + 1)) : ids.has(id)) result.add(id);
  }
  return result;
}

/**
 * Hubs worth splitting: the names of the `count` species that take part in the most drawn
 * reactions (a species on both sides of a reaction counts once). Equal counts go by name.
 */
export function suggestHubs(graph: MechanismGraph, count: number): string[] {
  if (!Number.isInteger(count) || count < 0) throw new Error(`count must be a whole number of 0 or more, got ${count}`);
  const reactions = new Map(graph.species.map((node) => [node.id, new Set<string>()]));
  for (const edge of graph.edges) {
    reactions.get(edge.source)?.add(edge.target); // species -> reaction
    reactions.get(edge.target)?.add(edge.source); // reaction -> species
  }
  return graph.species
    .map((node) => ({ name: node.name, reactions: reactions.get(node.id)?.size ?? 0 }))
    .sort((a, b) => b.reactions - a.reactions || (a.name < b.name ? -1 : 1))
    .slice(0, count)
    .map((entry) => entry.name);
}
