// 3D prototype (branch feat/3d_graph, not for merging): the moguntia default view as a live
// force-directed graph, with hub splitting, a flow toggle and click-to-highlight neighbourhoods.
import ForceGraph3D, { type ForceGraph3DInstance } from '3d-force-graph';
import { BufferAttribute, type Line, type Object3D, type Sprite } from 'three';
import eqnText from '../../mechanisms/moguntia.eqn?raw';
import spcText from '../../mechanisms/moguntia.spc?raw';
import dictionaryText from '../../mechanisms/species_dictionary.csv?raw';
import { defaultHidden, DEFAULT_ACTIVE_KINDS } from '../core/defaults';
import { buildGraph } from '../core/graph';
import { buildMechanism } from '../core/mechanism';
import { flowDepth, neighbourhood, type Direction } from '../core/neighbourhood';
import { parseSpeciesDictionary } from '../core/speciesDictionary';
import { splitHubs, type SplitGraph } from '../core/split';
import { COLOURS, FADED, labelSprite, nodeColour, nodeSize, setFixedSize, setLabelText, withAlpha } from './appearance';
import { subscriptDigits, toViewData, type ViewLink, type ViewNode } from './viewData';
import './prototype.css';

type Graph = ForceGraph3DInstance<ViewNode, ViewLink>;

/** Sphere radius per cube root of `nodeVal`, in graph units (the 3d-force-graph default). */
const NODE_REL_SIZE = 4;
/** Vertical distance in graph units between two reaction steps under the flow pull. Most nodes
 * lie 0.5 to 2.5 steps below a start species (5.5 at most), so the rows need wide spacing. */
const FLOW_STEP = 100;
/** Strength of the flow pull when it is on; d3's forceY uses 0.1 by default. */
const FLOW_STRENGTH = 0.3;
/** Pull of every node towards the centre, per graph unit of distance. It keeps the small
 * disconnected chains (O/O1D, NH3, RN222 …) from drifting off, which shrinks the fitted view. */
const GRAVITY = 0.05;
/** Distance in graph units between the camera and a clicked node. */
const FLY_DISTANCE = 400;
/** Empty space in graph units between a species sphere and the ends of its edges. */
const SPECIES_PADDING = 4;
/** Arrowhead length in graph units. */
const ARROW_LENGTH = 3;
/** Opacity of edges when nothing is selected. */
const EDGE_ALPHA = 0.6;
/** Opacity of the large labels of start, end and interest species outside a selection. */
const FADED_LABEL = 0.3;
/** Wait before repositioning objects: three-forcegraph applies property changes after 1 ms. */
const DIGEST_WAIT_MS = 20;

const mechanism = buildMechanism(spcText, eqnText);
const base = buildGraph(mechanism, { activeKinds: new Set(DEFAULT_ACTIVE_KINDS), hidden: defaultHidden(mechanism) });
const depth = flowDepth(base);
const maxDepth = Math.max(...depth.values());
const dictionary = parseSpeciesDictionary(dictionaryText, new Set(mechanism.species.keys()));

const state = {
  drawn: { ...base, copyOf: new Map() } as SplitGraph,
  /** A species (all its copies) or one reaction, kept by name so it survives a rebuild. */
  selected: null as null | { kind: 'species' | 'reaction'; key: string },
  /** Ids of the highlighted neighbourhood; null when nothing is selected. */
  highlight: null as Set<string> | null,
  /** Species names that keep a large label, like start and end species. */
  interest: new Set<string>(),
  fitOnStop: true,
};
const labels = new Map<string, Sprite>();

function main(): void {
  const graph = new ForceGraph3D(element('graph', HTMLElement), { controlType: 'orbit' }) as unknown as Graph;
  graph
    .backgroundColor(COLOURS.background)
    .nodeRelSize(NODE_REL_SIZE).nodeVal(nodeSize).nodeOpacity(1)
    .nodeColor((node) => nodeColour(node, isLit(node.id)))
    .nodeLabel((node) => node.tooltip)
    .nodeThreeObjectExtend(true)
    .nodeThreeObject((node) => makeLabel(node))
    .nodeVisibility((node) => isVisible(node.id))
    .linkVisibility((link) => isVisible(endId(link.source)) && isVisible(endId(link.target)))
    .linkOpacity(1)
    .linkColor((link) => withAlpha(COLOURS[link.kind], edgeAlpha(link)))
    // three-forcegraph draws arrowheads at 3 times the alpha of their colour; divide it back out.
    .linkDirectionalArrowColor((link) => withAlpha(COLOURS[link.kind], edgeAlpha(link) / 3))
    .linkPositionUpdate((line, ends, link) => placeLink(line, ends, link))
    .linkDirectionalArrowLength(ARROW_LENGTH).linkDirectionalArrowRelPos(arrowPosition)
    .linkDirectionalParticles((link) => (checkbox('particles').checked && isLinkLit(link) ? 2 : 0))
    .linkDirectionalParticleSpeed(0.006).linkDirectionalParticleWidth(1.5)
    .linkDirectionalParticleColor((link) => COLOURS[link.kind])
    .onNodeClick((node) => select(graph, node.kind === 'reaction' ? { kind: 'reaction', key: node.id } : { kind: 'species', key: node.name }, node))
    .onBackgroundClick(() => select(graph, null))
    .onEngineStop(() => settled(graph))
    .d3Force('flow', flowForce())
    .d3Force('gravity', gravityForce());
  wireControls(graph);
  rebuild(graph);
}

