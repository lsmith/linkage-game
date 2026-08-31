/* scene.js — the diorama. Every drawing primitive lives here; nothing in this
   file knows what a linkage is.

   The 3D read comes from three cheap tricks, not a renderer: bars are rounded
   rects filled with a cross-axis gradient inside a rotated group (so shading
   turns with the bar and it reads as a turned rod), everything casts a soft
   skewed shadow onto the ground plane, and the scene recedes through three
   depth layers with falling contrast. */
var Scene = (function () {
'use strict';
var G = Geom, NS = 'http://www.w3.org/2000/svg';

function el(tag, at, parent) {
  var e = document.createElementNS(NS, tag), k;
  for (k in at) if (at.hasOwnProperty(k) && at[k] !== null && at[k] !== undefined) e.setAttribute(k, at[k]);
  if (parent) parent.appendChild(e);
  return e;
}
function clear(n) { while (n.firstChild) n.removeChild(n.firstChild); }
function n2(v) { return Math.round(v * 1000) / 1000; }

/* ---------- the sun, and what it does to everything ---------- */
var SUN = { x: -0.55, y: 1 };          /* direction light arrives from */
var SKEW = 0.30;                       /* how far a shadow leans per unit of height */
var FLAT = 0.015;                      /* how much height survives on the ground plane */

function proj(p, gy) {
  var h = p.y - gy;
  return { x: p.x + h * SKEW, y: gy + h * FLAT };
}
function shade(h) { return Math.max(0.10, 0.34 - h * 0.010); }

/* ---------- bars ---------- */
/* A rod: rounded rect in a rotated frame, flipped so its lit face keeps
   pointing at the sky however the bar swings. */
function rod(layer, P, Q, w, grad, opt) {
  opt = opt || {};
  var dx = Q.x - P.x, dy = Q.y - P.y, len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  var a = Math.atan2(dy, dx);
  var flip = Math.abs(G.wrap(a)) > Math.PI / 2 ? -1 : 1;
  var g = el('g', { transform: 'translate(' + n2(P.x) + ',' + n2(P.y) + ') rotate(' +
    n2(a * 180 / Math.PI) + ') scale(1,' + flip + ')' }, layer);
  if (opt.ghost) {
    el('rect', { x: -w / 2, y: -w / 2, width: len + w, height: w, rx: w / 2,
      fill: '#6a5233', opacity: .17 }, g);
    return g;
  }
  el('rect', { x: -w / 2, y: -w / 2 - w * 0.07, width: len + w, height: w, rx: w / 2,
    fill: '#5b4327', opacity: .26 }, g);
  el('rect', { x: -w / 2, y: -w / 2, width: len + w, height: w, rx: w / 2,
    fill: 'url(#' + grad + ')' }, g);
  el('rect', { x: w * 0.2, y: w * 0.09, width: Math.max(0.01, len - w * 0.4), height: w * 0.2,
    rx: w * 0.1, fill: '#fff', opacity: .34 }, g);
  if (opt.glow)
    el('rect', { x: -w / 2, y: -w / 2, width: len + w, height: w, rx: w / 2,
      fill: 'none', stroke: '#fff6d0', 'stroke-width': w * 0.16, opacity: .85 }, g);
  return g;
}

function rodShadow(layer, P, Q, w, gy) {
  gy = gy || 0;
  var p = proj(P, gy), q = proj(Q, gy);
  el('line', { x1: n2(p.x), y1: n2(p.y), x2: n2(q.x), y2: n2(q.y), stroke: '#46351f',
    'stroke-width': w * 1.1, 'stroke-linecap': 'round',
    opacity: shade((P.y + Q.y) / 2 - gy) }, layer);
}

/* ---------- joints ---------- */
function pin(layer, p, r) {
  r = r || 0.3;
  el('circle', { cx: n2(p.x), cy: n2(p.y - r * 0.12), r: r * 1.05, fill: '#4a3a22', opacity: .3 }, layer);
  el('circle', { cx: n2(p.x), cy: n2(p.y), r: r, fill: 'url(#brass)',
    stroke: '#7d5717', 'stroke-width': r * 0.17 }, layer);
  el('circle', { cx: n2(p.x - r * 0.28), cy: n2(p.y + r * 0.28), r: r * 0.28,
    fill: '#fff', opacity: .55 }, layer);
}

/* A grounded pivot is a post standing in the grass, not a triangle. */
function post(layer, p, ground) {
  var y0 = ground === undefined ? 0 : ground;
  el('ellipse', { cx: n2(p.x + 0.3), cy: n2(y0 + 0.05), rx: 1.0, ry: 0.3,
    fill: '#4a3a22', opacity: .22 }, layer);
  rod(layer, { x: p.x, y: y0 + 0.15 }, { x: p.x, y: p.y }, 0.66, 'timber');
  el('ellipse', { cx: n2(p.x), cy: n2(y0 + 0.16), rx: 0.82, ry: 0.28, fill: '#7fa257' }, layer);
  el('ellipse', { cx: n2(p.x), cy: n2(y0 + 0.24), rx: 0.66, ry: 0.2, fill: '#9dbd6d' }, layer);
}

/* ---------- the thing you are steering ---------- */
function lantern(layer, p, r) {
  r = r || 0.42;
  el('circle', { cx: n2(p.x), cy: n2(p.y), r: r * 6.5, fill: 'url(#lamp)', opacity: .55 }, layer);
  el('circle', { cx: n2(p.x), cy: n2(p.y), r: r, fill: 'url(#lamp)' }, layer);
  el('circle', { cx: n2(p.x), cy: n2(p.y), r: r * 0.62, fill: '#fffdf0' }, layer);
  el('circle', { cx: n2(p.x - r * 0.2), cy: n2(p.y + r * 0.24), r: r * 0.2,
    fill: '#fff' }, layer);
}

/* ---------- rings to thread ---------- */
function ring(layer, z, hit, t) {
  var bob = Math.sin(t * 0.0016 + z.x * 0.9) * 0.11;
  var g = el('g', { transform: 'translate(0,' + n2(bob) + ')' }, layer);
  el('circle', { cx: n2(z.x), cy: n2(z.y), r: z.r * 2.6,
    fill: 'url(#' + (hit ? 'ringdone' : 'ringlight') + ')' }, g);
  el('circle', { cx: n2(z.x), cy: n2(z.y - 0.07), r: z.r, fill: 'none',
    stroke: hit ? '#3f7a2c' : '#a8781f', 'stroke-width': 0.26 }, g);
  el('circle', { cx: n2(z.x), cy: n2(z.y), r: z.r, fill: 'none',
    stroke: hit ? '#b6e88a' : '#ffdf9b', 'stroke-width': 0.15 }, g);
  var n = 5;
  for (var i = 0; i < n; i++) {
    var a = t * 0.0009 + i / n * Math.PI * 2 + z.x;
    var rr = z.r * (1.42 + Math.sin(t * 0.002 + i) * 0.1);
    el('circle', { cx: n2(z.x + Math.cos(a) * rr), cy: n2(z.y + Math.sin(a) * rr * 0.85),
      r: 0.075, fill: hit ? '#d6f5b4' : '#ffe9b8',
      opacity: 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.003 + i * 2)) }, g);
  }
  return g;
}

