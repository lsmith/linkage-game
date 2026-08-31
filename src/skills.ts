/* skills.ts — what you can still do without thinking about it.

   Build a pattern enough times and you get to stamp it down instead of
   assembling it bar by bar. But a skill is a memory, not a trophy: its
   strength decays on a forgetting curve, each successful recall makes the next
   decay slower (spacing effect), and recalling something you had nearly
   forgotten strengthens it more than drilling something already fresh.

   Leaning on the shortcut barely counts as recall — so a skill you only ever
   auto-apply will quietly fade until you have to build it by hand again. */

import * as G from './geom';
import * as LV from './levels';
import type { EditSpec, Level } from './levels';

const DAY = 86400000;
export const ACTIVE = 55;          /* strength at which the shortcut is available */
export const RUSTY = 25;           /* below this it reads as nearly gone */

export interface SkillRec { reps: number; stab: number; last: number; peak: number; lapses: number; }
export interface SkillState { skills: Record<string, SkillRec>; }

let S: SkillState | null = null;

export function attach(state: Partial<SkillState>): void {
  S = state as SkillState;
  S.skills = S.skills || {};
}

/* ---------- the curve ---------- */
function rec(key: string): SkillRec | undefined { return S ? S.skills[key] : undefined; }
export function strength(key: string, now?: number): number {
  const k = rec(key);
  if (!k || !k.reps) return 0;
  now = now || Date.now();
  return 100 * Math.exp(-(now - k.last) / (k.stab * DAY));
}
export function active(key: string): boolean { return !!DEFS[key] && strength(key) >= ACTIVE; }
export function known(key: string): boolean { const k = rec(key); return !!(k && k.reps); }

/* A successful build. `assisted` means the shortcut did the assembling, which
   is barely practice at all. */
export function record(key: string, stars: number, assisted?: boolean, now?: number):
    { gained: boolean; first: boolean } | null {
  if (!DEFS[key] || !S) return null;
  now = now || Date.now();
  let k = rec(key);
  if (!k) k = S.skills[key] = { reps: 0, stab: 0.55, last: now, peak: 0, lapses: 0 };
  const before = strength(key, now);
  const wasActive = before >= ACTIVE;
  const gain = assisted ? 0.22 : 1;
  /* recalling something faded is worth more than drilling something fresh */
  const spacing = 1 + (1 - before / 100) * 0.85;
  k.stab = k.stab * (1 + 0.5 * gain * spacing * (0.55 + 0.2 * stars)) + 0.3 * gain;
  if (!wasActive && k.reps) k.lapses++;
  k.reps++;
  k.last = now;
  k.peak = Math.max(k.peak, k.stab);
  return { gained: !wasActive && strength(key, now) >= ACTIVE && k.reps >= 2,
           first: k.reps === 1 };
}
/** days until this drops below the usable line */
export function halfLife(key: string): number {
  const k = rec(key);
  if (!k || !k.reps) return 0;
  const due = k.last + k.stab * DAY * Math.log(100 / ACTIVE);
  return Math.max(0, (due - Date.now()) / DAY);
}

/* ---------- assembling a pattern ---------- */
function setter(L: Level) {
  const ed: Record<string, EditSpec> = {};
  L.edit.forEach((x) => { ed[x.key] = x; });
  return function (key: string, v: number): boolean {
    const e = ed[key];
    if (e === undefined) return false;
    v = Math.max(e.min, Math.min(e.max, Math.round(v / e.step) * e.step));
    LV.setp(L, key, v);
    return true;
  };
}
function editable(L: Level, key: string): EditSpec | null {
  for (let i = 0; i < L.edit.length; i++) if (L.edit[i].key === key) return L.edit[i];
  return null;
}
/* Coarse grid search over one or two editable parameters, keeping the best
   score. Cheap enough for a button press, nowhere near a solver. */
function scan(L: Level, keys: string[], score: (L: Level) => number | null, steps?: number): boolean {
  steps = steps || 15;
  const es: EditSpec[] = [];
  let i: number;
  for (i = 0; i < keys.length; i++) { const e = editable(L, keys[i]); if (e) es.push(e); }
  if (!es.length) return false;
  const saved = es.map((e) => LV.getp(L, e.key));
  let best: { s: number; v: number[] } | null = null;
  function walk(d: number, vals: number[]): void {
    if (d === es.length) {
      const s = score(L);
      if (s !== null && (best === null || s > best.s)) best = { s, v: vals.slice() };
      return;
    }
    const e = es[d];
    for (let j = 0; j <= steps!; j++) {
      let v = e.min + (e.max - e.min) * j / steps!;
      v = Math.round(v / e.step) * e.step;
      LV.setp(L, e.key, v);
      vals[d] = v;
      walk(d + 1, vals);
    }
  }
  walk(0, []);
  const won = best as { s: number; v: number[] } | null;
  for (i = 0; i < es.length; i++) LV.setp(L, es[i].key, won ? won.v[i] : saved[i]);
  return !!won;
}

