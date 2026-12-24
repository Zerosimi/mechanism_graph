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
  const missing = [...hubs].filter((name) => ![...hubNodes.values()].some((node) => node.name === name));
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
