# Tasks: The apartment, whole and rough (slice 1)

Plan: [plan.md](plan.md). Spec: [SPEC-slice-1-apartment.md](../spec/SPEC-slice-1-apartment.md).

"Laptop" is the M1 Pro and "mini" is the Mac mini. New behaviour starts with a failing test. Every task ends with type checking, all tests passing, one commit and a usage log entry. Every `enfilade` command prints short text by default and `--json` on request, and exits with an error when something is wrong.

## Phase 1: Settle the doubts

### Task 1: Can the iPhone show 120 fps?
A throwaway page draws the same scene three ways: from the page, from a background thread, and from a background thread with the conditions the write-up describes.
- [ ] Each way runs for 60 seconds on the iPhone 17 with Safari's normal settings, while a finger moves the view
- [x] The average and longest frame of each way are saved with the Safari version
- [x] The result says which way the engine will draw, and why

**Verify:** you open one link on the iPhone, and the numbers arrive on the laptop.
**Result:** [not shown](../docs/research/iphone-120.md). No finger movement was recorded in two of the four runs. The user chose to follow each browser's own clock: 120 on the laptop, a steady 60 in Safari on the iPhone.
**Needs:** your yes to share the page over Tailscale. **Files:** `checks/iphone-120/`, `docs/research/iphone-120.md`. **Size:** M

### Task 2: Project with its rules built in
An empty engine project where breaking a rule fails a test.
- [x] `npm ci`, `npm test` and `npm run typecheck` work on laptop and mini, with the exact versions in the spec
- [x] A test fails if a comment appears in `src/`, `bin/`, `e2e/` or `homes/`, and does not mistake a web address for one
- [x] A test fails if anything in `src/` imports from `homes/`

**Verify:** add a comment and a forbidden import, see both tests fail, remove them.
**Needs:** nothing. **Files:** `package.json`, `tsconfig.json`, `vite.config.ts`, `src/rules.test.ts`. **Size:** S

### Task 3: Scene file and `enfilade check`
The format for rooms, openings and items, with errors an agent can act on.
- [x] Two fixture homes are valid, one of them with slanted walls
- [x] Every error names the item, the problem and a fix, for example a window wider than its wall
- [x] `enfilade check` prints text or `--json`, and exits with an error when it finds a problem

**Verify:** run it on ten broken scene files, each with one known mistake.
**Needs:** 2. **Files:** `src/scene-contract/home.ts`, `src/scene-contract/problems.ts`, their tests, `bin/enfilade.ts`, `homes/fixtures/`. **Size:** M

### Checkpoint 1
- [x] We know how the engine will draw on the iPhone
- [x] You have seen the scene file and the errors it gives
- [x] You approve before phase 2 (approved on 23 December 2026)

## Phase 2: Walk an empty home

### Task 4: Rooms from the scene file
Walls with real thickness, floors, ceilings, and holes for windows and doors.
- [x] Both fixtures build with no gaps, no overlapping faces and no faces pointing the wrong way
- [x] Every surface has its own place in the light map, with none overlapping
- [x] Slanted walls meet cleanly at the corners

**Verify:** unit tests on area, volume and edges for both fixtures.
**Needs:** 3. **Files:** `src/home-builder/walls.ts`, `src/home-builder/openings.ts`, `src/home-builder/light-layout.ts`, their tests. **Size:** M

### Task 5: First picture and `enfilade shot`
Draws a home in the browser the way task 1 chose, and saves a picture without opening a window.
- [x] `npm run dev` shows a fixture home, or says clearly that WebGPU is missing
- [x] `enfilade shot` saves a picture from any position
- [x] Two runs differ in at most 0.1% of pixels

**Verify:** take the same picture twice on the mini and compare.
**Needs:** 1, 4. **Files:** `src/runtime/engine.ts`, `src/rendering/draw.ts`, `src/page/start.ts`, `src/agent-tools/shot.ts`, `e2e/shot.test.ts`. **Size:** M

### Task 6: Walking with keyboard, mouse and trackpad
A person-sized body walks on a fixed clock, and the view moves smoothly at 120 fps.
- [x] 100 scripted walks through each doorway give no snags and end in the same place in Chromium and WebKit
- [x] The view never enters a wall, including in slanted corners
- [x] Movement between physics steps is smooth, tested at 60 and 120 fps

**Verify:** scripted walks on the mini, then a walk in Chrome and Safari on the laptop.
**Needs:** 5. **Files:** `src/physics/world.ts`, `src/navigation/walker.ts`, `src/controls/desktop.ts`, their tests, `e2e/walk.test.ts`. **Size:** M

### Task 7: Touch and loading
Walk with one thumb, look with the other, and see progress while the home gets ready.
- [x] Walking and looking work at the same time, and the page never scrolls or zooms
- [x] Buttons are at least 44 px and stay clear of the iPhone's screen edges
- [x] The walk starts only when everything is ready, with progress shown until then

