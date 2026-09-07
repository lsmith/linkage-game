import { describe, it, expect } from 'vitest';
import * as G from '../src/geom';
import * as LV from '../src/levels';
import * as Skills from '../src/skills';

const DAY = 86400000;

describe('skills fade', () => {
  /* built once: the later checks compare against these intervals */
  const st: Partial<Skills.SkillState> = {};
  Skills.attach(st);
  const now = Date.now();
  let t = now;
  const spans: number[] = [];
  for (let i = 0; i < 5; i++) {
    Skills.record('parallel', 3, false, t);
    const k = st.skills!.parallel;
    spans.push(k.stab * Math.log(100 / Skills.ACTIVE));
    t += spans[i] * DAY * 0.8;
  }

  it('spaced practice keeps stretching the interval', () => {
    let rising = true;
    for (let i = 1; i < spans.length; i++) if (spans[i] <= spans[i - 1]) rising = false;
    expect(rising, spans.map((s) => s.toFixed(1) + 'd').join(' → ')).toBe(true);
  });

  it('one lesson does not last a week', () => {
    expect(spans[0], spans[0].toFixed(1) + ' days').toBeLessThan(3);
  });

  it('leaning on the shortcut barely maintains it', () => {
    const st2: Partial<Skills.SkillState> = {};
    Skills.attach(st2);
    let t2 = Date.now();
    for (let i = 0; i < 5; i++) { Skills.record('parallel', 3, true, t2); t2 += DAY; }
    const leaned = st2.skills!.parallel.stab;
    expect(leaned, 'stamped: ' + leaned.toFixed(1) + 'd').toBeLessThan(spans[4] / 2);
  });

  it('a skill left alone is lost', () => {
    const st3: Partial<Skills.SkillState> = {};
    Skills.attach(st3);
    Skills.record('parallel', 3, false, now);
    const s = Skills.strength('parallel', now + 20 * DAY);
    expect(s, s.toFixed(0) + ' after 20 days').toBeLessThan(Skills.ACTIVE);
  });
});

describe('stamping a pattern down', () => {
  it('Parallelogram really makes a = c and b = d', () => {
    const L = LV.make('parallel', 3, 4242, []);
    LV.assembleDefaults(L, 0.6);
    Skills.DEFS.parallel.apply(L);
    const d = G.dist(L.mech.A, L.mech.D!);
    expect(Math.abs(L.mech.a - L.mech.c!)).toBeLessThan(0.11);
    expect(Math.abs(L.mech.b! - d)).toBeLessThan(0.11);
  });

  it('In-line Slider zeroes the offset', () => {
    const L = LV.make('slider', 3, 77, []);
    LV.assembleDefaults(L, 0.6);
    Skills.DEFS.slider.apply(L);
    expect(Math.abs(L.mech.A.y - L.mech.e!)).toBeLessThan(0.11);
  });

  it('Crank-Rocker gets the driven bar all the way round', () => {
    const L = LV.make('grashof', 4, 991, []);
    LV.assembleDefaults(L, 0.6);
    Skills.DEFS.grashof.apply(L);
    expect(LV.sweepOf(L, 360).full).toBe(true);
  });

  it('Level Wrist holds the hand flat', () => {
    const L = LV.make('wrist', 3, 313, []);
    LV.assembleDefaults(L, 0.6);
    Skills.DEFS.wrist.apply(L);
    const r = LV.evaluate(L, LV.sweepOf(L, 360));
    expect(r.stats.tilt!, r.stats.tilt!.toFixed(2) + '°').toBeLessThan(0.6);
  });

  it('a stamp only offers itself where it fits', () => {
    /* the shelf must not advertise a slider trick on a four-bar */
    const four = LV.make('grashof', 3, 12, []);
    expect(Skills.forLevel(four)).not.toContain('slider');
    const slide = LV.make('slider', 3, 12, []);
    expect(Skills.forLevel(slide)).toContain('slider');
  });
});
