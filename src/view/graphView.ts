// The graph view: 3d-force-graph (built on three.js and d3-force-3d) draws the graph as a live
// force layout. This file holds the library instance, the rules for colours, visibility and labels,
// and the workarounds the library needs. main.ts owns the state that these rules read.
import ForceGraph3D, { type ForceGraph3DInstance } from '3d-force-graph';
import type { Object3D, Sprite } from 'three';
import {
  COLOURS, diamondMesh, FADED, labelSprite, nodeColour, nodeSize, setFixedSize, setLabelText, styleDiamond, withAlpha, type Diamond,
} from './appearance';
import { flowForce, gravityForce } from './forces';
import type { ViewLink, ViewNode } from './viewData';

type Graph = ForceGraph3DInstance<ViewNode, ViewLink>;

/** Sphere radius per cube root of `nodeVal`, in graph units (the 3d-force-graph default). */
const NODE_REL_SIZE = 4;
/** Distance in graph units between the camera and a clicked node. */
const FLY_DISTANCE = 400;
/** Duration of the camera flight to a clicked node, in ms. */
const FLY_MS = 1000;
/** Duration of the camera move that fits the visible nodes into the window, in ms. */
const FIT_MS = 600;
/** Margin around the visible nodes when the view is fitted, in pixels. */
const FIT_PADDING_PX = 40;
/** Arrowhead length in graph units. */
const ARROW_LENGTH = 3;
/** Opacity of edges when nothing is selected. */
const EDGE_ALPHA = 0.6;
/** Opacity of the large labels of start, end and interest species outside a selection. */
const FADED_LABEL = 0.3;
/** Wait before repositioning objects: three-forcegraph applies property changes after 1 ms. */
const DIGEST_WAIT_MS = 20;

export interface ViewState {
  /** Ids of the highlighted neighbourhood; null when nothing is selected. */
  highlight: Set<string> | null;
  /** Species names that keep a large label, like start and end species. */
  interest: Set<string>;
}

export interface ViewOptions {
  /** The display switches of the panel, read whenever they matter. */
  flow: () => boolean;
  particles: () => boolean;
  labelAll: () => boolean;
  hideRest: () => boolean;
  /** A click on a node, or on the background (null). */
  onClick: (node: ViewNode | null) => void;
  onStatus: (status: 'settling' | 'settled') => void;
  onError: (error: unknown) => void;
}

export class GraphView {
  private readonly graph: Graph;
  private readonly state: ViewState;
  private readonly options: ViewOptions;
  /** Label sprites by node id, so that a restyle can reach them. */
  private readonly labels = new Map<string, Sprite>();
  /** Diamonds of photolysis reactions by node id, which the library does not colour. */
  private readonly diamonds = new Map<string, Diamond>();
  /** Fit the camera once the layout settles: after new data and after a 2D/3D switch, unless it flew to a node since. */
  private fitOnStop = true;

  constructor(container: HTMLElement, state: ViewState, options: ViewOptions) {
    this.state = state;
    this.options = options;
    this.graph = new ForceGraph3D(container, { controlType: 'orbit' }) as unknown as Graph;
    this.graph
      .backgroundColor(COLOURS.background)
      .nodeRelSize(NODE_REL_SIZE).nodeVal(nodeSize).nodeOpacity(1)
      .nodeColor((node) => nodeColour(node, this.isLit(node.id)))
      .nodeLabel((node) => node.tooltip)
      .nodeThreeObjectExtend((node) => !node.photolysis) // a photolysis diamond replaces the sphere
      .nodeThreeObject((node) => this.makeObject(node) as Object3D)
      .nodeVisibility((node) => this.isVisible(node.id))
      .linkVisibility((link) => this.isVisible(endId(link.source)) && this.isVisible(endId(link.target)))
      .linkOpacity(1)
      .linkColor((link) => withAlpha(COLOURS[link.kind], this.edgeAlpha(link)))
      // three-forcegraph draws arrowheads at 3 times the alpha of their colour; divide it back out.
      .linkDirectionalArrowColor((link) => withAlpha(COLOURS[link.kind], this.edgeAlpha(link) / 3))
      .linkDirectionalArrowLength(ARROW_LENGTH).linkDirectionalArrowRelPos(0.5) // arrowhead halfway along the edge
      .linkDirectionalParticles((link) => (options.particles() && this.isLinkLit(link) ? 2 : 0))
      .linkDirectionalParticleSpeed(0.006).linkDirectionalParticleWidth(1.5)
      .linkDirectionalParticleColor((link) => COLOURS[link.kind])
      .onNodeClick((node) => options.onClick(node))
      .onBackgroundClick(() => options.onClick(null))
      .onEngineStop(() => this.settled())
      .d3Force('flow', flowForce(options.flow))
      .d3Force('gravity', gravityForce());
    window.addEventListener('resize', () => this.graph.width(window.innerWidth).height(window.innerHeight));
  }

  /** Draws new data. Nodes start where their `x, y, z` say; the camera fits once the layout settles. */
  show(data: { nodes: ViewNode[]; links: ViewLink[] }): void {
    this.labels.clear();
    this.diamonds.clear();
    this.fitOnStop = true;
    this.graph.graphData(data);
    this.options.onStatus('settling');
  }

  /** The drawn nodes, with their current positions. */
  nodes(): ViewNode[] {
    return this.graph.graphData().nodes;
  }

  /**
   * Restarts the simulation with all positions kept, for a change of force (flow on or off).
   * d3ReheatSimulation() would be the direct way, but in three-forcegraph 1.44 it throws (it calls
   * state.resetCountdown), so the same data is set again.
   */
  restart(): void {
    this.graph.graphData(this.graph.graphData());
    this.options.onStatus('settling');
  }

