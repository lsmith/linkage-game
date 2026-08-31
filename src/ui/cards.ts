/* cards.ts - the DOM for Stage 1's words: introduction cards, the debrief,
   the Machinist's Handbook, and the hover/label overlay on the diorama.

   Content lives in `src/handbook.ts`. This file only puts it on screen. */

import { icon, clear } from './icons';
import * as HB from '../handbook';
import type { Part, Ctx } from '../handbook';

const $ = (i: string) => document.getElementById(i)!;

/* ---------------- introduction cards ----------------
   One card, once, the first time a part type appears. Five seconds of reading
   is the whole budget: a name, a sentence, and the thing highlighted on the
   bench behind it. */

let introQueue: Part[] = [];
let introDone: (() => void) | null = null;

export function showIntros(parts: Part[], done: () => void): void {
  introQueue = parts.slice();
  introDone = done;
  nextIntro();
}
export function introOpen(): boolean { return introQueue.length > 0; }

function nextIntro(): void {
  const host = $('intro');
  const p = introQueue[0];
  if (!p) {
    host.className = 'introwrap hidden';
    const d = introDone; introDone = null;
    if (d) d();
    return;
  }
  host.className = 'introwrap';
  host.innerHTML = '';
  const card = document.createElement('div');
  card.className = 'introcard';
  const kicker = document.createElement('div');
  kicker.className = 'introkick';
  kicker.textContent = 'a part you have not met';
  const h = document.createElement('h2');
  h.textContent = p.name.toUpperCase();
  const body = document.createElement('p');
  body.textContent = p.intro;
  const row = document.createElement('div');
  row.className = 'row';
  const ok = document.createElement('button');
  ok.className = 'go';
  ok.textContent = introQueue.length > 1 ? 'Next (' + (introQueue.length - 1) + ' more)' : 'Got it';
  ok.addEventListener('click', () => { introQueue.shift(); nextIntro(); });
  row.appendChild(ok);
  card.appendChild(kicker); card.appendChild(h); card.appendChild(body); card.appendChild(row);
  host.appendChild(card);
  ok.focus();
}

/* ---------------- the debrief ----------------
   Rendered into the side panel, not over the stage: the whole point is that
   the player reads the sentence while looking at the labelled machine that
   the sentence is about. */

export function renderDebrief(d: HB.Debrief, stars: number, onBook: (k: string) => void): void {
  const host = $('debrief');
  host.className = 'card debrief';
  host.innerHTML = '';
  const st = document.createElement('div');
  st.className = 'dstars';
  st.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  const h = document.createElement('h2');
  h.textContent = d.head;
  host.appendChild(st); host.appendChild(h);
  d.lines.forEach((t) => {
    const p = document.createElement('p');
    p.textContent = t;
    host.appendChild(p);
  });
  if (d.book.length) {
    const row = document.createElement('div');
    row.className = 'dbook';
    d.book.forEach((k) => {
      const e = HB.entry(k);
      if (!e) return;
      const b = document.createElement('button');
      b.className = 'bookchip';
      b.appendChild(icon(e.icon, 15));
      const s = document.createElement('span');
      s.textContent = e.title;
      b.appendChild(s);
      b.addEventListener('click', () => onBook(k));
      row.appendChild(b);
    });
    host.appendChild(row);
  }
}
export function clearDebrief(): void {
  const host = $('debrief');
  host.className = 'card debrief hidden';
  host.innerHTML = '';
}

/* ---------------- the Machinist's Handbook ---------------- */

let bookCtx: Ctx | null = null;
let bookSeen: Record<string, number> = {};
let bookSel = '';

export function setBookContext(seen: Record<string, number>, ctx: Ctx | null): void {
  bookSeen = seen;
  bookCtx = ctx;
}
export function bookOpen(): boolean { return !$('book').classList.contains('hidden'); }
export function hideBook(): void { $('book').className = 'book hidden'; }

export function showBook(focus?: string): void {
  const known = HB.ENTRIES.filter((e) => bookSeen[e.key]);
  bookSel = focus && bookSeen[focus] ? focus : (bookSel && bookSeen[bookSel] ? bookSel : (known[0] ? known[0].key : ''));
  $('book').className = 'book';
  drawBook();
}

