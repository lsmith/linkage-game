/* build.ts - construction. What the player has mounted, and what that
   assembles into. */

import * as G from './geom';
import type { Vec } from './geom';
import type { Kind, Level, Pose } from './levels';

export type Role = 'crank' | 'coupler' | 'anchorD' | 'rocker' | 'rail' | 'carrier';

/** Build order. */
export const ROLES: Role[] = ['crank', 'coupler', 'anchorD', 'rocker', 'rail', 'carrier'];

/** What must already be mounted before this role has a site to sit on. */
const NEEDS: Record<Role, Role[]> = {
  crank: [], coupler: ['crank'], anchorD: [], rocker: ['coupler', 'anchorD'],
  rail: [], carrier: ['coupler'],
};

/** handbook.PARTS key, for the tray label and the introduction cards */
export const PART_OF: Record<Role, string> = {
  crank: 'crank', coupler: 'coupler', rocker: 'rocker',
  anchorD: 'ground', rail: 'slider', carrier: 'tool',
};

/** which `L.edit` keys configure each role */
export const KEYS: Record<Role, string[]> = {
  crank: ['a'], coupler: ['b'], rocker: ['c'], anchorD: ['Dx', 'Dy'],
  rail: ['e'], carrier: ['cpr', 'cpphi', 'wk', 'woff'],
};

export interface Build {
  /** the kind this level's finished machine is */
  kind: Kind;
  /** roles currently mounted */
  on: Record<string, boolean>;
  /** roles the level mounted for the player */
  fixed: Record<string, boolean>;
  /** roles the finished machine needs */
  need: Role[];
  /** roles still to place */
  tray: Role[];
}

export interface Placed { ok: boolean; theta?: number; why?: string }

/* ---------- reading the build ---------- */

export function has(L: Level, r: Role): boolean { return !!(L.build && L.build.on[r]); }
/** what this level is a level ABOUT, whether or not it has been built yet */
export function wholeKind(L: Level): Kind { return L.build ? L.build.kind : L.kind; }
export function isFixed(L: Level, r: Role): boolean { return !!(L.build && L.build.fixed[r]); }

export function ready(L: Level, r: Role): boolean {
  const n = NEEDS[r];
  for (let i = 0; i < n.length; i++) if (!has(L, n[i])) return false;
  return true;
}

export function kindOf(L: Level): Kind {
  if (!L.build) return L.kind;
  const on = L.build.on;
  if (!on.crank) return 'crank';
  if (!on.coupler) return 'crank';
  if (on.rail) return 'slider';
  if (on.rocker && on.anchorD) return 'fourbar';
  return 'chain';
}

/** Why Go will not run this. */
export function why(L: Level): string | null {
  if (!L.build) return null;
  if (!L.build.on.crank) return 'nothing is joined to the power yet';
  const need = L.build.need;
  for (let i = 0; i < need.length; i++) {
    const r = need[i];
    if (L.build.on[r]) continue;
    return MISSING[r];
  }
  return null;
}
const MISSING: Record<Role, string> = {
  crank: 'nothing is joined to the power yet',
  coupler: 'the power turns a bar that carries nothing',
  anchorD: 'the far post is still in the tray',
  rocker: 'the loop is still open - nothing ties it to the far post',
  rail: 'there is nothing for the rod to slide along',
  carrier: 'nothing is carrying the load',
};

/* ---------- sites: what a part pins onto ---------- */

export function site(L: Level, r: Role, p: Pose | null): Vec | null {
  if (!ready(L, r)) return null;
  if (r === 'crank') return L.mech.A;
  if (!p) return null;
  if (r === 'coupler' || r === 'carrier') return p.B;
  if (r === 'rocker') return chainTip(p);
  return null;
}

function chainTip(p: Pose): Vec {
  if (p.C) return p.C;
  if (p.T) return p.T;
  return p.B;
}
function couplerAng(L: Level, p: Pose): number {
  return p.C ? G.couplerAngle(p as { B: Vec; C: Vec }) : (L.mech.sag || 0);
}

/* ---------- mounting ---------- */

