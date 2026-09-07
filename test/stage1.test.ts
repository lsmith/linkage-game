/* Stage 1: the sustained observation window, and the naming content.

   The window is the piece that can silently produce a plausible wrong answer
   - judge one frame too early and the whole redesign is back to v1's lucky
   instant - so it gets the assertions. */

import { describe, it, expect } from 'vitest';
import * as LV from '../src/levels';
import * as HB from '../src/handbook';

const N = 480;

/** drive it exactly the way the game does: 2 samples a frame along the cycle */
function driveOneCycle(sw: LV.Sweep, start: number) {
  const cycle = LV.cycleOf(sw, start);
  const w = LV.windowAt(sw, start);
  let i = start, dir = 1, at = -1;
  for (let frames = 1; frames <= 1200; frames++) {
    const from = i;
    const st = LV.stepAlong(cycle, sw.full, i, dir, 2);
    i = st.i; dir = st.dir;
    LV.observe(w, sw, from, i, dir);
    if (at < 0 && LV.windowFull(w)) { at = frames; break; }
  }
  return { w, frames: at };
}

describe('the observation window', () => {
  it('a full-rotation crank is not complete until it has been all the way round', () => {
    const L = LV.make('grashof', 4, 4242, ['crank', 'fourbar', 'grashof']);
    const sw = LV.sweepOf(L, N);
    if (!sw.full) return;                       /* generator gave a rocker; other case covers it */
    const w = LV.windowAt(sw, 0);
    expect(LV.windowFull(w)).toBe(false);       /* parked is never a finished cycle */
    /* half a turn is still not a cycle */
    for (let i = 0; i < N / 2; i += 2) LV.observe(w, sw, i, i + 2, 1);
    expect(LV.windowFull(w)).toBe(false);
    const r = driveOneCycle(sw, 0);
    expect(LV.windowFull(r.w)).toBe(true);
    /* one revolution at 2 indices a frame, and not a great deal more */
    expect(r.frames).toBeGreaterThan(N / 2 / 2 - 1);
    expect(r.frames).toBeLessThan(N);
  });

  it('a rocker needs the whole there-and-back, not just the way out', () => {
    /* a four-bar that cannot assemble everywhere: s + l > p + q */
    const L = LV.make('fourbar', 3, 77, ['crank', 'fourbar']);
    const sw = LV.sweepOf(L, N);
    const live = sw.poses.filter(Boolean).length;
    const start = sw.poses.findIndex(Boolean);
    const w = LV.windowAt(sw, start);
    expect(w.need).toBeLessThanOrEqual(live);
    expect(w.need).toBeGreaterThan(0);
    const r = driveOneCycle(sw, start);
    expect(LV.windowFull(r.w)).toBe(true);
    if (!sw.full) {
      /* the way out alone is only half the window */
      const half = LV.windowAt(sw, start);
      for (let k = 0; k < w.need / 2; k++) LV.observe(half, sw, start + k, start + k + 1, 1);
      expect(LV.windowFull(half)).toBe(false);
    }
  });

  it('only counts the assembly island the machine is parked on', () => {
    const sw: LV.Sweep = { n: 8, full: false, poses: new Array(8).fill(null) };
    const p = { A: { x: 0, y: 0 }, B: { x: 1, y: 0 }, theta: 0 };
    [1, 2, 3].forEach((i) => { sw.poses[i] = p; });
    [6, 7].forEach((i) => { sw.poses[i] = p; });
    expect(LV.windowAt(sw, 2).need).toBe(3);
    expect(LV.windowAt(sw, 6).need).toBe(2);
  });
});

describe('naming', () => {
  it('every part introduced has a handbook entry behind it', () => {
    Object.keys(HB.PARTS).forEach((k) => {
      expect(HB.entry(HB.PARTS[k].book), k).toBeTruthy();
    });
  });

  it('every entry the debrief links to exists, on every concept', () => {
    LV.CONCEPTS.forEach((c) => {
      const L = LV.make(c.key, 3, 909, LV.CONCEPTS.map((x) => x.key));
      LV.restoreSolution(L);            /* the debrief only ever runs on a machine that won */
      const sw = LV.sweepOf(L, N);
      const res = LV.evaluate(L, sw);
      const i = sw.poses.findIndex(Boolean);
      const d = HB.debrief({ L, sw, res, i: i < 0 ? 0 : i });
      expect(d.head.length, c.key).toBeGreaterThan(0);
      expect(d.lines.length, c.key).toBeGreaterThan(0);
      d.book.forEach((k) => expect(HB.entry(k), c.key + ' -> ' + k).toBeTruthy());
      HB.entriesFor(L).forEach((k) => expect(HB.entry(k), c.key + ' -> ' + k).toBeTruthy());
    });
  });

  it('live readouts never throw and never invent a number that is not there', () => {
    const L = LV.make('slider', 3, 31, LV.CONCEPTS.map((x) => x.key));
    LV.restoreSolution(L);
    const sw = LV.sweepOf(L, N);
    const res = LV.evaluate(L, sw);
    const c: HB.Ctx = { L, sw, res, i: sw.poses.findIndex(Boolean) };
    HB.ENTRIES.forEach((e) => {
      const v = e.live ? e.live(c) : null;
      if (v !== null) expect(v, e.key).not.toMatch(/NaN|undefined/);
    });
    /* a slider-crank has no rocker swing and no coupler point to describe */
    expect(HB.entry('couplercurve')!.live!(c)).toBe(null);
  });

  it('the debrief quotes the player’s own numbers back at them', () => {
    const L = LV.make('grashof', 4, 4242, LV.CONCEPTS.map((x) => x.key));
    LV.restoreSolution(L);
    const sw = LV.sweepOf(L, N);
    const res = LV.evaluate(L, sw);
    const d = HB.debrief({ L, sw, res, i: 0 });
    const gr = res.stats.grashof!;
    expect(d.lines.join(' ')).toContain(gr.sum.toFixed(1));
    expect(d.lines.join(' ')).toContain(gr.shortest);
  });
});
