// Layered top-to-bottom layout of the graph with ELK (https://eclipse.dev/elk/).
// Start species go to the first layer and end species to the last one.
import type { ELK, ElkExtendedEdge, ElkNode, LayoutOptions } from 'elkjs/lib/elk-api';
import { reactionLabel, type MechanismGraph, type SpeciesRole } from './graph';

/** Width in px of a node's label as it will be drawn. */
export type MeasureText = (text: string, node: 'species' | 'reaction') => number;

/** A position in px, in the coordinates of the whole drawing. */
export interface Point {
  x: number;
  y: number;
}

/** A node's rectangle in px; (x, y) is the top-left corner. */
export interface Box extends Point {
  width: number;
  height: number;
}

export interface GraphLayout {
  /** Size of the whole drawing in px. */
  width: number;
  height: number;
  /** Node id -> rectangle. */
  nodes: Map<string, Box>;
  /** Edge id -> polyline from the source border to the target border. */
  edges: Map<string, Point[]>;
}

/** Node sizes in px around the measured label width. A reaction without a label is a dot. */
export const NODE_SIZE = { speciesPadding: 8, speciesHeight: 22, reactionPadding: 6, reactionHeight: 14, dot: 8 };

const LAYOUT_OPTIONS: LayoutOptions = {
  'elk.algorithm': 'layered',
  'elk.direction': 'DOWN',
  'elk.edgeRouting': 'POLYLINE',
  'elk.randomSeed': '1',
  // Lay out all components together, so the first and last layers span the whole drawing.
  // Separately laid-out small components (e.g. RN222 -> PB210) would put their end species near the top.
  'elk.separateConnectedComponents': 'false',
  // Centre each layer. For the moguntia default view this gives ~2900 x 2900 px in ~1 s;
  // the default placement (Brandes-Koepf) spreads it to ~12000 px wide, and polyline
  // routing then stretches the layer gaps to ~25000 px tall. NETWORK_SIMPLEX takes ~150 s.
  'elk.layered.nodePlacement.strategy': 'SIMPLE',
  'elk.spacing.nodeNode': '12',
  'elk.spacing.edgeNode': '6',
  'elk.spacing.edgeEdge': '4',
  'elk.layered.spacing.nodeNodeBetweenLayers': '28',
  'elk.layered.spacing.edgeNodeBetweenLayers': '6',
  'elk.layered.spacing.edgeEdgeBetweenLayers': '4',
};

const LAYER_CONSTRAINT = 'elk.layered.layering.layerConstraint';

/** The ELK input graph: node sizes, layer constraints and edges. */
export function toElkGraph(graph: MechanismGraph, measure: MeasureText): ElkNode {
  const species = graph.species.map((node) => ({
    id: node.id,
    width: measure(node.name, 'species') + 2 * NODE_SIZE.speciesPadding,
    height: NODE_SIZE.speciesHeight,
    layoutOptions: layerConstraint(node.role),
  }));
  const reactions = graph.reactions.map((node) => {
    const label = reactionLabel(node);
    return label === ''
      ? { id: node.id, width: NODE_SIZE.dot, height: NODE_SIZE.dot }
      : { id: node.id, width: measure(label, 'reaction') + 2 * NODE_SIZE.reactionPadding, height: NODE_SIZE.reactionHeight };
  });
  const edges = graph.edges.map((edge) => ({ id: edge.id, sources: [edge.source], targets: [edge.target] }));
  return { id: 'root', layoutOptions: LAYOUT_OPTIONS, children: [...species, ...reactions], edges };
}

/**
 * Lay out the graph. The ELK instance is passed in: the browser runs ELK in a web
 * worker, the tests run it in-process. Throws if ELK leaves a node or edge unplaced.
 */
export async function layoutGraph(elk: ELK, graph: MechanismGraph, measure: MeasureText): Promise<GraphLayout> {
  const result = await elk.layout(toElkGraph(graph, measure));
  const nodes = new Map((result.children ?? []).map((node) => [node.id, toBox(node)]));
  const edges = new Map((result.edges ?? []).map((edge) => [edge.id, toPoints(edge)]));
  const expectedNodes = graph.species.length + graph.reactions.length;
  if (nodes.size !== expectedNodes || edges.size !== graph.edges.length) {
    throw new Error(`ELK placed ${nodes.size} of ${expectedNodes} nodes and ${edges.size} of ${graph.edges.length} edges`);
  }
  return { width: result.width ?? 0, height: result.height ?? 0, nodes, edges };
}

function layerConstraint(role: SpeciesRole): LayoutOptions {
  if (role === 'start') return { [LAYER_CONSTRAINT]: 'FIRST_SEPARATE' };
  if (role === 'end') return { [LAYER_CONSTRAINT]: 'LAST_SEPARATE' };
  return {};
}

function toBox(node: ElkNode): Box {
  const { x, y, width, height } = node;
  if (x === undefined || y === undefined || width === undefined || height === undefined) {
    throw new Error(`ELK returned no position for node ${node.id}`);
  }
  return { x, y, width, height };
}

function toPoints(edge: ElkExtendedEdge): Point[] {
  const sections = edge.sections ?? [];
  if (sections.length !== 1) {
    throw new Error(`ELK returned ${sections.length} route sections for edge ${edge.id}, expected 1`);
  }
  const [section] = sections;
  return [section.startPoint, ...(section.bendPoints ?? []), section.endPoint].map(({ x, y }) => ({ x, y }));
}