function spec(L: Level, key: string) {
  for (let i = 0; i < L.edit.length; i++) if (L.edit[i].key === key) return L.edit[i];
  return null;
}
function setClamped(L: Level, key: string, v: number, setp: (L: Level, k: string, v: number) => void): number {
  const e = spec(L, key);
  if (e) v = Math.max(e.min, Math.min(e.max, Math.round(v / e.step) * e.step));
  setp(L, key, v);
  return v;
}

export function place(L: Level, r: Role, at: Vec, p: Pose | null,
                      setp: (L: Level, k: string, v: number) => void): Placed {
  if (!L.build) return { ok: false, why: 'nothing to build' };
  if (L.build.on[r]) return { ok: false, why: 'already mounted' };
  if (!ready(L, r)) return { ok: false, why: 'nothing to join it to yet' };
  const m = L.mech;
  let theta: number | undefined;

  if (r === 'crank') {
    setClamped(L, 'a', G.dist(m.A, at), setp);
    theta = G.ang(G.sub(at, m.A));
  } else if (r === 'coupler') {
    if (!p) return { ok: false, why: 'no pose' };
    setClamped(L, 'b', G.dist(p.B, at), setp);
    m.sag = G.ang(G.sub(at, p.B));
  } else if (r === 'anchorD') {
    setClamped(L, 'Dx', at.x, setp);
    setClamped(L, 'Dy', at.y, setp);
  } else if (r === 'rocker') {
    if (!p) return { ok: false, why: 'no pose' };
    const tip = chainTip(p);
    setClamped(L, 'c', G.dist(m.D!, tip), setp);
    m.branch = branchFor(m as unknown as G.FourbarMech, p.theta, tip);
  } else if (r === 'rail') {
    setClamped(L, 'e', at.y, setp);
  } else if (r === 'carrier') {
    if (!p) return { ok: false, why: 'no pose' };
    L.cp = { r: 0, phi: 0 };
    setClamped(L, 'cpr', G.dist(p.B, at), setp);
    setClamped(L, 'cpphi', G.deg(G.wrap(G.ang(G.sub(at, p.B)) - couplerAng(L, p))), setp);
  }

  L.build.on[r] = true;
  const k = L.build.tray.indexOf(r);
  if (k >= 0) L.build.tray.splice(k, 1);
  L.kind = kindOf(L);
  return { ok: true, theta };
}

function branchFor(m: G.FourbarMech, theta: number, tip: Vec): number {
  const n = 96;
  const i = ((Math.round(theta / G.TAU * n) % n) + n) % n;
  let best = 1, bd = Infinity;
  [1, -1].forEach((sign) => {
    const q = G.sweep(Object.assign({}, m, { branch: sign }), n).poses[i] as G.FourbarPose | null;
    if (!q || !q.C) return;
    const d = G.dist(q.C, tip);
    if (d < bd) { bd = d; best = sign; }
  });
  return best;
}

/** Back to the tray. */
export function remove(L: Level, r: Role, p: Pose | null): boolean {
  if (!L.build || !L.build.on[r] || L.build.fixed[r]) return false;
  if (r === 'rocker' && p && p.C) L.mech.sag = G.couplerAngle(p as { B: Vec; C: Vec });
  if (r === 'carrier') L.cp = null;
  if (r === 'coupler') { L.build.on.carrier = false; pushTray(L, 'carrier'); }
  if (r === 'crank') { L.build.on.coupler = false; pushTray(L, 'coupler'); dropDependents(L); }
  if (r === 'anchorD' || r === 'coupler') { L.build.on.rocker = false; pushTray(L, 'rocker'); }
  L.build.on[r] = false;
  pushTray(L, r);
  L.kind = kindOf(L);
  return true;
}
function dropDependents(L: Level): void {
  L.build!.on.rocker = false; pushTray(L, 'rocker');
  L.build!.on.carrier = false; pushTray(L, 'carrier');
}
function pushTray(L: Level, r: Role): void {
  const b = L.build!;
  if (b.fixed[r] || b.on[r]) return;
  if (b.need.indexOf(r) < 0) return;
  if (b.tray.indexOf(r) < 0) b.tray.push(r);
}

