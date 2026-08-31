/* The shader itself needs a GPU to check. The knob table does not, and that is
   where a silent mistake hides: a knob added to Grade but never wired to a
   uniform looks exactly like a knob with no visible effect. */
import { describe, it, expect } from 'vitest';
import { GRADE, uniformValues, type Grade } from '../src/render/grade';

describe('grade knobs', () => {
  it('every knob reaches a uniform', () => {
    const base = uniformValues(GRADE);
    for (const k of Object.keys(GRADE) as (keyof Grade)[]) {
      const moved = uniformValues({ ...GRADE, [k]: k === 'shadow' || k === 'light'
        ? GRADE[k] ^ 0x336699 : GRADE[k] + 0.37 });
      expect(JSON.stringify(moved), `${k} moves nothing`).not.toBe(JSON.stringify(base));
    }
  });
  it('tints arrive as 0..1 rgb', () => {
    const s = uniformValues({ ...GRADE, shadow: 0x804000 }).uShadow as Float32Array;
    expect(s.length).toBe(3);
    expect(s[0]).toBeCloseTo(128 / 255, 5);
    expect(s[1]).toBeCloseTo(64 / 255, 5);
    expect(s[2]).toBe(0);
  });
});
