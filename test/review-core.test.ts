/* Stage 0 / 1 / 1.5 reviewer pass - solver and generator core.

   Two halves. The `BUG:` block is the handoff: every test in it fails, and
   each one names one quantity that is derived twice with nothing comparing
   the derivations. The `guard:` block passes, and exists so the next change
   cannot quietly undo something the comment strip removed the prose for. */

import { describe, it, expect } from 'vitest';
import * as G from '../src/geom';
import * as LV from '../src/levels';
import * as B from '../src/build';

const N = 480;
const R2D = 180 / Math.PI, D2R = Math.PI / 180;

function mech(o: Partial<G.FourbarMech> & { d: number; Dy?: number }): G.FourbarMech {
  return { A: G.V(6, 4), D: G.V(6 + o.d, o.Dy === undefined ? 4 : o.Dy),
           a: o.a!, b: o.b!, c: o.c!, branch: o.branch === undefined ? 1 : o.branch };
}
function maxStep(sw: G.Sweep, n: number): number {
  let j = 0;
  for (let i = 0; i < n; i++) {
    const p = sw.poses[i] as G.FourbarPose, q = sw.poses[(i + 1) % n] as G.FourbarPose;
    if (p && q) j = Math.max(j, G.dist(p.C, q.C));
  }
  return j;
}
function atPark(L: LV.Level): LV.Pose | null {
  const i = ((Math.round((L.park || 0) / G.TAU * N) % N) + N) % N;
  return LV.sweepOf(L, N).poses[i];
}
function rotate(sw: LV.Sweep, k: number): LV.Sweep {
  const p: (LV.Pose | null)[] = new Array(sw.n);
  for (let i = 0; i < sw.n; i++) p[i] = sw.poses[(i + k) % sw.n];
  return { poses: p, n: sw.n, full: sw.full };
}
function journeyOK(L: LV.Level, sw: LV.Sweep): boolean {
  const j = LV.evaluate(L, sw).goals.find((x) => x.t === 'journey');
  return !!j && j.ok;
}

/* ================= BUG: sweep() does not define which assembly it returns ==== */

describe('BUG: `branch` names an assembly, so the sample count must not', () => {
  /* `branch` is the only handle anything has on which of the two assemblies a
     four-bar sits in. It is written by build.place() at n = 96, read by
     game.ts at n = 480 and by the geometry tests at n = 720. If sweep() does
     not return the same machine at every n, those three are three machines. */
  it('sweep(m, 480) and sweep(m, 960) describe the same machine', () => {
    const m = mech({ a: 2.718894641380757, b: 6.69637923873961,
                     c: 7.174655256327242, d: 6.116798029281199, Dy: 6.682064339052886 });
    const s1 = G.sweep(m, 480), s2 = G.sweep(m, 960);
    /* neither sweep is ambiguous in itself: both assemble everywhere, and
       neither hops - each is a clean, smooth, whole-turn assembly */
    expect(s1.full && s2.full, 'both sweeps assemble at every crank angle').toBe(true);
    expect(maxStep(s1, 480), 'the 480 sweep is smooth').toBeLessThan(0.15);
    expect(maxStep(s2, 960), 'the 960 sweep is smooth').toBeLessThan(0.08);
    let worst = 0, at = -1;
    for (let i = 0; i < 480; i++) {
      const d = G.dist((s1.poses[i] as G.FourbarPose).C, (s2.poses[i * 2] as G.FourbarPose).C);
      if (d > worst) { worst = d; at = i; }
    }
    expect(worst, 'far pin ' + worst.toFixed(3) + ' apart at sample ' + at +
      ' - the two sample counts track opposite assemblies').toBeLessThan(1e-9);
  });

  it('a mechanism from the generator’s own family does not hop mid-turn', () => {
    /* same-height ground pivots and lengths inside fourbarSolution()'s ranges */
    const m = mech({ a: 3.221390490978956, b: 7.742678606987211,
                     c: 5.7301350684138015, d: 10.257185162045062 });
    const step = maxStep(G.sweep(m, N), N);
    /* at 960 the same mechanism is smooth, so this is the walk failing, not
       the linkage genuinely flipping */
    expect(maxStep(G.sweep(m, 960), 960), 'smooth at 960').toBeLessThan(0.1);
    expect(step, 'far pin jumps ' + step.toFixed(3) + ' between adjacent samples of the ' +
      N + '-sample sweep the game renders and judges').toBeLessThan(0.2);
  });
});

