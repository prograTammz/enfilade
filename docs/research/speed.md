# Speed at each checkpoint

The target is 120 pictures a second on the laptop. On the iPhone it is a steady 60 for normal visitors, because Safari holds web pages there. The page with `?speed` walks by itself for 20 seconds and opens the doors it meets. It must run in a visible window with nothing else busy.

## Checkpoint 2, 23 December 2026: the bare apartment

MacBook Pro (M1 Pro), Chromium 1260 in a visible window. The home has no furniture, baked light or reflections yet, so this shows that the walking and the clock work. It does not show that the finished apartment will reach 120.

| Run | Size | Pictures a second | Late | Longest wait |
|---|---|---|---|---|
| 1, with a screenshot halfway | 1920 x 1080 | 119.8 | 7 of 2394 | 25 ms |
| 2 | 1920 x 1080 | 117.6 | 21 of 2353 | 41.7 ms |
| 3 | 3200 x 1800 | 120.9 | 5 of 2420 | 25.8 ms |
| 4 | 1920 x 1080 | 120.6 | 0 of 2412 | 9.4 ms |

A picture is late when it takes more than 1.5 times the usual wait. In run 4 our own work took 0.5 ms per picture and 3.5 ms at most, out of 8.3 ms. We did not record the slowest moment in runs 1 to 3, so we cannot say for certain what made pictures late there. The laptop was running other programs.

iPhone 17, Safari 27.2, opened over Tailscale as a finished build.

| Run | Size | Pictures a second | Late | Longest wait |
|---|---|---|---|---|
| 1, interrupted: Safari went into the background | 804 x 1428 | 54.6 | 4 of 1142 | 1846 ms |
| 2 | 804 x 1428 | 60 | 1 of 1200 | 26 ms |

In run 2 our own work took 1.6 ms per picture and 6 ms at most, out of 16.7 ms. Run 1 is kept here, but it says nothing about speed: Safari stops drawing while it is in the background.

## Checkpoint 3, 23 December 2026: the empty apartment with its light

The same laptop and browser. The home now has textures, live sunlight with shadows, baked bounced light and the adapting eye. It still has no furniture or reflections.

| Run | Window | Drawn at | Pictures a second | Late | Longest wait |
|---|---|---|---|---|---|
| 1 | 1920 x 1080 | 3840 x 2160 | 120 | 0 of 2400 | 12.2 ms |
| 2 | 1920 x 1080 | 3840 x 2160 | 120 | 0 of 2400 | 11.5 ms |
| 3 | 3200 x 1800 | 6400 x 3600 | 119.7 | 4 of 2393 | 42.4 ms |

Our own work took 0.4 to 0.8 ms per picture and 4.5 ms at most, out of 8.3 ms. Baked light costs nothing extra while walking, because it is only one more picture to look up.

## Checkpoint 4, 24 December 2026: the furnished apartment

The same laptop and browser. The home now has 40 items, 215 books, curtains the sun shines through, and furniture lit by the points in its room. Reflections and shading where things touch are still missing.

The page's own report:

| Run | Window | Drawn at | Pictures a second | Late | Longest wait |
|---|---|---|---|---|---|
| 1 | 1920 x 1080 | 3840 x 2160 | 120 | 0 of 2401 | 10.4 ms |
| 2 | 1920 x 1080 | 3840 x 2160 | 120 | 0 of 2400 | 10.4 ms |
| 3 | 3200 x 1800 | 6400 x 3600 | 120 | 0 of 2399 | 10.4 ms |

**This report is too kind.** It uses the times the browser planned for each picture, so it misses pictures that finish late. Four more runs recorded when the graphics chip really finished each picture:

| Run | Drawn at | Finished a second | Over 12.5 ms after the one before | Longest wait | Our own work, most |
|---|---|---|---|---|---|
| 4 | 3840 x 2160 | 120 | 32 of 2506 | 28.5 ms | 15.1 ms |
| 5 | 6400 x 3600 | 120 | 3 of 2511 | 17.6 ms | 6.1 ms |
| 6 | 3840 x 2160 | 120 | 30 of 2503 | 23.1 ms | 13.1 ms |
| 7 | 3840 x 2160 | 120 | 10 of 2511 | 20.5 ms | 11.6 ms |

- The average is real, but the longest wait in run 4 is over the spec's limit of 25 ms.
- In runs 6 and 7 the longest wait came at the same moment, 10.9 seconds into the walk, while our own work took under 1 ms. So something in the scene causes it on the graphics chip. We have not found out what. Task 22 looks for the slowest spots.
- The earlier checkpoints used the kinder report, so their late pictures may be undercounted too. `enfilade tour` in task 22 has to count finished pictures.
- Run 5 drew 2.8 times as many pixels at the same rate, so there is room for the reflections and shading of phase 5.
- The walk passes the hallway, the sofa, the dining table and the bookshelves. It does not enter the bathroom.
