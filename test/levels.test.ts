import { describe, it, expect } from 'vitest';
import * as G from '../src/geom';
import * as LV from '../src/levels';

describe('every generated level is solvable and not already solved', () => {
  const bad: string[] = [];
  let n = 0;
  const t0 = performance.now();
  LV.CONCEPTS.forEach((c) => {
    if (c.key === 'chain') return;
    for (let d = 1; d <= 9; d++) for (let s = 0; s < 6; s++) {
      n++;
      const L = LV.make(c.key, d, s * 7919 + d * 31 + c.key.length, ['grashof', 'trans', 'toggle']);
      const pre = LV.evaluate(L, LV.sweepOf(L, 480)).solved;
      for (const k in L.solution) LV.setp(L, k, L.solution[k]);
      const r = LV.evaluate(L, LV.sweepOf(L, 480));
      if (!r.solved) bad.push(c.key + ' d' + d + ' unsolvable');
      else if (pre) bad.push(c.key + ' d' + d + ' starts solved');
    }
  });
  const per = (performance.now() - t0) / n;

  it('recorded solution always clears the goals', () => {
    const un = bad.filter((x) => /unsolvable/.test(x));
    expect(un, un.slice(0, 3).join('; ')).toHaveLength(0);
  });
  it('levels do not start solved', () => {
    const pre = bad.filter((x) => /starts/.test(x));
    expect(pre.length, pre.length + ' of ' + n).toBeLessThan(n * 0.02);
  });
  it('generation is fast enough to feel instant', () => {
    expect(per, per.toFixed(1) + ' ms per level incl. two full sweeps').toBeLessThan(25);
  });
});

describe('the loose chain', () => {
  it('two loose links rarely repeat', () => {
    const L = LV.make('chain', 1, 1, []);
    let hits = 0;
    const T = 400;
    for (let i = 0; i < T; i++) {
      L.mech.sag = Math.PI / 3 + (Math.random() - 0.5) * 3.6;
      if (LV.evaluate(L, LV.sweepOf(L, 240)).goals[0].ok) hits++;
    }
    const p = hits / T;
    expect(Math.pow(p, 3), 'three in a row: ' + (Math.pow(p, 3) * 100).toFixed(1) + '%').toBeLessThan(0.10);
  });
  it('closing the loop lands the ring every time', () => {
    const L = LV.make('chain', 1, 1, []);
    L.kind = 'fourbar';
    L.mech = L.closed!.mech;
    L.cp = L.closed!.cp;
    expect(LV.evaluate(L, LV.sweepOf(L, 480)).solved).toBe(true);
  });
});

describe('mechanical advantage', () => {
  it('is read off the sweep, not the closed form', () => {
    /* guards the numeric derivative: a parallelogram is 1:1 everywhere */
    const L = LV.make('parallel', 1, 4242, []);
    for (const k in L.solution) LV.setp(L, k, L.solution[k]);
    const sw = LV.sweepOf(L, 480);
    const a = G.advantageAt(sw, 90)!;
    expect(Math.abs(a - 1)).toBeLessThan(0.02);
  });
});
