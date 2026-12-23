# Spec: Risk checks (slice 0) — V1

Status: **approved 23 December 2026.** Map: [capability-map.md](capability-map.md). Background: [research notes](../docs/research/2026-12-23-landscape.md).

## Objective

Answer five questions that could change the design, before any engine code is written. The output is measurements and decisions. The code is thrown away.

The pass marks below were approved with this spec. Changing one after seeing a result needs a new approval.

| # | Question | Pass mark | What it decides |
|---|---|---|---|
| 1 | Can we trust automated screenshots? | On the same machine, two runs of the same scene differ in at most 0.1% of pixels, and the browser reports the real GPU. A pixel differs if any colour channel is off by more than 2 out of 255 | Where image tests run, and whether frame rates need a visible window |
| 2 | Can baked light cope with a moved sofa? | On the M1 Pro at 1080p, the picture settles within 2 seconds of the move, and no single frame takes longer than 33.3 ms (30 fps) while it updates | Which lighting method `rendering` uses |
| 3 | Can a person walk through a doorway cleanly, every time? | 100 scripted walks through an 80 cm doorway with no snag and no wall contact deeper than 1 cm. The same input ends in the same position in Chrome and Safari | Whether `physics` and `navigation` are built on Rapier |
| 4 | Does the room run on a real phone? | Loads, then holds at least 30 fps for 3 minutes without reloading | The phone target for V1, and how far quality must scale down |
| 5 | Does the same room run in ThreeRT? | It starts and draws the room correctly. Speed is recorded but not judged | Whether anything in our design would block native apps later |

Check 1 comes first because the others rely on it. Check 5 comes last because native apps are not in V1.

### The test room

All five checks use the same room: 5 × 4 m, 2.7 m high, one window, one 80 cm doorway into a second room, one lamp, one sofa, one table. Shapes are plain boxes at real size, so no assets are needed.

### Check 2 in detail

It compares three ways to light the room, using features already in three.js r188:

- **A. Bake everything,** then bake again after a move (`RayTracedRadiosity` with `LightMapper`).
- **B. Bake the building only.** Movable furniture is lit by light probes, with its own live shadow.
- **C. No bake.** Live voxel lighting (`VXGINode`).

Each gets a screenshot before and after the move, the time until the picture settles, and frame times throughout. "Settled" means within 2% average brightness difference of that option's own final picture, so an option that is not a bake is timed fairly. The average covers only the pixels that the move changes. Over the whole picture 2% would be too loose: moving the sofa 1 m changes the whole picture by only 3.7%.

Each option's difference from a long reference bake is recorded as a measure of realism, but it is not pass or fail. If more than one option passes, you choose by looking at the pictures.

## Tech stack

Exact versions, with no ranges:

- `three` 0.188.0
- `three-mesh-bvh` 0.9.18, the version r188's own light-bake example uses (0.10.1 is newer)
- `@dimforge/rapier3d-deterministic-compat` 0.21.0
- `typescript` 7.1.2, `vite` 8.4.5, `vitest` 5.1.2, `@playwright/test` 1.66.1
- Node 22, already on both Macs. ThreeRT alone needs Node 24 and Rust.

## Commands

```sh
npm ci                       # install the exact versions
npm run dev                  # open the test room in a browser
npm run typecheck            # tsc --noEmit
npm test                     # unit tests for the measuring code
npm run check -- images      # check 1
npm run check -- light       # check 2
npm run check -- walk        # check 3
npm run check -- phone       # check 4: prints the address to open, collects results
```

Check 5 uses ThreeRT's own command line. Each check should finish in about a minute, except the 3-minute phone run and the ThreeRT build.

## Project structure

```text
checks/room/       the shared test room
checks/<name>/     one folder per check
checks/measure/    frame timing, image comparison, usage log
checks/results/    raw numbers (JSON) and screenshots
docs/research/     the written results and decisions
```

`checks/` lives on the branch `checks/slice-0`, which is never merged. Only the written results go to `main`.

## Code style

TypeScript in strict mode. Units are in the name, results are plain data, and a check returns a measurement and never prints a verdict it can't back up.

```ts
export interface WalkResult {
  readonly passes: number;
  readonly snags: number;
  readonly deepestWallContactMetres: number;
}

export function walkPassed(result: WalkResult): boolean {
  return result.passes === 100 && result.snags === 0 && result.deepestWallContactMetres <= 0.01;
}
```

## Testing strategy

- **Unit tests** cover the measuring code only: frame timing, image comparison and pass marks. A wrong measurement leads to a wrong design.
- **The checks themselves** are the integration and end-to-end tests of this slice, run in real browsers through Playwright.
- **No tests for the room code,** because it is thrown away. From slice 1 on, everything is tested.
- **Where things run:**
  - Speed checks run on the M1 Pro laptop, one at a time, in a visible window, with nothing else heavy running.
  - Type checking and full test runs go to the Mac mini.

## Usage limit

- Read the 5-hour and weekly usage before and after each check, and record both, so later slices can be planned from real costs.
- Start a check only if at least 25% of the 5-hour window is left.
- At 90% used, commit what works, write down the next step, and pause until the reset.

## Boundaries

**Always**
- Record the machine, browser version and raw numbers with every result.
- Report a failed check as failed, with its numbers.

**Ask first**
- Installing Node 24 or Rust on either Mac.
- Any change to Tailscale or other access settings.
- Changing a pass mark after seeing a result.
- Adding a library that is not listed above.

**Never**
- Merge code from `checks/` into the engine.
- Judge speed from a hidden browser until check 1 shows that is reliable.

## Success criteria

- All five questions have an answer backed by recorded numbers.
- `docs/research/` has one page with the results, the lighting method chosen, the phone target, and anything in the capability map that has to change.
- You have looked at the check 2 pictures and walked around the test room yourself, on the laptop and the phone.

A failed check still counts as an answer. It means the design changes now, when changing it is cheap.

## Out of scope (deferred)

- Realistic materials, mirrors and real furniture models: slices 2 and 3.
- Tap to go, room jumps and stairs: slice 4.
- Any public interface or agent tools: slice 1.
- Android phones, unless that is the phone you have.

## Open questions

1. **Which phone do you have?** It must support WebGPU: an iPhone on iOS 26 or later, or a recent Android phone.
2. **How should the phone reach the laptop?** WebGPU needs a secure address. Tailscale can provide one privately if the phone is on your Tailscale network, but it means turning on its HTTPS sharing on the laptop.
3. **May I install Node 24 and Rust on the Mac mini for check 5?** If not, check 5 waits, and the other four go ahead.
