# Tasks: Risk checks (slice 0)

Plan: [plan.md](plan.md). Spec: [SPEC-risk-checks.md](../spec/SPEC-risk-checks.md).

Work happens on `checks/slice-0`. "Laptop" is the M1 Pro and "mini" is the Mac mini. Every task ends with a commit and a usage log entry.

## Phase 1: Tools we can trust

### Task 1: Project that opens a page
An empty TypeScript project with exact versions, so every later result can be repeated.
- [x] `npm ci` installs exactly the versions in the spec
- [x] `npm run dev` opens a page that names the GPU, or says clearly that WebGPU is missing
- [x] `npm run typecheck` and `npm test` run

**Verify:** open the page in Chrome and Safari on the laptop.
**Needs:** nothing. **Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `checks/index.html`, `.gitignore`. **Size:** M

### Task 2: Measuring code
Frame timing and image comparison, written test first, because every decision rests on them.
- [x] Given a list of frame times, reports the longest, the median and how many ran over 33.3 ms
- [x] Given two images, reports the share of different pixels and the average brightness difference
- [x] Tests cover the edges: no frames, one slow frame, images of different sizes

**Verify:** `npm test`, after seeing each test fail first.
**Needs:** 1. **Files:** `checks/measure/frames.ts`, `checks/measure/images.ts` and their tests. **Size:** M

### Task 3: Test room
The shared room at real size, with plain direct light.
- [x] One data file holds every size and position in metres
- [x] The room, its doorway, the dark second room, window, lamp, sofa and table are all visible
- [x] CPU and GPU time per frame show on screen

**Verify:** open it on the laptop, look around, and compare the sizes with the spec.
**Needs:** 2. **Files:** `checks/room/room.ts`, `checks/room/scene.ts`, `checks/room/main.ts`. **Size:** M

### Task 4: Check 1, automated screenshots
- [x] Two hidden-browser runs on the same machine are compared, on the laptop and on the mini
- [x] The result records the GPU each browser reported, and whether it was a software fallback
- [x] Frame times are compared between hidden and visible windows on the laptop

**Verify:** `npm run check -- images` on both Macs writes a result file each.
**Needs:** 3. **Files:** `checks/run.ts`, `checks/images/check.ts`. **Size:** S

