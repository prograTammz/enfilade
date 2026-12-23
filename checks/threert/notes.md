# ThreeRT: what it took to run the room

Tested on the M1 Pro, 23 December 2026, with the native WebGPU build (`node tools/build.ts --renderer webgpu`).

1. **It needs a fix newer than the pinned commit.** 570e138 can't draw into one slice of a 3D texture, so the light probes stay black and furniture is far too dark. Commit 2f7fe8a (#526) fixes that and is on ThreeRT's main branch. We tested 570e138 with only that commit added, not the whole newer version.
2. **The room has to be given a canvas.** There is no web page in its runtime, so `createStage` takes an optional canvas.
3. **We bundle the room ourselves.** For this renderer, its build tool only bundles its own sample. `check.ts` uses the same bundler and settings.

Nothing else was changed: the room, the light bake, the probes and the Rapier physics are the same files the browser runs.

Not tested: live input, a window that stays open, sound, and any system other than macOS.
