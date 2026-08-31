/* game.ts - orchestration: modes, rendering, dragging, panel, progression.

   Stage 1's spine is the mode machine. BUILD: parked, fully editable, the
   crank scrubbed by hand, and no goal is ever judged - a lucky pose cannot
   win. TEST: one explicit commit, editing locked, the machine driven, and the
   goals judged only once a whole cycle has actually been observed. INSPECT:
   frozen in the winning pose, parts labelled, and a debrief that explains
   itself with the player's own numbers.

   The rule this enforces everywhere: you never edit a machine while it is
   moving. */

import * as G from './geom';
import * as LV from './levels';
import type { EditSpec, Level } from './levels';
import * as Themes from './themes';
import type { Theme } from './themes';
import * as Skills from './skills';
import * as HB from './handbook';
import * as Cards from './ui/cards';
import * as Scene from './render/scene';
import * as GameMap from './ui/map';
import { icon, clear } from './ui/icons';
import { load, save, wipe, type Save } from './state';

const TAU = G.TAU, R2D = 180 / Math.PI, N = 480;
const $ = (i: string) => document.getElementById(i)!;
function fmt(v: number, step?: number): string {
  return (step && step < 1 ? v.toFixed(step < 0.05 ? 2 : 1) : String(Math.round(v)));
}

let S: Save;

function levelOf(xp: number) { return Math.floor(Math.sqrt(xp / 50)) + 1; }
function xpFor(l: number) { return 50 * (l - 1) * (l - 1); }

/* ---------------- progression ---------------- */
/* Concepts still unlock in ladder order - a four-bar is a four-bar wherever you
   meet it - but where you meet them is now your choice on the map. */
function unlocked(): string[] {
  const out = [LV.CONCEPTS[0].key];
  for (let i = 1; i < LV.CONCEPTS.length; i++) {
    if ((S.mastery[LV.CONCEPTS[i - 1].key] || 0) >= 2) out.push(LV.CONCEPTS[i].key);
    else break;
  }
  /* anything a theme has already put in front of you counts as unlocked */
  Themes.LIST.forEach((th) => {
    if (!S.done[th.key] && !S.tp[th.key]) return;
    th.concepts.forEach((c) => { if (out.indexOf(c) < 0) out.push(c); });
  });
  return out;
}
function themeOpen(key: string): boolean {
  const th = Themes.byKey(key);
  return !!th && (!!S.done[key] || Themes.isOpen(th, S.done));
}
function themeDepth(th: Theme) { return Math.min(9, 1 + Math.floor(th.index / 2.4)); }

function nextInTheme() {
  const th = Themes.byKey(S.theme) || Themes.LIST[0];
  const n = S.tp[th.key] || 0;
  if (n >= Themes.stages(th)) return null;
  const concept = th.concepts[n];
  let seen = 0;
  for (let i = 0; i < n; i++) if (th.concepts[i] === concept) seen++;
  const d = Math.max(1, Math.min(9, Math.max((S.mastery[concept] || 0) + 1, themeDepth(th) - 1 + seen)));
  return { theme: th, key: concept, d, n, seen };
}

/* ---------------- current run ---------------- */
interface Quest { mod: string; text: string; }
interface Grab { id: string; at: string; tip: string; }
export type Phase = 'build' | 'test' | 'inspect';
interface StartOpts {
  seed?: number; theme?: string; seen?: number; mode?: string;
  quest?: Quest | null; review?: boolean;
  /** this level's progression was already paid out - a replay must not pay twice */
  banked?: boolean;
}
interface Run {
  L: Level;
  sw: LV.Sweep;
  res: LV.Result;
  edits: number;
  hints: Record<string, number>;
  solved: boolean;
  phase: Phase;
  test: LV.Window | null;
  /* the last run's verdict stands until the machine is changed - otherwise a
     failed run tells you nothing about which goal it missed */
  judged: boolean;
  frames: number;
  /** the samples the machine can move through from where it is parked */
  cycle: number[];
  /** everything needed to build this exact level again */
  opts: StartOpts;
  banked: boolean;
  mode: string;
  review: boolean;
  quest: Quest | null;
  anim: { i: number; dir: number; play: boolean };
  t0: number;
  t: number;
  chain: { hist: boolean[]; closed: boolean; trails: G.Vec[][]; btnClose?: HTMLButtonElement };
  deadline: number | null;
  stageNo: number;
  theme: Theme;
  usedSkill: boolean;
  gy: number;
  span: [number, number];
  drag: Grab | null;
}
let cur: Run | null = null;

function startLevel(key: string, d: number, opts?: StartOpts): void {
  const o = opts || {};
  const seed = o.seed !== undefined ? o.seed : (Math.random() * 1e9) | 0;
  const L = LV.make(key, d, seed, unlocked());
  const th = Themes.byKey(o.theme || S.theme) || Themes.LIST[0];
  const fr = Themes.framing(th, key, o.seen || 0);
  if (fr) { L.title = fr.t; L.words = fr.w; }
  L.theme = th;
  cur = {
    L, sw: LV.sweepOf(L, N), res: null as unknown as LV.Result, edits: 0, hints: {}, solved: false,
    phase: 'build', test: null, judged: false, frames: 0, cycle: [],
    opts: { ...o, seed }, banked: !!o.banked,
    mode: o.mode || (o.quest ? 'quest' : 'campaign'), review: !!o.review, quest: o.quest || null,
    anim: { i: 0, dir: 1, play: false }, t0: Date.now(), t: 0,
    chain: { hist: [], closed: false, trails: [] }, deadline: null, stageNo: S.stage + 1,
    theme: th, usedSkill: false, gy: 0, span: [-20, 60], drag: null,
  };
  applyPalette(th);
  if (cur.quest && cur.quest.mod === 'frugal') L.budget = Math.max(2, Math.ceil(L.budget / 2));
  if (cur.quest && cur.quest.mod === 'sprint') cur.deadline = Date.now() + 75000;
  $('quest').className = cur.quest ? 'quest' : 'quest hidden';
  if (cur.quest) $('quest').innerHTML = '★ SIDE QUEST — ' + cur.quest.text;
  $('btnNext').className = 'go hidden';
  ($('btnHint') as HTMLButtonElement).disabled = !L.solution;
  $('predict').className = 'predict hidden';
  Cards.clearDebrief();
  Cards.labels([]);
  /* whatever this level puts in front of the player is now in the codex,
     whether or not they open it */
  HB.entriesFor(L).forEach((k) => { S.book[k] = 1; });
  save(S);
  buildControls();
  buildSkillBar();
  rebuild(true);
  if (cur.review && L.kind === 'fourbar' && !cur.quest) $('predict').className = 'predict';
  renderHUD();
  setPhase('build');
  introduceParts();
}

/* Rebuild this exact level from its seed. Wanted in two situations: a machine
   mangled past the point of understanding it, and a solved one the player
   wants another go at. A replay of something already paid out is scored but
   not banked again - otherwise Next is a lever you can pull for XP. */
function replay(): void {
  const L = cur!.L;
  startLevel(L.concept, L.difficulty, { ...cur!.opts, banked: cur!.banked || cur!.solved });
}

/* ---------------- naming ----------------
   v1 bet that a wordless game would teach the ideas anyway. It did not: the
   owner played several levels and still could not say what a rocker was. So
   every part type gets one card the first time it appears, and its name is
   under the cursor forever after. */
const INTRO_CAP = 3;
function introduceParts(): void {
  const fresh: HB.Part[] = [];
  partKinds().forEach((k) => {
    const part = HB.PARTS[k];
    if (!part || S.met[k] || fresh.length >= INTRO_CAP) return;
    S.met[k] = 1;
    fresh.push(part);
  });
  if (!fresh.length) return;
  save(S);
  Cards.showIntros(fresh, () => { /* back to the bench */ });
}