function holdZone(layer, z, done, t) {
  var g = el('g', {}, layer);
  el('circle', { cx: n2(z.x), cy: n2(z.y), r: z.r * 2.3,
    fill: 'url(#' + (done ? 'ringdone' : 'ringlight') + ')' }, g);
  el('circle', { cx: n2(z.x), cy: n2(z.y), r: z.r, fill: 'none',
    stroke: done ? '#5f9e4a' : '#b98a2e', 'stroke-width': 0.16,
    'stroke-dasharray': (z.r * 0.5) + ' ' + (z.r * 0.33) }, g);
  return g;
}

/* ---------- ground ---------- */
var GREENS = ['#6f9451', '#7fa257', '#8cb063', '#688c4b', '#9abd6f'];

function ground(layer, x0, x1, seed, pal) {
  pal = pal || {};
  var rng = Levels.mkrng(seed >>> 0), i;
  var w = x1 - x0;
  el('rect', { x: n2(x0), y: -60, width: n2(w), height: 60, fill: '#5b4229' }, layer);
  el('rect', { x: n2(x0), y: -9, width: n2(w), height: 9, fill: 'url(#soil)' }, layer);
  el('rect', { x: n2(x0), y: -0.7, width: n2(w), height: 0.7, fill: 'url(#grass)' }, layer);
  /* the grass does not end in a ruled line - it crumbles into the soil */
  var crumb = 'M' + n2(x0) + ' -0.7';
  for (var cx = x0; cx < x1; cx += 0.7)
    crumb += ' Q' + n2(cx + 0.35) + ' ' + n2(-0.7 - 0.16 - rng() * 0.34) + ' ' + n2(Math.min(cx + 0.7, x1)) + ' -0.72';
  crumb += ' L' + n2(x1) + ' -0.7 Z';
  el('path', { d: crumb, fill: 'url(#grass)' }, layer);
  /* pebbles and roots so the cut face is not a flat band */
  for (i = 0; i < Math.max(8, w * 0.9); i++) {
    var px = x0 + rng() * w, py = -0.9 - rng() * 5.5, pr = 0.1 + rng() * 0.2;
    el('ellipse', { cx: n2(px), cy: n2(py), rx: n2(pr * 1.5), ry: n2(pr),
      fill: rng() > .5 ? '#9c7852' : '#775737', opacity: .55 }, layer);
  }
  /* the lit lip where grass meets air */
  el('rect', { x: n2(x0), y: -0.13, width: n2(w), height: 0.16, fill: '#b6d089', opacity: .85 }, layer);
  for (i = 0; i < w * 3.4; i++) tuft(layer, x0 + rng() * w, 0.75 + rng() * 0.75, rng);
  for (i = 0; i < w * 0.34; i++) flower(layer, x0 + rng() * w, rng);
}

