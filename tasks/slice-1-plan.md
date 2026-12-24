# Implementation Plan: The apartment, whole and rough (slice 1)

Spec: [SPEC-slice-1-apartment.md](../spec/SPEC-slice-1-apartment.md). Tasks: [todo.md](slice-1-todo.md).

This replaces slice 0's plan, which is finished. Its ticked task list stays on the `checks/slice-0` branch.

## Overview

Build the engine in 26 small tasks, in six phases. Each phase ends with something you can open and try, and stops for your approval. The order puts the biggest doubts first: whether an iPhone can show 120 fps, then whether the light looks good, then everything else.

## Design decisions

1. **The engine never touches the web page directly.** Only `src/page/` knows about the page, the screen and touch events. It sends plain messages to the rest. The same engine can then run on a background thread or on the page's own thread, whichever task 1 shows is better.
2. **Light before furniture.** The baked light covers only the building, so it can be finished and judged in empty rooms. If it looks poor, we find out at checkpoint 3 and not at the end.
3. **The building gets its light map layout from its own shape.** Walls and floors are generated, so each surface already has a known place in the light map. No extra library is needed.
4. **Textured materials carry an average colour.** The three.js baker ignores textures and uses plain colours, so an oak floor needs its average colour or it would bounce white light.
5. **Movement runs on a fixed clock, drawing does not.** Physics steps 60 times a second, and the camera moves smoothly between steps, so walking looks smooth at 120 fps and replays stay identical.
6. **Repeated things are drawn together.** Books, chairs and plants share geometry, to keep the number of drawing commands low on the phone.
7. **Speed is measured at every checkpoint,** in a visible window, so a slow feature is caught when it is added.

## Order

```
1 iPhone test ──┐
2 project ──────┼─ 5 picture ─ 6 walk ─ 7 touch ─ 8 doors
3 scene file ─ 4 rooms ─┘         │
                                  ├─ 9 list ─ 10 sun ─ 11 bake
                                  │              │
                                  └─ 12 import ─ 13 placing ─ 14 furniture light
                                                 │
                             15 fabric, 16 books, 17 bathroom ─ 18 apartment
                                                 │
                    19 reflections ─ 20 soft shading ─ 21 sharp when still
                                                 │
                   22 laptop ─ 23 iPhone ─ 24 guide ─ 25 judging ─ 26 surprise home
```

## Phases

| Phase | Tasks | What you can try at the end |
|---|---|---|
| 1. Settle the doubts | 1 to 3 | A 120 fps test on your iPhone, and clear errors for a broken scene file |
| 2. Walk an empty home | 4 to 8 | The bare apartment, on laptop and iPhone, with working doors |
| 3. Light | 9 to 11 | Afternoon sun in the empty rooms, beside the photos |
| 4. Furniture | 12 to 18 | The whole furnished apartment |
| 5. The look | 19 to 21 | Reflections, soft shading and sharp still pictures |
| 6. Proof | 22 to 26 | Speed results, your three camera spots and your surprise home |

## How the spec is covered

| Success criterion | Tasks |
|---|---|
| 1. Complete | 13, 15 to 18 |
| 2. Solid | 6, 8, 13, 18 |
| 3. Repeatable | 5, 25 |
| 4. Fast on the laptop | 22, and every checkpoint |
| 5. Works on the iPhone 17 | 1, 7, 23 |
| 6. Looks right | 10, 11, 14, 19 to 21, 25 |
| 7. A home we never saw | 3, 24, 26 |

The four rules against cheating are enforced by task 2 (the engine cannot import a home), task 25 (you pick the camera spots and judge) and task 26 (surprise home, frozen engine).

## What needs you

| When | What |
|---|---|
| Task 1 | Sharing one page over Tailscale, and about 5 minutes with the iPhone |
| Task 9 | Approve the list of models, textures and sky before anything is downloaded |
| Checkpoint 2 and task 23 | Walk on the iPhone |
| Every checkpoint | Try the result and say continue or change |
| Task 25 | Pick three camera spots and judge the pictures |
| Task 26 | Write the surprise home |

## Where work happens

- Engine work goes on `slice/1-apartment`, branched from `main`. Each task ends with one commit, pushed to GitHub and to the mini.
- Task 1 is a throwaway test on `checks/iphone-120` and is never merged.
- Full tests and Playwright run on the mini. Speed is measured on the laptop and the iPhone.

## Usage limit

- Read the 5-hour and weekly usage before and after each task, and log both in `tasks/usage.json`.
- Start a task only with at least 25% of the window left. At 90% used, commit what works, note the next step and pause until the reset.
- Slice 0's 13 smaller tasks used about 20% of one window. These 26 are larger, so expect to need more than one window. Checkpoints are the natural places to pause.

## Risks

| Risk | Impact | What we do |
|---|---|---|
| The background thread does not give 120 fps on the iPhone | High | Task 1 finds out first. The spec already says what happens then: a steady 60 for normal visitors |
| The method works now, but Apple closes it later | Medium | The engine also runs on the page's own thread, so it falls back to 60 instead of breaking |
| The apartment is too heavy for 8.3 ms per frame | High | Speed check at every checkpoint, a triangle budget in task 12, automatic resolution in task 22 |
| The light looks flat, as in many baked scenes | High | Judged at checkpoint 3 beside the photos, before any furniture work |
| Light leaks or lines in corners, as slice 0 saw once | Medium | Task 11 tests a sealed dark room and every corner |
| Generated fabric looks fake | Medium | Task 15 is judged at checkpoint 4. If it fails, I bring you ready-made models to choose from |
| Large textures use up the iPhone's memory | Medium | Task 12 limits texture sizes and task 23 watches for reloads. Better compression would need a new library, so I would ask first |
| The mini runs short of memory | Medium | Tests run one at a time there. I tell you if results look affected, and leave your other programs alone |