function drawBook(): void {
  const list = $('booklist');
  list.innerHTML = '';
  HB.ENTRIES.forEach((e) => {
    const seen = !!bookSeen[e.key];
    const b = document.createElement('button');
    b.className = 'bookrow' + (seen ? '' : ' locked') + (e.key === bookSel ? ' sel' : '');
    b.disabled = !seen;
    b.appendChild(icon(seen ? e.icon : 'crank', 19));
    const s = document.createElement('span');
    s.textContent = seen ? e.title : 'not met yet';
    b.appendChild(s);
    b.addEventListener('click', () => { bookSel = e.key; drawBook(); });
    list.appendChild(b);
  });
  const pane = $('bookpane');
  pane.innerHTML = '';
  const e = HB.entry(bookSel);
  if (!e) {
    const p = document.createElement('p');
    p.className = 'bookempty';
    p.textContent = 'Nothing in here yet. Parts and ideas are written up the first time you meet them on the bench.';
    pane.appendChild(p);
    return;
  }
  const head = document.createElement('div');
  head.className = 'bookhead';
  const ic = icon(e.icon, 40); ic.setAttribute('class', 'bookicon');
  head.appendChild(ic);
  const h = document.createElement('h2');
  h.textContent = e.title;
  head.appendChild(h);
  pane.appendChild(head);
  const plain = document.createElement('p');
  plain.textContent = e.plain;
  pane.appendChild(plain);
  if (e.formula) {
    const f = document.createElement('div');
    f.className = 'formula';
    f.textContent = e.formula;
    pane.appendChild(f);
  }
  /* live numbers only when there is a machine on the bench to read them off */
  const live = bookCtx && e.live ? e.live(bookCtx) : null;
  if (live) {
    const l = document.createElement('div');
    l.className = 'booklive';
    const k = document.createElement('b'); k.textContent = 'On the bench right now';
    const v = document.createElement('span'); v.textContent = live;
    l.appendChild(k); l.appendChild(v);
    pane.appendChild(l);
  }
  pane.appendChild(section('Where you have seen it', e.real));
  pane.appendChild(section('FRC corner', e.frc, 'frc'));
}

function section(label: string, body: string, cls?: string): HTMLElement {
  const d = document.createElement('div');
  d.className = 'booksec' + (cls ? ' ' + cls : '');
  const l = document.createElement('div');
  l.className = 'cardlabel';
  l.textContent = label;
  const p = document.createElement('p');
  p.textContent = body;
  d.appendChild(l); d.appendChild(p);
  return d;
}

/* ---------------- overlay labels on the diorama ----------------
   DOM rather than pixi text: these are UI, they want the page's font and the
   page's hinting, and the diorama is a painted scene that gains nothing from
   carrying a font atlas. */

export interface Tag { x: number; y: number; text: string; sub?: string; lead?: boolean; }

export function labels(tags: Tag[]): void {
  const host = $('labels');
  clear(host);
  tags.forEach((t) => {
    const d = document.createElement('div');
    d.className = 'plabel' + (t.lead ? ' lead' : '');
    d.style.left = t.x.toFixed(1) + 'px';
    d.style.top = t.y.toFixed(1) + 'px';
    const b = document.createElement('b');
    b.textContent = t.text;
    d.appendChild(b);
    if (t.sub) {
      const s = document.createElement('small');
      s.textContent = t.sub;
      d.appendChild(s);
    }
    host.appendChild(d);
  });
}

let tipEl: HTMLElement | null = null;
export function tip(x: number, y: number, name: string, sub: string): void {
  if (!tipEl) {
    tipEl = document.createElement('div');
    tipEl.className = 'ptip';
    $('labels').parentElement!.appendChild(tipEl);
  }
  tipEl.innerHTML = '';
  const b = document.createElement('b'); b.textContent = name;
  const s = document.createElement('small'); s.textContent = sub;
  tipEl.appendChild(b); tipEl.appendChild(s);
  tipEl.style.left = x.toFixed(1) + 'px';
  tipEl.style.top = y.toFixed(1) + 'px';
  tipEl.classList.add('show');
}
export function hideTip(): void { if (tipEl) tipEl.classList.remove('show'); }
