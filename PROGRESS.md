# Linkages — progress

Read `BUILD_PROMPT_V2.md` first: it is the spec, and it supersedes
`v1/BUILD_PROMPT.md`. This file is the running log — where the build has got
to, what was decided, and what to do next.

**Stages 1 and 1.5 are done and want a playtest.** Stage 1.5 is the core-loop
rework: every level now arrives in pieces. Play a few and see whether taking
parts out of a tray, dropping them on the machine and configuring them reads
as *building* rather than as fiddling — that is the whole bet.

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
derivations. It ran against Stages 0, 1 and 1.5 together on 2026-09-07, in two
concurrent passes with disjoint edit ownership — solver/generator core, and
renderer/orchestration/readouts. See "The reviewer pass" below.

**The suite is red on purpose.** 15 tests fail, all of them written by that
pass, all in `test/review-core.test.ts` and `test/review-render.test.ts`. Each
one is a bug handoff: the reviewer's contract is that a claimed bug ships as a
failing test and is *not* fixed. Do not delete or weaken these tests to get to
green — fix what they point at, or argue with the finding on its merits.

    npm install
    npm run dev        # http://localhost:8731
    npm run test       # 93 checks: 78 green, 15 RED BY DESIGN (see above).
                       # 56 were the pre-review baseline and are all still green;
                       # 22 are new green guards, each mutation-proved.
    npm run typecheck  # clean
    npm run build      # dist/

## Stage checklist

| stage | what | state |
|---|---|---|
| 0 | Vite + TS + pixi + vitest; port geom, levels, themes, skills, map; pixi renderer skeleton; localStorage | done |
| 1 | Build / Test / Inspect, sustained-window goals, naming, handbook | **done — awaiting playtest** |
| 1.5 | Construction: tray, place/configure/connect, transport goals, generator disassembly | **done — awaiting playtest** |
| 2 | 1-DOF dynamics, power sources, multi-mechanism power routing, launches, time | next |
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

## What Stage 1.5 did

Every level now arrives in pieces.

**The tray.** A level's parts come off the machine the generator built, and go
into a tray beside the goals. Take one, click where it goes, and it joins.
Take it off again and it goes back. How much comes apart is the difficulty
palette's fixed-parts knob: one part at the shallow end, the whole machine by
the deep end.

**Construction is building outward from the power.** A part never has to be
aimed at a pin: the crank joins to the post the power is on, the coupler joins
to the crank, the rocker reaches from the coupler to the far post, and the
carrier rides the coupler. So the drop point does not decide *whether* a part
joins — it decides how the part is configured. A part whose neighbour is not
mounted yet greys out in the tray, because there is nowhere for it to go.

**A part-short machine is a simpler machine, not an error.** Crank alone is
the grounded bar. Crank and coupler is the loose chain. Add the far post and
the rocker and the loop closes into a four-bar; add a rail instead and it is
a slider-crank. Those are the four kinds `geom.ts` already solves, so the
partial builds render, scrub by hand and teach — and `geom.ts` did not change.
Go refuses an incomplete machine and says which part is still in the tray.

**Every goal is a journey.** An ordered list of zones read off the solution's
own motion: pick the load up, carry it through the marks in order, set it
down. The zones are the old rings-and-gates machinery with an order on them —
the same five rings threaded backwards is a different job. A crate rides the
carrier so the goal is legible without reading anything.

**Journeys are tightened until every part is load-bearing.** After the zones
are placed, the generator takes each part off in turn and checks the level
stops being solved. If it does not, the zones shrink and it asks again. That
is the Stage 1.5 done-when made true by construction rather than by hoping a
radius constant was small enough.

### Files added or changed

