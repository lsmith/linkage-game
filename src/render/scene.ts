/* scene.ts — the diorama. Every drawing primitive lives here; nothing in this
   file knows what a linkage is.

   v1 drew the whole scene as SVG nodes rebuilt each frame. This is the pixi
   port: one Container per depth layer, each holding a persistent Graphics for
   vector work plus a pool of sprites. Bars are three-slice sprites — two
   painted caps and a tileable shaft stretched to length — so a link of any
   length is one texture, and Stage 6 swaps the texture rather than the code.

   The 3D read still comes from three cheap tricks, not a renderer: shading
   runs across the bar and turns with it, everything casts a soft skewed shadow
   onto the ground plane, and the scene recedes through depth layers with
   falling contrast. */

import { Application, Assets, Container, Graphics, GraphicsPath, NineSliceSprite, Sprite, Texture } from 'pixi.js';
import type { Vec } from '../geom';
import * as G from '../geom';
import { mkrng } from '../levels';
import type { Painter, Palette } from '../themes';

/* ---------- the sun, and what it does to everything ---------- */
export const SUN = { x: -0.55, y: 1 };   /* direction light arrives from */
const SKEW = 0.30;                       /* how far a shadow leans per unit of height */
const FLAT = 0.015;                      /* how much height survives on the ground plane */

export function proj(p: Vec, gy: number): Vec {
  const h = p.y - gy;
  return { x: p.x + h * SKEW, y: gy + h * FLAT };
}
export function shade(h: number): number { return Math.max(0.10, 0.34 - h * 0.010); }

/* ---------- sprite dimensions come from the textures, never from here ------ */
/* The nine-slice cap is the painted end of the rod; everything between the two
   caps tiles. Recorded in assets/prompts.md so a regenerated bar still fits. */
const BAR_CAP_FRACTION = 0.125;          /* of the texture width */
let TEX: { bar: Texture; pin: Texture };

export async function loadArt(base = './art/'): Promise<void> {
  const [bar, pin] = await Promise.all([
    Assets.load<Texture>(base + 'bar.png'),
    Assets.load<Texture>(base + 'pin.png'),
  ]);
  TEX = { bar, pin };
}

/* ---------- layers ---------- */
/* Within a layer the Graphics renders behind that layer's sprites, which is
   the order the scene wants anyway: posts and rails behind bars, trails behind
   ghosts. Both are pooled — nothing is allocated per frame after warm-up. */
export class Layer {
  readonly view = new Container();
  readonly g = new Graphics();
  private pool: { kind: string; obj: Container }[] = [];
  private used = 0;

  constructor() { this.view.addChild(this.g); }

  reset(): void {
    this.g.clear();
    for (let i = 0; i < this.used; i++) this.pool[i].obj.visible = false;
    this.used = 0;
  }
  /** Next pooled slot, growing the pool on demand. `kind` matters: the draw
      order changes between levels, and a bar handed back where a pin was is a
      silent nonsense rather than a crash. */
  take(kind: string, make: () => Container): Container {
    let slot = this.pool[this.used];
    if (!slot) {
      slot = { kind, obj: make() };
      this.pool.push(slot);
      this.view.addChild(slot.obj);
    } else if (slot.kind !== kind) {
      const at = this.view.getChildIndex(slot.obj);
      slot.obj.destroy({ children: true });
      slot = { kind, obj: make() };
      this.pool[this.used] = slot;
      this.view.addChildAt(slot.obj, at);
    }
    slot.obj.visible = true;
    this.used++;
    return slot.obj;
  }
}

export type LayerName = 'far' | 'ground' | 'props' | 'shadow' | 'path' | 'gates'
                      | 'link' | 'tool' | 'grab' | 'front';
const ORDER: LayerName[] = ['far', 'ground', 'props', 'shadow', 'path', 'gates',
                            'link', 'tool', 'grab', 'front'];

export const layers = {} as Record<LayerName, Layer>;
let app: Application;
let world: Container;
export function stage(): Application { return app; }

export async function init(host: HTMLElement): Promise<void> {
  app = new Application();
  await app.init({ resizeTo: host, backgroundAlpha: 0, antialias: true, autoDensity: true,
                   resolution: window.devicePixelRatio || 1 });
  host.appendChild(app.canvas);
  world = new Container();
  app.stage.addChild(world);
  ORDER.forEach((n) => {
    const l = new Layer();
    layers[n] = l;
    world.addChild(l.view);
  });
  await loadArt();
}

