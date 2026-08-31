# Build prompt: Linkages — a visual, goal-based learning game

## Goal

Build a browser game that teaches four-bar and related linkages to me and a group of
FRC students. Teach through manipulation, not reading: the player learns each concept
by hitting a goal they cannot hit without it. Every new pattern is immediately reused
or combined with earlier ones. Target: a motivated high-schooler reaches the capstone
in about 45 minutes with almost no text on screen.

## Non-negotiable constraints

**Words are the enemy.** Concepts arrive as animation, color, and constraint — not
prose. Hard budget: no level shows more than ~12 words at once. A level title, a goal
phrased as a state ("platform stays level"), and a nudge that appears only after two
failed attempts. Terms (Grashof, coupler, toggle) appear as a label on a thing the
player has already built and felt, never as an introduction to it.

**Every level is a goal, not a lesson.** The player is given a partial mechanism and a
target condition, and they drag pivots / set link lengths / crank the input until the
condition is satisfied. The sim validates geometrically — no quizzes, no multiple
choice, no "click next".

**Each level reuses prior levels.** Never introduce a mechanism the player then
abandons. Later levels are earlier mechanisms combined, constrained harder, or
inverted (given the motion, find the linkage).

## Curriculum ladder

Build in this order. Each rung is one or two levels. Each must be *needed* to pass —
if a level can be brute-forced without the concept, tighten its constraint.

1. **Grounded bar** — one pivot, one link, 1 DOF. Sweep an arc to a target.
2. **Two-link chain** — 2 DOF, floppy, target is reachable but not repeatable.
   The player should *feel* the ambiguity. This motivates closing the loop.
3. **Four-bar** — close the chain, 1 DOF again, repeatable path. The core object.
4. **Grashof** — set link lengths so the crank fully rotates (crank-rocker) vs.
   rocks (double-rocker). Goal: "make the short link spin all the way around."
   The inequality is discovered by the lengths that pass, then labeled.
5. **Parallelogram four-bar** — keep an end platform level through the full sweep.
   Direct FRC hook: a game-piece intake or arm that stays level.
6. **Non-parallel four-bar / coupler curve** — trace a path through two gates the
   parallelogram cannot reach. Introduces path shaping.
7. **Slider-crank** — rotation to linear and back. Reuse the crank from rung 4.
8. **Toggle / over-center** — reach a dead point that holds a load with the motor
   off. FRC hook: a climber or a latch. This is the level that earns an audible
   reaction; place it deliberately.
9. **Transmission angle** — same linkage, two geometries, one stalls under load.
   Introduce a load and show force, not just motion.
10. **Stacked / six-bar** — a four-bar driving a four-bar for reach and folding.
    Explicitly a combination of rungs 3, 5, and 6.
11. **Capstone** — an open design goal with real FRC constraints: fold inside a
    frame perimeter, deploy past it, stay level, hold at the end without power.
    Multiple valid solutions; validate the constraints, not one answer.

## Technical constraints (these matter — read before choosing a stack)

- **Single-page, no build step, no framework, no dependencies.** One `index.html`
  plus a small number of plain `.js`/`.css` files, opened directly with `file://`
  or a static server. It must run on a school laptop with no install.
- **SVG + vanilla JS** for rendering and dragging. No canvas game loop unless a
  level genuinely needs it; no physics engine — linkage positions are closed-form
  trigonometry (circle-circle intersection for the four-bar), not simulation.
- **Levels are data, not code.** One `levels.js` exporting an array of level
  objects: initial links/pivots, which parameters the player may change, the goal
  predicate, and the ≤12 words of text. Adding a level must be a data edit. The
  engine must not grow a special case per level.
- **State in localStorage**, one key, current level + solved set. No accounts,
  no backend, no analytics.
- Mobile is not a target; a laptop with a mouse or trackpad is.

## Session protocol (I am on Claude Pro — usage is limited and work spans sessions)

- Keep a `PROGRESS.md` at the repo root: the ladder above as a checklist, what is
  done, what is next, and any decisions made. Update it at the end of every session
  before you run out of room. This file is how the next session resumes — write it
  for a Claude that has never seen this conversation.
- Work in this order and **stop for me to play-test after each stage**:
  - **Stage A** — the engine: four-bar solver, SVG render, drag, goal-check, level
    loader, and rungs 1–3 as data. Playable end to end, ugly is fine.
  - **Stage B** — rungs 4–6.
  - **Stage C** — rungs 7–9 (adds load/force display).
  - **Stage D** — rungs 10–11 and a visual pass.
- Do not build stages ahead of the one you are on, and do not scaffold for later
  stages. If Stage A's engine turns out to be wrong for Stage C, changing it then
  is cheaper than guessing now.
- Prefer deleting a feature to adding a setting. No level editor, no undo system,
  no sound, no tutorial overlay framework, no i18n — unless I ask.
- Leave one runnable self-check for the geometry solver (a plain `test.html` or an
  `assert`-based function) — the four-bar math is the one place a silent error
  produces plausible-looking garbage.

## Start here

Read this whole prompt, then build **Stage A only**. Before writing code, tell me in
under ten lines: your file layout, the shape of a level object, and the two or three
design calls you made that I might disagree with. Then build it, create `PROGRESS.md`,
and stop.