function tuft(layer, x, s, rng) {
  var n = 3 + ((rng() * 3) | 0);
  for (var i = 0; i < n; i++) {
    var lean = (rng() - 0.5) * 1.15 * s, h = (0.4 + rng() * 0.62) * s;
    var x0 = x + (rng() - 0.5) * 0.55 * s;
    el('path', { d: 'M' + n2(x0) + ' 0 Q' + n2(x0 + lean * 0.35) + ' ' + n2(h * 0.62) +
      ' ' + n2(x0 + lean) + ' ' + n2(h), fill: 'none',
      stroke: GREENS[(rng() * GREENS.length) | 0], 'stroke-width': n2(0.085 * s),
      'stroke-linecap': 'round' }, layer);
  }
}
var PETALS = ['#f6e2a0', '#f2c4d0', '#e9eef2', '#f7d08a', '#dcd0ee'];
function flower(layer, x, rng) {
  var h = 0.55 + rng() * 0.6, c = PETALS[(rng() * PETALS.length) | 0];
  el('path', { d: 'M' + n2(x) + ' 0 Q' + n2(x + 0.14) + ' ' + n2(h * 0.6) + ' ' + n2(x) + ' ' + n2(h),
    fill: 'none', stroke: '#6d8f4e', 'stroke-width': 0.07, 'stroke-linecap': 'round' }, layer);
  for (var i = 0; i < 5; i++) {
    var a = i / 5 * Math.PI * 2;
    el('circle', { cx: n2(x + Math.cos(a) * 0.12), cy: n2(h + Math.sin(a) * 0.12),
      r: 0.1, fill: c }, layer);
  }
  el('circle', { cx: n2(x), cy: n2(h), r: 0.07, fill: '#f0b429' }, layer);
}