export function size(): { w: number; h: number } {
  return { w: app.screen.width, h: app.screen.height };
}

/** world -> screen. y is up in world coordinates and down on screen. */
export function setCamera(s: number, tx: number, ty: number): void {
  world.position.set(tx, ty);
  world.scale.set(s, -s);
}
export function screenToWorld(clientX: number, clientY: number): Vec {
  const r = app.canvas.getBoundingClientRect();
  return {
    x: (clientX - r.left - world.position.x) / world.scale.x,
    y: (clientY - r.top - world.position.y) / world.scale.y,
  };
}
/** world -> CSS pixels inside the host element, for DOM labels over the canvas */
export function worldToScreen(p: Vec): Vec {
  return {
    x: p.x * world.scale.x + world.position.x,
    y: p.y * world.scale.y + world.position.y,
  };
}
/** the scenery layers ride on the ground plane, wherever that ended up */
export function setGroundLine(gy: number): void {
  (['far', 'ground', 'props', 'front'] as LayerName[]).forEach((n) => { layers[n].view.y = gy; });
}
/** a few units of drift on the far hills, so the diorama has some depth to it */
export function setParallax(dx: number, dy: number): void {
  layers.far.view.x = dx;
  layers.far.view.pivot.y = dy;
}

/* ---------- bars ---------- */
/* The container's y scale is negative on purpose: it cancels the world
   container's y flip, so inside the box it is ordinary screen space — x along
   the bar towards Q, y down. Rotating by -a in the flipped frame instead puts
   the far end at the reflection of Q about the horizontal through P, which is
   how every bar came to be drawn mirrored for two stages.

   That decision lives in `frameBar` alone so it can be checked: box-local
   (len·H/w, 0) must land exactly on Q, and box-local -y must point at the sky.
   `test/render.test.ts` asserts both against the solver's own answer, through
   real pixi transforms. A placement nothing compares against is the bug. */
export function frameBar(box: Container, P: Vec, Q: Vec, w: number, texH: number): void {
  box.position.set(P.x, P.y);
  box.rotation = Math.atan2(Q.y - P.y, Q.x - P.x);
  box.scale.set(w / texH, -w / texH);
}

/* A rod: the three-slice sprite in the frame above, flipped so its lit face
   keeps pointing at the sky however the bar swings. The sprite lives in
   texture pixels inside a scaled container — sizing it in world units instead
   would collapse the painted caps on any short link. */
export function rod(layer: Layer, P: Vec, Q: Vec, w: number, tint: number,
                    opt?: { ghost?: boolean; alpha?: number }): void {
  const dx = Q.x - P.x, dy = Q.y - P.y, len = Math.hypot(dx, dy);
  if (len < 1e-6) return;
  const a = Math.atan2(dy, dx);
  const flip = Math.abs(G.wrap(a)) > Math.PI / 2 ? -1 : 1;
  const H = TEX.bar.height, cap = TEX.bar.width * BAR_CAP_FRACTION;

  const box = layer.take('bar', () => {
    const c = new Container();
    const s = new NineSliceSprite({ texture: TEX.bar, leftWidth: cap, rightWidth: cap,
                                    topHeight: 0, bottomHeight: 0 });
    c.addChild(s);
    return c;
  });
  const spr = box.children[0] as NineSliceSprite;
  const px = H / w;                      /* world units -> texture pixels */
  frameBar(box, P, Q, w, H);
  spr.x = -H / 2;
  spr.width = len * px + H;
  spr.height = H;
  spr.scale.y = flip;
  spr.y = (-H / 2) * flip;
  spr.tint = opt && opt.ghost ? 0x6a5233 : tint;
  spr.alpha = opt && opt.ghost ? 0.3 : (opt && opt.alpha !== undefined ? opt.alpha : 1);
}

export function rodShadow(layer: Layer, P: Vec, Q: Vec, w: number, gy: number): void {
  const p = proj(P, gy), q = proj(Q, gy);
  layer.g.moveTo(p.x, p.y).lineTo(q.x, q.y)
    .stroke({ color: 0x46351f, width: w * 1.1, cap: 'round',
              alpha: shade((P.y + Q.y) / 2 - gy) });
}