describe('BUG: the far pin does not stay where the player dropped it', () => {
  /* build.place() decides `branch` by running sweep() at n = 96 and keeping
     the sign that puts C nearest the drop point. The game then re-solves at
     480. Same mechanism, same `branch`, different assembly. Reachable from
     the UI: `Dy` is an edit key, so the far post can legally sit off the
     A-D ground line. */
  it('mounting the rocker after an off-axis far post', () => {
    const bad: string[] = [];
    let tried = 0;
    for (let s = 0; s < 40; s++) {
      const L = LV.make('fourbar', 9, s * 31 + 5, []);
      if (!L.build || L.build.tray.indexOf('rocker') < 0 ||
          L.build.tray.indexOf('anchorD') < 0) continue;
      const sol = L.solution!, th = L.park || 0;
      B.place(L, 'crank', G.add(L.mech.A, G.polar(th, sol.a)), null, LV.setp);
      const p0 = atPark(L)!;
      B.place(L, 'coupler', G.add(p0.B, G.polar(sol.sag, sol.b)), p0, LV.setp);
      const dy = L.edit.find((e) => e.key === 'Dy');
      if (!dy) continue;
      B.place(L, 'anchorD', G.V(sol.Dx, Math.min(dy.max, sol.Dy + 2.5)), null, LV.setp);
      const p = atPark(L);
      if (!p) continue;
      const tip = (p as { C?: G.Vec; T?: G.Vec }).C || (p as { T: G.Vec }).T;
      B.place(L, 'rocker', tip, p, LV.setp);
      const q = atPark(L) as G.FourbarPose | null;
      tried++;
      if (!q || !q.C) continue;
      const moved = G.dist(q.C, tip);
      /* `c` is clamped to a 0.1 grid, so anything under ~0.15 is the grid */
      if (moved > 0.3) bad.push('s' + s + ' moved ' + moved.toFixed(2));
    }
    expect(tried, 'no level exercised the path').toBeGreaterThan(10);
    expect(bad, bad.length + ' of ' + tried + ' drops mirrored the machine: ' +
      bad.slice(0, 5).join(', ')).toHaveLength(0);
  });
});

/* ================= BUG: the observation window cannot always close ========== */

describe('BUG: a test run started anywhere on the cycle must be able to finish', () => {
  /* windowAt() sizes the window to the whole run. stepAlong() moves 2 indices
     a frame and reflects with k -> 2*(len-1) - k, which preserves parity, so
     the walk can only ever reach samples of one parity - and one end of the
     run has the other. count then tops out below need, windowFull() never
     returns true, and testDone() falls through to the frames > need + 200
     escape hatch: the progress bar stalls just short of full and the run
     takes three times as long. */
  function fills(sw: LV.Sweep, start: number): boolean {
    const cycle = LV.cycleOf(sw, start), w = LV.windowAt(sw, start);
    let i = start, dir = 1;
    for (let f = 1; f <= 4000; f++) {
      const from = i;
      const st = LV.stepAlong(cycle, sw.full, i, dir, 2);
      i = st.i; dir = st.dir;
      LV.observe(w, sw, from, i, dir);
      if (LV.windowFull(w)) return true;
    }
    return false;
  }
  it('the rocker on wrist d1 s36 closes its window from every parking spot', () => {
    const L = LV.make('wrist', 1, 36, []);
    LV.restoreSolution(L);
    const sw = LV.sweepOf(L, N);
    expect(sw.full, 'this level is meant to be a rocker').toBe(false);
    let stalled = 0, live = 0;
    for (let start = 0; start < sw.n; start++) {
      if (!sw.poses[start]) continue;
      live++;
      if (!fills(sw, start)) stalled++;
    }
    expect(stalled, stalled + ' of ' + live + ' parking spots never observe a whole cycle')
      .toBe(0);
  });
});

/* ================= BUG: journey() walks the array, not the machine ========== */

