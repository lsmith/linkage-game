/* map.ts — the valley you are working your way along.

   Fog of war has three states, not two. A place you can go to is drawn in full
   colour with its name. One step beyond that is a shape on the horizon: you
   can see there is something there, not what. Two steps is a rumour. Anything
   further is not on the map at all.

   Still DOM SVG, and still deliberately plain: Stage 5 replaces it with a
   painted terrain map where the geography is mechanically meaningful. */

import { el, clear, icon } from './icons';
import * as Themes from '../themes';
import type { Theme } from '../themes';
import * as Skills from '../skills';
import { mkrng } from '../levels';
import type { Save } from '../state';

type Pick = (key: string) => void;
const VW = 1460, VH = 860;

function n2(v: number): number { return Math.round(v * 100) / 100; }
function ctrl(a: [number, number], b: [number, number], bend: number): [number, number] {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
  return [mx - dy / len * bend, my + dx / len * bend];
}

/* ---------- terrain ---------- */
function terrain(layer: Element, seed: number): void {
  const rng = mkrng(seed >>> 0);
  let i: number;
  el('rect', { x: -300, y: -240, width: VW + 600, height: VH + 480, fill: '#e9dcbc' }, layer);
  /* soft land masses under the path, painterly rather than mapped */
  const greens = ['#cfd9a8', '#c2cf99', '#b6c78d', '#d8e0b4'];
  for (i = 0; i < 16; i++) {
    const cx = rng() * VW, cy = 120 + rng() * (VH - 200);
    const rx = 110 + rng() * 210, ry = 60 + rng() * 110;
    el('ellipse', { cx: n2(cx), cy: n2(cy), rx: n2(rx), ry: n2(ry),
      fill: greens[(rng() * greens.length) | 0], opacity: 0.55 }, layer);
  }
  /* a river, because a valley needs one */
  let d = 'M-40 ' + (VH * 0.82);
  for (i = 0; i < 7; i++)
    d += ' Q' + (i * 190 + 60) + ' ' + (VH * (0.7 + Math.sin(i * 1.7) * 0.16)) +
         ' ' + (i * 190 + 190) + ' ' + (VH * 0.79);
  el('path', { d, fill: 'none', stroke: '#a8c8d4', 'stroke-width': 26,
    'stroke-linecap': 'round', opacity: 0.7 }, layer);
  el('path', { d, fill: 'none', stroke: '#c2dde6', 'stroke-width': 14,
    'stroke-linecap': 'round', opacity: 0.8 }, layer);
  /* trees */
  const keepOut = Themes.LIST.map((t) => t.at);
  for (i = 0; i < 70; i++) {
    const tx = rng() * VW, ty = 60 + rng() * (VH - 120), s = 0.7 + rng() * 0.8;
    let near = false;
    for (let q = 0; q < keepOut.length; q++)
      if (Math.abs(tx - keepOut[q][0]) < 108 && Math.abs(ty - keepOut[q][1]) < 96) { near = true; break; }
    if (near) continue;
    el('ellipse', { cx: n2(tx + 2), cy: n2(ty + 3), rx: n2(11 * s), ry: n2(4 * s),
      fill: '#9a8a63', opacity: 0.3 }, layer);
    el('path', { d: 'M' + n2(tx) + ' ' + n2(ty) + ' l0 ' + n2(-9 * s), stroke: '#8d6b46',
      'stroke-width': n2(3 * s), 'stroke-linecap': 'round' }, layer);
    el('circle', { cx: n2(tx), cy: n2(ty - 15 * s), r: n2(10 * s),
      fill: rng() > 0.5 ? '#8fae66' : '#7d9c58', opacity: 0.95 }, layer);
  }
}

