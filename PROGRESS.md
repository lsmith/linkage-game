# Linkages — progress

Read `BUILD_PROMPT_V2.md` first: it is the spec, and it supersedes
`v1/BUILD_PROMPT.md`. This file is the running log — where the build has got
to, what was decided, and what to do next.

**Stage 1 (Build / Test / Inspect + naming) is done and wants a playtest.**
Do not start Stage 1.5 (Construction) until the owner has played it.

**The action model is settled (owner direction, 2026-08-30): construction and
transport goals.** Players build the machine from a tray of parts with
quantity limits — place, configure within per-type constraint ranges, connect
to each other and to a motive source, hit Go — and every goal is a journey:
move payload(s) from a start position to end position(s), possibly through
waypoints. Build mode gains a blueprint **Plan view** — numbers and numeric
editing live only there (the Challenge view configures by direct
manipulation, no figures shown), Plan edits snap to the grid and to angle
increments with Option held to suspend, and Plan is unlocked early by a
short tutorial set rather than available from level one. Build's painted
skin is the **Challenge view** (`challenge` in code) — never named in the
UI, whose header shows the challenge's own title; "Bench" is retired.
`BUILD_PROMPT_V2.md`
specs it all — "The core loop", "Challenges: the transport goal model", "The
difficulty palette" — and the stage list changed: **Stage 1.5 (Construction)
now sits between Stage 1 and dynamics**, numbered fractionally so every
existing "Stage N" reference in `src/` and the seam table stays true; Stage 4
grew Plan view, Stage 5 grew the adversity content. **This project is not
under version control and two sessions may be editing `src/` at once** —
check for unexpected changes before a large edit, and prefer small ones.

**Every stage now ends with the `stage-reviewer` agent before the playtest**
(`.claude/agents/stage-reviewer.md`). It strips comments that assert what the
code does, then hunts for a quantity derived twice with nothing comparing the
derivations. It has not yet been run against Stages 0 and 1; that is the first
thing to do once the action-model rework lands and `src/` is quiet.

    npm install
    npm run dev        # http://localhost:8731
    npm run test       # all green (47 checks: 34 port, 9 Stage 1, 4 renderer seam)
    npm run typecheck
    npm run build      # dist/

## Stage checklist

| stage | what | state |
|---|---|---|
| 0 | Vite + TS + pixi + vitest; port geom, levels, themes, skills, map; pixi renderer skeleton; localStorage | done |
| 1 | Build / Test / Inspect, sustained-window goals, naming, handbook | **done — awaiting playtest** |
| 1.5 | Construction: tray, place/configure/connect, transport goals, generator disassembly | next |
| 2 | 1-DOF dynamics, power sources, multi-mechanism power routing, launches, time | |
| 3 | Statics, materials, breakage, damage events | |
| 4 | Path Visualizer + Guess the Path + Plan view | |
| 5 | Terrain map, budgets, economy, curriculum remap, adversity (5a/5b) | |
| 5.5 | Isometric presentation: plane embedding, pan camera, face-on editing swing | |
| 6 | Art production (isometric scenes) | |

## What Stage 0 did

Everything v1 could do, on the new stack. Every level type plays: crank, the
loose chain (RUN / CLOSE THE LOOP), four-bar, Grashof, parallelogram, coupler
curve, slider-crank, over-centre, transmission, virtual four-bar, capstone.
Joint dragging, sliders, hints, skills, side quests, the map, practice mode and
saves all came across.

v1 behaviour was deliberately preserved at that point — the machine ran
continuously and goals were judged live. Stage 1 replaced that.

### Files

