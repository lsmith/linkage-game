/* handbook.ts - the words.

   Stage 1's bet is the opposite of v1's: naming things is what makes them
   learnable. Every part gets a name the moment it first appears, every win
   gets explained with the player's own numbers, and everything encountered
   lands in a codex.

   This module is content plus the arithmetic that fills the blanks. It knows
   nothing about the DOM - `src/ui/cards.ts` renders it. */

import * as G from './geom';
import type { Level, Pose, Result } from './levels';

const R2D = 180 / Math.PI;

/** everything a card or entry needs to quote real numbers back at the player */
export interface Ctx { L: Level; sw: G.Sweep<Pose>; res: Result; i: number; }

const n1 = (v: number) => v.toFixed(1);
const n2 = (v: number) => v.toFixed(2);
const deg = (v: number) => Math.round(v) + '°';

/* ---------------- parts ---------------- */

export interface Part {
  key: string;
  name: string;
  /** the one-time introduction card, ~5 seconds of reading */
  intro: string;
  /** what the hover label says under the name */
  hover: string;
  /** handbook entry this part opens */
  book: string;
}

export const PARTS: Record<string, Part> = {
  crank: {
    key: 'crank', name: 'Crank', book: 'crank',
    intro: 'The bar the power turns. It is pinned to the frame at one end, and it goes all the way around — every point on it draws a full circle.',
    hover: 'driven by the power — goes all the way round',
  },
  rocker: {
    key: 'rocker', name: 'Rocker', book: 'rocker',
    intro: 'A bar pinned to the frame that cannot complete a circle. It swings out, runs out of reach and comes back — it rocks, like a wiper.',
    hover: 'pinned to the frame, swings back and forth',
  },
  coupler: {
    key: 'coupler', name: 'Coupler', book: 'coupler',
    intro: 'The floating bar. It is pinned to other bars at both ends and to the frame at neither, so it both turns and travels — which is why its points trace such strange curves.',
    hover: 'floating link — pinned to no post',
  },
  ground: {
    key: 'ground', name: 'Ground link', book: 'ground',
    intro: 'The frame. The two posts are a bar too — the one that never moves. Its length is the distance between the pivots, and it counts in every formula.',
    hover: 'the frame between the posts — a bar that cannot move',
  },
  pin: {
    key: 'pin', name: 'Pin joint', book: 'pin',
    intro: 'A pin lets two bars rotate about each other and nothing else. One pin removes two of a bar’s three freedoms, which is what turns a pile of sticks into a machine with one motion.',
    hover: 'one rotation, nothing else',
  },
  tool: {
    key: 'tool', name: 'Coupler point', book: 'couplercurve',
    intro: 'A point carried rigidly by the coupler — a lamp on a bracket, a claw, a scoop. It is on no bar’s circle, so it traces a coupler curve: the useful, unroundish paths this whole machine exists to make.',
    hover: 'a point carried by the coupler — traces a coupler curve',
  },
  slider: {
    key: 'slider', name: 'Slider', book: 'slider',
    intro: 'A block trapped on a rail. It can travel along the rail and do nothing else, which turns the crank’s rotation into a straight push and pull.',
    hover: 'trapped on the rail — straight-line travel only',
  },
  wrist: {
    key: 'wrist', name: 'Platform', book: 'wrist',
    intro: 'A hand driven off the coupler by a belt. The belt ratio decides how much the hand turns for each turn of the coupler — at a ratio of zero the hand keeps one world angle all the way round.',
    hover: 'driven off the coupler by a belt ratio',
  },
};

/* ---------------- the Machinist's Handbook ---------------- */

export interface Entry {
  key: string;
  title: string;
  /** icon key from ui/icons */
  icon: string;
  plain: string;
  formula?: string;
  real: string;
  /** where this shows up on a robot */
  frc: string;
  /** the same quantity, read off the machine on screen */
  live?: (c: Ctx) => string | null;
}