/* ---------- one place on the map ---------- */
function node(layer: Element, t: Theme, state: Save, onPick: Pick): void {
  const done = state.done || {}, prog = (state.tp || {})[t.key] || 0;
  const total = Themes.stages(t);
  const complete = !!done[t.key];
  const dist = Themes.distance(t, done);
  if (!complete && dist > 2) return;
  const vis = complete ? 1 : dist === 0 ? 1 : dist === 1 ? 0.5 : 0.2;
  const reachable = complete || dist === 0;
  const x = t.at[0], y = t.at[1], R = 50;

  const g = el('g', { opacity: vis, class: reachable ? 'mapnode live' : 'mapnode' }, layer);
  el('ellipse', { cx: x + 3, cy: y + R * 0.86, rx: R * 0.9, ry: R * 0.26,
    fill: '#7d6a45', opacity: 0.28 }, g);
  el('circle', { cx: x, cy: y, r: R + 7, fill: '#fdf6e4', opacity: reachable ? 0.9 : 0.45 }, g);
  el('circle', { cx: x, cy: y, r: R, fill: '#f4e5c4', stroke: complete ? '#7aa25a' : '#c2ab7c',
    'stroke-width': 3 }, g);

  if (!reachable) {
    /* a shape on the horizon: something is there, but not what */
    el('circle', { cx: x, cy: y, r: R * 0.42, fill: '#b8a77f' }, g);
    el('text', { x, y: y + 9, 'text-anchor': 'middle', class: 'mapq' }, g).textContent = '?';
    return;
  }

  const ic = icon(t.concepts[0], R * 1.05);
  ic.setAttribute('x', String(x - R * 0.525));
  ic.setAttribute('y', String(y - R * 0.62));
  ic.setAttribute('class', 'mapicon');
  g.appendChild(ic);

  /* one bead per challenge in the place */
  for (let i = 0; i < total; i++) {
    const a = -Math.PI / 2 + (i - (total - 1) / 2) * 0.42;
    el('circle', { cx: n2(x + Math.cos(a) * (R + 15)), cy: n2(y + Math.sin(a) * (R + 15)),
      r: 5.6, fill: i < prog ? '#e0a63c' : '#e6d8b8', stroke: '#c2ab7c', 'stroke-width': 1.2 }, g);
  }
  if (complete)
    el('path', { d: 'M' + (x + R * 0.5) + ' ' + (y + R * 0.62) + ' l7 7 l13 -15',
      fill: 'none', stroke: '#4f8a35', 'stroke-width': 5, 'stroke-linecap': 'round',
      'stroke-linejoin': 'round' }, g);

  const above = y < VH * 0.45;
  const ly = above ? y - R - 40 : y + R + 38;
  el('text', { x, y: ly, 'text-anchor': 'middle', class: 'maplabel' }, g).textContent = t.name;
  el('text', { x, y: ly + (above ? 22 : 24), 'text-anchor': 'middle', class: 'mapsub' }, g)
    .textContent = t.where;

  const hit = el('circle', { cx: x, cy: y, r: R + 10, fill: 'transparent', class: 'maphit' }, g);
  hit.addEventListener('click', () => onPick(t.key));

  /* A place you have finished keeps a small challenge hanging off it - the
     detour you take when you want to prove something rather than learn it. */
  if (complete) sideQuest(layer, t, x + R + 34, y - R - 6, onPick);
}

function sideQuest(layer: Element, t: Theme, x: number, y: number, onPick: Pick): void {
  const g = el('g', { class: 'mapnode live quest' }, layer);
  el('ellipse', { cx: x + 2, cy: y + 19, rx: 20, ry: 6, fill: '#7d6a45', opacity: 0.22 }, g);
  el('circle', { cx: x, cy: y, r: 21, fill: '#f6e3bd', stroke: '#d3a441', 'stroke-width': 2.6 }, g);
  el('path', { d: 'M' + x + ' ' + (y - 11) + ' l3.2 6.8 l7.4 0.9 l-5.4 5.1 l1.4 7.3 l-6.6 -3.6 l-6.6 3.6 ' +
    'l1.4 -7.3 l-5.4 -5.1 l7.4 -0.9 Z', fill: '#e0a63c' }, g);
  const hit = el('circle', { cx: x, cy: y, r: 26, fill: 'transparent', class: 'maphit' }, g);
  hit.addEventListener('click', () => onPick('quest:' + t.key));
  el('text', { x, y: y - 30, 'text-anchor': 'middle', class: 'mapquest' }, g).textContent = 'side quest';
}

