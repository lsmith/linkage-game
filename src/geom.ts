/* geom.ts - closed-form linkage math. No physics engine, no solver iteration.
   Everything here is trig on circles and lines. Angles are radians, +y is up.

   This is the ground truth for WHERE every joint is: v2 layers dynamics and
   statics on top, but positions always come from here, exactly on the
   mechanism's true path. */

export const TAU = Math.PI * 2;

export interface Vec { x: number; y: number; }

/** A four-bar: A,D ground pivots; a = crank A-B; b = coupler B-C; c = rocker D-C. */
export interface FourbarMech {
  kind?: 'fourbar';
  A: Vec; D: Vec;
  a: number; b: number; c: number;
  branch: number;
}
/** A slider-crank: the slider runs along the line P0 + t*U (U must be unit). */
export interface SliderMech {
  kind: 'slider';
  A: Vec; a: number; b: number;
  e: number; P0: Vec; U: Vec;
  branch: number;
}
export type Mech = FourbarMech | SliderMech;

export interface FourbarPose { A: Vec; B: Vec; C: Vec; D: Vec; theta: number; }
export interface SliderPose { A: Vec; B: Vec; S: Vec; t: number; theta: number; }
/** Toy kinds from levels.ts ride along in the same sweep structures. */
export interface LoosePose { A: Vec; B: Vec; C?: Vec; D?: Vec; S?: Vec; T?: Vec; t?: number; theta: number; }
export type Pose = FourbarPose | SliderPose | LoosePose;

export interface Sweep<P = Pose> { poses: (P | null)[]; n: number; full: boolean; }

/** A point rigidly attached to the coupler, polar from B in the coupler frame. */
export interface CouplerPoint { r: number; phi: number; }

export function V(x: number, y: number): Vec { return { x, y }; }
export function add(p: Vec, q: Vec): Vec { return V(p.x + q.x, p.y + q.y); }
export function sub(p: Vec, q: Vec): Vec { return V(p.x - q.x, p.y - q.y); }
export function mul(p: Vec, s: number): Vec { return V(p.x * s, p.y * s); }
export function dist(p: Vec, q: Vec): number { return Math.hypot(p.x - q.x, p.y - q.y); }
export function ang(p: Vec): number { return Math.atan2(p.y, p.x); }
export function polar(t: number, r: number): Vec { return V(Math.cos(t) * r, Math.sin(t) * r); }
export function deg(t: number): number { return t * 180 / Math.PI; }

/** wrap to (-PI, PI] */
export function wrap(t: number): number {
  t = (t + Math.PI) % TAU;
  if (t < 0) t += TAU;
  return t - Math.PI;
}

/* Intersection of two circles, picking the solution on `sign` side of the
   center line. null when the circles cannot reach each other - that is a
   locked linkage, not an error. */
export function circleCircle(c1: Vec, r1: number, c2: Vec, r2: number, sign: number): Vec | null {
  const dx = c2.x - c1.x, dy = c2.y - c1.y;
  const D = Math.hypot(dx, dy);
  if (D < 1e-9) return null;
  if (D > r1 + r2 + 1e-9) return null;
  if (D < Math.abs(r1 - r2) - 1e-9) return null;
  const a = (r1 * r1 - r2 * r2 + D * D) / (2 * D);
  const h2 = r1 * r1 - a * a;
  const h = h2 > 0 ? Math.sqrt(h2) : 0;
  const ux = dx / D, uy = dy / D;
  return V(c1.x + a * ux - sign * h * uy, c1.y + a * uy + sign * h * ux);
}

export function fourbar(m: FourbarMech, theta: number): FourbarPose | null {
  const B = add(m.A, polar(theta, m.a));
  const C = circleCircle(B, m.b, m.D, m.c, m.branch);
  if (!C) return null;
  return { A: m.A, B, C, D: m.D, theta };
}