/* ---------- joints ---------- */
export function pin(layer: Layer, p: Vec, r: number): void {
  const spr = layer.take('pin', () => new Sprite(TEX.pin)) as Sprite;
  spr.anchor.set(0.5);
  spr.position.set(p.x, p.y);
  spr.scale.set(r * 2 / TEX.pin.width);
  spr.scale.y *= -1;                     /* undo the world flip: light stays top-left */
  spr.alpha = 1;
}

/* A grounded pivot is a post standing in the grass, not a triangle. */
export function post(layer: Layer, p: Vec, gy: number): void {
  const g = layer.g;
  g.ellipse(p.x + 0.3, gy + 0.05, 1.0, 0.3).fill({ color: 0x4a3a22, alpha: 0.22 });
  g.roundRect(p.x - 0.33, gy + 0.15, 0.66, Math.max(0.1, p.y - gy - 0.15), 0.2)
    .fill({ color: 0x9a7648 });
  g.roundRect(p.x - 0.33, gy + 0.15, 0.24, Math.max(0.1, p.y - gy - 0.15), 0.12)
    .fill({ color: 0xcfae7c, alpha: 0.55 });
  g.ellipse(p.x, gy + 0.16, 0.82, 0.28).fill({ color: 0x7fa257 });
  g.ellipse(p.x, gy + 0.24, 0.66, 0.2).fill({ color: 0x9dbd6d });
}

/* ---------- the thing you are steering ---------- */
export function lantern(layer: Layer, p: Vec, r: number): void {
  const g = layer.g;
  g.circle(p.x, p.y, r * 6.5).fill({ color: 0xffbe63, alpha: 0.10 });
  g.circle(p.x, p.y, r * 3.2).fill({ color: 0xffd98a, alpha: 0.16 });
  g.circle(p.x, p.y, r * 1.5).fill({ color: 0xffe9a8, alpha: 0.3 });
  g.circle(p.x, p.y, r).fill({ color: 0xffe9a8 });
  g.circle(p.x, p.y, r * 0.62).fill({ color: 0xfffdf0 });
  g.circle(p.x - r * 0.2, p.y + r * 0.24, r * 0.2).fill({ color: 0xffffff });
}

/* ---------- rings to thread ---------- */
export function ring(layer: Layer, z: { x: number; y: number; r: number }, hit: boolean, t: number): void {
  const g = layer.g;
  const y = z.y + Math.sin(t * 0.0016 + z.x * 0.9) * 0.11;
  g.circle(z.x, y, z.r * 2.2).fill({ color: hit ? 0xa8e37a : 0xffd980, alpha: 0.14 });
  g.circle(z.x, y - 0.07, z.r).stroke({ color: hit ? 0x3f7a2c : 0xa8781f, width: 0.26 });
  g.circle(z.x, y, z.r).stroke({ color: hit ? 0xb6e88a : 0xffdf9b, width: 0.15 });
  const n = 5;
  for (let i = 0; i < n; i++) {
    const a = t * 0.0009 + i / n * Math.PI * 2 + z.x;
    const rr = z.r * (1.42 + Math.sin(t * 0.002 + i) * 0.1);
    g.circle(z.x + Math.cos(a) * rr, y + Math.sin(a) * rr * 0.85, 0.075)
      .fill({ color: hit ? 0xd6f5b4 : 0xffe9b8,
              alpha: 0.35 + 0.45 * (0.5 + 0.5 * Math.sin(t * 0.003 + i * 2)) });
  }
}

export function holdZone(layer: Layer, z: { x: number; y: number; r: number }, done: boolean): void {
  const g = layer.g;
  g.circle(z.x, z.y, z.r * 2.0).fill({ color: done ? 0xa8e37a : 0xffd980, alpha: 0.16 });
  dashedCircle(g, z.x, z.y, z.r, done ? 0x5f9e4a : 0xb98a2e, 0.16, 14);
}

/** A dashed polyline, for the boundaries that are rules rather than walls -
    a solid outline round the frame perimeter reads as a physical box. */