/** which part types are on the bench in this level */
function partKinds(): string[] {
  const L = cur!.L, out = ['crank', 'pin'];
  if (L.kind === 'fourbar') out.push('coupler', 'rocker', 'ground');
  if (L.kind === 'chain') out.push('coupler');
  if (L.kind === 'slider') out.push('coupler', 'slider');
  if (L.cp) out.push('tool');
  if (L.wrist) out.push('wrist');
  /* the driven bar is only a crank if it actually completes a turn - which is
     exactly the distinction the cards exist to make */
  if (!cur!.sw.full) out.push('rocker');
  return out.filter((k, i) => out.indexOf(k) === i);
}

/* The palette is a lit sky, not a document theme, so it is CSS: two gradients
   behind the canvas and one over it. */
function applyPalette(t: Theme): void {
  const p = t.pal;
  $('sky').style.background = 'linear-gradient(to bottom,' + p.sky.join(',') + ')';
  $('sun').style.setProperty('--sunx', (p.sun[0] / 900 * 100).toFixed(1) + '%');
  $('sun').style.setProperty('--suny', (p.sun[1] / 560 * 100).toFixed(1) + '%');
}

/* ---------------- view fitting ---------------- */
function fitView(): void {
  const L = cur!.L, xs: number[] = [], ys: number[] = [];
  const push = (p: { x: number; y: number }) => { xs.push(p.x); ys.push(p.y); };
  L.goals.forEach((g) => {
    if (g.t === 'gates') g.gates!.forEach((z) => {
      push({ x: z.x - z.r * 1.6, y: z.y - z.r * 1.6 }); push({ x: z.x + z.r * 1.6, y: z.y + z.r * 1.6 });
    });
    if (g.t === 'hold') { push({ x: g.zone!.x - g.zone!.r, y: g.zone!.y - g.zone!.r }); push({ x: g.zone!.x + g.zone!.r, y: g.zone!.y + g.zone!.r }); }
    if (g.box) { push({ x: g.box.x, y: g.box.y }); push({ x: g.box.x + g.box.w + (g.dist || 0) + 1, y: g.box.y + g.box.h }); }
  });
  /* Include the solution's own extent so the camera does not lurch about while
     the player searches. It reveals nothing - only how much room to leave. */
  [1, 0].forEach((useSol) => {
    let saved: Record<string, number> | null = null;
    if (useSol && L.solution) {
      saved = {};
      for (const kk in L.solution) { saved[kk] = LV.getp(L, kk); LV.setp(L, kk, L.solution[kk]); }
    }
    const sw = LV.sweepOf(L, 120);
    for (let i = 0; i < sw.n; i++) {
      const p = sw.poses[i];
      if (!p) continue;
      const j = LV.jointsOf(L, p);
      for (let k = 0; k < j.length; k++) push(j[k]);
    }
    if (saved) for (const kk in saved) LV.setp(L, kk, saved[kk]);
  });
  if (!xs.length) return;
  const box = Scene.size();
  const x0 = Math.min(...xs) - 1.2, x1 = Math.max(...xs) + 1.2;
  cur!.gy = Math.min(0, Math.min(...ys)) - 1.1;
  const y0 = cur!.gy - 0.2, y1 = Math.max(...ys) + 0.9;
  const pl = 74, pr = 74, pt = 60, pb = 46;
  const W = Math.max(80, box.w - pl - pr), H = Math.max(80, box.h - pt - pb);
  const s = Math.min(W / Math.max(x1 - x0, 1), H / Math.max(y1 - y0, 1), 40);
  const tx = pl + (W - (x1 - x0) * s) / 2 - x0 * s;
  const ty = box.h - pb - (H - (y1 - y0) * s) / 2 + y0 * s;
  Scene.setCamera(s, tx, ty);
  Scene.setGroundLine(cur!.gy);
  /* turf the whole visible width - a meadow that stops mid-air reads as a bug */
  cur!.span = [-tx / s - 4, (box.w - tx) / s + 4];
  drawScenery();
}

/* ---------------- the scene ---------------- */
function drawScenery(): void {
  const L = cur!.L, sp = cur!.span;
  let seed = 0;
  for (let i = 0; i < L.id.length; i++) seed = (seed * 31 + L.id.charCodeAt(i)) | 0;
  const th = cur!.theme;
  Scene.layers.far.reset();
  Scene.layers.ground.reset();
  Scene.layers.props.reset();
  Scene.layers.front.reset();
  Scene.backdrop(Scene.layers.far, sp[0], sp[1], seed, th.pal);
  Scene.ground(Scene.layers.ground, sp[0], sp[1], seed, th.pal);
  Themes.drawProp(th, Scene.painter(Scene.layers.props), (sp[0] + sp[1]) / 2);
  Scene.foreground(Scene.layers.front, sp[0], sp[1], seed);
}

/* ---------------- rebuild: sweep, judge, draw ---------------- */
function rebuild(refit?: boolean): void {
  const L = cur!.L;
  cur!.sw = LV.sweepOf(L, N);
  cur!.res = LV.evaluate(L, cur!.sw);
  if (cur!.phase === 'build' && cur!.judged) { cur!.judged = false; Cards.clearDebrief(); }
  if (refit) fitView();
  drawStatic();
  renderGoals();
  renderMeta();
  /* Stage 1: nothing is judged here. Editing is exploration; the only thing
     that can win a level is a completed run in Test mode. */
  if (!cur!.sw.poses[cur!.anim.i]) {
    for (let i = 0; i < N; i++) if (cur!.sw.poses[(cur!.anim.i + i) % N]) { cur!.anim.i = (cur!.anim.i + i) % N; break; }
  }
  cur!.cycle = LV.cycleOf(cur!.sw, cur!.anim.i);
  drawDynamic();
}

/* The bars are painted, not labelled: the driven one is terracotta, the coupler
   is oak, the rocker is sage. The slider chips repeat those colours so a word
   like "coupler" always has a thing attached to it. */
const PAINT = { crank: 0xd07c63, coupler: 0xdcb075, rocker: 0x9ab98c, hand: 0xefdcb8 };
const CHIP: Record<string, string> = {
  a: '#c4705c', b: '#dcb075', c: '#8aa77e', Dx: '#c0b49d', Dy: '#c0b49d',
  Ay: '#c0b49d', e: '#c0b49d', cpr: '#ffc45e', cpphi: '#ffc45e',
  wk: '#f0dcb4', woff: '#f0dcb4',
};
const WBAR = 0.5;

function toolPts(fn: (p: LV.Pose) => G.Vec): G.Vec[][] {
  const out: G.Vec[][] = [];
  G.runs(cur!.sw).forEach((r) => {
    const pts: G.Vec[] = [];
    for (let i = 0; i < r.length; i++) { const p = cur!.sw.poses[r[i]]; if (p) pts.push(fn(p)); }
    out.push(pts);
  });
  return out;
}

function drawStatic(): void {
  const L = cur!.L, lp = Scene.layers.path;
  lp.reset();

  L.goals.forEach((g) => {
    if (!g.box) return;
    const b = g.box;
    lp.g.rect(b.x, b.y, b.w, b.h).fill({ color: 0xfffcf0, alpha: 0.14 });
    Scene.dashed(lp.g, [{ x: b.x, y: b.y }, { x: b.x, y: b.y + b.h }, { x: b.x + b.w, y: b.y + b.h },
                        { x: b.x + b.w, y: b.y }, { x: b.x, y: b.y }], 0x8d7a58, 0.09, 0.55);
    if (g.t === 'outside') {
      const x = b.x + b.w + g.dist!;
      Scene.dashed(lp.g, [{ x, y: b.y }, { x, y: b.y + b.h * 1.12 }], 0xc4705c, 0.1, 0.3);
    }
  });

  cur!.chain.trails.forEach((pts) => {
    Scene.trail(lp, pts, false, { outer: 0xb06a52, core: 0xf3c0ac, w: 0.3, outerOp: 0.22, coreOp: 0.4 });
  });

  const blind = cur!.quest && cur!.quest.mod === 'blind';
  if (!blind) {
    if (L.kind === 'fourbar' && L.cp)
      toolPts((p) => p.C!).forEach((pts) => {
        Scene.trail(lp, pts, cur!.sw.full, { outer: 0x7d6a4e, core: 0xe8dcc0, w: 0.24, outerOp: 0.18, coreOp: 0.35 });
      });
    toolPts((p) => LV.tool(L, p)).forEach((pts) => Scene.trail(lp, pts, cur!.sw.full, {}));
  }

  /* The ghost is drawn at the pose that satisfies a goal - which is a large
     part of the answer. It belongs to Inspect, not to the search. */
  if (cur!.judged)
    cur!.res.goals.forEach((_g, i) => {
      const go = L.goals[i];
      if (go.at !== null && go.at !== undefined && cur!.sw.poses[go.at]) mech(lp, cur!.sw.poses[go.at]!, true);
    });
}

