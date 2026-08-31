import { describe, it, expect } from 'vitest';
import * as Themes from '../src/themes';
import * as LV from '../src/levels';

describe('the valley', () => {
  it('every place can be walked to from the first', () => {
    const reach: Record<string, number> = { workshop: 1 };
    let changed = true;
    while (changed) {
      changed = false;
      Themes.LIST.forEach((t) => {
        if (reach[t.key]) return;
        for (let i = 0; i < t.from.length; i++)
          if (reach[t.from[i]]) { reach[t.key] = 1; changed = true; return; }
      });
    }
    const unreachable = Themes.LIST.filter((t) => !reach[t.key]).map((t) => t.key);
    expect(unreachable, unreachable.join(', ')).toHaveLength(0);
  });

  it('no place is its own prerequisite', () => {
    expect(Themes.LIST.filter((t) => t.from.indexOf(t.key) >= 0)).toHaveLength(0);
  });

  it('every challenge has its own real-world framing', () => {
    const missing: string[] = [];
    Themes.LIST.forEach((t) => {
      t.concepts.forEach((c, n) => {
        let seen = 0;
        for (let k = 0; k < n; k++) if (t.concepts[k] === c) seen++;
        if (!Themes.framing(t, c, seen)) missing.push(t.key + '/' + c);
      });
    });
    expect(missing, missing.join(', ')).toHaveLength(0);
  });

  it('every place has a backdrop the renderer can draw', () => {
    /* Stronger than v1's "a prop function exists": run it through a recording
       painter and check it emits shapes, all of them primitives the pixi
       adapter actually implements. */
    const CAN_DRAW = ['rect', 'line', 'circle', 'ellipse', 'path'];
    const bad: string[] = [];
    Themes.LIST.forEach((t) => {
      const tags: string[] = [];
      Themes.drawProp(t, { draw: (tag) => { tags.push(tag); } }, 0);
      if (!tags.length) bad.push(t.key + ': nothing drawn');
      tags.forEach((g) => { if (CAN_DRAW.indexOf(g) < 0) bad.push(t.key + ': cannot draw <' + g + '>'); });
    });
    expect(bad, bad.join(', ')).toHaveLength(0);
  });

  it('every framing names a mechanism that exists', () => {
    const bad: string[] = [];
    Themes.LIST.forEach((t) => {
      t.concepts.forEach((c) => { if (!LV.conceptAt(c)) bad.push(t.key + '/' + c); });
    });
    expect(bad, bad.join(', ')).toHaveLength(0);
  });
});
