/* The v1 self-checks, ported. One runnable check per piece of non-trivial
   logic: if these are green the geometry and the generators are still honest. */
import { describe, it, expect } from 'vitest';
import * as G from '../src/geom';

const V = G.V, R2D = 180 / Math.PI;

describe('closed-form geometry', () => {
  it('circle-circle meets where it should', () => {
    const c = G.circleCircle(V(0, 0), 5, V(6, 0), 5, 1)!;
    expect(Math.abs(c.x - 3)).toBeLessThan(1e-9);
    expect(Math.abs(Math.abs(c.y) - 4)).toBeLessThan(1e-9);
  });
  it('circles too far apart give null', () => {
    expect(G.circleCircle(V(0, 0), 1, V(9, 0), 1, 1)).toBe(null);
  });
  it('tangent circles still assemble', () => {
    expect(G.circleCircle(V(0, 0), 4, V(10, 0), 6, 1)).not.toBe(null);
  });
});

describe('four-bar', () => {
  const m: G.FourbarMech = { A: V(0, 0), D: V(10, 0), a: 3, b: 9, c: 8, branch: 1 };
  const nm: G.FourbarMech = { A: V(0, 0), D: V(10, 0), a: 7, b: 5, c: 6, branch: 1 };

  it('crank-rocker turns all the way', () => {
    expect(G.sweep(m, 720).full).toBe(true);
  });
  it('Grashof names it a crank rocker', () => {
    expect(G.grashof(m).type).toBe('crank rocker');
  });
  it('branch never teleports', () => {
    const sw = G.sweep(m, 720);
    let jump = 0;
    for (let i = 0; i < 720; i++) {
      const p = sw.poses[i] as G.FourbarPose, q = sw.poses[(i + 1) % 720] as G.FourbarPose;
      if (p && q) jump = Math.max(jump, G.dist(p.C, q.C));
    }
    expect(jump, 'max step ' + jump.toFixed(4)).toBeLessThan(0.1);
  });
  it('non-Grashof only rocks', () => {
    expect(G.sweep(nm, 720).full).toBe(false);
  });
  it('Grashof names it a triple rocker', () => {
    expect(G.grashof(nm).type).toBe('triple rocker');
  });
});

describe('parallelogram — the one that breaks with a fixed branch', () => {
  const m: G.FourbarMech = { A: V(0, 0), D: V(10, 0), a: 4, b: 10, c: 4, branch: 1 };
  const sw = G.sweep(m, 720);

  it('assembles at every crank angle', () => {
    let gaps = 0;
    for (let i = 0; i < 720; i++) if (!sw.poses[i]) gaps++;
    expect(gaps).toBe(0);
  });
  it('coupler stays level through a full turn', () => {
    let worst = 0;
    for (let i = 0; i < 720; i++) {
      const p = sw.poses[i];
      if (p) worst = Math.max(worst, Math.abs(G.wrap(G.couplerAngle(p as G.FourbarPose))) * R2D);
    }
    expect(worst, worst.toExponential(1) + '°').toBeLessThan(1e-6);
  });
  it('mechanical advantage is exactly 1', () => {
    const ma = G.advantageAt(sw, 120)!;
    expect(Math.abs(ma - 1)).toBeLessThan(1e-3);
  });
});

describe('force', () => {
  it('advantage peaks at a dead point', () => {
    const m: G.FourbarMech = { A: V(0, 0), D: V(10, 0), a: 3, b: 9, c: 8, branch: 1 };
    const sw = G.sweep(m, 720);
    let best = 0, bi = 0;
    for (let i = 0; i < 720; i++) {
      const a = G.advantageAt(sw, i);
      if (a !== null && isFinite(a) && a > best) { best = a; bi = i; }
    }
    expect(best).toBeGreaterThan(50);
    expect(G.toggleDeviation(sw.poses[bi] as G.FourbarPose) * R2D).toBeLessThan(1);
  });
});

describe('slider-crank', () => {
  function span(m: G.SliderMech) {
    const sw = G.sweep(m, 720);
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 720; i++) {
      const p = sw.poses[i] as G.SliderPose;
      if (p) { lo = Math.min(lo, p.t); hi = Math.max(hi, p.t); }
    }
    return hi - lo;
  }
  it('in-line stroke is exactly 2 x crank', () => {
    const s = span({ kind: 'slider', A: V(0, 0), a: 3, b: 9, e: 0, P0: V(0, 0), U: V(1, 0), branch: 1 });
    expect(Math.abs(s - 6), s.toFixed(6)).toBeLessThan(1e-6);
  });
  it('offset stroke is longer than 2 x crank', () => {
    const s = span({ kind: 'slider', A: V(0, 2), a: 3, b: 9, e: 0, P0: V(0, 0), U: V(1, 0), branch: 1 });
    expect(s, s.toFixed(4)).toBeGreaterThan(6.0001);
  });
});

/* Every generator puts the two ground pivots at the same height, and that
   makes the sweep's seed - the sample where the two assemblies are furthest
   apart - land on an exact tie between +theta and -theta. Whichever of the
   two wins decides which assembly the whole sweep tracks, so a difference in
   the last bit of a coordinate used to flip the entire mechanism to its
   mirror image. Found when snapping a length onto its own step grid changed
   D.x by 2e-15 and moved the coupler path by fourteen units. */
describe('the sweep picks an assembly, and keeps it', () => {
  const mk = (dx: number): G.FourbarMech =>
    ({ A: V(6, 4), D: V(dx, 4), a: 3.4, b: 12.8, c: 7.2, branch: 1 });
  function worstGap(m1: G.FourbarMech, m2: G.FourbarMech) {
    const s1 = G.sweep(m1, 480), s2 = G.sweep(m2, 480);
    let worst = 0;
    for (let i = 0; i < 480; i++) {
      const p = s1.poses[i] as G.FourbarPose, q = s2.poses[i] as G.FourbarPose;
      if (p && q) worst = Math.max(worst, G.dist(p.C, q.C));
    }
    return worst;
  }
  it('one ulp of ground length does not mirror the machine', () => {
    const w = worstGap(mk(16.4), mk(16.400000000000002));
    expect(w, w.toFixed(4) + ' apart').toBeLessThan(1e-6);
  });
  it('a real nudge still only moves it a little', () => {
    const w = worstGap(mk(16.4), mk(16.41));
    expect(w, w.toFixed(4) + ' apart').toBeLessThan(0.2);
  });
});
