/* map.js — the valley you are working your way along.

   Fog of war has three states, not two. A place you can go to is drawn in full
   colour with its name. One step beyond that is a shape on the horizon: you
   can see there is something there, not what. Two steps is a rumour. Anything
   further is not on the map at all. */
var GameMap = (function () {
'use strict';
var el = Scene.el, clear = Scene.clear;
var VW = 1460, VH = 860;

function n2(v) { return Math.round(v * 100) / 100; }
function ctrl(a, b, bend) {
  var mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  var dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return [mx - dy / len * bend, my + dx / len * bend];
}

/* ---------- terrain ---------- */
function terrain(layer, seed) {
  var rng = Levels.mkrng(seed >>> 0), i;
  el('rect', { x: -300, y: -240, width: VW + 600, height: VH + 480, fill: '#e9dcbc' }, layer);
  /* soft land masses under the path, painterly rather than mapped */
  var greens = ['#cfd9a8', '#c2cf99', '#b6c78d', '#d8e0b4'];
  for (i = 0; i < 16; i++) {
    var cx = rng() * VW, cy = 120 + rng() * (VH - 200);
    var rx = 110 + rng() * 210, ry = 60 + rng() * 110;
    el('ellipse', { cx: n2(cx), cy: n2(cy), rx: n2(rx), ry: n2(ry),
      fill: greens[(rng() * greens.length) | 0], opacity: .55 }, layer);
  }
  /* a river, because a valley needs one */
  var d = 'M-40 ' + (VH * 0.82);
  for (i = 0; i < 7; i++)
    d += ' Q' + (i * 190 + 60) + ' ' + (VH * (0.7 + Math.sin(i * 1.7) * 0.16)) +
         ' ' + (i * 190 + 190) + ' ' + (VH * 0.79);
  el('path', { d: d, fill: 'none', stroke: '#a8c8d4', 'stroke-width': 26,
    'stroke-linecap': 'round', opacity: .7 }, layer);
  el('path', { d: d, fill: 'none', stroke: '#c2dde6', 'stroke-width': 14,
    'stroke-linecap': 'round', opacity: .8 }, layer);
  /* trees */
  var keepOut = Themes.LIST.map(function (t) { return t.at; });
  for (i = 0; i < 70; i++) {
    var tx = rng() * VW, ty = 60 + rng() * (VH - 120), s = 0.7 + rng() * 0.8, near = false;
    for (var q = 0; q < keepOut.length; q++)
      if (Math.abs(tx - keepOut[q][0]) < 108 && Math.abs(ty - keepOut[q][1]) < 96) { near = true; break; }
    if (near) continue;
    el('ellipse', { cx: n2(tx + 2), cy: n2(ty + 3), rx: n2(11 * s), ry: n2(4 * s),
      fill: '#9a8a63', opacity: .3 }, layer);
    el('path', { d: 'M' + n2(tx) + ' ' + n2(ty) + ' l0 ' + n2(-9 * s), stroke: '#8d6b46',
      'stroke-width': n2(3 * s), 'stroke-linecap': 'round' }, layer);
    el('circle', { cx: n2(tx), cy: n2(ty - 15 * s), r: n2(10 * s),
      fill: rng() > .5 ? '#8fae66' : '#7d9c58', opacity: .95 }, layer);
  }
}

/* ---------- one place on the map ---------- */
function node(layer, t, state, onPick) {
  var done = state.done || {}, prog = (state.tp || {})[t.key] || 0;
  var total = Themes.stages(t);
  var complete = !!done[t.key];
  var dist = Themes.distance(t, done);
  if (!complete && dist > 2) return;
  var vis = complete ? 1 : dist === 0 ? 1 : dist === 1 ? 0.5 : 0.2;
  var reachable = complete || dist === 0;
  var x = t.at[0], y = t.at[1], R = 50;

  var g = el('g', { opacity: vis, class: reachable ? 'mapnode live' : 'mapnode' }, layer);
  el('ellipse', { cx: x + 3, cy: y + R * 0.86, rx: R * 0.9, ry: R * 0.26,
    fill: '#7d6a45', opacity: .28 }, g);
  el('circle', { cx: x, cy: y, r: R + 7, fill: '#fdf6e4', opacity: reachable ? .9 : .45 }, g);
  el('circle', { cx: x, cy: y, r: R, fill: 'url(#medal)', stroke: complete ? '#7aa25a' : '#c2ab7c',
    'stroke-width': 3 }, g);

  if (!reachable) {
    /* a shape on the horizon: something is there, but not what */
    el('circle', { cx: x, cy: y, r: R * 0.42, fill: '#b8a77f' }, g);
    el('text', { x: x, y: y + 9, 'text-anchor': 'middle', class: 'mapq' }, g).textContent = '?';
    return;
  }

  var ic = Scene.icon(t.concepts[0], R * 1.05);
  ic.setAttribute('x', x - R * 0.525);
  ic.setAttribute('y', y - R * 0.62);
  ic.setAttribute('class', 'mapicon');
  g.appendChild(ic);

  /* one bead per challenge in the place */
  for (var i = 0; i < total; i++) {
    var a = -Math.PI / 2 + (i - (total - 1) / 2) * 0.42;
    el('circle', { cx: n2(x + Math.cos(a) * (R + 15)), cy: n2(y + Math.sin(a) * (R + 15)),
      r: 5.6, fill: i < prog ? '#e0a63c' : '#e6d8b8', stroke: '#c2ab7c', 'stroke-width': 1.2 }, g);
  }
  if (complete)
    el('path', { d: 'M' + (x + R * 0.5) + ' ' + (y + R * 0.62) + ' l7 7 l13 -15',
      fill: 'none', stroke: '#4f8a35', 'stroke-width': 5, 'stroke-linecap': 'round',
      'stroke-linejoin': 'round' }, g);

  var above = y < VH * 0.45;
  var ly = above ? y - R - 40 : y + R + 38;
  el('text', { x: x, y: ly, 'text-anchor': 'middle', class: 'maplabel' }, g).textContent = t.name;
  el('text', { x: x, y: ly + (above ? 22 : 24), 'text-anchor': 'middle', class: 'mapsub' }, g)
    .textContent = t.where;

  var hit = el('circle', { cx: x, cy: y, r: R + 10, fill: 'transparent', class: 'maphit' }, g);
  hit.addEventListener('click', function () { onPick(t.key); });

  /* A place you have finished keeps a small challenge hanging off it - the
     detour you take when you want to prove something rather than learn it. */
  if (complete) sideQuest(layer, t, x + R + 34, y - R - 6, onPick);
}

function sideQuest(layer, t, x, y, onPick) {
  var g = el('g', { class: 'mapnode live quest' }, layer);
  el('ellipse', { cx: x + 2, cy: y + 19, rx: 20, ry: 6, fill: '#7d6a45', opacity: .22 }, g);
  el('circle', { cx: x, cy: y, r: 21, fill: '#f6e3bd', stroke: '#d3a441', 'stroke-width': 2.6 }, g);
  el('path', { d: 'M' + x + ' ' + (y - 11) + ' l3.2 6.8 l7.4 0.9 l-5.4 5.1 l1.4 7.3 l-6.6 -3.6 l-6.6 3.6 ' +
    'l1.4 -7.3 l-5.4 -5.1 l7.4 -0.9 Z', fill: '#e0a63c' }, g);
  var hit = el('circle', { cx: x, cy: y, r: 26, fill: 'transparent', class: 'maphit' }, g);
  hit.addEventListener('click', function () { onPick('quest:' + t.key); });
  var lb = el('text', { x: x, y: y - 30, 'text-anchor': 'middle', class: 'mapquest' }, g);
  lb.textContent = 'side quest';
}

function link(layer, a, b, state) {
  var done = state.done || {};
  var da = Themes.distance(a, done), db = Themes.distance(b, done);
  var va = done[a.key] ? 1 : da === 0 ? 1 : da === 1 ? .5 : da === 2 ? .2 : 0;
  var vb = done[b.key] ? 1 : db === 0 ? 1 : db === 1 ? .5 : db === 2 ? .2 : 0;
  var v = Math.min(va, vb);
  if (v <= 0) return;
  var c = ctrl(a.at, b.at, 46);
  var d = 'M' + a.at[0] + ' ' + a.at[1] + ' Q' + n2(c[0]) + ' ' + n2(c[1]) + ' ' + b.at[0] + ' ' + b.at[1];
  el('path', { d: d, fill: 'none', stroke: '#b39a6b', 'stroke-width': 7,
    'stroke-linecap': 'round', 'stroke-dasharray': '2 17', opacity: v * .95 }, layer);
}

/* ---------- the shelf of things you can still do ---------- */
function shelf(host, state) {
  host.innerHTML = '';
  var any = false;
  Object.keys(Skills.DEFS).forEach(function (k) {
    if (!Skills.known(k)) return;
    any = true;
    var d = Skills.DEFS[k], s = Skills.strength(k), on = s >= Skills.ACTIVE;
    var c = document.createElement('div');
    c.className = 'skill' + (on ? ' on' : s >= Skills.RUSTY ? ' rusty' : ' lost');
    var ic = Scene.icon(d.icon, 22);
    ic.setAttribute('class', 'skillicon');
    c.appendChild(ic);
    var body = document.createElement('div');
    body.className = 'skillbody';
    var nm = document.createElement('b'); nm.textContent = d.name;
    var bar = document.createElement('div'); bar.className = 'sbar';
    var fill = document.createElement('i'); fill.style.width = Math.round(s) + '%';
    bar.appendChild(fill);
    var note = document.createElement('small');
    note.textContent = on ? (Skills.halfLife(k) < 1 ? 'fading today'
        : 'holds ' + Math.round(Skills.halfLife(k)) + ' more day' + (Math.round(Skills.halfLife(k)) === 1 ? '' : 's'))
      : s >= Skills.RUSTY ? 'rusty — build it by hand' : 'forgotten — build it by hand';
    body.appendChild(nm); body.appendChild(bar); body.appendChild(note);
    c.appendChild(body);
    c.title = d.blurb;
    host.appendChild(c);
  });
  if (!any) {
    var p = document.createElement('p');
    p.className = 'shelfempty';
    p.textContent = 'Build the same pattern a few times and it lands here, ready to stamp down.';
    host.appendChild(p);
  }
}

/* ---------- show ---------- */
var built = false;
function show(state, onPick) {
  var svg = document.getElementById('mapsvg');
  clear(svg);
  var defs = el('defs', {}, svg);
  var mg = el('radialGradient', { id: 'medal', cx: '0.36', cy: '0.3', r: '0.8' }, defs);
  el('stop', { offset: '0', 'stop-color': '#fffaec' }, mg);
  el('stop', { offset: '0.6', 'stop-color': '#f4e5c4' }, mg);
  el('stop', { offset: '1', 'stop-color': '#dcc79c' }, mg);
  var land = el('g', {}, svg), paths = el('g', {}, svg), nodes = el('g', {}, svg);
  terrain(land, 20260829);
  Themes.LIST.forEach(function (t) {
    t.from.forEach(function (f) { link(paths, Themes.byKey(f), t, state); });
  });
  Themes.LIST.forEach(function (t) { node(nodes, t, state, onPick); });
  /* Frame what is actually revealed. Early on that is three places in a
     corner; by the end it is the whole valley. */
  var xs = [], ys = [], done = state.done || {};
  Themes.LIST.forEach(function (th) {
    var d = Themes.distance(th, done);
    if (!done[th.key] && d > 2) return;
    xs.push(th.at[0]); ys.push(th.at[1]);
  });
  if (xs.length) {
    var padX = 190, padY = 150;
    var x0 = Math.min.apply(null, xs) - padX, x1 = Math.max.apply(null, xs) + padX;
    var y0 = Math.min.apply(null, ys) - padY, y1 = Math.max.apply(null, ys) + padY;
    var w = Math.max(x1 - x0, 720), h = Math.max(y1 - y0, 460);
    var cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (w / h < 1400 / 800) w = h * (1400 / 800); else h = w * (800 / 1400);
    svg.setAttribute('viewBox', n2(cx - w / 2) + ' ' + n2(cy - h / 2) + ' ' + n2(w) + ' ' + n2(h));
  }
  shelf(document.getElementById('skillshelf'), state);
  document.getElementById('mapscreen').classList.remove('hidden');
}
function hide() { document.getElementById('mapscreen').classList.add('hidden'); }

return { show: show, hide: hide, shelf: shelf };
})();