export function dashed(g: Graphics, pts: Vec[], color: number, width: number, dash: number): void {
  let carry = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], b = pts[i];
    const len = G.dist(a, b);
    for (let t = carry; t < len; t += dash * 2) {
      const t1 = Math.min(len, t + dash);
      g.moveTo(a.x + (b.x - a.x) * t / len, a.y + (b.y - a.y) * t / len);
      g.lineTo(a.x + (b.x - a.x) * t1 / len, a.y + (b.y - a.y) * t1 / len);
      carry = t + dash * 2 - len;
    }
  }
  g.stroke({ color, width, cap: 'round' });
}

export function dashedCircle(g: Graphics, cx: number, cy: number, r: number,
                             color: number, width: number, n: number): void {
  /* pixi has no dash array; short arcs are cheaper than importing one */
  for (let i = 0; i < n; i++) {
    const a0 = i / n * G.TAU, a1 = a0 + (G.TAU / n) * 0.55;
    g.moveTo(cx + Math.cos(a0) * r, cy + Math.sin(a0) * r);
    g.arc(cx, cy, r, a0, a1);
  }
  g.stroke({ color, width, cap: 'round' });
}

/* ---------- ground ---------- */
const GREENS = [0x6f9451, 0x7fa257, 0x8cb063, 0x688c4b, 0x9abd6f];

export function ground(layer: Layer, x0: number, x1: number, seed: number, pal: Palette): void {
  const g = layer.g, rng = mkrng(seed >>> 0), w = x1 - x0;
  g.rect(x0, -60, w, 60).fill({ color: pal.soil[0] });
  g.rect(x0, -9, w, 9).fill({ color: pal.soil[1] });
  g.rect(x0, -0.7, w, 0.7).fill({ color: pal.grass[1] });
  /* the grass does not end in a ruled line - it crumbles into the soil */
  g.moveTo(x0, -0.7);
  for (let cx = x0; cx < x1; cx += 0.7)
    g.quadraticCurveTo(cx + 0.35, -0.7 - 0.16 - rng() * 0.34, Math.min(cx + 0.7, x1), -0.72);
  g.lineTo(x1, -0.7).lineTo(x1, 0).lineTo(x0, 0).fill({ color: pal.grass[1] });
  /* pebbles and roots so the cut face is not a flat band */
  for (let i = 0; i < Math.max(8, w * 0.9); i++) {
    const px = x0 + rng() * w, py = -0.9 - rng() * 5.5, pr = 0.1 + rng() * 0.2;
    g.ellipse(px, py, pr * 1.5, pr).fill({ color: rng() > 0.5 ? 0x9c7852 : 0x775737, alpha: 0.55 });
  }
  /* the lit lip where grass meets air */
  g.rect(x0, -0.13, w, 0.16).fill({ color: pal.grass[0], alpha: 0.85 });
  for (let i = 0; i < w * 3.4; i++) tuft(g, x0 + rng() * w, 0.75 + rng() * 0.75, rng);
  for (let i = 0; i < w * 0.34; i++) flower(g, x0 + rng() * w, rng);
}

function tuft(g: Graphics, x: number, s: number, rng: () => number): void {
  const n = 3 + ((rng() * 3) | 0);
  for (let i = 0; i < n; i++) {
    const lean = (rng() - 0.5) * 1.15 * s, h = (0.4 + rng() * 0.62) * s;
    const x0 = x + (rng() - 0.5) * 0.55 * s;
    g.moveTo(x0, 0).quadraticCurveTo(x0 + lean * 0.35, h * 0.62, x0 + lean, h)
      .stroke({ color: GREENS[(rng() * GREENS.length) | 0], width: 0.085 * s, cap: 'round' });
  }
}
const PETALS = [0xf6e2a0, 0xf2c4d0, 0xe9eef2, 0xf7d08a, 0xdcd0ee];
function flower(g: Graphics, x: number, rng: () => number): void {
  const h = 0.55 + rng() * 0.6, c = PETALS[(rng() * PETALS.length) | 0];
  g.moveTo(x, 0).quadraticCurveTo(x + 0.14, h * 0.6, x, h)
    .stroke({ color: 0x6d8f4e, width: 0.07, cap: 'round' });
  for (let i = 0; i < 5; i++) {
    const a = i / 5 * Math.PI * 2;
    g.circle(x + Math.cos(a) * 0.12, h + Math.sin(a) * 0.12, 0.1).fill({ color: c });
  }
  g.circle(x, h, 0.07).fill({ color: 0xf0b429 });
}

