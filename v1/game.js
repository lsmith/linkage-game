/* game.js - rendering, progression, and the gamification shell. */
(function () {
'use strict';
var G = Geom, LV = Levels, TAU = G.TAU, R2D = 180 / Math.PI, N = 480;
var NS = 'http://www.w3.org/2000/svg';
var $ = function (i) { return document.getElementById(i); };

var clear = Scene.clear;
function fmt(v, step) { return (step && step < 1 ? v.toFixed(step < 0.05 ? 2 : 1) : Math.round(v)) + ''; }

/* ---------------- persistence ---------------- */
var KEY = 'linkages.v1';
var S;
function load() {
  var d = { xp: 0, streak: 0, best: 0, stage: 0, quests: 0, mastery: {}, seen: {},
            stars: {}, pb: {}, done: {}, tp: {}, skills: {}, theme: 'workshop' };
  try { S = Object.assign(d, JSON.parse(localStorage.getItem(KEY) || '{}')); }
  catch (e) { S = d; }
  ['mastery', 'seen', 'stars', 'pb', 'done', 'tp', 'skills'].forEach(function (k) { S[k] = S[k] || {}; });
  Skills.attach(S);
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} }

function levelOf(xp) { return Math.floor(Math.sqrt(xp / 50)) + 1; }
function xpFor(l) { return 50 * (l - 1) * (l - 1); }

/* ---------------- progression ---------------- */
/* Concepts still unlock in ladder order - a four-bar is a four-bar wherever you
   meet it - but where you meet them is now your choice on the map. */
function unlocked() {
  var out = [LV.CONCEPTS[0].key];
  for (var i = 1; i < LV.CONCEPTS.length; i++) {
    if ((S.mastery[LV.CONCEPTS[i - 1].key] || 0) >= 2) out.push(LV.CONCEPTS[i].key);
    else break;
  }
  /* anything a theme has already put in front of you counts as unlocked */
  Themes.LIST.forEach(function (th) {
    if (!S.done[th.key] && !S.tp[th.key]) return;
    th.concepts.forEach(function (c) { if (out.indexOf(c) < 0) out.push(c); });
  });
  return out;
}
function themeOpen(key) {
  var th = Themes.byKey(key);
  return !!th && (S.done[key] || Themes.isOpen(th, S.done));
}
function themeDepth(th) { return Math.min(9, 1 + Math.floor(th.index / 2.4)); }

function nextInTheme() {
  var th = Themes.byKey(S.theme) || Themes.LIST[0];
  var n = S.tp[th.key] || 0;
  if (n >= Themes.stages(th)) return null;
  var concept = th.concepts[n];
  var seen = 0;
  for (var i = 0; i < n; i++) if (th.concepts[i] === concept) seen++;
  var d = Math.max(1, Math.min(9, Math.max((S.mastery[concept] || 0) + 1, themeDepth(th) - 1 + seen)));
  return { theme: th, key: concept, d: d, n: n, seen: seen };
}

/* ---------------- current run ---------------- */
var cur = null, raf = null;

function startLevel(key, d, opts) {
  opts = opts || {};
  var seed = opts.seed !== undefined ? opts.seed : (Math.random() * 1e9) | 0;
  var L = LV.make(key, d, seed, unlocked());
  var th = Themes.byKey(opts.theme || S.theme) || Themes.LIST[0];
  var fr = Themes.framing(th, key, opts.seen || 0);
  if (fr) { L.title = fr.t; L.words = fr.w; }
  L.theme = th;
  cur = {
    L: L, sw: null, res: null, edits: 0, hints: {}, solved: false,
    mode: opts.mode || (opts.quest ? 'quest' : 'campaign'), review: !!opts.review, quest: opts.quest || null,
    anim: { i: 0, dir: 1, play: true }, t0: Date.now(),
    chain: { hist: [], closed: false, trails: [] }, deadline: null, stageNo: S.stage + 1,
    theme: th, usedSkill: false
  };
  Themes.applyPalette(th);
  if (cur.quest && cur.quest.mod === 'frugal') L.budget = Math.max(2, Math.ceil(L.budget / 2));
  if (cur.quest && cur.quest.mod === 'sprint') cur.deadline = Date.now() + 75000;
  $('quest').className = cur.quest ? 'quest' : 'quest hidden';
  if (cur.quest) $('quest').innerHTML = '★ SIDE QUEST — ' + cur.quest.text;
  $('btnNext').className = 'go hidden';
  $('btnHint').disabled = !L.solution;
  $('predict').className = 'predict hidden';
  buildControls();
  buildSkillBar();
  rebuild(true);
  if (cur.review && L.kind === 'fourbar' && !cur.quest) $('predict').className = 'predict';
  renderHUD();
  play(true);
}

/* ---------------- view fitting ---------------- */
var view = { s: 24, tx: 40, ty: 500 };
function fitView() {
  var L = cur.L, xs = [], ys = [], i, k;
  function push(p) { xs.push(p.x); ys.push(p.y); }
  L.goals.forEach(function (g) {
    if (g.t === 'gates') g.gates.forEach(function (z) {
      push({ x: z.x - z.r * 1.6, y: z.y - z.r * 1.6 }); push({ x: z.x + z.r * 1.6, y: z.y + z.r * 1.6 });
    });
    if (g.t === 'hold') { push({ x: g.zone.x - g.zone.r, y: g.zone.y - g.zone.r }); push({ x: g.zone.x + g.zone.r, y: g.zone.y + g.zone.r }); }
    if (g.box) { push({ x: g.box.x, y: g.box.y }); push({ x: g.box.x + g.box.w + (g.dist || 0) + 1, y: g.box.y + g.box.h }); }
  });
  /* Include the solution's own extent so the camera does not lurch about while
     the player searches. It reveals nothing - only how much room to leave. */
  [1, 0].forEach(function (useSol) {
    var saved = null, kk;
    if (useSol && L.solution) {
      saved = {};
      for (kk in L.solution) if (L.solution.hasOwnProperty(kk)) { saved[kk] = LV.getp(L, kk); LV.setp(L, kk, L.solution[kk]); }
    }
    var sw = LV.sweepOf(L, 120);
    for (i = 0; i < sw.n; i++) {
      var p = sw.poses[i];
      if (!p) continue;
      var j = LV.jointsOf(L, p);
      for (k = 0; k < j.length; k++) push(j[k]);
    }
    if (saved) for (kk in saved) if (saved.hasOwnProperty(kk)) LV.setp(L, kk, saved[kk]);
  });
  if (!xs.length) return;
  var x0 = Math.min.apply(null, xs) - 1.2, x1 = Math.max.apply(null, xs) + 1.2;
  cur.gy = Math.min(0, Math.min.apply(null, ys)) - 1.1;
  var y0 = cur.gy - 0.2, y1 = Math.max.apply(null, ys) + 0.9;
  var pl = 74, pr = 74, pt = 86, pb = 62;
  var W = 900 - pl - pr, H = 560 - pt - pb;
  var s = Math.min(W / Math.max(x1 - x0, 1), H / Math.max(y1 - y0, 1), 40);
  view.s = s;
  view.tx = pl + (W - (x1 - x0) * s) / 2 - x0 * s;
  view.ty = 560 - pb - (H - (y1 - y0) * s) / 2 + y0 * s;
  $('world').setAttribute('transform', 'translate(' + view.tx + ',' + view.ty + ') scale(' + s + ',' + (-s) + ')');
  /* With preserveAspectRatio="meet" the viewBox is letterboxed, so the visible
     world is wider than the 900-unit box. Work out how much wider and turf the
     whole of it - a meadow that stops mid-air reads as a bug. */
  var r = $('stage').getBoundingClientRect();
  var sc = Math.min(r.width / 900, r.height / 560);
  var extraX = (r.width > 0 && r.height > 0 && sc > 0) ? (r.width / sc - 900) / 2 : 0;
  cur.span = [(-extraX - view.tx) / s - 4, (900 + extraX - view.tx) / s + 4];
  drawScenery();
}

/* ---------------- the scene ---------------- */
function drawScenery() {
  var L = cur.L, sp = cur.span || [-20, 60];
  var seed = 0;
  for (var i = 0; i < L.id.length; i++) seed = (seed * 31 + L.id.charCodeAt(i)) | 0;
  Scene.clear($('lFar')); Scene.clear($('lGround')); Scene.clear($('lFront'));
  var shift = 'translate(0,' + (cur.gy || 0) + ')';
  ['lFar', 'lGround', 'lProps', 'lFront'].forEach(function (id) {
    $(id).setAttribute('transform', shift);
  });
  Scene.clear($('lProps'));
  var th = cur.theme || Themes.LIST[0];
  Scene.backdrop($('lFar'), sp[0], sp[1], seed, th.pal);
  Scene.ground($('lGround'), sp[0], sp[1], seed, th.pal);
  Themes.drawProp(th, $('lProps'), (sp[0] + sp[1]) / 2);
  Scene.foreground($('lFront'), sp[0], sp[1], seed);
}

/* ---------------- rebuild: sweep, judge, draw ---------------- */
function rebuild(refit) {
  var L = cur.L;
  cur.sw = LV.sweepOf(L, N);
  cur.res = LV.evaluate(L, cur.sw);
  if (refit) fitView();
  drawStatic();
  renderGoals();
  renderMeta();
  if (cur.res.solved && !cur.solved && !(L.scripted === 'chain')) onSolve();
  if (!cur.sw.poses[cur.anim.i]) {
    for (var i = 0; i < N; i++) if (cur.sw.poses[(cur.anim.i + i) % N]) { cur.anim.i = (cur.anim.i + i) % N; break; }
  }
  drawDynamic();
}

/* The bars are painted, not labelled: the driven one is terracotta, the coupler
   is oak, the rocker is sage. The slider chips repeat those colours so a word
   like "coupler" always has a thing attached to it. */
var PAINT = { crank: 'clay', coupler: 'oak', rocker: 'sage', hand: 'cream', post: 'stone' };
var CHIP = { a: '#c4705c', b: '#dcb075', c: '#8aa77e', Dx: '#c0b49d', Dy: '#c0b49d',
             Ay: '#c0b49d', e: '#c0b49d', cpr: '#ffc45e', cpphi: '#ffc45e',
             wk: '#f0dcb4', woff: '#f0dcb4' };
var WBAR = 0.5;

function toolPts(fn) {
  var out = [], rs = G.runs(cur.sw);
  rs.forEach(function (r) {
    var pts = [];
    for (var i = 0; i < r.length; i++) { var p = cur.sw.poses[r[i]]; if (p) pts.push(fn(p)); }
    out.push(pts);
  });
  return out;
}

function drawStatic() {
  var L = cur.L, lp = $('lPath');
  Scene.clear(lp);

  L.goals.forEach(function (g) {
    if (!g.box) return;
    Scene.el('rect', { x: g.box.x, y: g.box.y, width: g.box.w, height: g.box.h,
      fill: 'rgba(255,252,240,.14)', stroke: '#8d7a58', 'stroke-width': 0.09,
      'stroke-dasharray': '0.55 0.4', rx: 0.2 }, lp);
    if (g.t === 'outside') {
      var x = g.box.x + g.box.w + g.dist;
      Scene.el('line', { x1: x, y1: g.box.y, x2: x, y2: g.box.y + g.box.h * 1.12,
        stroke: '#c4705c', 'stroke-width': 0.1, 'stroke-dasharray': '0.3 0.3', opacity: .85 }, lp);
    }
  });

  if (cur.chain && cur.chain.trails) cur.chain.trails.forEach(function (pts) {
    Scene.trail(lp, pts, false, { outer: '#b06a52', core: '#f3c0ac', w: 0.3, outerOp: .22, coreOp: .4 });
  });

  var blind = cur.quest && cur.quest.mod === 'blind';
  if (!blind) {
    if (L.kind === 'fourbar' && L.cp)
      toolPts(function (p) { return p.C; }).forEach(function (pts) {
        Scene.trail(lp, pts, cur.sw.full, { outer: '#7d6a4e', core: '#e8dcc0', w: 0.24, outerOp: .18, coreOp: .35 });
      });
    toolPts(function (p) { return LV.tool(L, p); }).forEach(function (pts) {
      Scene.trail(lp, pts, cur.sw.full, {});
    });
  }

  cur.res.goals.forEach(function (g, i) {
    var go = L.goals[i];
    if (go.at !== null && go.at !== undefined && cur.sw.poses[go.at]) mech(lp, cur.sw.poses[go.at], true);
  });
}

/* one mechanism drawing routine, live or ghosted */
function mech(layer, p, ghost) {
  var L = cur.L, o = { ghost: ghost }, w = ghost ? WBAR * 0.55 : WBAR;
  if (L.kind === 'crank') {
    if (!ghost) Scene.post(layer, p.A, cur.gy || 0);
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
  } else if (L.kind === 'chain') {
    if (!ghost) Scene.post(layer, p.A, cur.gy || 0);
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.T, w * 0.92, PAINT.coupler, o);
  } else if (L.kind === 'slider') {
    if (!ghost) {
      Scene.el('rect', { x: p.A.x - 24, y: L.mech.e - 0.17, width: 60, height: 0.34, rx: 0.17,
        fill: '#a89c86' }, layer);
      Scene.post(layer, p.A, cur.gy || 0);
    }
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.S, w * 0.92, PAINT.coupler, o);
    if (!ghost) Scene.el('rect', { x: p.S.x - 0.75, y: p.S.y - 0.42, width: 1.5, height: 0.84,
      rx: 0.2, fill: 'url(#stone)', stroke: '#6f6555', 'stroke-width': 0.06 }, layer);
  } else {
    if (!ghost) { Scene.post(layer, p.A, cur.gy || 0); Scene.post(layer, p.D, cur.gy || 0); }
    if (L.cp) {
      var t0 = G.couplerPoint(p, L.cp);
      Scene.rod(layer, p.B, t0, w * 0.82, PAINT.coupler, o);
      Scene.rod(layer, p.C, t0, w * 0.82, PAINT.coupler, o);
    }
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.C, w, PAINT.coupler, o);
    Scene.rod(layer, p.C, p.D, w, PAINT.rocker, o);
  }
  var T = LV.tool(L, p);
  if (L.wrist) {
    var q = G.couplerPoint(p, L.cp), ang = LV.platformAngle(L, p);
    Scene.rod(layer, q, T, w * 0.8, PAINT.hand, o);
    var nn = G.polar(ang + Math.PI / 2, 0.62);
    Scene.rod(layer, G.add(T, nn), G.add(T, G.mul(nn, -1)), w * 0.72, PAINT.hand, o);
  }
  if (!ghost) {
    if (p.B) Scene.pin(layer, p.B, 0.28);
    if (p.C) Scene.pin(layer, p.C, 0.28);
    if (p.T) Scene.pin(layer, p.T, 0.26);
    Scene.lantern(layer, T, 0.4);
  } else {
    Scene.el('circle', { cx: T.x, cy: T.y, r: 0.22, fill: '#c9a86a', opacity: .5 }, layer);
  }
}