| file | what changed |
|---|---|
| `src/build.ts` | **new.** The construction model: roles, what each hangs off, the tray, `place`/`remove`, `plan`/`strip`, and `kindOf` — which chain the mounted parts add up to. Stores no length or position of its own; a mounted part's configuration lives in `L.mech`, where it lived when the level shipped assembled. No DOM. |
| `src/levels.ts` | `journey` goal kind and its ordered walk; `journeyGoal` reads one off the solution; `recordSolution` snaps the machine onto its own configuration grid before the journey is read; `tightenJourney`; `restoreSolution` / `pushSolution` / `assembleDefaults`; `advance` (the live counterpart of the journey walk). `scramble()` is gone. |
| `src/geom.ts` | one line: the sweep's seed tie-break. See the bug below. |
| `src/game.ts` | the tray and the per-part config panel; arm-a-part-then-click placement with a rubber-band preview; take-off; Go refusing an incomplete machine by name; the crate; the hint placing a part rather than nudging a number; stamps mounting a sub-assembly first. |
| `src/render/scene.ts` | `crate()`. |
| `index.html`, `src/style.css` | the tray card, and "What you have built" in place of "Parts you can change". |
| `test/stage15.test.ts` | **new.** Seven checks, all driving the real placement API. |
| `test/geometry.test.ts` | two checks on the sweep's assembly choice. |

### The bug this stage found

`recordSolution` snaps every configurable value onto its own step grid — a
solution the sliders cannot reach is not a solution — and snapping moved one
ground pivot by 2e-15. The whole mechanism flipped to its mirror image, and
the coupler path moved fourteen units.

`sweep()` seeds its branch at the sample where the two assemblies are furthest
apart. Every generator puts both ground pivots at the same height, which makes
the gap at +θ exactly equal to the gap at −θ — and the two tied seeds pick
*opposite* circle-circle signs, because mirroring the plane swaps the branch
label. So which assembly the whole sweep tracked was decided by the last bit
of a coordinate. The fix is a tolerance on the tie-break, taking the first of
the tied maxima; the regression test was seen to fail at 14.4 units first.

This is the class the process was set up to catch: a quantity that decides
something, derived in a way nothing checked. It had been there since the port.

### Stage 1.5 decisions

- **Parts are roles, not an arbitrary graph.** The solver runs four kinds of
  chain, so an arbitrary pile of pins has four possible outcomes; an ordered
  set of filled roles is that quotient, and it is what makes a partial build
  render as one of the game's own earlier concepts. What it gives up is
  placing a sub-assembly that is not connected to power yet — see the gaps.
- **Nothing stores a length twice.** A mounted part's configuration lives in
  `L.mech`, reached through the same `getp`/`setp` the sliders and the drag
  handles use. A part in the tray has no configuration at all: it acquires one
  from where it is dropped. So there is no part-vs-mech seam to keep in step.
- **The generator plans the disassembly before it records the solution.**
  Every part that comes off gains a configuration range, and a solution
  recorded off that range's grid is one the player cannot reach. `plan` runs
  first, `recordSolution` snaps, the journey is read off the snapped machine,
  and `strip` takes the parts off last.
- **`branch` is not readable off one pose.** It is a seed convention inside
  `sweep()`, so placing the rocker asks `sweep()` itself: run it both ways,
  keep the one that puts the far pin where the player put it.
- **The journey's traversal is the machine's own travel.** A crank comes back
  round; a rocker comes back the way it went. Both are cycles, so both are one
  greedy walk over a sequence that closes on itself, and the walk starts only
  where the carrier *enters* the pickup — starting later in the same visit can
  never do better, and without that the walk is quadratic on every edit.
- **The tray is not the numbers panel.** A part still in the tray shows `—`
  for its length rather than the value the solution gave it. The Stage 1
  numbers panel otherwise stays as the interim instrument until Stage 4 moves
  figures into Plan.
- **Skill stamps mount before they proportion.** `assembleDefaults` puts
  everything left in the tray on at the middle of its own ranges — a machine
  of the right shape and nobody's answer — and then the stamp proportions it.
  That is "place a remembered four-bar as one gesture", with the pricing
  ported unchanged.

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

## The reviewer pass (2026-09-07)

First run of `stage-reviewer`, over Stages 0, 1 and 1.5 at once. Two agents in
parallel with disjoint edit ownership so their comment strips could not collide;
both read across the line freely, because the solver-to-renderer seam is exactly
where the Stage 0 mirrored-bar bug lived.

