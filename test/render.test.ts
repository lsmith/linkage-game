/* The renderer, checked against the solver.

   Every joint position exists twice in this project: `geom.ts` computes where
   it is, and the renderer places a sprite there by a completely different
   route — a rotation inside a y-flipped container. Those two derivations
   disagreed by a sign for two stages, and every bar in the game was drawn
   mirrored about its own pivot, because nothing compared them.

   So: compare them. pixi resolves container transforms without a GPU, which
   makes this an ordinary unit test rather than a screenshot. */

import { describe, it, expect } from 'vitest';
import { Container } from 'pixi.js';
import * as G from '../src/geom';
import * as LV from '../src/levels';
import { frameBar } from '../src/render/scene';

const TEXH = 64;          /* stands in for the bar texture's height */
const W = 0.5;            /* bar width in world units, as game.ts draws them */

/** the camera game.ts installs: world -> screen, y up becomes y down */
function world(s: number, tx: number, ty: number) {
  const c = new Container();
  c.position.set(tx, ty);
  c.scale.set(s, -s);
  return c;
}
const toScreen = (s: number, tx: number, ty: number, p: G.Vec) =>
  ({ x: p.x * s + tx, y: p.y * -s + ty });

/** where the far cap of a bar drawn P->Q actually lands on screen */
function drawnEnd(w: Container, P: G.Vec, Q: G.Vec) {
  const box = new Container();
  w.addChild(box);
  frameBar(box, P, Q, W, TEXH);
  /* rod() spans the sprite from local -H/2 to len*(H/w) + H/2; the shaft's
     far end — the joint the next bar is pinned to — is at len*(H/w). */
  return box.toGlobal({ x: G.dist(P, Q) * TEXH / W, y: 0 });
}

describe('a bar is drawn where the solver says it is', () => {
  const w = world(37, 210, 640);

  it('lands on Q for every direction round the circle', () => {
    const P = { x: 3, y: 4 };
    for (let deg = 0; deg < 360; deg += 15) {
      const a = deg * Math.PI / 180;
      const Q = G.add(P, G.polar(a, 5.7));
      const got = drawnEnd(w, P, Q), want = toScreen(37, 210, 640, Q);
      expect(got.x, deg + '° x').toBeCloseTo(want.x, 4);
      expect(got.y, deg + '° y').toBeCloseTo(want.y, 4);
    }
  });

  /* The bug that shipped: at 90° the bar pointed at the ground while its pin,
     its lantern and its path all pointed at the sky. Mirroring is invisible
     at 0° and 180°, which is exactly why eyeballing it was not enough. */
  it('a bar pointing straight up is not drawn pointing straight down', () => {
    const P = { x: 0, y: 0 }, up = { x: 0, y: 5 };
    const got = drawnEnd(w, P, up);
    expect(got.y).toBeLessThan(toScreen(37, 210, 640, P).y);   /* higher on screen */
    expect(got.y).toBeCloseTo(toScreen(37, 210, 640, up).y, 4);
  });

  it('the painted face stays towards the sky, so the light never comes from below', () => {
    /* box-local -y is the top of the texture; on screen it must sit above the
       bar's own centre line for any bar that is not pointing straight down */
    [0, 30, 60, 89].forEach((deg) => {
      const a = deg * Math.PI / 180;
      const P = { x: 0, y: 0 }, Q = G.add(P, G.polar(a, 4));
      const box = new Container();
      w.addChild(box);
      frameBar(box, P, Q, W, TEXH);
      const mid = box.toGlobal({ x: 2 * TEXH / W, y: 0 });
      const top = box.toGlobal({ x: 2 * TEXH / W, y: -TEXH / 2 });
      expect(top.y, deg + '°').toBeLessThan(mid.y);
    });
  });

  /* The four-bar is the real test: three bars drawn independently have to meet
     at the two pins the solver put them at. Mirrored bars each start in the
     right place, so only closure catches them. */
  it('a four-bar closes: every bar ends where the next one begins', () => {
    const L = LV.make('grashof', 4, 4242, LV.CONCEPTS.map((c) => c.key));
    LV.restoreSolution(L);                 /* the seam is in the assembled machine */
    const sw = LV.sweepOf(L, 120);
    let checked = 0;
    for (let i = 0; i < sw.n; i += 7) {
      const p = sw.poses[i];
      if (!p || !p.C || !p.D) continue;
      checked++;
      const chain: [G.Vec, G.Vec][] = [[p.A, p.B], [p.B, p.C], [p.C, p.D]];
      const ends = chain.map(([a, b]) => drawnEnd(w, a, b));
      /* bar 1 ends where bar 2 starts, bar 2 ends where bar 3 starts */
      expect(ends[0].x).toBeCloseTo(toScreen(37, 210, 640, p.B).x, 4);
      expect(ends[0].y).toBeCloseTo(toScreen(37, 210, 640, p.B).y, 4);
      expect(ends[1].x).toBeCloseTo(toScreen(37, 210, 640, p.C).x, 4);
      expect(ends[1].y).toBeCloseTo(toScreen(37, 210, 640, p.C).y, 4);
      expect(ends[2].x).toBeCloseTo(toScreen(37, 210, 640, p.D).x, 4);
      expect(ends[2].y).toBeCloseTo(toScreen(37, 210, 640, p.D).y, 4);
    }
    expect(checked).toBeGreaterThan(8);
  });
});
