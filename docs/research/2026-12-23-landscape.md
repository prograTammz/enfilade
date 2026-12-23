# Research notes, 23 December 2026

Everything here was read, not run. **Source** means I read the project's code or README. **Snippet** means I only saw a search summary, so treat it as a lead.

## Who else is doing this

| Project | What it is | Agents | Walking | Light and physics | Evidence |
|---|---|---|---|---|---|
| [Pascal Editor](https://github.com/pascalorg/editor) | Open source building editor, MIT, 26,780 stars, 69 contributors | MCP server, CLI, Claude Code and Codex plugins | Yes: collision, gravity, crouch, keyboard and a touch joystick | Ambient occlusion, bloom, shadows and daylight. No physics engine found | Source |
| [Stage](https://github.com/dvrshil/stage) | One JSON scene file that agents edit and people walk through, MIT, 0 stars, last pushed the day it was created (28 October 2026) | MCP server, CLI, renders returned to the agent | Yes: walls, furniture, stairs | Not checked | Source |
| [ThreeDog.js](https://discourse.threejs.org/t/threedog-js-an-open-source-three-js-game-engine-built-for-ai-coding-agents/96718) | Game engine for coding agents, MIT, early development | State, screenshots, time control, errors | Characters and pathfinding | Physics module | Forum post |
| Planner 5D WebMCP | Commercial planner an agent can drive in an open tab | Yes | Not checked | Not checked | Snippet |
| 67.js, Renderoni, MarkJ, Spline V2 | General 3D tools with agent support | Yes | Not checked | Not checked | Snippet |

**What this means:** "a 3D engine for coding agents" is not new, and neither is "agents build homes". Pascal does the second one well.

### Where Pascal leaves room

A code search of Pascal found:

- **No light bounced between surfaces while you walk.** There is no use of three.js's light probe grid, ray traced radiosity or voxel lighting. Screen-space bounced light appears only in the snapshot code.
- **No physics engine in use.** Rapier appears only in the lockfile, and Jolt not at all.
- **Not settled:** `lightMap` appears in 11 files. I did not check whether Pascal can bake one or only display one.

This gap is real today but not protected. r188 makes bounced light easier for everyone, Pascal included.

## three.js r188 features that suit interiors

The handoff covers the light probe grid. It does not mention these three, which are all in r188:

- **`RayTracedRadiosity` with `LightMapper`:** bakes bounced light into textures, a bit more each frame. This looks like the best fit for homes. Its limits matter:
  - every surface counts as opaque, so window glass has to be left out of the bake or it blocks daylight
  - textures are ignored and only material colours bounce
  - instanced meshes are ignored
  - it needs a second set of texture coordinates and `three-mesh-bvh` 0.9.18 or later
- **`VXGINode`:** live bounced light with no bake. It costs more, and moving objects forces an expensive rebuild.
- **`LightProbeGridVoxelBaker`:** cheaper, but supports only one directional light. Lamps are not supported.

## Risks to test before the design is fixed

1. **Moving furniture against baked light.** Move a sofa and its baked shadow and bounce stay behind. This is the hardest design problem in V1. The likely answer is to bake the building, light movable pieces separately, and refresh the bake after a move.
2. **Phones.** Google's web.dev lists WebGPU in Safari on iOS 26, and in Chrome on Android 12 or later with Qualcomm or ARM graphics. Older phones will not run it. Phones also need HTTPS to test against a dev server.
3. **Automated screenshots.** Sources disagree on whether headless Chrome on a Mac uses the real GPU at full speed. Use headless for images and a visible window for frame rates until we have measured it.
4. **Physics.** Rapier 0.21 is Apache 2.0 and has a build made for repeatable results. three.js's own Rapier wrapper loads it from a CDN, so use the package directly.

## ThreeRT, checked at commit `570e138`

- Desktop hybrid build: no gamepad, sound, saves or networking.
- Android: gamepad with rumble, no HTML overlay or network access.
- iOS: gamepad, no sound, no ray-traced games.
- Needs Node 24. Both Macs have Node 22, and the laptop has no Rust.

## Name

**Chosen: Enfilade.** The first choice, Kinora, is taken: [kinora-dev/kinora](https://github.com/kinora-dev/kinora) is a browser-test dashboard that serves coding agents, and it publishes under the `@kinora` npm scope.

| Candidate | npm package | Packages in npm scope | GitHub account | Notes |
|---|---|---|---|---|
| **Enfilade** | Free | None | Taken | Architecture term for rooms lined up through their doorways. One small repo has the name (9 stars) |
| Roomwright | Free | None | Taken, no repos | Ties the engine to rooms only |
| Spacewright | Free | None | Taken, no repos | |
| Scenewright | Taken | None | Taken, no repos | Two small repos have the name |

Domains and trademarks were not checked.