function wireControls(graph: Graph): void {
  document.querySelectorAll<HTMLInputElement>('input[name=dims]').forEach((radio) => radio.addEventListener('change', () => {
    const dims = radio.value === '2' ? 2 : 3;
    graph.numDimensions(dims);
    if (dims === 2) graph.cameraPosition({ x: 0, y: 0, z: graph.cameraPosition().z }, { x: 0, y: 0, z: 0 }, 600);
    state.fitOnStop = true;
    setStatus('settling');
  }));
  element('fit', HTMLButtonElement).addEventListener('click', () => graph.zoomToFit(600, 40, (node) => isVisible(node.id)));
  // Re-setting the same data restarts the simulation with all positions kept. d3ReheatSimulation()
  // would be the direct way, but in three-forcegraph 1.44 it throws (it calls state.resetCountdown).
  element('flow', HTMLInputElement).addEventListener('change', () => { graph.graphData(graph.graphData()); setStatus('settling'); });
  for (const id of ['split', 'hubs']) element(id, HTMLInputElement).addEventListener('change', () => rebuild(graph));
  element('interest', HTMLInputElement).addEventListener('change', () => setInterest(graph));
  element('label-by', HTMLSelectElement).addEventListener('change', () => restyle(graph));
  for (const id of ['particles', 'labels', 'hide-rest']) element(id, HTMLInputElement).addEventListener('change', () => restyle(graph));
  for (const id of ['direction', 'depth']) element(id, HTMLSelectElement).addEventListener('change', () => updateHighlight(graph));
  element('search', HTMLInputElement).addEventListener('change', (event) => search(graph, (event.target as HTMLInputElement).value));
  window.addEventListener('keydown', (event) => event.key === 'Escape' && select(graph, null));
  window.addEventListener('resize', () => graph.width(window.innerWidth).height(window.innerHeight));
}

/** Rebuilds the drawn graph after the split settings change, keeping node positions. */
function rebuild(graph: Graph): void {
  const hubs = checkbox('split').checked ? element('hubs', HTMLInputElement).value.split(/[\s,]+/).filter(Boolean) : [];
  try {
    state.drawn = hubs.length > 0 ? splitHubs(base, new Set(hubs)) : { ...base, copyOf: new Map() };
    element('hub-error', HTMLElement).textContent = '';
  } catch (error) {
    element('hub-error', HTMLElement).textContent = error instanceof Error ? error.message : String(error);
    return;
  }
  labels.clear();
  state.fitOnStop = true;
  graph.graphData(toViewData(state.drawn, state.drawn.copyOf, depth, dictionary, graph.graphData().nodes));
  setStatus('settling');
  updateHighlight(graph);
}

/** Reads the species of interest; names must be species of the default view. */
function setInterest(graph: Graph): void {
  const names = element('interest', HTMLInputElement).value.split(/[\s,]+/).filter(Boolean);
  const known = new Set(base.species.map((node) => node.name));
  const unknown = names.filter((name) => !known.has(name));
  element('interest-error', HTMLElement).textContent = unknown.length > 0 ? `not a species in this view: ${unknown.join(', ')}` : '';
  if (unknown.length > 0) return;
  state.interest = new Set(names);
  restyle(graph);
}

function select(graph: Graph, selected: typeof state.selected, node?: ViewNode): void {
  state.selected = selected;
  updateHighlight(graph);
  if (node) flyTo(graph, node);
}

function search(graph: Graph, text: string): void {
  const node = graph.graphData().nodes.find((n) => n.kind !== 'reaction' && n.name.toLowerCase() === text.trim().toLowerCase());
  if (node) select(graph, { kind: 'species', key: node.name }, node);
  else element('selection', HTMLElement).textContent = `No species '${text}' in this view.`;
}

