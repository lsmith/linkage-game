---
id: foundry-1
title: First Spark
theme: foundry
linkage: crank-rocker
also: [levers]
power: motor-1
difficulty: 5
stage: 2
kit: [path-visualizer, plan, lens]
knobs-up: [power budget]
knobs-down: [tray, path tolerance]
new-knob: power budget
status: concept
---

## Story

Vessa the Founder sets a motor on the bench the way other people
present a puppy: the Sprout-10, smallest of her wall, hums with more
confidence than capability. "Everyone buys the big one first," she
says, stopping you before you can. "Everyone learns nothing. The
Sprout will lift your door bar — after *you* stop asking it to be
strong and start letting it be clever."

## Goal

The furnace door bar (payload, moderately heavy) must swing from
closed to the open latch zone, sustained cycles across the window —
driven by the weakest motor tier, whose τ(ω) line simply cannot brute
the naive geometry: the stall→warning→burnout sequence is this level's
designed first act.

## Scene

The foundry's small bay: door bar on its fixed hinge, motor mount
plate, room to re-pivot. The motor's τ(ω) curve is printed on its
housing — the first time the player sees the line they'll live under
forever.

## Tray

Two bars, pins, motor (mount-locked to the plate). No bigger motor
exists in the shop yet, by policy, Vessa's.

## Solution sketch

The naive direct crank stalls at the door's worst angle. The fix is
leverage: longer input moment or healthier transmission angle through
the heavy arc — geometry dropping the torque demand under the
Sprout's line. The Lens + Torque Dial show demand vs. the line
crossing into the possible.

## Difficulty dials

Rated 5: one stall, one insight, the project's thesis lesson. Easier:
print the demand curve overlaid on the motor line by default. Harder:
a tighter latch zone at the arc's far end, where the geometry that
saves torque wants to slack.

## Debrief

THE MOTOR LINE carded: τ = τ_stall(1 − ω/ω_free) with the player's
demand drawn under it, before and after their fix. Vessa, satisfied:
"Now you may look at the big ones. You won't need to for a while."
