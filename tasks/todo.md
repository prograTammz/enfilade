# Tasks: A home that looks real (slice 2)

Plan: [plan.md](plan.md). Spec: [SPEC-slice-2-real-light.md](../spec/SPEC-slice-2-real-light.md).

"Laptop" is the M1 Pro and "mini" is the Mac mini. New behaviour starts with a failing test. Every task ends with type checking, all tests passing, a push and a usage log entry. The engine never mentions the apartment or your kitchen. Pictures "before and after" use the same fixed views.

## Phase A: The sofa corner

### Task 2.1: The list of things to download
A dusk sky, a night sky, finer textures, and small models that make a corner look lived in.
- [ ] Every entry has its source, size and licence, and all are free to use
- [ ] The list says what each one is for and what we do without it
- [ ] Nothing is downloaded before your yes

**Verify:** open every link.
**Needs:** nothing. **Files:** `docs/reference/slice-2-downloads.md`. **Size:** S

### Task 2.2: Times and lamps in the home file
An agent can write `times` and `lamps`, and gets clear errors.
- [x] Lumens, colour temperature, the item a lamp belongs to and its switch are read and checked
- [x] Each mistake names the entry, the problem and the fix
- [x] Homes with only `sun` and `sky` still work, as one time of day

**Verify:** `npm test -- scene-contract`, and `enfilade check` on a home with each mistake.
**Needs:** nothing. **Files:** `src/scene-contract/home.ts`, `src/scene-contract/read-home.ts`, `src/scene-contract/lamps.ts`, tests. **Size:** M

### Task 2.3: Furniture takes part in the light
Sofa, table and rug shade the room and pass on their colour.
- [x] The floor under a table is darker than beside it, in bounced light alone
- [x] A red box beside a white wall tints the wall
- [x] Glass and sheer cloth do not block the light, and the time the calculation takes is written down

**Verify:** browser tests on fixtures, and before and after pictures of the corner.
**Needs:** nothing. **Files:** `src/rendering/bake.ts`, `src/rendering/light-blockers.ts`, `src/rendering/light-key.ts`, `src/page/bake.ts`, `e2e/furniture-light.test.ts`. **Size:** M

### Task 2.4: Large furniture gets its own saved light
Light changes across a sofa, inside a shelf and on a table top.
- [x] A shelf is darker at the back than at the front edge
- [x] A shadow across a large flat top shows no triangles
- [x] Small things still use the light points in the room, and do not stand out beside large ones

**Verify:** browser tests on fixtures, and before and after pictures.
**Needs:** 2.3. **Files:** `src/rendering/item-light.ts`, `src/asset-pipeline/split.ts`, `src/rendering/furniture.ts`, `src/rendering/light-file.ts`, tests. **Size:** M

### Task 2.5: Relief shows in bounced light
Plaster, tiles and wood grain are no longer flat in the shade.
- [x] A relief lit only by bounced light from the left looks different when it is turned around
- [x] A smooth wall looks as before
- [x] The saved light grows by at most half

**Verify:** a browser test with a ridged wall in the shade, and before and after pictures.
**Needs:** 2.4. **Files:** `src/rendering/bake.ts`, `src/rendering/room-light.ts`, `src/rendering/light-file.ts`, `src/rendering/item-light.ts`, tests. **Size:** M

### Task 2.6: One layer for each light source
Sky, sun and each lamp group are calculated apart and added up live.
- [x] Two sources together are within 2% of their sum
- [x] Changing the colour or strength of a source needs no new calculation
- [ ] A layer only holds rooms that its light reaches

**Verify:** unit tests for the sums, a browser test with two lamps in a plain room.
**Needs:** 2.2, 2.5. **Files:** `src/rendering/light.ts`, `src/rendering/room-light.ts`, `src/page/bake.ts`, `src/rendering/bake.ts`, tests. **Size:** M