/* ---------- distance ---------- */
export function backdrop(layer: Layer, x0: number, x1: number, seed: number, pal: Palette): void {
  const g = layer.g, rng = mkrng((seed >>> 0) ^ 0x9e37), w = x1 - x0;
  hills(g, x0, x1, 6.5, pal.far, 0.55, rng);
  hills(g, x0, x1, 3.9, pal.mid, 0.8, rng);
  for (let i = 0; i < w * 0.09; i++) bush(g, x0 + rng() * w, 0.9 + rng() * 1.5, pal.bush, rng);
}
function hills(g: Graphics, x0: number, x1: number, h: number, col: string,
               op: number, rng: () => number): void {
  let x = x0;
  const w = x1 - x0;
  g.moveTo(x0, 0);
  while (x < x1) {
    const step = w * (0.16 + rng() * 0.16), top = h * (0.5 + rng() * 0.7);
    g.quadraticCurveTo(x + step * 0.5, top, Math.min(x + step, x1), h * 0.16);
    x += step;
  }
  g.lineTo(x1, 0).fill({ color: col, alpha: op });
}
function bush(g: Graphics, x: number, s: number, col: string, rng: () => number): void {
  for (let i = 0; i < 4; i++)
    g.ellipse(x + (rng() - 0.5) * s * 1.5, s * (0.3 + rng() * 0.5),
              s * (0.5 + rng() * 0.4), s * (0.4 + rng() * 0.3)).fill({ color: col, alpha: 0.9 });
}
export function foreground(layer: Layer, x0: number, x1: number, seed: number): void {
  const g = layer.g, rng = mkrng((seed >>> 0) ^ 0x51ed), w = x1 - x0;
  for (let i = 0; i < w * 0.3; i++) tuft(g, x0 + rng() * w, 1.5 + rng() * 1.1, rng);
}

/* ---------- traced path ---------- */
export function trail(layer: Layer, pts: Vec[], closed: boolean,
                      opt: { outer?: number; core?: number; w?: number; outerOp?: number; coreOp?: number }): void {
  if (pts.length < 2) return;
  const g = layer.g, w = opt.w || 0.34;
  const draw = () => {
    g.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
    if (closed) g.lineTo(pts[0].x, pts[0].y);
  };
  draw();
  g.stroke({ color: opt.outer === undefined ? 0xa07749 : opt.outer, width: w,
             cap: 'round', join: 'round', alpha: opt.outerOp === undefined ? 0.28 : opt.outerOp });
  draw();
  g.stroke({ color: opt.core === undefined ? 0xffeec4 : opt.core, width: w * 0.32,
             cap: 'round', join: 'round', alpha: opt.coreOp === undefined ? 0.72 : opt.coreOp });
}

/* ---------- backdrop props ----------
   The placeholder props were authored as SVG primitives; this is the adapter
   that lets themes.ts stay DOM-free. Stage 6 replaces the lot with painted
   sprites and this goes with them. */
export function painter(layer: Layer): Painter {
  const g = layer.g;
  const num = (v: unknown, d = 0) => (v === undefined ? d : Number(v));
  return {
    draw(tag, at) {
      const fill = at.fill as string | undefined;
      const stroke = at.stroke as string | undefined;
      const width = num(at['stroke-width'], 0.08);
      const alpha = num(at.opacity, 1);
      if (tag === 'rect') {
        g.roundRect(num(at.x), num(at.y), num(at.width), num(at.height), num(at.rx));
      } else if (tag === 'line') {
        g.moveTo(num(at.x1), num(at.y1)).lineTo(num(at.x2), num(at.y2));
      } else if (tag === 'circle') {
        g.circle(num(at.cx), num(at.cy), num(at.r));
      } else if (tag === 'ellipse') {
        g.ellipse(num(at.cx), num(at.cy), num(at.rx), num(at.ry));
      } else if (tag === 'path') {
        g.path(new GraphicsPath(String(at.d)));
      } else return;
      if (fill && fill !== 'none') g.fill({ color: fill, alpha });
      if (stroke && stroke !== 'none') g.stroke({ color: stroke, width, alpha, cap: 'round', join: 'round' });
    },
  };
}