**Verify:** touch tests in Playwright, then the iPhone at checkpoint 2.
**Needs:** 6. **Files:** `src/controls/touch.ts`, `src/runtime/loading.ts`, `src/page/overlay.ts`, their tests. **Size:** M

### Task 8: Doors that open
Doors swing on hinges and are solid. Open with a click, a tap or a key.
- [x] A door never pushes a person into a wall or closes through them
- [x] 100 scripted walks open each door and pass through with no snags
- [x] `enfilade check` reports a door that would hit a wall or another door

**Verify:** scripted walks on the mini, including standing in the door's path.
**Needs:** 6, 7. **Files:** `src/home-builder/doors.ts`, `src/physics/doors.ts`, `src/scene-contract/door-clashes.ts`, their tests. **Size:** M

### Checkpoint 2
Touch was checked in Safari on the iPhone simulator (iOS 27.3): walking and looking with two thumbs, opening a door with a tap, pinching, double taps and landscape. The simulator gives web pages no graphics device, so a temporary copy drew with WebGL there. On the real iPhone 17 the apartment then drew with WebGPU, and the user walked it, opened doors and said it felt good.

- [x] You have walked the bare apartment and opened doors on the iPhone. The user approved without saying whether they tried a door on the laptop; browser tests cover it there
- [x] Speed measured on both: 118 to 121 on the laptop, 60 on the iPhone ([speed.md](../docs/research/speed.md))
- [x] You approve before phase 3 (approved on 23 December 2026)

## Phase 3: Light

### Task 9: The list of things to download
Every model, texture and outdoor sky the apartment needs, for you to approve.
- [x] Each entry has a preview, its source, licence, download size and triangle count
- [x] Missing pieces are named, with what Enfilade generates instead
- [x] Nothing is downloaded before your yes

**Verify:** you read the list and approve or change it.
**Needs:** nothing. **Files:** `homes/apartment/sources.json`, `docs/reference/apartment-models.md`. **Size:** S

### Task 10: Sun, sky and materials
Low western sun with live shadows, a real view outside, and textured floors, walls and tiles.
- [x] Sun direction comes from the scene file, and shadow edges line up with the windows
- [x] Textures show at their true size, for example oak boards at a real board width
- [x] Bright windows and dark corners are both readable from the same spot

**Verify:** pictures of both fixtures at three sun angles, checked for shadow position.
**Needs:** 5, 9. **Files:** `src/rendering/sun.ts`, `src/rendering/materials.ts`, `src/rendering/exposure.ts`, their tests. **Size:** M

### Task 11: `enfilade bake`
Calculates the building's bounced light once and saves it with the home.
- [x] A sealed dark room stays black, and no corner shows a line of light
- [x] Saved light, read back, differs from the original by less than 1%, and the file is at most 4 MB
- [x] The file holds named layers, so slice 2 can add lamps. Changing the building makes `check` say a new bake is needed

**Verify:** compare with a long, high-quality bake of the same rooms.
**Needs:** 4, 10. **Files:** `src/rendering/bake.ts`, `src/rendering/light-file.ts`, `src/agent-tools/bake.ts`, their tests. **Size:** M

### Checkpoint 3
- [x] You have compared the empty, sunlit rooms with the photos. The user approved without saying how they compared them
- [x] Speed measured on the laptop: 120 pictures a second ([speed.md](../docs/research/speed.md))
- [x] You say the light is good enough to furnish, or we fix it first (approved on 24 December 2026)

## Phase 4: Furniture

### Task 12: `enfilade import`
Brings in a 3D file at its real size and makes it light enough for a phone.
- [x] Warns when a size looks wrong, for example a chair 4 m tall
- [x] Meets a set triangle and texture budget, and keeps the original untouched
- [x] Records source and licence, and refuses a file without them
- [x] Takes the pictures of a floor, wall or fabric too, and gives the material to use

**Verify:** import three approved models and compare pictures before and after.
**Needs:** 9. **Files:** `src/asset-pipeline/import.ts`, `src/asset-pipeline/shrink.ts`, `src/agent-tools/import.ts`, their tests. **Size:** M

### Task 13: Placing furniture and checking it fits
Items stand on floors, tables and shelves, are solid, and can be reached around.
- [x] `check` finds overlaps over 1 cm, floating over 5 mm and rooms nobody can reach
- [x] Chairs pushed under a table are not reported as overlapping
- [x] 100 scripted walks through a 70 cm gap give no snags
- [x] `enfilade check` reports an item in the path of a door

