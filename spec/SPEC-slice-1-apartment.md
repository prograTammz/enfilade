# Spec: The apartment, whole and rough (slice 1) — V1

Status: **approved on 23 December 2026.** Built by 24 December, but not accepted: it does not look real yet. Its success criteria are proven at the end of [slice 2](SPEC-slice-2-real-light.md). Slice numbers from 3 up on this page follow the old order. Covers slice 1 of the [capability map](capability-map.md). Builds on the [slice 0 results](../docs/research/slice-0-results.md) and the [comparison photos](../docs/reference/comparison-photos.md).

## Objective

Turn one scene file into a furnished apartment that looks lit by real afternoon sun, and let people walk through it on a laptop and an iPhone 17.

It is for developers whose coding agent builds the home. The agent writes the scene file, runs a few commands, looks at the pictures and fixes what is wrong.

The scene is complex from the first slice, so we learn early whether Enfilade can look good. It will be rough. Later slices improve this same home.

## The test home

One floor, about 49 m², 2.7 m high, with low sun from the west.

| Room | Size | What is in it |
|---|---|---|
| Living and dining | 7.2 x 5.4 m | Two tall windows with sheer curtains, sofa with a throw, thick rug, glass coffee table, reading corner with armchair and floor lamp, bookshelf with about 200 different books, dining table with six chairs pushed in, plants, a cluttered tabletop |
| Hallway | 1.3 x 4.2 m | Large mirror, console table, front door |
| Bathroom | 2.4 x 2.0 m | No window, a door that opens, tiles, basin, toilet, glass shower screen, mirror |

At least one path between the furniture is only 70 cm wide.

Everything is in the scene from the start, but not everything is finished:

| Part | In slice 1 | Finished in |
|---|---|---|
| Sunlight and its bounced light | Yes | 1 |
| Soft shading where things touch | Yes | 1 |
| Curtains | Visible, but sun passes as if they were not there | 2 |
| Mirror | Yes, a true reflection. Moved here from slice 2 after the first look at checkpoint 5 | 1 |
| Glass | Clear, with reflections, without bending light | 2 |
| Daylight follows the opening doors | Yes. Moved here from slice 2 after the first look at checkpoint 5 | 1 |
| Lamps, evening | No | 2 |
| Moving the sofa and chairs | No, they are solid but fixed | 3 |
| Tap to go, room jumps, overview | No | 4 |
| 120 fps | Yes. The phone may draw fewer pixels or drop effects to hold it, and we record which | 5, at full quality |

## Decisions to approve

1. **Light is baked before the home is published, not on the visitor's device.** The nearly empty test room took 5.7 s to light on the iPhone. This home has more surface, and needs a finer light map to look crisp. The light ships as image files, in a format that can hold several layers, so slice 2 can add lamps that switch without a new bake.
2. **Curtains and glass are left out of the bake.** The three.js baker treats every surface as solid, so they would block the sun.
3. **Soft shading moves from slice 3 to slice 1.** Without it, furniture looks as if it floats. It uses the screen-space shading that ships with three.js, and can be turned off on a phone if it costs too much.
4. **Furniture comes from Poly Haven (free, no attribution needed), plus pieces Enfilade generates.** Poly Haven has sofas, chairs, tables, plants and shelves. We found no curtains, rugs, throws or bathroom fittings there, so those are generated from sizes in the scene file, and so are the books. It may not have a curved sofa either.
5. **120 fps is the target, on the laptop and the iPhone.** That leaves 8.3 ms to draw each frame, half of what 60 fps allows. When a scene is too heavy, Enfilade lowers the resolution before it lets the speed drop.
6. **The first task finds out whether an iPhone can show 120.** Safari holds web pages at 60 fps by default, and visitors would have to change a hidden setting to lift that. A developer reports that drawing from a background thread avoids the limit. This is unofficial, so we test it on the iPhone first. If it works, the engine is built around it, because adding it later would mean rewriting input and loading.
7. **One spec per slice, not one per module.** This slice touches all nine modules, and nine separate specs would hide how they fit together.

## What each module does in this slice

| Module | In this slice |
|---|---|
| `scene-contract` | The scene file format and its checks. Every error names the item, the problem and the fix |
| `asset-pipeline` | Import a 3D file, check its real size, shrink its textures, make a collision shape. Generate curtains, rug, throw, books and bathroom fittings |
| `home-builder` | Walls, floors, ceilings, windows and doors from the scene file, and furniture placed in them |
| `rendering` | Materials, sun and sky, baked light, probes for furniture, room-fitted reflections, soft shading, smooth edges when the view is still |
| `physics` | Solid walls, furniture and doors, on Rapier. Doors open and close |
| `controls`, `navigation` | Walking with keyboard, mouse, trackpad and touch |
| `runtime` | Loading with visible progress, everything ready before the walk starts, a fixed clock with smooth motion in between. Draws from a background thread if the first task shows it helps |
| `agent-tools` | The commands below |

## Rules that stop us cheating

| Rule | How it is enforced |
|---|---|
| You write a surprise home after the slice | The engine is tagged first and stays frozen. A fresh agent gets only the public docs and your brief. If it needs an engine change, the slice has failed |
| The engine knows nothing about the apartment | The apartment lives in `homes/`, and nothing in `src/` may import from it. Engine tests use two other homes, one with slanted walls, and pass with the apartment deleted |
| You choose the camera spots | You pick three when the slice is done. No picture is tuned for them |
| You judge the pictures | They are shown beside [eight real photos](../docs/reference/comparison-photos.md). Our tests never report that something looks good |

## Tech stack