function updateHighlight(graph: Graph): void {
  const { selected, drawn } = state;
  const starts = !selected ? [] : selected.kind === 'reaction'
    ? drawn.reactions.filter((r) => r.id === selected.key).map((r) => r.id)
    : drawn.species.filter((s) => s.name === selected.key).map((s) => s.id);
  const direction = element('direction', HTMLSelectElement).value as Direction;
  const steps = Number(element('depth', HTMLSelectElement).value);
  state.highlight = starts.length > 0 ? neighbourhood(drawn, starts, direction, steps) : null;
  const lit = [...(state.highlight ?? [])];
  element('selection', HTMLElement).textContent = !state.highlight ? 'Nothing selected.'
    : `${selected?.key}: ${lit.filter((id) => id.startsWith('s:')).length} species nodes and `
      + `${lit.filter((id) => id.startsWith('r:')).length} reactions lit (${direction}, ${steps === Infinity ? 'all' : steps} steps).`;
  restyle(graph);
}

/** Re-applies colours, visibility and labels after the highlight or a display option changes. */
function restyle(graph: Graph): void {
  graph.nodeColor(graph.nodeColor()).nodeVisibility(graph.nodeVisibility()).linkVisibility(graph.linkVisibility())
    .linkColor(graph.linkColor()).linkDirectionalParticles(graph.linkDirectionalParticles());
  for (const node of graph.graphData().nodes) {
    const sprite = labels.get(node.id);
    if (sprite) styleLabel(sprite, node);
  }
  refreshPositions(graph);
}

/**
 * Places objects that three-forcegraph created after the simulation stopped (nodes and edges shown
 * again when "hide the rest" is turned off), which it would leave at the origin: it positions
 * objects only while the simulation runs. Restarting the countdown gives one more frame of
 * position updates; the simulation stays cold because alpha is already below its minimum.
 * The inner graph object is found in the scene because 3d-force-graph does not expose it.
 */
function refreshPositions(graph: Graph): void {
  setTimeout(() => {
    const inner = graph.scene().children.find((child) => 'resetCountdown' in child) as unknown as { resetCountdown(): void } | undefined;
    if (inner) inner.resetCountdown();
    else showError(new Error('three-forcegraph object not found in the scene'));
  }, DIGEST_WAIT_MS);
}

function makeLabel(node: ViewNode): Sprite {
  const sprite = labelSprite(node, radius(node));
  styleLabel(sprite, node);
  labels.set(node.id, sprite);
  return sprite;
}

/** Start and end species, and species of interest (with their copies), keep a large bold label. */
const isEmphasised = (node: ViewNode) => (node.kind === 'species' && node.role !== 'other') || (node.kind !== 'reaction' && state.interest.has(node.name));

/**
 * With a selection, lit nodes are labelled at a fixed size on screen. Without one, species are
 * labelled (all, or none apart from the emphasised ones). Emphasised labels always show, faded
 * outside the selection.
 */
function styleLabel(sprite: Sprite, node: ViewNode): void {
  const emphasised = isEmphasised(node);
  setLabelText(sprite, labelText(node), emphasised);
  const lit = isLit(node.id);
  sprite.material.opacity = lit ? 1 : FADED_LABEL;
  if (state.highlight) {
    sprite.visible = lit || emphasised;
    setFixedSize(sprite, emphasised || lit);
    return;
  }
  sprite.visible = emphasised || (node.kind === 'species' && checkbox('labels').checked);
  setFixedSize(sprite, emphasised);
}

/** Reaction title, or the species by mechanism name, formula or common name (name if the dictionary has none). */
function labelText(node: ViewNode): string {
  if (node.kind === 'reaction') return node.label;
  const by = element('label-by', HTMLSelectElement).value;
  if (by === 'formula' && node.info?.formula) return subscriptDigits(node.info.formula);
  if (by === 'common' && node.info?.commonName) return node.info.commonName;
  return node.name;
}

const isLit = (id: string) => !state.highlight || state.highlight.has(id);
const isVisible = (id: string) => !(state.highlight && checkbox('hide-rest').checked) || isLit(id);
const endId = (end: string | ViewNode) => (typeof end === 'string' ? end : end.id);
const isLinkLit = (link: ViewLink) => isLit(endId(link.source)) && isLit(endId(link.target));

function edgeAlpha(link: ViewLink): number {
  if (!isLinkLit(link)) return FADED;
  return state.highlight ? 1 : EDGE_ALPHA;
}

const radius = (node: ViewNode) => Math.cbrt(nodeSize(node)) * NODE_REL_SIZE;
/** Distance from a node's centre at which its edges end: past the padding for species, the centre for reactions. */
const edgeGap = (node: ViewNode) => (node.kind === 'reaction' ? 0 : radius(node) + SPECIES_PADDING);
type Point = { x: number; y: number; z?: number };