### Task 2.7: Lamps that shine
Bulbs, spots and strips with real strength and colour, through a shade or bare.
- [x] A bare bulb in a plain room gives the physical light level within 5%
- [ ] Shadows are soft near a wide lampshade and sharper near a small bulb
- [ ] A lit shade glows, and its shadow picture is only redrawn when something moves

**Verify:** browser tests on fixtures, and the corner at night with the floor lamp.
**Needs:** 2.6. **Files:** `src/rendering/lamps.ts`, `src/rendering/lamp-colour.ts`, `src/rendering/draw.ts`, `src/rendering/furniture.ts`, tests. **Size:** M

### Task 2.8: Skirting boards, frames and window handles
The building gets the parts every real room has.
- [x] Skirting boards follow every wall and stop at doors, without gaps in corners
- [x] Doors and windows have frames, windows have sills and handles
- [x] Sizes and materials come from the home file, with sensible values when it says nothing
- [ ] `enfilade check` says when furniture stands in a skirting board. The bookshelves and the hallway table are about 4 mm inside one

**Verify:** unit tests for corners and openings, `enfilade check`, and pictures.
**Needs:** nothing. **Files:** `src/home-builder/trim.ts`, `src/home-builder/frames.ts`, `src/home-builder/build-home.ts`, `src/scene-contract/home.ts`, tests. **Size:** M

### Task 2.9: Sockets, switches and rounded edges
Small things at the right height, and no edge that is perfectly sharp.
- [x] A switch sits beside every door and sockets sit along the walls, never behind a door or inside furniture
- [x] Built edges catch a thin line of light
- [x] The same home always gets them in the same places

**Verify:** unit tests, and close-up pictures.
**Needs:** 2.8. **Files:** `src/home-builder/fittings.ts`, `src/home-builder/edges.ts`, `src/home-builder/build-home.ts`, tests. **Size:** M

### Task 2.10: Hard surfaces up close
Paint, wood, tiles, metal and leather look used, near and far.
- [x] A floor or wall shows no repeating pattern across a room
- [x] At 30 cm a surface is still sharp
- [x] Shine varies with wear and smudges, and the amount is one number in the home file

**Verify:** a repeat test on a large floor, close-up pictures, and speed before and after.
**Needs:** 2.5. **Files:** `src/rendering/materials.ts`, `src/rendering/wear.ts`, `src/scene-contract/home.ts`, tests. **Size:** M

### Task 2.11: Cloth and thin things
Fuzz on fabric, and light through curtains, lampshades and leaves.
- [x] Fabric is lighter at its outline, as real cloth is
- [x] A leaf or curtain with light behind it glows in its own colour
- [x] Wood, metal and plaster do not change
- [x] A throw bends over an edge in one soft curve, without small steep creases (seen in the night pictures of 24 December)

**Verify:** browser tests on fixtures, and before and after pictures.
**Needs:** 2.10. **Files:** `src/rendering/cloth-look.ts`, `src/rendering/thin.ts`, `src/rendering/furniture.ts`, tests. **Size:** M

### Task 2.12: A camera like an eye
It adapts to what you look at. Bright things may burn out and dark ones stay dark.
- [x] Looking from the window to the room changes the brightness smoothly, without pumping
- [x] By day the garden may burn out. At night with the lamps off, the room stays dark
- [x] Bright lamps get a small glare, and a white wall never does

**Verify:** unit tests for the adapting, browser tests by day and night, and before and after pictures.
**Needs:** 2.7. **Files:** `src/rendering/eye.ts`, `src/rendering/exposure.ts`, `src/rendering/glare.ts`, `src/rendering/draw.ts`, tests. **Size:** M

### Task 2.13: The corner, finished
Everything together, in late afternoon and at night.
- [x] One sheet shows both times beside photos 1 and 4 and the version of checkpoint 5
- [ ] The laptop still reaches 118 pictures a second at 1080p, with no wait over 25 ms
- [x] What each step added is shown in a row of pictures

**Verify:** three speed runs on a quiet laptop, all tests on both Macs.
**Needs:** 2.3 to 2.12. **Files:** `homes/apartment/home.json`, `docs/reference/checkpoint-a.md`, `docs/research/speed.md`. **Size:** M