function drawDynamic(t) {
  t = t || cur.t || 0;
  var L = cur.L, ll = $('lLink'), lt = $('lTool'), ls = $('lShadow'), lg = $('lGates'), lb = $('lGrab');
  Scene.clear(ll); Scene.clear(lt); Scene.clear(ls); Scene.clear(lg); Scene.clear(lb);
  var p = cur.sw.poses[cur.anim.i];
  $('crank').value = cur.anim.i;
  $('crankVal').textContent = Math.round(cur.anim.i / N * 360) + '°';

  L.goals.forEach(function (g) {
    if (g.t === 'gates') g.gates.forEach(function (z) { Scene.ring(lg, z, !!z.hit, t); });
    if (g.t === 'hold') Scene.holdZone(lg, g.zone, g.at !== null && g.at !== undefined, t);
  });

  if (!p) { renderMath(); return; }

  var js = LV.jointsOf(L, p);
  for (var i = 0; i < js.length - 1; i++) Scene.rodShadow(ls, js[i], js[i + 1], WBAR, cur.gy || 0);
  mech(ll, p, false);
  drawGrabs(lb, p);
  renderMath();
}

/* ---------------- direct manipulation ---------------- */
function grabList() {
  var e = {}, out = [];
  cur.L.edit.forEach(function (x) { e[x.key] = x; });
  if (e.a) out.push({ id: 'a', at: 'B', tip: 'length of the driven bar' });
  if (e.b || e.c) out.push({ id: 'bc', at: 'C', tip: 'stretch the far joint' });
  if (e.Dx || e.Dy) out.push({ id: 'D', at: 'D', tip: 'move the far post' });
  if (e.Ay) out.push({ id: 'A', at: 'A', tip: 'raise the post' });
  if (e.cpr || e.cpphi) out.push({ id: 'T', at: 'T', tip: 'move the lamp on its bracket' });
  if (e.e) out.push({ id: 'e', at: 'rail', tip: 'raise the rail' });
  return out;
}
function grabPoint(h, p) {
  var L = cur.L;
  if (h.at === 'B') return p.B;
  if (h.at === 'C') return p.C;
  if (h.at === 'D') return L.mech.D;
  if (h.at === 'A') return L.mech.A;
  if (h.at === 'T') return LV.tool(L, p);
  if (h.at === 'rail') return { x: p.S ? p.S.x : L.mech.A.x, y: L.mech.e };
  return null;
}
function drawGrabs(layer, p) {
  if (cur.solved) return;
  grabList().forEach(function (h) {
    var q = grabPoint(h, p);
    if (!q) return;
    var on = cur.drag && cur.drag.id === h.id;
    var g = Scene.el('g', { class: 'grab' }, layer);
    g.appendChild(Scene.el('circle', { cx: q.x, cy: q.y, r: 0.92, fill: 'transparent' }));
    g.appendChild(Scene.el('circle', { cx: q.x, cy: q.y, r: on ? 0.62 : 0.55, fill: 'none',
      stroke: '#fff3d2', 'stroke-width': on ? 0.13 : 0.09,
      'stroke-dasharray': '0.26 0.2', opacity: on ? .95 : .6 }));
    /* The handle layer is rebuilt every frame, so the element under the
       pointer is gone by the second move event. Track on the window instead
       and the drag survives the redraw. */
    g.addEventListener('pointerdown', function (ev) {
      ev.preventDefault();
      cur.drag = h;
      applyDrag(h, worldPoint(ev));
      var move = function (e2) { if (cur.drag) applyDrag(cur.drag, worldPoint(e2)); };
      var up = function () {
        window.removeEventListener('pointermove', move);
        window.removeEventListener('pointerup', up);
        window.removeEventListener('pointercancel', up);
        if (cur.drag) { cur.drag = null; cur.edits++; renderMeta(); }
      };
      window.addEventListener('pointermove', move);
      window.addEventListener('pointerup', up);
      window.addEventListener('pointercancel', up);
    });
  });
}
function worldPoint(ev) {
  var svgEl = $('stage'), pt = svgEl.createSVGPoint();
  pt.x = ev.clientX; pt.y = ev.clientY;
  var w = pt.matrixTransform($('world').getScreenCTM().inverse());
  return { x: w.x, y: w.y };
}
function applyDrag(h, m) {
  var L = cur.L, ed = {};
  L.edit.forEach(function (x) { ed[x.key] = x; });
  function set(key, v) {
    var e = ed[key];
    if (!e) return;
    v = Math.max(e.min, Math.min(e.max, Math.round(v / e.step) * e.step));
    LV.setp(L, key, v);
    if (e._inp) { e._inp.value = v; e._val.textContent = fmt(v, e.step); }
  }
  var p = cur.sw.poses[cur.anim.i];
  if (h.id === 'a') {
    set('a', G.dist(L.mech.A, m));
    var th = G.ang(G.sub(m, L.mech.A));
    cur.anim.i = ((Math.round(th / TAU * N) % N) + N) % N;
    play(false);
  } else if (h.id === 'bc' && p) {
    set('b', G.dist(p.B, m)); set('c', G.dist(L.mech.D, m));
  } else if (h.id === 'D') {
    set('Dx', m.x); set('Dy', m.y);
  } else if (h.id === 'A') {
    set('Ay', m.y);
  } else if (h.id === 'T' && p) {
    set('cpr', G.dist(p.B, m));
    set('cpphi', G.deg(G.wrap(G.ang(G.sub(m, p.B)) - G.couplerAngle(p))));
  } else if (h.id === 'e') {
    set('e', m.y);
  }
  rebuild(false);
}