export function slider(m: SliderMech, theta: number): SliderPose | null {
  const B = add(m.A, polar(theta, m.a));
  const w = sub(m.P0, B);
  const bq = 2 * (w.x * m.U.x + w.y * m.U.y);
  const cq = w.x * w.x + w.y * w.y - m.b * m.b;
  const disc = bq * bq - 4 * cq;
  if (disc < 0) return null;
  const sq = Math.sqrt(disc);
  const t = m.branch > 0 ? (-bq + sq) / 2 : (-bq - sq) / 2;
  return { A: m.A, B, S: add(m.P0, mul(m.U, t)), t, theta };
}

export function pose(m: Mech, theta: number): Pose | null {
  return m.kind === 'slider' ? slider(m, theta) : fourbar(m as FourbarMech, theta);
}

/** A point rigidly attached to the coupler link. */
export function couplerPoint(p: { B: Vec; C?: Vec }, cp: CouplerPoint | null | undefined): Vec {
  if (!cp) return p.C as Vec;
  const base = ang(sub(p.C as Vec, p.B));
  return add(p.B, polar(base + cp.phi, cp.r));
}

/** Angle of the coupler link in world space - constant on a parallelogram. */
export function couplerAngle(p: { B: Vec; C?: Vec }): number { return ang(sub(p.C as Vec, p.B)); }

/* Transmission angle: the angle at C between coupler and rocker. Near 90 the
   linkage pushes well; near 0 or 180 it binds. */
export function transmission(p: FourbarPose): number {
  const u = ang(sub(p.B, p.C));
  const v = ang(sub(p.D, p.C));
  return Math.abs(wrap(u - v));
}

/* How close the crank and coupler are to collinear. 0 = dead point (toggle),
   where the linkage cannot be back-driven and holds a load with no torque. */
export function toggleDeviation(p: FourbarPose): number {
  const u = ang(sub(p.B, p.A));
  const v = ang(sub(p.C, p.B));
  const k = Math.abs(wrap(u - v));
  return Math.min(k, Math.PI - k);
}

/* Mechanical advantage = |dTheta_in / dTheta_out|, from neighbouring sweep
   samples. ponytail: numeric derivative rather than the closed form - exact
   enough for a meter, and impossible to get algebraically wrong. */
export function advantageAt(sw: Sweep<any>, i: number): number | null {
  const p0 = sw.poses[(i - 1 + sw.n) % sw.n], p2 = sw.poses[(i + 1) % sw.n];
  if (!p0 || !p2 || !sw.poses[i]) return null;
  /* only a four-bar has an output link to take the ratio against - a slider
     or a bare crank has no C and D, and reading them off would be undefined
     dressed up as a number */
  if (!p0.C || !p0.D || !p2.C || !p2.D) return null;
  const dout = wrap(ang(sub(p2.C, p2.D)) - ang(sub(p0.C, p0.D)));
  const din = 2 * TAU / sw.n;
  if (Math.abs(dout) < 1e-12) return Infinity;
  return Math.abs(din / dout);
}

export interface Grashof {
  d: number; s: number; l: number; sum: number; other: number;
  grashof: boolean; shortest: string; type: string;
}

/* Link order around the loop is ground - crank - coupler - rocker, and which
   link is shortest decides the motion type once s + l < p + q holds. */
export function grashof(m: FourbarMech): Grashof {
  const d = dist(m.A, m.D);
  const L = [
    { n: 'ground', v: d }, { n: 'crank', v: m.a },
    { n: 'coupler', v: m.b }, { n: 'rocker', v: m.c },
  ];
  const s = L.slice().sort((x, y) => x.v - y.v);
  const sum = s[0].v + s[3].v, other = s[1].v + s[2].v;
  let type: string;
  if (Math.abs(sum - other) <= 1e-6) type = 'change point';
  else if (sum > other) type = 'triple rocker';
  else if (s[0].n === 'ground') type = 'double crank';
  else if (s[0].n === 'coupler') type = 'double rocker';
  else type = 'crank rocker';
  return {
    d, s: s[0].v, l: s[3].v, sum, other,
    grashof: sum < other - 1e-6, shortest: s[0].n, type,
  };
}

