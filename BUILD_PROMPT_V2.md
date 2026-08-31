# Build prompt v2: Linkages — the progression game

Read this whole file before writing code. This is the successor to `BUILD_PROMPT.md`
(v1, kept for history). `PROGRESS.md` describes the v1 build you are starting from;
its "Decisions worth knowing" section still applies to the geometry core.

## Goal

A painted-storybook progression game, played over many hours, that teaches real
mechanism engineering — the kind the owner and his FRC students can apply to robot
arms, intakes, and climbers. General players should enjoy it as a Poly-Bridge-class
puzzle game; the education is carried by **academic decorations**: real formulas,
real terminology, and real force analysis, always shown concisely and always *used*
by the gameplay, never as reading assignments.

## What changed from v1, and why

v1 was a 45-minute classroom tool with a "words are the enemy" rule, an always-running
sim, no physics, and a single-file/no-deps constraint. Playtesting by the owner found:

- **Live editing + live goal-checking = button mashing.** Players fiddle sliders until
  the win fires mid-drag, never knowing what the winning configuration was or why.
- **The wordless bet failed.** He played several levels and still could not say what a
  rocker is or why it is called that. Concepts must be named and explained.
- **Perceived monotony.** The first three places are all four-bar variants; without
  names or visible purpose, everything reads as "the same puzzle again."
- **The art ceiling was too low** for the intended feel.

All four v1 constraints are **formally retired**. Do not re-honor them out of habit.

## Status of this document

This is a plan, not scripture, and it is being changed while it is being
built. Read it knowing which parts are load-bearing.

**Settled — change only with a note in PROGRESS.md saying why:** the sim
architecture (closed-form solver as ground truth for position, 1-DOF dynamics
on top, quasi-static forces, no physics engine); education carried by
academic decorations that gameplay actually uses; real units; the rule that
you never edit a machine while it is moving; the stage ordering, in that
dynamics precedes forces precedes economy.

**Settled 2026-08-30, owner direction — the action model and the goal model.**
Players **build the machine from parts**: take components from a tray with
quantity limits, place them on the stage, configure each within its type's
constraint ranges, connect them to each other and to a motive source, and hit
Go. Goals are **transport**: move an element or elements from a start
position to end position(s), possibly through intermediate positions. Both
are specced below — "The core loop", "Challenges: the transport goal model",
"The difficulty palette", and Plan view inside the core loop. The v1
inheritance of adjusting a pre-built mechanism's sliders is retired; anything
still phrased in slider terms is a leftover to re-derive, not a decision.
Construction is **Stage 1.5** — numbered fractionally so every existing
"Stage N" reference in `src/`, the tests and the seam table stays true.

**Settled 2026-08-31:** the isometric presentation destination with face-on
editing (decision 7 below, staged at 5.5); the Kit progression tracks
("The Kit"); the Challenge view / Plan naming (no "Bench"); and `design/` as
the content source of record ("The design catalog").

**Also expect to move:** individual level types, the twelve places, UI
layout, and the fine content of Stages 4–6, which are ordered but not yet
designed in detail against the new model.

The process rules in **Session protocol** are deliberately written to survive
all of this: they name properties, not functions.

## Decisions already made (do not relitigate)

1. **Stack:** Vite + TypeScript + pixi.js for the scene, vitest for tests, plain
   DOM/CSS for UI panels. **No React** — add a framework only if UI state sync
   becomes a real source of bugs, and say so in PROGRESS.md first. No other runtime
   dependencies without a note in PROGRESS.md justifying each.
2. **Sim architecture — crisp clockwork with real dynamics, no physics engine.**
   The closed-form solver (ported `geom.js`) stays the ground truth for *where*
   every joint is: positions are always exactly on the mechanism's true path, zero
   drift, deterministic. On top of it:
   - **1-DOF dynamics** for *how fast* it moves: the whole mechanism's state is the
     input angle θ. Integrate `θ̈ = (τ_input − τ_gravity − τ_load − τ_friction) / I(θ)`
     with effective inertia I(θ) computed from link masses over the sweep (kinetic
     energy reduction). This gives honest momentum, coasting, shoves, and motor
     stall — along an exact path.
   - **Quasi-static force analysis** per frame for stress and breakage (small linear
     system for pin reactions and link axial forces). This is the same free-body
     analysis an FRC student does on paper, which is the point.
   - **Free-body tumble integrator** (~30 lines) for broken pieces and launched
     projectiles. No collision engine; world interactions are defined targets.
   - **Scales to several machines.** Each independently powered mechanism — or
     group coupled by transmission — is its own 1-DOF system with its own θ. A
     carried payload is a point mass added to I(θ) and to the gravity torque at
     its carrier point; a released one hands off to the tumble integrator. Goal
     zones may move along scripted paths, and scripted actors are data
     (deterministic timelines that grab payloads, move zones or place loads),
     never physics.
   - Revisit (Rapier, WASM) only if a future level genuinely needs multi-DOF
     floppiness — ropes, chains, slack belts. Note it in PROGRESS.md if you get there.