### Task 2.13b: Are we on the right track?
The living room built three times from the same furniture files, pictures and measurements: with Enfilade, with plain three.js and with Babylon.js. Asked for by you on 24 December.
- [x] Each of the other two uses the best light its own documentation offers for an interior, not a bare default scene, and what was used is written down
- [x] One sheet shows the same five spots, by day and at night, in all three and beside photos 1 and 4
- [ ] A table gives pictures a second, longest wait, download size, time to first picture, and lines an agent had to write
- [x] The conclusion names every point where Enfilade loses

**Verify:** three speed runs each on a quiet laptop, in the same window size. Babylon.js stays in the comparison folder and never enters the engine.
**Needs:** 2.13. **Files:** `compare/`, `docs/research/comparison.md`. **Size:** L

### Checkpoint A: does the corner look real?
- [ ] You have seen it by day and at night, on the page and beside the photos
- [ ] You approve before phase B, or we change the method

## Phase B: Live

### Task 2.14: What is prepared, and what is live
One function reads a home and decides. `enfilade explain` prints it.
- [ ] Every room, item, lamp, door and curtain gets a decision and a reason in plain words
- [ ] The engine follows the same list, so nothing is decided twice
- [ ] Adding `"opens"` or `"switch"` to an entry changes its decision, and nothing else is needed

**Verify:** `npm test -- decide`, and `enfilade explain homes/apartment`.
**Needs:** 2.6. **Files:** `src/runtime/decide.ts`, `src/agent-tools/explain.ts`, `bin/enfilade.ts`, tests. **Size:** M

### Task 2.15: Bounced light in small steps
The step that takes 6 to 10 seconds in one go today is cut up, so you can look around meanwhile.
- [ ] A home without prepared light opens, and rough light shows within 5 seconds on the laptop, or you get the real number
- [ ] While light is being worked out, no wait is longer than 25 ms
- [ ] The end result is the same as that of `enfilade bake`, within 1%

**Verify:** a browser test without `light.bin`, and a speed run while the light settles.
**Needs:** 2.6, 2.14. **Files:** `src/rendering/bounce.ts`, `src/rendering/bake.ts`, `src/runtime/light-work.ts`, tests. **Size:** M

### Task 2.16: Rough light that gets finer
Never blotchy, only soft at first.
- [ ] The first light has no visible spots or patches
- [ ] It gets finer without a visible jump
- [ ] When it is done, it can be saved and is then used by the next visit

**Verify:** pictures at 1, 5, 20 and 60 seconds, and a browser test for jumps.
**Needs:** 2.15. **Files:** `src/rendering/smooth.ts`, `src/runtime/light-work.ts`, `src/rendering/room-light.ts`, tests. **Size:** M

### Task 2.17: Follow changes in the spec
Save the home file, and the open page changes.
- [ ] A moved item or a new colour shows within 1 second, and you stay where you are standing
- [ ] Only the light that depends on the change is worked out again
- [ ] A mistake in the file shows as a message, and the last good home stays

**Verify:** a browser test that edits a copy of a home while it is open.
**Needs:** 2.16. **Files:** `src/runtime/changes.ts`, `src/runtime/engine.ts`, `src/page/start.ts`, `src/agent-tools/serve.ts`, tests. **Size:** M

### Task 2.18: Only data, and everything can be made again
- [ ] `enfilade check` refuses program code in a home folder, and models without a source
- [ ] With all prepared files deleted, the engine makes them again and the picture differs in at most 0.1% of pixels
- [ ] A test fails when the engine names a particular home, room or item

**Verify:** `npm test -- rules`, and a browser test that deletes and compares.
**Needs:** 2.16. **Files:** `src/agent-tools/check.ts`, `src/rules.test.ts`, `e2e/again.test.ts`. **Size:** S

### Checkpoint B: does it follow a spec live?
- [ ] You change something in the home file yourself and see it follow
- [ ] You approve before phase C

## Phase C: The whole home

