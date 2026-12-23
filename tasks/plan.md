# Implementation Plan: Risk checks (slice 0)

Source spec: [spec/SPEC-risk-checks.md](../spec/SPEC-risk-checks.md)

Status: **approved 23 December 2026.** Tasks with their acceptance criteria are in [todo.md](todo.md).

## Overview

Build one simple test room, measure five things with it, and write down what the measurements mean for the design. The code lives on the branch `checks/slice-0` and is never merged. Only the results page reaches `main`.

## Design decisions

- **The room is one data file.** Sizes and positions sit in `checks/room/room.ts`, and the lighting, walking and ThreeRT checks all read it. They can't drift apart.
- **"30 fps or better" means no single frame over 33.3 ms.** An average would hide the stutter we are looking for, such as the moment a bake restarts.
- **"A different pixel" means any colour channel off by more than 2 out of 255.** This is fixed now so it can't be adjusted to fit a result.
- **GPU time comes from `GPUTimer`.** r188 removed `resolveTimestampsAsync`, which older guides and most agents will still reach for.
- **Option A copies the method of r188's `webgpu_baking_lightmap` example,** which spreads the bake over frames to keep the display smooth. Option C starts from `webgpu_vxgi`.
- **Window glass is left out of the bake.** The baker treats every surface as solid, so glass would block the daylight.
- **Walking uses Rapier's own character controller,** not a custom one, until the check shows that it isn't good enough.

## Order

```text
1 Project ─┬─ 2 Measuring code ─┬─ 3 Test room ── 4 Screenshots ─┬─ 5 Light A ─┐
           │                    │                                ├─ 6 Light B ─┼─ 8 Compare
           │                    │                                └─ 7 Light C ─┘
           │                    └─ 9 Doorway ── 10 Walk it yourself ── 11 Phone
           └─ 12 ThreeRT (also needs 3)                 13 Results (needs all)
```

Lighting comes before walking because it is the likeliest to change the design. Tasks run one at a time: two speed measurements on the same laptop would spoil each other.

## Task list

### Phase 1: Tools we can trust
- [ ] Task 1: Project that opens a page
- [ ] Task 2: Measuring code
- [ ] Task 3: Test room
- [ ] Task 4: Check 1, automated screenshots

**Checkpoint 1:** you look at the room and I report check 1.

### Phase 2: Light
- [ ] Task 5: Option A, bake everything
- [ ] Task 6: Option B, bake the building only
- [ ] Task 7: Option C, live light
- [ ] Task 8: Compare the three

**Checkpoint 2:** you choose the lighting method from the pictures and numbers.

### Phase 3: Movement
- [ ] Task 9: Check 3, the doorway
- [ ] Task 10: Walk it yourself
- [ ] Task 11: Check 4, the phone

**Checkpoint 3:** you walk the room on the laptop and phone, and we set the phone target.

### Phase 4: Wrap up
- [ ] Task 12: Check 5, ThreeRT
- [ ] Task 13: Results page

**Checkpoint 4:** you approve the results and any change to the capability map.

## Usage limit

- Every task ends in a commit, so any task boundary is a safe place to pause.
- Usage is read before and after each task and logged in `checks/results/usage.json`.
- A task starts only with at least 25% of the 5-hour window left. At 90% used, I commit, note the next step in `todo.md` and pause until the reset.

## Risks

| Risk | Impact | What we do |
|---|---|---|
| Restarting the bake freezes the picture for a moment, because the scene has to be collected again | High | Measure the longest single frame, not only the average. Option B exists for this reason |
| Hidden browsers use a slower or different GPU path | Medium | Check 1 settles it first. Until then, speed is measured in a visible window |
| Light leaks through thin walls with probes or voxels | Medium | The second room is dark on purpose, so any leak shows in the pictures |
| The phone runs out of memory. r188's own example warns that its largest light map takes over 1 GB with noise removal on | Medium | Start at 1024 and record memory failures as results |
| ThreeRT needs workarounds for Vite or physics | Low for V1 | Record them. Stop after one 5-hour window, whatever the state |

## Questions for later, not blocking

- **Before task 11:** which phone you have, and whether I may turn on Tailscale's HTTPS sharing on the laptop.
- **Before task 12:** whether I may install Node 24 and Rust on the Mac mini.
