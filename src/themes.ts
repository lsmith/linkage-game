/* themes.ts — where each linkage actually lives in the world.

   A theme is a place, a palette, a backdrop prop, and the real-world framing
   for its challenges. The mechanisms themselves come from levels.ts unchanged:
   a four-bar in a puppet's jaw and a four-bar in a bird's knee are the same
   four bars, and saying so is the point.

   No DOM here: the props draw through a Painter the renderer supplies, so this
   module is pure data plus logic and runs under vitest. */

/** The renderer's drawing surface. `tag`/`attrs` are SVG-flavoured because the
    placeholder props were authored that way; Stage 6 replaces the lot with
    painted sprites, so it is not worth a richer vocabulary than that. */
export interface Painter {
  draw(tag: string, attrs: Record<string, unknown>): void;
}
export type PropFn = (l: Painter, c: number) => void;

function el(tag: string, at: Record<string, unknown>, l: Painter): void { l.draw(tag, at); }

/* ---------- backdrop props ---------- */
function box(l: Painter, x: number, y: number, w: number, h: number, fill: string, stroke?: string) {
  el('rect', { x: x, y: y, width: w, height: h, rx: Math.min(w, h) * 0.08,
    fill: fill, stroke: stroke || 'none', 'stroke-width': 0.08 }, l);
}
function plank(l: Painter, x1: number, y1: number, x2: number, y2: number, w: number, fill: string) {
  el('line', { x1: x1, y1: y1, x2: x2, y2: y2, stroke: fill, 'stroke-width': w,
    'stroke-linecap': 'round' }, l);
}