/* Sample the whole input rotation.

   A four-bar has two assembly branches, and picking by a fixed side of the
   center line breaks at a change point - which is precisely the configuration
   a parallelogram linkage sits in at both ends of its stroke. So: seed where
   the two branches are furthest apart (least ambiguous), then walk the circle
   choosing whichever solution continues the motion. Physically this is a
   linkage that keeps its branch, which is what a real one with a hard stop
   does. Without the stop it really can flip - that is the lesson, not a bug.

   ponytail: sampled, no closed-form limit solve. One code path covers
   full-rotation, rocking, and change-point linkages. */
export function sweep(m: Mech, n?: number): Sweep {
  n = n || 720;
  let i: number, full = true;
  const poses: (Pose | null)[] = new Array(n);
  for (i = 0; i < n; i++) poses[i] = null;

  if (m.kind === 'slider') {
    for (i = 0; i < n; i++) {
      poses[i] = slider(m, i / n * TAU);
      if (!poses[i]) full = false;
    }
    return { poses, n, full };
  }

  const fb = m as FourbarMech;
  let seed = -1, bestGap = -1;
  const both: { B: Vec; s1: Vec | null; s2: Vec | null }[] = new Array(n);
  const side = (P: Vec) =>
    (fb.D.x - fb.A.x) * (P.y - fb.A.y) - (fb.D.y - fb.A.y) * (P.x - fb.A.x);
  for (i = 0; i < n; i++) {
    const B = add(fb.A, polar(i / n * TAU, fb.a));
    const s1 = circleCircle(B, fb.b, fb.D, fb.c, 1);
    const s2 = circleCircle(B, fb.b, fb.D, fb.c, -1);
    both[i] = { B, s1, s2 };
    if (!s1 && !s2) { full = false; continue; }
    const gap = (s1 && s2) ? dist(s1, s2) : 0;
    if (gap > bestGap) { bestGap = gap; seed = i; }
  }
  if (seed < 0) return { poses, n, full: false };

  let prev: Vec | null = null, prev2: Vec | null = null;
  for (let k = 0; k < n; k++) {
    const idx = (seed + k) % n, e = both[idx];
    let C: Vec;
    if (!e.s1 && !e.s2) { prev = prev2 = null; continue; }
    if (!e.s1 || !e.s2) C = (e.s1 || e.s2) as Vec;
    else if (!prev) {
      /* Seed branch: "same side of the ground line as the crank pin" is a
         stable, physical convention - it is the open (uncrossed) linkage, and
         for a parallelogram it is the parallel assembly rather than the
         antiparallel one. The rotating center line cannot express that. */
      const sb = side(e.B), s1s = side(e.s1), s2s = side(e.s2);
      if (Math.abs(sb) > 1e-6 && (s1s > 0) !== (s2s > 0)) {
        const want = fb.branch > 0 ? (sb > 0) : (sb <= 0);
        C = ((s1s > 0) === want) ? e.s1 : e.s2;
      } else C = fb.branch > 0 ? e.s1 : e.s2;
    } else {
      const px = prev2 ? 2 * prev.x - prev2.x : prev.x;
      const py = prev2 ? 2 * prev.y - prev2.y : prev.y;
      const d1 = Math.hypot(e.s1.x - px, e.s1.y - py);
      const d2 = Math.hypot(e.s2.x - px, e.s2.y - py);
      C = d1 <= d2 ? e.s1 : e.s2;
    }
    poses[idx] = { A: fb.A, B: e.B, C, D: fb.D, theta: idx / n * TAU };
    prev2 = prev; prev = C;
  }
  return { poses, n, full };
}

/* Split a sweep into contiguous runs of indices where the linkage assembles.
   When it never fails, one run covering the whole circle. */
export function runs(sw: Sweep<any>): number[][] {
  const n = sw.n;
  let i: number;
  if (sw.full) {
    const all: number[] = [];
    for (i = 0; i < n; i++) all.push(i);
    return [all];
  }
  let start = -1;
  for (i = 0; i < n; i++) if (!sw.poses[i]) { start = i; break; }
  if (start < 0) return [];
  const out: number[][] = [];
  let cur: number[] | null = null;
  for (let k = 0; k < n; k++) {
    const idx = (start + k) % n;
    if (sw.poses[idx]) { if (!cur) { cur = []; out.push(cur); } cur.push(idx); }
    else cur = null;
  }
  return out;
}
