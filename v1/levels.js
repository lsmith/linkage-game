/* levels.js - concept generators.

   Every level is built backwards: make a mechanism that already satisfies the
   goal, read the gates and zones off its real motion, then scramble the
   parameters the player is allowed to touch. A generated level is therefore
   always solvable, and the solution is always the thing the concept teaches. */
var Levels = (function () {
'use strict';

var G = Geom, TAU = G.TAU, V = G.V, PI = Math.PI;
var D2R = PI / 180, R2D = 180 / PI;

/* ---------- seeded randomness (mulberry32) ---------- */
function mkrng(seed) {
  var t = seed >>> 0;
  return function () {
    t += 0x6D2B79F5;
    var r = t;
    r = Math.imul(r ^ (r >>> 15), r | 1);
    r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}
function rr(g, lo, hi) { return lo + g() * (hi - lo); }
function pick(g, a) { return a[Math.floor(g() * a.length) % a.length]; }
function round(v, s) { return Math.round(v / s) * s; }

/* ---------- parameter access ---------- */
function getp(L, k) {
  var m = L.mech;
  if (k === 'Dx') return m.D.x;
  if (k === 'Dy') return m.D.y;
  if (k === 'Ay') return m.A.y;
  if (k === 'cpr') return L.cp.r;
  if (k === 'cpphi') return L.cp.phi * R2D;
  if (k === 'wk') return L.wrist.k;
  if (k === 'woff') return L.wrist.off * R2D;
  return m[k];
}
function setp(L, k, v) {
  var m = L.mech;
  if (k === 'Dx') { m.D = V(v, m.D.y); return; }
  if (k === 'Dy') { m.D = V(m.D.x, v); return; }
  if (k === 'Ay') { m.A = V(m.A.x, v); return; }
  if (k === 'cpr') { L.cp.r = v; return; }
  if (k === 'cpphi') { L.cp.phi = v * D2R; return; }
  if (k === 'wk') { L.wrist.k = v; return; }
  if (k === 'woff') { L.wrist.off = v * D2R; return; }
  if (k === 'e') { m.e = v; m.P0 = V(m.P0.x, v); return; }
  m[k] = v;
}

/* ---------- the point the player is steering ---------- */
function tool(L, p) {
  if (L.kind === 'crank') return p.B;
  if (L.kind === 'chain') return p.T;
  if (L.kind === 'slider') return p.S;
  var q = G.couplerPoint(p, L.cp);
  if (L.wrist) return G.add(q, G.polar(platformAngle(L, p), L.wrist.L));
  return q;
}
/* A wrist driven off the coupler by a belt at ratio k - the FRC "virtual
   four-bar". k = 0 keeps the platform at a fixed world angle.
   ponytail: a belt ratio, not a real second loop. A Watt six-bar buys nothing
   here that the ratio does not already teach. */
function platformAngle(L, p) {
  return L.wrist ? G.couplerAngle(p) * L.wrist.k + L.wrist.off : G.couplerAngle(p);
}

/* ---------- kinematics for the two toy kinds ---------- */
function poseOf(L, theta) {
  var m = L.mech;
  if (L.kind === 'crank') return { A: m.A, B: G.add(m.A, G.polar(theta, m.a)), theta: theta };
  if (L.kind === 'chain') {
    var J = G.add(m.A, G.polar(theta, m.a));
    return { A: m.A, B: J, T: G.add(J, G.polar(m.sag, m.b)), theta: theta };
  }
  return G.pose(m, theta);
}
function sweepOf(L, n) {
  n = n || 480;
  if (L.kind === 'fourbar') {
    var sw = G.sweep(L.mech, n);
    return sw;
  }
  var poses = new Array(n), full = true;
  for (var i = 0; i < n; i++) {
    poses[i] = poseOf(L, i / n * TAU);
    if (!poses[i]) full = false;
  }
  return { poses: poses, n: n, full: full };
}

/* ---------- goal evaluation ---------- */
function inArc(L, i, n) {
  if (!L.arc) return true;
  var t = i / n * TAU, lo = L.arc[0], hi = L.arc[1];
  var d = G.wrap(t - lo), span = G.wrap(hi - lo);
  if (span < 0) span += TAU;
  if (d < 0) d += TAU;
  return d <= span;
}
function boxHas(box, p, pad) {
  pad = pad || 0;
  return p.x >= box.x - pad && p.x <= box.x + box.w + pad &&
         p.y >= box.y - pad && p.y <= box.y + box.h + pad;
}
function jointsOf(L, p) {
  if (L.kind === 'crank') return [p.A, p.B];
  if (L.kind === 'chain') return [p.A, p.B, p.T];
  if (L.kind === 'slider') return [p.A, p.B, p.S];
  return [p.A, p.B, p.C, p.D, tool(L, p)];
}

function evaluate(L, sw) {
  var n = sw.n, i, p, res = [], all = true;
  var pts = [], idx = [], live = [];
  for (i = 0; i < n; i++) {
    p = sw.poses[i];
    if (!p) continue;
    live.push(p); idx.push(i); pts.push(tool(L, p));
  }
  var stats = statsOf(L, sw, live, idx, pts);

  for (var gi = 0; gi < L.goals.length; gi++) {
    var g = L.goals[gi], ok = false, k, label = '';
    g.at = null;
    if (g.t === 'full') { ok = sw.full; label = 'crank turns all the way'; }
    else if (g.t === 'gates') {
      ok = true;
      for (k = 0; k < g.gates.length; k++) {
        var hit = false;
        for (i = 0; i < pts.length; i++)
          if (G.dist(pts[i], g.gates[k]) <= g.gates[k].r) { hit = true; break; }
        g.gates[k].hit = hit;
        if (!hit) ok = false;
      }
      label = 'thread every ring';
    }
    else if (g.t === 'level') { ok = stats.tilt !== null && stats.tilt <= g.tol; label = 'platform stays level'; }
    else if (g.t === 'trans') { ok = stats.minTrans !== null && stats.minTrans >= g.min; label = 'no binding'; }
    else if (g.t === 'stroke') {
      ok = stats.stroke !== null && stats.stroke >= g.min && stats.stroke <= g.max;
      label = 'stroke between ' + g.min + ' and ' + g.max;
    }
    else if (g.t === 'rock') { ok = stats.rock !== null && stats.rock >= g.min; label = 'output swings far enough'; }
    else if (g.t === 'hold') {
      for (i = 0; i < pts.length; i++)
        if (G.dist(pts[i], g.zone) <= g.zone.r &&
            G.toggleDeviation(live[i]) * R2D <= g.tol) { ok = true; g.at = idx[i]; break; }
      label = 'locks itself at the target';
    }
    else if (g.t === 'inside') {
      for (i = 0; i < live.length; i++) {
        var j = jointsOf(L, live[i]), inb = true;
        for (k = 0; k < j.length; k++) if (!boxHas(g.box, j[k])) { inb = false; break; }
        if (inb) { ok = true; g.at = idx[i]; break; }
      }
      label = 'stows inside the frame';
    }
    else if (g.t === 'outside') {
      for (i = 0; i < pts.length; i++)
        if (pts[i].x >= g.box.x + g.box.w + g.dist) { ok = true; g.at = idx[i]; break; }
      label = 'reaches past the frame';
    }
    if (!ok) all = false;
    res.push({ t: g.t, ok: ok, label: g.label || label });
  }
  return { goals: res, solved: all, stats: stats };
}

function statsOf(L, sw, live, idx, pts) {
  var s = { tilt: null, minTrans: null, maxMA: null, stroke: null, rock: null,
            toggle: null, grashof: null, reach: null, fold: null };
  var i, p;
  if (L.kind === 'fourbar') {
    s.grashof = G.grashof(L.mech);
    var tl = 0, mt = 1e9, ma = 0, tg = 1e9, any = false;
    /* Output swing has to be unwrapped: atan2 jumps at +-180, so a 20 degree
       rock that happens to straddle the cut would otherwise read as 340. And
       it is measured per continuous run - the swing of one uninterrupted
       motion, not the spread across an assembly gap. */
    var prev = null, acc = 0, lo = 0, hi = 0, best = 0;
    for (i = 0; i < sw.n; i++) {
      p = sw.poses[i];
      if (!p || !inArc(L, i, sw.n)) { prev = null; continue; }
      any = true;
      tl = Math.max(tl, Math.abs(G.wrap(platformAngle(L, p) - (L.levelRef || 0))) * R2D);
      var tt = G.transmission(p) * R2D;
      mt = Math.min(mt, Math.min(tt, 180 - tt));
      tg = Math.min(tg, G.toggleDeviation(p) * R2D);
      var a = G.advantageAt(sw, i);
      if (a !== null && isFinite(a)) ma = Math.max(ma, a);
      var oa = G.ang(G.sub(p.C, p.D));
      if (prev === null) { acc = oa; lo = hi = oa; }
      else { acc += G.wrap(oa - prev); lo = Math.min(lo, acc); hi = Math.max(hi, acc); }
      prev = oa;
      best = Math.max(best, hi - lo);
    }
    if (any) { s.tilt = tl; s.minTrans = mt; s.maxMA = ma; s.toggle = tg; s.rock = best * R2D; }
  }
  if (L.kind === 'slider') {
    var a2 = 1e9, b2 = -1e9;
    for (i = 0; i < sw.n; i++) if (sw.poses[i]) { a2 = Math.min(a2, sw.poses[i].t); b2 = Math.max(b2, sw.poses[i].t); }
    if (b2 > a2) s.stroke = b2 - a2;
  }
  var rmin = 1e9, rmax = -1e9;
  for (i = 0; i < pts.length; i++) {
    var d = G.dist(pts[i], L.mech.A);
    rmin = Math.min(rmin, d); rmax = Math.max(rmax, d);
  }
  if (pts.length) { s.fold = rmin; s.reach = rmax; }
  return s;
}

/* Worst transmission angle over the arc the goals actually care about. */
function minTransOf(L, sw) {
  var lo = 1e9;
  for (var i = 0; i < sw.n; i++) {
    var p = sw.poses[i];
    if (!p || !inArc(L, i, sw.n)) continue;
    var t = G.transmission(p) * R2D;
    lo = Math.min(lo, Math.min(t, 180 - t));
  }
  return lo === 1e9 ? null : lo;
}

/* ---------- gate placement: read them off the solution's own path ---------- */
function gatesFromPath(L, count, radius, g) {
  var sw = sweepOf(L, 480), pts = [], i;
  for (i = 0; i < sw.n; i++) if (sw.poses[i]) pts.push(tool(L, sw.poses[i]));
  if (pts.length < count) return null;
  var out = [], step = Math.floor(pts.length / (count + 1));
  var jitter = Math.floor(g() * step * 0.6);
  for (i = 0; i < count; i++) {
    var p = pts[Math.min(pts.length - 1, step * (i + 1) + jitter - Math.floor(step / 2))];
    out.push({ x: p.x, y: p.y, r: radius });
  }
  return out;
}

/* ---------- generators. Each returns a SOLVED level. ---------- */
var TITLES = {
  crank: ['One Bar', 'Sweep', 'The Arc', 'First Pivot'],
  chain: ['Floppy', 'Two Bones', 'The Wobble'],
  fourbar: ['Closed Loop', 'Four Bars', 'The Cage'],
  grashof: ['Full Circle', 'All The Way Round', 'Spin It'],
  parallel: ['Stay Level', 'Dead Flat', 'No Spill'],
  coupler: ['Curveball', 'Off The Line', 'The Egg'],
  slider: ['Push Rod', 'Straight Line', 'The Piston'],
  toggle: ['Over Center', 'Lock It', 'Dead Point'],
  trans: ['Don’t Bind', 'Good Angles', 'Push Straight'],
  wrist: ['Keep It Flat', 'The Wrist', 'Belted'],
  capstone: ['Frame Perimeter', 'Legal Deploy', 'Match Ready']
};
var WORDS = {
  crank: 'Reach every ring.',
  chain: 'Hit the ring three times in a row.',
  fourbar: 'One input. Same path every time.',
  grashof: 'Make the crank spin all the way around.',
  parallel: 'Carry it without tipping.',
  coupler: 'The tip can leave the circle.',
  slider: 'Turn a circle into a straight push.',
  toggle: 'Hold it with the motor off.',
  trans: 'Same job. Do not let it bind.',
  wrist: 'Move the arm. Keep the hand flat.',
  capstone: 'Stow legal. Deploy far. Stay flat. Lock.'
};

function base(kind, mech, cp) {
  return { kind: kind, mech: mech, cp: cp || null, wrist: null, edit: [], goals: [],
           math: [], arc: null, levelRef: 0 };
}

var GEN = {};

GEN.crank = function (g, d) {
  var A = V(rr(g, 7, 11), rr(g, 5, 9));
  var a = round(rr(g, 3, 6.5), 0.1);
  var L = base('crank', { A: A, a: a });
  L.goals = [{ t: 'gates', gates: gatesFromPath(L, Math.min(1 + Math.floor(d / 2), 3), Math.max(1.4 - d * 0.12, 0.6), g) }];
  L.edit = [{ key: 'a', label: 'link', min: 1.5, max: 8, step: 0.1 }];
  if (d >= 2) L.edit.push({ key: 'Ay', label: 'pivot height', min: 2, max: 11, step: 0.1 });
  L.math = ['lengths'];
  return L;
};

GEN.chain = function (g, d) {
  /* The one hand-authored beat in the game. Two links, two degrees of freedom,
     an elbow that will not sit still - so the tip never lands twice in the same
     place. The ring is placed where the tip WOULD be if the elbow held, and the
     closed version below is a real four-bar whose coupler point passes through
     that exact ring. Closing the loop turns a scatter into a path. */
  var A = V(8, 5), a = 4, b = 3.4, th = 60 * D2R;
  var B = G.add(A, G.polar(th, a));
  var tip = G.add(B, G.polar(th, b));
  var Dg = V(16, 5), cb = 6;
  var C = G.add(B, G.polar(th, cb));
  var L = base('chain', { A: A, a: a, b: b, sag: th });
  L.goals = [{ t: 'gates', gates: [{ x: tip.x, y: tip.y, r: 0.75 }] }];
  L.edit = [];
  L.closed = {
    mech: { A: A, D: Dg, a: a, b: cb, c: G.dist(C, Dg), branch: 1 },
    cp: { r: b, phi: 0 }
  };
  L.math = ['dof'];
  L.scripted = 'chain';
  return L;
};

function fourbarSolution(g, opts) {
  opts = opts || {};
  var d = round(rr(g, 8, 12), 0.1);
  var a = round(rr(g, 2.4, 3.6), 0.1);
  var c = round(rr(g, 5.5, 8), 0.1);
  var b = round(rr(g, Math.max(6, d - a + 0.6), d + a - 0.6), 0.1);
  var m = { A: V(6, 4), D: V(6 + d, 4), a: a, b: b, c: c, branch: opts.branch || 1 };
  return m;
}

GEN.fourbar = function (g, d) {
  var m = fourbarSolution(g);
  var L = base('fourbar', m, { r: round(rr(g, 1.5, 4), 0.1), phi: round(rr(g, -0.9, 0.9), 0.05) });
  L.goals = [{ t: 'gates', gates: gatesFromPath(L, Math.min(2 + Math.floor(d / 2), 4), Math.max(1.1 - d * 0.09, 0.5), g) }];
  L.edit = [{ key: 'b', label: 'coupler', min: m.b - 3, max: m.b + 3, step: 0.1 },
            { key: 'c', label: 'rocker', min: 2.5, max: 10, step: 0.1 }];
  if (d >= 3) L.edit.push({ key: 'Dx', label: 'ground pivot', min: m.D.x - 3, max: m.D.x + 3, step: 0.1 });
  L.math = ['lengths', 'grashof'];
  return L;
};

GEN.grashof = function (g, d) {
  /* solution: a genuine crank-rocker, so s + l < p + q with the crank shortest */
  var gr = round(rr(g, 9, 12), 0.1);
  var a = round(rr(g, 1.8, 2.8), 0.1);
  var c = round(rr(g, 6, 8), 0.1);
  var b = round(rr(g, gr - a + 0.8, gr + a - 0.8), 0.1);
  var m = { A: V(6, 5), D: V(6 + gr, 5), a: a, b: b, c: c, branch: 1 };
  var L = base('fourbar', m, null);
  L.goals = [{ t: 'full' }];
  if (d >= 2) {
    var swing = evaluate(L, sweepOf(L, 480)).stats.rock;
    var mn = Math.min(45 + d * 8, Math.floor(swing) - 4);
    if (mn >= 30) L.goals.push({ t: 'rock', min: mn, label: 'rocker swings ' + mn + '°+' });
  }
  L.edit = [{ key: 'a', label: 'crank', min: 1, max: 7, step: 0.1 },
            { key: 'c', label: 'rocker', min: 3, max: 10, step: 0.1 }];
  if (d >= 3) L.edit.push({ key: 'b', label: 'coupler', min: 5, max: 14, step: 0.1 });
  if (d >= 4) L.edit.push({ key: 'Dx', label: 'ground', min: m.D.x - 4, max: m.D.x + 3, step: 0.1 });
  L.math = ['grashof', 'lengths'];
  return L;
};

GEN.parallel = function (g, d) {
  var gr = round(rr(g, 8, 11), 0.1);
  var a = round(rr(g, 3.5, 5), 0.1);
  var m = { A: V(6, 4), D: V(6 + gr, 4), a: a, b: gr, c: a, branch: 1 };
  var L = base('fourbar', m, { r: gr / 2, phi: 0 });
  L.wrist = { k: 1, off: 0, L: 2.2 };
  L.levelRef = 0;
  var span = Math.min(60 + d * 22, 175) * D2R;
  L.arc = [-span, span];
  L.goals = [{ t: 'level', tol: Math.max(5 - d * 0.7, 0.8) }];
  L.goals.push({ t: 'gates', gates: gatesFromPath(L, 1 + Math.floor(d / 3), 1.0, g) });
  L.edit = [{ key: 'c', label: 'rocker', min: 2, max: 8, step: 0.1 },
            { key: 'b', label: 'coupler', min: gr - 4, max: gr + 4, step: 0.1 }];
  if (d >= 3) L.edit.push({ key: 'Dx', label: 'ground pivot', min: m.D.x - 4, max: m.D.x + 4, step: 0.1 });
  L.math = ['tilt', 'lengths'];
  return L;
};

GEN.coupler = function (g, d) {
  var m = fourbarSolution(g);
  var L = base('fourbar', m, { r: round(rr(g, 2.5, 5), 0.1), phi: round(rr(g, 0.5, 1.5), 0.05) });
  L.goals = [{ t: 'gates', gates: gatesFromPath(L, Math.min(3 + Math.floor(d / 3), 5), Math.max(1.1 - d * 0.08, 0.5), g) }];
  L.edit = [{ key: 'cpr', label: 'tool offset', min: 0.5, max: 7, step: 0.1 },
            { key: 'cpphi', label: 'tool angle', min: -170, max: 170, step: 2 }];
  if (d >= 2) L.edit.push({ key: 'c', label: 'rocker', min: 3, max: 10, step: 0.1 });
  if (d >= 4) L.edit.push({ key: 'b', label: 'coupler', min: m.b - 3, max: m.b + 3, step: 0.1 });
  L.math = ['lengths', 'grashof'];
  return L;
};

GEN.slider = function (g, d) {
  var a = round(rr(g, 2, 4), 0.1);
  var e = round(rr(g, 4.5, 7.5), 0.1);          /* absolute height of the slide */
  var b = round(rr(g, a + 3, a + 7), 0.1);
  var m = { kind: 'slider', A: V(7, 6), a: a, b: b, e: e, P0: V(0, e), U: V(1, 0), branch: 1 };
  var L = base('slider', m);
  var st0 = null;
  (function () {
    var sw = sweepOf(L, 480), lo = 1e9, hi = -1e9;
    for (var i = 0; i < sw.n; i++) if (sw.poses[i]) { lo = Math.min(lo, sw.poses[i].t); hi = Math.max(hi, sw.poses[i].t); }
    st0 = hi - lo;
  })();
  var band = Math.max(0.3, 0.55 - d * 0.04);
  L.goals = [{ t: 'stroke', min: round(st0 - band, 0.1), max: round(st0 + band, 0.1) }];
  L.goals.push({ t: 'gates', gates: gatesFromPath(L, 1 + Math.floor(d / 3), 0.8, g) });
  L.edit = [{ key: 'a', label: 'crank', min: 1, max: 6, step: 0.1 },
            { key: 'b', label: 'rod', min: 3, max: 12, step: 0.1 }];
  if (d >= 2) L.edit.push({ key: 'e', label: 'slide height', min: 2, max: 10, step: 0.1 });
  L.math = ['stroke', 'lengths'];
  return L;
};

GEN.toggle = function (g, d) {
  var m = fourbarSolution(g);
  var L = base('fourbar', m, null);
  var sw = sweepOf(L, 480), best = -1, bestv = 1e9;
  for (var i = 0; i < sw.n; i++) {
    var p = sw.poses[i];
    if (!p) continue;
    var t = G.toggleDeviation(p) * R2D;
    if (t < bestv) { bestv = t; best = i; }
  }
  if (best < 0) return GEN.toggle(mkrng(Math.floor(g() * 1e9)), d);
  var z = tool(L, sw.poses[best]);
  L.goals = [{ t: 'hold', zone: { x: z.x, y: z.y, r: Math.max(1.4 - d * 0.1, 0.7) }, tol: Math.max(9 - d, 3) }];
  if (d >= 3 && sw.full) L.goals.push({ t: 'full' });
  L.edit = [{ key: 'b', label: 'coupler', min: m.b - 3.5, max: m.b + 3.5, step: 0.1 },
            { key: 'c', label: 'rocker', min: 3, max: 10, step: 0.1 }];
  if (d >= 2) L.edit.push({ key: 'a', label: 'crank', min: 1.2, max: 6, step: 0.1 });
  L.math = ['toggle', 'ma', 'trans'];
  return L;
};

GEN.trans = function (g, d) {
  var m = fourbarSolution(g);
  var L = base('fourbar', m, { r: round(rr(g, 1.5, 3.5), 0.1), phi: round(rr(g, -0.6, 0.6), 0.05) });
  var lo = minTransOf(L, sweepOf(L, 480));
  if (lo === null || lo < 24) return GEN.trans(mkrng(Math.floor(g() * 1e9) + 1), d);
  var need = Math.min(Math.floor(lo) - 2, 30 + d * 3);
  L.goals = [{ t: 'gates', gates: gatesFromPath(L, 2, Math.max(1.1 - d * 0.07, 0.55), g) },
             { t: 'trans', min: need, label: 'transmission angle ≥ ' + need + '°' }];
  L.edit = [{ key: 'c', label: 'rocker', min: 3, max: 10, step: 0.1 },
            { key: 'b', label: 'coupler', min: m.b - 3, max: m.b + 3, step: 0.1 }];
  if (d >= 3) L.edit.push({ key: 'Dx', label: 'ground', min: m.D.x - 3, max: m.D.x + 3, step: 0.1 });
  L.math = ['trans', 'ma', 'lengths'];
  return L;
};

GEN.wrist = function (g, d) {
  var gr = round(rr(g, 8, 11), 0.1);
  var a = round(rr(g, 3, 4.5), 0.1);
  var c = round(rr(g, 4.5, 7), 0.1);
  var b = round(rr(g, gr - a + 1, gr + a - 1), 0.1);
  var m = { A: V(6, 4), D: V(6 + gr, 4), a: a, b: b, c: c, branch: 1 };
  var L = base('fourbar', m, { r: round(rr(g, 3, 6), 0.1), phi: round(rr(g, -0.4, 0.4), 0.05) });
  L.wrist = { k: 0, off: 0, L: 2.4 };   /* k = 0 -> hand holds a fixed world angle */
  L.arc = [-Math.min(50 + d * 15, 170) * D2R, Math.min(50 + d * 15, 170) * D2R];
  L.goals = [{ t: 'level', tol: Math.max(6 - d * 0.6, 1.5) },
             { t: 'gates', gates: gatesFromPath(L, 2, Math.max(1.2 - d * 0.08, 0.6), g) }];
  L.edit = [{ key: 'wk', label: 'belt ratio', min: -2, max: 2, step: 0.05 },
            { key: 'woff', label: 'hand angle', min: -90, max: 90, step: 2 },
            { key: 'c', label: 'rocker', min: 3, max: 10, step: 0.1 }];
  L.math = ['tilt', 'lengths'];
  return L;
};

GEN.capstone = function (g, d) {
  /* The frame perimeter is measured off the arm's own tucked-in pose, and the
     reach requirement off its own furthest pose. Both constraints are then
     true of the solution by construction - the player has to rediscover the
     geometry that makes them true, not guess at numbers we invented. */
  var gr = round(rr(g, 6.5, 8.5), 0.1);
  var a = round(rr(g, 3.2, 4.4), 0.1);
  var m = { A: V(5, 2.5), D: V(5 + gr, 2.5), a: a, b: gr, c: a, branch: 1 };
  var L = base('fourbar', m, { r: round(rr(g, gr * 0.45, gr * 0.6), 0.1), phi: 0 });
  L.wrist = { k: 1, off: 0, L: round(rr(g, 2.2, 3.2), 0.1) };
  L.arc = [-110 * D2R, 110 * D2R];

  var sw = sweepOf(L, 480), i, k, best = null, maxx = -1e9;
  for (i = 0; i < sw.n; i++) {
    var p = sw.poses[i];
    if (!p) continue;
    var j = jointsOf(L, p), x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (k = 0; k < j.length; k++) {
      x0 = Math.min(x0, j[k].x); x1 = Math.max(x1, j[k].x);
      y0 = Math.min(y0, j[k].y); y1 = Math.max(y1, j[k].y);
    }
    var area = (x1 - x0) * (y1 - y0 + 2);
    if (!best || area < best.area) best = { area: area, x0: x0, x1: x1, y0: y0, y1: y1 };
    maxx = Math.max(maxx, tool(L, p).x);
  }
  if (!best) return GEN.capstone(mkrng(Math.floor(g() * 1e9) + 1), d);
  var box = { x: round(best.x0 - 0.45, 0.1), y: 0,
              w: round(best.x1 - best.x0 + 0.9, 0.1),
              h: round(Math.max(best.y1, m.A.y + a) + 0.7, 0.1) };
  var over = maxx - (box.x + box.w) - 0.25;
  if (over < 0.8) return GEN.capstone(mkrng(Math.floor(g() * 1e9) + 1), d);
  var need = round(Math.min(over, 1.2 + d * 0.5), 0.1);

  L.box = box;
  L.goals = [
    { t: 'inside', box: box, label: 'stows inside the frame' },
    { t: 'outside', box: box, dist: need, label: 'reaches ' + need + ' past it' },
    { t: 'level', tol: Math.max(6 - d * 0.5, 2) }
  ];
  if (d >= 3) {
    var clo = minTransOf(L, sw);
    if (clo !== null && clo > 25)
      L.goals.push({ t: 'trans', min: Math.min(Math.floor(clo) - 2, 25 + d * 2), label: 'no binding' });
  }
  L.edit = [{ key: 'a', label: 'crank', min: 2, max: 6.5, step: 0.1 },
            { key: 'b', label: 'coupler', min: gr - 3.5, max: gr + 3.5, step: 0.1 },
            { key: 'c', label: 'rocker', min: 2, max: 6.5, step: 0.1 },
            { key: 'wk', label: 'belt ratio', min: -2, max: 2, step: 0.05 }];
  L.math = ['tilt', 'grashof', 'trans', 'lengths'];
  return L;
};

/* ---------- the ladder ---------- */
var CONCEPTS = [
  { key: 'crank',    name: 'Grounded bar',  icon: '╱', teaches: 'one pivot, one circle' },
  { key: 'chain',    name: 'Loose chain',   icon: '〰', teaches: 'two joints wander' },
  { key: 'fourbar',  name: 'Four-bar',      icon: '▱', teaches: 'closing the loop' },
  { key: 'grashof',  name: 'Grashof',       icon: '↻', teaches: 's + l < p + q' },
  { key: 'parallel', name: 'Parallelogram', icon: '▭', teaches: 'a = c, b = d' },
  { key: 'coupler',  name: 'Coupler curve', icon: '◠', teaches: 'paths off the circle' },
  { key: 'slider',   name: 'Slider-crank',  icon: '⇄', teaches: 'stroke = 2 x crank' },
  { key: 'toggle',   name: 'Over-centre',   icon: '◤', teaches: 'dead point holds load' },
  { key: 'trans',    name: 'Transmission',  icon: '∡', teaches: 'angle sets the force' },
  { key: 'wrist',    name: 'Virtual 4-bar', icon: '⊢', teaches: 'ratio sets the hand' },
  { key: 'capstone', name: 'Field legal',   icon: '✦', teaches: 'all of it at once' }
];
function conceptAt(k) {
  for (var i = 0; i < CONCEPTS.length; i++) if (CONCEPTS[i].key === k) return CONCEPTS[i];
  return null;
}
function conceptIndex(k) {
  for (var i = 0; i < CONCEPTS.length; i++) if (CONCEPTS[i].key === k) return i;
  return -1;
}

/* ---------- carry-forward: older concepts reappear as extra constraints ---------- */
function mixin(L, d, unlocked, g) {
  if (d < 3 || L.kind !== 'fourbar' || L.scripted) return;
  var have = {}, i;
  for (i = 0; i < L.goals.length; i++) have[L.goals[i].t] = 1;
  var pool = [];
  if (unlocked.indexOf('grashof') >= 0 && !have.full && !have.rock) pool.push('full');
  if (unlocked.indexOf('trans') >= 0 && !have.trans) pool.push('trans');
  if (unlocked.indexOf('toggle') >= 0 && !have.hold) pool.push('toggle-lite');
  if (!pool.length) return;
  var sw = sweepOf(L, 480);
  var choice = pick(g, pool);
  if (choice === 'full' && sw.full) {
    L.goals.push({ t: 'full', label: 'and it still spins right round' });
    if (L.math.indexOf('grashof') < 0) L.math.push('grashof');
  } else if (choice === 'trans') {
    var lo = minTransOf(L, sw);
    var need = lo === null ? 0 : Math.floor(lo) - 3;
    if (need >= 20) {
      L.goals.push({ t: 'trans', min: need, label: 'and never binds (≥ ' + need + '°)' });
      if (L.math.indexOf('trans') < 0) L.math.push('trans');
    }
  }
}

/* ---------- scramble the editable parameters ----------
   Random perturbation is not enough on its own: a coarse goal like "does it
   spin all the way round" survives most random nudges, and the player is
   handed a level that is already solved. So try random first, then fall back
   to scanning a parameter's range for a value that provably breaks the goal
   and is as far from the solution as the range allows. */
function shuffle(arr, g) {
  for (var i = arr.length - 1; i > 0; i--) {
    var j = Math.floor(g() * (i + 1));
    var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
  }
  return arr;
}
function viable(L) {
  var sw = sweepOf(L, 240), live = 0;
  for (var i = 0; i < sw.n; i++) if (sw.poses[i]) live++;
  if (live < sw.n * 0.35) return null;
  return evaluate(L, sw);
}
function restore(L, sol) {
  for (var k in sol) if (sol.hasOwnProperty(k)) setp(L, k, sol[k]);
}
function scramble(L, d, g) {
  var i, e, sol = {};
  for (i = 0; i < L.edit.length; i++) sol[L.edit[i].key] = getp(L, L.edit[i].key);
  L.solution = sol;

  for (var attempt = 0; attempt < 40; attempt++) {
    restore(L, sol);
    var howMany = Math.min(L.edit.length, 1 + Math.floor(d / 2) + Math.floor(attempt / 10));
    var want = 0.12 + Math.min(d, 6) * 0.06 + Math.floor(attempt / 10) * 0.1;
    var order = shuffle(L.edit.slice(), g);
    for (i = 0; i < howMany; i++) {
      e = order[i];
      var span = e.max - e.min, v, tries = 0;
      do { v = round(rr(g, e.min, e.max), e.step); tries++; }
      while (Math.abs(v - sol[e.key]) < span * want && tries < 40);
      setp(L, e.key, Math.max(e.min, Math.min(e.max, v)));
    }
    var r = viable(L);
    if (r && !r.solved) return;
  }

  /* directed break: walk each parameter across its range and keep the value
     that fails the goal from furthest away. */
  var best = null;
  for (i = 0; i < L.edit.length; i++) {
    e = L.edit[i];
    var steps = Math.min(40, Math.max(8, Math.round((e.max - e.min) / e.step)));
    for (var k = 0; k <= steps; k++) {
      restore(L, sol);
      var val = round(e.min + (e.max - e.min) * k / steps, e.step);
      if (Math.abs(val - sol[e.key]) < 1e-9) continue;
      setp(L, e.key, val);
      var rr2 = viable(L);
      if (!rr2 || rr2.solved) continue;
      var far = Math.abs(val - sol[e.key]) / (e.max - e.min);
      if (!best || far > best.far) best = { key: e.key, val: val, far: far };
    }
  }
  restore(L, sol);
  if (best) setp(L, best.key, best.val);
}

/* ---------- public builder ---------- */
function make(key, difficulty, seed, unlocked, depth) {
  var g = mkrng(seed);
  var d = Math.max(1, Math.min(9, difficulty | 0));
  var L = GEN[key](g, d);
  L.concept = key;
  L.difficulty = d;
  L.seed = seed;
  L.id = key + '-' + d + '-' + seed;
  L.title = pick(g, TITLES[key]);
  L.words = WORDS[key];
  L.budget = Math.max(3, L.edit.length * 3 - Math.floor(d / 2));
  mixin(L, d, unlocked || [], g);
  if (L.scripted) return L;
  scramble(L, d, g);
  /* A generous ring can make a level unbreakable - every parameter still
     threads it. Shrink the rings and re-scramble rather than shipping a level
     that is already solved. */
  for (var tries = 0; tries < 4; tries++) {
    if (!evaluate(L, sweepOf(L, 240)).solved) break;
    var shrank = false;
    for (var gi = 0; gi < L.goals.length; gi++) {
      var go = L.goals[gi];
      if (go.t !== 'gates') continue;
      for (var k = 0; k < go.gates.length; k++)
        if (go.gates[k].r > 0.36) { go.gates[k].r = Math.max(0.35, go.gates[k].r * 0.7); shrank = true; }
    }
    if (!shrank) break;
    scramble(L, d, g);
  }
  if (evaluate(L, sweepOf(L, 240)).solved && (depth || 0) < 6)
    return make(key, difficulty, (seed * 1103515245 + 12345) >>> 0, unlocked, (depth || 0) + 1);
  return L;
}

return {
  CONCEPTS: CONCEPTS, conceptAt: conceptAt, conceptIndex: conceptIndex,
  make: make, evaluate: evaluate, sweepOf: sweepOf, poseOf: poseOf,
  tool: tool, platformAngle: platformAngle, getp: getp, setp: setp,
  jointsOf: jointsOf, mkrng: mkrng, inArc: inArc
};
})();
if (typeof module !== 'undefined') module.exports = Levels;