function link(layer: Element, a: Theme, b: Theme, state: Save): void {
  const done = state.done || {};
  const da = Themes.distance(a, done), db = Themes.distance(b, done);
  const va = done[a.key] ? 1 : da === 0 ? 1 : da === 1 ? 0.5 : da === 2 ? 0.2 : 0;
  const vb = done[b.key] ? 1 : db === 0 ? 1 : db === 1 ? 0.5 : db === 2 ? 0.2 : 0;
  const v = Math.min(va, vb);
  if (v <= 0) return;
  const c = ctrl(a.at, b.at, 46);
  const d = 'M' + a.at[0] + ' ' + a.at[1] + ' Q' + n2(c[0]) + ' ' + n2(c[1]) + ' ' + b.at[0] + ' ' + b.at[1];
  el('path', { d, fill: 'none', stroke: '#b39a6b', 'stroke-width': 7,
    'stroke-linecap': 'round', 'stroke-dasharray': '2 17', opacity: v * 0.95 }, layer);
}

/* ---------- the shelf of things you can still do ---------- */
export function shelf(host: HTMLElement): void {
  host.innerHTML = '';
  let any = false;
  Object.keys(Skills.DEFS).forEach((k) => {
    if (!Skills.known(k)) return;
    any = true;
    const d = Skills.DEFS[k], s = Skills.strength(k), on = s >= Skills.ACTIVE;
    const c = document.createElement('div');
    c.className = 'skill' + (on ? ' on' : s >= Skills.RUSTY ? ' rusty' : ' lost');
    const ic = icon(d.icon, 22);
    ic.setAttribute('class', 'skillicon');
    c.appendChild(ic);
    const body = document.createElement('div');
    body.className = 'skillbody';
    const nm = document.createElement('b'); nm.textContent = d.name;
    const bar = document.createElement('div'); bar.className = 'sbar';
    const fill = document.createElement('i'); fill.style.width = Math.round(s) + '%';
    bar.appendChild(fill);
    const days = Math.round(Skills.halfLife(k));
    const note = document.createElement('small');
    note.textContent = on ? (Skills.halfLife(k) < 1 ? 'fading today'
        : 'holds ' + days + ' more day' + (days === 1 ? '' : 's'))
      : s >= Skills.RUSTY ? 'rusty — build it by hand' : 'forgotten — build it by hand';
    body.appendChild(nm); body.appendChild(bar); body.appendChild(note);
    c.appendChild(body);
    c.title = d.blurb;
    host.appendChild(c);
  });
  if (!any) {
    const p = document.createElement('p');
    p.className = 'shelfempty';
    p.textContent = 'Build the same pattern a few times and it lands here, ready to stamp down.';
    host.appendChild(p);
  }
}

/* ---------- show ---------- */
export function show(state: Save, onPick: Pick): void {
  const svg = document.getElementById('mapsvg')!;
  clear(svg);
  const land = el('g', {}, svg), paths = el('g', {}, svg), nodes = el('g', {}, svg);
  terrain(land, 20260829);
  Themes.LIST.forEach((t) => {
    t.from.forEach((f) => { const from = Themes.byKey(f); if (from) link(paths, from, t, state); });
  });
  Themes.LIST.forEach((t) => node(nodes, t, state, onPick));
  /* Frame what is actually revealed. Early on that is three places in a
     corner; by the end it is the whole valley. */
  const xs: number[] = [], ys: number[] = [], done = state.done || {};
  Themes.LIST.forEach((th) => {
    const d = Themes.distance(th, done);
    if (!done[th.key] && d > 2) return;
    xs.push(th.at[0]); ys.push(th.at[1]);
  });
  if (xs.length) {
    const padX = 190, padY = 150;
    const x0 = Math.min(...xs) - padX, x1 = Math.max(...xs) + padX;
    const y0 = Math.min(...ys) - padY, y1 = Math.max(...ys) + padY;
    let w = Math.max(x1 - x0, 720), h = Math.max(y1 - y0, 460);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    if (w / h < 1400 / 800) w = h * (1400 / 800); else h = w * (800 / 1400);
    svg.setAttribute('viewBox', n2(cx - w / 2) + ' ' + n2(cy - h / 2) + ' ' + n2(w) + ' ' + n2(h));
  }
  shelf(document.getElementById('skillshelf') as HTMLElement);
  document.getElementById('mapscreen')!.classList.remove('hidden');
}
export function hide(): void { document.getElementById('mapscreen')!.classList.add('hidden'); }