/* ---------------- animation ---------------- */
/* The loop runs whether or not the mechanism is moving - the rings bob and the
   fireflies drift either way, and a still diorama looks broken. */
function play(on) {
  cur.anim.play = on;
  $('btnPlay').textContent = on ? '❚❚' : '▶';
  if (!raf) raf = requestAnimationFrame(tick);
}
var last = 0;
function tick(t) {
  raf = null;
  if (!cur) return;
  cur.t = t;
  if (cur.anim.play && t - last > 16) {
    last = t;
    var n = N, tries = 0, i = cur.anim.i;
    do {
      i += cur.anim.dir * 2;
      if (i >= n || i < 0) {
        if (cur.sw.full) i = (i + n) % n;
        else { cur.anim.dir *= -1; i = Math.max(0, Math.min(n - 1, i)); }
      }
      if (cur.sw.poses[i]) break;
      if (!cur.sw.full) { cur.anim.dir *= -1; i += cur.anim.dir * 2; }
      tries++;
    } while (tries < n);
    cur.anim.i = (i + n) % n;
  }
  drawDynamic(t);
  if (cur.deadline && !cur.solved) {
    if (Date.now() > cur.deadline) { cur.deadline = null; failQuest(); }
    else renderMeta();
  }
  raf = requestAnimationFrame(tick);
}

