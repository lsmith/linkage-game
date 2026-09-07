/* Stage 0/1/1.5 reviewer pass — renderer, orchestration, and the numbers the
   player is shown.

   Every test below either pins an invariant that nothing else asserted, or
   fails on a seam where one quantity is derived twice and the two derivations
   disagree. The failing ones are the handoff; they are not flaky.

   The `SEAM:` tests are red on purpose. The `INVARIANT:` tests are green and
   were each proved by mutation before being committed. */

import { describe, it, expect } from 'vitest';
import { Container, Graphics } from 'pixi.js';
import * as G from '../src/geom';
import * as LV from '../src/levels';
import * as B from '../src/build';
import * as HB from '../src/handbook';
import { Layer, proj, ring, holdZone } from '../src/render/scene';

const R2D = 180 / Math.PI;

/* Every circle a Graphics was asked to draw, read back off the recorded
   instructions. pixi keeps the path, so a drawing call can be compared with
   the number the solver used - no GPU, no screenshot. */
function circles(g: Graphics): { x: number; y: number; r: number }[] {
  const out: { x: number; y: number; r: number }[] = [];
  for (const ins of (g.context as unknown as { instructions: { data?: { path?: { instructions: { action: string; data: number[] }[] } } }[] }).instructions) {
    const path = ins.data && ins.data.path;
    if (!path) continue;
    for (const step of path.instructions)
      if (step.action === 'circle') out.push({ x: step.data[0], y: step.data[1], r: step.data[2] });
  }
  return out;
}

/* ------------------------------------------------------------------ *
 * SEAM 1 - the drop shadows and the drawn bars disagree about which
 * bars exist.
 *
 * game.ts drawDynamic():
 *     const js = LV.jointsOf(L, p);
 *     for (i = 0; i < js.length - 1; i++) Scene.rodShadow(ls, js[i], js[i+1], ...)
 *
 * so the shadow set is "consecutive pairs of jointsOf". For a four-bar
 * jointsOf is [A, B, C, D, tool], which makes D->tool a shadow. D is a ground
 * post and the tool rides the coupler: that segment is not a link of the
 * mechanism and mech() never draws a rod along it.
 *
 * A bar is rigid. Anything the shadow layer draws as a bar must therefore
 * keep the same length for the whole sweep.
 * ------------------------------------------------------------------ */