export const PROPS: Record<string, PropFn> = {
  workshop: function (l: Painter, c: number) {
    const x = c - 13;
    plank(l, x, 0, x + 1.4, 2.6, 0.3, '#a07b4e'); plank(l, x + 2.8, 0, x + 1.4, 2.6, 0.3, '#a07b4e');
    plank(l, x - 0.3, 2.6, x + 3.1, 2.6, 0.42, '#c09a63');
    box(l, x + 5.2, 0, 2.6, 1.5, '#8d5f4b'); box(l, x + 5.5, 1.5, 2, 0.35, '#a97359');
    el('path', { d: 'M' + (x + 9) + ' 0 a1.1 1.1 0 0 1 2.2 0', fill: 'none',
      stroke: '#b9a074', 'stroke-width': 0.22 }, l);
  },
  puppets: function (l: Painter, c: number) {
    const x = c + 9;
    box(l, x, 0, 6.4, 7.2, '#8f6f8e');
    for (let i = 0; i < 6; i++)
      box(l, x + 0.3 + i, 0.3, 0.62, 6.6, i % 2 ? '#c99ac0' : '#a97ba6');
    el('path', { d: 'M' + (x - 0.7) + ' 7.2 L' + (x + 3.2) + ' 9.1 L' + (x + 7.1) + ' 7.2 Z',
      fill: '#b0567e' }, l);
    plank(l, x + 3.2, 9.1, x + 3.2, 10.6, 0.16, '#7d5a45');
    plank(l, x + 2.1, 10.6, x + 4.3, 10.6, 0.2, '#a07b4e');
    plank(l, x + 3.2, 10.6, x + 3.2, 11.4, 0.2, '#a07b4e');
  },
  clock: function (l: Painter, c: number) {
    const x = c + 10;
    box(l, x, 0, 7, 15, '#a89b86'); box(l, x - 0.5, 14.4, 8, 1.1, '#8e8271');
    el('circle', { cx: x + 3.5, cy: 10.4, r: 2.5, fill: '#f3ead4', stroke: '#8e8271', 'stroke-width': 0.3 }, l);
    for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2;
      el('circle', { cx: x + 3.5 + Math.cos(a) * 2, cy: 10.4 + Math.sin(a) * 2, r: 0.12, fill: '#7a6a4e' }, l);
    }
    plank(l, x + 3.5, 10.4, x + 3.5, 12, 0.14, '#5c4c33');
    plank(l, x + 3.5, 10.4, x + 4.7, 10.1, 0.11, '#5c4c33');
    el('path', { d: 'M' + x + ' 15 L' + (x + 3.5) + ' 18.4 L' + (x + 7) + ' 15 Z', fill: '#7c6a55' }, l);
  },
  drafting: function (l: Painter, c: number) {
    const x = c - 14;
    plank(l, x, 0, x + 0.6, 3.4, 0.26, '#9a7448'); plank(l, x + 4, 0, x + 3.4, 3.4, 0.26, '#9a7448');
    el('path', { d: 'M' + (x - 0.6) + ' 3.4 L' + (x + 5) + ' 3.4 L' + (x + 5.6) + ' 5.6 L' + x + ' 5.6 Z',
      fill: '#efe6cf', stroke: '#c3b391', 'stroke-width': 0.09 }, l);
    plank(l, x + 5.6, 0, x + 5.6, 3.6, 0.16, '#7f8b78');
    plank(l, x + 5.6, 3.6, x + 7.4, 5.1, 0.16, '#7f8b78');
    plank(l, x + 7.4, 5.1, x + 8.6, 4.1, 0.16, '#7f8b78');
    el('circle', { cx: x + 8.9, cy: 3.9, r: 0.62, fill: '#f6e2a0' }, l);
  },
  boneyard: function (l: Painter, c: number) {
    const x = c + 11;
    el('path', { d: 'M' + x + ' 0 Q' + (x + 0.4) + ' 6 ' + (x + 4.4) + ' 8.2', fill: 'none',
      stroke: '#e6ddc6', 'stroke-width': 0.42, 'stroke-linecap': 'round' }, l);
    for (let i = 1; i <= 6; i++) {
      const t = i / 7, bx = x + 0.4 * t + 4.0 * t * t, by = 8.2 * (t * 0.55 + t * t * 0.45);
      el('path', { d: 'M' + bx + ' ' + by + ' q' + (2.6 - t * 1.4) + ' ' + (-1.1 - t) + ' ' +
        (3.4 - t * 2) + ' ' + (-2.6 - t * 0.6), fill: 'none', stroke: '#dcd2b8',
        'stroke-width': 0.24, 'stroke-linecap': 'round' }, l);
    }
    el('ellipse', { cx: x - 4.5, cy: 0.7, rx: 1.15, ry: 0.85, fill: '#e6ddc6' }, l);
    el('circle', { cx: x - 4.9, cy: 0.85, r: 0.26, fill: '#8d8266' }, l);
  },
  engine: function (l: Painter, c: number) {
    const x = c + 10;
    box(l, x, 0, 8.5, 9, '#9c6a55');
    for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++)
      box(l, x + 0.35 + i * 1.62, 0.4 + j * 1.42, 1.4, 1.15, (i + j) % 2 ? '#ac7a63' : '#a0705a');
    el('path', { d: 'M' + (x + 1.4) + ' 9 A3 3 0 0 1 ' + (x + 7.1) + ' 9 Z', fill: '#5d4034' }, l);
    box(l, x - 3.4, 0, 1.5, 5.4, '#6f7a72');
    el('ellipse', { cx: x - 2.65, cy: 6.6, rx: 1.5, ry: 1.1, fill: '#e7e2d6', opacity: .55 }, l);
    el('ellipse', { cx: x - 2.1, cy: 8.4, rx: 1.1, ry: 0.82, fill: '#e7e2d6', opacity: .38 }, l);
  },
  powertools: function (l: Painter, c: number) {
    const x = c + 10;
    box(l, x, 1.6, 8.4, 7.4, '#c9a978');
    for (let i = 0; i < 7; i++) for (let j = 0; j < 6; j++)
      el('circle', { cx: x + 0.7 + i * 1.15, cy: 2.3 + j * 1.15, r: 0.11, fill: '#a4854f' }, l);
    plank(l, x + 1.6, 7.6, x + 1.6, 5.2, 0.3, '#6f7a72');
    plank(l, x + 1.6, 5.2, x + 2.9, 5.2, 0.5, '#c8b455');
    plank(l, x + 4.4, 7.6, x + 4.4, 4.4, 0.26, '#8d5f4b');
    el('path', { d: 'M' + (x + 6.2) + ' 7.6 l1.4 0 l-0.2 -2.6 l-1 0 Z', fill: '#7c8b78' }, l);
  },
  siege: function (l: Painter, c: number) {
    const x = c + 9;
    box(l, x, 0, 11, 6.6, '#9a9385');
    for (let i = 0; i < 6; i++) box(l, x + i * 1.9, 6.6, 1.2, 1.1, '#9a9385');
    plank(l, x - 6, 0, x - 4.4, 8.6, 0.4, '#7d5a45');
    plank(l, x - 2.6, 0, x - 4.4, 8.6, 0.4, '#7d5a45');
    plank(l, x - 4.4, 8.6, x - 9.4, 5.4, 0.3, '#8e6850');
    el('circle', { cx: x - 9.4, cy: 5.4, r: 0.6, fill: '#6b6154' }, l);
    el('path', { d: 'M' + (x + 2.4) + ' 7.7 l0 2.6 l1.6 -0.6 l1.6 0.6 l0 -2.6 Z', fill: '#b0567e' }, l);
  },
  machineshop: function (l: Painter, c: number) {
    const x = c + 11;
    box(l, x - 1, 0, 10, 3.4, '#7f8b90'); box(l, x - 1.4, 3.4, 10.8, 0.6, '#9aa6ab');
    box(l, x + 0.4, 4, 2.4, 1.6, '#5e6a70'); box(l, x + 3.4, 4.2, 0.7, 1.4, '#5e6a70');
    plank(l, x + 2.8, 4.8, x + 3.5, 4.8, 0.35, '#7a868c');
    box(l, x + 5.4, 4, 3, 2.4, '#6d7a80');
    el('circle', { cx: x + 6.9, cy: 5.2, r: 0.8, fill: '#c8b455' }, l);
  },
  jobsite: function (l: Painter, c: number) {
    const x = c + 10;
    let i: number;
    for (i = 0; i < 3; i++) {
      plank(l, x + i * 3.4, 0, x + i * 3.4, 9, 0.22, '#c8a24a');
      if (i < 2) for (let j = 1; j <= 3; j++)
        plank(l, x + i * 3.4, j * 2.6, x + (i + 1) * 3.4, j * 2.6, 0.18, '#c8a24a');
    }
    for (i = 0; i < 2; i++)
      plank(l, x + i * 3.4, 0.4, x + (i + 1) * 3.4, 7.4, 0.12, '#b8933f');
    el('path', { d: 'M' + (x - 3.2) + ' 0 l1.9 0 l-0.72 2.3 l-0.46 0 Z', fill: '#d9713f' }, l);
    box(l, x - 3.5, 0, 2.5, 0.3, '#d9713f');
  },
  animatronics: function (l: Painter, c: number) {
    const x = c + 11;
    box(l, x, 0, 5.4, 8.4, '#6f7683');
    for (let i = 0; i < 4; i++) {
      box(l, x + 0.4, 0.5 + i * 2, 4.6, 1.5, '#59606c');
      el('circle', { cx: x + 4.4, cy: 1.25 + i * 2, r: 0.2, fill: i === 1 ? '#7fd8b0' : '#e0a05a' }, l);
    }
    el('path', { d: 'M' + (x + 5.4) + ' 6 q3 1.4 3.6 -1.2', fill: 'none', stroke: '#4d5560', 'stroke-width': 0.16 }, l);
    el('path', { d: 'M' + (x + 5.4) + ' 5.2 q3.4 1.9 4.4 -0.4', fill: 'none', stroke: '#8b6b52', 'stroke-width': 0.14 }, l);
    box(l, x - 5, 0, 1.2, 4.4, '#8a929c');
    el('path', { d: 'M' + (x - 5.6) + ' 4.4 q1.2 2.1 3.4 1.5 l0 -1.1 q-1.6 0.4 -2.2 -1.2 Z', fill: '#9aa3ad' }, l);
  },
  buildseason: function (l: Painter, c: number) {
    const x = c + 10;
    box(l, x, 0, 12, 0.9, '#c8c3b6');
    box(l, x, 0.9, 12, 0.55, '#4f7fc4');
    for (let i = 0; i < 7; i++) plank(l, x + 0.6 + i * 1.8, 1.45, x + 0.6 + i * 1.8, 5.4, 0.14, '#b9b4a7');
    plank(l, x, 5.4, x + 12, 5.4, 0.16, '#b9b4a7');
    box(l, x + 4.2, 5.4, 3.6, 2.6, '#e8b34a');
    el('circle', { cx: x + 6, cy: 6.7, r: 0.9, fill: '#f6ead4' }, l);
    box(l, x - 4.4, 0, 3.2, 1.9, '#c0553f'); box(l, x - 4.4, 1.9, 3.2, 0.5, '#3f4a5c');
  }
};