export interface SkillDef {
  name: string; icon: string; blurb: string;
  fits: (L: Level) => boolean;
  apply: (L: Level) => boolean;
}

export const DEFS: Record<string, SkillDef> = {
  grashof: {
    name: 'Crank-Rocker', icon: 'grashof',
    blurb: 'bars proportioned so the driven one turns right round',
    fits: (L) => L.kind === 'fourbar' && !!(editable(L, 'a') || editable(L, 'c')),
    apply: (L) => {
      const set = setter(L), d = G.dist(L.mech.A, L.mech.D!);
      /* shortest link adjacent to ground, and s + l < p + q */
      set('a', Math.min(L.mech.b!, L.mech.c!, d) * 0.5);
      if (LV.sweepOf(L, 200).full) return true;
      return scan(L, ['a', 'c'], (LL) => (LV.sweepOf(LL, 160).full ? 1 : null), 13);
    },
  },
  parallel: {
    name: 'Parallelogram', icon: 'parallel',
    blurb: 'opposite bars equal, so whatever it carries stays flat',
    fits: (L) => L.kind === 'fourbar' && !!(editable(L, 'b') || editable(L, 'c')),
    apply: (L) => {
      const set = setter(L), d = G.dist(L.mech.A, L.mech.D!);
      let ok = false;
      if (editable(L, 'c')) ok = set('c', L.mech.a) || ok;
      else if (editable(L, 'a')) ok = set('a', L.mech.c!) || ok;
      if (editable(L, 'b')) ok = set('b', d) || ok;
      else if (editable(L, 'Dx')) ok = set('Dx', L.mech.A.x + L.mech.b!) || ok;
      return ok;
    },
  },
  slider: {
    name: 'In-line Slider', icon: 'slider',
    blurb: 'rail level with the pin, so the stroke is exactly twice the crank',
    fits: (L) => L.kind === 'slider' && !!editable(L, 'e'),
    apply: (L) => setter(L)('e', L.mech.A.y),
  },
  wrist: {
    name: 'Level Wrist', icon: 'wrist',
    blurb: 'belt ratio that holds the hand at one angle however the arm moves',
    fits: (L) => !!L.wrist && !!editable(L, 'wk'),
    apply: (L) => {
      const set = setter(L);
      let ok = set('wk', 0);
      if (editable(L, 'woff')) ok = set('woff', 0) || ok;
      return ok;
    },
  },
  toggle: {
    name: 'Over-centre', icon: 'toggle',
    blurb: 'parks the bars in line, where the load cannot push back',
    fits: (L) => L.kind === 'fourbar' && !!(editable(L, 'b') || editable(L, 'c')),
    apply: (L) => {
      let zone: LV.Goal | null = null;
      L.goals.forEach((g) => { if (g.t === 'hold') zone = g; });
      const z = zone as LV.Goal | null;
      return scan(L, ['b', 'c'], (LL) => {
        const sw = LV.sweepOf(LL, 160);
        let best: number | null = null;
        for (let i = 0; i < sw.n; i++) {
          const p = sw.poses[i];
          if (!p) continue;
          const dev = G.toggleDeviation(p as any) * 180 / Math.PI;
          if (!z) { if (best === null || dev < best) best = dev; continue; }
          if (dev > z.tol!) continue;
          const d = G.dist(LV.tool(LL, p), z.zone!);
          if (best === null || d < best) best = d;
        }
        return best === null ? null : -best;
      }, 13);
    },
  },
  trans: {
    name: 'Square Push', icon: 'trans',
    blurb: 'joint angles kept near square, where the force actually gets through',
    fits: (L) => L.kind === 'fourbar' && !!(editable(L, 'b') || editable(L, 'c')),
    apply: (L) => scan(L, ['c', 'b'], (LL) => {
      const sw = LV.sweepOf(LL, 160);
      let lo = 1e9, any = false;
      for (let i = 0; i < sw.n; i++) {
        const p = sw.poses[i];
        if (!p || !LV.inArc(LL, i, sw.n)) continue;
        any = true;
        const t = G.transmission(p as any) * 180 / Math.PI;
        lo = Math.min(lo, Math.min(t, 180 - t));
      }
      return any ? lo : null;
    }, 13),
  },
};

export function forLevel(L: Level): string[] {
  const out: string[] = [];
  for (const k in DEFS) if (Object.prototype.hasOwnProperty.call(DEFS, k) && DEFS[k].fits(L)) out.push(k);
  return out;
}
export function usable(L: Level): string[] {
  return forLevel(L).filter((k) => active(k));
}