/* ---------------- panel ---------------- */
function buildControls() {
  var box = $('controls'), L = cur.L;
  clear(box);
  if (L.scripted === 'chain') return buildChain(box);
  L.edit.forEach(function (e) {
    var wrap = document.createElement('div'); wrap.className = 'ctl';
    var lab = document.createElement('label');
    var nm = document.createElement('span'); nm.className = 'nm';
    var chip = document.createElement('i'); chip.className = 'chip';
    chip.style.background = CHIP[e.key] || '#c0b49d';
    var txt = document.createElement('span'); txt.textContent = e.label;
    nm.appendChild(chip); nm.appendChild(txt);
    var val = document.createElement('b'); val.textContent = fmt(LV.getp(L, e.key), e.step);
    lab.appendChild(nm); lab.appendChild(val);
    var inp = document.createElement('input');
    inp.type = 'range'; inp.min = e.min; inp.max = e.max; inp.step = e.step;
    inp.value = LV.getp(L, e.key);
    inp.addEventListener('input', function () {
      LV.setp(L, e.key, parseFloat(inp.value));
      val.textContent = fmt(parseFloat(inp.value), e.step);
      rebuild(false);
    });
    /* one drag = one edit, not one edit per pixel */
    inp.addEventListener('change', function () { cur.edits++; renderMeta(); });
    wrap.appendChild(lab); wrap.appendChild(inp); box.appendChild(wrap);
    e._el = wrap; e._inp = inp; e._val = val;
  });
  $('grabhint').className = L.edit.length ? 'grabhint' : 'grabhint hidden';
}