  setDimensions(dimensions: 2 | 3): void {
    this.graph.numDimensions(dimensions);
    if (dimensions === 2) this.graph.cameraPosition({ x: 0, y: 0, z: this.graph.cameraPosition().z }, { x: 0, y: 0, z: 0 }, FIT_MS);
    this.fitOnStop = true;
    this.options.onStatus('settling');
  }

  fit(): void {
    this.graph.zoomToFit(FIT_MS, FIT_PADDING_PX, (node) => this.isVisible(node.id));
  }

  /** Moves the camera to look at the node from FLY_DISTANCE away. */
  flyTo(node: ViewNode): void {
    this.fitOnStop = false; // keep the camera at the node when the layout settles
    const { x = 0, y = 0, z = 0 } = node;
    if (this.graph.numDimensions() === 2) {
      this.graph.cameraPosition({ x, y, z: FLY_DISTANCE }, { x, y, z }, FLY_MS);
      return;
    }
    const ratio = 1 + FLY_DISTANCE / (Math.hypot(x, y, z) || 1); // stand further out than the node, on the line from the centre
    this.graph.cameraPosition({ x: x * ratio, y: y * ratio, z: z * ratio }, { x, y, z }, FLY_MS);
  }

  /** Re-applies colours, visibility and labels after the highlight or a display switch changes. */
  restyle(): void {
    const graph = this.graph;
    graph.nodeColor(graph.nodeColor()).nodeVisibility(graph.nodeVisibility()).linkVisibility(graph.linkVisibility())
      .linkColor(graph.linkColor()).linkDirectionalParticles(graph.linkDirectionalParticles());
    for (const node of this.nodes()) {
      const sprite = this.labels.get(node.id);
      if (sprite) this.styleLabel(sprite, node);
      const diamond = this.diamonds.get(node.id);
      if (diamond) styleDiamond(diamond, node, this.isLit(node.id));
    }
    this.refreshPositions();
  }

  private settled(): void {
    this.options.onStatus('settled');
    if (!this.fitOnStop) return;
    this.fitOnStop = false;
    this.fit();
  }

  /**
   * Places objects that three-forcegraph created after the simulation stopped (nodes and edges shown
   * again when "hide the rest" is turned off), which it would leave at the origin: it positions
   * objects only while the engine runs. Restarting its countdown gives another 15 s (cooldownTime)
   * of position updates; nodes stay put because alpha has long decayed to almost zero.
   * The inner graph object is found in the scene because 3d-force-graph does not expose it.
   */
  private refreshPositions(): void {
    setTimeout(() => {
      const inner = this.graph.scene().children.find((child) => 'resetCountdown' in child) as unknown as { resetCountdown(): void } | undefined;
      if (inner) inner.resetCountdown();
      else this.options.onError(new Error('three-forcegraph object not found in the scene'));
    }, DIGEST_WAIT_MS);
  }

  /** The label, which the library adds to its sphere; for a photolysis reaction, a diamond carrying the label. */
  private makeObject(node: ViewNode): Object3D | undefined {
    const label = this.makeLabel(node);
    if (!node.photolysis) return label;
    const diamond = diamondMesh(radius(node));
    styleDiamond(diamond, node, this.isLit(node.id));
    if (label) diamond.add(label);
    this.diamonds.set(node.id, diamond);
    return diamond;
  }

  private makeLabel(node: ViewNode): Sprite | undefined {
    if (node.label === '') return undefined;
    const sprite = labelSprite(node, radius(node));
    this.styleLabel(sprite, node);
    this.labels.set(node.id, sprite);
    return sprite;
  }

  /**
   * With a selection, lit nodes are labelled at a fixed size on screen. Without one, species are
   * labelled (all, or none apart from the emphasised ones). Emphasised labels always show, faded
   * outside the selection.
   */
  private styleLabel(sprite: Sprite, node: ViewNode): void {
    const emphasised = this.isEmphasised(node);
    setLabelText(sprite, node.label, emphasised);
    const lit = this.isLit(node.id);
    sprite.material.opacity = lit ? 1 : FADED_LABEL;
    if (this.state.highlight) {
      sprite.visible = lit || emphasised;
      setFixedSize(sprite, emphasised || lit);
      return;
    }
    sprite.visible = emphasised || (node.kind === 'species' && this.options.labelAll());
    setFixedSize(sprite, emphasised);
  }

  /** Start and end species, and species of interest (with their copies), keep a large bold label. */
  private isEmphasised(node: ViewNode): boolean {
    return (node.kind === 'species' && node.role !== 'other') || (node.kind !== 'reaction' && this.state.interest.has(node.name));
  }

  private isLit(id: string): boolean {
    return !this.state.highlight || this.state.highlight.has(id);
  }

  private isVisible(id: string): boolean {
    return !(this.state.highlight && this.options.hideRest()) || this.isLit(id);
  }

  private isLinkLit(link: ViewLink): boolean {
    return this.isLit(endId(link.source)) && this.isLit(endId(link.target));
  }

  private edgeAlpha(link: ViewLink): number {
    if (!this.isLinkLit(link)) return FADED;
    return this.state.highlight ? 1 : EDGE_ALPHA;
  }
}

/** Node radius in graph units, as three-forcegraph computes it for its spheres. */
const radius = (node: ViewNode) => Math.cbrt(nodeSize(node)) * NODE_REL_SIZE;

/** The id at one end of a link: the library replaces the id strings by the node objects. */
const endId = (end: string | ViewNode) => (typeof end === 'string' ? end : end.id);