/* one mechanism drawing routine, live or ghosted */
function mech(layer: Scene.Layer, p: LV.Pose, ghost: boolean): void {
  const L = cur!.L, o = { ghost }, w = ghost ? WBAR * 0.55 : WBAR;
  if (L.kind === 'crank') {
    if (!ghost) Scene.post(layer, p.A, cur!.gy);
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
  } else if (L.kind === 'chain') {
    if (!ghost) Scene.post(layer, p.A, cur!.gy);
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.T!, w * 0.92, PAINT.coupler, o);
  } else if (L.kind === 'slider') {
    if (!ghost) {
      layer.g.roundRect(p.A.x - 24, L.mech.e! - 0.17, 60, 0.34, 0.17).fill({ color: 0xa89c86 });
      Scene.post(layer, p.A, cur!.gy);
    }
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.S!, w * 0.92, PAINT.coupler, o);
    if (!ghost)
      layer.g.roundRect(p.S!.x - 0.75, p.S!.y - 0.42, 1.5, 0.84, 0.2)
        .fill({ color: 0xc2b8a2 }).stroke({ color: 0x6f6555, width: 0.06 });
  } else {
    if (!ghost) { Scene.post(layer, p.A, cur!.gy); Scene.post(layer, p.D!, cur!.gy); }
    if (L.cp) {
      const t0 = G.couplerPoint(p, L.cp);
      Scene.rod(layer, p.B, t0, w * 0.82, PAINT.coupler, o);
      Scene.rod(layer, p.C!, t0, w * 0.82, PAINT.coupler, o);
    }
    Scene.rod(layer, p.A, p.B, w, PAINT.crank, o);
    Scene.rod(layer, p.B, p.C!, w, PAINT.coupler, o);
    Scene.rod(layer, p.C!, p.D!, w, PAINT.rocker, o);
  }
  const T = LV.tool(L, p);
  if (L.wrist) {
    const q = G.couplerPoint(p, L.cp), a = LV.platformAngle(L, p);
    Scene.rod(layer, q, T, w * 0.8, PAINT.hand, o);
    const nn = G.polar(a + Math.PI / 2, 0.62);
    Scene.rod(layer, G.add(T, nn), G.add(T, G.mul(nn, -1)), w * 0.72, PAINT.hand, o);
  }
  if (!ghost) {
    if (p.B) Scene.pin(layer, p.B, 0.28);
    if (p.C) Scene.pin(layer, p.C, 0.28);
    if (p.T) Scene.pin(layer, p.T, 0.26);
    Scene.lantern(Scene.layers.tool, T, 0.4);
  } else {
    layer.g.circle(T.x, T.y, 0.22).fill({ color: 0xc9a86a, alpha: 0.5 });
  }
}

function drawDynamic(t?: number): void {
  t = t === undefined ? cur!.t : t;
  const L = cur!.L;
  const ll = Scene.layers.link, lt = Scene.layers.tool, ls = Scene.layers.shadow;
  const lg = Scene.layers.gates, lb = Scene.layers.grab;
  ll.reset(); lt.reset(); ls.reset(); lg.reset(); lb.reset();
  const p = cur!.sw.poses[cur!.anim.i];
  ($('crank') as HTMLInputElement).value = String(cur!.anim.i);
  $('crankVal').textContent = Math.round(cur!.anim.i / N * 360) + '°';

  /* the rings light as they are threaded during a run, and stay lit with the
     verdict until the machine is changed */
  const judging = cur!.judged || cur!.phase === 'test';
  L.goals.forEach((g) => {
    if (g.t === 'gates') g.gates!.forEach((z) => Scene.ring(lg, z, judging && !!z.hit, t!));
    if (g.t === 'hold') Scene.holdZone(lg, g.zone!, judging && g.at !== null && g.at !== undefined);
  });

  if (!p) { renderMath(); return; }

  const js = LV.jointsOf(L, p);
  for (let i = 0; i < js.length - 1; i++) Scene.rodShadow(ls, js[i], js[i + 1], WBAR, cur!.gy);
  mech(ll, p, false);
  drawGrabs(lb, p);
  renderMath();
}

