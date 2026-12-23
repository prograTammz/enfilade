# Capability map: Enfilade V1

Status: **approved 23 December 2026.** Each module gets its own spec before it is built. Intent: [v1-interiors.md](../docs/intent/v1-interiors.md).

## Position

Pascal Editor already lets agents model buildings. This engine does not rebuild that editor. It is what turns a described home into a place that looks real, behaves physically and is easy to move through, and it lets an agent prove that all three are true.

It keeps its own small scene format, so an agent can start from a brief alone. It can also import Pascal scenes.

## Modules

| Module id | Responsibility | Depends on |
|---|---|---|
| `scene-contract` | The home file: rooms, openings, furniture, materials and lights, in metres. Validates it, and every error says how to fix it | none |
| `runtime` | Start-up, frame loop, fixed clock and device detection | none |
| `asset-pipeline` | Takes 3D files, checks real-world size, compresses them, makes collision shapes. Holds the starter furniture | `scene-contract` |
| `home-builder` | Turns the home file into walls, floors, doors, windows and placed furniture. Imports Pascal scenes | `scene-contract`, `asset-pipeline` |
| `rendering` | Materials, daylight, lamps, bounced light, glass, mirrors and quality levels per device | `runtime`, `home-builder` |
| `physics` | Resting, colliding and moving furniture, working doors, and overlap checks | `runtime`, `home-builder` |
| `controls` | Turns keyboard, mouse, trackpad and touch into the same few actions | `runtime` |
| `navigation` | Walking, tap to go, room jumps and the whole-home overview | `controls`, `physics` |
| `agent-tools` | Command line for agents: run without a window, replay input, take screenshots, read state, measure speed, check every room | all of the above |

Dependencies point one way, with no cycles.

## Build order

Modules grow in thin slices, not one at a time. `agent-tools` starts in the first slice, because every later slice is tested with it.

| Slice | What you can try at the end | Modules it grows |
|---|---|---|
| 0. Risk checks | Measurements only, code thrown away: baked light, phone, headless screenshots, one ThreeRT run | none |
| 1. One room | An empty room you can walk around on laptop and phone | `scene-contract`, `runtime`, `home-builder`, `rendering` (basic), `physics`, `controls`, `navigation`, `agent-tools` |
| 2. Real light | The same room at morning, evening and by lamplight | `rendering` |
| 3. Furnished room | A living room where you can move the furniture | `asset-pipeline`, `physics`, `rendering` |
| 4. Whole home | A two-bedroom home with doors, tap to go, room jumps and overview | `home-builder`, `navigation` |
| 5. Phone quality | The same home, smooth on a real phone | `rendering`, `asset-pipeline` |
| 6. From a brief | A home built by a fresh agent from one paragraph, then the full blind test | `agent-tools`, `home-builder` |

## Success test

The same agent builds each of the 10 briefs three times: with Enfilade, with plain three.js and with Pascal, which is what a developer would really choose instead. V1 passes if Enfilade wins at least 8 of 10 against plain three.js **and** at least 6 of 10 against Pascal in a blind comparison.

That is 30 agent runs, saved for the end of V1. Each slice before that uses one brief.

## Decisions this map makes

1. **Own scene format plus a Pascal importer,** instead of adopting Pascal's format. Pascal's packages are built around React Three Fiber and three.js 0.187, and we need 0.188 with no UI framework. The cost is keeping an importer up to date.
2. **Physics is shared by walking and furniture,** so what stops a person and what stops a sofa can never disagree.
3. **Controls know nothing about homes.** That keeps them reusable for ecommerce later.
4. **Agents only use public tools.** Our own tests go through `agent-tools` too, so a gap there shows up in our work first.
