// Custom forces for the d3-force-3d simulation behind the graph view. The simulation calls a
// force once per tick with its cooling factor alpha (1 at the start, falling towards 0), and the
// force changes node velocities. `initialize` hands over the nodes and the number of dimensions.
import type { ViewNode } from './viewData';

/**
 * Vertical distance in graph units between two reaction steps under the flow pull. In moguntia,
 * most nodes lie 0.5 to 2.5 steps below a start species (5.5 at most), so rows need wide spacing.
 */
export const FLOW_STEP = 100;
/** Strength of the flow pull; d3's forceY uses 0.1 by default. */
export const FLOW_STRENGTH = 0.3;
/**
 * Pull of every node towards the centre, per graph unit of distance. It keeps the small
 * disconnected chains (O/O1D, NH3, RN222 …) from drifting off, which would shrink the fitted view.
 */
export const GRAVITY = 0.05;

export interface Force {
  (alpha: number): void;
  initialize(nodes: ViewNode[], random?: () => number, dimensions?: number): void;
}

/**
 * While `isOn()`, pulls each node with a flow depth towards the height of its row: start species
 * (depth 0) at the top, each reaction step FLOW_STEP lower, the rows centred on y = 0. Nodes
 * without a depth (hub copies, nodes no start species reaches) feel no pull. The deepest row is
 * read from the nodes, which the simulation hands over again with every new graph.
 */
export function flowForce(isOn: () => boolean): Force {
  let nodes: ViewNode[] = [];
  let maxDepth = 0;
  const force = (alpha: number): void => {
    if (!isOn()) return;
    for (const node of nodes) {
      if (node.flowDepth === undefined) continue;
      const target = (maxDepth / 2 - node.flowDepth) * FLOW_STEP;
      node.vy = (node.vy ?? 0) + (target - (node.y ?? 0)) * FLOW_STRENGTH * alpha;
    }
  };
  const initialize = (all: ViewNode[]): void => {
    nodes = all;
    maxDepth = Math.max(0, ...all.map((node) => node.flowDepth ?? 0));
  };
  return Object.assign(force, { initialize });
}

/** Pulls every node towards the centre; along z only while the simulation runs in 3D. */
export function gravityForce(): Force {
  let nodes: ViewNode[] = [];
  let dimensions = 3;
  const force = (alpha: number): void => {
    for (const node of nodes) {
      node.vx = (node.vx ?? 0) - (node.x ?? 0) * GRAVITY * alpha;
      node.vy = (node.vy ?? 0) - (node.y ?? 0) * GRAVITY * alpha;
      if (dimensions === 3) node.vz = (node.vz ?? 0) - (node.z ?? 0) * GRAVITY * alpha;
    }
  };
  const initialize = (all: ViewNode[], _random?: () => number, dims = 3): void => {
    nodes = all;
    dimensions = dims;
  };
  return Object.assign(force, { initialize });
}
