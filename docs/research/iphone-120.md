# Can an iPhone show 120 fps in Safari?

Tested 23 December 2026 on an iPhone 17 with Safari 27.2 and its normal settings, in the nearly empty test room at 804x1428. The pages and raw numbers are on the `checks/iphone-120` branch.

**Answer: not shown.** Safari lets a background thread *draw* far more than 60 frames a second. We could not show that the screen *displays* them.

## What was drawn

One minute each:

| Way of drawing | Average | Median frame | Longest frame | Frames over 25 ms |
|---|---|---|---|---|
| The page, on Safari's clock | 60 fps | 17 ms | 40 ms | 19 |
| Background thread, on its own Safari clock | 63.5 fps | 16 ms | 17 ms | 0 |
| Background thread, own timer | 113.4 fps | 9 ms | 28 ms | 1 |
| Background thread, own timer, something invisible scrolling | 118.5 fps | 8 ms | 16 ms | 0 |

No finger movement was recorded in the second and third run, so those two are not a fair comparison with the others.

## What was seen

The first page asked about two coloured squares. Its answer "orange, blue or flickering" covered two different outcomes, so it settled nothing.

The second page was a blind test. One group of lines moved on every drawn frame, the other on every second one, in random order. If the screen shows more than 60, the first group should look sharper.

| Drawing | Right | Wrong | Looked the same |
|---|---|---|---|
| Own timer | 2 | 1 | 2 |
| Kept in step with the screen | 3 | 2 | 0 |
| **Both** | **5** | **3** | **2** |

Five right out of eight choices happens by pure guessing about one time in three.

## What this does not prove

- It does not prove the screen stays at 60. We did not check that the same person can tell 60 from 120 on this phone when 120 is certain.
- Drawing was less even in the second test: 102 to 107 fps, with 50 to 89 frames over 12 ms in each 7-second round. Uneven drawing could hide a real difference.
- The write-up behind this idea used a camera filming at 240 fps on a different phone, an iPhone 18 Pro. That kind of recording would settle it here.

## Also worth knowing

- three.js draws from a background thread on the iPhone without changes.
- The graphics chip reported each frame finished about 8 ms after it was sent, in a nearly empty room. That includes waiting, so the real work may be much less, but all of 120 fps leaves only 8.3 ms.
- Finger movements arrived 57 times a second on the normal page, and 105 times while something invisible scrolled.
