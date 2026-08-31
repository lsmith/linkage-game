/* Little schematics of each mechanism, drawn rather than typed - the geometric
   glyphs that would say the same thing are missing from half the fonts a
   student's laptop will have, and render as tofu boxes.

   These stay DOM SVG: they live in the panel, the map and the skill shelf,
   never in the diorama. */

const NS = 'http://www.w3.org/2000/svg';

export function el(tag: string, at: Record<string, string | number | null | undefined>,
                   parent?: Element): SVGElement {
  const e = document.createElementNS(NS, tag);
  for (const k in at) if (at[k] !== null && at[k] !== undefined) e.setAttribute(k, String(at[k]));
  if (parent) parent.appendChild(e);
  return e;
}
export function clear(n: Element): void { while (n.firstChild) n.removeChild(n.firstChild); }

const ICONS: Record<string, string> = {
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
  capstone: 'M12 4 L14.5 9.6 L20.5 10.3 L16 14.4 L17.3 20.3 L12 17.2 L6.7 20.3 L8 14.4 L3.5 10.3 L9.5 9.6 Z',
};

export function icon(key: string, px?: number): SVGElement {
  const s = el('svg', { viewBox: '0 0 24 24', width: px || 18, height: px || 18 });
  el('path', { d: ICONS[key] || ICONS.crank, fill: key === 'capstone' ? 'currentColor' : 'none',
    stroke: 'currentColor', 'stroke-width': 2.1, 'stroke-linecap': 'round',
    'stroke-linejoin': 'round' }, s);
  if (key === 'crank' || key === 'chain' || key === 'coupler' || key === 'toggle' || key === 'wrist')
    el('circle', { cx: key === 'coupler' ? 4 : 5.5, cy: key === 'coupler' ? 16 : 19, r: 2,
      fill: 'currentColor' }, s);
  return s;
}