**Verify:** ten fixture layouts with known mistakes, and five correct ones that must pass.
**Needs:** 6, 12. **Files:** `src/home-builder/items.ts`, `src/home-builder/fit.ts`, `src/home-builder/walk-shape.ts`, `src/navigation/reach.ts`, their tests. **Size:** M

### Task 14: Light on furniture
Furniture takes its light from sample points spread through each room.
- [x] The same chair is brighter by the window than in the hallway
- [x] No light passes through a wall from the next room
- [x] The light is part of `enfilade bake` and its file

**Verify:** compare a chair in six positions with a high-quality bake.
**Result:** a chair in seven positions gets within 6% of the light that really arrives, at its worst spot. Behind a 5 cm wall it gets 0.002 where the bright side gets 0.65. Furniture does not darken the light around it yet, so the floor under a table is too bright until task 20.
**Needs:** 11, 13. **Files:** `src/rendering/probes.ts`, `probe-light.ts`, `bake.ts`, `light-file.ts`, their tests, `e2e/probes.test.ts`. **Size:** M

### Task 15: Curtains, rug and throw
Generated from sizes in the scene file, with folds and thickness.
- [x] Curtains hang from a rail in uneven folds, the rug has depth, and the throw follows the sofa under it
- [x] The same settings always give the same shape
- [x] Nothing pokes through the furniture below

**Verify:** close-up pictures of each, beside photos 1 and 2.
**Needs:** 13. **Files:** `src/asset-pipeline/cloth.ts`, `throw.ts`, `rug.ts`, `curtain.ts`, their tests. **Size:** M

### Task 16: Books and small things
About 200 different books that fill any shelf, and clutter for a tabletop.
- [x] Books vary in height, thickness, colour and lean, and never overlap
- [x] A full shelf is drawn in at most five drawing commands
- [x] The same settings always give the same shelf

**Verify:** fill shelves of three sizes and look at each up close.
**Needs:** 13. **Files:** `src/asset-pipeline/books.ts`, `book-shape.ts`, `letters.ts`, `titles.ts`, `src/home-builder/shelf.ts`, their tests. **Size:** S

### Task 17: Bathroom fittings
Basin, toilet, tap and glass shower screen, generated at standard sizes.
- [x] Edges are rounded and shapes are smooth from 50 cm away
- [x] Each fitting is solid and sits against its wall or floor
- [x] Sizes can be changed in the scene file

**Verify:** close-up pictures of each fitting.
**Needs:** 13. **Files:** `src/asset-pipeline/bathroom.ts`, `src/asset-pipeline/rounded.ts`, their tests. **Size:** M

### Task 18: The whole apartment
The scene file for the test home, with everything in the spec's table.
- [x] `enfilade check homes/apartment` finds no problems
- [x] Every room is reachable, with at least one gap 70 cm wide
- [x] Engine tests still pass with the apartment deleted

**Verify:** scripted walk through every room, and a picture of each.
**Result:** 40 items and 215 books, see [checkpoint 4](../docs/reference/checkpoint-4.md). The scripted visitor got stuck behind the dining chairs at first, so the table was moved.
**Needs:** 8, 11, 14, 15, 16, 17. **Files:** `homes/apartment/home.json`, its light files, `e2e/apartment.test.ts`. **Size:** M

### Checkpoint 4
- [x] You have walked the furnished apartment on the laptop
- [ ] Speed measured on the laptop, and once on the iPhone
- [x] You approve before phase 5

**Result:** approved on 24 December 2026 with "Start phase 5". The laptop is measured. The iPhone run needs your yes to share, and moves to task 23 unless you allow it earlier.

## Phase 5: The look

### Task 19: Reflections, glass and mirror
Shiny surfaces reflect the room they are in.
- [x] Reflections line up with the room, for example a window on the floor sits below the real one
- [x] Glass is clear with reflections, and things behind it stay visible in the right order
- [x] The mirror shows a blurry but correctly placed room

**Verify:** pictures of the floor, glass table, shower screen and mirror, beside photos 7 and 8.
**Result:** every room is photographed once from a clear spot while the page loads, so nothing extra is downloaded. Reflections meet the walls exactly, and mirrors also find the furniture. In a browser test a mirrored red cupboard is where a real mirror would show it, a window lies on the floor below the real one, and glass is clear and shines from the side. Limits are listed in [checkpoint 5](../docs/reference/checkpoint-5.md).
**Changed after your first look:** mirrors are now drawn from the mirrored viewpoint, so they show the room as it is, opened doors included. A browser test checks that the edges in a mirror are within 4 pixels of where geometry puts them, and the old way fails it.
**Needs:** 18. **Files:** `src/rendering/reflections.ts`, `src/rendering/glass.ts`, `src/rendering/bake.ts`, their tests. **Size:** M

### Task 20: Soft shading where things touch
Darkens the narrow gaps under and between things.
- [x] Every item in the apartment has visible shading where it meets the floor
- [x] No dark halos around edges, and no flicker while walking
- [x] It can be turned off, and its cost per frame is recorded