**Produced:** 168 comment blocks stripped (61 core, 107 renderer); 22 new green
guard tests, each proved by mutation; 15 failing tests standing as bug handoffs;
38 blocks of "road not taken" rationale migrated here rather than deleted.

### The 15 bugs, as handed off

Ranked silently-wrong-but-plausible first, which is the order they should be
fixed in. A crash gets found by playing; a plausible wrong number does not.

| # | what | where |
|---|---|---|
| 1 | `branch` is not well-defined: `sweep()` seeds at the widest-gap sample and that index moves with `n`, so the same mechanism assembles into different branches at different sample counts. Four counts are live — 96 in `branchFor`, 120 and 480 in `game.ts`, 720 as `sweep()`'s default. Off-axis ground only, which is why nothing caught it: every generator ships D level with A, but `Dy` is an edit key | `geom.ts`, `build.ts:163` |
| 2 | the far pin does not land where the player dropped it — 13 of 40 off-axis drops mirror the machine, 7–11 units. Consequence of #1 through the real UI path | `build.ts` |
| 3 | the codex prints the solution's lengths for parts still in the tray; 492 of 540 tray-bearing levels leak the answer on one Handbook click. `renderMath` guards this, `live()` does not | `handbook.ts` |
| 4 | the shadow pass draws a bar that does not exist (`D → tool`) and omits the two coupler rods that do. Every four-bar with a coupler point | `game.ts:386` |
| 5 | the 480-sample sweep hops branches mid-turn on 2 of 600 generator-family mechanisms | `geom.ts` |
| 6 | the observation window cannot close from ~half of all rocker parking spots: `stepAlong` moves 2 indices and reflects with `k = 2(len−1) − k`, which preserves parity. Verdict unaffected, so it reads as slow rather than wrong | `levels.ts` |
| 7 | `journey()` reverses at the ends of the *sample array*, not of the travel — wrong in both directions on 9 of 720 levels. The identical bug `stepAlong` was fixed for in Stage 1, in a sibling function nobody re-checked | `levels.ts` |
| 8 | two different quantities are both printed as μ — `μ now` raw (0–180), `μ worst` folded (0–90). On ~10% of four-bars the player can scrub the whole cycle and never see the value being quoted at them | `game.ts`, `handbook.ts` |
| 9 | rings are drawn bobbing but judged unbobbed — the drawn boundary sits up to 22% of a radius from the judged one, and `holdZone` does not bob at all, so a journey goal is inconsistent with itself | `scene.ts` |
| 10 | the Grashof panel rounds both sums to one decimal but not the verdict, so it can print `s + l 9.0`, `p + q 9.0` and `s+l < p+q` together. 88 of 12,960 reachable configurations | `game.ts`, `handbook.ts` |
| 11 | `sweepOf()` returns `full = true` unconditionally for `crank` and `chain`, so the Grashof goal — the entire point of the concept — is satisfied by a machine with no loop in it | `levels.ts` |
| 12 | `grashof d1 seed 1675708` ships already solved. The existing guard is `< 2% of levels`, which cannot go red for one | `levels.ts` |
| 13 | the Pin-joint card counts every non-chain machine as a four-bar, so a one-bar crank level says "3 links, 4 pins" | `handbook.ts` |
| 14 | `wrap()` is documented as `(-PI, PI]` and is actually `[-PI, PI)` | `geom.ts` |
| 15 | crash: the T drag handle on a half-built four-bar — `NEEDS.carrier` is `['coupler']`, so the carrier mounts while the loop is open and `applyDrag` reads `p.C.x` off a pose with no C | `game.ts` |

Suspicions with no failing test, reported as suspicions: `cycleOf()`'s fallback
returning a different assembly island; `tightenJourney()` having no guard that
the machine still wins after shrinking; `journey()` reading every sample while
the live `advance()` reads every second one (0 divergences measured, live if
zone radii shrink); and the crate staying glued to the carrier after a stopped
or failed run.

### What the Done-whens cannot say

