/* grade.demo.ts — /grade.html. A diorama drawn with the real scene primitives,
   with the grade pass on top and every knob live. Tune here, paste the block it
   prints into GRADE in grade.ts. Not part of the game build. */

import { LIST } from '../themes';
import type { FourbarMech } from '../geom';
import { fourbar } from '../geom';
import * as S from '../render/scene';
import { GradeFilter, type Grade } from './grade';

const host = document.getElementById('stage') as HTMLElement;
const MECH: FourbarMech = { A: { x: 0, y: 4 }, D: { x: 9.2, y: 4 }, a: 2.4, b: 8.2, c: 5.4, branch: 1 };

/* the sky is a DOM element in the game, so the filter never touches it. Here it
   is drawn in-scene, which is what the grade wants — see the note in the README. */
function sky(pal: (typeof LIST)[number]['pal'], top: number): void {
  const g = S.layers.far.g, stops = pal.sky.map((h) => parseInt(h.slice(1), 16));
  const N = 48;
  for (let i = 0; i < N; i++) {
    const t = i / (N - 1) * (stops.length - 1), k = Math.min(stops.length - 2, Math.floor(t)), f = t - k;
    const a = stops[k], b = stops[k + 1];
    const c = ((((a >> 16) & 255) + ((((b >> 16) & 255) - ((a >> 16) & 255)) * f)) << 16)
            | ((((a >> 8) & 255) + ((((b >> 8) & 255) - ((a >> 8) & 255)) * f)) << 8)
            | ((a & 255) + (((b & 255) - (a & 255)) * f));
    g.rect(-200, top - i / N * (top + 1), 400, (top + 1) / N + 0.05).fill({ color: c >>> 0 });
  }
}

async function main(): Promise<void> {
  await S.init(host);
  const app = S.stage();
  const theme = LIST.find((t) => t.key === 'clock') || LIST[0];

  const grade = new GradeFilter();
  app.stage.filters = [grade];
  app.stage.filterArea = app.screen;      /* anchor the vignette to the window, not to content bounds */

  const fit = (): void => {
    const { w, h } = S.size();
    const s = h / 21;
    S.setCamera(s, w * 0.5 - 4.6 * s, h * 0.74);
    S.setGroundLine(0);
    grade.resize(w, h);
    S.layers.far.reset(); S.layers.ground.reset(); S.layers.props.reset(); S.layers.front.reset();
    sky(theme.pal, h * 0.74 / s);   /* only the visible band, so the gradient is not wasted off-screen */
    S.backdrop(S.layers.far, -40, 60, 7, theme.pal);
    S.ground(S.layers.ground, -40, 60, 7, theme.pal);
    drawProps();
    S.foreground(S.layers.front, -40, 60, 7);
  };
  const drawProps = (): void => {
    S.post(S.layers.props, MECH.A, 0);
    S.post(S.layers.props, MECH.D, 0);
  };
  app.renderer.on('resize', fit);
  fit();

  let t = 0;
  app.ticker.add(() => {
    t += 0.012;
    const p = fourbar(MECH, t);
    if (!p) return;
    S.layers.shadow.reset(); S.layers.link.reset(); S.layers.tool.reset();
    const bars: [typeof p.A, typeof p.A, number][] = [
      [p.A, p.B, 0.44], [p.B, p.C, 0.5], [p.C, p.D, 0.44],
    ];
    for (const [P, Q, w] of bars) S.rodShadow(S.layers.shadow, P, Q, w, 0);
    for (const [P, Q, w] of bars) S.rod(S.layers.link, P, Q, w, 0xc79a5e);
    for (const j of [p.A, p.B, p.C, p.D]) S.pin(S.layers.link, j, 0.34);
    S.lantern(S.layers.tool, p.C, 0.3);
  });

  knobs(grade);
}

/* ---------- the calibration panel ---------- */
function knobs(f: GradeFilter): void {
  const box = document.getElementById('knobs') as HTMLElement;
  const RANGE: Record<string, [number, number, number]> = {
    warmth: [0, 1.5, 0.01], contrast: [0.7, 1.5, 0.01], saturation: [0, 1.6, 0.01],
    vignette: [0, 1, 0.01], grain: [0, 0.3, 0.002],
  };
  const out = document.createElement('pre');
  const show = (): void => {
    out.textContent = 'export const GRADE: Grade = {\n'
      + (Object.keys(f.grade) as (keyof Grade)[]).map((k) =>
          `  ${k}: ${typeof f.grade[k] === 'number' && k in RANGE
            ? f.grade[k] : '0x' + f.grade[k].toString(16).padStart(6, '0')},`).join('\n')
      + '\n};';
  };

  box.insertAdjacentHTML('beforeend', '<h2>grade</h2>');
  for (const k of Object.keys(RANGE) as (keyof Grade)[]) {
    const [lo, hi, step] = RANGE[k as string];
    const l = document.createElement('label');
    l.innerHTML = `<span>${k}</span><input type=range min=${lo} max=${hi} step=${step}><b></b>`;
    const r = l.querySelector('input') as HTMLInputElement, v = l.querySelector('b') as HTMLElement;
    r.value = String(f.grade[k]);
    v.textContent = r.value;
    r.oninput = (): void => { f.set({ [k]: +r.value } as Partial<Grade>); v.textContent = r.value; show(); };
    box.appendChild(l);
  }
  for (const k of ['shadow', 'light'] as const) {
    const l = document.createElement('label');
    l.innerHTML = `<span>${k} tint</span><input type=color>`;
    const c = l.querySelector('input') as HTMLInputElement;
    c.value = '#' + f.grade[k].toString(16).padStart(6, '0');
    c.oninput = (): void => { f.set({ [k]: parseInt(c.value.slice(1), 16) }); show(); };
    box.appendChild(l);
  }
  const row = document.createElement('div');
  row.className = 'row';
  row.innerHTML = '<button id=off>off</button><button id=reset>reset</button>';
  box.appendChild(row);
  box.appendChild(out);
  show();

  const app = S.stage();
  const bypass = (on: boolean): void => { app.stage.filters = on ? [] : [f]; };
  (row.querySelector('#off') as HTMLElement).onclick = (): void => {
    const on = app.stage.filters.length > 0;
    bypass(on);
    (row.querySelector('#off') as HTMLElement).textContent = on ? 'on' : 'off';
  };
  (row.querySelector('#reset') as HTMLElement).onclick = (): void => { location.reload(); };
  addEventListener('keydown', (e) => { if (e.code === 'Space') { e.preventDefault(); bypass(true); } });
  addEventListener('keyup', (e) => { if (e.code === 'Space') bypass(false); });
}

main().catch((e) => { document.body.insertAdjacentHTML('afterbegin', '<pre>' + String(e) + '</pre>'); });