/* ---------- palettes ---------- */
export interface Palette {
  sky: [string, string, string, string];
  grass: [string, string, string];
  soil: [string, string, string];
  far: string; mid: string; bush: string;
  sun: [number, number];
}
function pal(sky: Palette['sky'], grass: Palette['grass'], soil: Palette['soil'],
             far: string, mid: string, bush: string, sun: Palette['sun']): Palette {
  return { sky, grass, soil, far, mid, bush, sun };
}

export interface Theme {
  key: string; name: string; where: string; real: string;
  concepts: string[]; from: string[]; at: [number, number];
  pal: Palette;
  framings: Record<string, { t: string; w: string }[]>;
  /** filled in below from position in LIST */
  index: number;
}

type ThemeDef = Omit<Theme, 'index'>;
/* ---------- the valley ---------- */
const DEFS: ThemeDef[] = [
  { key: 'workshop', name: 'The Workshop', where: 'a bench, a bar, a nail',
    real: 'Everything below starts as one bar turning on one pin.',
    concepts: ['crank', 'crank', 'chain'], from: [], at: [100, 430],
    pal: pal(['#8fc0d8', '#c3dce4', '#eee2c8', '#f8e9cd'], ['#a9c47c', '#93b268', '#6f9451'],
             ['#6d5138', '#8a6746', '#a3805a'], '#b3c8bd', '#9cbb92', '#84a677', [188, 82]),
    framings: {
      crank: [{ t: 'The Handle', w: 'One pin. The tip can only draw a circle.' },
              { t: 'Reach', w: 'Make the circle pass through both rings.' }],
      chain: [{ t: 'Two Bones', w: 'Hit the ring three times in a row.' }]
    } },

  { key: 'puppets', name: 'The Puppet Booth', where: 'a jaw that always shuts the same way',
    real: 'A marionette jaw is a four-bar. One string, one repeatable snap.',
    concepts: ['fourbar', 'fourbar', 'fourbar'], from: ['workshop'], at: [275, 240],
    pal: pal(['#a8b8d8', '#d3cfdd', '#f2ddc6', '#f8e4c4'], ['#a9bd80', '#93aa6b', '#6f8e56'],
             ['#6a4b39', '#87624a', '#a07a5c'], '#bcc0c8', '#a7b399', '#8ba07d', [700, 96]),
    framings: { fourbar: [
      { t: 'The Jaw', w: 'Close the loop. Now the mouth shuts the same way twice.' },
      { t: 'The Nod', w: 'Send the chin through both rings.' },
      { t: 'The Wink', w: 'One string. Every ring.' }] } },

  { key: 'clock', name: 'The Clock Tower', where: 'a hand that must never stop',
    real: 'A minute hand cannot rock back. Its crank has to go all the way round.',
    concepts: ['grashof', 'grashof', 'grashof'], from: ['workshop'], at: [275, 620],
    pal: pal(['#7fb3d4', '#b3d0e0', '#e2e0d2', '#eee6cf'], ['#9fbc7c', '#88a869', '#658a51'],
             ['#63513c', '#7f664b', '#98805f'], '#adc0c4', '#93b09c', '#7e9c85', [150, 70]),
    framings: { grashof: [
      { t: 'Full Circle', w: 'The hand must come all the way round.' },
      { t: 'The Escapement', w: 'Round and round, and swing the arm wide.' },
      { t: 'Keeping Time', w: 'Full turn. Wide swing. No binding.' }] } },

  { key: 'drafting', name: 'The Drawing Office', where: 'a lamp that stays flat',
    real: 'A drafting lamp and a pantograph both hold their head level with a parallelogram.',
    concepts: ['parallel', 'parallel', 'parallel'], from: ['puppets', 'clock'], at: [450, 430],
    pal: pal(['#9cc4d8', '#ccdbdc', '#f2e4c8', '#faecd0'], ['#b0c684', '#9ab46e', '#77995a'],
             ['#71563c', '#8d6b4b', '#a8855f'], '#bccbba', '#a3bf95', '#8aa87c', [210, 86]),
    framings: { parallel: [
      { t: 'Stay Level', w: 'Move the arm. The lamp head must not tip.' },
      { t: 'No Spill', w: 'Carry it to the ring without tilting.' },
      { t: 'Dead Flat', w: 'Level through the whole swing this time.' }] } },

  { key: 'boneyard', name: 'The Bone Yard', where: 'knees, wings and beaks',
    real: 'Your knee is a crossed four-bar. A bird skull opens its beak with another.',
    concepts: ['coupler', 'coupler', 'coupler'], from: ['drafting'], at: [625, 235],
    pal: pal(['#d6b98e', '#e8cfa2', '#f2dcb4', '#f6e3bf'], ['#b8b573', '#a2a163', '#82824e'],
             ['#7a5a3a', '#98764c', '#b2905f'], '#cbbf9e', '#b8ab85', '#a09572', [730, 120]),
    framings: { coupler: [
      { t: 'The Knee', w: 'A point off the bar draws a shape no circle can.' },
      { t: 'Wingbeat', w: 'Trace the path through every ring.' },
      { t: 'The Beak', w: 'Shape the curve. Hit them all.' }] } },

  { key: 'engine', name: 'The Engine Shed', where: 'round in, straight out',
    real: 'A piston is a slider-crank. Its stroke is set by the crank and nothing else.',
    concepts: ['slider', 'slider', 'slider'], from: ['drafting'], at: [625, 625],
    pal: pal(['#8fa8b8', '#c0c6c4', '#e7dcc4', '#f0e2c4'], ['#9aae74', '#869a62', '#66804c'],
             ['#5f4a36', '#7c6045', '#957a58'], '#b0b5ac', '#9aa88d', '#849075', [660, 110]),
    framings: { slider: [
      { t: 'The Piston', w: 'Turn a circle into a straight push.' },
      { t: 'Set The Stroke', w: 'Only one bar decides how far it travels.' },
      { t: 'On The Level', w: 'Line the rail up and the stroke goes exact.' }] } },

  { key: 'powertools', name: 'The Tool Wall', where: 'jigsaws and shears',
    real: 'A jigsaw blade is a slider-crank running at three thousand strokes a minute.',
    concepts: ['slider', 'trans', 'slider'], from: ['engine'], at: [800, 635],
    pal: pal(['#93c1d6', '#c8dbdc', '#efe2c6', '#f7ead0'], ['#a6c07a', '#90ae66', '#6f9152'],
             ['#6b5136', '#886949', '#a2825d'], '#b6c9bc', '#9fbc92', '#87a878', [230, 78]),
    framings: {
      slider: [{ t: 'The Jigsaw', w: 'Short crank, fast blade. Set the stroke.' },
               { t: 'Nibbler', w: 'Straight line, exact travel, no wobble.' }],
      trans: [{ t: 'Under Load', w: 'Same cut. Do not let it jam.' }]
    } },

  { key: 'siege', name: 'The Siege Works', where: 'holds without a hand on it',
    real: 'A drawbridge latch and a trebuchet trigger both park past dead centre.',
    concepts: ['toggle', 'toggle', 'toggle'], from: ['powertools'], at: [975, 635],
    pal: pal(['#8395b0', '#b2b8c0', '#ded0bb', '#ecdcbe'], ['#93a86e', '#7d925c', '#5f7546'],
             ['#5a4632', '#775c42', '#907457'], '#a9aeb0', '#94a288', '#7d8c71', [740, 130]),
    framings: { toggle: [
      { t: 'Over Centre', w: 'Park it past the dead point. Motor off.' },
      { t: 'The Trigger', w: 'It must hold the load with nothing pushing.' },
      { t: 'Drawbridge', w: 'Lock it there, and still turn all the way.' }] } },

  { key: 'jobsite', name: 'The Job Site', where: 'booms and scissor lifts',
    real: 'An excavator holds its bucket angle with linkage, not with a second motor.',
    concepts: ['parallel', 'coupler', 'trans'], from: ['boneyard'], at: [800, 225],
    pal: pal(['#a4c2d0', '#d2d8cc', '#f0e0c0', '#f8e8c8'], ['#adba79', '#96a866', '#748950'],
             ['#6f5539', '#8c6c4a', '#a6875e'], '#bfc6b4', '#a8b892', '#90a37b', [700, 100]),
    framings: {
      parallel: [{ t: 'The Bucket', w: 'Swing the boom. Do not spill the load.' }],
      coupler: [{ t: 'Scissor Lift', w: 'Take the platform through both rings.' }],
      trans: [{ t: 'Digging In', w: 'Reach it without the arm going soft.' }]
    } },

  { key: 'machineshop', name: 'The Machine Shop', where: 'where force goes bad',
    real: 'A toggle clamp multiplies your hand a hundredfold — at exactly one angle.',
    concepts: ['trans', 'trans', 'toggle'], from: ['siege', 'jobsite'], at: [975, 415],
    pal: pal(['#8fb0bd', '#bfcbc6', '#e6dcc2', '#f0e4c6'], ['#9bad78', '#849763', '#65794b'],
             ['#63503c', '#7f684e', '#987f61'], '#aeb8b0', '#98a88c', '#829076', [200, 92]),
    framings: {
      trans: [{ t: 'Do Not Bind', w: 'The angle at the joint decides the force.' },
              { t: 'Good Angles', w: 'Same job. Keep the push square.' }],
      toggle: [{ t: 'The Clamp', w: 'Squeeze it shut and let go.' }]
    } },

  { key: 'animatronics', name: 'The Animatronics Lab', where: 'a hand that knows where it is',
    real: 'One belt from the shoulder keeps a puppet head upright through the whole reach.',
    concepts: ['wrist', 'wrist', 'wrist'], from: ['machineshop'], at: [1150, 430],
    pal: pal(['#8ba6c4', '#b8c2d0', '#ddd6c8', '#ece0c8'], ['#93aa78', '#7d9463', '#5e784c'],
             ['#5d4b39', '#79624a', '#927a5d'], '#adb4bb', '#96a795', '#7f9180', [760, 108]),
    framings: { wrist: [
      { t: 'The Wrist', w: 'Move the arm. Keep the hand flat.' },
      { t: 'Belted', w: 'One ratio decides the whole reach.' },
      { t: 'Puppet Head', w: 'Level hand, both rings, no fuss.' }] } },

  { key: 'buildseason', name: 'Build Season', where: 'six weeks, one robot',
    real: 'Stow inside the frame. Deploy past it. Hold at the end. Every season.',
    concepts: ['capstone', 'capstone', 'capstone'], from: ['animatronics'], at: [1325, 430],
    pal: pal(['#9dcbe0', '#cfe0e4', '#f2e6cc', '#faecd2'], ['#a8c47c', '#92b167', '#6e9351'],
             ['#6d5138', '#8a6746', '#a3805a'], '#bccbc0', '#a4bf96', '#8caa7c', [180, 74]),
    framings: { capstone: [
      { t: 'Frame Perimeter', w: 'Stow legal. Deploy far. Stay flat.' },
      { t: 'Legal Deploy', w: 'All of it, and lock at the end.' },
      { t: 'Match Ready', w: 'Everything you know, at once.' }] } }
];