### Task 2.19: Openings that glow
One feature for light that comes through something: a shut curtain, or a gap.
- [x] Light behind the opening decides how much and which colour comes through
- [ ] Both sides are right: at night, a lamp inside makes the curtain glow outside
- [ ] No other opening changes

**Verify:** browser tests with a coloured light behind an opening.
**Needs:** 2.6. **Files:** `src/home-builder/daylight.ts`, `src/rendering/opening-light.ts`, `src/rendering/room-light.ts`, tests. **Size:** M

### Task 2.20: Curtains that close
- [x] E or a tap closes and opens them smoothly, and the cloth bunches up as it moves
- [x] Shut, there is no sharp sun patch, and the room keeps between 10% and 40% of its light
- [x] The home file says how much light the cloth lets through

**Verify:** browser tests for the sun patch and the brightness, and walking with a keyboard and by touch.
**Needs:** 2.19. **Files:** `src/scene-contract/curtains.ts`, `src/asset-pipeline/curtain.ts`, `src/rendering/curtains.ts`, `src/navigation/use-ahead.ts`, tests. **Size:** M

### Task 2.21: A gap under the door
- [x] With a 12 mm gap, light lies on the floor behind the shut door and fades with distance
- [x] Without a gap there is none, as today
- [ ] It works in both directions, and with sun, sky and lamps

**Verify:** browser tests with and without a gap, and the apartment's bathroom.
**Needs:** 2.19. **Files:** `src/home-builder/doors.ts`, `src/home-builder/shadow-shape.ts`, `src/rendering/opening-light.ts`, tests. **Size:** M

### Task 2.22: Lamps and switches in every room
Hanging lamp, ceiling lamp, mirror lamp and screen, as generated kinds.
- [x] Each lamp group switches with E or a tap on its lamp or wall switch
- [ ] At night with everything off, a shut bathroom without a gap gets less than 1% of its light with the lamp on
- [ ] With all lamps on, the speed limit still holds

**Verify:** browser tests per lamp kind, and one speed run at night.
**Needs:** 2.7, 2.9. **Files:** `src/asset-pipeline/lamp-shapes.ts`, `src/runtime/switches.ts`, `src/rendering/lamps.ts`, `homes/apartment/home.json`, tests. **Size:** M

### Task 2.23: Four times of day
Morning, late afternoon, dusk and night, each with its own sky.
- [ ] Changing the time fades smoothly, with no wait over 25 ms
- [ ] Sun, sky, reflections and the view outside always belong to the same time
- [ ] An agent can add or leave out times in the home file

**Verify:** a browser test through all four, and pictures of each room.
**Needs:** 2.1, 2.6, 2.12. **Files:** `src/rendering/times.ts`, `src/rendering/sky.ts`, `src/rendering/reflections.ts`, `src/rendering/sun.ts`, tests. **Size:** M

### Task 2.24: The small panel
Times of day and lamp groups, always one press away.
- [x] It works with keyboard, mouse, trackpad and touch, and with a screen reader
- [x] It lists what the home file has, and nothing else
- [x] It never covers the middle of the picture, on a phone neither

**Verify:** browser tests on laptop and phone sizes.
**Needs:** 2.22, 2.23. **Files:** `src/page/panel.ts`, `src/page/page.css`, `src/page/start.ts`, `e2e/panel.test.ts`. **Size:** S

### Task 2.25: The whole apartment
Every room gets what the corner got.
- [ ] Every room is shown beside a photo, by day and by lamplight
- [ ] You can walk before 25 MB are downloaded, and the current time of day loads first
- [ ] The laptop reaches 118 pictures a second at 1080p, with no wait over 25 ms, also while switching

**Verify:** three speed runs, the download size, and all tests on both Macs.
**Needs:** 2.17 to 2.24. **Files:** `homes/apartment/home.json`, `src/rendering/light-file.ts`, `docs/reference/checkpoint-c.md`. **Size:** M

### Checkpoint C: a real home by day and at night?
- [ ] You have walked through it at all four times, with curtains and doors open and shut
- [ ] You approve before phase D