describe('BUG: the journey verdict must not depend on where the sample array starts', () => {
  /* evaluate() collects `pts` by walking indices 0..n-1, and journey() then
     models a rocker as reversing at the ENDS OF THAT ARRAY. For a run that
     wraps through index 0 - which happens whenever a four-bar's dead zone
     sits near theta = pi, and does for 9 of 720 generated levels - the array's
     ends are interior points of the travel, and its seam is a teleport across
     the whole stroke. cycleOf()/stepAlong() already got this right; journey()
     is the same bug, still live. Rotating the sample origin is a relabelling
     of the same physical motion, so no verdict may move. */
  it('a wrapping-run four-bar judges the same journey either way', () => {
    const L = LV.make('fourbar', 4, 131, []);
    LV.restoreSolution(L);
    const sw = LV.sweepOf(L, N);
    const run = G.runs(sw)[0];
    expect(sw.full, 'this level is meant to be a rocker').toBe(false);
    expect(run.indexOf(0) >= 0 && run.indexOf(N - 1) >= 0,
      'the run is meant to wrap the array').toBe(true);
    const path = run.map((i) => LV.tool(L, sw.poses[i]!));
    const g = L.goals.find((x) => x.t === 'journey')!;
    const bad: string[] = [];
    /* four zone sets, each a legal set of points on the machine's own path */
    ([[218, 169, 195, 100], [217, 82, 154, 122], [409, 233, 344, 180],
      [349, 264, 6, 259]] as number[][]).forEach((set) => {
      g.gates = set.map((f) => ({ x: path[f].x, y: path[f].y, r: 0.4 }));
      const asArray = journeyOK(L, sw);
      const asRun = journeyOK(L, rotate(sw, run[0]));
      if (asArray !== asRun)
        bad.push('[' + set.join(',') + '] array-order says ' + asArray +
                 ', travel-order says ' + asRun);
    });
    expect(bad, bad.join(' | ')).toHaveLength(0);
  });
});

/* ================= BUG: a goal that cannot fail ============================= */

describe('BUG: “crank turns all the way” must be able to be false', () => {
  /* sweepOf() hands back full = true unconditionally for kinds `crank` and
     `chain`, because a bare bar and a loose chain have a pose at every angle.
     So the `full` goal - the whole point of the Grashof concept - is
     satisfied by a machine with no loop in it at all. tightenJourney() then
     cannot see that the rocker is spare, because it only shrinks the journey
     zones, and the level ships already won. */
  it('an open chain does not satisfy a Grashof level', () => {
    const L = LV.make('grashof', 1, 1675708, []);
    expect(L.build!.tray, 'the rocker is meant to still be in the tray').toContain('rocker');
    expect(B.kindOf(L), 'nothing closes the loop yet').not.toBe('fourbar');
    const res = LV.evaluate(L, LV.sweepOf(L, N));
    const fullGoal = res.goals.find((x) => x.t === 'full');
    expect(fullGoal && fullGoal.ok,
      'an open chain was credited with turning all the way round').not.toBe(true);
    expect(res.solved, 'this level is solved before the player touches it').toBe(false);
  });

  it('no generated level arrives already solved', () => {
    /* levels.test.ts allows 2% of levels to start solved, which cannot go red
       for one bad level - and one bad level is a level that opens won. */
    const bad: string[] = [];
    LV.CONCEPTS.forEach((c) => {
      if (c.key === 'chain') return;
      for (let d = 1; d <= 9; d++) for (let s = 0; s < 25; s++) {
        const L = LV.make(c.key, d, s * 104729 + d * 37 + c.key.length, []);
        if (LV.evaluate(L, LV.sweepOf(L, N)).solved)
          bad.push(c.key + ' d' + d + ' seed ' + (s * 104729 + d * 37 + c.key.length));
      }
    });
    expect(bad, bad.join(' | ')).toHaveLength(0);
  });
});

/* ================= guards ================================================== */