| file | what it is |
|---|---|
| `src/geom.ts` | closed-form linkage maths, fully typed. Circle intersections, branch tracking, Grashof, transmission angle, mechanical advantage. Ground truth for *where* every joint is. Knows nothing about the game. |
| `src/levels.ts` | one generator per mechanism, plus goal evaluation. Knows nothing about the DOM. |
| `src/themes.ts` | the twelve places, palettes, backdrop props and real-world framings. No DOM — props draw through a `Painter` the renderer supplies. |
| `src/skills.ts` | proficiency, the forgetting curve, stamping a learned pattern down. |
| `src/state.ts` | the save. localStorage; the export/import save-string is a Stage 5 job. |
| `src/render/scene.ts` | the pixi diorama: layers, three-slice bars, pin sprites, shadows, ground, hills, rings, trails. Knows nothing about linkages. |
| `src/ui/map.ts` | the valley screen — fog of war, side-quest nodes, the skill shelf. DOM SVG. |
| `src/ui/icons.ts` | the mechanism glyphs, as SVG paths. Panel/map only, never the diorama. |
| `src/game.ts` | orchestration: modes, rendering, dragging, panel, progression. |
| `index.html`, `src/style.css` | shell. Sky, sun and vignette are CSS behind and over the canvas. |
| `test/*.test.ts` | 47 assertions over geometry, generators, the theme graph, the forgetting curve, the observation window, the handbook copy, and the renderer checked against the solver. |
| `tools/make_placeholder_art.py` | writes the placeholder sprites into `public/art/`. |
| `assets/prompts.md` | the art track: prompts and the contracts the renderer relies on. |
| `v1/` | the whole v1 build, kept for reference. Nothing imports it. |

### Stage 0 decisions

- **v1 moved to `v1/` rather than being deleted.** Its `test.html` is the
  reference for what the ported self-checks used to assert.
- **The 32 v1 self-checks are all present, plus two.** "Every place has a
  backdrop" got stronger: it now runs each prop through a recording painter and
  fails if it draws nothing, or draws a primitive the pixi adapter cannot
  render. Added: mechanical advantage read off a sweep, and a stamp only
  offering itself where it fits.
- **Bars are `NineSliceSprite`s in a scaled container.** Sizing the sprite in
  world units instead would collapse the painted caps on any short link, so the
  sprite lives in texture pixels inside a container scaled by `w / texture
  height`. Cap width is a fraction of the texture (`BAR_CAP_FRACTION`), never a
  hardcoded pixel count — see `assets/prompts.md`.
- **One texture, tinted per part.** The bar sprite is greyscale; terracotta,
  oak and sage are tints. Stage 3's materials get their own textures, tinted
  the same way.
- **Each layer pools its sprites and owns one Graphics.** The Graphics renders
  behind that layer's sprites, which is the order the scene wants anyway (posts
  and rails behind bars). Pool slots are tagged by kind: draw order changes
  between level types, and a bar handed back where a pin was would be silent
  nonsense rather than a crash.
- **Sky, sun and vignette are CSS**, not pixi. They are gradients; the GPU has
  better things to do, and it keeps the palette swap to three style writes.
- **The camera refits when the canvas size changes**, checked once per frame.
  pixi resizes itself a frame after the layout does, and the first fit runs
  before the canvas has a size at all — watching the size beats trying to order
  those events.
- **The backdrop props survived the port** through a stringly-typed
  `Painter.draw(tag, attrs)` adapter, because pixi parses SVG path data
  (`new GraphicsPath(d)`). They are placeholder art bound for Stage 6; the
  adapter goes with them.
- **Placeholder sprites are generated, not drawn by hand**, so they can be
  regenerated and so the pipeline is real from day one.

### Decisions carried over from v1 — still true

- **Branch tracking, not a fixed sign.** A four-bar has two assembly branches.
  Picking one by "which side of the centre line" breaks at a change point —
  exactly where a parallelogram sits at both ends of its stroke — and the
  linkage silently becomes an antiparallelogram with the platform 48° off.
  `sweep` seeds where the branches are furthest apart, picks the one on the
  crank pin's side of the *ground* line, then walks the circle choosing
  whichever solution continues the motion.
- **The ground plane sits below everything the mechanism does.** `cur.gy` is
  computed per level from the lowest point of the whole sweep.
- **Grab handles are rebuilt every frame**, so a drag has to track on `window`.
  The pixi port hit-tests handles in world space on pointerdown rather than
  relying on per-object hit areas, for the same reason.