export const ENTRIES: Entry[] = [
  {
    key: 'crank', title: 'Crank', icon: 'crank',
    plain: 'A bar pinned to the frame at one end that can rotate through a full turn. Whatever drives the machine drives the crank. Every point on it moves on a circle centred on its pivot, so its reach is fixed and its speed is the same everywhere on the stroke.',
    formula: 'reach = a · θ̇   (tip speed for crank length a)',
    real: 'Bicycle pedal arms, engine crankshafts, the handle on a pencil sharpener.',
    frc: 'The gearbox output arm on an arm or climber is a crank. If it cannot complete a revolution it is a rocker, and calling it a crank in a design review is how you end up with a mechanism that binds at the top of its travel.',
    live: (c) => c.L.kind === 'fourbar' || c.L.kind === 'crank'
      ? 'this machine: a = ' + n1(c.L.mech.a) + (c.sw.full ? ' — full turn' : ' — rocks, does not complete a turn')
      : null,
  },
  {
    key: 'rocker', title: 'Rocker', icon: 'trans',
    plain: 'A bar pinned to the frame that cannot get all the way round: somewhere in the cycle the other links simply cannot reach far enough, and it has to come back. Its useful number is its swing — how many degrees it covers between its two limits.',
    formula: 'swing = θ_max − θ_min  (measured unwrapped, per continuous run)',
    real: 'Windscreen wipers, the pump handle on a well, a treadle.',
    frc: 'Most intakes and most arms are rockers, and their swing is what you actually care about at inspection. A rocker driven near its limit needs far more torque than one driven near the middle — see the transmission angle.',
    live: (c) => c.res.stats.rock !== null ? 'this machine: output swings ' + deg(c.res.stats.rock) : null,
  },
  {
    key: 'coupler', title: 'Coupler', icon: 'fourbar',
    plain: 'The link pinned to two moving bars and to the frame at neither. It both rotates and translates at once, which is why points on it draw curves that no single circle could make. In a four-bar it is the bar between the crank pin and the rocker pin.',
    formula: 'the floating link — 3 degrees of freedom, minus 2 pins each end',
    real: 'The connecting rod in an engine; the tailgate arm of a station wagon.',
    frc: 'The bar between the two arms of a four-bar intake is the coupler, and the intake itself is bolted to it. Where on the coupler you bolt it decides the whole path — move the mounting holes before you re-cut the bars.',
  },
  {
    key: 'ground', title: 'Ground link', icon: 'parallel',
    plain: 'The frame is a link too — the one that does not move. Its length is the straight-line distance between the two frame pivots, and it appears in Grashof’s condition alongside the three bars you can see. Moving a post changes the machine as much as re-cutting a bar.',
    formula: 'd = |AD|',
    real: 'The engine block; the door frame a hinge is screwed to.',
    frc: 'The robot chassis is the ground link. Two bolt holes 6 mm out of place change the linkage exactly as much as a mis-cut bar — this is why the mounting plate is on the CAD, not eyeballed.',
    live: (c) => c.L.mech.D ? 'this machine: d = ' + n1(G.dist(c.L.mech.A, c.L.mech.D)) : null,
  },
  {
    key: 'pin', title: 'Pin joint', icon: 'toggle',
    plain: 'A pin holds two links together and lets them rotate about each other — one freedom kept, two removed. Count links and pins and you can predict a machine’s motion before you build it: mobility tells you how many numbers you must supply to fix every position.',
    formula: 'M = 3(n − 1) − 2j    (n links including ground, j pins)',
    real: 'Scissors: two links, one pin, M = 3(2−1) − 2·1 = 1.',
    frc: 'Mobility is the fastest sanity check on a whiteboard sketch. M = 1 means one motor fully controls it. M = 2 means it flops and needs a second actuator — or a bar you forgot to draw.',
    live: (c) => {
      const links = c.L.kind === 'chain' ? 3 : 4, j = c.L.kind === 'chain' ? 2 : 4;
      return 'this machine: M = 3(' + links + '−1) − 2·' + j + ' = ' + (3 * (links - 1) - 2 * j);
    },
  },
  {
    key: 'fourbar', title: 'Four-bar linkage', icon: 'fourbar',
    plain: 'Four links, four pins, mobility one. Turn the crank and everything else has exactly one place it can be — the machine has a single path, and that path is repeatable to the tolerance of your holes. Nearly every mechanism in this game is a four-bar wearing a different hat.',
    formula: 'M = 3(4 − 1) − 2·4 = 1',
    real: 'Car bonnet hinges, folding lamps, the parallel arms of a drafting table.',
    frc: 'The four-bar intake is the canonical FRC linkage: one motor, a repeatable deploy, and — if you make it a parallelogram — an intake that stays level all the way out without a second actuator.',
  },
  {
    key: 'grashof', title: 'Grashof’s condition', icon: 'grashof',
    plain: 'Whether a four-bar can turn all the way round is decided entirely by the four lengths, before you know anything else about it. Add the shortest and the longest; add the other two. If the first sum is smaller, at least one link makes full revolutions — and which link is shortest tells you which one.',
    formula: 's + l < p + q',
    real: 'A crank-rocker sewing machine treadle; a double-crank drive coupling.',
    frc: 'If your arm has to spin continuously, check this on paper before cutting aluminium. If it must not spin — a climber that has to stop — failing Grashof is the design, not a bug.',
    live: (c) => {
      const gr = c.res.stats.grashof;
      if (!gr) return null;
      return 's + l = ' + n1(gr.sum) + ', p + q = ' + n1(gr.other) + ' — ' + gr.type +
        ' (shortest link: ' + gr.shortest + ')';
    },
  },
  {
    key: 'trans', title: 'Transmission angle', icon: 'trans',
    plain: 'The angle at which the coupler meets the rocker. It decides what fraction of the push actually turns the output: at 90° all of it does, and as the angle closes toward 0° or opens toward 180° almost all of it goes into crushing the pin against its post instead. Keep the worst value in the cycle between about 45° and 135°.',
    formula: 'F_useful = F · sin μ    — keep 45° ≤ μ ≤ 135°',
    real: 'Why a folding chair is hard to unfold in the last inch and easy in the middle.',
    frc: 'A stalling arm is far more often a bad transmission angle than a weak motor. Check μ at the worst point of the travel before you buy a bigger gearbox — geometry is free and gearboxes are not.',
    live: (c) => {
      const p = c.sw.poses[c.i];
      if (c.res.stats.minTrans === null) return null;
      return (p ? 'μ now ' + deg(G.transmission(p as never) * R2D) + ', ' : '') +
        'worst in the cycle ' + deg(c.res.stats.minTrans);
    },
  },
  {
    key: 'ma', title: 'Mechanical advantage', icon: 'wrist',
    plain: 'How much torque comes out for the torque you put in. In a linkage it is not a fixed number — it changes continuously through the cycle, and it is exactly the reciprocal of the speed ratio. Somewhere slow is somewhere strong; you cannot have both at the same instant.',
    formula: 'MA = τ_out / τ_in = ω_in / ω_out    (lever law: F₁d₁ = F₂d₂)',
    real: 'Bolt cutters: enormous advantage at the end of the stroke, almost none at the start.',
    frc: 'Design the mechanism so its advantage peaks where the load peaks — a climber wants its strongest point at the bottom of the hang, not at the top where nothing is happening yet.',
    live: (c) => {
      const a = G.advantageAt(c.sw, c.i);
      return a === null ? null : 'here: MA = ' + (isFinite(a) ? (a > 99 ? '99+' : n1(a)) : '∞');
    },
  },
  {
    key: 'couplercurve', title: 'Coupler curve', icon: 'coupler',
    plain: 'The path traced by a point fixed to the coupler. Because the coupler both turns and travels, these curves are not circles: they can be flat over part of the stroke, come to a point, or cross themselves in a figure of eight. Moving the point on the coupler changes the whole curve, often dramatically.',
    formula: 'P = B + r·(coupler direction rotated by φ)',
    real: 'Walking-beam engines; theatre curtain tracks; Theo Jansen’s Strandbeest legs.',
    frc: 'The reason to bolt the intake somewhere specific on the coupler bar rather than wherever there is room: the mounting point picks the curve, and the curve is what has to clear the bumper.',
    live: (c) => c.L.cp
      ? 'this point: r = ' + n1(c.L.cp.r) + ' from B, φ = ' + deg(c.L.cp.phi * R2D) + ' off the coupler'
      : null,
  },
  {
    key: 'slider', title: 'Slider-crank', icon: 'slider',
    plain: 'A four-bar with one pin swapped for a block on a rail: rotation in, straight-line travel out. When the rail passes through the crank pivot, the block travels exactly twice the crank length. Offset the rail and that identity breaks — the stroke changes and the return is no longer the mirror of the push.',
    formula: 'stroke = 2a    (only when the rail is in line with the pivot)',
    real: 'Every piston engine, in reverse; a hand pump.',
    frc: 'The linear-actuator substitute when you have a motor and no lead screw. Watch the offset — an offset slider-crank makes the extend and retract strokes take different amounts of crank rotation, which surprises the code.',
    live: (c) => c.res.stats.stroke !== null
      ? 'this machine: stroke = ' + n2(c.res.stats.stroke) + ', 2a = ' + n2(2 * c.L.mech.a) +
        ', offset = ' + n2(Math.abs(c.L.mech.A.y - (c.L.mech.e || 0)))
      : null,
  },
  {
    key: 'toggle', title: 'Over-centre (dead point)', icon: 'toggle',
    plain: 'The configuration where crank and coupler line up. The output can no longer push the input backwards through it at any force, so the machine holds its load with the power switched off. Approaching it, mechanical advantage runs away to infinity — and so does the pin force, which is the catch.',
    formula: 'crank ∥ coupler  ⇒  MA → ∞, and the linkage cannot be back-driven',
    real: 'Toggle clamps, locking pliers, the over-centre latch on a suitcase.',
    frc: 'The honest way to hang on a climber without burning a motor all match. Design the lock a couple of degrees past centre against a hard stop, not exactly on it — exactly on it is a knife edge, and the pin loads there are brutal.',
    live: (c) => {
      const p = c.sw.poses[c.i];
      if (!p || c.res.stats.toggle === null) return null;
      return 'here: ' + n1(G.toggleDeviation(p as never) * R2D) + '° from the dead point, closest in the cycle ' +
        n1(c.res.stats.toggle) + '°';
    },
  },
  {
    key: 'parallel', title: 'Parallelogram linkage', icon: 'parallel',
    plain: 'Make the opposite links equal — crank equal to rocker, coupler equal to ground — and the coupler stops rotating altogether. It translates on a circle instead, so anything bolted to it keeps its angle for the whole stroke without a second actuator. At the two change points the linkage can flip to the crossed assembly; a hard stop is what prevents that.',
    formula: 'a = c and b = d  ⇒  coupler angle constant',
    real: 'Drafting tables, anglepoise lamps, a hedge trimmer’s parallel handles.',
    frc: 'The reason four-bar intakes stay level as they deploy. Getting a = c right matters more than getting either one exactly nominal — equal beats accurate.',
    live: (c) => {
      const m = c.L.mech;
      if (c.L.kind !== 'fourbar' || !m.D) return null;
      return '|a − c| = ' + n1(Math.abs(m.a - (m.c || 0))) + ', |b − d| = ' +
        n1(Math.abs((m.b || 0) - G.dist(m.A, m.D))) +
        (c.res.stats.tilt !== null ? ' — worst tilt ' + n1(c.res.stats.tilt) + '°' : '');
    },
  },
  {
    key: 'wrist', title: 'Virtual four-bar', icon: 'wrist',
    plain: 'Instead of a second set of bars, drive the hand off the coupler with a belt or a chain. The ratio decides the hand’s angle: at a ratio of one it copies the coupler, at zero it holds a fixed world angle no matter where the arm is. The same behaviour as a parallelogram, with a number you can change instead of a bar you have to re-cut.',
    formula: 'hand angle = k · coupler angle + offset',
    real: 'Excavator buckets; the levelling linkage on a forklift.',
    frc: 'The FRC “virtual four-bar”: one belt from a fixed pulley keeps the intake level through the whole arm sweep and saves the weight of a second linkage. Tension it — a skipped belt is a lost angle with no error message.',
    live: (c) => c.L.wrist
      ? 'this machine: k = ' + n2(c.L.wrist.k) + ', offset = ' + deg(c.L.wrist.off * R2D)
      : null,
  },
];

