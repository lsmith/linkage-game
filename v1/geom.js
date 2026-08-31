/* geom.js - closed-form linkage math. No physics engine, no solver iteration.
   Everything here is trig on circles and lines. Angles are radians, +y is up. */
var Geom = (function () {
'use strict';

var TAU = Math.PI * 2;

function V(x, y) { return { x: x, y: y }; }
function add(p, q) { return V(p.x + q.x, p.y + q.y); }
function sub(p, q) { return V(p.x - q.x, p.y - q.y); }
function mul(p, s) { return V(p.x * s, p.y * s); }
function dist(p, q) { return Math.hypot(p.x - q.x, p.y - q.y); }
function ang(p) { return Math.atan2(p.y, p.x); }
function polar(t, r) { return V(Math.cos(t) * r, Math.sin(t) * r); }
function deg(t) { return t * 180 / Math.PI; }

/* wrap to (-PI, PI] */
function wrap(t) {
  t = (t + Math.PI) % TAU;
  if (t < 0) t += TAU;
  return t - Math.PI;
}

/* Intersection of two circles, picking the solution on `sign` side of the
   center line. null when the circles cannot reach each other - that is a
   locked linkage, not an error. */
function circleCircle(c1, r1, c2, r2, sign) {
  var dx = c2.x - c1.x, dy = c2.y - c1.y;
  var D = Math.hypot(dx, dy);
  if (D < 1e-9) return null;
  if (D > r1 + r2 + 1e-9) return null;
  if (D < Math.abs(r1 - r2) - 1e-9) return null;
  var a = (r1 * r1 - r2 * r2 + D * D) / (2 * D);
  var h2 = r1 * r1 - a * a;
  var h = h2 > 0 ? Math.sqrt(h2) : 0;
  var ux = dx / D, uy = dy / D;
  return V(c1.x + a * ux - sign * h * uy, c1.y + a * uy + sign * h * ux);
}

/* Four-bar. m = {A, D, a, b, c, branch}
   A,D ground pivots; a = crank A-B; b = coupler B-C; c = rocker D-C. */
function fourbar(m, theta) {
  var B = add(m.A, polar(theta, m.a));
  var C = circleCircle(B, m.b, m.D, m.c, m.branch);
  if (!C) return null;
  return { A: m.A, B: B, C: C, D: m.D, theta: theta };
}

/* A point rigidly attached to the coupler link, given in (r, phi) polar
   coordinates measured from B in the coupler's own frame. */
function couplerPoint(pose, cp) {
  if (!cp) return pose.C;
  var base = ang(sub(pose.C, pose.B));
  return add(pose.B, polar(base + cp.phi, cp.r));
}

/* Angle of the coupler link in world space - this is what stays constant on a
   parallelogram linkage. */
function couplerAngle(pose) { return ang(sub(pose.C, pose.B)); }

/* Transmission angle: the angle at C between coupler and rocker. Near 90 the
   linkage pushes well; near 0 or 180 it binds. */
function transmission(pose) {
  var u = ang(sub(pose.B, pose.C));
  var v = ang(sub(pose.D, pose.C));
  return Math.abs(wrap(u - v));
}

/* How close the crank and coupler are to collinear. 0 = dead point (toggle),
   where the linkage cannot be back-driven and holds a load with no torque. */
function toggleDeviation(pose) {
  var u = ang(sub(pose.B, pose.A));
  var v = ang(sub(pose.C, pose.B));
  var k = Math.abs(wrap(u - v));
  return Math.min(k, Math.PI - k);
}

/* Mechanical advantage = |dTheta_in / dTheta_out|, from neighbouring sweep
   samples. ponytail: numeric derivative rather than the closed form - exact
   enough for a meter, and impossible to get algebraically wrong. */
function advantageAt(sw, i) {
  var p0 = sw.poses[(i - 1 + sw.n) % sw.n], p2 = sw.poses[(i + 1) % sw.n];
  if (!p0 || !p2 || !sw.poses[i]) return null;
  var dout = wrap(ang(sub(p2.C, p2.D)) - ang(sub(p0.C, p0.D)));
  var din = 2 * TAU / sw.n;
  if (Math.abs(dout) < 1e-12) return Infinity;
  return Math.abs(din / dout);
}

/* Grashof classification. Link order around the loop is
   ground - crank - coupler - rocker, and which link is shortest decides the
   motion type once s + l < p + q holds. */
function grashof(m) {
  var d = dist(m.A, m.D);
  var L = [
    { n: 'ground', v: d }, { n: 'crank', v: m.a },
    { n: 'coupler', v: m.b }, { n: 'rocker', v: m.c }
  ];
  var s = L.slice().sort(function (x, y) { return x.v - y.v; });
  var sum = s[0].v + s[3].v, other = s[1].v + s[2].v;
  var type;
  if (Math.abs(sum - other) <= 1e-6) type = 'change point';
  else if (sum > other) type = 'triple rocker';
  else if (s[0].n === 'ground') type = 'double crank';
  else if (s[0].n === 'coupler') type = 'double rocker';
  else type = 'crank rocker';
  return {
    d: d, s: s[0].v, l: s[3].v, sum: sum, other: other,
    grashof: sum < other - 1e-6, shortest: s[0].n, type: type
  };
}

/* Slider-crank. m = {A, a, b, P0, U, branch} where the slider runs along the
   line P0 + t*U (U must be unit length). */
function slider(m, theta) {
  var B = add(m.A, polar(theta, m.a));
  var w = sub(m.P0, B);
  var bq = 2 * (w.x * m.U.x + w.y * m.U.y);
  var cq = w.x * w.x + w.y * w.y - m.b * m.b;
  var disc = bq * bq - 4 * cq;
  if (disc < 0) return null;
  var sq = Math.sqrt(disc);
  var t = m.branch > 0 ? (-bq + sq) / 2 : (-bq - sq) / 2;
  return { A: m.A, B: B, S: add(m.P0, mul(m.U, t)), t: t, theta: theta };
}

function pose(m, theta) {
  return m.kind === 'slider' ? slider(m, theta) : fourbar(m, theta);
}

/* Sample the whole input rotation.

   A four-bar has two assembly branches, and picking by a fixed side of the
   center line breaks at a change point - which is precisely the configuration
   a parallelogram linkage sits in at both ends of its stroke. So: seed where
   the two branches are furthest apart (least ambiguous), then walk the circle
   choosing whichever solution continues the motion. Physically this is a
   linkage that keeps its branch, which is what a real one with a hard stop
   does. Without the stop it really can flip - that is the lesson, not a bug.

   ponytail: 720 samples, no closed-form limit solve. One code path covers
   full-rotation, rocking, and change-point linkages. */
function sweep(m, n) {
  n = n || 720;
  var i, t, poses = new Array(n), full = true;
  for (i = 0; i < n; i++) poses[i] = null;

  if (m.kind === 'slider') {
    for (i = 0; i < n; i++) {
      poses[i] = slider(m, i / n * TAU);
      if (!poses[i]) full = false;
    }
    return { poses: poses, n: n, full: full };
  }

  var seed = -1, bestGap = -1, both = new Array(n);
  var side = function (P) {
    return (m.D.x - m.A.x) * (P.y - m.A.y) - (m.D.y - m.A.y) * (P.x - m.A.x);
  };
  for (i = 0; i < n; i++) {
    var B = add(m.A, polar(i / n * TAU, m.a));
    var s1 = circleCircle(B, m.b, m.D, m.c, 1);
    var s2 = circleCircle(B, m.b, m.D, m.c, -1);
    both[i] = { B: B, s1: s1, s2: s2 };
    if (!s1 && !s2) { full = false; continue; }
    var gap = (s1 && s2) ? dist(s1, s2) : 0;
    if (gap > bestGap) { bestGap = gap; seed = i; }
  }
  if (seed < 0) return { poses: poses, n: n, full: false };

  var prev = null, prev2 = null;
  for (var k = 0; k < n; k++) {
    var idx = (seed + k) % n, e = both[idx], C;
    if (!e.s1 && !e.s2) { prev = prev2 = null; continue; }
    if (!e.s1 || !e.s2) C = e.s1 || e.s2;
    else if (!prev) {
      /* Seed branch: "same side of the ground line as the crank pin" is a
         stable, physical convention - it is the open (uncrossed) linkage, and
         for a parallelogram it is the parallel assembly rather than the
         antiparallel one. The rotating center line cannot express that. */
      var sb = side(e.B), s1s = side(e.s1), s2s = side(e.s2);
      if (Math.abs(sb) > 1e-6 && (s1s > 0) !== (s2s > 0)) {
        var want = m.branch > 0 ? (sb > 0) : (sb <= 0);
        C = ((s1s > 0) === want) ? e.s1 : e.s2;
      } else C = m.branch > 0 ? e.s1 : e.s2;
    }
    else {
      var px = prev2 ? 2 * prev.x - prev2.x : prev.x;
      var py = prev2 ? 2 * prev.y - prev2.y : prev.y;
      var d1 = Math.hypot(e.s1.x - px, e.s1.y - py);
      var d2 = Math.hypot(e.s2.x - px, e.s2.y - py);
      C = d1 <= d2 ? e.s1 : e.s2;
    }
    poses[idx] = { A: m.A, B: e.B, C: C, D: m.D, theta: idx / n * TAU };
    prev2 = prev; prev = C;
  }
  return { poses: poses, n: n, full: full };
}

/* Split a sweep into contiguous runs of indices where the linkage assembles.
   When it never fails, one run covering the whole circle. */
function runs(sw) {
  var n = sw.n, i;
  if (sw.full) {
    var all = [];
    for (i = 0; i < n; i++) all.push(i);
    return [all];
  }
  var start = -1;
  for (i = 0; i < n; i++) if (!sw.poses[i]) { start = i; break; }
  if (start < 0) return [];
  var out = [], cur = null;
  for (var k = 0; k < n; k++) {
    var idx = (start + k) % n;
    if (sw.poses[idx]) { if (!cur) { cur = []; out.push(cur); } cur.push(idx); }
    else cur = null;
  }
  return out;
}

var api = {
  TAU: TAU, V: V, add: add, sub: sub, mul: mul, dist: dist, ang: ang,
  polar: polar, wrap: wrap, deg: deg, circleCircle: circleCircle,
  fourbar: fourbar, slider: slider, pose: pose, couplerPoint: couplerPoint,
  couplerAngle: couplerAngle, transmission: transmission,
  toggleDeviation: toggleDeviation, advantageAt: advantageAt, grashof: grashof,
  sweep: sweep, runs: runs
};
if (typeof module !== 'undefined') module.exports = api;
return api;
})();
