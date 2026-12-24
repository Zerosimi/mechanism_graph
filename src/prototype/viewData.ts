// Converts the drawn graph into the node and link objects of 3d-force-graph.
import { reactionLabel, type MechanismGraph, type SpeciesRole } from '../core/graph';

export interface ViewNode {
  id: string;
  /** A copy is one of the per-reaction copies of a split hub. */
  kind: 'species' | 'copy' | 'reaction';
  /** Species name, or reaction tag. */
  name: string;
  role: SpeciesRole | 'reaction';
  /** Text on the node: the species name, or the hidden species of a reaction ("OH →"). */
  label: string;
  /** Hover text (HTML). */
  tooltip: string;
  /** Reaction steps below the nearest start species; undefined: no flow pull. */
  flowDepth?: number;
  // Position and velocity, set by the force simulation.
  x?: number;
  y?: number;
  z?: number;
  vx?: number;
  vy?: number;
  vz?: number;
}

export interface ViewLink {
  id: string;
  source: string | ViewNode;
  target: string | ViewNode;
}

/**
 * Nodes keep the position of the node with the same id in `previous`, so the picture stays
 * stable when settings change. A new hub copy starts at its reaction's old position.
 */
export function toViewData(graph: MechanismGraph, copyOf: Map<string, string>, depth: Map<string, number>, previous: ViewNode[]) {
  const old = new Map(previous.map((node) => [node.id, node]));
  const species: ViewNode[] = graph.species.map((node) => {
    const copy = copyOf.has(node.id);
    return {
      id: node.id, kind: copy ? 'copy' : 'species', name: node.name, role: node.role, label: node.name,
      tooltip: `<b>${escape(node.name)}</b><br>${node.role} species${copy ? ', one copy of a split hub' : ''}`,
      flowDepth: copy ? undefined : depth.get(node.id),
    };
  });
  const reactions: ViewNode[] = graph.reactions.map((node) => ({
    id: node.id, kind: 'reaction', name: node.reaction.tag, role: 'reaction', label: reactionLabel(node),
    tooltip: `<b>${escape(node.reaction.tag)}</b><br>${escape(node.reaction.equation)}`,
    flowDepth: depth.get(node.id),
  }));
  const nodes = [...species, ...reactions].map((node) => ({ ...node, ...startPosition(node.id, old) }));
  const links: ViewLink[] = graph.edges.map((edge) => ({ id: edge.id, source: edge.source, target: edge.target }));
  return { nodes, links };
}

function startPosition(id: string, old: Map<string, ViewNode>): Pick<ViewNode, 'x' | 'y' | 'z'> {
  const same = old.get(id) ?? old.get(id.split('@')[1] ?? '');
  return same ? { x: same.x, y: same.y, z: same.z } : {};
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
