# Capability map: Enfilade V1

Status: **approved 23 December 2026,** and updated the same day after the [slice 0 results](../docs/research/slice-0-results.md). Widened on 24 December 2026 by the approved [plan for specs, films and huge detail](proposal-films-and-detail.md). Each slice gets one spec before it is built, covering its part of each module. Intent: [v1-interiors.md](../docs/intent/v1-interiors.md).

## Position

Pascal Editor already lets agents model buildings. This engine does not rebuild that editor. It is what turns a described home into a place that looks real, behaves physically and is easy to move through, and it lets an agent prove that all three are true.

It keeps its own small scene format, so an agent can start from a brief alone. It can also import Pascal scenes.

## Main rule

The agent writes a spec, the engine does the rest. Agents only write data. Everything the engine prepares can be deleted and made again. The [wider plan](proposal-films-and-detail.md) says how the engine decides what to prepare and what to do live.

## Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `scene-contract` | The home file: rooms, openings, furniture, materials and lights, in metres. Validates it, and every error says how to fix it | none |
| `runtime` | Start-up, getting everything ready before you walk in, frame loop, fixed clock and device detection | none |
| `asset-pipeline` | Takes 3D files, checks real-world size, compresses them, makes collision shapes. Holds the starter furniture | `scene-contract` |
| `home-builder` | Turns the home file into walls, floors, doors, windows and placed furniture. Imports Pascal scenes | `scene-contract`, `asset-pipeline` |
| `rendering` | Materials, daylight, lamps, bounced light (baked for the building, probes for furniture), glass, mirrors and quality levels per device | `runtime`, `home-builder` |
| `physics` | Resting, colliding and moving furniture, working doors, and overlap checks | `runtime`, `home-builder` |
| `controls` | Turns keyboard, mouse, trackpad and touch into the same few actions | `runtime` |
| `navigation` | Walking, tap to go, room jumps and the whole-home overview | `controls`, `physics` |
| `direction` | Reads film files, plans camera paths, runs actions on time and waits for the visitor | `scene-contract`, `navigation`, `physics` |
| `agent-tools` | Command line for agents: run without a window, replay input, take screenshots, write video, read state, measure speed, check every room | all of the above |

Dependencies point one way, with no cycles.

## Build order

Modules grow in thin slices, not one at a time. `agent-tools` starts in the first slice, because every later slice is tested with it.

| Slice | What you can try at the end | Modules it grows |
|---|---|---|
| 0. Risk checks (done) | Measurements only, code thrown away: baked light, phone, headless screenshots, one ThreeRT run | none |
| 1. The apartment, rough (built, its proof moved to the end of slice 2) | A whole furnished apartment in afternoon sun, to walk through on laptop and phone. It gets everything ready before you walk in | all but `direction` |
| 2. [Real light](SPEC-slice-2-real-light.md) | A home that looks real by day and by lamplight, with curtains, a gap under a door and a kitchen built from a spec. New specs light up live, heavy models can be imported, and hidden parts are skipped | all but `direction` |
| 3. Films and showcases | A product commercial, a walkthrough and a tutorial, each written by an agent and saved as video | `direction`, `agent-tools` |
| 4. Huge detail | Detail that arrives bit by bit, at full speed | `rendering`, `asset-pipeline` |
| 5. Things that move | The same apartment, where you can move the sofa and chairs, and light and shadows follow | `physics`, `rendering` |
| 6. Getting around | Tap to go, room jumps and a whole-home overview | `controls`, `navigation` |
| 7. Phone quality | The same apartment at full quality and 120 fps on an iPhone 17, on a first visit too | `rendering`, `asset-pipeline` |
| 8. From a brief | Homes and films made by fresh agents from one paragraph, then the full blind test | `agent-tools`, `home-builder`, `direction` |

## Success test

The same agent builds each of the 10 briefs three times: with Enfilade, with plain three.js and with Pascal, which is what a developer would really choose instead. V1 passes if Enfilade wins at least 8 of 10 against plain three.js **and** at least 6 of 10 against Pascal in a blind comparison.

That is 30 agent runs, saved for the end of V1. Each slice before that uses the apartment and one surprise home.

## Test homes

Slices 1 to 7 all use the same complex apartment, so progress is visible and weak spots can't hide. Four rules keep it honest:

1. After each slice, the user writes a surprise home. A fresh agent builds it with the engine frozen.
2. The engine contains nothing about the apartment. Everything specific lives in its scene file.
3. The user chooses the camera spots once a slice is done.
4. The user judges the pictures, next to real photos.

## Decisions this map makes

1. **Own scene format plus a Pascal importer,** instead of adopting Pascal's format. Pascal's packages are built around React Three Fiber and three.js 0.187, and we need 0.188 with no UI framework. The cost is keeping an importer up to date.
2. **Physics is shared by walking and furniture,** so what stops a person and what stops a sofa can never disagree.
3. **Controls know nothing about homes.** That keeps them reusable for ecommerce later.
4. **Agents only use public tools.** Our own tests go through `agent-tools` too, so a gap there shows up in our work first.
5. **Light is prepared with the furniture in place, one layer for each source.** This replaces the first decision, which lit the building empty and made rooms look flat. The cost is that the light around a piece must be worked out again when someone moves it, in slice 5.