- **Stage 0's "every v1 level is playable"** cannot go red. Falsifiable form:
  every concept generates, `restoreSolution` clears every goal, and no level
  starts solved. The third fails today (#12).
- **Stage 1's "every win explains itself" and "a new player can name every part
  by hovering"** cannot go red. Both now have a falsifiable half asserted and
  green. The clause the stage actually turns on was missing entirely: *a run is
  judged only after the machine has observed every sample of its own cycle* —
  written down, it goes red immediately (#6).
- **Stage 1.5's minimality clause** is falsifiable as written, and the code does
  not meet it (#12). Nothing in it says the journey is judged along the path the
  machine actually travels, which is where #7 lives. Suggested addition: *the
  journey verdict is unchanged by rotating the sample origin.*

### The highest-leverage thing not done

`rod()`, `pin()`, `setCamera`, `worldToScreen`, `screenToWorld` and the grade
filter cannot be reached under vitest — `Scene.init` throws `window is not
defined`, `new GlProgram` throws `document is not defined`. `test/render.test.ts`
covers `frameBar` only, so the sprite sizing inside `rod()` and the whole DOM
label route to screen are unchecked. **Adding `test: { environment: 'happy-dom' }`
to `vite.config.ts` opens all of it at once.** Left undone deliberately: it is a
config change, not a bug fix.

### Migrated rationale

Removed from source during the comment strip because a comment asserting what
the code does is a claim, not evidence — but each of these records a road *not*
taken, and losing that invites someone to simplify a deliberate choice back into
the bug it was avoiding.

### Stage 0 — geometry — from the core pass

**Why `sweep()` walks the branch instead of picking a side.** A four-bar has two
assembly branches. Choosing by a fixed side of the B–D centre line breaks at a
change point — which is precisely the configuration a parallelogram sits in at
both ends of its stroke. So `sweep()` seeds one sample and then walks the circle
picking whichever solution continues the motion. Physically that is a linkage
that keeps its branch, which is what a real one with a hard stop does; without
the stop it really can flip, and that flip is the lesson rather than a bug.
(Reviewer note: the *seeding* half of this is not resolution-independent — see
Stage 1.5 below.)

**Why the seed branch is chosen by the ground line, not the centre line.** At the
seed sample the branch is picked as "the far pin on the same side of the A–D
ground line as the crank pin". The rotating B–D centre line cannot express that
convention, and for a parallelogram the ground-line rule names the parallel
assembly rather than the antiparallel one.

**Why `advantageAt()` refuses a slider or a bare crank.** Only a four-bar has an
output link to take the ratio against. A chain or slider pose has no C and no D;
reading them off anyway would be an undefined number dressed up as a meter
reading, so the function returns null instead.

**Why mechanical advantage is a numeric derivative.** `ponytail:` kept in source —
the closed form was rejected because the sweep already exists and a two-sample
difference cannot be got algebraically wrong.

**Why `sweep()` is sampled rather than solving for the assembly limits.** One code
path then covers full-rotation, rocking and change-point linkages. `ponytail:`
marker kept in source.

---

### Stage 1.5 — construction — from the core pass

**The tied-seed bug, and why the fix is only partial.** `sweep()` seeds at the
sample where the two assemblies are furthest apart. Every generator puts both
ground pivots at the same height, so the gap at +θ exactly equals the gap at −θ,
and the two tied seeds pick *opposite* circle-circle signs (mirroring the plane
swaps the branch label). Taking the strictly-larger gap therefore let the last
bit of a coordinate decide which assembly the whole sweep tracked — found when
snapping a length onto its own step grid moved D.x by 2e-15 and moved the coupler
path by fourteen units. The fix was a 1e-9 tolerance on the tie-break, taking the
first of the tied maxima.

Reviewer finding (this pass): the tolerance closes the ulp case only. The seed
*index* still selects the assembly, and the seed index moves with the sample
count, so `sweep(m, 480)` and `sweep(m, 960)` return different assemblies for the
same mechanism and the same `branch` — over half of a random four-bar family,
including cases where both sweeps are full and smooth. See
`test/review-core.test.ts`.

**Why `branchFor()` asks `sweep()` rather than reading a pose.** `branch` is a seed
convention inside `sweep()`, not a property readable off a single pose, so
`place()` runs the sweep both ways and keeps the sign that puts the far pin where
the player dropped it. (Reviewer note: it runs it at n = 96 while the game runs
480, which is the resolution seam above.)

**Why the coupler's world angle is re-derived on removal.** `L.mech.sag` stops
being the coupler's own degree of freedom the moment the loop closes. Removing
the rocker re-opens it at the angle the coupler actually has, otherwise the bar
visibly jumps at the moment of removal.

**Why disassembly is planned before the solution is recorded.** Every part that
comes off gains a configuration range, and a solution recorded off that range's
step grid is a solution neither the sliders nor the drag handles can reach.

**Why the journey walk starts only at entries into the pickup.** Starting later in
the same visit sees the same samples afterwards and strictly fewer before, so it
can never do better; without the restriction the walk is quadratic in the sweep
and runs on every edit.

**Why zone tightening asks the whole verdict, not the journey alone.** A capstone
whose tilt goal already needs the rocker does not need its rings narrowed as
well, so `sparePart()` tests `evaluate().solved` rather than the journey goal.

**Why a half-built machine gets no pose at all.** `sweepOf()` returns an all-null
sweep while nothing is joined to the power. Without the guard the crank's own
length is still sitting in `L.mech` and the level judges a machine the player has
not built yet.

**Why the observation window only counts one assembly island.** A linkage with two
islands can never visit the other one; waiting for its samples would hang the
run, so `windowAt()` sizes itself to the run the machine is parked on.

**Why `stepAlong()` reverses at the ends of the run, not of the array.** A rocker
whose range straddles θ = 0 wraps through the top of the sample array. Bouncing
off the array's edge instead of the linkage's own limit stranded half its travel,
which read as a mechanism that mysteriously refused to go where its own path said
it could. (Reviewer note: `journey()` in `levels.ts` still makes exactly this
mistake — it walks `pts` in array order and reverses at the array's ends.)

**Why rocker swing is unwrapped and measured per run.** `atan2` jumps at ±180°, so
a 20° rock straddling the cut read as 340°. The swing is accumulated through
`wrap()` and reset at every assembly gap, so it measures one uninterrupted
motion rather than the spread across a gap.

**Why the loose chain is the one hand-authored level.** Two links and two degrees
of freedom mean the tip never lands twice in the same place. The ring is placed
where the tip *would* be if the elbow held, and `L.closed` is a real four-bar
whose coupler point passes through that exact ring — closing the loop turns a
scatter into a path.

**Why the capstone measures its own frame and its own reach.** The perimeter comes
off the arm's tucked-in pose and the reach requirement off its furthest pose, so
both constraints are true of the solution by construction. The player has to
rediscover the geometry that makes them true rather than guess at numbers we
invented.

**Why a one-ring hunt becomes a two-zone journey.** A single ring is a target, not
a journey: a load has to come from somewhere and go somewhere.

**Why the solution is snapped to its own step grid.** The sliders and the drag
handles both round to `EditSpec.step`; a solution recorded off that grid is one
neither can reach.

**Why the machine comes apart instead of being scrambled.** v1 scrambled the
numbers on an assembled machine. The generator still builds it solved and
disassembly is the last step, which is what lets a hint ghost-place one part
exactly where it belongs.

**Why the tray is an ordered set of filled roles.** A part's site does not exist
until whatever it hangs off is mounted, so the connectivity graph is a build
order rather than an arbitrary pile of pins. The four chains it produces are the
four `Kind`s `geom.ts` already solves — one part short of a four-bar *is* the
loose chain, and one short of that *is* the single grounded bar.

**Why a partial build is not an error state.** It is a simpler machine, and
hand-scrubbing it is how the player sees what the missing part would do.

**Why a dropped part is never aimed at a pin.** Building outward from the power
means a part joins wherever it can and the drop point configures it. A `site()`
is therefore only what the preview rubber-bands from; roles with no site are the
ones the player positions freely.

**Why every part that comes off gains a configuration range.** A part with no range
cannot be configured, and a part that cannot be configured cannot be mis-placed
and then fixed.

**Why the tool point stays mounted when the carrier does.** Leave it on and its
path is drawn before the player has placed anything.

### Stage 0 (Platform port) — from the renderer pass

**Why bars are drawn by rotating a container whose y scale is negative.**
`frameBar` sets `rotation = atan2(dy, dx)` and `scale.set(k, −k)`, cancelling
the world container's y flip so that inside the box it is ordinary screen
space — x along the bar towards Q, y down. The alternative that shipped and
survived two stages was rotating by `−a` in the still-flipped frame: that puts
the far end at the reflection of Q about the horizontal through P. It is
pixel-identical at 0° and 180°, so it was only ever caught by comparing the
drawn end against the solver's Q at every angle. Do not "simplify" the
negative y scale away. `test/render.test.ts` is the guard.

**Why the bar sprite is sized in texture pixels inside a scaled container**
rather than in world units directly: sizing the nine-slice in world units
collapses the two painted caps on any short link.

**Why the whole scene is not rebuilt as SVG nodes each frame** (what v1 did):
one Container per depth layer, each holding one persistent Graphics plus a
pool of sprites, so a steady frame allocates nothing after warm-up. The pool
slots are keyed by `kind` because the draw order changes between levels, and a
bar handed back where a pin was is silent nonsense rather than a crash.

**Why goal boundaries are dashed** rather than solid: a solid outline round
the frame perimeter reads as a physical box the mechanism would collide with,
and these boundaries are rules, not walls.

**Why `dashedCircle` draws short arcs** instead of pulling in a dash-array
library: pixi has no dash array, and the arcs are cheaper than the dependency.

**Why the sky, sun and vignette are CSS gradients** rather than drawn into the
canvas: a gradient is a gradient, and the palette is a lit sky rather than a
document theme.

**Why the camera includes the assembled solution's own extent when fitting**
(`fitView` pushes/pops `L.solution`): so the camera does not lurch about while
the player searches. It is supposed to reveal only how much room to leave —
nothing in the codebase asserts that the push/pop restores state exactly, so
if that guarantee matters it wants a test in `test/levels.test.ts`.

**Why the DOM label overlay uses HTML rather than pixi text**: the labels are
UI and want the page's font and hinting; the diorama gains nothing from
carrying a font atlas.

**Why the mechanism icons are hand-drawn SVG paths** rather than typed
characters: the geometric glyphs that would say the same thing are missing
from half the fonts a student's laptop will have and render as tofu boxes.

---

### Stage 1 (Build / Test / Inspect + naming) — from the renderer pass

**Why every part type gets an introduction card and a hover name.** v1 bet
that a wordless game would teach the ideas anyway. It did not: the owner
played several levels and still could not say what a rocker was.

**Why the debrief quotes the player's own numbers** rather than congratulating
them. "38 + 61 ≤ 45 + 58" teaches the rule and proves it in the same breath;
a generic congratulation teaches nothing. (See the Grashof rounding bug in the
reviewer report — the display currently rounds the numbers but not the
verdict, which can print a false inequality.)

**Why the goal list is not ticked off live in Build mode.** Ticking goals as
the player scrubs is exactly what turned v1 into slider-mashing.

**Why a failed run's verdict persists until the machine is changed** (`judged`
stays true through Build): clearing it immediately means a failed run tells
you nothing about which goal it missed.

**Why the winning-pose ghost is only drawn in Inspect.** The pose that
satisfies a goal is a large part of the answer; it belongs to the debrief, not
to the search.

**Why the test window is counted in frames rather than seconds.** The machine
advances two samples a frame, so a cycle takes `need/2` frames however long
the browser takes to draw them. A wall clock cuts a run short the moment the
tab goes to the background and judges a machine that had barely moved.

**Why a replay of an already-banked level is scored but not paid out again.**
Otherwise Next is a lever you can pull for XP.

**Why drag handles are hit-tested in world space on the stage and tracked on
`window`.** The handles are redrawn every frame, so nothing under the pointer
survives to receive the second pointermove event.

**Why Inspect-mode labels are pushed radially outward from the centre of the
machine before collision resolution.** A folded mechanism puts several
midpoints in nearly the same place; a label sitting exactly on its part names
nothing. Fanning them around the mechanism beats stacking them.

**Why only one label per part *type* is drawn.** One "Pin joint" is a lesson,
four is clutter.

**Why the drop handled by `dropPart` does not have to be aimed at a pin.** The
machine is built outward from the power, so a part joins to whatever it hangs
off and the drop point is what configures it.

---

### Stage 1.5 (Construction) — from the renderer pass

**Why the codex records the *finished* machine's parts, not the mounted ones**
(`entriesFor` reads `L.build.kind`): the parts in the tray are as much in
front of the player as the ones already mounted, so the whole machine names
itself rather than the stub of it. (The panel takes the opposite line for
*numbers* — see the reviewer report: the two are inconsistent and the codex
currently leaks the solution's lengths.)

**Why a "stamp" first mounts everything still in the tray at neutral
proportions** (`assembleDefaults` before `DEFS[k].apply`): a remembered
pattern is a sub-assembly, and it needs a machine of the right shape before it
has anything to proportion. The neutral values are nobody's answer.

**Why the last zone of a journey is drawn as a hold zone rather than a ring.**
It is somewhere to put something down, not another ring to thread.

**Why `renderMath` prints "—" for a length whose part is still in the tray.**
Printing the value the solution gave it hands over the answer.

**Why the parallelogram hint row (`|a−c| |b−d|`) only appears when both `b`
and `c` are editable.** Otherwise it points at a solution that is not on
offer.

**Why the hint mounts a part rather than naming a number while anything is
still in the tray.** The useful hint at that point is one part, placed where
the machine that works has it.

## What is next — Stage 2: dynamics and power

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

Stage 1.5 left three hooks pointing here. The power source is currently "the
post the crank joins to" — `build.ts` has no motor part, and the step the
done-when calls *power* is the moment a bar joins that post. Give it a real
source and `B.why` already has somewhere to say the machine is not driven.
Transmission parts (shafts, belts, gears) are new roles in `build.ts`'s
`ROLES` and `NEEDS`, and a second power group is a second `crank` role rather
than a change to the compiler. And the load has mass here: `advance()` already
knows when the carrier is holding it, which is the hook for feeding it into
`I(θ)`.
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
| built graph | the tray + placements the player made | the chain handed to the solver | `test/stage15.test.ts` — every concept assembles from its own tray, through `B.place`, and clears its journey |
| solution minimality | the generator's assembled solution | the verdict with any one part removed | `test/stage15.test.ts`, and `tightenJourney` enforces it at generation time |
| journey taken | `journey()` judging the whole swept path | `advance()` carrying the load one zone at a time during the run | `test/stage15.test.ts` — driven from the pickup, the load arrives exactly when the verdict says so |
| the assembly the sweep tracks | the seed's side-of-ground convention | the branch the player placed the rocker on | `test/geometry.test.ts` (the seed is stable) and `branchFor` (asks `sweep()` rather than reading one pose) |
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

- **No parts on the bench.** A part is either in the tray or in the chain;
  there is nowhere to put one down loose, so the spec's "unconnected or
  undriven parts park" is served by the tray and the fail card naming what is
  still in it. Add the bench when Stage 2's power routing makes an undriven
  sub-assembly a real thing to build.
- **Placement is guided by build order.** You cannot mount a rocker before
  there is a coupler for it to reach, because its site does not exist yet.
  That is a smaller freedom than the spec's tray implies, and it is what buys
  a partial build that always renders as one of the game's own concepts.
- A level can no longer start solved: the parts in the tray are the difference
  between failing and winning, and `test/stage15.test.ts` asserts it.
- The load is drawn by a live counter that starts where the machine is parked,
  so on a machine parked past the pickup the crate can lag the verdict by a
  cycle. Inspect puts it at the drop on a win. The verdict is always
  `evaluate`'s.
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
