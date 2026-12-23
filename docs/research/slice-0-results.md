# Slice 0 results

Status: **approved 23 December 2026.** All five checks have run.

All numbers are from 23 December 2026, on the M1 Pro laptop unless another machine is named. Raw results are in `checks/results/` on the branch `checks/slice-0`.

| # | Question | Result |
|---|---|---|
| 1 | Can we trust automated screenshots? | **Passed** |
| 2 | Can baked light cope with a moved sofa? | **Passed** by two of the four versions tried |
| 3 | Can a person walk through a doorway cleanly, every time? | **Passed** |
| 4 | Does the room run on a real phone? | **Mixed:** the first run failed and the second passed |
| 5 | Does the same room run in ThreeRT? | **Failed** on the pinned version, **passed** with one later ThreeRT fix added |

## 1. Screenshots

- Two runs differed in 0 of 2,073,600 pixels in all three views. The limit was 0.1%.
- The laptop (M1 Pro) and the mini (M1) drew identical pictures, and so did Chromium 161 and Chrome 159.
- Every browser reported the real GPU.
- Hidden windows are capped at 60 fps, while visible ones ran at 120 fps.

**Decides:** image tests can run hidden on either Mac. Speed has to be measured in a visible window.

## 2. Light

Worst of three sofa moves, in a visible 1920x1080 window. The limits were 2 s to settle and 33.3 ms for any frame. The last two columns compare each picture with a long, high-quality bake.

| Version | Result | Settles in | Longest frame | Usual frame | Off the reference | Same, dark room |
|---|---|---|---|---|---|---|
| A. Bake everything again | passed | 764 ms | 19.2 ms | 8.9 ms | 0.2% | 0.6% |
| A, all bounces in one frame | failed | 103 ms | 175.2 ms | 47.6 ms | 0.1% | 0.8% |
| **B. Bake the building only** | passed | 26 ms | 25.1 ms | 8.3 ms | 1.5% | 2.0% |
| C. Live light, no bake | failed | 50 ms | 33.9 ms | 16.6 ms | 6.0% | 23.9% |

**Chosen: B.** Furniture can move with no new bake. A is closer to the reference, but it only passes by overriding a private method of three.js r188, which an update could break.

B's drawbacks:
- Furniture does not darken the floor and walls next to it. Screen-space shading is the usual fix, and it is untested here.
- Light bounced off the walls stays as it was in the empty room.
- There is a faint line of light in one corner of the dark room.

## 3. Doorway

- 100 scripted walks through the 80 cm doorway: no snags and no wall contact. The limit was 1 cm.
- Chromium 161, WebKit 27.2 and Safari 27.0 ended every walk in exactly the same place (fingerprint `c062d717`).
- With the doorway made narrower than the person, all 100 walks failed, so the check can catch a failure.

**Decides:** `physics` and `navigation` can be built on Rapier. The scripted walks avoid sine and cosine, because browsers may round them differently. Replayed input in the engine should do the same.

## 4. Phone

iPhone 17 with Safari 27.2, at 2 pixels per point (804x1428), with option B's light. The phone walks itself round both rooms for 3 minutes. A frame counts as too long above 34.3 ms rather than 33.3, because Safari only reports whole milliseconds. That was set before any phone result.

| | Run 1 | Run 2 |
|---|---|---|
| Result | **failed** | **passed** |
| Average, first and last 30 seconds | 60 and 60 fps | 60 and 60 fps |
| Too-long frames | 2 of 10,789 | 0 of 10,799 |
| Longest frame | 137 ms | 30 ms |
| Reloads | none | none |

- Run 1 was on the phone's first visit to the page. Five of its six longest frames came in the first 12 seconds, and it also seemed stuck for a while before the walk began. Run 2 had neither problem. One-time setup on a first visit fits all of this, but it is not proven.
- Lighting the room took 5.7 seconds in run 2. It was not timed in run 1.
- In run 2 our own code took 2 to 3 ms before each of the four slowest frames, so those delays came from somewhere else.
- The phone did not slow down as it warmed up.

**Not known:** how much room is left. Safari stops at 60 fps, and this room is nearly empty. No older iPhone and no Android phone was tested.

**Phone target for V1:** iPhone 17 at 60 fps and 2 pixels per point, with no frame above 33.3 ms, on a first visit too. Older phones are not promised until one is tested. Later the same day the user raised the target to 120 fps, see the [slice 1 spec](../../spec/SPEC-slice-1-apartment.md).

## 5. ThreeRT

| | Pinned (570e138) | Pinned, plus fix #526 |
|---|---|---|
| GPU errors | 70 | 0 |
| Pixels different from the browser | 11.4% | 17 of 2,073,600 |
| Furniture | far too dark | correct |

- The fix is commit 2f7fe8a, already on ThreeRT's main branch.
- The 100 walks also ran inside ThreeRT and gave the same fingerprint as the browsers.
- Speed, not judged: 313 frames, including the whole light bake, took 6.1 s.

**Decides:** nothing in this room's design blocks a native app later, as long as ThreeRT includes that fix. Live input, a window that stays open, and systems other than macOS were not tested.

## Changes to the [capability map](../../spec/capability-map.md)

1. **Slice 1 (One room) gets everything ready before you walk in,** shows its progress, and is tested on a phone that has never opened it.
2. **`rendering` uses option B.** Daylight and lamps on the building are baked, and furniture is lit by probes.
3. **Slice 3 (Furnished room) adds contact shading,** to cover B's main drawback.
4. **Slice 2 (Real light) starts by timing a change from day to evening.** With B that means a new bake, and this was not measured.
5. **Slice 4 (Whole home) checks light through opening doors.** A door changes how light moves through the building, which B treats as fixed.

The modules, their dependencies and the build order stay the same.

## Usage

| Work | 5-hour window | Weekly |
|---|---|---|
| Tasks 1 to 3 | 12% to 14% | 12% to 12% |
| Task 4 and checkpoint 1 | 14% to 15% | 12% to 12% |
| Tasks 5 to 8 | 15% to 21% | 12% to 13% |
| Tasks 9 and 10, preparing 11 and 12 | 21% to 26% | 13% to 14% |
| Task 12 and the draft of this page | 26% to 29% | 14% to 14% |
| Task 11 and finishing this page | 29% to 32% | 14% to 14% |
