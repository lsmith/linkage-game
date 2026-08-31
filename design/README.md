# The design catalog

This directory is the content brain of Linkages: what the game is about,
who lives in it, which mechanisms carry which stories, and the 50+
challenges that form the curriculum. `BUILD_PROMPT_V2.md` owns *how the game
works*; this catalog owns *what the game contains*. Where they touch (the
difficulty palette, the Kit, stage gates), the spec is the source of truth
and these files reference it by name rather than restating it.

## Structure

| path | holds |
|---|---|
| `WORLD.md` | the valley, the story arc, region order, and how v1's twelve places became v2's twelve regions |
| `CAST.md` | recurring characters and antagonists, with the rules for using them |
| `themes/NN-<region>.md` | one file per region: geography, curriculum, featured linkages, its arc, art motifs |
| `linkages/<pattern>.md` | one file per mechanism pattern: parameters, what turning each does, real uses, FRC corner, challenge hooks |
| `skills/` | the Kit — the tool-progression system (`README.md`) and one file per Kit item |
| `challenges/<region>-<n>-<slug>.md` | one file per challenge, in the template below |
| `challenges/INDEX.md` | the catalog table — derived from challenge frontmatter, regenerable, never hand-edited into disagreement |

## The challenge template

Every challenge file uses exactly this shape. Frontmatter is
machine-readable (the Stage 5 curriculum tooling and, later, the procedural
generator read it); the sections below it are prose for the humans and the
build sessions.

```markdown
---
id: workshop-1
title: The Well Sweep
theme: workshop            # region key, matches themes/
linkage: levers            # primary pattern, matches linkages/
also: []                   # secondary patterns, optional
power: shove               # shove | hand-crank | water-wheel | motor-1 | motor-2 | motor-3
difficulty: 1              # 1–10, predicted; tuned after playtests
stage: 1.5                 # earliest build stage whose engine features this needs
kit: []                    # Kit items the player is assumed to have (e.g. [plan])
knobs-up: []               # palette knobs doing the work (names from BUILD_PROMPT_V2.md §The difficulty palette)
knobs-down: []             # what is deliberately easy
new-knob: path tolerance   # the ONE knob this challenge introduces, or none
status: concept            # concept | specced | built | tuned
---

## Story
## Goal
## Scene
## Tray
## Solution sketch
## Difficulty dials
## Debrief
```

Section contracts:

- **Story** — second person, three to six sentences, in the region's voice,
  using the cast. The player is *in* the story, not reading it. This text
  seeds the level's framing card and the art brief.
- **Goal** — the journey in palette terms: payload(s), start → waypoints →
  end(s), tolerances, orientation/speed/dwell/parking constraints, clock,
  actors. No mechanism-property goals; those belong in Debrief.
- **Scene** — isometric-native staging: the place, the mechanism plane(s)
  (a wall, a floor, a gantry face), where the power source sits, fixed
  parts, obstacles and keep-outs, actor routes and timetables. Written so it
  degrades to side-on: one plane, face-on, until Stage 5.5 lands.
- **Tray** — part types × quantities, config ranges, decoys. The tray IS the
  parts budget.
- **Solution sketch** — the intended mechanism and why it works, as
  *relationships* ("coupler about twice the crank; rocker pivot above and
  right of the door"). Never fake-precise numbers: the build session derives
  exact values against the solver and the backwards generator, with tests.
- **Difficulty dials** — why it sits at its rating; one concrete step easier
  and one harder. This is the tuning surface, and later the procedural
  generator's example set.
- **Debrief** — the concept named and the formula card that fires on the win.

## Authoring rules

1. **Knob names come from the spec's difficulty palette.** Do not invent
   synonyms; the palette is the shared vocabulary.
2. **One new knob per challenge** (`new-knob`), and it must be one the
   region's earlier challenges have established or `none`.
3. **No fake precision.** Stories and sketches carry relationships, not
   measurements the solver hasn't confirmed.
4. **Adversity is announced and deterministic** — any actor in a Scene block
   gets a visible route and timetable.
5. **Same pattern, new problem.** Reusing a linkage is good — that is the
   curriculum — but each reuse must turn a parameter the previous use
   didn't, and the linkage file's "dials" table names which one.
6. **Stage gates are honest.** `stage:` is the earliest engine that can run
   it; do not quietly assume dynamics in a 1.5 challenge.

## How a build session consumes a challenge

Read, in order: this file, the challenge file, its `linkage:` file(s), its
`themes/` file, and `CAST.md` (only the characters named). Then build: the
Solution sketch seeds the backwards generator, the Scene block seeds scene
setup, Goal becomes the journey data, Tray becomes the tray data, Story
becomes the framing card. Update `status:` when done, and regenerate
`INDEX.md` from frontmatter rather than editing it by hand.

## From a fixed catalog to infinite levels (deferred, deliberately)

The eventual procedural generator samples what these files demonstrate:
pick a region, a pattern, a knob set the player has met, then generate the
journey backwards from a working mechanism (the generator already works that
way) and dress it from the region's story stock (cast, props, verbs in the
theme files). The catalog is therefore shaped as that system's training set
— frontmatter is its parameter space, Difficulty dials are its tuning
examples, and theme files carry reusable story ingredients. Build nothing
for this yet; just don't break the shape.
