---
pattern: leg-mechanisms
family: four-bar (Hoeken/Chebyshev) and multi-bar legs (Klann 6, Jansen 8)
moving-parts: 3 to 7 links per leg + ground
stage: 1.5 (phased pairs need stage 2)
regions: [boneyard]
---

## What it is

A stride is a coupler curve with a job description: **flat along the
bottom** (the foot on the ground, moving steadily backward relative to
the body) and lifted everywhere else (the foot swinging forward). The
family, by ambition:

- **Hoeken / Chebyshev stride** — a tuned four-bar; flat-bottomed curve
  with near-constant speed along the flat. One crank, one leg, the whole
  idea in minimum parts.
- **Klann leg** — six links; a higher, more obstacle-tolerant step with a
  spidery gait.
- **Jansen leg** — eight links; the Strandbeest limb, a smooth almost
  animal stride from one crank. Its famous proportions are canonical in
  the literature — build sessions derive and verify against the solver
  rather than trusting folklore digits.

A walker is legs **phased**: pairs on one crankshaft, offset so someone
is always standing. That's Stage 2's multi-mechanism coordination wearing
boots.

## The dials

| change | effect | story use |
|---|---|---|
| tune the flat (four-bar ratios) | stride length vs how level the foot rides | don't scuff the seedlings |
| leg segment ratios (Klann/Jansen) | step height and gait character | clear the rubble line |
| crank phase between legs | gait: alternating, galloping, tripod | the ferry-spider's dignity |
| leg count | stability vs tray budget | two legs walk, four legs glide |
| scale | stride size; mass and force scale too (Stage 3) | a beast, not a toy — mind the balsa |

## Real machines

Theo Jansen's Strandbeests, Chebyshev's 1870s walking toy, walking-beam
furnace conveyors, toy walkers everywhere.

## FRC corner

Nobody fields a walking robot (wheels won), but the *flat-with-constant-
velocity coupler segment* is prime intake tech: a surface that sweeps
level and steady past a game piece is a Hoeken flat doing its day job.

## Challenge hooks

Stride-in-ribbon goals (the foot's path IS the journey); obstacle-height
puzzles choosing Klann vs Jansen; phase puzzles (walk without falling —
arrive-together's sterner cousin); big-tray assembly epics where stamps
earn their keep.
