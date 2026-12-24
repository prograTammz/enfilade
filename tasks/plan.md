# Implementation Plan: A home that looks real (slice 2)

Spec: [SPEC-slice-2-real-light.md](../spec/SPEC-slice-2-real-light.md). Main rule: [specs in, homes and films out](../spec/proposal-films-and-detail.md). Tasks: [todo.md](todo.md). Slice 1's plan and tasks are kept in [slice-1-plan.md](slice-1-plan.md) and [slice-1-todo.md](slice-1-todo.md).

## Overview

39 small tasks in five phases. The first phase finishes one corner of the living room, because the biggest doubt is whether Enfilade can look real at all. Everything else waits for that verdict.

## Design decisions

1. **One light calculation, used twice.** The same code gives rough light live and fine light when preparing. There is no second method that could look different.
2. **Furniture stores its light in its corner points,** not in a picture. A picture would need a library that unfolds each model. Large flat parts are split finer on import, so shadows still show on a table top.
3. **Saved light also stores where it comes from.** Then relief in plaster, wood and tiles shows in bounced light too.
4. **Each light source is one layer with neutral white light at a fixed strength.** Colour, brightness and dimming are multiplied live, so they never need a new calculation.
5. **Direct lamp light is live, bounced lamp light is prepared.** Shadow pictures of lamps are kept, and redrawn only when something near them moves.
6. **One feature for openings.** A shut curtain and the gap under a door both glow with the light behind them.
7. **The engine's decisions are plain data.** One function reads a home and returns what is prepared and what is live, with a reason for each. `explain` prints it and the engine follows it, so the two cannot disagree.
8. **Lamps, trim and cabinets are generated kinds,** like slice 1's curtains and books. Their shapes come only from numbers in the home file.

## Order

```
2.1 downloads ─────────────────────────────┐
2.2 file ─ 2.3 furniture in light ─ 2.4 own light ─ 2.5 relief ─ 2.6 layers ─ 2.7 lamps
                                           │
          2.8 trim ─ 2.9 edges ─ 2.10 hard ─ 2.11 cloth ─ 2.12 camera ─ 2.13 corner
                                           │
                        A: you judge the corner
                                           │
          2.14 explain ─ 2.15 small steps ─ 2.16 finer ─ 2.17 changes ─ 2.18 only data
                                           │
          2.19 openings ─ 2.20 curtains ─ 2.21 gap ─ 2.22 lamps ─ 2.23 times ─ 2.24 panel ─ 2.25 home
                                           │
          2.26 heavy models ─ 2.27 distance ┐
          2.28 cabinets ─ 2.29 fronts ─ 2.30 opening ─ 2.31 hiding ─ 2.32 measure ─ 2.33 kitchen ─ 2.34 joined
                                           │
          2.35 laptop ─ 2.36 iPhone ─ 2.37 guide ─ 2.38 judging ─ 2.39 surprise homes
```

## Phases

| Phase | Tasks | What you can try at the end |
|---|---|---|
| A. The sofa corner | 2.1 to 2.13 | One corner, in late afternoon and at night, beside the photos |
| B. Live | 2.14 to 2.18 | Change the home file and watch the room follow |
| C. The whole home | 2.19 to 2.25 | All rooms, seven lamp groups, four times of day, curtains and the door gap |
| D. Your kitchen | 2.26 to 2.34 | Your kitchen from a spec, next to the original |
| E. Proof | 2.35 to 2.39 | Speed, iPhone, public guide, your camera spots and surprise homes |

## How the spec is covered

| Success criterion | Tasks |
|---|---|
| 1. It looks real | 2.3 to 2.13, 2.25, 2.38 |
| 2. Your kitchen, from a spec | 2.28 to 2.34 |
| 3. Lamps are right | 2.6, 2.7 |
| 4. Night is dark | 2.12, 2.22, 2.23 |
| 5. The gap shows | 2.19, 2.21 |
| 6. Curtains soften | 2.19, 2.20 |
| 7. Fast | 2.13, 2.25, 2.34, 2.35 |
| 8. Small enough | 2.25, 2.34, 2.36 |
| 9. Hiding is invisible | 2.31 |
| 10. No shortcuts | 2.18, 2.39 |
| 11. Live | 2.15 to 2.17 |
| 12. Heavy models | 2.26, 2.27 |
| 13. Nothing breaks | every task |

## What needs you

| When | What |
|---|---|
| Task 2.1 | Approve the list of skies, textures and small models before anything is downloaded |
| Checkpoints A to E | Look at the result and say continue or change |
| Task 2.32 | Nothing to do, but the kitchen's private repository only goes to your two Macs |
| Task 2.36 | Your yes to share over Tailscale, and a few minutes with the iPhone |
| Task 2.38 | Pick three camera spots and judge the pictures |
| Task 2.39 | Write the surprise home and a different kitchen |

If you are away, work goes on up to the next point in this table and stops there.

## Where work happens

- Engine work goes on `slice/2-real-light`, branched from `slice/1-apartment`. Each smallest logical change is one commit, pushed to GitHub and the mini after all tests pass.
- Full tests, browser tests and fine light run on the mini. Speed is measured on the laptop in a visible window, only when nothing heavy runs beside it.

## Usage limit

- Read the 5-hour and weekly usage before and after each task, and log both in `tasks/usage.json`.
- Start a task only with at least 25% of the window left. At 90% used, commit what works, note the next step and pause until the reset.

## Risks

| Risk | Impact | What we do |
|---|---|---|
| The corner still looks like a render | High | Judged first. Each step gets a before and after picture, so we see which one helps |
| Light with furniture takes much longer | Medium | Measured in 2.3. The light uses the medium version of each model |
| Light in corner points shows triangles on large flat parts | Medium | 2.4 splits them finer and tests a table top with a sharp shadow |
| More layers and lamps break the speed limit | High | Speed is measured in 2.13, before the other rooms get lamps |
| Rough light in 5 seconds is out of reach | Medium | 2.15 measures it first, and you hear the real number |
| Three times as much saved light | Medium | Each layer only holds the rooms its light reaches. 2.25 has a size limit |