/* Patterns you have built often enough to stamp down. Using one barely counts
   as practice, so the shortcut quietly erodes the skill that granted it -
   which is the honest behaviour, not a punishment. */
function buildSkillBar() {
  var bar = $('skillbar'), L = cur.L;
  bar.innerHTML = '';
  var have = Skills.usable(L);
  if (!have.length || cur.solved) { bar.className = 'skillbar hidden'; return; }
  bar.className = 'skillbar';
  have.forEach(function (k) {
    var d = Skills.DEFS[k];
    var b = document.createElement('button');
    b.className = 'skillbtn';
    var ic = Scene.icon(d.icon, 22); ic.setAttribute('class', 'skillicon');
    b.appendChild(ic);
    var sp = document.createElement('span');
    sp.innerHTML = 'Stamp down a <b>' + d.name + '</b>';
    var sm = document.createElement('small'); sm.textContent = d.blurb;
    sp.appendChild(sm);
    b.appendChild(sp);
    b.addEventListener('click', function () {
      if (!d.apply(L)) { flash('no room for it here', '#c25a45'); return; }
      cur.usedSkill = true;
      cur.edits++;
      L.edit.forEach(function (e) {
        if (e._inp) { e._inp.value = LV.getp(L, e.key); e._val.textContent = fmt(LV.getp(L, e.key), e.step); }
      });
      b.className = 'skillbtn spent';
      flash(d.name, '#b1811f');
      rebuild(false);
    });
    bar.appendChild(b);
  });
}

function buildChain(box) {
  var strip = document.createElement('div');
  strip.className = 'meta'; strip.id = 'chainHist';
  var run = document.createElement('button');
  run.className = 'go'; run.textContent = 'RUN';
  run.addEventListener('click', runChain);
  var close = document.createElement('button');
  close.textContent = '⛓ CLOSE THE LOOP'; close.className = 'ghost hidden';
  close.addEventListener('click', function () {
    var L = cur.L;
    L.kind = 'fourbar'; L.mech = L.closed.mech; L.cp = L.closed.cp; L.scripted = null;
    cur.chain.closed = true; cur.chain.hist = []; cur.chain.trails = [];
    $('chainHist').textContent = '';
    close.classList.add('hidden');
    flash('one path', '#5f9e4a');
    rebuild(true);
  });
  box.appendChild(run); box.appendChild(close); box.appendChild(strip);
  cur.chain.btnClose = close;
}
function runChain() {
  var L = cur.L, c = cur.chain, i;
  if (!c.closed) L.mech.sag = Math.PI / 3 + (Math.random() - 0.5) * 3.6;
  rebuild(false);
  /* leave every run's path on screen: a spray of different arcs, then one
     path once the loop is closed. That contrast is the lesson. */
  var pts = [];
  for (i = 0; i < cur.sw.n; i += 4) {
    var p = cur.sw.poses[i];
    if (p) pts.push(LV.tool(L, p));
  }
  c.trails.push(pts);
  if (c.trails.length > 6) c.trails.shift();
  var hit = cur.res.goals[0].ok;
  c.hist.push(hit);
  $('chainHist').textContent = c.hist.map(function (h) { return h ? '✓' : '✗'; }).join(' ');
  if (!c.closed && c.hist.length >= 2) c.btnClose.classList.remove('hidden');
  var need = c.closed ? 2 : 3, n = c.hist.length, run = 0;
  for (i = n - 1; i >= 0 && c.hist[i]; i--) run++;
  drawStatic();
  if (run >= need) { S.mastery.chain = 2; onSolve(); }
}

function renderGoals() {
  var ul = $('goals');
  clear(ul);
  cur.res.goals.forEach(function (g) {
    var li = document.createElement('li');
    if (g.ok) li.className = 'ok';
    var m = document.createElement('span'); m.className = 'mark'; m.textContent = g.ok ? '✓' : '○';
    var t = document.createElement('span'); t.textContent = g.label;
    li.appendChild(m); li.appendChild(t); ul.appendChild(li);
  });
}