3. **Art:** painted storybook (soft light, textured brushwork, warm workshop,
   Ghibli-adjacent). Raster sprites, AI-generated per the Art track below.
4. **Units:** real metric — mm, N, N·m, RPM, watts. Motor curves are the real DC
   model τ(ω) = τ_stall·(1 − ω/ω_free). FRC-flavored fictional motor names.
5. **Saves:** localStorage as v1, plus an export/import save-string (students move
   between machines).
6. **The v1 crown jewels survive:** the geometry solver with branch tracking, the
   backwards level generator (goals read off a working mechanism, which is then
   partly disassembled into the tray), the skill shelf with the forgetting
   curve, three-state fog of war, side-quests.
7. **Presentation destination: isometric** (decided 2026-08-31). The world is
   painted isometric dioramas that pan; every mechanism still lives and
   solves on a flat plane embedded in that scene — a wall, a floor trapdoor,
   a gantry face. Editing is always face-on: the camera swings square to the
   active plane for Build and Plan, and single-plane runs default to face-on
   too, because foreshortening hides the true shape of a path and the path
   is the lesson. Isometric is for establishing shots, multi-plane machines,
   and celebration. Technically this is not a 3D engine: an isometric view
   of a flat plane is one affine transform, pixi container math, and the
   solver does not change. Built as Stage 5.5, after the mechanics and
   before art production; the face-on view survives forever as the editing
   view, so nothing built before it is wasted.

## The core loop

Every challenge opens with a **goal** (a transport job — next section), a
stage whose terrain, zones and obstacles are part of the puzzle, *maybe* a few
**fixed parts** already mounted, a **tray** of components with quantity
limits, and a motive source (given, or in the tray). The primary mechanic is
construction: take parts from the tray, place them, configure them, connect
them, power them, and commit to a run.

- **Build mode.** Machine parked, full editing. Place parts from the tray;
  configure each within its type's constraint ranges (a link's length between
  its min and max, an anchor only on mountable ground); connect parts to each
  other and to the motive source; remove a part and it returns to the tray.
  In the Challenge view, configuration is direct manipulation — stretch a
  link, swing it to an angle, turn a motor's dial — with no numbers shown;
  the numbers live in Plan. The player can still grab the crank and scrub the assembly by hand to
  explore the motion slowly. No powered animation. No goal checking —
  fiddling is exploration, and a lucky pose can never win.
- **Plan view.** Build mode has two skins over the same editing. The
  **Challenge view** is the painted diorama — never named in the UI, where
  the header simply shows the challenge's own title (`challenge` in code).
  **Plan** is a blueprint: white lines on a
  drafting-blue grid, the stage's important elements and locations as soft
  white line art behind it, and CAD-style decoration on every placed part —
  dimension lines with lengths, angle arcs, anchor coordinates, the goal
  path's tolerance ribbon. Same tray, same placement mechanic, same rules.
  Every configured value (length, angle, motor speed) is editable from either
  view, but **numbers are Plan-only**: configured values as figures, numeric
  input fields for exact entry, and derived relationships (Grashof sums,
  ratios, transmission angle) decorate Plan and never the Challenge view.
  Cards, debriefs and the handbook keep their live numbers in any view — the
  rule governs on-stage decoration, not the teaching moments. In Plan, edits
  snap — positions to the grid, lengths and angles to fixed increments; what
  snaps is the value the gesture edits; holding Option (Alt) suspends
  snapping while held; a typed value is exact and stands. Challenge-view
  drags stay free. Plan is not available from the first level: a short
  tutorial set early in the curriculum (the drafting table) introduces and
  unlocks it. Its CTA, **Build**, returns to the Challenge view and plays a
  short deterministic construction animation — anchors first, then links
  outward, carrier last; skippable. (Terminology: the *mode* is Build; the
  Challenge view and Plan are its two skins — the Challenge view is never
  named on screen, and the button named Build lives in Plan.)