describe('guard: the claims the comment strip removed', () => {
  it('wrap() lands in [-PI, PI), not (-PI, PI] as the docstring said', () => {
    expect(G.wrap(Math.PI)).toBe(-Math.PI);
    expect(G.wrap(-Math.PI)).toBe(-Math.PI);
    for (let k = -20; k <= 20; k++) {
      const t = k * 0.37 * G.TAU;
      const w = G.wrap(t);
      expect(w).toBeGreaterThanOrEqual(-Math.PI);
      expect(w).toBeLessThan(Math.PI);
      expect(Math.abs(Math.sin(w) - Math.sin(t))).toBeLessThan(1e-9);
      expect(Math.abs(Math.cos(w) - Math.cos(t))).toBeLessThan(1e-9);
    }
  });

  it('world space is y-up: a crank at +90 degrees puts its pin above its pivot', () => {
    expect(G.polar(Math.PI / 2, 3).y).toBeCloseTo(3, 12);
    const p = G.fourbar(mech({ a: 3, b: 9, c: 8, d: 10 }), Math.PI / 2)!;
    expect(p.B.y - p.A.y).toBeCloseTo(3, 9);
  });

  it('circleCircle returns a point on both circles, and the two signs mirror', () => {
    const rng = LV.mkrng(8);
    for (let k = 0; k < 400; k++) {
      const c1 = G.V(rng() * 10, rng() * 10), c2 = G.V(rng() * 10, rng() * 10);
      const r1 = 1 + rng() * 8, r2 = 1 + rng() * 8;
      const p = G.circleCircle(c1, r1, c2, r2, 1), q = G.circleCircle(c1, r1, c2, r2, -1);
      if (!p) { expect(q).toBe(null); continue; }
      expect(Math.abs(G.dist(p, c1) - r1)).toBeLessThan(1e-9);
      expect(Math.abs(G.dist(p, c2) - r2)).toBeLessThan(1e-9);
      /* the two solutions straddle the centre line, equidistant from it */
      const u = G.sub(c2, c1), L = Math.hypot(u.x, u.y);
      const side = (v: G.Vec) => ((v.x - c1.x) * u.y - (v.y - c1.y) * u.x) / L;
      expect(Math.abs(side(p) + side(q!))).toBeLessThan(1e-9);
    }
  });

  it('every pose the sweep emits satisfies its own link lengths', () => {
    const rng = LV.mkrng(77);
    for (let k = 0; k < 120; k++) {
      const d = 8 + rng() * 4, a = 2.4 + rng() * 1.2, c = 5.5 + rng() * 2.5;
      const b = Math.max(6, d - a + 0.6) + rng() * (d + a - 0.6 - Math.max(6, d - a + 0.6));
      const m = mech({ a, b, c, d });
      const sw = G.sweep(m, 240);
      for (let i = 0; i < 240; i++) {
        const p = sw.poses[i] as G.FourbarPose;
        if (!p) continue;
        expect(Math.abs(G.dist(p.A, p.B) - a)).toBeLessThan(1e-9);
        expect(Math.abs(G.dist(p.B, p.C) - b)).toBeLessThan(1e-9);
        expect(Math.abs(G.dist(p.C, p.D) - c)).toBeLessThan(1e-9);
      }
    }
  });

  it('runs() partitions the live samples into blocks contiguous mod n', () => {
    /* a run is contiguous MODULO n: a rocker whose dead zone sits near theta =
       pi wraps through index 0, and splitting it there is the bug stepAlong()
       was fixed for. The first mechanism below is exactly such a rocker. */
    /* d + a = 15 > b + c = 13, so it cannot reach round theta = pi and its one
       run wraps through index 0; |b - c| = 1 <= d - a = 7, so it does assemble
       at theta = 0 */
    const cases: G.FourbarMech[] = [mech({ a: 4, b: 7, c: 6, d: 11 })];
    const rng = LV.mkrng(101);
    for (let k = 0; k < 60; k++) {
      const d = 8 + rng() * 4, a = 2.4 + rng() * 1.2, c = 5.5 + rng() * 2.5;
      const b = Math.max(6, d - a + 0.6) + rng() * (d + a - 0.6 - Math.max(6, d - a + 0.6));
      cases.push(mech({ a, b, c, d }));
    }
    let sawWrap = false;
    cases.forEach((m) => {
      const n = 240, sw = G.sweep(m, n), rs = G.runs(sw);
      const seen = new Set<number>();
      rs.forEach((r) => {
        for (let i = 1; i < r.length; i++) expect((r[i - 1] + 1) % n).toBe(r[i]);
        if (r.length > 1 && r.indexOf(0) > 0) sawWrap = true;
        r.forEach((i) => {
          expect(sw.poses[i], 'a run holds a sample that does not assemble').toBeTruthy();
          expect(seen.has(i), 'sample ' + i + ' is in two runs').toBe(false);
          seen.add(i);
        });
      });
      let live = 0;
      for (let i = 0; i < n; i++) if (sw.poses[i]) live++;
      expect(seen.size, 'runs() dropped a live sample').toBe(live);
    });
    expect(sawWrap, 'no case exercised a run that wraps index 0').toBe(true);
  });

  it('the slider rod keeps its length, and an in-line stroke is exactly 2 x crank', () => {
    const rng = LV.mkrng(12);
    for (let k = 0; k < 200; k++) {
      const a = 1 + rng() * 4, b = a + 2 + rng() * 6, Ay = rng() * 6;
      const m: G.SliderMech = { kind: 'slider', A: G.V(7, Ay), a, b, e: 0,
                                P0: G.V(0, 0), U: G.V(1, 0), branch: 1 };
      const sw = G.sweep(m, 720);
      let lo = 1e9, hi = -1e9, any = false;
      for (let i = 0; i < 720; i++) {
        const p = sw.poses[i] as G.SliderPose;
        if (!p) continue;
        any = true;
        expect(Math.abs(G.dist(p.S, p.B) - b), 'rod length drifts').toBeLessThan(1e-9);
        expect(Math.abs(p.S.y - m.P0.y), 'slider left its rail').toBeLessThan(1e-9);
        lo = Math.min(lo, p.t); hi = Math.max(hi, p.t);
      }
      /* only a mechanism that assembles all the way round has a full stroke */
      if (any && sw.full) expect(hi - lo).toBeGreaterThanOrEqual(2 * a - 1e-9);
    }
    const inline: G.SliderMech = { kind: 'slider', A: G.V(0, 0), a: 3, b: 9, e: 0,
                                   P0: G.V(0, 0), U: G.V(1, 0), branch: 1 };
    const sw = G.sweep(inline, 720);
    let lo = 1e9, hi = -1e9;
    for (let i = 0; i < 720; i++) {
      const p = sw.poses[i] as G.SliderPose;
      if (p) { lo = Math.min(lo, p.t); hi = Math.max(hi, p.t); }
    }
    expect(Math.abs(hi - lo - 6)).toBeLessThan(1e-9);
  });

  it('a parallelogram holds its coupler level, and a k = 0 wrist holds the hand level', () => {
    const sw = G.sweep(mech({ a: 4, b: 10, c: 4, d: 10 }), 720);
    let worst = 0;
    for (let i = 0; i < 720; i++) {
      const p = sw.poses[i] as G.FourbarPose;
      if (p) worst = Math.max(worst, Math.abs(G.wrap(G.couplerAngle(p))) * R2D);
    }
    expect(worst, worst.toExponential(1) + ' degrees').toBeLessThan(1e-6);

    const L = LV.make('wrist', 3, 4242, []);
    LV.restoreSolution(L);
    L.wrist!.k = 0; L.wrist!.off = 0.4;
    const s2 = LV.sweepOf(L, N);
    let spread = 0;
    for (let i = 0; i < s2.n; i++) {
      const p = s2.poses[i];
      if (p) spread = Math.max(spread, Math.abs(G.wrap(LV.platformAngle(L, p) - 0.4)));
    }
    expect(spread * R2D, 'k = 0 must pin the hand to a fixed world angle').toBeLessThan(1e-9);
  });

  it('GEN.grashof really emits a crank-rocker: s + l < p + q, crank shortest', () => {
    for (let s = 0; s < 30; s++) {
      const L = LV.make('grashof', 4, s * 7919 + 11, []);
      LV.restoreSolution(L);
      const gr = G.grashof(L.mech as unknown as G.FourbarMech);
      expect(gr.sum, 'seed ' + s).toBeLessThan(gr.other);
      expect(gr.shortest, 'seed ' + s).toBe('crank');
      expect(LV.sweepOf(L, N).full, 'seed ' + s).toBe(true);
    }
  });

  it('rocker swing is unwrapped: rotating the whole machine does not change it', () => {
    /* atan2 cuts at +-180. Turning the mechanism about its own crank pivot
       walks the output angle across that cut without changing the motion. */
    const bad: string[] = [];
    for (let s = 0; s < 12; s++) {
      const L = LV.make('fourbar', 2, s * 613 + 7, []);
      LV.restoreSolution(L);
      const base = LV.evaluate(L, LV.sweepOf(L, 960)).stats.rock;
      if (base === null) continue;
      for (let k = 1; k < 6; k++) {
        const M = LV.make('fourbar', 2, s * 613 + 7, []);
        LV.restoreSolution(M);
        const phi = k * 60 * D2R;
        const v = G.sub(M.mech.D!, M.mech.A);
        M.mech.D = G.add(M.mech.A, G.polar(G.ang(v) + phi, Math.hypot(v.x, v.y)));
        const rot = LV.evaluate(M, LV.sweepOf(M, 960)).stats.rock!;
        if (Math.abs(rot - base) > 1.5)
          bad.push('seed ' + s + ' at ' + (k * 60) + ' deg: ' +
                   base.toFixed(1) + ' vs ' + rot.toFixed(1));
      }
    }
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
  });
});