function renderMath() {
  var L = cur.L, st = cur.res.stats, p = cur.sw.poses[cur.anim.i], m = L.mech, out = [];
  function row(k, v, cls, expr) {
    out.push('<div class="r ' + (cls || '') + '"><span>' + k +
      (expr ? ' <span class="expr">' + expr + '</span>' : '') + '</span><b>' + v + '</b></div>');
  }
  var want = {};
  L.goals.forEach(function (g) { want[g.t] = g; });

  /* With the path hidden there has to be something to steer by, or the quest
     is a lockout rather than a challenge: how far the worst ring still is. */
  if (cur.quest && cur.quest.mod === 'blind' && want.gates) {
    var worst = 0, worstR = 0;
    want.gates.gates.forEach(function (z) {
      var lo = 1e9;
      for (var i = 0; i < cur.sw.n; i++) {
        var q = cur.sw.poses[i];
        if (q) lo = Math.min(lo, G.dist(LV.tool(L, q), z));
      }
      if (lo - z.r > worst - worstR) { worst = lo; worstR = z.r; }
    });
    row('furthest ring', worst.toFixed(2), worst <= worstR ? 'good' : 'warn', 'reach ≤ ' + worstR.toFixed(2));
  }

  L.math.forEach(function (k) {
    if (k === 'dof') {
      var links = L.kind === 'chain' ? 3 : 4, joints = L.kind === 'chain' ? 2 : 4;
      row('mobility', 3 * (links - 1) - 2 * joints, links === 3 ? 'warn' : 'good', '3(n−1)−2j');
    }
    if (k === 'lengths') {
      if (L.kind === 'fourbar')
        row('a b c d', m.a.toFixed(1) + ' ' + m.b.toFixed(1) + ' ' + m.c.toFixed(1) + ' ' + G.dist(m.A, m.D).toFixed(1));
      else if (L.kind === 'slider') row('crank / rod', m.a.toFixed(1) + ' / ' + m.b.toFixed(1));
      else row('link', m.a.toFixed(1) + (m.b ? ' / ' + m.b.toFixed(1) : ''));
    }
    if (k === 'grashof' && st.grashof) {
      var gr = st.grashof;
      row('s + l', gr.sum.toFixed(1), '', 'shortest+longest');
      row('p + q', gr.other.toFixed(1), '', 'the other two');
      row(gr.grashof ? 's+l < p+q' : 's+l ≥ p+q', gr.type, gr.grashof ? 'good' : 'warn');
      row('shortest is', gr.shortest, gr.shortest === 'crank' || gr.shortest === 'ground' ? 'good' : 'warn',
        'crank or ground ⇒ it spins');
      row('driven crank', cur.sw.full ? 'full turn' : 'rocks', cur.sw.full ? 'good' : 'warn');
    }
    if (k === 'tilt' && st.tilt !== null) {
      var tol = want.level ? want.level.tol : 1e9;
      row('worst tilt', st.tilt.toFixed(1) + '°', st.tilt <= tol ? 'good' : 'warn',
        tol < 1e9 ? '≤' + tol.toFixed(1) + '°' : '');
      /* only worth showing where the player can actually reach a
         parallelogram - otherwise it points at a solution that is not on
         offer */
      var keys = L.edit.map(function (x) { return x.key; });
      if (L.kind === 'fourbar' && keys.indexOf('b') >= 0 && keys.indexOf('c') >= 0)
        row('|a−c| |b−d|', Math.abs(m.a - m.c).toFixed(1) + '  ' + Math.abs(m.b - G.dist(m.A, m.D)).toFixed(1),
          '', 'both 0 = parallel');
      if (L.wrist && p) {
        row('coupler ∠', (G.couplerAngle(p) * R2D).toFixed(0) + '°');
        row('hand ∠', (G.wrap(LV.platformAngle(L, p)) * R2D).toFixed(0) + '°', '',
          'k·coupler + offset');
      }
    }
    if (k === 'trans' && st.minTrans !== null) {
      var need = want.trans ? want.trans.min : 0;
      if (p) row('μ now', (G.transmission(p) * R2D).toFixed(0) + '°', '', 'at coupler-rocker');
      row('μ worst', st.minTrans.toFixed(0) + '°', st.minTrans >= need ? 'good' : 'warn',
        need ? '≥' + need + '°' : '');
    }
    if (k === 'ma') {
      var a = G.advantageAt(cur.sw, cur.anim.i);
      row('advantage', a === null ? '—' : (isFinite(a) ? (a > 99 ? '99+' : a.toFixed(1)) : '∞'),
        a !== null && a > 8 ? 'good' : '', 'Tₒᵤₜ/Tᵢₙ');
    }
    if (k === 'toggle' && st.toggle !== null) {
      if (p) row('dead-point', (G.toggleDeviation(p) * R2D).toFixed(1) + '°', '', 'crank‖coupler');
      var tol2 = want.hold ? want.hold.tol : 0;
      row('closest', st.toggle.toFixed(1) + '°', st.toggle <= tol2 ? 'good' : 'warn', '≤' + tol2 + '°');
    }
    if (k === 'stroke' && st.stroke !== null) {
      var w = want.stroke;
      row('stroke', st.stroke.toFixed(2), w && st.stroke >= w.min && st.stroke <= w.max ? 'good' : 'warn',
        w ? w.min + '–' + w.max : '');
      row('2 × crank', (2 * m.a).toFixed(2), '', 'in-line ideal');
      row('offset', Math.abs(m.A.y - m.e).toFixed(2), Math.abs(m.A.y - m.e) < 0.05 ? 'good' : '',
        '0 ⇒ stroke = 2a');
    }
  });
  $('math').innerHTML = out.join('');
}

function renderMeta() {
  var b = cur.L.budget, s = starsNow();
  var t = cur.deadline ? ' · ⏱ ' + Math.max(0, Math.ceil((cur.deadline - Date.now()) / 1000)) + 's' : '';
  $('meta').innerHTML = '<span>' + cur.edits + '/' + b + ' edits' + t + '</span><span>' +
    '★'.repeat(s) + '☆'.repeat(3 - s) + '</span>';
}
function starsNow() {
  var b = cur.L.budget;
  if (cur.edits <= Math.ceil(b / 2) && !Object.keys(cur.hints).length) return 3;
  if (cur.edits <= b) return 2;
  return 1;
}