- **Test mode.** One explicit commit — **Go**. (Stage 1 shipped this button
  as "Run it"; rename when next touched.) Editing locks in both views. The
  level's power source drives the machine. Winning requires the goal predicate
  to hold **over a sustained window** — a full crank revolution, a full rock
  period, or N seconds, defined per goal type — never at an instant.
- **Inspect.** On success the machine freezes in the winning configuration,
  parts labeled, and a debrief card states *why it works with the player's own
  numbers plugged in* ("38 + 61 ≤ 45 + 58 — your shortest bar can fully rotate;
  that's what makes it a crank"). Stars are awarded here, after understanding.
- **Rule stated to the player once and enforced everywhere: you never edit a
  machine while it is moving.** Plan is an editing view, so it obeys the same
  rule; the Path Visualizer does too.

Naming: every part type gets a one-time ~5-second **introduction card** on first
encounter (CRANK — the bar the power turns; it goes all the way around. ROCKER —
a bar that can't complete a circle; it rocks like a wiper). Hovering any part
always shows its name. Everything encountered lands in the **Machinist's
Handbook** — a codex with, per entry: plain-words definition, diagram, the formula
(live numbers when opened mid-level), real machines that use it, and an **FRC
corner** (where this shows up on a robot: four-bar intakes stay level, over-center
climbs hold with power off, bad transmission angle is why arms stall).

## Challenges: the transport goal model

Every challenge's win condition is a journey: get **payload(s)** from where
they start to where they belong, possibly through intermediate positions.

- **Payload.** The element to be moved. It has mass (feeding dynamics and
  forces once those stages land), a shape class — point-like, long, bulky;
  long ones make orientation matter — and optionally fragility, spill limits,
  or behaviour (see the palette below).
- **Carrier.** Payloads ride a carrier part — hook, cup, platform, needle
  tip. Pickup happens when the carrier enters the pickup zone meeting that
  zone's conditions (slow enough, oriented right); release likewise at a
  dropoff — or anywhere, on levels that allow throwing, after which the
  payload flies under the free-body tumble integrator and must land in a
  target zone. While carried, the payload's mass rides the carrier point. No
  collision engine, still: pickups, dropoffs, obstacles, hazards and landings
  are all defined zones — the existing rings-and-zones machinery grown up.
- **Journey.** An ordered list of waypoint zones from start to end(s), each
  with a tolerance (a wide corridor down to a tight ribbon), and optionally
  an orientation window (keep the cup level), a speed window (gently through
  the glassworks; fast at the release point), a dwell (hold at the filling
  stop for a beat), or **parking** — arrive and stay put with the power cut,
  which is the over-centre lesson as a goal. Multiple payloads can share a
  journey, each have their own, or need sorting — *which* payload goes where.
- **The sustained window survives unchanged.** A journey must complete within
  one committed run, and throughput goals ("three buckets a minute") judge
  the window, never an instant — exactly as Stage 1 built it.
- **Mechanism properties stop being goals.** "Make this a crank" and Grashof
  checks become what the debrief and handbook teach about the machine that
  did the job. A full-revolution teaching level is still a journey: the
  payload is a point on the wheel and the waypoints run all the way round.

## The difficulty palette

Difficulty is which knobs a level turns and how far. The knobs, grouped by
what they constrain; the stage column is where the engine first supports each.

**The goal**

| knob | from → to | stage |
|---|---|---|
| payload count | one → several → a sorted set | 1.5 |
| waypoints | A→B → via points → round trip | 1.5 |
| path tolerance | wide corridor → tight ribbon (straight-line linkages live here) | 1.5 |
| orientation | free → keep level → deliver at an angle | 1.5 |
| speed & dwell | free → gentle (fragile) → fast at a point (launch) → hold for a beat | 2 |
| sequencing | any order → fixed order → per-payload destinations → arrive together | 1.5–2 |
| throughput | deliver once → N per window (forces a cyclic machine) | 2 |
| parking | stop anywhere → arrive and hold with the power cut | 2 |

**The build**

| knob | from → to | stage |
|---|---|---|
| mechanism class | lever → four-bar → slider / six-bar → compound trains | 1.5 |
| coordinating mechanisms | one → two or more, with a handoff zone between carriers | 2 |
| phasing | free → machines timed against each other → against a fixed pre-placed machine the player cannot edit | 2 |
| fixed parts | helpful scaffold (an anchor right where you want one) → hostile constraint (a mandatory link of awkward length; a pre-placed machine at fixed phase) | 1.5 |
| power routing | a source per machine → one source, many machines, shafts/belts/gears from the tray → sources that must not fight | 2 |

**The stage**

| knob | from → to | stage |
|---|---|---|
| obstacles | open air → keep-out zones for the payload → for the links too | 1.5 |
| mounting | anchors anywhere → only on marked terrain (the river-locked wheel is this knob) | 1.5 |
| space | open stage → the whole machine must fit a box | 1.5 |
| moving targets | fixed dropoff → the dropoff rides a scheduled cart | 2 |
| hazards | none → zones that cost the payload or a star (fire, water) | 2 |

**The payload**

| knob | from → to | stage |
|---|---|---|
| mass | light → heavy enough to stall motors and snap links | 2–3 |
| shape | point → long or bulky (orientation and clearance both bite) | 1.5 |
| consistency | rigid → sloshing or fragile (spill limits are tilt + acceleration caps; no fluid sim) → changing (melting ice is a timer worn by the payload) | 2–3 |
| behaviour | inert → antagonistic: violate its approach rules and it escapes or relocates (the tumour extraction: creep the needle tip down a tight ribbon, then one fast linear stroke before it reacts) | 5 |

**Adversity and time**

| knob | from → to | stage |
|---|---|---|
| the clock | none → soft (a star) → hard (the building burns down first) | 2 |
| actors | none → a thief (grabs a payload sitting in a grab zone during its scheduled window) → a target-mover → a saboteur (a scripted load lands on a link mid-run; forces and breakage take it from there) | 3 hook, 5 content |
| power weather | steady → varying over the run (the river swells and slackens) | 2 |

**The kit**

| knob | from → to | stage |
|---|---|---|
| the tray | generous → exact → decoys included (parts that fit nothing) | 1.5 |
| config ranges | wide → narrow (min/max link length, quantized mounting holes) | 1.5 |
| power budget | plenty → a source that only feeds the weaker motors; a wound spring holding one run's worth of energy | 2 |
| information | full view → scarce Path Visualizer charges → blind | 4 |

Principles that govern the palette:

- **Most knobs have a helpful end and a hostile end.** Fixed parts scaffold
  early levels and constrain late ones; a generous tray is freedom, an exact
  tray is the puzzle. Early levels sit at the helpful end.
- **One new knob at a time.** A level may turn several familiar knobs but
  introduces at most one the player has never met.
- **Adversity is announced, and deterministic per seed.** The thief's rounds,
  the cart's timetable and the river's swell are visible before Go (Plan view
  draws them as schedule annotations). Same seed, same build, same run: every
  level is solvable by design, never by reflexes — the player has no controls
  during Test. The exception is the hand crank, where live cranking is the
  point, and hand-crank levels may lean on it for timing challenges.
- **The generator records which knobs a level turns**, so the curriculum can
  ramp them deliberately and the map can promise what a place teaches.

## Power progression = "who turns the crank"

| tier | source | model | teaches |
|---|---|---|---|
| 0 | the shove | impulse on a lever/pendulum, motion decays | gravity, pivots, friction; motivates wanting power |
| 1 | hand crank | player drags in circles in Test mode; torque cap, RPM cap — when geometry binds, the crank goes heavy under the cursor and lags | force transmission, felt before it is named |
| 2 | water wheel | constant torque, free, but mounts only at river-locked anchor points | steady power, placement constraints, the map as mechanics |
| 3 | motors | τ(ω) line per motor tier; stall → warning → burnout; upgrades and gear ratios bought | torque vs. speed, gearing, why geometry beats a bigger motor |

The weak motor is deliberately first: it stalls, and the fix is leverage or
transmission angle, not money. That's the lesson that makes everything click.

## Materials

Balsa → pine → oak → brass → aluminum → steel. Four properties each: density
(weight cascades into loads and motor demand), strength, stiffness (visible flex
before failure), cost. **Buckling makes length structural**: a long thin bar in
compression fails at loads a short one shrugs off (F_crit ∝ E/L²) — so link length
is a structural tradeoff, not just a kinematic choice. Overloaded parts flex and
shed splinter/creak FX as a warning, then snap: debris tumbles, the machine halts,
and a **post-mortem card** names the culprit with numbers ("the balsa coupler
buckled — 14 N compression, its limit was 8 N"). The **Engineer's Lens** overlay
colors every link by utilization % and can pop a free-body diagram per link.
Joint hardware (peg → pin → bushing → bearing) is a *future* second axis — leave
room in the data model, do not build it.

## Path play (two modes, both governed by the no-edit-while-moving rule)

1. **Path Visualizer (budgeted tool).** Build mode, select a point, spend a charge:
   editing locks, one slow powered cycle traces the path, the trace fades ~2 s
   after returning to editing. Default 3 charges per level; unspent charges are
   bonus points. The always-on trace of v1 is gone everywhere — seeing the future
   always costs, which is what forces the mental-simulation skill.
2. **Guess the Path (side-quest type).** Shown a mechanism, the player draws the
   path a marked point will take. Score: resample drawn stroke and true curve by
   arc length; accuracy = % of drawn samples within a tolerance ribbon of the
   curve; coverage = % of true samples near the stroke; score = min of the two
   (coverage stops single-lobe answers to figure-eights). Feedback colors the
   *player's* stroke hot/cold per segment — red where far off — and never reveals
   the true curve until pass or surrender.

## Stars and economy

- Star 1: solve. Star 2: parts left in the tray. Star 3: level-specific —
  **overdrive** (survive a 2× speed run: safety margin), frugal, blind, or
  finish-with-charges-unspent.
- Stars are currency. The shop sells material catalogs, motor tiers, gear
  ratios, and the Guild's Kit tools (next section).
  Per-level trays (Poly Bridge model) keep every level a fair puzzle —
  you can never grind your way past a design problem.
- Each major system enters the curriculum as a *place*: power at the river,
  breakage and forces at the mine, materials and motors at the foundry. The
  terrain map is mechanically meaningful, not decoration.

## The Kit — tool progression

The conventional builder-game unlock ladder, in valley fiction. Two tracks:

- **Milestones** — everyone gets them, in order: core capabilities unlocked
  by short tutorial challenge sets. The Path Visualizer at the Workshop, the
  Drafting Table (Plan view) at the Drawing Office, the Engineer's Lens at
  the Mine. A milestone is taught, not bought.
- **Guild purchases** — the player's choice: helper tools bought with stars,
  offered by **Guild rank** (Apprentice → Journeyman → Craftsman → Master →
  Grandmaster, from total stars earned) and gated by curriculum so nothing
  is sold before the problem it solves exists. Specced in `design/skills/`:
  the Treacle Clock (slows a level's schedules for one run), the Conductor
  (auto-phases multiple mechanisms' start offsets — and only that), Goose
  Grease (widens tolerance ribbons for one run, greasily, with a goose), and
  the Plan-only auto-fixers — Square-Up, Twin Pins, the Millwright's Thumb —
  each narrowly scoped to one arithmetic fix, plus clip-on Instruments (live
  formula gauges).

Rules that keep it honest: helper tools run on **per-challenge charges**
(unspent charges are bonus, matching the Path Visualizer); a "clean hands"
star-3 variant rewards winning without spending any; helpers can never be
*required* for stars 1–2 — they are the dignity valve that lets a stuck
player through, not a tax; and every auto-fixer shows the arithmetic it
used, because a fixer that explains itself is a tutor and one that doesn't
is a cheat. The v1 skill shelf (pattern stamps, the forgetting curve) is a
separate, surviving system: the shelf is what the player *knows*, the Kit is
what the player *owns*.

## Academic decorations — the formula set

Shown on debrief/handbook cards at the moment they are used, never before:
Grashof `s + l ≤ p + q`; transmission angle μ with the keep-it-45°–135° rule;
mechanical advantage `MA = τ_out/τ_in = ω_in/ω_out`; lever law `F₁d₁ = F₂d₂`;
motor line `τ = τ_stall(1 − ω/ω_free)`; power `P = τω`; gear ratio
`τ·N, ω/N`; buckling `F_crit ∝ E/L²`. That is the complete v2 set — resist adding
more until these are all landed and felt.

## The design catalog (`design/`)

The content brain of the game lives in `design/`, one file per idea:
`WORLD.md` (the valley, the story arc, how v1's twelve places became v2's
twelve regions), `CAST.md` (recurring characters and antagonists), `themes/`
(one file per region), `linkages/` (one per pattern: parameters, what
turning each one does, real-world uses, challenge hooks), `skills/` (the
Kit), and `challenges/` — 50+ challenges, each a standalone brief in a fixed
format (story, goal, scene, tray, solution sketch, difficulty dials,
debrief) written to be handed to a later session or subagent as its build
prompt. `design/README.md` is the format contract. Challenge files are the
spec-of-record for content: Stage 5's curriculum remap consumes them, scene
setup and art briefs derive from their Scene blocks, and the backwards
generator seeds from their Solution sketches. Infinite procedural levels
remain a later ambition — the catalog is deliberately shaped as the training
set for that system, so nothing written now is wasted then.

## Stages

Work in order. **Stop for a playtest after every stage.** Do not build ahead.
Each stage names a recommended model: Opus for architecture/math-critical work,
Sonnet for well-specified UI, content, and integration grind.

**Every stage ends with the reviewer pass, before the playtest** — the
`stage-reviewer` agent in `.claude/agents/`. It is adversarial by design: it
strips comments that assert what the code does, then hunts for a quantity
derived twice with nothing comparing the derivations. Model choice does not
substitute for it. Stage 0 was built with a stronger model than this document
recommended and still shipped a renderer bug that survived two stages and a
playtest, because the bug was in the part nobody thought was hard.

### Stage 0 — Platform port (Sonnet; Opus review of the renderer skeleton)
Scaffold Vite+TS+pixi+vitest. Port `geom.js` and all 32 self-checks to typed
modules and vitest (add cases as you find gaps). Port the level generator,
themes, skills, and map logic as data+logic modules. Build the new renderer
skeleton: layered pixi scene, bars as three-slice sprites (two caps + tileable
shaft, stretched to length) using one placeholder painted wood texture, pin
hardware sprites, drop shadows, simple parallax layers. Port joint-drag (track on
window) and the slider panel. Keep v1's always-running behavior temporarily.
Minimal ugly map screen. localStorage port.
**Done when:** every v1 level is playable on the new stack, tests green.

### Stage 1 — Build / Test / Inspect + naming (Opus core; Sonnet cards/handbook)
The mode state machine and sustained-window goal evaluation as specced above.
Hand-scrub crank in Build. Interim Test power = constant-speed auto-crank.
Debrief cards with live numbers (template per concept). Part introduction cards
(~8). Hover names. Machinist's Handbook shell + first 12 entries (Opus drafts the
entry copy — concise, FRC corner included).
**Done when:** winning is impossible outside Test mode, every win explains itself,
and a new player can name every part on screen by hovering.

### Stage 1.5 — Construction (Opus — this is the core-loop rework)
The action model specced in "The core loop", replacing v1's inherited sliders.
The tray (types, quantities, per-type config ranges); placing, configuring,
connecting and removing parts; connecting a chain to the motive source; Go
runs whatever was built. The player's connectivity graph compiles into the
chain the solver runs — `geom.ts` should not need to change, it already
answers "where is every joint"; what changes is who assembles the chain.
Unconnected or undriven parts park, and the fail card says why. Transport
goals v1: payload, carrier part, pickup/dropoff/waypoint/keep-out zones,
tolerance ribbons — judged on the swept path (kinematic; speed, timing and
throwing wait for Stage 2's dynamics). Generator rework: build the solution
mechanism exactly as today, read the journey off its own motion, then
**disassemble** the player's share into the tray — the parameter-scramble is
retired; what stays mounted is the fixed-parts knob, and `L.solution` keeps
the assembled machine, so a hint ghost-places one part, drawn
blueprint-style. Skill-shelf stamps become sub-assembly stamps (a remembered
four-bar placed as one gesture); port the pricing, don't redesign it.
Re-express the existing curriculum as minimal transport goals so every place
stays playable end to end.
**Done when:** a fresh save can play at least six levels spanning lever →
four-bar → slider-crank entirely by tray → place → configure → connect →
power → Go; the generator emits tray/fixed/journey for every concept; the
recorded solution is minimal (remove any one part and the journey check
fails); and winning is still impossible outside Test.

### Stage 2 — Dynamics and power sources (Opus — hardest math of the project)
The 1-DOF integrator: I(θ) from link masses via kinetic-energy reduction over the
existing 480-sample sweep; gravity torque via virtual work from CoM heights;
joint friction (constant + viscous); semi-implicit Euler, fixed dt. Power sources
as data on levels: shove, hand crank (with the heavy-under-load drag feel),
water wheel (anchor-locked), motor tiers with τ(ω) lines and stall→burnout.
Free-body tumble integrator (used for debris next stage; prove it on a dropped
part). Remap early curriculum: Workshop levels become shove levels.
New since the construction pivot: one θ per power group, and transmission
parts (shafts, belts, gears) in the tray so one source can drive several
mechanisms — a coupled group is still one θ, and a source's torque/power cap
is shared by everything it feeds. A carried payload's mass enters I(θ) and
the gravity torque; release hands it to the tumble integrator, and landing
zones make throwing a goal. Time becomes real here, so the palette's clocks,
speed windows, dwells, moving targets and power weather all switch on.
**Done when:** with friction at zero a shoved pendulum conserves total energy
over a long run, and with friction on its peak amplitude decreases every
cycle and never grows; the weak motor stalls on bad geometry and runs after a
leverage fix; the hand crank goes heavy near toggle; one water wheel drives
two mechanisms through a shaft and both journeys judge correctly; and a
payload released mid-swing lands where a closed-form ballistic arc says.

Before the reviewer pass, a second model **independently derives** I(θ), the
gravity torque and the motor line from the physics and diffs against the
implementation. Not a code review — a derivation race. A plausible wrong
formula is what this catches and what nothing else will.

### Stage 3 — Forces, materials, breakage (Opus statics; Sonnet UI/FX)
Per-frame quasi-static solver: pin reactions + link axial forces (small linear
system, Gaussian elimination — ~10 unknowns, trivial cost). Material catalog and
per-link material picker in Build mode. Checks: tension vs. strength, compression
vs. buckling limit, pin shear vs. one hardware rating. Flex rendering (bend the
shaft sprite as a curve proportional to load/E), warning FX, snap + debris,
post-mortem card, Engineer's Lens with per-link FBD popup. Overdrive star.
Breakage enters the curriculum at the mine place; earlier levels get generous
default materials so it stays rare there.
Payload weight cascades into link loads like any other mass. Add the external
damage/load event — a scripted mid-run load spike on a named link. It is the
saboteur's hook (content arrives in Stage 5) and the general mechanism for
"something happened to the machine during its run".
**Done when:** a long balsa link buckles where a short one survives; a
near-toggle geometry snaps a "strong enough" bar and the Lens shows the spike;
forces recomputed from the solver's own answer sum to zero at every pin; and
a scripted mid-run load event breaks a machine that survives without it, with
the post-mortem naming the event.

Same independent-derivation pass as Stage 2, on the free-body equations.

### Stage 4 — Path play + Plan view (Sonnet; Opus reviews the scoring math)
Path Visualizer charges + edit-lock + fade, charge economy into scoring.
Guess-the-Path drawing UI, resampling/scoring/hot-cold exactly as specced,
integrated as a side-quest type beside blind/frugal/sprint.
Plan view, as specced in the core loop: the blueprint render layer (white
lines on drafting blue, grid), CAD decorations (dimension lines with lengths,
angle arcs, anchor coordinates, tolerance ribbons), the stage's elements as
soft white line art — sourced from the vector prop paths the Painter adapter
already carries, which therefore survive Stage 6: the Challenge view gets
painted, Plan keeps the lines. The Build CTA and the deterministic construction
animation. The blueprint layer is a second renderer over the same solver
positions, so it gets the same endpoint seam test `frameBar` has, and every
dimension it prints is read from the same value the panel and debrief use.
Numeric editing lands here too: input fields with units on every configured
value, snap-to-grid and angular increments with the Option override, and the
Stage 1 numbers panel retires — its live readouts become Plan decorations.
(Until this stage the panel survives in the Challenge view as the interim
instrument, the one standing exception to the numbers-are-Plan-only rule.) Build the
short tutorial set that introduces and unlocks Plan. A parametric constraint
system — one part's value defined in terms of another's — is out of scope
until the owner asks.
**Done when:** both path modes play end-to-end on at least six levels and a
figure-eight cannot be passed with a single-lobe guess; a level can be played
start to finish without leaving Plan except to press Build and Go; the
blueprint's line endpoints and printed dimensions pass their seam tests; a
snapped drag lands exactly on the grid or increment and the same drag with
Option held does not; a typed 137.5 mm survives unrounded; and the tutorial
set unlocks Plan on a fresh save.

### Stage 5 — World, economy, curriculum, adversity (Sonnet content; Opus generator/balance)
Terrain-map screen replacing the node map: places pinned to meaningful geography
(river → wheels, mine → torque, foundry → motors/steel), three-state fog applied
to painted art (placeholder paint until Stage 6). Budgets, stars-as-currency,
shop. Generator emits tray/material/power fields and records which palette
knobs each level turns, so the curriculum can ramp them deliberately.
Curriculum remap across the 12 places with each machine's *purpose* visually
explicit (the wiper is on a truck, the claw is in a projector). Save export.
Balance pass. Revisit how skill-shelf stamps price into the economy.
Then the adversity content the engine hooks are waiting for: the
scripted-actor system (deterministic timelines — the thief's grab windows,
the target-moving cart, the saboteur triggering Stage 3's damage events),
antagonistic payloads with approach rules (the tumour extraction), hard-clock
fictions (the burning building), varying power over a run. Adversity is
announced: routes and schedules are visible before Go, drawn in Plan view as
schedule annotations. This stage is two playtests: **5a**
world/economy/curriculum, **5b** adversity.
**Done when:** a fresh save plays place-to-place with visible purpose, gated
power/materials, and no level is winnable by wallet instead of design; every
adversary level is beatable by redesign and provably deterministic (same
seed, same build → identical run); and no level introduces more than one
palette knob the player has never met.

### Stage 5.5 — Isometric presentation (Opus renderer seams; Sonnet scene work)
Decision 7 executed. Scenes assemble from challenge-file Scene blocks as
painted isometric dioramas with a panning camera; each mechanism plane
embeds via one affine transform; draw order and occlusion between planes and
props; the camera swing between face-on (Build, Plan, single-plane runs) and
isometric (establishing shots, multi-plane runs, celebration); two planes
per challenge to start. Side-on levels keep working as the degenerate case
of a single face-on plane.
**Done when:** a two-plane challenge (floor trapdoor + wall crane) plays end
to end in iso with editing face-on; the plane transform has a seam test
(solver point → screen position, checked against the same transform the
sprites use); and every pre-5.5 level still renders and passes its tests
untouched.

### Stage 6 — Art production and integration (owner + any model for prompts; Sonnet integration)
Execute the Art track backlog below: generate, cut, and integrate the full asset
set; lighting/shadow tune; celebration polish. Plan view needs no painted
assets — its drafting-paper polish (line weights, grid, paper grain) is
renderer parameters, tuned here.
**Done when:** no placeholder textures remain, the map reads as one painted
terrain, and Plan view still draws from the surviving vector paths.

Unscheduled / explicitly out of scope until asked: sound and music, mobile,
joint-hardware axis, level editor, Rapier.

## Art track (runs in parallel, do not block stages on it)

During Stages 1–2, produce the **style bible**: one terrain-map concept board,
one diorama board **plus one isometric scene board** (decision 7 — scenes
are painted at the iso angle, so the bible must prove the style works
there), one parts board (all six materials as bar sprites: caps +
tileable shaft + broken halves), hardware, the four power sources, UI paper
(cards/handbook/map pins). Painted storybook; consistent palette anchored on
v1's warm terracotta/oak/sage so old screenshots still rhyme. Assets are
AI-generated: keep every prompt in `assets/prompts.md` so any piece can be
regenerated in-style. Stage 0's renderer must consume real sprite dimensions
from day one so the Stage 6 swap is a file swap, not a refactor. Plan view is
the exception: it is renderer-drawn line art, never sprites, and the vector
prop paths behind the placeholder backdrops are its permanent source — Stage
6 replaces them in the Challenge view and keeps them for Plan.

## Session protocol

- Update `PROGRESS.md` before ending every session: stage checklist, decisions,
  what is next — written for a Claude that has never seen this conversation.
- Stop for the owner's playtest at every stage boundary. Do not build ahead.
- **Run the `stage-reviewer` agent at every stage boundary, before the
  playtest.** It also strips comments that assert what the code does: an agent
  reasoning from prose inherits whatever the last agent believed, and a
  confident comment explaining the very transform it got backwards is how the
  Stage 0 renderer bug passed review. Comments for human readability can be
  added back once the code is settled.
- **Every claim worth keeping belongs in a test, not a comment.** Prose
  degrades silently; a test does not.
- **A regression test must be seen to fail.** Reintroduce the bug, watch it go
  red, restore. A test written after a fix proves nothing until it has failed.
- **Prefer invariants to expected values.** Energy is constant when friction is
  zero; forces at a pin sum to zero however you solved for them; doubling every
  load doubles every force. These catch sign errors, factors of two and unit
  slips with nobody knowing the right answer in advance — and they keep working
  when the design changes underneath them, which it will.
- **A quantity that exists in two places gets compared in one place.**
  `PROGRESS.md` keeps the running seam table; every stage adds its new seams to
  it. Anything whose output is judged by eye ships with one seam test against
  the source of truth it renders — pixi transforms resolve without a GPU, so
  "the renderer cannot be unit-tested" is false here, and believing it cost two
  stages.
- **Done-when criteria must be able to go red.** "Believably", "feels" and
  "looks right" cannot fail, and they mark where the next bug will hide. If you
  write one, restate it as something falsifiable before you build against it.
- Never edit `dist/` by hand. Prefer deleting a feature to adding a setting.

## Open questions for the owner (answer whenever — none block Stage 0)

1. Currency fiction: cogs? brass shillings? something valley-themed?
2. Fictional motor names riffing on FRC culture (Sprout-10, Mule-40, Ox-775…) — fun or too cute?
3. Should a finished save be shareable with students as a challenge (export includes their best machines)?