/* ---------- distance ---------- */
function backdrop(layer, x0, x1, seed, pal) {
  pal = pal || {};
  var rng = Levels.mkrng((seed >>> 0) ^ 0x9e37), w = x1 - x0, i;
  hills(layer, x0, x1, 6.5, pal.far || '#b3c8bd', 0.55, rng);
  hills(layer, x0, x1, 3.9, pal.mid || '#9cbb92', 0.8, rng);
  for (i = 0; i < w * 0.09; i++) {
    var bx = x0 + rng() * w, bs = 0.9 + rng() * 1.5;
    bush(layer, bx, bs, pal.bush || '#84a677', rng);
  }
}
function hills(layer, x0, x1, h, col, op, rng) {
  var d = 'M' + n2(x0) + ' 0', x = x0, w = x1 - x0;
  while (x < x1) {
    var step = w * (0.16 + rng() * 0.16), top = h * (0.5 + rng() * 0.7);
    d += ' Q' + n2(x + step * 0.5) + ' ' + n2(top) + ' ' + n2(Math.min(x + step, x1)) + ' ' + n2(h * 0.16);
    x += step;
  }
  d += ' L' + n2(x1) + ' 0 Z';
  el('path', { d: d, fill: col, opacity: op }, layer);
}
function bush(layer, x, s, col, rng) {
  var g = el('g', {}, layer);
  for (var i = 0; i < 4; i++)
    el('ellipse', { cx: n2(x + (rng() - 0.5) * s * 1.5), cy: n2(s * (0.3 + rng() * 0.5)),
      rx: n2(s * (0.5 + rng() * 0.4)), ry: n2(s * (0.4 + rng() * 0.3)), fill: col, opacity: .9 }, g);
}
function foreground(layer, x0, x1, seed) {
  var rng = Levels.mkrng((seed >>> 0) ^ 0x51ed), w = x1 - x0;
  for (var i = 0; i < w * 0.3; i++) {
    var g = el('g', { opacity: .8 }, layer);
    tuft(g, x0 + rng() * w, 1.5 + rng() * 1.1, rng);
    g.setAttribute('fill-opacity', '.9');
  }
}

/* ---------- traced path ---------- */
function trail(layer, pts, closed, opt) {
  if (pts.length < 2) return;
  var d = pts.map(function (p) { return n2(p.x) + ',' + n2(p.y); }).join(' ');
  if (closed) d += ' ' + n2(pts[0].x) + ',' + n2(pts[0].y);
  el('polyline', { points: d, fill: 'none', stroke: opt.outer || '#a07749',
    'stroke-width': opt.w || 0.34, 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
    opacity: opt.outerOp === undefined ? .28 : opt.outerOp }, layer);
  el('polyline', { points: d, fill: 'none', stroke: opt.core || '#ffeec4',
    'stroke-width': (opt.w || 0.34) * 0.32, 'stroke-linecap': 'round',
    'stroke-linejoin': 'round', opacity: opt.coreOp === undefined ? .72 : opt.coreOp }, layer);
}

/* Little schematics of each mechanism, drawn rather than typed - the geometric
   glyphs that would say the same thing are missing from half the fonts a
   student's laptop will have, and render as tofu boxes. */
var ICONS = {
  crank:    'M6 19 L18 8',
  chain:    'M5 19 L11 10 L19 14',
  fourbar:  'M5 19 L8 8 L18 6 L19 19',
  grashof:  'M12 5 A7 7 0 1 1 5.5 14.6 M12 4 L15.6 6.6 L11.6 8.4',
  parallel: 'M5 18 L9 8 M19 18 L15 8 M9 8 L15 8 M5 18 L19 18',
  coupler:  'M4 16 Q9 4 13 12 T20 9',
  slider:   'M4 17 L20 17 M7 17 L11 9 L18 13',
  toggle:   'M4 17 L12 7 L20 12 M12 7 L12 7',
  trans:    'M6 18 L18 18 M6 18 L14 7',
  wrist:    'M6 19 L12 9 L17 12 M14 9 L20 9',
  capstone: 'M12 4 L14.5 9.6 L20.5 10.3 L16 14.4 L17.3 20.3 L12 17.2 L6.7 20.3 L8 14.4 L3.5 10.3 L9.5 9.6 Z'
};
function icon(key, px) {
  var s = el('svg', { viewBox: '0 0 24 24', width: px || 18, height: px || 18 });
  el('path', { d: ICONS[key] || ICONS.crank, fill: key === 'capstone' ? 'currentColor' : 'none',
    stroke: 'currentColor', 'stroke-width': 2.1, 'stroke-linecap': 'round',
    'stroke-linejoin': 'round' }, s);
  if (key === 'crank' || key === 'chain' || key === 'coupler' || key === 'toggle' || key === 'wrist')
    el('circle', { cx: key === 'coupler' ? 4 : 5.5, cy: key === 'coupler' ? 16 : 19, r: 2,
      fill: 'currentColor' }, s);
  return s;
}

return {
  el: el, clear: clear, icon: icon, rod: rod, rodShadow: rodShadow, pin: pin, post: post,
  lantern: lantern, ring: ring, holdZone: holdZone, ground: ground,
  backdrop: backdrop, foreground: foreground, trail: trail, proj: proj, shade: shade,
  SUN: SUN
};
})();