/* ---------------- direct manipulation ---------------- */
function grabList(): Grab[] {
  const e: Record<string, EditSpec> = {}, out: Grab[] = [];
  cur!.L.edit.forEach((x) => { e[x.key] = x; });
  if (e.a) out.push({ id: 'a', at: 'B', tip: 'length of the driven bar' });
  if (e.b || e.c) out.push({ id: 'bc', at: 'C', tip: 'stretch the far joint' });
  if (e.Dx || e.Dy) out.push({ id: 'D', at: 'D', tip: 'move the far post' });
  if (e.Ay) out.push({ id: 'A', at: 'A', tip: 'raise the post' });
  if (e.cpr || e.cpphi) out.push({ id: 'T', at: 'T', tip: 'move the lamp on its bracket' });
  if (e.e) out.push({ id: 'e', at: 'rail', tip: 'raise the rail' });
  return out;
}
function grabPoint(h: Grab, p: LV.Pose): G.Vec | null {
  const L = cur!.L;
  if (h.at === 'B') return p.B;
  if (h.at === 'C') return p.C || null;
  if (h.at === 'D') return L.mech.D || null;
  if (h.at === 'A') return L.mech.A;
  if (h.at === 'T') return LV.tool(L, p);
  if (h.at === 'rail') return { x: p.S ? p.S.x : L.mech.A.x, y: L.mech.e! };
  return null;
}
function drawGrabs(layer: Scene.Layer, p: LV.Pose): void {
  if (cur!.phase !== 'build') return;
  grabList().forEach((h) => {
    const q = grabPoint(h, p);
    if (!q) return;
    const on = cur!.drag && cur!.drag.id === h.id;
    Scene.dashedCircle(layer.g, q.x, q.y, on ? 0.62 : 0.55, 0xfff3d2, on ? 0.13 : 0.09, 9);
  });
}
/** which handle is under the pointer, if any */
function pickGrab(m: G.Vec): Grab | null {
  const p = cur!.sw.poses[cur!.anim.i];
  if (!p || cur!.phase !== 'build') return null;
  let best: Grab | null = null, bd = 0.9;
  grabList().forEach((h) => {
    const q = grabPoint(h, p);
    if (!q) return;
    const d = G.dist(q, m);
    if (d < bd) { bd = d; best = h; }
  });
  return best;
}
function applyDrag(h: Grab, m: G.Vec): void {
  const L = cur!.L, ed: Record<string, EditSpec> = {};
  L.edit.forEach((x) => { ed[x.key] = x; });
  function set(key: string, v: number): void {
    const e = ed[key];
    if (!e) return;
    v = Math.max(e.min, Math.min(e.max, Math.round(v / e.step) * e.step));
    LV.setp(L, key, v);
    if (e.input) { e.input.value = String(v); e.readout!.textContent = fmt(v, e.step); }
  }
  const p = cur!.sw.poses[cur!.anim.i];
  if (h.id === 'a') {
    set('a', G.dist(L.mech.A, m));
    scrubTo(G.ang(G.sub(m, L.mech.A)));
  } else if (h.id === 'bc' && p) {
    set('b', G.dist(p.B, m)); set('c', G.dist(L.mech.D!, m));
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
/* The handles are redrawn every frame, so nothing under the pointer survives
   to receive the second move event. Hit-test in world space on the stage and
   track the drag on the window instead. */
/* Build mode's hand: put the pointer anywhere on the bench and swing the
   crank round with it. Slowly, backwards, held still - this is the exploring
   that Test mode's one committed run pays off. */
function scrubTo(theta: number): void {
  const want = ((Math.round(theta / TAU * N) % N) + N) % N;
  for (let k = 0; k < N; k++) {
    for (const d of [k, -k]) {
      const i = (want + d + N) % N;
      if (!cur!.sw.poses[i]) continue;
      cur!.anim.i = i;
      /* a hand scrub can jump to the other assembly island, and the cycle the
         test will observe is the one the machine is parked on */
      if (cur!.cycle.indexOf(i) < 0) cur!.cycle = LV.cycleOf(cur!.sw, i);
      return;
    }
  }
}
function wireDragging(): void {
  const stage = $('stage');
  stage.addEventListener('pointerdown', (ev: PointerEvent) => {
    if (!cur || cur.phase !== 'build') return;
    const m = Scene.screenToWorld(ev.clientX, ev.clientY);
    const h = pickGrab(m);
    if (!h) return scrubDrag(ev);
    ev.preventDefault();
    cur.drag = h;
    stage.classList.add('grabbing');
    applyDrag(h, m);
    const move = (e2: PointerEvent) => {
      if (cur && cur.drag) applyDrag(cur.drag, Scene.screenToWorld(e2.clientX, e2.clientY));
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      window.removeEventListener('pointercancel', up);
      stage.classList.remove('grabbing');
      if (cur && cur.drag) { cur.drag = null; cur.edits++; renderMeta(); }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
  });
  stage.addEventListener('pointermove', (ev: PointerEvent) => {
    if (!cur || cur.drag) return;
    const r = stage.getBoundingClientRect();
    Scene.setParallax(((ev.clientX - r.left) / r.width - 0.5) * -0.9,
                      ((ev.clientY - r.top) / r.height - 0.5) * 0.5);
    const m = Scene.screenToWorld(ev.clientX, ev.clientY);
    stage.classList.toggle('grabbable', !!pickGrab(m));
    /* hovering any part always shows its name - the promise Stage 1 makes is
       that a new player can name everything on screen without being told */
    const p = cur.sw.poses[cur.anim.i];
    const near = p && cur.phase !== 'inspect' ? nearPart(m, p) : null;
    if (!near) return Cards.hideTip();
    const w = Scene.worldToScreen({ x: (near.P.x + near.Q.x) / 2, y: (near.P.y + near.Q.y) / 2 });
    Cards.tip(w.x, w.y, near.name, near.sub);
  });
  stage.addEventListener('pointerleave', () => Cards.hideTip());
}

/* the whole bench is the crank handle in Build mode */
function scrubDrag(ev: PointerEvent): void {
  const stage = $('stage'), A = cur!.L.mech.A;
  const to = (e: PointerEvent) => {
    const m = Scene.screenToWorld(e.clientX, e.clientY);
    scrubTo(G.ang(G.sub(m, A)));
    drawDynamic();
  };
  ev.preventDefault();
  stage.classList.add('grabbing');
  to(ev);
  const up = () => {
    window.removeEventListener('pointermove', to);
    window.removeEventListener('pointerup', up);
    window.removeEventListener('pointercancel', up);
    stage.classList.remove('grabbing');
  };
  window.addEventListener('pointermove', to);
  window.addEventListener('pointerup', up);
  window.addEventListener('pointercancel', up);
}

/* ---------------- parts, by name ----------------
   One list of what is on the bench, used by three things: the hover label,
   the Inspect-mode part labels, and the introduction cards. The driven bar is
   only called a crank when it actually completes a revolution - that
   distinction is the whole point of naming things. */
interface PartSeg { key: string; name: string; sub: string; P: G.Vec; Q: G.Vec; }

function nameOf(key: string): string { return HB.PARTS[key] ? HB.PARTS[key].name : key; }
function hoverOf(key: string): string { return HB.PARTS[key] ? HB.PARTS[key].hover : ''; }

function partSegs(p: LV.Pose): PartSeg[] {
  const L = cur!.L, out: PartSeg[] = [];
  const seg = (key: string, P: G.Vec, Q: G.Vec, nm?: string) =>
    out.push({ key, name: nm || nameOf(key), sub: hoverOf(key), P, Q });
  /* driven bar: crank if it gets all the way round, rocker if it cannot */
  const driven = cur!.sw.full ? 'crank' : 'rocker';
  seg(driven, p.A, p.B, nameOf(driven));
  if (L.kind === 'chain') seg('coupler', p.B, p.T!);
  else if (L.kind === 'slider') {
    seg('coupler', p.B, p.S!);
    seg('slider', p.S!, p.S!);
  } else if (L.kind === 'fourbar') {
    seg('coupler', p.B, p.C!);
    /* the output bar: a rocker unless it too turns right round */
    const rk = cur!.res.stats.rock;
    const outKey = rk !== null && rk >= 355 ? 'crank' : 'rocker';
    seg(outKey, p.C!, p.D!, nameOf(outKey));
    seg('ground', p.A, p.D!);
  }
  if (L.cp || L.wrist) {
    const T = LV.tool(L, p);
    seg(L.wrist ? 'wrist' : 'tool', T, T);
  }
  seg('pin', p.B, p.B);
  if (p.C) seg('pin', p.C, p.C);
  return out;
}
/** distance from a point to a part, treating zero-length parts as points */
function nearPart(m: G.Vec, p: LV.Pose): PartSeg | null {
  let best: PartSeg | null = null, bd = 0.75;
  partSegs(p).forEach((s) => {
    const dx = s.Q.x - s.P.x, dy = s.Q.y - s.P.y;
    const L2 = dx * dx + dy * dy;
    const t = L2 < 1e-9 ? 0 : Math.max(0, Math.min(1, ((m.x - s.P.x) * dx + (m.y - s.P.y) * dy) / L2));
    const d = G.dist(m, { x: s.P.x + dx * t, y: s.P.y + dy * t });
    if (d < bd) { bd = d; best = s; }
  });
  return best;
}
/** Inspect mode: name every part where it sits, in screen space */
function drawLabels(): void {
  if (!cur || cur.phase !== 'inspect') return Cards.labels([]);
  const p = cur.sw.poses[cur.anim.i];
  if (!p) return Cards.labels([]);
  const segs = partSegs(p);
  /* A folded mechanism puts several midpoints in nearly the same place, so a
     label sitting exactly on its part names nothing. Push each one outward
     from the middle of the machine - that fans them around the mechanism
     instead of stacking them - then break whatever still collides. */
  const js = LV.jointsOf(cur.L, p);
  let cx = 0, cy = 0;
  js.forEach((j) => { const w = Scene.worldToScreen(j); cx += w.x; cy += w.y; });
  cx /= js.length; cy /= js.length;

  const seen: Record<string, number> = {};
  const tags: Cards.Tag[] = [];
  segs.forEach((sg) => {
    if (seen[sg.key]) return;      /* one "Pin joint" is a lesson, four is clutter */
    seen[sg.key] = 1;
    const w = Scene.worldToScreen({ x: (sg.P.x + sg.Q.x) / 2, y: (sg.P.y + sg.Q.y) / 2 });
    const dx = w.x - cx, dy = w.y - cy;
    const d = Math.hypot(dx, dy) || 1;
    const push = 42;
    tags.push({ x: w.x + dx / d * push, y: w.y + dy / d * push,
                text: sg.name, lead: sg.key === cur!.L.concept });
  });
  tags.sort((a, b) => a.y - b.y);
  tags.forEach((t, i) => {
    for (let k = 0; k < i; k++)
      if (Math.abs(t.x - tags[k].x) < 84 && Math.abs(t.y - tags[k].y) < 24) {
        t.y = tags[k].y + 24;
        k = -1;                     /* the nudge can create a new collision */
      }
  });
  Cards.labels(tags);
}

/* ---------------- the mode machine ---------------- */
const MODE_TEXT: Record<Phase, string> = {
  build: 'Build — nothing is judged here. Scrub the crank, move things, then run it.',
  test: 'Testing — hands off. It has to hold for a whole cycle.',
  inspect: 'Inspect — this is the machine that worked, and why.',
};

function setPhase(ph: Phase): void {
  const c = cur!;
  c.phase = ph;
  c.anim.play = ph === 'test';
  $('modehint').innerHTML = '';
  const sp = document.createElement('span');
  sp.className = ph === 'test' ? 'testing' : ph === 'inspect' ? 'inspect' : '';
  sp.textContent = MODE_TEXT[ph];
  $('modehint').appendChild(sp);
  $('panel').classList.toggle('locked', ph !== 'build');
  L_setDisabled(ph !== 'build');
  /* Inspect is a place to look from, not a cell: the same button walks back
     to the bench with the machine intact, so the win can be taken apart. */
  const run = $('btnRun') as HTMLButtonElement;
  run.textContent = ph === 'test' ? 'Stop' : ph === 'inspect' ? 'Keep tinkering' : 'Run it';
  run.className = ph === 'build' ? 'go' : 'ghost';
  ($('crank') as HTMLInputElement).className = ph === 'test' ? 'hidden' : '';
  $('testbar').className = ph === 'test' ? 'testbar' : 'testbar hidden';
  ($('btnHint') as HTMLButtonElement).disabled = ph !== 'build' || !c.L.solution;
  Cards.hideTip();
  buildSkillBar();
  drawStatic();
  renderGoals();
  drawLabels();
}
function L_setDisabled(off: boolean): void {
  cur!.L.edit.forEach((e) => { if (e.input) e.input.disabled = off; });
}

/** Test mode: the level's power source drives it. Stage 2 replaces the
    constant-speed auto-crank here with real dynamics and a real power source. */
function runTest(): void {
  const c = cur!;
  if (c.phase === 'test') return stopTest('stopped');
  if (c.phase === 'inspect') return setPhase('build');
  if (c.L.scripted === 'chain') return runChain();
  /* only the part of the cycle reachable from where the machine is parked -
     a linkage with two assembly islands can never visit the other one */
  const w = LV.windowAt(c.sw, c.anim.i);
  if (!w.need) { flash('it will not assemble', '#c25a45'); return; }
  c.test = w;
  c.frames = 0;
  c.L.goals.forEach((g) => { if (g.gates) g.gates.forEach((z) => { z.hit = false; }); });
  setPhase('test');
}
function stopTest(why: string): void {
  cur!.test = null;
  setPhase('build');
  if (why) flash(why, '#8d7a58');
}

/** the rings light as the tool actually threads them, not when a slider moves */
function scoreLive(): void {
  const L = cur!.L, p = cur!.sw.poses[cur!.anim.i];
  if (!p) return;
  const T = LV.tool(L, p);
  L.goals.forEach((g) => {
    if (!g.gates) return;
    g.gates.forEach((z) => { if (!z.hit && G.dist(T, z) <= z.r) z.hit = true; });
  });
}

/* The window is over when the machine has been all the way round - or all the
   way there and back. Only then is the goal predicate asked, which is what
   stops a lucky instant from counting as a solution. */
/* Counted in frames, not seconds: the machine advances two samples a frame,
   so a cycle takes need/2 of them however long the browser takes to draw
   them. A wall clock would cut a run short the moment the tab went to the
   background, and judge a machine that had barely moved. */
function testDone(): boolean {
  return LV.windowFull(cur!.test!) || cur!.frames > cur!.test!.need + 200;
}
function judge(): void {
  const c = cur!;
  c.test = null;
  c.res = LV.evaluate(c.L, c.sw);
  c.judged = true;
  if (c.res.solved) return enterInspect();
  setPhase('build');
  const missed = c.res.goals.filter((g) => !g.ok).length;
  flash(missed === 1 ? 'one goal short' : missed + ' goals short', '#c25a45');
}

/* Freeze on the pose that made it work, name every part, and say why - with
   the numbers the player chose, not a generic congratulation. */
function enterInspect(): void {
  const c = cur!;
  c.judged = true;
  let at: number | null = null;
  c.L.goals.forEach((g) => { if (at === null && g.at !== null && g.at !== undefined) at = g.at; });
  if (at !== null && c.sw.poses[at]) c.anim.i = at;
  award();
  setPhase('inspect');
  drawDynamic();
  const d = HB.debrief(ctx());
  /* what the debrief just taught is now something you have met */
  d.book.forEach((k) => { S.book[k] = 1; });
  save(S);
  Cards.renderDebrief(d, starsNow(), openBook);
  drawLabels();
}

function ctx(): HB.Ctx {
  return { L: cur!.L, sw: cur!.sw, res: cur!.res, i: cur!.anim.i };
}
function openBook(focus?: string): void {
  Cards.setBookContext(S.book, cur ? ctx() : null);
  Cards.showBook(focus);
}

/* ---------------- animation ---------------- */
/* The loop runs whether or not the mechanism is moving - the rings bob and the
   fireflies drift either way, and a still diorama looks broken. */
let last = 0;
let fitTo = '';
function tick(): void {
  if (!cur) return;
  const t = performance.now();
  cur.t = t;
  /* pixi resizes itself a frame after the layout does, and the first fit runs
     before the canvas has a size at all - so watch the size rather than trying
     to order the events */
  const box = Scene.size();
  const tag = box.w + 'x' + box.h;
  if (tag !== fitTo) { fitTo = tag; fitView(); drawStatic(); drawLabels(); }
  if (cur.anim.play && t - last > 16) {
    last = t;
    const from = cur.anim.i;
    const st = LV.stepAlong(cur.cycle, cur.sw.full, from, cur.anim.dir, 2);
    cur.anim.i = st.i; cur.anim.dir = st.dir;
    if (cur.test) {
      cur.frames++;
      LV.observe(cur.test, cur.sw, from, cur.anim.i, cur.anim.dir);
      scoreLive();
      ($('testfill') as HTMLElement).style.width =
        Math.min(100, cur.test.count / cur.test.need * 100).toFixed(1) + '%';
      if (testDone()) judge();
    }
  }
  drawDynamic(t);
  if (cur.deadline && !cur.solved) {
    if (Date.now() > cur.deadline) { cur.deadline = null; failQuest(); }
    else renderMeta();
  }
}

/* ---------------- panel ---------------- */
function buildControls(): void {
  const box = $('controls'), L = cur!.L;
  box.innerHTML = '';
  if (L.scripted === 'chain') return buildChain(box);
  L.edit.forEach((e) => {
    const wrap = document.createElement('div'); wrap.className = 'ctl';
    const lab = document.createElement('label');
    const nm = document.createElement('span'); nm.className = 'nm';
    const chip = document.createElement('i'); chip.className = 'chip';
    chip.style.background = CHIP[e.key] || '#c0b49d';
    const txt = document.createElement('span'); txt.textContent = e.label;
    nm.appendChild(chip); nm.appendChild(txt);
    const val = document.createElement('b'); val.textContent = fmt(LV.getp(L, e.key), e.step);
    lab.appendChild(nm); lab.appendChild(val);
    const inp = document.createElement('input');
    inp.type = 'range';
    inp.min = String(e.min); inp.max = String(e.max); inp.step = String(e.step);
    inp.value = String(LV.getp(L, e.key));
    inp.addEventListener('input', () => {
      LV.setp(L, e.key, parseFloat(inp.value));
      val.textContent = fmt(parseFloat(inp.value), e.step);
      rebuild(false);
    });
    /* one drag = one edit, not one edit per pixel */
    inp.addEventListener('change', () => { cur!.edits++; renderMeta(); });
    wrap.appendChild(lab); wrap.appendChild(inp); box.appendChild(wrap);
    e.el = wrap; e.input = inp; e.readout = val;
  });
  $('grabhint').className = L.edit.length ? 'grabhint' : 'grabhint hidden';
}

/* Patterns you have built often enough to stamp down. Using one barely counts
   as practice, so the shortcut quietly erodes the skill that granted it -
   which is the honest behaviour, not a punishment. */
function buildSkillBar(): void {
  const bar = $('skillbar'), L = cur!.L;
  bar.innerHTML = '';
  const have = Skills.usable(L);
  if (!have.length || cur!.phase !== 'build') { bar.className = 'skillbar hidden'; return; }
  bar.className = 'skillbar';
  have.forEach((k) => {
    const d = Skills.DEFS[k];
    const b = document.createElement('button');
    b.className = 'skillbtn';
    const ic = icon(d.icon, 22); ic.setAttribute('class', 'skillicon');
    b.appendChild(ic);
    const sp = document.createElement('span');
    sp.innerHTML = 'Stamp down a <b>' + d.name + '</b>';
    const sm = document.createElement('small'); sm.textContent = d.blurb;
    sp.appendChild(sm);
    b.appendChild(sp);
    b.addEventListener('click', () => {
      if (!d.apply(L)) { flash('no room for it here', '#c25a45'); return; }
      cur!.usedSkill = true;
      cur!.edits++;
      L.edit.forEach((e) => {
        if (e.input) { e.input.value = String(LV.getp(L, e.key)); e.readout!.textContent = fmt(LV.getp(L, e.key), e.step); }
      });
      b.className = 'skillbtn spent';
      flash(d.name, '#b1811f');
      rebuild(false);
    });
    bar.appendChild(b);
  });
}

function buildChain(box: HTMLElement): void {
  const strip = document.createElement('div');
  strip.className = 'meta'; strip.id = 'chainHist';
  const run = document.createElement('button');
  run.className = 'go'; run.textContent = 'RUN';
  run.addEventListener('click', runChain);
  const close = document.createElement('button');
  close.textContent = '⛓ CLOSE THE LOOP'; close.className = 'ghost hidden';
  close.addEventListener('click', () => {
    const L = cur!.L;
    L.kind = 'fourbar'; L.mech = L.closed!.mech; L.cp = L.closed!.cp; L.scripted = null;
    cur!.chain.closed = true; cur!.chain.hist = []; cur!.chain.trails = [];
    $('chainHist').textContent = '';
    close.classList.add('hidden');
    flash('one path', '#5f9e4a');
    rebuild(true);
  });
  box.appendChild(run); box.appendChild(close); box.appendChild(strip);
  cur!.chain.btnClose = close;
}
function runChain(): void {
  const L = cur!.L, c = cur!.chain;
  if (!c.closed) L.mech.sag = Math.PI / 3 + (Math.random() - 0.5) * 3.6;
  rebuild(false);
  /* leave every run's path on screen: a spray of different arcs, then one
     path once the loop is closed. That contrast is the lesson. */
  const pts: G.Vec[] = [];
  for (let i = 0; i < cur!.sw.n; i += 4) {
    const p = cur!.sw.poses[i];
    if (p) pts.push(LV.tool(L, p));
  }
  c.trails.push(pts);
  if (c.trails.length > 6) c.trails.shift();
  const hit = cur!.res.goals[0].ok;
  c.hist.push(hit);
  $('chainHist').textContent = c.hist.map((h) => (h ? '✓' : '✗')).join(' ');
  if (!c.closed && c.hist.length >= 2) c.btnClose!.classList.remove('hidden');
  const need = c.closed ? 2 : 3;
  let run = 0;
  for (let i = c.hist.length - 1; i >= 0 && c.hist[i]; i--) run++;
  drawStatic();
  /* The loose chain is its own Test mode: every RUN is an explicit commit and
     the goal is judged on the run, never on the sag slider. */
  if (run >= need) { S.mastery.chain = 2; enterInspect(); }
}

function renderGoals(): void {
  const ul = $('goals');
  ul.innerHTML = '';
  /* In Build these are the brief, not a scoreboard. Ticking them off live is
     exactly the thing that turned v1 into slider-mashing. */
  const judged = cur!.judged;
  cur!.res.goals.forEach((g) => {
    const li = document.createElement('li');
    const ok = judged && g.ok;
    if (ok) li.className = 'ok';
    const m = document.createElement('span'); m.className = 'mark'; m.textContent = ok ? '✓' : '○';
    const t = document.createElement('span'); t.textContent = g.label;
    li.appendChild(m); li.appendChild(t); ul.appendChild(li);
  });
}

function renderMath(): void {
  const L = cur!.L, st = cur!.res.stats, p = cur!.sw.poses[cur!.anim.i], m = L.mech;
  const out: string[] = [];
  function row(k: string, v: string | number, cls?: string, expr?: string): void {
    out.push('<div class="r ' + (cls || '') + '"><span>' + k +
      (expr ? ' <span class="expr">' + expr + '</span>' : '') + '</span><b>' + v + '</b></div>');
  }
  const want: Record<string, LV.Goal> = {};
  L.goals.forEach((g) => { want[g.t] = g; });

  /* With the path hidden there has to be something to steer by, or the quest
     is a lockout rather than a challenge: how far the worst ring still is. */
  if (cur!.quest && cur!.quest.mod === 'blind' && want.gates) {
    let worst = 0, worstR = 0;
    want.gates.gates!.forEach((z) => {
      let lo = 1e9;
      for (let i = 0; i < cur!.sw.n; i++) {
        const q = cur!.sw.poses[i];
        if (q) lo = Math.min(lo, G.dist(LV.tool(L, q), z));
      }
      if (lo - z.r > worst - worstR) { worst = lo; worstR = z.r; }
    });
    row('furthest ring', worst.toFixed(2), worst <= worstR ? 'good' : 'warn', 'reach ≤ ' + worstR.toFixed(2));
  }

  L.math.forEach((k) => {
    if (k === 'dof') {
      const links = L.kind === 'chain' ? 3 : 4, joints = L.kind === 'chain' ? 2 : 4;
      row('mobility', 3 * (links - 1) - 2 * joints, links === 3 ? 'warn' : 'good', '3(n−1)−2j');
    }
    if (k === 'lengths') {
      if (L.kind === 'fourbar')
        row('a b c d', m.a.toFixed(1) + ' ' + m.b!.toFixed(1) + ' ' + m.c!.toFixed(1) + ' ' + G.dist(m.A, m.D!).toFixed(1));
      else if (L.kind === 'slider') row('crank / rod', m.a.toFixed(1) + ' / ' + m.b!.toFixed(1));
      else row('link', m.a.toFixed(1) + (m.b ? ' / ' + m.b.toFixed(1) : ''));
    }
    if (k === 'grashof' && st.grashof) {
      const gr = st.grashof;
      row('s + l', gr.sum.toFixed(1), '', 'shortest+longest');
      row('p + q', gr.other.toFixed(1), '', 'the other two');
      row(gr.grashof ? 's+l < p+q' : 's+l ≥ p+q', gr.type, gr.grashof ? 'good' : 'warn');
      row('shortest is', gr.shortest, gr.shortest === 'crank' || gr.shortest === 'ground' ? 'good' : 'warn',
        'crank or ground ⇒ it spins');
      row('driven crank', cur!.sw.full ? 'full turn' : 'rocks', cur!.sw.full ? 'good' : 'warn');
    }
    if (k === 'tilt' && st.tilt !== null) {
      const tol = want.level ? want.level.tol! : 1e9;
      row('worst tilt', st.tilt.toFixed(1) + '°', st.tilt <= tol ? 'good' : 'warn',
        tol < 1e9 ? '≤' + tol.toFixed(1) + '°' : '');
      /* only worth showing where the player can actually reach a
         parallelogram - otherwise it points at a solution that is not on
         offer */
      const keys = L.edit.map((x) => x.key);
      if (L.kind === 'fourbar' && keys.indexOf('b') >= 0 && keys.indexOf('c') >= 0)
        row('|a−c| |b−d|', Math.abs(m.a - m.c!).toFixed(1) + '  ' + Math.abs(m.b! - G.dist(m.A, m.D!)).toFixed(1),
          '', 'both 0 = parallel');
      if (L.wrist && p) {
        row('coupler ∠', (G.couplerAngle(p) * R2D).toFixed(0) + '°');
        row('hand ∠', (G.wrap(LV.platformAngle(L, p)) * R2D).toFixed(0) + '°', '', 'k·coupler + offset');
      }
    }
    if (k === 'trans' && st.minTrans !== null) {
      const need = want.trans ? want.trans.min! : 0;
      if (p) row('μ now', (G.transmission(p as any) * R2D).toFixed(0) + '°', '', 'at coupler-rocker');
      row('μ worst', st.minTrans.toFixed(0) + '°', st.minTrans >= need ? 'good' : 'warn',
        need ? '≥' + need + '°' : '');
    }
    if (k === 'ma') {
      const a = G.advantageAt(cur!.sw, cur!.anim.i);
      row('advantage', a === null ? '—' : (isFinite(a) ? (a > 99 ? '99+' : a.toFixed(1)) : '∞'),
        a !== null && a > 8 ? 'good' : '', 'Tₒᵤₜ/Tᵢₙ');
    }
    if (k === 'toggle' && st.toggle !== null) {
      if (p) row('dead-point', (G.toggleDeviation(p as any) * R2D).toFixed(1) + '°', '', 'crank‖coupler');
      const tol2 = want.hold ? want.hold.tol! : 0;
      row('closest', st.toggle.toFixed(1) + '°', st.toggle <= tol2 ? 'good' : 'warn', '≤' + tol2 + '°');
    }
    if (k === 'stroke' && st.stroke !== null) {
      const w = want.stroke;
      row('stroke', st.stroke.toFixed(2), w && st.stroke >= w.min! && st.stroke <= w.max! ? 'good' : 'warn',
        w ? w.min + '–' + w.max : '');
      row('2 × crank', (2 * m.a).toFixed(2), '', 'in-line ideal');
      row('offset', Math.abs(m.A.y - m.e!).toFixed(2), Math.abs(m.A.y - m.e!) < 0.05 ? 'good' : '',
        '0 ⇒ stroke = 2a');
    }
  });
  $('math').innerHTML = out.join('');
}

function renderMeta(): void {
  const b = cur!.L.budget, s = starsNow();
  const t = cur!.deadline ? ' · ⏱ ' + Math.max(0, Math.ceil((cur!.deadline - Date.now()) / 1000)) + 's' : '';
  $('meta').innerHTML = '<span>' + cur!.edits + '/' + b + ' edits' + t + '</span><span>' +
    '★'.repeat(s) + '☆'.repeat(3 - s) + '</span>';
}
function starsNow(): number {
  const b = cur!.L.budget;
  if (cur!.edits <= Math.ceil(b / 2) && !Object.keys(cur!.hints).length) return 3;
  if (cur!.edits <= b) return 2;
  return 1;
}

function renderHUD(): void {
  const l = levelOf(S.xp), lo = xpFor(l), hi = xpFor(l + 1);
  $('plevel').textContent = String(l);
  ($('xpfill') as HTMLElement).style.width = Math.round((S.xp - lo) / (hi - lo) * 100) + '%';
  $('streak').textContent = String(S.streak);
  $('streakBox').title = 'streak ' + S.streak + ' · best ' + S.best + ' · ' + S.quests + ' side quests · ' + S.xp + ' XP';
  const bs = $('badges');
  clear(bs);
  const u = unlocked();
  LV.CONCEPTS.forEach((c) => {
    const b = document.createElement('div');
    const mst = S.mastery[c.key] || 0;
    b.className = 'badge' + (u.indexOf(c.key) >= 0 ? ' on' : '') + (mst >= 3 ? ' mastered' : '') +
      (cur && cur.L.concept === c.key ? ' cur' : '');
    b.appendChild(icon(c.key, 17));
    b.title = c.name + (u.indexOf(c.key) < 0 ? ' — locked' : ' — ' + c.teaches + ' · mastery ' + mst);
    bs.appendChild(b);
  });
  const L = cur!.L, ci = LV.conceptAt(L.concept)!;
  const where = cur!.theme ? cur!.theme.name : '';
  const step = cur!.theme ? ' ' + Math.min(Themes.stages(cur!.theme), (S.tp[cur!.theme.key] || 0) + 1) +
    '/' + Themes.stages(cur!.theme) : '';
  $('tag').textContent = (cur!.mode === 'practice' ? 'PRACTICE · ' + ci.name
    : cur!.quest ? 'SIDE QUEST · ' + ci.name
    : where + step + ' · ' + ci.name) + ' · D' + L.difficulty;
  $('title').textContent = L.title;
  $('words').textContent = L.words;
}

/* ---------------- solving ---------------- */
function flash(text: string, col?: string): void {
  const f = $('flash');
  f.textContent = text; f.style.color = col || 'var(--ok)';
  f.classList.add('show');
  setTimeout(() => f.classList.remove('show'), 900);
}
function confetti(): void {
  const w = $('stagewrap'), cols = ['#f6e2a0', '#f2c4d0', '#ffd77a', '#dcd0ee', '#b6d089'];
  for (let i = 0; i < 34; i++) {
    const d = document.createElement('i');
    d.className = 'petal';
    d.style.left = (12 + Math.random() * 76) + '%';
    d.style.top = (6 + Math.random() * 26) + '%';
    const s = 7 + Math.random() * 7;
    d.style.width = s + 'px'; d.style.height = (s * 1.4) + 'px';
    d.style.background = cols[i % cols.length];
    d.style.setProperty('--dx', ((Math.random() - 0.5) * 220).toFixed(0) + 'px');
    d.style.animationDelay = (Math.random() * 0.35) + 's';
    w.appendChild(d);
    setTimeout(() => d.remove(), 2200);
  }
}

function award(): void {
  if (cur!.solved) return;
  cur!.solved = true;
  cur!.deadline = null;
  const L = cur!.L, stars = starsNow(), before = levelOf(S.xp);
  if (cur!.banked) {
    confetti();
    flash('★'.repeat(stars) + '☆'.repeat(3 - stars), '#5f9e4a');
    const b = $('btnNext');
    b.className = 'go';
    b.textContent = nextLabel();
    return;
  }
  const gain = Math.round((10 + L.difficulty * 6) * stars *
    (cur!.mode === 'practice' ? 0.4 : 1) * (cur!.quest ? 1.6 : 1) *
    (1 + Math.min(S.streak, 8) * 0.08));
  S.xp += gain;
  S.stars[L.concept] = Math.max(S.stars[L.concept] || 0, stars);
  const pb = S.pb[L.concept];
  if (pb === undefined || cur!.edits < pb) S.pb[L.concept] = cur!.edits;

  const sk = Skills.record(L.concept, stars, cur!.usedSkill);

  if (cur!.mode === 'campaign') {
    S.seen[L.concept] = S.stage;
    S.stage++;
    S.streak++;
    S.best = Math.max(S.best, S.streak);
    const m = S.mastery[L.concept] || 0;
    S.mastery[L.concept] = Math.min(9, Math.max(m, stars >= 2 ? L.difficulty : L.difficulty - 1));
    const th = cur!.theme;
    if (th) {
      S.tp[th.key] = Math.min(Themes.stages(th), (S.tp[th.key] || 0) + 1);
      if (S.tp[th.key] >= Themes.stages(th)) S.done[th.key] = 1;
    }
  } else if (cur!.quest) {
    S.quests++;
    S.mastery[L.concept] = Math.min(9, Math.max(S.mastery[L.concept] || 0, L.difficulty - 1));
  }
  save(S);
  renderHUD();
  renderMeta();
  confetti();
  flash('★'.repeat(stars) + '  +' + gain, '#5f9e4a');
  const queue: [string, string][] = [];
  if (levelOf(S.xp) > before) queue.push(['LEVEL ' + levelOf(S.xp), '#c4705c']);
  if (sk && sk.gained && Skills.DEFS[L.concept]) queue.push([Skills.DEFS[L.concept].name + ' learned', '#b1811f']);
  queue.forEach((q, i) => setTimeout(() => flash(q[0], q[1]), 1050 + i * 1100));
  const nx = $('btnNext');
  nx.className = 'go';
  nx.textContent = nextLabel();
}

function failQuest(): void {
  flash('TIME', '#c25a45');
  $('btnNext').className = 'go';
  $('btnNext').textContent = 'Back to the story';
}

/* ---------------- side quests ---------------- */
const MODS: Quest[] = [
  { mod: 'blind', text: 'path hidden — steer by the numbers' },
  { mod: 'frugal', text: 'half the edits' },
  { mod: 'sprint', text: '75 seconds' },
];
function nextLabel(): string {
  if (cur!.quest) return 'Back to the story';
  if (cur!.mode === 'practice') return 'Another';
  const th = cur!.theme;
  if (th && (S.tp[th.key] || 0) >= Themes.stages(th)) return 'Back to the map';
  return 'Next';
}
function advance(): void {
  if (cur!.mode === 'practice') { const L = cur!.L; return startLevel(L.concept, L.difficulty, { mode: 'practice' }); }
  if (cur!.quest) return showMap();
  campaign();
}
/* Finish a place and you go back to the valley to choose the next one. */
function campaign(): void {
  const nx = nextInTheme();
  if (!nx) return showMap();
  startLevel(nx.key, nx.d, { theme: nx.theme.key, seen: nx.seen });
}
function showMap(): void {
  GameMap.show(S, (key) => {
    if (key.indexOf('quest:') === 0) {
      const th = Themes.byKey(key.slice(6));
      if (!th || !S.done[th.key]) return;
      GameMap.hide();
      let c = th.concepts[(Math.random() * th.concepts.length) | 0];
      if (c === 'chain') c = th.concepts[0];
      const m = MODS[(Math.random() * MODS.length) | 0];
      return startLevel(c, Math.min(9, (S.mastery[c] || 1) + 2), { quest: m, theme: th.key });
    }
    if (!themeOpen(key)) return;
    GameMap.hide();
    S.theme = key;
    if ((S.tp[key] || 0) >= Themes.stages(Themes.byKey(key)!)) S.tp[key] = 0;
    save(S);
    campaign();
  });
  const open = Themes.LIST.filter((x) => !S.done[x.key] && Themes.isOpen(x, S.done)).length;
  $('mapnote').textContent = open > 1
    ? open + ' places are open to you. Pick one — the others will wait.'
    : 'Places fade in as you get close to them.';
}

/* ---------------- wiring ---------------- */
function wire(): void {
  $('btnRun').addEventListener('click', runTest);
  $('crank').addEventListener('input', function (this: HTMLInputElement) {
    if (cur!.phase !== 'build') return;
    scrubTo(parseInt(this.value, 10) / N * TAU);
    drawDynamic();
  });
  $('btnBook').addEventListener('click', () => openBook());
  $('bookClose').addEventListener('click', Cards.hideBook);
  $('btnNext').addEventListener('click', advance);
  $('btnReplay').addEventListener('click', replay);
  $('btnMap').addEventListener('click', showMap);
  $('mapClose').addEventListener('click', () => {
    GameMap.hide();
    if (!cur) campaign();
  });
  $('btnSkip').addEventListener('click', () => {
    if (cur!.mode === 'campaign' && !cur!.solved) { S.streak = 0; S.stage++; save(S); }
    advance();
  });
  $('btnHint').addEventListener('click', () => {
    const L = cur!.L;
    if (!L.solution) return;
    const cands = L.edit.filter((e) =>
      !cur!.hints[e.key] && Math.abs(LV.getp(L, e.key) - L.solution![e.key]) > e.step);
    if (!cands.length) return;
    cands.sort((a, b) =>
      Math.abs(LV.getp(L, b.key) - L.solution![b.key]) / (b.max - b.min) -
      Math.abs(LV.getp(L, a.key) - L.solution![a.key]) / (a.max - a.min));
    const e = cands[0];
    cur!.hints[e.key] = 1;
    e.el!.classList.add('hinted');
    const t = document.createElement('div');
    t.className = 'tick';
    t.textContent = '→ ' + fmt(L.solution[e.key], e.step) + ' works';
    e.el!.appendChild(t);
    renderMeta();
  });
  $('predict').querySelectorAll('button').forEach((b) => {
    b.addEventListener('click', () => {
      if ($('predict').classList.contains('hidden')) return;
      const right = (b.dataset.a === '1') === cur!.sw.full;
      $('predict').className = 'predict hidden';
      if (right) { S.xp += 10; save(S); renderHUD(); flash('CALLED IT  +10', '#8a6bb0'); }
      else flash('LOOK AGAIN', '#c25a45');
    });
  });
  $('btnReset').addEventListener('click', () => {
    if (!confirm('Wipe all progress?')) return;
    wipe();
    S = load();
    campaign();
  });
  document.addEventListener('keydown', (e) => {
    if (!cur || (e.target as HTMLElement).tagName === 'INPUT') return;
    if (e.code === 'Escape' && Cards.bookOpen()) { Cards.hideBook(); return; }
    if (Cards.bookOpen() || Cards.introOpen()) return;
    if (e.code === 'Space') { e.preventDefault(); runTest(); }
    if (cur.phase === 'build' && (e.code === 'ArrowRight' || e.code === 'ArrowLeft')) {
      scrubTo((cur.anim.i + (e.code === 'ArrowRight' ? 4 : N - 4)) % N / N * TAU);
      drawDynamic();
    }
    if (e.code === 'Enter' && cur.phase === 'inspect') advance();
  });
  /* practice picker */
  let pickKey: string | null = null;
  $('btnPractice').addEventListener('click', () => {
    const list = $('pickList');
    list.innerHTML = '';
    pickKey = null;
    const u = unlocked();
    LV.CONCEPTS.forEach((c) => {
      const b = document.createElement('button');
      b.className = 'pk';
      b.innerHTML = c.icon + ' ' + c.name + '<small>' + c.teaches + '</small>';
      b.disabled = u.indexOf(c.key) < 0 || c.key === 'chain';
      b.addEventListener('click', () => {
        pickKey = c.key;
        Array.prototype.forEach.call(list.children, (x: Element) => x.classList.remove('sel'));
        b.classList.add('sel');
      });
      if (!b.disabled && !pickKey) { pickKey = c.key; b.classList.add('sel'); }
      list.appendChild(b);
    });
    $('picker').classList.remove('hidden');
  });
  $('pickDiff').addEventListener('input', function (this: HTMLInputElement) { $('pickDiffV').textContent = this.value; });
  $('pickGo').addEventListener('click', () => {
    $('picker').classList.add('hidden');
    startLevel(pickKey!, parseInt(($('pickDiff') as HTMLInputElement).value, 10), { mode: 'practice' });
  });
  $('pickClose').addEventListener('click', () => {
    $('picker').classList.add('hidden');
    if (cur!.mode !== 'campaign') campaign();
  });
}

/* ---------------- boot ---------------- */
export async function boot(): Promise<void> {
  await Scene.init($('stage'));
  S = load();
  wire();
  wireDragging();
  campaign();
  Scene.stage().ticker.add(tick);
}