describe('guard: the one length that really is stored twice', () => {
  /* `e` is the slide height and `P0.y` is the same number. geom.slider() only
     ever reads P0, so if the two drift apart the panel and the drag handle
     both read a height the machine is not using. setp('e') is the only thing
     keeping them equal - and build.place('rail') goes through it. */
  it('L.mech.e and L.mech.P0.y agree through every door that writes either', () => {
    const L = LV.make('slider', 3, 4242, []);
    expect(L.mech.e).toBe(L.mech.P0!.y);
    LV.restoreSolution(L);
    expect(L.mech.e).toBe(L.mech.P0!.y);
    LV.setp(L, 'e', 3.7);
    expect(L.mech.e).toBe(3.7);
    expect(L.mech.P0!.y).toBe(3.7);

    const M = LV.make('slider', 9, 99, []);
    const sol = M.solution!;
    B.place(M, 'crank', G.add(M.mech.A, G.polar(M.park || 0, sol.a)), null, LV.setp);
    const p = atPark(M)!;
    B.place(M, 'coupler', G.add(p.B, G.polar(sol.sag, sol.b)), p, LV.setp);
    B.place(M, 'rail', G.V(M.mech.A.x, sol.e), p, LV.setp);
    expect(M.mech.e).toBe(M.mech.P0!.y);
  });
});