function renderHUD() {
  var l = levelOf(S.xp), lo = xpFor(l), hi = xpFor(l + 1);
  $('plevel').textContent = l;
  $('xpfill').style.width = Math.round((S.xp - lo) / (hi - lo) * 100) + '%';
  $('streak').textContent = S.streak;
  $('streakBox').title = 'streak ' + S.streak + ' · best ' + S.best + ' · ' + S.quests + ' side quests · ' + S.xp + ' XP';
  var bs = $('badges');
  clear(bs);
  var u = unlocked();
  LV.CONCEPTS.forEach(function (c) {
    var b = document.createElement('div');
    var mst = S.mastery[c.key] || 0;
    b.className = 'badge' + (u.indexOf(c.key) >= 0 ? ' on' : '') + (mst >= 3 ? ' mastered' : '') +
      (cur && cur.L.concept === c.key ? ' cur' : '');
    b.appendChild(Scene.icon(c.key, 17));
    b.title = c.name + (u.indexOf(c.key) < 0 ? ' — locked' : ' — ' + c.teaches + ' · mastery ' + mst);
    bs.appendChild(b);
  });
  var L = cur.L, ci = LV.conceptAt(L.concept);
  var where = cur.theme ? cur.theme.name : '';
  var step = cur.theme ? ' ' + Math.min(Themes.stages(cur.theme), (S.tp[cur.theme.key] || 0) + 1) +
    '/' + Themes.stages(cur.theme) : '';
  $('tag').textContent = (cur.mode === 'practice' ? 'PRACTICE · ' + ci.name
    : cur.quest ? 'SIDE QUEST · ' + ci.name
    : where + step + ' · ' + ci.name) + ' · D' + L.difficulty;
  $('title').textContent = L.title;
  $('words').textContent = L.words;
}

/* ---------------- solving ---------------- */
function flash(text, col) {
  var f = $('flash');
  f.textContent = text; f.style.color = col || 'var(--ok)';
  f.classList.add('show');
  setTimeout(function () { f.classList.remove('show'); }, 900);
}
function confetti() {
  var w = $('stagewrap'), cols = ['#f6e2a0', '#f2c4d0', '#ffd77a', '#dcd0ee', '#b6d089'];
  for (var i = 0; i < 34; i++) {
    var d = document.createElement('i');
    d.className = 'petal';
    d.style.left = (12 + Math.random() * 76) + '%';
    d.style.top = (6 + Math.random() * 26) + '%';
    var s = 7 + Math.random() * 7;
    d.style.width = s + 'px'; d.style.height = (s * 1.4) + 'px';
    d.style.background = cols[i % cols.length];
    d.style.setProperty('--dx', ((Math.random() - 0.5) * 220).toFixed(0) + 'px');
    d.style.animationDelay = (Math.random() * .35) + 's';
    w.appendChild(d);
    setTimeout(function (n) { return function () { n.remove(); }; }(d), 2200);
  }
}

function onSolve() {
  if (cur.solved) return;
  cur.solved = true;
  cur.deadline = null;
  var L = cur.L, stars = starsNow(), before = levelOf(S.xp);
  var gain = Math.round((10 + L.difficulty * 6) * stars *
    (cur.mode === 'practice' ? 0.4 : 1) * (cur.quest ? 1.6 : 1) *
    (1 + Math.min(S.streak, 8) * 0.08));
  S.xp += gain;
  S.stars[L.concept] = Math.max(S.stars[L.concept] || 0, stars);
  var pb = S.pb[L.concept];
  if (pb === undefined || cur.edits < pb) S.pb[L.concept] = cur.edits;

  var sk = Skills.record(L.concept, stars, cur.usedSkill);

  if (cur.mode === 'campaign') {
    S.seen[L.concept] = S.stage;
    S.stage++;
    S.streak++;
    S.best = Math.max(S.best, S.streak);
    var m = S.mastery[L.concept] || 0;
    S.mastery[L.concept] = Math.min(9, Math.max(m, stars >= 2 ? L.difficulty : L.difficulty - 1));
    var th = cur.theme;
    if (th) {
      S.tp[th.key] = Math.min(Themes.stages(th), (S.tp[th.key] || 0) + 1);
      if (S.tp[th.key] >= Themes.stages(th)) S.done[th.key] = 1;
    }
  } else if (cur.quest) {
    S.quests++;
    S.mastery[L.concept] = Math.min(9, Math.max(S.mastery[L.concept] || 0, L.difficulty - 1));
  }
  save();
  drawStatic();
  renderHUD();
  renderMeta();
  buildSkillBar();
  confetti();
  flash('★'.repeat(stars) + '  +' + gain, '#5f9e4a');
  var queue = [];
  if (levelOf(S.xp) > before) queue.push(['LEVEL ' + levelOf(S.xp), '#c4705c']);
  if (sk && sk.gained) queue.push([Skills.DEFS[L.concept].name + ' learned', '#b1811f']);
  queue.forEach(function (q, i) {
    setTimeout(function () { flash(q[0], q[1]); }, 1050 + i * 1100);
  });
  var nx = $('btnNext');
  nx.className = 'go';
  nx.textContent = nextLabel();
}

function failQuest() {
  flash('TIME', '#c25a45');
  $('btnNext').className = 'go';
  $('btnNext').textContent = 'Back to the story';
}

