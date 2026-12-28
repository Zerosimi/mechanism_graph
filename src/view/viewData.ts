// Converts the drawn graph into the node and link objects of 3d-force-graph.
import { isReactionId, reactionLabel, type MechanismGraph, type SpeciesRole } from '../core/graph';
import type { SpeciesInfo } from '../core/speciesDictionary';

export interface ViewNode {
  id: string;
  /** A copy is one of the per-reaction copies of a split hub. */
  kind: 'species' | 'copy' | 'reaction';
  /** Species name, or reaction tag. */
  name: string;
  role: SpeciesRole | 'reaction';
  /** True for a photolysis reaction ("hv" among its reactants), drawn as a diamond. */
  photolysis: boolean;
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
  /** Seen from the species: 'loss' runs species → reaction, 'production' reaction → species. */
  kind: 'loss' | 'production';
}

/**
 * Nodes keep the position of the node with the same id in `previous`, so the picture stays
 * stable when settings change. A new node starts at the old position of its first neighbour
 * that was drawn before, e.g. a new hub copy at its reaction; with none it gets no position.
 */
export function toViewData(
  graph: MechanismGraph, copyOf: Map<string, string>, depth: Map<string, number>,
  dictionary: Map<string, SpeciesInfo>, previous: ViewNode[],
) {
  const old = new Map(previous.map((node) => [node.id, node]));
  const neighbours = new Map<string, string[]>();
  for (const { source, target } of graph.edges) {
    neighbours.set(source, [...(neighbours.get(source) ?? []), target]);
    neighbours.set(target, [...(neighbours.get(target) ?? []), source]);
  }
  const species: ViewNode[] = graph.species.map((node) => {
    const copy = copyOf.has(node.id);
    const info = dictionary.get(node.name);
    return {
      id: node.id, kind: copy ? 'copy' : 'species', name: node.name, role: node.role, photolysis: false, label: node.name,
      tooltip: speciesTooltip(node.name, info, `${node.role} species${copy ? ', one copy of a split hub' : ''}`),
      flowDepth: copy ? undefined : depth.get(node.id),
    };
  });
  const reactions: ViewNode[] = graph.reactions.map((node) => ({
    id: node.id, kind: 'reaction', name: node.reaction.tag, role: 'reaction', photolysis: node.reaction.photolysis,
    label: reactionLabel(node),
    tooltip: `<b>${escape(node.reaction.tag)}</b><br>${escape(node.reaction.equation)}`,
    flowDepth: depth.get(node.id),
  }));
  const nodes = [...species, ...reactions].map((node) => ({ ...node, ...startPosition(node.id, old, neighbours) }));
  const links: ViewLink[] = graph.edges.map((edge) => ({
    id: edge.id, source: edge.source, target: edge.target, kind: isReactionId(edge.source) ? 'production' : 'loss',
  }));
  return { nodes, links };
}

function startPosition(id: string, old: Map<string, ViewNode>, neighbours: Map<string, string[]>): Pick<ViewNode, 'x' | 'y' | 'z'> {
  const near = old.get(id) ?? (neighbours.get(id) ?? []).map((other) => old.get(other)).find(Boolean);
  return near ? { x: near.x, y: near.y, z: near.z } : {};
}

function speciesTooltip(name: string, info: SpeciesInfo | undefined, role: string): string {
  if (!info) return `<b>${escape(name)}</b><br>no entry in the species dictionary<br>${role}`;
  const formula = info.formula ? ` · ${escape(subscriptDigits(info.formula))}` : '';
  return `<b>${escape(name)}</b>${formula}<br>${escape(info.commonName)}<br><i>${escape(info.chemicalClass)}</i><br>${role}`;
}

/** "C5H8" → "C₅H₈". */
export function subscriptDigits(formula: string): string {
  return formula.replace(/[0-9]/g, (digit) => String.fromCharCode(0x2080 + Number(digit)));
}

function escape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