describe('guard: the carrier goes where it was dropped', () => {
  /* place('carrier') inverts couplerPoint() by hand - ang(drop - B) minus the
     coupler angle, in degrees, snapped to a 2-degree grid. Nothing else
     compares the inverse with the forward map. */
  it('place(carrier) then tool() round-trips to the drop point', () => {
    const bad: string[] = [];
    for (let s = 0; s < 25; s++) {
      const L = LV.make('coupler', 9, s * 313 + 5, []);
      if (!L.build || L.build.tray.indexOf('carrier') < 0) continue;
      const sol = L.solution!, th = L.park || 0;
      B.ROLES.forEach((r) => {
        if (r === 'carrier' || L.build!.tray.indexOf(r) < 0 || !B.ready(L, r)) return;
        const p = atPark(L);
        let at: G.Vec;
        if (r === 'crank') at = G.add(L.mech.A, G.polar(th, sol.a));
        else if (r === 'anchorD') at = G.V(sol.Dx, sol.Dy);
        else if (!p) return;
        else if (r === 'coupler') at = G.add(p.B, G.polar(sol.sag, sol.b));
        else at = (p as { C?: G.Vec }).C || p.B;
        B.place(L, r, at, p, LV.setp);
      });
      const p = atPark(L);
      if (!p || !(p as { C?: G.Vec }).C) continue;
      const drop = G.add(p.B, G.polar(G.couplerAngle(p as { B: G.Vec; C: G.Vec }) + 0.7, 3.0));
      if (!B.place(L, 'carrier', drop, p, LV.setp).ok) continue;
      const q = atPark(L)!;
      const back = LV.tool(L, q);
      /* cpr snaps to 0.1 and cpphi to 2 degrees, so 3.0 * 1 degree of arc is
         the grid; anything past that is the map and its inverse disagreeing */
      const off = G.dist(back, drop);
      if (off > 0.12) bad.push('seed ' + s + ': ' + off.toFixed(3) + ' off');
    }
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
  });
});