export const LIST = DEFS as Theme[];
const BY: Record<string, Theme> = {};
LIST.forEach((t, i) => { BY[t.key] = t; t.index = i; });

export function byKey(k: string): Theme | undefined { return BY[k]; }
export function stages(t: Theme): number { return t.concepts.length; }

/* A theme opens as soon as ANY route into it is finished, so a branch you skip
   is a branch you can come back for, not a wall. */
export function isOpen(t: Theme, done: Record<string, unknown>): boolean {
  if (!t.from.length) return true;
  for (let i = 0; i < t.from.length; i++) if (done[t.from[i]]) return true;
  return false;
}
/* How many steps beyond the frontier a theme sits - the map fades with this. */
export function distance(t: Theme, done: Record<string, unknown>): number {
  if (done[t.key]) return -1;
  if (isOpen(t, done)) return 0;
  let best = 99;
  t.from.forEach((f) => {
    const d = distance(BY[f], done);
    if (d >= 0) best = Math.min(best, d + 1);
  });
  return best;
}


/* ---------- applying a theme to the scene ---------- */
export function drawProp(t: Theme, painter: Painter, cx: number): void {
  const f = PROPS[t.key];
  if (f) f(painter, cx);
}
export function framing(t: Theme, concept: string, n: number): { t: string; w: string } | null {
  const f = t.framings[concept];
  if (!f || !f.length) return null;
  return f[n % f.length];
}
