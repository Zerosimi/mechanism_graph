// The custom forces on single nodes, against velocity changes computed by hand from
// FLOW_STEP = 100, FLOW_STRENGTH = 0.3 and GRAVITY = 0.05.
import { describe, expect, it } from 'vitest';
import { flowForce, gravityForce } from '../src/view/forces';
import type { ViewNode } from '../src/view/viewData';

const node = (fields: Partial<ViewNode>): ViewNode => ({ id: 'n', kind: 'species', name: 'N', role: 'other', photolysis: false, label: 'N', tooltip: '', ...fields });

describe('flowForce', () => {
  it('pulls each node towards the row of its depth, scaled by alpha', () => {
    // The deepest row, depth 2, centres the rows on y = 0: depth 0 belongs at y = (2/2 - 0) * 100 = 100,
    // depth 2 at y = -100.
    const top = node({ y: 0, vy: 0, flowDepth: 0 });
    const bottom = node({ y: -100, vy: 0, flowDepth: 2 });
    const force = flowForce(() => true);
    force.initialize([top, bottom]);
    force(0.5);
    expect(top.vy).toBeCloseTo(15); // (100 - 0) * 0.3 * 0.5
    expect(bottom.vy).toBeCloseTo(0); // already in its row
  });

  it('takes the deepest row from the nodes of each new graph', () => {
    // With depth 4 present, depth 0 belongs at y = (4/2 - 0) * 100 = 200.
    const top = node({ y: 0, vy: 0, flowDepth: 0 });
    const force = flowForce(() => true);
    force.initialize([top, node({ flowDepth: 4 }), node({ flowDepth: 1.5 })]);
    force(1);
    expect(top.vy).toBeCloseTo(60); // (200 - 0) * 0.3 * 1
    top.vy = 0;
    force.initialize([top, node({ flowDepth: 2 })]);
    force(1);
    expect(top.vy).toBeCloseTo(30); // back to y = 100
  });

  it('does nothing while switched off, and reads the switch on every tick', () => {
    let on = false;
    const n = node({ y: 0, vy: 0, flowDepth: 0 });
    const force = flowForce(() => on);
    force.initialize([n, node({ y: -100, vy: 0, flowDepth: 2 })]);
    force(1);
    expect(n.vy).toBe(0);
    on = true;
    force(1);
    expect(n.vy).toBeCloseTo(30); // (100 - 0) * 0.3 * 1
  });

  it('leaves nodes without a flow depth alone', () => {
    const copy = node({ kind: 'copy', y: 50 });
    const force = flowForce(() => true);
    force.initialize([copy, node({ y: 100, vy: 0, flowDepth: 0 }), node({ y: -100, vy: 0, flowDepth: 2 })]);
    force(1);
    expect(copy.vy).toBeUndefined();
  });

  it('does nothing, and makes no NaN, when no node has a flow depth', () => {
    const nodes = [node({ y: 50, vy: 0 }), node({ kind: 'reaction', y: -50, vy: 0 })];
    const force = flowForce(() => true);
    force.initialize(nodes);
    force(1);
    expect(nodes.map((n) => n.vy)).toEqual([0, 0]);
  });
});

describe('gravityForce', () => {
  it('pulls towards the centre on all three axes in 3D', () => {
    const n = node({ x: 10, y: -20, z: 5, vx: 0, vy: 0, vz: 0 });
    const force = gravityForce();
    force.initialize([n], Math.random, 3);
    force(0.5);
    // -position * 0.05 * 0.5
    expect([n.vx, n.vy, n.vz].map((v) => Number(v?.toFixed(6)))).toEqual([-0.25, 0.5, -0.125]);
  });

  it('leaves z alone in 2D', () => {
    const n = node({ x: 10, y: -20, z: 5, vx: 0, vy: 0, vz: 7 });
    const force = gravityForce();
    force.initialize([n], Math.random, 2);
    force(0.5);
    expect(n.vx).toBeCloseTo(-0.25);
    expect(n.vz).toBe(7);
  });
});