## Phase D: Your kitchen

### Task 2.26: Heavy models in several versions
`enfilade import` needs no numbers and loses nothing.
- [ ] A model of 5 million triangles imports without settings, and the time and memory it takes are written down
- [ ] It makes a shape to bump into, a version for light, and several for near and far
- [ ] The original stays, so versions can be made again

**Verify:** import a generated heavy model on the mini.
**Needs:** nothing. **Files:** `src/asset-pipeline/import.ts`, `src/asset-pipeline/versions.ts`, `src/asset-pipeline/triangles.ts`, `bin/enfilade.ts`, tests. **Size:** M

### Task 2.27: The right version for the distance
- [ ] The engine picks by size on screen, and the change is not visible
- [ ] From 1 m the heavy model looks the same as the original
- [ ] Fine versions load after the walk has started, nearest first

**Verify:** a browser test that walks towards it, and a speed run.
**Needs:** 2.26. **Files:** `src/rendering/versions.ts`, `src/runtime/load-furniture.ts`, `src/rendering/furniture.ts`, tests. **Size:** M

### Task 2.28: Rows of cabinets from the spec
The engine learns the general kind `cabinets`. It works for kitchens, wardrobes and bathrooms.
- [ ] A row has units with widths, doors, drawers, open shelves or room for an appliance
- [x] Rows meet in a corner and end at walls without gaps
- [x] A unit that does not fit gives an error that says by how many centimetres

**Verify:** `npm test -- cabinets` with a small made-up kitchen, a wardrobe and a bathroom cabinet.
**Needs:** 2.9. **Files:** `src/scene-contract/cabinets.ts`, `src/asset-pipeline/cabinets.ts`, `src/asset-pipeline/cabinet-corner.ts`, tests. **Size:** M

### Task 2.29: Fronts, handles and worktops
- [x] Flat, framed and slatted fronts, bar handles and worktops with cut-outs come from the spec
- [x] Wood grain runs along each part, and never the same on two fronts side by side
- [x] Wall panels, plinths and strips of light under a cabinet are part of the same language

**Verify:** unit tests, and close-up pictures of the made-up kitchen.
**Needs:** 2.10, 2.28. **Files:** `src/asset-pipeline/fronts.ts`, `src/asset-pipeline/handles.ts`, `src/asset-pipeline/worktop.ts`, tests. **Size:** M

### Task 2.30: Doors and drawers that open
- [ ] E or a tap opens what you look at, and it never passes through you or another door
- [ ] Hinged, sliding, folding and flap doors all work, each with its own reach
- [ ] `enfilade check` finds doors that would hit each other

**Verify:** unit tests, a browser test that opens every part, and touch.
**Needs:** 2.28. **Files:** `src/physics/moving-parts.ts`, `src/scene-contract/moving-parts.ts`, `src/navigation/use-ahead.ts`, `src/rendering/moving-parts.ts`, tests. **Size:** M

### Task 2.31: Skip what is hidden
- [ ] Contents of a shut unit and rooms you cannot see are not drawn, and `explain` says so
- [ ] Pictures with skipping on and off are the same, also in mirrors and with shadows from outside the picture
- [ ] Opening a drawer shows its contents without a wait over 25 ms

**Verify:** a browser test that compares pictures in every room, with things open and shut.
**Needs:** 2.14, 2.30. **Files:** `src/runtime/seen-rooms.ts`, `src/rendering/hidden.ts`, `src/rendering/draw.ts`, tests. **Size:** M

### Task 2.32: Measure the original kitchen
The yardstick, kept in a private repository that only your two Macs hold.
- [ ] Every visible width, height and depth and all 51 moving parts are in one table
- [x] A tool compares our kitchen with it and lists each difference over 1 mm
- [ ] The public repository holds none of it, and a test checks that

**Verify:** the tool finds a front that was moved by 2 mm on purpose.
**Needs:** nothing. **Files:** private repository, `src/rules.test.ts`. **Size:** S