/* The hint mounts one part exactly where the solution has it. */
export function hintPlace(L: Level, setp: (L: Level, k: string, v: number) => void): Role | null {
  if (!L.build) return null;
  let r: Role | null = null;
  for (let i = 0; i < L.build.tray.length; i++)
    if (ready(L, L.build.tray[i])) { r = L.build.tray[i]; break; }
  if (!r || !L.solution) return null;
  if (r === 'carrier') L.cp = { r: 0, phi: 0 };
  const extra = r === 'coupler' ? ['sag'] : r === 'rocker' ? ['branch'] : [];
  KEYS[r].concat(extra).forEach((k) => {
    if (L.solution![k] !== undefined) setp(L, k, L.solution![k]);
  });
  L.build.on[r] = true;
  L.build.tray.splice(L.build.tray.indexOf(r), 1);
  L.kind = kindOf(L);
  return r;
}

/* ---------- disassembly: the generator's share of the work ---------- */

/** the roles the assembled solution actually uses */
function rolesOf(L: Level): Role[] {
  const out: Role[] = ['crank'];
  if (L.kind === 'crank') return out;
  out.push('coupler');
  if (L.kind === 'slider') { out.push('rail'); return out; }
  if (L.kind === 'fourbar') out.push('anchorD', 'rocker');
  if (L.cp) out.push('carrier');
  return out;
}

/** Default configuration range for a role's keys, when the level did not
    already publish one. */
function ensureSpec(L: Level, key: string, v: number): void {
  if (spec(L, key)) return;
  const R: Record<string, { label: string; min: number; max: number; step: number }> = {
    a: { label: 'crank', min: 1, max: Math.max(7, v * 1.7), step: 0.1 },
    b: { label: 'coupler', min: Math.max(1, v - 4), max: v + 4, step: 0.1 },
    c: { label: 'rocker', min: 2, max: Math.max(10, v * 1.6), step: 0.1 },
    Dx: { label: 'far post', min: v - 4, max: v + 4, step: 0.1 },
    Dy: { label: 'post height', min: Math.max(0.5, v - 3), max: v + 3, step: 0.1 },
    e: { label: 'slide height', min: Math.max(1, v - 3), max: v + 3, step: 0.1 },
    cpr: { label: 'tool offset', min: 0.5, max: Math.max(7, v * 1.6), step: 0.1 },
    cpphi: { label: 'tool angle', min: -170, max: 170, step: 2 },
  };
  const r = R[key];
  if (r) L.edit.push({ key, label: r.label, min: r.min, max: r.max, step: r.step });
}

/* How much of the machine comes apart. One part at the shallow end, the whole
   thing by the deep end - the difficulty palette's "fixed parts" knob. */
export function plan(L: Level, d: number, getp: (L: Level, k: string) => number): void {
  const need = rolesOf(L);
  const on: Record<string, boolean> = {}, fixed: Record<string, boolean> = {};
  need.forEach((r) => { on[r] = true; fixed[r] = true; });

  /* ponytail: the hand's belt ratio has no home in the tray, so a level with
     one keeps its carrier mounted. Give the wrist a tray part to lift this. */
  const loose = need.filter((r) => !(r === 'carrier' && L.wrist));
  const take = Math.max(1, Math.min(loose.length, Math.floor((d + 1) / 2)));
  const tray = loose.slice(loose.length - take);

  tray.forEach((r) => {
    KEYS[r].forEach((k) => {
      if (k === 'wk' || k === 'woff') return;
      if ((k === 'Dx' || k === 'Dy') && !L.mech.D) return;
      ensureSpec(L, k, getp(L, k));
    });
    fixed[r] = false;
  });
  L.build = { kind: L.kind, on, fixed, need, tray };
}

export function strip(L: Level): void {
  const b = L.build;
  if (!b) return;
  const sol = L.solution || (L.solution = {});
  if (sol.sag === undefined && L.mech.sag !== undefined) sol.sag = L.mech.sag;
  if (sol.branch === undefined && L.mech.branch !== undefined) sol.branch = L.mech.branch;
  b.tray.forEach((r) => { b.on[r] = false; });
  if (!b.on.carrier) L.cp = null;
  L.kind = kindOf(L);
}
