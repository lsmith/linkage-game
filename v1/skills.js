/* skills.js — what you can still do without thinking about it.

   Build a pattern enough times and you get to stamp it down instead of
   assembling it bar by bar. But a skill is a memory, not a trophy: its
   strength decays on a forgetting curve, each successful recall makes the next
   decay slower (spacing effect), and recalling something you had nearly
   forgotten strengthens it more than drilling something already fresh.

   Leaning on the shortcut barely counts as recall — so a skill you only ever
   auto-apply will quietly fade until you have to build it by hand again. */
var Skills = (function () {
'use strict';
var G = Geom, LV = Levels;
var DAY = 86400000;
var ACTIVE = 55;          /* strength at which the shortcut is available */
var RUSTY = 25;           /* below this it reads as nearly gone */
var S = null;

function attach(state) {
  S = state;
  S.skills = S.skills || {};
}

/* ---------- the curve ---------- */
function rec(key) { return S && S.skills[key]; }
function strength(key, now) {
  var k = rec(key);
  if (!k || !k.reps) return 0;
  now = now || Date.now();
  return 100 * Math.exp(-(now - k.last) / (k.stab * DAY));
}
function active(key) { return DEFS[key] && strength(key) >= ACTIVE; }
function known(key) { var k = rec(key); return !!(k && k.reps); }

/* A successful build. `assisted` means the shortcut did the assembling, which
   is barely practice at all. */
function record(key, stars, assisted, now) {
  if (!DEFS[key] || !S) return null;
  now = now || Date.now();
  var k = rec(key);
  if (!k) k = S.skills[key] = { reps: 0, stab: 0.55, last: now, peak: 0, lapses: 0 };
  var before = strength(key, now);
  var wasActive = before >= ACTIVE;
  var gain = assisted ? 0.22 : 1;
  /* recalling something faded is worth more than drilling something fresh */
  var spacing = 1 + (1 - before / 100) * 0.85;
  k.stab = k.stab * (1 + 0.5 * gain * spacing * (0.55 + 0.2 * stars)) + 0.3 * gain;
  if (!wasActive && k.reps) k.lapses++;
  k.reps++;
  k.last = now;
  k.peak = Math.max(k.peak, k.stab);
  return { gained: !wasActive && strength(key, now) >= ACTIVE && k.reps >= 2,
           first: k.reps === 1 };
}
/* days until this drops below the usable line */
function halfLife(key) {
  var k = rec(key);
  if (!k || !k.reps) return 0;
  var due = k.last + k.stab * DAY * Math.log(100 / ACTIVE);
  return Math.max(0, (due - Date.now()) / DAY);
}

/* ---------- assembling a pattern ---------- */
function setter(L) {
  var ed = {};
  L.edit.forEach(function (x) { ed[x.key] = x; });
  return function (key, v) {
    var e = ed[key];
    if (e === undefined) return false;
    v = Math.max(e.min, Math.min(e.max, Math.round(v / e.step) * e.step));
    LV.setp(L, key, v);
    return true;
  };
}
function editable(L, key) {
  for (var i = 0; i < L.edit.length; i++) if (L.edit[i].key === key) return L.edit[i];
  return null;
}
/* Coarse grid search over one or two editable parameters, keeping the best
   score. Cheap enough for a button press, nowhere near a solver. */
function scan(L, keys, score, steps) {
  steps = steps || 15;
  var es = [], i;
  for (i = 0; i < keys.length; i++) { var e = editable(L, keys[i]); if (e) es.push(e); }
  if (!es.length) return false;
  var saved = es.map(function (e) { return LV.getp(L, e.key); });
  var best = null;
  function walk(d, vals) {
    if (d === es.length) {
      var s = score(L);
      if (s !== null && (best === null || s > best.s)) best = { s: s, v: vals.slice() };
      return;
    }
    var e = es[d];
    for (var j = 0; j <= steps; j++) {
      var v = e.min + (e.max - e.min) * j / steps;
      v = Math.round(v / e.step) * e.step;
      LV.setp(L, e.key, v);
      vals[d] = v;
      walk(d + 1, vals);
    }
  }
  walk(0, []);
  for (i = 0; i < es.length; i++) LV.setp(L, es[i].key, best ? best.v[i] : saved[i]);
  return !!best;
}

var DEFS = {
  grashof: {
    name: 'Crank-Rocker', icon: 'grashof',
    blurb: 'bars proportioned so the driven one turns right round',
    fits: function (L) { return L.kind === 'fourbar' && (editable(L, 'a') || editable(L, 'c')); },
    apply: function (L) {
      var set = setter(L), d = G.dist(L.mech.A, L.mech.D);
      /* shortest link adjacent to ground, and s + l < p + q */
      set('a', Math.min(L.mech.b, L.mech.c, d) * 0.5);
      if (LV.sweepOf(L, 200).full) return true;
      return scan(L, ['a', 'c'], function (LL) {
        return LV.sweepOf(LL, 160).full ? 1 : null;
      }, 13);
    }
  },
  parallel: {
    name: 'Parallelogram', icon: 'parallel',
    blurb: 'opposite bars equal, so whatever it carries stays flat',
    fits: function (L) { return L.kind === 'fourbar' && (editable(L, 'b') || editable(L, 'c')); },
    apply: function (L) {
      var set = setter(L), d = G.dist(L.mech.A, L.mech.D);
      var ok = false;
      if (editable(L, 'c')) ok = set('c', L.mech.a) || ok;
      else if (editable(L, 'a')) ok = set('a', L.mech.c) || ok;
      if (editable(L, 'b')) ok = set('b', d) || ok;
      else if (editable(L, 'Dx')) ok = set('Dx', L.mech.A.x + L.mech.b) || ok;
      return ok;
    }
  },
  slider: {
    name: 'In-line Slider', icon: 'slider',
    blurb: 'rail level with the pin, so the stroke is exactly twice the crank',
    fits: function (L) { return L.kind === 'slider' && !!editable(L, 'e'); },
    apply: function (L) { return setter(L)('e', L.mech.A.y); }
  },
  wrist: {
    name: 'Level Wrist', icon: 'wrist',
    blurb: 'belt ratio that holds the hand at one angle however the arm moves',
    fits: function (L) { return !!L.wrist && !!editable(L, 'wk'); },
    apply: function (L) {
      var set = setter(L);
      var ok = set('wk', 0);
      if (editable(L, 'woff')) ok = set('woff', 0) || ok;
      return ok;
    }
  },
  toggle: {
    name: 'Over-centre', icon: 'toggle',
    blurb: 'parks the bars in line, where the load cannot push back',
    fits: function (L) { return L.kind === 'fourbar' && (editable(L, 'b') || editable(L, 'c')); },
    apply: function (L) {
      var zone = null;
      L.goals.forEach(function (g) { if (g.t === 'hold') zone = g; });
      return scan(L, ['b', 'c'], function (LL) {
        var sw = LV.sweepOf(LL, 160), best = null, i;
        for (i = 0; i < sw.n; i++) {
          var p = sw.poses[i];
          if (!p) continue;
          var dev = G.toggleDeviation(p) * 180 / Math.PI;
          if (!zone) { if (best === null || dev < best) best = dev; continue; }
          if (dev > zone.tol) continue;
          var d = G.dist(LV.tool(LL, p), zone.zone);
          if (best === null || d < best) best = d;
        }
        return best === null ? null : -best;
      }, 13);
    }
  },
  trans: {
    name: 'Square Push', icon: 'trans',
    blurb: 'joint angles kept near square, where the force actually gets through',
    fits: function (L) { return L.kind === 'fourbar' && (editable(L, 'b') || editable(L, 'c')); },
    apply: function (L) {
      return scan(L, ['c', 'b'], function (LL) {
        var sw = LV.sweepOf(LL, 160), lo = 1e9, i, any = false;
        for (i = 0; i < sw.n; i++) {
          var p = sw.poses[i];
          if (!p || !LV.inArc(LL, i, sw.n)) continue;
          any = true;
          var t = G.transmission(p) * 180 / Math.PI;
          lo = Math.min(lo, Math.min(t, 180 - t));
        }
        return any ? lo : null;
      }, 13);
    }
  }
};

function forLevel(L) {
  var out = [], k;
  for (k in DEFS) if (DEFS.hasOwnProperty(k) && DEFS[k].fits(L)) out.push(k);
  return out;
}
function usable(L) {
  return forLevel(L).filter(function (k) { return active(k); });
}

return { attach: attach, DEFS: DEFS, strength: strength, active: active, known: known,
         record: record, halfLife: halfLife, forLevel: forLevel, usable: usable,
         ACTIVE: ACTIVE, RUSTY: RUSTY };
})();