- **Numeric mechanical advantage** — `|dθ_in / dθ_out|` from neighbouring
  samples rather than the closed form. Impossible to get algebraically wrong.
- **Output swing is unwrapped.** `atan2` jumps at ±180°, so a 20° rock
  straddling the cut would read as 340°.
- **Slider stroke is only `2 × crank` when the rail is in line.** The panel says
  so and shows the offset, because the identity is false otherwise.
- **Sampling, not closed-form limits.** 480 samples per sweep, one code path for
  full-rotation, rocking and change-point linkages.
- **Levels are built backwards.** `make(concept, difficulty, seed, unlocked)`
  builds a mechanism that already satisfies the goal, reads the rings, zones,
  frame boxes and thresholds off *that mechanism's own motion*, then scrambles
  the parameters the player may touch — random perturbation first, then a
  directed scan for a value that provably fails. The recorded solution stays on
  `L.solution` and drives the hint button.
- **A place opens as soon as any route into it is finished**, so a branch you
  skip is one you can come back for.
- **Fog of war has three states**: reachable in full colour, one step beyond as
  a shape on the horizon, two steps as a rumour at 20 %.
- **Skills fade.** Strength is `100·exp(−elapsed / stability)`, usable at 55;
  each recall multiplies stability, and leaning on the shortcut counts for
  almost nothing — so a skill you only ever auto-apply erodes until you have to
  build it by hand again.

## What Stage 1 did

The mode machine, and the words.

**Build.** The machine is parked. Everything is editable, nothing is judged,
and the crank is scrubbed by hand — with the slider, the arrow keys, or by
dragging anywhere on the bench, which swings the crank to follow the pointer.
The goals list shows what is being asked for, unticked; the rings stay unlit.
A lucky pose cannot win, because in Build nothing can win.

**Test.** One explicit commit ("Run it"). Editing locks — sliders disabled,
joint handles gone, skill shelf hidden, hint off — and the machine runs. The
rings light as they are actually threaded. The goal predicate is asked *once*,
when the machine has been all the way round (or, for a rocker, all the way
there and back). Pass goes to Inspect; fail drops back to Build with the
verdict standing until something is changed.

**Inspect.** Frozen in the pose that worked, every part named on the bench,
and a debrief card that explains the win with the player's own numbers —
"s + l = 2.9 + 9.4 = 12.3, and p + q = 15.4 … the shortest link is the crank,
so it is the crank that can pass through every angle." Stars are awarded here.
The card links straight into the handbook entries it just used. Inspect is not
a cell: **Keep tinkering** walks back to the bench with the machine intact, so
a win can be taken apart and re-run, and **Replay** rebuilds the level from
its seed at any time. A replay of something already paid out is scored and
celebrated but never banked twice.

**Naming.** ~8 part types get one card the first time they appear (capped at
three per level), every part shows its name on hover, and the Machinist's
Handbook holds 14 entries: plain words, the formula, the same quantity read
off the machine on the bench, real machines, and an FRC corner.

### Files added or changed

| file | what changed |
|---|---|
| `src/handbook.ts` | **new.** All of Stage 1's words plus the arithmetic that fills their blanks: the part list, the 14 codex entries with their live readouts, and `debrief()` — the per-concept sentence with the player's numbers in it. No DOM. |
| `src/ui/cards.ts` | **new.** The DOM for it: introduction cards, the debrief card, the handbook overlay, and the label/tooltip layer over the diorama. |
| `src/levels.ts` | added the observation window (`windowAt` / `observe` / `windowFull`) and cycle motion (`cycleOf` / `stepAlong`) next to `evaluate`. |
| `src/game.ts` | the mode machine. `rebuild()` no longer judges anything; `onSolve` became `award()` behind `enterInspect()`; the animation steps along the cycle instead of the raw sweep. |
| `src/geom.ts` | `advantageAt` returns null for poses with no output link. |
| `src/render/scene.ts` | `worldToScreen` for the DOM label layer, and the mirrored-bar fix below. |
| `src/state.ts` | `met` (parts introduced) and `book` (entries opened) on the save. |
| `index.html`, `src/style.css` | Run/Stop and the cycle progress bar, the mode banner, the label layer, the intro card, the handbook. |