/* ---------------- side quests ---------------- */
var MODS = [
  { mod: 'blind', text: 'path hidden — steer by the numbers' },
  { mod: 'frugal', text: 'half the edits' },
  { mod: 'sprint', text: '75 seconds' }
];
function nextLabel() {
  if (cur.quest) return 'Back to the story';
  if (cur.mode === 'practice') return 'Another';
  var th = cur.theme;
  if (th && (S.tp[th.key] || 0) >= Themes.stages(th)) return 'Back to the map';
  return 'Next';
}
function advance() {
  if (cur.mode === 'practice') { var L = cur.L; return startLevel(L.concept, L.difficulty, { mode: 'practice' }); }
  if (cur.quest) return showMap();
  campaign();
}
/* Finish a place and you go back to the valley to choose the next one. */
function campaign() {
  var nx = nextInTheme();
  if (!nx) return showMap();
  startLevel(nx.key, nx.d, { theme: nx.theme.key, seen: nx.seen });
}
function showMap() {
  GameMap.show(S, function (key) {
    if (key.indexOf('quest:') === 0) {
      var th = Themes.byKey(key.slice(6));
      if (!th || !S.done[th.key]) return;
      GameMap.hide();
      var c = th.concepts[(Math.random() * th.concepts.length) | 0];
      if (c === 'chain') c = th.concepts[0];
      var m = MODS[(Math.random() * MODS.length) | 0];
      return startLevel(c, Math.min(9, (S.mastery[c] || 1) + 2), { quest: m, theme: th.key });
    }
    if (!themeOpen(key)) return;
    GameMap.hide();
    S.theme = key;
    if ((S.tp[key] || 0) >= Themes.stages(Themes.byKey(key))) S.tp[key] = 0;
    save();
    campaign();
  });
  var open = Themes.LIST.filter(function (x) { return !S.done[x.key] && Themes.isOpen(x, S.done); }).length;
  $('mapnote').textContent = open > 1
    ? open + ' places are open to you. Pick one — the others will wait.'
    : 'Places fade in as you get close to them.';
}

/* ---------------- wiring ---------------- */
$('btnPlay').addEventListener('click', function () { play(!cur.anim.play); });
$('crank').addEventListener('input', function () {
  play(false);
  cur.anim.i = parseInt(this.value, 10);
  drawDynamic();
});
$('btnNext').addEventListener('click', advance);
$('btnMap').addEventListener('click', showMap);
$('mapClose').addEventListener('click', function () {
  GameMap.hide();
  if (!cur) campaign();
});
$('btnSkip').addEventListener('click', function () {
  if (cur.mode === 'campaign' && !cur.solved) { S.streak = 0; S.stage++; save(); }
  advance();
});
$('btnHint').addEventListener('click', function () {
  var L = cur.L;
  if (!L.solution) return;
  var cands = L.edit.filter(function (e) {
    return !cur.hints[e.key] && Math.abs(LV.getp(L, e.key) - L.solution[e.key]) > e.step;
  });
  if (!cands.length) return;
  cands.sort(function (a, b) {
    return Math.abs(LV.getp(L, b.key) - L.solution[b.key]) / (b.max - b.min) -
           Math.abs(LV.getp(L, a.key) - L.solution[a.key]) / (a.max - a.min);
  });
  var e = cands[0];
  cur.hints[e.key] = 1;
  e._el.classList.add('hinted');
  var t = document.createElement('div');
  t.className = 'tick';
  t.textContent = '→ ' + fmt(L.solution[e.key], e.step) + ' works';
  e._el.appendChild(t);
  renderMeta();
});
Array.prototype.forEach.call($('predict').querySelectorAll('button'), function (b) {
  b.addEventListener('click', function () {
    if ($('predict').classList.contains('hidden')) return;
    var right = (b.dataset.a === '1') === cur.sw.full;
    $('predict').className = 'predict hidden';
    if (right) { S.xp += 10; save(); renderHUD(); flash('CALLED IT  +10', '#8a6bb0'); }
    else flash('LOOK AGAIN', '#c25a45');
  });
});
$('btnReset').addEventListener('click', function () {
  if (!confirm('Wipe all progress?')) return;
  localStorage.removeItem(KEY);
  load(); campaign();
});
document.addEventListener('keydown', function (e) {
  if (e.target.tagName === 'INPUT') return;
  if (e.code === 'Space') { e.preventDefault(); play(!cur.anim.play); }
  if (e.code === 'ArrowRight' || e.code === 'ArrowLeft') {
    play(false);
    cur.anim.i = (cur.anim.i + (e.code === 'ArrowRight' ? 4 : N - 4)) % N;
    drawDynamic();
  }
  if (e.code === 'Enter' && cur.solved) advance();
});

/* The first fit runs before the browser has laid the stage out, so its size
   reads as zero. Fit again once it is real, and on every resize. */
function refit() { if (cur) { fitView(); drawStatic(); } }
window.addEventListener('resize', refit);
requestAnimationFrame(refit);

/* practice picker */
var pickKey = null;
$('btnPractice').addEventListener('click', function () {
  var list = $('pickList');
  clear(list);
  var u = unlocked();
  LV.CONCEPTS.forEach(function (c) {
    var b = document.createElement('button');
    b.className = 'pk';
    b.innerHTML = c.icon + ' ' + c.name + '<small>' + c.teaches + '</small>';
    b.disabled = u.indexOf(c.key) < 0 || c.key === 'chain';
    b.addEventListener('click', function () {
      pickKey = c.key;
      Array.prototype.forEach.call(list.children, function (x) { x.classList.remove('sel'); });
      b.classList.add('sel');
    });
    if (!b.disabled && !pickKey) { pickKey = c.key; b.classList.add('sel'); }
    list.appendChild(b);
  });
  $('picker').classList.remove('hidden');
});
$('pickDiff').addEventListener('input', function () { $('pickDiffV').textContent = this.value; });
$('pickGo').addEventListener('click', function () {
  $('picker').classList.add('hidden');
  startLevel(pickKey, parseInt($('pickDiff').value, 10), { mode: 'practice' });
});
$('pickClose').addEventListener('click', function () {
  $('picker').classList.add('hidden');
  if (cur.mode !== 'campaign') campaign();
});

load();
if (S.stage === 0 && !Object.keys(S.tp).length) { S.theme = 'workshop'; campaign(); }
else campaign();
})();