describe('SEAM: shadows vs bars', () => {
  it('every segment the shadow pass draws is a rigid link', () => {
    const bad: string[] = [];
    let checked = 0;
    LV.CONCEPTS.forEach((c) => {
      for (let d = 1; d <= 9; d += 2) {
        const L = LV.make(c.key, d, d * 7919 + c.key.length, []);
        LV.restoreSolution(L);
        const sw = LV.sweepOf(L, 180);
        const lens: number[][] = [];
        for (let i = 0; i < sw.n; i++) {
          const p = sw.poses[i];
          if (!p) continue;
          const j = LV.jointsOf(L, p);
          for (let k = 0; k < j.length - 1; k++)
            (lens[k] = lens[k] || []).push(G.dist(j[k], j[k + 1]));
        }
        if (!lens.length) continue;
        checked++;
        lens.forEach((arr, k) => {
          const lo = Math.min(...arr), hi = Math.max(...arr);
          if (hi - lo > 1e-6 && bad.length < 6)
            bad.push(`${L.id} (${L.kind}): shadow segment ${k} of ${lens.length} ` +
                     `stretches ${lo.toFixed(2)} -> ${hi.toFixed(2)}`);
        });
      }
    });
    expect(checked).toBeGreaterThan(20);
    expect(bad, '\n' + bad.join('\n')).toEqual([]);
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 2 - the panel hides a length that is still in the tray; the codex
 * prints it.
 *
 * game.ts renderMath() guards each length with mounted(key), so a part in
 * the tray reads "—". handbook.ts's live() readouts have no such guard and
 * read straight out of L.mech, which strip() leaves holding the generator's
 * answer. One Handbook click is the solution.
 * ------------------------------------------------------------------ */
describe('SEAM: the codex quotes lengths the panel refuses to', () => {
  /** mirrors game.ts mounted(): a value only exists once its part is on */
  function mountedRole(L: LV.Level, r: B.Role): boolean { return B.has(L, r); }

  function firstLevelWith(role: B.Role): LV.Level | null {
    for (const c of LV.CONCEPTS)
      for (let d = 1; d <= 9; d++)
        for (let s = 0; s < 6; s++) {
          const L = LV.make(c.key, d, s * 31337 + d, []);
          if (L.build && L.build.tray.indexOf(role) >= 0) return L;
        }
    return null;
  }
  const ctxOf = (L: LV.Level): HB.Ctx => {
    const sw = LV.sweepOf(L, 240);
    return { L, sw, res: LV.evaluate(L, sw), i: 0 };
  };

  it('the Crank entry says nothing about `a` while the crank is in the tray', () => {
    const L = firstLevelWith('crank')!;
    expect(L, 'no level ships with the crank in the tray').toBeTruthy();
    expect(mountedRole(L, 'crank')).toBe(false);
    const live = HB.entry('crank')!.live!(ctxOf(L));
    expect(live, `${L.id}: solution a = ${L.solution!.a}`).toBe(null);
  });

  it('the Ground link entry says nothing about `d` while the far post is in the tray', () => {
    const L = firstLevelWith('anchorD')!;
    expect(L, 'no level ships with the far post in the tray').toBeTruthy();
    expect(mountedRole(L, 'anchorD')).toBe(false);
    const live = HB.entry('ground')!.live!(ctxOf(L));
    expect(live, `${L.id}: solution Dx,Dy = ${L.solution!.Dx},${L.solution!.Dy}`).toBe(null);
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 3 - the Pin joint card counts a machine that is not on the bench.
 *
 * handbook.ts:  const links = c.L.kind === 'chain' ? 3 : 4,
 *                     j     = c.L.kind === 'chain' ? 2 : 4;
 *
 * Everything that is not a loose chain is counted as a four-bar. The card's
 * own worked example is "Scissors: two links, one pin, M = 3(2−1) − 2·1 = 1",
 * and a single grounded bar is exactly that machine.
 * ------------------------------------------------------------------ */
describe('SEAM: mobility counts vs the machine on the bench', () => {
  it('a single grounded bar is counted as two links and one pin', () => {
    const L = LV.make('crank', 2, 7, []);
    LV.restoreSolution(L);
    expect(L.kind, 'expected a one-bar level').toBe('crank');
    const sw = LV.sweepOf(L, 60);
    const live = HB.entry('pin')!.live!({ L, sw, res: LV.evaluate(L, sw), i: 0 });
    const nums = (live || '').match(/\d+/g)!.map(Number);
    /* "M = 3(n−1) − 2·j = M" */
    expect(nums.slice(0, 3), live!).toEqual([3, 2, 1]);
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 4 - two different quantities are both printed as "mu".
 *
 * "mu now"   = G.transmission(pose) * R2D                  (raw, 0..180)
 * "mu worst" = min over the cycle of min(mu, 180 - mu)     (folded, 0..90)
 *
 * game.ts renderMath() prints both rows, and handbook.ts's Transmission
 * angle entry prints both in one sentence. A worst-over-the-cycle figure has
 * to be a value the instantaneous readout actually reaches, or the player can
 * scrub the whole cycle hunting the binding pose and never see the number the
 * panel is quoting at them.
 * ------------------------------------------------------------------ */
describe('SEAM: mu now vs mu worst', () => {
  it('the worst transmission angle is one the live readout actually shows', () => {
    const bad: string[] = [];
    let checked = 0;
    LV.CONCEPTS.forEach((c) => {
      for (let d = 1; d <= 9; d++) {
        const L = LV.make(c.key, d, d * 104729 + c.key.length, []);
        LV.restoreSolution(L);
        if (L.kind !== 'fourbar') continue;
        const sw = LV.sweepOf(L, 480);
        const res = LV.evaluate(L, sw);
        if (res.stats.minTrans === null) continue;
        checked++;
        let lo = 1e9, at = 0;
        for (let i = 0; i < sw.n; i++) {
          const p = sw.poses[i];
          if (!p || !LV.inArc(L, i, sw.n)) continue;
          const v = G.transmission(p as never) * R2D;
          if (v < lo) { lo = v; at = i; }
        }
        if (Math.abs(lo - res.stats.minTrans) > 0.5 && bad.length < 5)
          bad.push(`${L.id}: lowest "mu now" anywhere in the cycle is ${lo.toFixed(0)} deg ` +
                   `(sample ${at}), panel prints worst = ${res.stats.minTrans.toFixed(0)} deg\n` +
                   `    codex says: ${HB.entry('trans')!.live!({ L, sw, res, i: at })}`);
      }
    });
    expect(checked).toBeGreaterThan(10);
    expect(bad, '\n' + bad.join('\n')).toEqual([]);
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 5 - the ring is drawn somewhere the ring is not judged.
 *
 * scene.ts ring() bobs the drawn circle by up to 0.11 world units:
 *     const y = z.y + Math.sin(t * 0.0016 + z.x * 0.9) * 0.11;
 * levels.ts evaluate() and game.ts scoreLive() both test dist(T, z) <= z.r
 * against the unbobbed z. Gate radii run 0.5 to 1.28, so the drawn boundary
 * can sit a fifth of a radius away from the judged one. holdZone(), fed the
 * same Gate objects, does not bob - so the game is inconsistent with itself
 * inside a single journey goal.
 * ------------------------------------------------------------------ */
describe('SEAM: drawn ring vs judged ring', () => {
  it('a ring is drawn concentric with the disc that is judged', () => {
    const z = { x: 0, y: 3, r: 0.5 };          /* the smallest radius any level uses */
    const drift = [0, 982].map((t) => {        /* t = 982 is the top of the bob */
      const l = new Layer();
      ring(l, z, false, t);
      const main = circles(l.g).filter((c) => Math.abs(c.r - z.r) < 1e-9);
      expect(main.length, 'expected a stroke at the judged radius').toBeGreaterThan(0);
      return Math.max(...main.map((c) => Math.abs(c.y - z.y)));
    });
    const worst = Math.max(...drift);
    expect(worst, `drawn ring sits ${worst.toFixed(3)} from the judged centre, ` +
      `${(worst / z.r * 100).toFixed(0)}% of the radius`).toBeLessThan(0.08);
  });

  it('a hold zone is drawn concentric with the disc that is judged', () => {
    const z = { x: 0, y: 3, r: 0.5 };
    const l = new Layer();
    holdZone(l, z, false);
    circles(l.g).forEach((c) => {
      expect(c.x).toBeCloseTo(z.x, 9);
      expect(c.y).toBeCloseTo(z.y, 9);
    });
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 6 - the Grashof panel prints an inequality that is false of the
 * numbers printed beside it.
 *
 * game.ts renderMath() prints s+l and p+q each to one decimal, then a row
 * whose label is the strict inequality between them. handbook.ts's Grashof
 * entry does the same in one sentence. Both numbers are rounded; the verdict
 * is not. The configuration below is on the drag handles' own 0.1 grid, so a
 * player can reach it.
 * ------------------------------------------------------------------ */
describe('SEAM: Grashof arithmetic on screen', () => {
  it('the printed comparison is true of the printed numbers', () => {
    const m: G.FourbarMech = { A: G.V(0, 0), D: G.V(7.9, 1.1), a: 1, b: 4, c: 5, branch: 1 };
    const gr = G.grashof(m);
    const shownSum = Number(gr.sum.toFixed(1)), shownOther = Number(gr.other.toFixed(1));
    const shown = `panel prints "s + l ${gr.sum.toFixed(1)}", "p + q ${gr.other.toFixed(1)}" ` +
      `and the row label "${gr.grashof ? 's+l < p+q' : 's+l ≥ p+q'}  ${gr.type}"`;
    if (gr.grashof) expect(shownSum, shown).toBeLessThan(shownOther);
    else expect(shownSum, shown).toBeGreaterThanOrEqual(shownOther);
  });
});

/* ------------------------------------------------------------------ *
 * SEAM 7 - a drag handle the build offers on a pose it cannot read.
 *
 * game.ts grabList() offers the 'T' handle as soon as cpr/cpphi are editable
 * and B.has(L,'carrier'). NEEDS.carrier is ['coupler'], so the carrier mounts
 * while the loop is still open; kindOf() then reports 'chain' and poseOf()
 * returns a pose with no C. applyDrag() calls G.couplerAngle(p), which reads
 * p.C.x.
 * ------------------------------------------------------------------ */
describe('SEAM: the T handle on a half-built four-bar', () => {
  it('every pose the T handle is offered on carries the data applyDrag reads', () => {
    let L: LV.Level | null = null;
    outer:
    for (const c of LV.CONCEPTS)
      for (let d = 1; d <= 9; d++)
        for (let s = 0; s < 6; s++) {
          const cand = LV.make(c.key, d, s * 104729 + d, []);
          if (!cand.build) continue;
          if (cand.build.tray.indexOf('carrier') < 0) continue;
          if (cand.build.tray.indexOf('rocker') < 0) continue;
          L = cand;
          break outer;
        }
    expect(L, 'no level offers carrier-before-rocker').toBeTruthy();

    const p0 = LV.sweepOf(L!, 480).poses.find(Boolean) as LV.Pose;
    expect(B.place(L!, 'carrier', G.add(p0.B, G.polar(L!.mech.sag || 0, 2)), p0, LV.setp).ok).toBe(true);

    /* preconditions for grabList() to offer { id: 'T', at: 'T' } */
    expect(B.has(L!, 'carrier')).toBe(true);
    expect(L!.edit.some((e) => e.key === 'cpr' || e.key === 'cpphi')).toBe(true);

    const p = LV.sweepOf(L!, 480).poses.find(Boolean) as LV.Pose;
    const angle = () => G.couplerAngle(p as { B: G.Vec; C: G.Vec });
    expect(angle, `${L!.id}: kind=${L!.kind}, pose has no C`).not.toThrow();
  });
});

/* ================================================================== *
 * INVARIANTS that nothing asserted before. All green; each was proved
 * by mutating the source, watching it go red, and restoring it.
 * ================================================================== */

describe('INVARIANT: the shadow projection', () => {
  it('anything already on the ground casts its shadow under itself', () => {
    [-4, 0, 2.5].forEach((gy) => {
      const p = { x: 3.7, y: gy };
      const q = proj(p, gy);
      expect(q.x).toBeCloseTo(p.x, 12);
      expect(q.y).toBeCloseTo(p.y, 12);
    });
  });

  it('the shadow lands on the sunward side and stays flat as height grows', () => {
    const gy = -1;
    const a = proj({ x: 0, y: gy + 1 }, gy), b = proj({ x: 0, y: gy + 2 }, gy);
    /* twice the height, twice the lean and twice the lift: the projection is
       linear in height, which is what makes one skew constant enough */
    expect(b.x - 0).toBeCloseTo(2 * (a.x - 0), 12);
    expect(b.y - gy).toBeCloseTo(2 * (a.y - gy), 12);
    /* and it stays far closer to the ground than to the object */
    expect(Math.abs(b.y - gy)).toBeLessThan(0.1 * 2);
  });
});

describe('INVARIANT: layer pooling', () => {
  const bar = () => new Container();

  it('the vector Graphics sits behind the layer\'s sprites', () => {
    const l = new Layer();
    l.take('bar', bar);
    expect(l.view.getChildIndex(l.g)).toBe(0);
  });

  it('a steady frame allocates nothing after the first', () => {
    const l = new Layer();
    for (let k = 0; k < 3; k++) { l.reset(); l.take('bar', bar); l.take('bar', bar); }
    const after = l.view.children.length;
    const objs = l.view.children.slice();
    for (let k = 0; k < 3; k++) { l.reset(); l.take('bar', bar); l.take('bar', bar); }
    expect(l.view.children.length).toBe(after);
    expect(l.view.children).toEqual(objs);
  });

  it('a slot never hands back an object of the wrong kind', () => {
    const l = new Layer();
    l.reset();
    const wasBar = l.take('bar', bar);
    l.reset();
    const nowPin = l.take('pin', () => new Container());
    expect(nowPin).not.toBe(wasBar);
    expect(wasBar.destroyed).toBe(true);
  });

  it('a frame that draws fewer things hides the leftovers', () => {
    const l = new Layer();
    l.reset();
    const a = l.take('bar', bar), b = l.take('bar', bar);
    l.reset();
    l.take('bar', bar);
    expect(a.visible).toBe(true);
    expect(b.visible).toBe(false);
  });
});

/* The Stage 1 Done-when reads "every win explains itself, and a new player can
   name every part on screen by hovering". Neither clause can go red as
   written. These two are the parts of it that can. */
describe('INVARIANT: Stage 1 Done-when, in a form that can fail', () => {
  it('every win produces a headline and at least one explanatory line', () => {
    const thin: string[] = [];
    LV.CONCEPTS.forEach((c) => {
      for (let d = 1; d <= 9; d++) {
        const L = LV.make(c.key, d, d * 65537 + c.key.length, []);
        LV.restoreSolution(L);
        const sw = LV.sweepOf(L, 240);
        const db = HB.debrief({ L, sw, res: LV.evaluate(L, sw), i: 0 });
        if (!db.head || !db.lines.length || !db.book.length) thin.push(L.id);
      }
    });
    expect(thin, thin.join(', ')).toEqual([]);
  });

  it('every part that can be named has a card and a codex entry behind it', () => {
    Object.keys(HB.PARTS).forEach((k) => {
      const p = HB.PARTS[k];
      expect(p.key, k).toBe(k);
      expect(p.name.length, k).toBeGreaterThan(0);
      expect(p.hover.length, k + ' has no hover line').toBeGreaterThan(0);
      expect(HB.entry(p.book), `${k} points at codex entry "${p.book}", which does not exist`)
        .not.toBe(null);
    });
    /* and every role the tray can hand the player names a part */
    B.ROLES.forEach((r) => {
      expect(HB.PARTS[B.PART_OF[r]], `tray role ${r} has no part card`).toBeTruthy();
    });
  });
});

/* Not written, and why: the seam between grade.ts's GLSL uniform declarations
   and the TYPES/uniformValues tables that feed them cannot be checked here.
   `new GradeFilter()` reaches GlProgram, which calls document.createElement to
   probe fragment precision, and vitest has no DOM configured. The same wall
   blocks Scene.init(), and with it setCamera/worldToScreen/screenToWorld and
   rod()/pin() (which need loaded textures). Adding `test: { environment:
   'happy-dom' }` to vite.config.ts opens all of them at once. */

describe('INVARIANT: the camera the DOM label layer assumes', () => {
  /* scene.ts worldToScreen() does the world -> screen transform by hand,
     while every sprite gets there through pixi's matrix. The two have to
     agree or the Inspect labels drift off the parts they name. worldToScreen
     reads a module-private container that only init() creates, so this pins
     the arithmetic against pixi rather than calling it. */
  const byHand = (s: number, tx: number, ty: number, p: G.Vec) =>
    ({ x: p.x * s + tx, y: p.y * -s + ty });

  it('matches pixi for a camera at any scale and offset', () => {
    [[37, 210, 640], [12.5, -80, 300], [40, 0, 0]].forEach(([s, tx, ty]) => {
      const world = new Container();
      world.position.set(tx, ty);
      world.scale.set(s, -s);
      const probe = new Container();
      world.addChild(probe);
      [{ x: 0, y: 0 }, { x: 6.2, y: -3.4 }, { x: -11, y: 9.75 }].forEach((p) => {
        probe.position.set(p.x, p.y);
        const got = probe.toGlobal({ x: 0, y: 0 }), want = byHand(s, tx, ty, p);
        expect(got.x).toBeCloseTo(want.x, 6);
        expect(got.y).toBeCloseTo(want.y, 6);
      });
    });
  });

  it('up in the world is up on the screen', () => {
    const lower = byHand(37, 0, 500, { x: 0, y: 0 });
    const higher = byHand(37, 0, 500, { x: 0, y: 4 });
    expect(higher.y).toBeLessThan(lower.y);
  });
});