### Stage 1 decisions

- **The window is the whole point, so it is the thing with tests.** Judging
  one frame early puts the game straight back to v1's lucky instant, and the
  failure would look like a working game. `test/stage1.test.ts` drives a sweep
  exactly the way the ticker does and asserts that half a turn is not a cycle.
- **The window is counted in frames, not seconds.** A wall clock cuts the run
  short the moment the tab goes to the background and then judges a machine
  that barely moved.
- **The animation now steps along the run, not along the array.** Bouncing off
  samples 0 and n−1 was a real v1 bug: a rocker whose range straddles θ = 0
  wraps through the top of the array, and half its travel was unreachable. It
  only became visible once something demanded full coverage. `stepAlong`
  reverses at the ends of the *run*.
- **The verdict stands until the machine changes.** `cur.judged` survives the
  return to Build, so a failed run leaves the failed goals ticked off and the
  threaded rings lit. It clears on the next edit, in `rebuild()`.
- **Live numbers are not live verdicts.** The "what the numbers say" panel
  keeps updating in Build — that is the instrument, and the education. What
  Build never shows is the goal ticks, the lit rings or the ghost pose.
- **The driven bar is only called a crank when it completes a revolution**,
  and the output bar is a rocker unless it turns right round. The names are
  computed from the sweep, not from the link's position in the loop, which is
  what makes CRANK and ROCKER mean something.
- **Introduction cards are capped at three a level.** A fresh save meets two
  on the first level. Without the cap an existing save dropped into a four-bar
  gets six cards at once, which is homework.
- **Part labels fan outward from the centre of the machine**, then break any
  remaining collisions downward. Labels sitting exactly on a folded mechanism
  name nothing.
- **Every bar was drawn mirrored, and had been since Stage 0.** `rod()` set
  `box.rotation = -a` inside the world container, which has scale `(s, −s)`.
  That put the far end of the sprite at the reflection of Q about the
  horizontal through P — so a crank at 90° pointed straight down while its
  pin, lantern and path (all plain world coordinates) were straight up. It
  read as "the light travels the wrong way round", because the light was the
  only one of the two telling the truth. The fix is `rotation = a` with
  `scale.set(k, −k)`: cancelling the world flip on the container makes the box
  ordinary screen space, and the existing `flip` on the sprite goes back to
  meaning only what it says — keep the painted highlight on top when the bar
  points left. Worth remembering for Stage 3, which adds flex rendering to the
  same sprite: anything placed by rotation inside `world` needs the same
  cancellation, and anything placed by coordinates does not.

## What is next — Stage 1.5: Construction