### Checkpoint 1
- [x] Tests and type checking pass on the mini (22 tests)
- [ ] You have looked at the room in Safari itself (only Safari's engine was tested by script)
- [x] Check 1 is reported with its numbers: **passed**
  - 0 of 2,073,600 pixels differed between runs, in all three views, on both Macs
  - Both Macs, and both Chromium 161 and Chrome 159, produced identical pictures
  - Hidden windows are capped at 60 fps and visible ones ran at 120 fps. GPU times were 3.9 to 4.1 ms hidden and 3.3 to 3.4 ms visible, so speed is still judged in a visible window
- [x] Settle rule for check 2 decided before Phase 2: the same 2%, but only over the pixels that the move changes

## Phase 2: Light

Each option gets the same treatment: a picture before the sofa moves, one after, the time until it settles, and every frame time during the move.

### Task 5: Option A, bake everything
- [x] Bounced light is visible, and daylight comes through the window opening
- [x] Moving the sofa starts a new bake without freezing the page
- [x] A long reference bake is saved for comparing all three options

**Verify:** `npm run check -- light a` on the laptop, then look at the pictures.
**Needs:** 4. **Files:** `checks/light/bake.ts`, `checks/light/check.ts`. **Size:** M

### Task 6: Option B, bake the building only
- [x] The sofa and table are left out of the bake and lit by probes
- [x] The sofa's shadow follows it with no new bake
- [x] The dark second room shows whether light leaks through the wall

**Verify:** `npm run check -- light b` on the laptop, then look at the pictures.
**Needs:** 5. **Files:** `checks/light/probes.ts`, `checks/light/check.ts`. **Size:** S

### Task 7: Option C, live light
- [x] The room is lit with no bake
- [x] The cost of moving the sofa is measured
- [x] The dark second room shows whether light leaks through the wall

**Verify:** `npm run check -- light c` on the laptop, then look at the pictures.
**Needs:** 5. **Files:** `checks/light/voxels.ts`, `checks/light/check.ts`. **Size:** S

### Task 8: Compare the three
- [x] One page shows all pictures side by side, with settle time, longest frame, and difference from the reference
- [x] It says plainly which options passed
- [x] It gives one recommendation, with its main drawback

**Verify:** open the page and check three numbers against the raw results.
**Needs:** 5, 6, 7. **Files:** `checks/light/compare.html`, `checks/light/compare.ts`. **Size:** S

### Checkpoint 2
Worst of three moves, M1 Pro, visible window at 1920x1080. The limits are 2 s to settle and 33.3 ms per frame.

| Option | Result | Settles in | Longest frame | Usual frame | Off the reference | Dark room |
|---|---|---|---|---|---|---|
| A. Bake everything again | passed | 764 ms | 19.2 ms | 8.9 ms | 0.2% | 0.6% |
| A, all bounces in one frame | failed | 103 ms | 175.2 ms | 47.6 ms | 0.1% | 0.8% |
| B. Bake the building only | passed | 26 ms | 25.1 ms | 8.3 ms | 1.5% | 2.0% |
| C. Live light, no bake | failed | 50 ms | 33.9 ms | 16.6 ms | 6.0% | 23.9% |

- A only passes with the bounces spread over frames, which overrides a private method of three.js r188
- B does not darken the floor and walls next to furniture, and leaves a faint light line in a corner of the dark room
- C lets light into the dark room, and already uses a whole 60 fps frame in a nearly empty room

- [ ] You have chosen the lighting method

## Phase 3: Movement

### Task 9: Check 3, the doorway
- [x] 100 scripted walks through the doorway, from different angles and speeds
- [x] Snags and the deepest wall contact are recorded
- [x] The same input ends in the same position in Chrome and Safari

**Verify:** `npm run check -- walk` in both browsers. Then narrow the doorway until walks fail, to prove the check can catch a failure.
**Result:** passed. 100 walks, no snags, no wall contact. Chromium, WebKit and Safari 27 agree to the last bit.
**Needs:** 2. **Files:** `checks/walk/world.ts`, `checks/walk/walks.ts`, `checks/walk/check.ts`. **Size:** M

### Task 10: Walk it yourself
- [x] Keyboard and mouse work on the laptop
- [x] A one-finger drag looks around and a second thumb walks, on a touch screen
- [x] The view never shows the inside of a wall
- [ ] You have walked it yourself, in Chrome and Safari

**Verify:** walk between both rooms in Chrome and Safari.
**Needs:** 3, 9. **Files:** `checks/walk/person.ts`, `checks/walk/input.ts`, `checks/room/main.ts`. **Size:** M

### Task 11: Check 4, the phone
Approved 23 December: iPhone on iOS 26 or later, over Tailscale HTTPS. The page is written and rehearsed in an emulated phone.
Phone: iPhone 17, Safari 27.2. It uses lighting option B, which is recommended but not yet confirmed.
Decided before any phone result: a frame counts as too long above 34.3 ms, because Safari may only report whole milliseconds.
Run 1, at 2 pixels per point (804x1428): **failed**, 2 of 10,789 frames were too long (137 ms at 9.7 s and 42 ms at 63.5 s). It averaged 60 fps from start to end, with no reload and no slowdown from heat.
Five of its six longest frames came in the first 12 seconds and did not repeat on later laps, so one-time setup work is the likely cause, not proven.
Run 2, the same again: **passed**, no frame above 30 ms, 60 fps throughout, lit in 5.7 s. Not repeated at a lower resolution, because the full one held.
- [x] The room loads on the phone (with option B, which you have not confirmed yet)
- [x] A 3-minute run records every frame time and any reload
- [x] The failed run was repeated. It held at the same resolution, so no lower one was needed

**Verify:** results from the phone arrive in `checks/results/`.
**Needs:** 8, 10. **Files:** `checks/phone/check.ts`, `checks/phone/report.ts`. **Size:** S

### Checkpoint 3
- [ ] You have walked the room on the laptop and the phone
- [ ] The phone target for V1 is agreed

## Phase 4: Wrap up

### Task 12: Check 5, ThreeRT
Approved 23 December: built on the laptop, alone, in `~/git/enfilade-threert` (delete the folder to undo all of it). Pinned commit 570e138.
Workaround 1: its small runtime has no web page, so the room must be given a canvas.
Pinned version (570e138): failed, 70 GPU errors. Walls, shadows and the light map are right, but furniture is far too dark, because it can't draw into the 3D texture that holds the light probes.
With only its own fix #526 added (commit 2f7fe8a, on ThreeRT's main branch): passed, no GPU errors, 17 of 2,073,600 pixels differ from the browser.
The 100 walks also ran inside ThreeRT and gave the browsers' fingerprint, `c062d717`.
- [x] The test room builds with the pinned ThreeRT commit
- [x] A picture from it is compared with the browser's
- [x] Every workaround needed is written down

**Verify:** the picture and notes are in `checks/results/`. Stop after one 5-hour window, whatever the state.
**Needs:** 3. **Files:** `checks/threert/notes.md`, `checks/threert/main.ts`. **Size:** M

### Task 13: Results page
Written in `docs/research/slice-0-results.md`, waiting for your approval.
- [x] Every question has an answer, its numbers and the machine it ran on
- [x] It records the lighting method, the phone target, and what each check cost in usage (method and target are proposals)
- [x] Any change needed in the capability map is listed for your approval

**Verify:** each number on the page matches a file in `checks/results/`.
**Needs:** all of the above. **Files:** `docs/research/slice-0-results.md`. **Size:** S

### Checkpoint 4
- [ ] You have approved the results
- [ ] The results page is on `main`, and the code is not