Pinned to exact versions, as in slice 0: three.js 0.188.0 (WebGPU only), three-mesh-bvh 0.9.18, Rapier deterministic 0.21.0, TypeScript 7.1.2 in strict mode, Vite 8.4.5, Vitest 5.1.2, Playwright 1.66.1, Node 22.

New, for shrinking 3D files on the developer's machine only: `@gltf-transform/core`, `functions` and `extensions` 4.5.1, `meshoptimizer` 1.3.0, `sharp` 0.35.6. None of them is sent to visitors.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Opens a home in the browser |
| `npm test` | Unit and integration tests, and the no-comments check |
| `npm run test:e2e` | Real browser: load, walk, compare pictures |
| `npm run typecheck` | Type checking |
| `enfilade check homes/x` | Is the scene file valid, does everything fit, is every room reachable? |
| `enfilade import model.glb` | Brings in a 3D file at its real size |
| `enfilade bake homes/x` | Calculates the light |
| `enfilade shot homes/x --from 1.2,3.4 --look 4,2` | Takes one picture, with no window |
| `enfilade tour homes/x` | Walks every room, reports snags and speed |

Every command prints short text by default and JSON with `--json`. It exits with an error when something is wrong, so an agent can tell.

## Project structure

```
src/<module>/     one folder per module in the map, tests beside the code
bin/enfilade.ts   the command line
homes/apartment/  scene file, light files and a list of its models
homes/fixtures/   the two small homes used by engine tests
e2e/              browser tests
docs/guide/       public instructions, the only thing the fresh agent sees
```

## Code style

A scene file says what is there, in metres and plain words:

```json
{
  "format": 1,
  "rooms": [{ "id": "living", "outline": [[0, 0], [7.2, 0], [7.2, 5.4], [0, 5.4]], "height": 2.7, "floor": "oak" }],
  "openings": [{ "id": "west-window", "kind": "window", "wall": ["living", 3], "at": 1.1, "width": 1.6, "height": 2.2, "sill": 0.2 }],
  "items": [{ "id": "sofa", "model": "sofa_02", "room": "living", "at": [3.1, 2.4], "turn": 90 }]
}
```

Outlines follow the inside faces of each room, so a room is exactly as big as its numbers. The space between two outlines is the wall.

Code uses the same words. Functions are small, have one job, and return problems instead of hiding them:

```ts
export function findProblems(home: Home): readonly Problem[] {
  return [...checkRooms(home), ...checkOpenings(home), ...checkItems(home)];
}
```

**No comments in code,** of any kind. They go out of date, and an agent may trust them over the code. Clear names and tests say what the code does. Reasons go in the spec, the guide in `docs/guide/` or the commit message. A test fails if a comment appears in `src/`, `bin/`, `e2e/` or `homes/`.

Scripted input uses no sine or cosine, because browsers may round them differently.

## Testing strategy

| Level | What it covers | Where it runs |
|---|---|---|
| Unit | Scene checks, geometry, collision shapes, walking rules | Vitest, on the mini |
| Integration | Scene file to finished rooms, model import, light files saved and read back | Vitest and a hidden browser, on the mini |
| End to end | Load, walk and open doors with keyboard, mouse and touch, compare pictures between runs | Playwright, on the mini |
| Speed | Frame times on a fixed tour | Visible window on the laptop, then your iPhone |

New behaviour starts with a failing test. A bug gets a test that fails before the fix.

## Boundaries

- **Always:** run tests and type checking before each commit. Read the 5-hour usage before and after each task, and start only with at least 25% left. Report failures as failures. Record where each model came from and its licence.
- **Ask first:** downloading models (you get the full list first), adding a library not named here, sharing anything over Tailscale, changing a pass mark after seeing a result.
- **Never:** write comments in code, put apartment details in `src/`, merge code from `checks/slice-0`, copy code or data from your kitchen, edit three.js itself, judge speed from a hidden window.

## Success criteria

1. **Complete:** everything in the test home table is there, and `enfilade check` finds no problems.
2. **Solid:** nothing overlaps by more than 1 cm or floats more than 5 mm. Every room is reachable. 100 scripted walks through each doorway and the 70 cm gap give no snags.
3. **Repeatable:** the same scene file gives the same picture twice on the same Mac, within slice 0's limit of 0.1% of pixels.
4. **Fast on the laptop:** on the M1 Pro at 1080p, in a visible Chrome window, a 60-second tour averages at least 118 fps with no frame over 25 ms.
5. **Works on the iPhone 17:** on a first visit it loads without a reload, then averages at least 118 fps over a 3-minute tour, with no frame over 25 ms. The download is at most 25 MB. If the first task shows Safari cannot pass 60 by default, this is measured with Safari's limit switched off, and visitors with normal settings must get a steady 60.
6. **Looks right:** you find no light leaks, black faces, visible seams or floating furniture from your three camera spots, and say it is good enough to build on.
7. **Works for a home we never saw:** a fresh agent builds your surprise home with the frozen engine. `enfilade check` finds no problems, and it passes 2.

If 6 or 7 fails, slice 2 does not start until we have agreed what to change.

## Out of scope (deferred)

- Everything marked for slices 2 to 5 in the table above.
- Importing Pascal scenes: no later slice needs it before the final test, so it moves to slice 6.
- More than one floor and stairs: not promised for V1.
- Comparison with plain three.js and Pascal: slice 6, with all 10 briefs.

## Answered questions

**Can Safari on the iPhone show 120 fps without a changed setting?** [Not shown](../docs/research/iphone-120.md). On 23 December 2026 the user chose to follow each browser's own clock. The laptop keeps the 120 target. On the iPhone, visitors get a steady 60, and 120 is measured with Safari's limit switched off. The engine stays separate from the page, so it can move to a background thread later.