The action-model rework, now specced (the settled note at the top, and the
spec's Stage 1.5 entry and "The difficulty palette"). Concretely, in this
codebase:

- `levels.ts` — the level format grows tray (types, quantities, per-type
  config ranges), fixed-part and journey fields. `make()` keeps building the
  solution mechanism exactly as now and reads the goal off its own motion —
  the rings/zones machinery is the seed of the journey's waypoint zones —
  then **disassembles** the player's share into the tray instead of
  scrambling parameters. `L.solution` keeps the assembled machine and still
  drives the hint button; a hint now ghost-places one part.
- `game.ts` — the slider panel gives way to the tray and a per-part config
  panel; joint-drag grows into placement and snapping; `rebuild()` compiles
  the player's connectivity graph into the chain the solver runs. Stage 1's
  mode machine survives untouched: Build gains construction, Test still owns
  all judgement, the observation window still counts samples.
- `geom.ts` — should not need to change. It answers "where is every joint of
  this chain"; construction only changes who assembles the chain.
- Interim content: the existing levels re-expressed as minimal transport
  goals, so every place stays playable end to end before the Stage 5 remap.
- The Stage 1 numbers panel stays through Stages 1.5–3 as the interim
  instrument; at Stage 4 its readouts move into Plan view, where numbers and
  numeric editing exclusively live (the Challenge view configures by feel,
  no figures).

## The design catalog (2026-08-31)

`design/` now holds the game's content brain, per the spec's "The design
catalog" section: `WORLD.md` (valley, arc, the v1→v2 region map), `CAST.md`,
`themes/` (12 regions), `linkages/` (14 pattern files with parameter-effect
tables and challenge hooks), `skills/` (the Kit progression), and
`challenges/` (55+ standalone challenge briefs in the fixed format defined
by `design/README.md`, each writable as a build prompt for a later session).
Three decisions landed with it, all in the spec: **isometric is the
presentation destination** (decision 7; face-on editing forever; staged at
5.5, so nothing before it changes), **the Kit** is the tool-progression
system (milestones taught + Guild purchases by rank; charges; clean-hands
star; auto-fixers must show their arithmetic), and the painted Build skin is
the **Challenge view**, unnamed in the UI. Challenge files are the
spec-of-record for content — Stage 5's remap consumes them; the INDEX.md
table is derived from frontmatter and regenerable.

## After that — Stage 2: dynamics and power

The hardest maths in the project, and Opus work.

- `I(θ)` from link masses by kinetic-energy reduction over the existing
  480-sample sweep; gravity torque by virtual work from CoM heights; joint
  friction (constant + viscous); semi-implicit Euler at fixed dt.
- Power sources as data on levels: the shove, the hand crank (heavy under the
  cursor near toggle), the water wheel (anchor-locked), motor tiers on
  τ = τ_stall(1 − ω/ω_free) with stall → warning → burnout.
- One θ per power group; transmission parts (shafts, belts, gears) so one
  source drives several mechanisms; carried payload mass into I(θ); release →
  tumble → landing zones.
- The free-body tumble integrator, proved on a dropped part.
- Remap the Workshop levels to shove levels.

Concretely, in this codebase: Test mode's constant-speed auto-crank is the one
thing to replace. It lives in `tick()` — `LV.stepAlong(cur.cycle, …, 2)` is
the placeholder, and θ̈ integration replaces the fixed step of 2 samples. The
observation window in `levels.ts` does not change: it counts samples covered,
not time, so a machine that coasts slowly through part of its cycle still has
to complete one. `HB.ENTRIES` has room for the motor and power entries; add
them alongside the existing 14 rather than starting a second list.
## Why the process changed after Stage 1

Stage 0 was built with a stronger model than the plan recommended and still
shipped a renderer bug that survived two stages and a playtest. The same model
in the same session wrote `sweep()` — branch tracking through change points,
genuinely subtle — correctly, with 34 assertions pointed at it, and `rod()`
— twenty lines of sprite placement — wrongly, with none. Capability was not
the variable. A stronger model buys a better first draft; only a check notices
when the draft is wrong.

The class of work at risk is not "hard" or "foundational" — `sweep()` was both
and was fine. It is **work whose output is judged by eye**. Everything here
checked by `expect()` is correct; the one thing checked by looking at it was
wrong for two stages, and wrong in the way that survives looking.

Three rules came out of it, all in `BUILD_PROMPT_V2.md`'s session protocol:
claims belong in tests rather than comments; a regression test must be seen to
fail; and a quantity that exists in two places gets compared in one place.
They are deliberately phrased as properties, not as functions or stages, so
they survive the action-model rework.

## The seams — where a quantity exists twice

The mirrored-bar bug was not a hard-maths mistake. It was a quantity that
exists in two places with nothing comparing them: `geom.ts` computes where
joint B is, and the renderer independently puts a sprite there through a
rotation inside a y-flipped container. Both were confident. One was wrong, and
it stayed wrong for two stages because it was only ever checked by looking at
it — and a mirrored bar still starts at the right pivot, still has the right
length, still sweeps with the crank, and is identical to a correct one at 0°
and 180°.

So this list, kept current, is the standing answer to "what should be tested":

| seam | derivation A | derivation B | checked by |
|---|---|---|---|
| bar placement | `geom` joint positions | `scene.frameBar` container transform | `test/render.test.ts` — endpoint, closure, and which way is up |
| goal verdict | `evaluate` over the sweep | the observed test window | `test/stage1.test.ts` |
| handbook numbers | `evaluate`'s stats | `HB.ENTRIES[].live` copy | `test/stage1.test.ts` |
| **Stage 1.5** built graph | the tray + placements the player made | the chain handed to the solver | *owed* — every part sits in exactly one of tray / chain / parked, and parked parts are named in the fail card |
| **Stage 1.5** solution minimality | the generator's assembled solution | the journey check with any one part removed | *owed* — remove any part and it must fail |
| **Stage 2** θ̈ integration | the integrator's θ | the sweep sample it maps to | *owed* — plus energy conservation at zero friction |
| **Stage 2** motor line | τ(ω) | τ_stall at ω=0, 0 at ω_free | *owed* |
| **Stage 3** pin reactions | the linear solve | ΣF = 0 and ΣM = 0 recomputed from the answer | *owed* |
| **Stage 3** flex render | load and E | the bent sprite's endpoint, which must still be Q | *owed* — extends `frameBar`'s seam |
| **Stage 4** path score | the drawn stroke | the true curve | *owed* — a single-lobe guess must fail a figure-eight |
| **Stage 4** Plan render | `geom` joint positions and part config values | blueprint line endpoints and printed dimensions | *owed* — a second renderer, same seam as `frameBar` |

The Stage 2 and 3 rows are the important ones, and they are all **invariants
rather than expected values**: you do not need to know the right answer in
advance to catch a sign error, a factor of two, or a unit slip. Energy is
constant when friction is zero. Forces at a pin sum to zero however you solved
for them. Those checks are cheap and they do not need a reference
implementation to compare against.

**pixi transforms resolve without a GPU.** `Container.toGlobal` is matrix
maths; `test/render.test.ts` drives real pixi containers in vitest with no
canvas. There is no such thing as "the renderer can't be unit-tested" here —
that assumption is what cost two stages.

**A test written after a fix is worth nothing until it has failed.** The
render tests were confirmed by reintroducing `rotation = -a` and watching all
four go red, then restoring. Do this every time; it is ten seconds.

**Comments in `src/` are being retired.** The `stage-reviewer` agent strips any
comment asserting what the adjacent code does, returns or guarantees, because
an agent reading prose inherits whatever the last agent believed — and the
mirrored bar carried a confident comment about the very flip it got backwards.
Rationale about a *rejected* alternative is not a behaviour claim and is worth
keeping: it moves here rather than being deleted, which is what the "decisions"
sections above are for. Human-readable commentary can go back in once the code
settles.

## Known gaps

- ~0.3 % of generated challenges start already solved. Much less painful now:
  the player still has to commit to a run, watch a whole cycle and read the
  debrief, so it reads as an easy level rather than a free win.
- The path trail is still always on. Stage 4 replaces it with the Path
  Visualizer's charges.
- Backdrop props are one signature object per place, and are placeholder art.
- The map screen is v1's, deliberately: Stage 5 replaces it with the terrain map.
- No sound. Mobile is not a target.
- The Job Site and Tool Wall mix concepts across their three challenges; every
  other place drills one.
- Part labels are placed by fan-out and collision-breaking, not by leader
  lines. On a very folded mechanism a label can still sit further from its
  part than is ideal.
- Hover names are Build and Test only; in Inspect the fixed labels do the job.
- Bars were the only thing placed by rotation, and they are now covered by
  `test/render.test.ts`. Posts, pins, rings, trails and shadows all draw from
  coordinates and cannot have this bug. The remaining exposure is Stage 3's
  flex rendering, which bends the same sprite and must extend the same seam.

## Open questions for the owner (from the brief — none are blocking)

1. Currency fiction: cogs? brass shillings? something valley-themed?
2. Fictional motor names riffing on FRC culture (Sprout-10, Mule-40, Ox-775…)?
3. Should a finished save be shareable with students as a challenge?