export function entry(key: string): Entry | null {
  for (let i = 0; i < ENTRIES.length; i++) if (ENTRIES[i].key === key) return ENTRIES[i];
  return null;
}

/* ---------------- the debrief ----------------
   The point of Inspect: not "well done", but the sentence that explains why
   this configuration works, with the numbers the player actually chose in it.
   A generic congratulation teaches nothing; "38 + 61 <= 45 + 58" teaches the
   rule and proves it in the same breath. */

export interface Debrief { head: string; lines: string[]; book: string[]; }

export function debrief(c: Ctx): Debrief {
  const L = c.L, m = L.mech, st = c.res.stats, lines: string[] = [];
  const book: string[] = [];
  let head = 'It works.';

  switch (L.concept) {
    case 'crank': {
      head = 'One pivot, one circle.';
      lines.push('Your bar is ' + n1(m.a) + ' long and pinned at one end, so its tip can only ever be ' +
        n1(m.a) + ' from that pivot — a circle of diameter ' + n1(2 * m.a) + '.');
      lines.push('That is the whole reason it reaches the rings you placed it through and nothing further: a grounded bar’s reach is its length, full stop.');
      book.push('crank', 'ground');
      break;
    }
    case 'chain': {
      head = 'Two joints wander. One loop does not.';
      lines.push('Open chain: 3(3−1) − 2·2 = 2. Two free numbers, so the tip has a whole region it can be in and no repeatable path.');
      lines.push('Closing the loop makes it 3(4−1) − 2·4 = 1 — one input angle, one place everything else can be. That is what a mechanism is.');
      book.push('pin', 'fourbar');
      break;
    }
    case 'fourbar': {
      head = 'Four bars, one path.';
      lines.push('Mobility 3(4−1) − 2·4 = 1: you set the crank angle and every other joint has exactly one place to be.');
      lines.push('That is why the same crank turn threads the same rings every time — the path is a property of the four lengths, not of how carefully you drive it.');
      book.push('fourbar', 'pin', 'coupler');
      break;
    }
    case 'grashof': {
      const gr = st.grashof;
      if (gr) {
        head = gr.grashof ? 'Grashof satisfied — it is a crank.' : 'It turns.';
        lines.push('s + l = ' + n1(gr.s) + ' + ' + n1(gr.l) + ' = ' + n1(gr.sum) + ', and p + q = ' + n1(gr.other) +
          '. ' + n1(gr.sum) + (gr.grashof ? ' < ' : ' ≥ ') + n1(gr.other) + ' — ' + gr.type + '.');
        lines.push('The shortest link is the ' + gr.shortest + ', so it is the ' + gr.shortest +
          ' that can pass through every angle. That is what makes your driven bar a crank rather than a rocker.');
      }
      book.push('grashof', 'crank', 'rocker');
      break;
    }
    case 'parallel': {
      head = 'Equal opposites, constant angle.';
      const d = m.D ? G.dist(m.A, m.D) : 0;
      lines.push('a = ' + n1(m.a) + ' and c = ' + n1(m.c || 0) + ' (difference ' + n1(Math.abs(m.a - (m.c || 0))) +
        '); b = ' + n1(m.b || 0) + ' and d = ' + n1(d) + ' (difference ' + n1(Math.abs((m.b || 0) - d)) + ').');
      if (st.tilt !== null)
        lines.push('Opposite links equal means the coupler translates instead of rotating: your worst tilt over the whole cycle is ' +
          n1(st.tilt) + '°. Nothing is holding the platform level except those two equalities.');
      book.push('parallel', 'coupler');
      break;
    }
    case 'coupler': {
      head = 'Off the circle.';
      if (L.cp)
        lines.push('Your point sits ' + n1(L.cp.r) + ' from the crank pin at ' + deg(L.cp.phi * R2D) +
          ' off the coupler — carried by a link that is pinned to no post, so it turns and travels at once.');
      lines.push('That is why it can reach places no circle passes through. Move it on the coupler and the whole curve changes shape, not just its size.');
      book.push('couplercurve', 'coupler');
      break;
    }
    case 'slider': {
      head = 'Rotation in, straight line out.';
      const off = Math.abs(m.A.y - (m.e || 0));
      if (st.stroke !== null)
        lines.push('Crank a = ' + n1(m.a) + ', so the in-line ideal stroke is 2a = ' + n2(2 * m.a) +
          '. Yours measures ' + n2(st.stroke) + ' with the rail offset ' + n2(off) + ' from the pivot.');
      lines.push(off < 0.05
        ? 'On the line, the identity stroke = 2a is exact — this is the one case where you can size the crank straight off the stroke you need.'
        : 'Off the line it is only approximately 2a, and push and return no longer take the same amount of crank rotation.');
      book.push('slider');
      break;
    }
    case 'toggle': {
      head = 'It holds itself.';
      if (st.toggle !== null)
        lines.push('At the hold point the crank and coupler are ' + n1(st.toggle) +
          '° from collinear. On the dead point the load cannot drive the crank backwards at any force.');
      lines.push('So the machine holds the load with the power off — and the price is the pin force, which runs away as fast as the mechanical advantage does.');
      book.push('toggle', 'ma');
      break;
    }
    case 'trans': {
      head = 'The angle sets the force.';
      if (st.minTrans !== null)
        lines.push('Your worst transmission angle over the cycle is ' + deg(st.minTrans) +
          '. Only sin μ of the coupler’s push turns the rocker — at ' + deg(st.minTrans) + ' that is ' +
          Math.round(Math.sin(st.minTrans / R2D) * 100) + '%.');
      lines.push('The rest goes into the pin and its post. This is why an arm stalls at one end of its travel and not the other, and why a bigger motor is the expensive fix.');
      book.push('trans', 'ma');
      break;
    }
    case 'wrist': {
      head = 'The ratio sets the hand.';
      if (L.wrist)
        lines.push('Belt ratio k = ' + n2(L.wrist.k) + ' with a ' + deg(L.wrist.off * R2D) +
          ' offset: the hand turns ' + n2(L.wrist.k) + '× the coupler angle' +
          (Math.abs(L.wrist.k) < 0.02 ? ' — which is to say it does not turn at all, it holds one world angle.' : '.'));
      if (st.tilt !== null) lines.push('Worst tilt over the cycle: ' + n1(st.tilt) + '°, from one belt instead of a second set of bars.');
      book.push('wrist', 'parallel');
      break;
    }
    default: {
      head = 'All of it at once.';
      lines.push('Every goal on this machine held for a whole cycle — not at a lucky instant.');
      if (st.grashof) lines.push('s + l = ' + n1(st.grashof.sum) + ' vs p + q = ' + n1(st.grashof.other) + ' (' + st.grashof.type + ').');
      if (st.minTrans !== null) lines.push('Worst transmission angle ' + deg(st.minTrans) + '.');
      book.push('fourbar', 'grashof', 'trans');
    }
  }
  return { head, lines, book };
}

/** which handbook entries this level puts in front of the player */
export function entriesFor(L: Level): string[] {
  const out: string[] = ['pin'];
  if (L.kind === 'fourbar') out.push('fourbar', 'coupler', 'ground', 'crank', 'rocker');
  if (L.kind === 'crank' || L.kind === 'chain') out.push('crank', 'ground');
  if (L.kind === 'slider') out.push('slider', 'crank', 'coupler');
  if (L.cp) out.push('couplercurve');
  if (L.wrist) out.push('wrist');
  L.math.forEach((k) => { if (entry(k)) out.push(k); });
  if (L.concept === 'parallel') out.push('parallel');
  if (entry(L.concept)) out.push(L.concept);
  return out.filter((k, i) => out.indexOf(k) === i && !!entry(k));
}