### Task 2.33: Your kitchen from a spec
- [ ] The home file describes it with the general kinds only, and the comparison finds nothing over 1 mm
- [ ] Appliances and small things come in with `enfilade import`
- [ ] All 51 parts open as in the original

**Verify:** the comparison tool, and both kitchens side by side in matching views.
**Needs:** 2.27, 2.29 to 2.32. **Files:** private repository. **Size:** M

### Task 2.34: The kitchen joins the apartment
Behind a door in the hallway, with its spots and strips.
- [ ] You walk in from the hallway, and its light mixes with that of the hallway
- [ ] Shut, at most 60,000 of its triangles are drawn. The speed limit also holds with everything open
- [x] The small made-up kitchen shows the same features in the public tests

**Verify:** three speed runs, all tests on both Macs, and pictures by day and at night.
**Needs:** 2.25, 2.33. **Files:** private repository, `homes/fixtures/kitchen/home.json`, `docs/research/speed.md`. **Size:** M

### Checkpoint D: is it your kitchen?
- [ ] You compare the two side by side, and open what you like
- [ ] You approve before phase E

## Phase E: Proof

### Task 2.35: `enfilade tour` and laptop speed
Walks every room by itself and reports snags and frame times.
- [ ] A 60-second tour on the laptop averages at least 118 fps, with no frame over 25 ms
- [ ] When a scene is too heavy, resolution drops before speed does, with no visible jumping back and forth
- [ ] The report names the slowest spots

**Verify:** three tours in a visible Chrome window at 1080p.
**Needs:** 2.34. **Files:** `src/agent-tools/tour.ts`, `src/runtime/resolution.ts`, their tests. **Size:** M

### Task 2.36: iPhone, first visit
The full apartment on the iPhone 17, opened as a new visitor would.
- [ ] It loads without a reload, with at most 25 MB downloaded
- [ ] A 3-minute tour meets the spec's iPhone speed for the way slice 1's task 1 chose
- [ ] Everything reduced on the phone is listed, for slice 7 to bring back

**Verify:** two runs on the iPhone, the first with cleared website data.
**Needs:** 2.35, and your yes to share over Tailscale. **Files:** `src/rendering/quality.ts`, its test, `docs/research/slice-2-results.md`. **Size:** M

### Task 2.37: Public guide
Everything a developer's agent needs to build a home, and nothing about the apartment.
- [ ] Covers the scene file, every command, every generated item and how to fix each error
- [ ] Every example in it is run by a test
- [ ] A new project can use the engine by following it, without this repository's other files

**Verify:** follow it word for word in an empty folder.
**Needs:** 2.35. **Files:** `docs/guide/start.md`, `docs/guide/scene-file.md`, `docs/guide/commands.md`, `e2e/guide.test.ts`. **Size:** M

### Task 2.38: Your judgement
You choose the camera spots, and the pictures are shown beside the photos.
- [ ] You pick three spots, and the pictures are taken with nothing tuned for them
- [ ] Two runs of each picture differ in at most 0.1% of pixels
- [ ] Your verdict is written down in your own words

**Verify:** you look for light leaks, black faces, seams and floating furniture.
**Needs:** 2.36. **Files:** `docs/research/slice-2-results.md`. **Size:** S

### Task 2.39: Surprise home
You describe a home. A fresh agent builds it with the engine frozen.
- [ ] The engine is tagged before you write the brief, and does not change afterwards
- [ ] The agent sees only the public guide and your brief
- [ ] `enfilade check` finds no problems, and the home passes the walking and fit checks
- [ ] The agent also describes a different kitchen from your words, and the frozen engine builds it

**Verify:** you walk through your home.
**Needs:** 2.37, 2.38, and your brief. **Files:** `homes/surprise-1/`, `docs/research/slice-2-results.md`. **Size:** M

### Checkpoint E: slices 1 and 2 finished
- [ ] Every success criterion in both specs has a result, including any that failed
- [ ] The capability map is updated with what we learned
- [ ] You approve before slice 3