/** Draws an edge as a straight line that stops SPECIES_PADDING short of species spheres. */
function placeLink(object: Object3D, { start, end }: { start: Point; end: Point }, link: ViewLink): boolean {
  const [source, target] = [link.source as ViewNode, link.target as ViewNode];
  const length = Math.hypot(end.x - start.x, end.y - start.y, (end.z ?? 0) - (start.z ?? 0)) || 1;
  const shrink = Math.min(1, length / (edgeGap(source) + edgeGap(target))); // nodes closer than both gaps
  const [from, to] = [(edgeGap(source) * shrink) / length, 1 - (edgeGap(target) * shrink) / length];
  const line = object as Line; // linkWidth 0 draws every edge as a three.js Line
  let position = line.geometry.getAttribute('position') as BufferAttribute | undefined;
  if (position?.count !== 2) line.geometry.setAttribute('position', position = new BufferAttribute(new Float32Array(6), 3));
  for (const [index, t] of [from, to].entries()) {
    position.setXYZ(index, start.x + (end.x - start.x) * t, start.y + (end.y - start.y) * t, (start.z ?? 0) + ((end.z ?? 0) - (start.z ?? 0)) * t);
  }
  position.needsUpdate = true;
  line.geometry.computeBoundingSphere();
  return true;
}

/**
 * Arrowhead position as three-forcegraph defines it: 0 just after the source sphere, 1 touching
 * the target sphere. Arrows into species stop SPECIES_PADDING earlier, where the line ends.
 */
function arrowPosition(link: ViewLink): number {
  const [source, target] = [link.source, link.target];
  if (typeof source === 'string' || typeof target === 'string' || target.kind === 'reaction') return 1;
  const length = Math.hypot((target.x ?? 0) - (source.x ?? 0), (target.y ?? 0) - (source.y ?? 0), (target.z ?? 0) - (source.z ?? 0));
  const free = length - radius(source) - radius(target) - ARROW_LENGTH;
  return free > SPECIES_PADDING ? 1 - SPECIES_PADDING / free : 0;
}

/** Pulls each node with a flow depth towards its row: start species at the top. */
function flowForce() {
  let nodes: ViewNode[] = [];
  const force = (alpha: number) => {
    if (!checkbox('flow').checked) return;
    for (const node of nodes) {
      if (node.flowDepth === undefined) continue;
      const target = (maxDepth / 2 - node.flowDepth) * FLOW_STEP;
      node.vy = (node.vy ?? 0) + (target - (node.y ?? 0)) * FLOW_STRENGTH * alpha;
    }
  };
  return Object.assign(force, { initialize: (all: ViewNode[]) => { nodes = all; } });
}

/** Pulls every node towards the centre, on all axes. */
function gravityForce() {
  let nodes: ViewNode[] = [];
  const force = (alpha: number) => {
    for (const node of nodes) {
      node.vx = (node.vx ?? 0) - (node.x ?? 0) * GRAVITY * alpha;
      node.vy = (node.vy ?? 0) - (node.y ?? 0) * GRAVITY * alpha;
      if (node.z !== undefined) node.vz = (node.vz ?? 0) - node.z * GRAVITY * alpha;
    }
  };
  return Object.assign(force, { initialize: (all: ViewNode[]) => { nodes = all; } });
}

function flyTo(graph: Graph, node: ViewNode): void {
  const { x = 0, y = 0, z = 0 } = node;
  if (graph.numDimensions() === 2) {
    graph.cameraPosition({ x, y, z: FLY_DISTANCE }, { x, y, z }, 1000);
    return;
  }
  const ratio = 1 + FLY_DISTANCE / (Math.hypot(x, y, z) || 1); // stand further out than the node, on the line from the centre
  graph.cameraPosition({ x: x * ratio, y: y * ratio, z: z * ratio }, { x, y, z }, 1000);
}

function settled(graph: Graph): void {
  setStatus('settled');
  if (!state.fitOnStop) return;
  state.fitOnStop = false;
  graph.zoomToFit(800, 40, (node) => isVisible(node.id));
}

function setStatus(text: 'settling' | 'settled'): void {
  element('status', HTMLElement).textContent = `Layout: ${text}`;
}

const checkbox = (id: string) => element(id, HTMLInputElement);

function element<T extends Element>(id: string, type: { new (): T; prototype: T }): T {
  const found = document.getElementById(id);
  if (!(found instanceof type)) throw new Error(`prototype.html has no ${type.name} with id '${id}'`);
  return found;
}

function showError(error: unknown): void {
  console.error(error);
  const box = element('error', HTMLElement);
  box.textContent = `Could not draw the mechanism:\n${error instanceof Error ? error.message : String(error)}`;
  box.hidden = false;
}

try {
  main();
} catch (error) {
  showError(error);
}