**Verify:** pictures with it on and off, and frame times for both.
**Result:** uses the shading that ships with three.js, drawn at a capped size. The first version cost so much in a 3840 x 2160 picture that the speed fell from 120 to 52, and the capped one is back at 120. At 1920 x 1080 the first version took about 2 ms per picture. Browser tests cover the shade beside table legs, no shade from parts that are cut away, and shade that stays put while walking. `?contact=off` turns it off.
**Needs:** 18. **Files:** `src/rendering/contact-shading.ts`, `src/rendering/draw.ts`, their tests. **Size:** S

### Task 21: Sharp when still
Smooths every edge once you stop moving, then stops drawing to save battery.
- [x] The picture is fully smooth within 0.3 seconds of stopping
- [x] Nothing is drawn while nothing changes
- [x] Moving again starts at once, with no jump in the picture

**Verify:** count drawn frames while still, and compare edges before and after.
**Result:** 15 slightly shifted pictures are averaged, which takes 0.13 to 0.25 seconds at 3840 x 2160, even with a mirror filling the view. A browser test counts drawn pictures: none while standing still, and a new one within 3 frames of pressing a key. A slanted edge goes from 4 shades to 23 and moves by 0.02 of a pixel.
**Needs:** 20. **Files:** `src/rendering/still.ts`, `src/runtime/engine.ts`, their tests. **Size:** S

### Checkpoint 5
- [x] Your first look, 24 December 2026: not approved. The mirror was off, light stayed in the bathroom behind closed doors, and light crept along the floor
- [x] Those three are fixed, each with a test that fails on the version before
- [x] Your second look, 24 December 2026: not approved. It does not look like a real home yet, see [why it looks flat](../docs/research/why-it-looks-flat.md)
- [x] Speed measured on the laptop, after the fixes
- [ ] Phase 6 waits for the [slice 2 spec](../spec/SPEC-slice-2-real-light.md), which proposes to do it after the new look

## Phase 6: Proof

### Task 22: `enfilade tour` and laptop speed
Walks every room by itself and reports snags and frame times.
- [ ] A 60-second tour on the laptop averages at least 118 fps, with no frame over 25 ms
- [ ] When a scene is too heavy, resolution drops before speed does, with no visible jumping back and forth
- [ ] The report names the slowest spots

**Verify:** three tours in a visible Chrome window at 1080p.
**Needs:** 21. **Files:** `src/agent-tools/tour.ts`, `src/runtime/resolution.ts`, their tests. **Size:** M

### Task 23: iPhone, first visit
The full apartment on the iPhone 17, opened as a new visitor would.
- [ ] It loads without a reload, with at most 25 MB downloaded
- [ ] A 3-minute tour meets the spec's iPhone speed for the way task 1 chose
- [ ] Everything reduced on the phone is listed, for slice 5 to bring back

**Verify:** two runs on the iPhone, the first with cleared website data.
**Needs:** 1, 22, and your yes to share over Tailscale. **Files:** `src/rendering/quality.ts`, its test, `docs/research/slice-1-results.md`. **Size:** M

### Task 24: Public guide
Everything a developer's agent needs to build a home, and nothing about the apartment.
- [ ] Covers the scene file, every command, every generated item and how to fix each error
- [ ] Every example in it is run by a test
- [ ] A new project can use the engine by following it, without this repository's other files

**Verify:** follow it word for word in an empty folder.
**Needs:** 22. **Files:** `docs/guide/start.md`, `docs/guide/scene-file.md`, `docs/guide/commands.md`, `e2e/guide.test.ts`. **Size:** M

### Task 25: Your judgement
You choose the camera spots, and the pictures are shown beside the photos.
- [ ] You pick three spots, and the pictures are taken with nothing tuned for them
- [ ] Two runs of each picture differ in at most 0.1% of pixels
- [ ] Your verdict is written down in your own words

**Verify:** you look for light leaks, black faces, seams and floating furniture.
**Needs:** 23. **Files:** `docs/research/slice-1-results.md`. **Size:** S

### Task 26: Surprise home
You describe a home. A fresh agent builds it with the engine frozen.
- [ ] The engine is tagged before you write the brief, and does not change afterwards
- [ ] The agent sees only the public guide and your brief
- [ ] `enfilade check` finds no problems, and the home passes the walking and fit checks

**Verify:** you walk through your home.
**Needs:** 24, 25, and your brief. **Files:** `homes/surprise-1/`, `docs/research/slice-1-results.md`. **Size:** M

### Checkpoint 6: slice 1 finished
- [ ] Every success criterion in the spec has a result, including any that failed
- [ ] Capability map updated with what we learned
- [ ] You approve before slice 2
