/* Stage 1.5: construction.

   The thing that can silently produce a plausible wrong answer here is the
   tray: a level that looks disassembled but whose journey the stub of a
   machine already satisfies, or a set of parts that cannot be put back
   together into anything that works. So the assertions drive the real
   placement API - the same B.place() the pointer calls - rather than
   restoring the parameter map, which would prove only that the numbers were
   written down. */

import { describe, it, expect } from 'vitest';
import * as G from '../src/geom';
import * as LV from '../src/levels';
import * as B from '../src/build';

const D2R = Math.PI / 180;
const CONCEPTS = LV.CONCEPTS.filter((c) => c.key !== 'chain');
const SEEDS = [3, 1487, 90210];

function poseAtPark(L: LV.Level): { p: LV.Pose | null; i: number } {
  const sw = LV.sweepOf(L, 480);
  const i = ((Math.round((L.park || 0) / G.TAU * 480) % 480) + 480) % 480;
  return { p: sw.poses[i], i };
}

/** Build the whole machine out of the tray, dropping each part where the
    recorded solution has it - what a player does when they get it right. */
function buildFromTray(L: LV.Level): string | null {
  const sol = L.solution!;
  for (let guard = 0; guard <= B.ROLES.length; guard++) {
    const tray = L.build!.tray;
    if (!tray.length) return null;
    let r: B.Role | null = null;
    for (let i = 0; i < tray.length; i++) if (B.ready(L, tray[i])) { r = tray[i]; break; }
    if (!r) return 'nothing in the tray can be mounted: ' + tray.join(',');
    const p = poseAtPark(L).p;
    let at: G.Vec;
    if (r === 'crank') at = G.add(L.mech.A, G.polar(L.park || 0, sol.a));
    else if (r === 'anchorD') at = G.V(sol.Dx, sol.Dy);
    else if (r === 'rail') at = G.V(L.mech.A.x, sol.e);
    else if (!p) return 'no pose to hang ' + r + ' on';
    else if (r === 'coupler') at = G.add(p.B, G.polar(sol.sag, sol.b));
    else if (r === 'carrier')
      at = G.add(p.B, G.polar(G.couplerAngle(p as { B: G.Vec; C: G.Vec }) + sol.cpphi * D2R, sol.cpr));
    else at = p.B;                       /* the rocker's length is decided by where it must reach */
    const res = B.place(L, r, at, p, LV.setp);
    if (!res.ok) return 'could not place ' + r + ': ' + res.why;
  }
  return L.build!.tray.length ? 'tray never emptied' : null;
}

function solved(L: LV.Level): boolean {
  return LV.evaluate(L, LV.sweepOf(L, 480)).solved;
}
function journeyOK(L: LV.Level): boolean {
  const r = LV.evaluate(L, LV.sweepOf(L, 480));
  const j = r.goals.find((x) => x.t === 'journey');
  return !!j && j.ok;
}

describe('every level arrives in pieces, with somewhere to take them', () => {
  it('emits a tray, a fixed remainder and a journey, for every concept', () => {
    const bad: string[] = [];
    CONCEPTS.forEach((c) => {
      SEEDS.forEach((s) => {
        for (let d = 1; d <= 9; d += 4) {
          const L = LV.make(c.key, d, s + d, []);
          const tag = c.key + ' d' + d + ' s' + s;
          if (!L.build) return bad.push(tag + ': no build');
          if (!L.build.tray.length) bad.push(tag + ': empty tray');
          if (!L.build.need.length) bad.push(tag + ': needs nothing');
          if (L.build.tray.some((r) => L.build!.fixed[r])) bad.push(tag + ': a fixed part is in the tray');
          if (!L.goals.some((g) => g.t === 'journey')) bad.push(tag + ': no journey');
        }
      });
    });
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
  });

  it('the parts in the tray are the difference between failing and winning', () => {
    const bad: string[] = [];
    CONCEPTS.forEach((c) => {
      SEEDS.forEach((s) => {
        const L = LV.make(c.key, 3, s, []);
        if (solved(L)) bad.push(c.key + ' s' + s + ': solved with parts still in the tray');
      });
    });
    expect(bad, bad.join(' | ')).toHaveLength(0);
  });
});

describe('a machine built out of the tray wins', () => {
  /* The Stage 1.5 promise: tray -> place -> configure -> connect -> power -> Go,
     with nothing else touched. This drives place() itself, so it fails if a
     drop point stops meaning what it meant. */
  it('every concept can be assembled from its own tray and clears its journey', () => {
    const bad: string[] = [];
    CONCEPTS.forEach((c) => {
      SEEDS.forEach((s) => {
        for (let d = 1; d <= 9; d += 4) {
          const L = LV.make(c.key, d, s + d, []);
          const tag = c.key + ' d' + d + ' s' + s;
          const err = buildFromTray(L);
          if (err) return bad.push(tag + ': ' + err);
          if (B.why(L)) return bad.push(tag + ': still incomplete - ' + B.why(L));
          if (!journeyOK(L)) bad.push(tag + ': assembled but the journey fails');
        }
      });
    });
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
  });

  it('the lever, the four-bar and the slider-crank all play this way', () => {
    ['crank', 'fourbar', 'slider'].forEach((k) => {
      const L = LV.make(k, 2, 4242, []);
      expect(buildFromTray(L), k).toBe(null);
      expect(B.why(L), k).toBe(null);
      expect(journeyOK(L), k).toBe(true);
    });
  });
});

