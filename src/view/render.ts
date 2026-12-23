// Draws the laid-out graph as SVG: edges first, nodes on top. Colours are in style.css.
import { reactionLabel, type MechanismGraph, type ReactionNode, type SpeciesNode } from '../core/graph';
import type { Box, GraphLayout, MeasureText } from '../core/layout';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Label fonts. measureText uses the same strings, so every node box fits its label. */
const FONTS = {
  species: '12px system-ui, sans-serif',
  endpoint: 'bold 12px system-ui, sans-serif', // start and end species
  reaction: '10px system-ui, sans-serif',
};

/** Measures label widths with a canvas. Species are measured bold, the widest case. */
export function measureText(): MeasureText {
  const context = document.createElement('canvas').getContext('2d');
  if (!context) throw new Error('no canvas 2D context: cannot measure node labels');
  return (text, node) => {
    context.font = node === 'species' ? FONTS.endpoint : FONTS.reaction;
    return context.measureText(text).width;
  };
}

/** Replaces the content of `viewport` with the drawing of the graph. */
export function renderGraph(viewport: SVGGElement, graph: MechanismGraph, layout: GraphLayout): void {
  const edges = svgElement('g', {});
  for (const edge of graph.edges) {
    const points = lookup(layout.edges, edge.id).map((p) => `${p.x},${p.y}`).join(' ');
    edges.append(svgElement('polyline', { class: 'edge', points, 'marker-end': 'url(#arrow)' }));
  }
  const nodes = svgElement('g', {});
  graph.species.forEach((node) => nodes.append(drawSpecies(node, lookup(layout.nodes, node.id))));
  graph.reactions.forEach((node) => nodes.append(drawReaction(node, lookup(layout.nodes, node.id))));
  viewport.replaceChildren(edges, nodes);
}

function drawSpecies(node: SpeciesNode, box: Box): SVGGElement {
  const group = svgElement('g', { class: `species ${node.role}`, transform: `translate(${box.x} ${box.y})` });
  group.append(
    svgElement('rect', { width: box.width, height: box.height, rx: 4 }),
    label(node.name, box, node.role === 'other' ? FONTS.species : FONTS.endpoint),
  );
  return group;
}

/** A pill with the hidden species, or a dot if there are none. */
function drawReaction(node: ReactionNode, box: Box): SVGGElement {
  const group = svgElement('g', { class: 'reaction', transform: `translate(${box.x} ${box.y})` });
  const text = reactionLabel(node);
  if (text === '') {
    group.append(svgElement('circle', { cx: box.width / 2, cy: box.height / 2, r: box.width / 2 }));
  } else {
    group.append(svgElement('rect', { width: box.width, height: box.height, rx: box.height / 2 }), label(text, box, FONTS.reaction));
  }
  return group;
}

function label(text: string, box: Box, font: string): SVGTextElement {
  const element = svgElement('text', { x: box.width / 2, y: box.height / 2, 'text-anchor': 'middle', 'dominant-baseline': 'central' });
  element.style.font = font;
  element.textContent = text;
  return element;
}

function lookup<T>(positions: Map<string, T>, id: string): T {
  const found = positions.get(id);
  if (found === undefined) throw new Error(`no layout position for ${id}`);
  return found;
}

function svgElement<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>): SVGElementTagNameMap[K] {
  const element = document.createElementNS(SVG_NS, tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}
