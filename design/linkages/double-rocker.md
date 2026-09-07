---
pattern: double-rocker
family: four-bar
moving-parts: 3 links + ground
stage: 1.5
regions: [puppet-theatre, orchard]
---

## What it is

A four-bar where neither grounded link can turn full circle — both rock.
Driven by grabbing a rocker (or by a crank added upstream), it sweeps
between hard limits: motion with built-in ends. Where the crank-rocker
says "again, forever," the double-rocker says "this far, no farther,"
which is exactly what a nodding head, a gate, or a careful instrument
wants. (The Grashof case with the *coupler* shortest hides a surprise —
the coupler can still spin full circle between the rockers — good trivia
for the handbook, not for the tray.)

## The dials

| change | effect | story use |
|---|---|---|
| link ratios | where the two limit poses sit | aim the sweep exactly shelf-to-shelf |
| approach the limits | motion slows into the ends naturally | a nod that lands softly, no dwell linkage needed |
| ground link length | swing asymmetry between the two rockers | slow reach out, quicker settle back |
| coupler point | curves with two graceful ends instead of loops | gestures that begin and end "posed" |
| near-toggle at a limit | huge mechanical advantage right at the end pose | clamp-at-the-end-of-travel behavior |

## Real machines

Aircraft landing-gear retraction, folding chairs and ironing boards, brake
linkages, animatronic heads, park-bench recliners.

## FRC corner

Any arm that must park precisely at two poses without software endstops:
the geometry *is* the endstop. Cheaper than an encoder and never argues.

## Challenge hooks

Sweeps with mandated end poses; orientation-window gestures; end-of-travel
clamping; puzzles where the tray has no crank and the player must discover
rocking-as-driving.