describe('the recorded solution is minimal', () => {
  /* Take any one part off the winning machine and it stops winning. Without
     this a level can ship with a part that changes nothing, and the tray
     teaches the player that parts are decoration. */
  it('removing any one part loses the journey', () => {
    const bad: string[] = [];
    CONCEPTS.forEach((c) => {
      SEEDS.forEach((s) => {
        const base = LV.make(c.key, 3, s, []);
        LV.restoreSolution(base);
        if (!solved(base)) return bad.push(c.key + ' s' + s + ': whole machine does not win');
        base.build!.need.forEach((r) => {
          const L = LV.make(c.key, 3, s, []);
          LV.restoreSolution(L);
          L.build!.on[r] = false;
          if (r === 'carrier') L.cp = null;
          L.kind = B.kindOf(L);
          if (solved(L)) bad.push(c.key + ' s' + s + ': wins without its ' + r);
        });
      });
    });
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
  });
});

describe('winning is still impossible outside Test', () => {
  it('a journey is judged over the machine’s whole travel, in order', () => {
    const L = LV.make('fourbar', 3, 55, []);
    LV.restoreSolution(L);
    const g = L.goals.find((x) => x.t === 'journey')!;
    expect(journeyOK(L)).toBe(true);
    /* the same zones, taken backwards, are a different job */
    g.gates = g.gates!.slice().reverse();
    const back = journeyOK(L);
    g.gates = g.gates.slice().reverse();
    /* a path that threads them forwards also threads them backwards only when
       the machine retraces its own steps - a rocker does, a crank does not */
    if (LV.sweepOf(L, 480).full) expect(back, 'a full rotation has one direction').toBe(false);
  });
});

describe('the load and the verdict tell the same story', () => {
  /* Two derivations of "has this journey been taken": journey() judges the
     whole swept path when the run ends, and advance() carries the load one
     zone at a time while it runs. Nothing else compares them, so this does.

     They are only required to agree from the natural starting place - the
     moment the carrier first enters the pickup - because advance() starts
     where the machine is parked and journey() may start anywhere. */
  function drive(L: LV.Level): { live: boolean; verdict: boolean; entered: boolean } {
    const g = L.goals.find((x) => x.t === 'journey')!;
    const sw = LV.sweepOf(L, 480);
    const verdict = !!LV.evaluate(L, sw).goals.find((x) => x.t === 'journey')?.ok;
    g.gates!.forEach((z) => { z.hit = false; });
    let start = -1;
    for (let i = 0; i < sw.n && start < 0; i++) {
      const p = sw.poses[i];
      if (p && G.dist(LV.tool(L, p), g.gates![0]) <= g.gates![0].r) start = i;
    }
    if (start < 0) return { live: false, verdict, entered: false };
    const cycle = LV.cycleOf(sw, start);
    const w = LV.windowAt(sw, start);
    let i = start, dir = 1, carried = 0;
    for (let f = 0; f < 1500 && !LV.windowFull(w); f++) {
      const from = i;
      const st = LV.stepAlong(cycle, sw.full, i, dir, 2);
      i = st.i; dir = st.dir;
      LV.observe(w, sw, from, i, dir);
      const p = sw.poses[i];
      if (p) carried = LV.advance(g, LV.tool(L, p), carried);
    }
    return { live: carried >= g.gates!.length, verdict, entered: true };
  }

  it('the load arrives exactly when the verdict says the journey was taken', () => {
    const bad: string[] = [];
    let losses = 0;
    CONCEPTS.forEach((c) => {
      SEEDS.forEach((s) => {
        /* both polarities: the whole machine, and the same machine one part
           short. Without the second, an advance() that never looks at where
           the carrier is would pass - it agrees with every win. */
        [true, false].forEach((whole) => {
          const L = LV.make(c.key, 3, s, []);
          LV.restoreSolution(L);
          if (!whole) {
            const last = L.build!.need[L.build!.need.length - 1];
            L.build!.on[last] = false;
            if (last === 'carrier') L.cp = null;
            L.kind = B.kindOf(L);
          }
          const r = drive(L);
          if (!r.verdict) losses++;
          if (!r.entered && r.verdict) bad.push(c.key + ' s' + s + ': never reaches the pickup, yet it wins');
          else if (r.live !== r.verdict)
            bad.push(c.key + ' s' + s + (whole ? '' : ' (a part short)') +
              ': the load says ' + r.live + ' and the verdict says ' + r.verdict);
        });
      });
    });
    expect(bad, bad.slice(0, 4).join(' | ')).toHaveLength(0);
    /* the check is only worth anything if some of those machines lost */
    expect(losses, 'no failing machine was exercised').toBeGreaterThan(3);
  });
});
