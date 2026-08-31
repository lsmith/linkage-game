/* grade.ts — one pass over the whole stage that makes mixed-source art agree.

   Sprites from a generator, tileable textures from a photo library and vector
   props drawn in code will never share a palette or a light. They do not have
   to: everything lands in one world if one filter runs over all of it. Five
   knobs, in the order they matter — split tone, contrast/saturation, vignette,
   paper grain.

   ponytail: GLSL only, so this is the WebGL path. pixi's Application defaults
   to WebGL; add a gpuProgram here if the project ever asks for WebGPU. */

import { Color, Filter, GlProgram, UniformGroup, defaultFilterVert } from 'pixi.js';

export interface Grade {
  /** how far towards the split tone — the whole painted read lives here */
  warmth: number;
  contrast: number;
  saturation: number;
  /** corner falloff, 0 none, 1 corners to black */
  vignette: number;
  /** paper tooth amplitude */
  grain: number;
  /** tint the darks take. 0x808080 is neutral; cool violet reads as painted shadow */
  shadow: number;
  /** tint the lights take. warm cream is the sun the scene never actually has */
  light: number;
}

export const GRADE: Grade = {
  warmth: 0.45,
  contrast: 1.06,
  saturation: 0.97,
  vignette: 0.34,
  grain: 0.055,
  shadow: 0x6e6a86,
  light: 0x928778,
};

const FRAG = `
in vec2 vTextureCoord;
out vec4 finalColor;

uniform sampler2D uTexture;
uniform vec3 uShadow;
uniform vec3 uLight;
uniform float uWarmth;
uniform float uContrast;
uniform float uSaturation;
uniform float uVignette;
uniform float uGrain;
uniform vec2 uCanvas;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

void main(void) {
  vec4 src = texture(uTexture, vTextureCoord);
  if (src.a < 0.0001) { finalColor = src; return; }
  vec3 c = src.rgb / src.a;              /* pixi hands filters premultiplied colour */

  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = mix(vec3(l), c, uSaturation);
  c = (c - 0.5) * uContrast + 0.5;
  /* split tone: darks take one tint, lights the other. mid-grey tints are a no-op */
  c = mix(c, c * mix(uShadow, uLight, l) * 2.0, uWarmth);

  /* aspect-corrected so r is 0 at the centre and 1 in the corners on any window */
  vec2 asp = vec2(max(uCanvas.x / uCanvas.y, 1.0), max(uCanvas.y / uCanvas.x, 1.0));
  float r = length((vTextureCoord - 0.5) * asp) / (0.5 * length(asp));
  c *= mix(1.0, smoothstep(1.0, 0.35, r), uVignette);

  /* static, screen-space, two octaves: paper tooth rather than film grain.
     ponytail: a padded filter region shifts this a pixel or two off true
     screen space. Invisible at this amplitude; pass uOutputFrame if it ever is not. */
  vec2 px = vTextureCoord * uCanvas;
  float n = hash(floor(px)) * 0.62 + hash(floor(px / 3.0) + 31.0) * 0.38 - 0.5;
  c += n * uGrain * (0.4 + 0.6 * (1.0 - abs(l * 2.0 - 1.0)));   /* tooth reads in the midtones */

  finalColor = vec4(clamp(c, 0.0, 1.0) * src.a, src.a);
}
`;

const rgb = (hex: number): Float32Array => {
  const [r, g, b] = new Color(hex).toArray();
  return new Float32Array([r, g, b]);
};

const TYPES: Record<string, 'f32' | 'vec2<f32>' | 'vec3<f32>'> = {
  uShadow: 'vec3<f32>', uLight: 'vec3<f32>', uWarmth: 'f32', uContrast: 'f32',
  uSaturation: 'f32', uVignette: 'f32', uGrain: 'f32', uCanvas: 'vec2<f32>',
};

/** knobs -> shader. Pure, so the one thing worth checking is checkable: a knob
    that never reaches a uniform looks exactly like a knob with no effect. */
export function uniformValues(g: Grade): Record<string, number | Float32Array> {
  return {
    uShadow: rgb(g.shadow), uLight: rgb(g.light),
    uWarmth: g.warmth, uContrast: g.contrast, uSaturation: g.saturation,
    uVignette: g.vignette, uGrain: g.grain,
  };
}

export class GradeFilter extends Filter {
  readonly grade: Grade;

  constructor(o: Partial<Grade> = {}) {
    const init = { ...uniformValues({ ...GRADE, ...o }), uCanvas: new Float32Array([1, 1]) };
    super({
      glProgram: new GlProgram({ vertex: defaultFilterVert, fragment: FRAG, name: 'grade' }),
      resources: {
        gradeUniforms: new UniformGroup(Object.fromEntries(
          Object.entries(init).map(([k, value]) => [k, { value, type: TYPES[k] }]))),
      },
    });
    this.grade = { ...GRADE, ...o };
  }

  private get u(): Record<string, number | Float32Array> {
    return (this.resources.gradeUniforms as UniformGroup).uniforms as Record<string, number | Float32Array>;
  }

  /** merge a partial set of knobs and push them at the shader */
  set(o: Partial<Grade>): this {
    Object.assign(this.grade, o);
    const u = this.u;
    for (const [k, v] of Object.entries(uniformValues(this.grade))) {
      if (v instanceof Float32Array) (u[k] as Float32Array).set(v);
      else u[k] = v;
    }
    return this;
  }

  /** css pixels: sets the grain scale and keeps the vignette round */
  resize(w: number, h: number): this {
    (this.u.uCanvas as Float32Array).set([w, h]);
    return this;
  }
}
