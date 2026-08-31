# Art track — prompts and contracts

Every piece of art in the game is regenerable from this file. Each entry keeps
the prompt it was made from, the size, and the **contract** — the numbers the
renderer relies on. Change a contract number and the renderer changes with it.

Until Stage 6 these are procedural placeholders written by
`tools/make_placeholder_art.py`; they exist so the renderer consumes real
sprite dimensions from day one and the painted versions are a file swap.
Regenerate the placeholders with:

    python3 tools/make_placeholder_art.py

## Style bible (to produce during Stages 1–2)

Painted storybook, soft light, textured brushwork, warm workshop,
Ghibli-adjacent. Palette anchored on v1's warm terracotta / oak / sage so old
screenshots still rhyme. Boards to produce: terrain-map concept, diorama,
parts (all six materials as bar sprites: caps + tileable shaft + broken
halves), hardware, the four power sources, UI paper.

## `public/art/bar.png` — the link

- **Size** 192 × 48, transparent outside the rod's silhouette.
- **Contract** horizontal three-slice: the left and right 24 px (12.5 % of the
  width, `BAR_CAP_FRACTION` in `src/render/scene.ts`) are the painted caps and
  never stretch; everything between them tiles along the bar's length. The rod
  must be vertically centred and fill the full 48 px height, with the
  semicircular cap centred on the sprite's own end.
- **Contract** drawn in greyscale/near-white: the renderer tints it per part
  (terracotta crank, oak coupler, sage rocker) and will tint it per material
  from Stage 3. Shading runs *across* the bar — that cross-axis gradient is
  what makes a flat rectangle read as a turned rod once it rotates.
- **Prompt** *A single painted wooden rod seen straight on, horizontal, warm
  oak, soft brushwork, rounded ends, gentle grain running along its length, lit
  from above so the upper third is bright and the lower edge falls into shadow,
  storybook illustration, flat background, no perspective.*

## `public/art/pin.png` — the joint

- **Size** 48 × 48, transparent outside the circle.
- **Contract** drawn in its own colour (brass) — not tinted. The light comes
  from the upper left, matching `SUN` in `src/render/scene.ts`.
- **Prompt** *A small brass pin head seen face on, painted, warm highlights on
  the upper left, deep bronze in the lower right, a soft specular dot,
  storybook illustration, flat background.*

## Still to come

Bars for the six materials (balsa → steel), broken halves, the four power
sources, the joint hardware set, UI paper for cards and the handbook, and the
terrain map with its three fog states.
