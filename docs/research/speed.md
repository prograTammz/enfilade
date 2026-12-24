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

## Checkpoint 5, 24 December 2026: reflections, soft shading and sharp when still

The same laptop and browser, and the same 20 second walk after 2 seconds of warming up. These numbers count when the graphics chip finished each picture.

| Drawn at | Soft shading | Finished a second | Over 12.5 ms after the one before | Longest wait | Our own work, most |
|---|---|---|---|---|---|
| 1920 x 1080 | on, first version | 117.3 | 20 of 2580 | 572 ms | 14.2 ms |
| 1920 x 1080 | off | 120 | 338 of 2564 | 22.4 ms | 7 ms |
| 3840 x 2160 | on, first version | 51.9 | 1093 of 1111 | 27.5 ms | 8.9 ms |
| 3840 x 2160 | off | 120 | 78 of 2568 | 16.1 ms | 4.6 ms |
| 3840 x 2160 | on, at a capped size | 120.1 | 20 of 2570 | 17.6 ms | 8.2 ms |
| 6400 x 3600 | on, at a capped size | 71.6 | 1330 of 1535 | 27.9 ms | 8.1 ms |
| 3840 x 2160 | on, as it is now | 114.8 | 109 of 2355 | 18.6 ms | 2.1 ms |
| 3840 x 2160 | on, as it is now | 120.2 | 81 of 2564 | 17.5 ms | 7.3 ms |
| 3840 x 2160 | on, as it is now | 120.2 | 62 of 2563 | 17.7 ms | 7.7 ms |

- The first version of the soft shading read distances from a full-size picture, so its cost grew with the window. Now both the distances and the shade are drawn at no more than 960 x 540.
- In the first row the browser itself stopped asking for pictures once, for 526 ms. It did not happen again in the other runs. The rest of that run was at full speed.
- "As it is now" adds smoothing along slanted surfaces. Its first walk fell to 114.8 and the next two did not. Four short runs, taking turns with the version before, showed no difference, so the laptop was probably busy.
- 6400 x 3600 fell from 120 to 72 since checkpoint 4. That is 3 times as many pixels as this laptop's own screen, which has 3456 x 2234.
- The walk still does not enter the bathroom or stand in front of the large mirror.

Standing still, at 3840 x 2160. The page draws 16 pictures and then stops:

| View | Middle time between finished pictures | Sharp after |
|---|---|---|
| The large mirror fills the view | 13.5 ms | 249 ms |
| Along the hallway to the mirror | 8.9 ms | 170 ms |
| Sofa, glass table and curtains | 9.8 ms | 197 ms |
| A wall | 7.6 ms | 133 ms |

These times include the averaging. They were taken before the smoothing along slanted surfaces. Four similar views measured with it (hallway, close to the mirror, sofa, bookshelves) were sharp after 141, 233, 166 and 150 ms. The first line suggests that walking right up to the large mirror runs below 120 a second at this size. Task 22 measures that.

The page is ready 2.2 to 3 seconds after opening it from the same laptop, reflections included.

## Checkpoint 5 again, 24 December 2026: true mirrors and light that follows the doors

The same laptop, browser and walk, at 3840 x 2160, with nothing else heavy running.

| Version | Finished a second | Over 12.5 ms after the one before | Longest wait | Our own work, most |
|---|---|---|---|---|
| True mirrors | 120.3 | 3 of 2575 | 25.0 ms | 8.8 ms |
| True mirrors | 120.2 | 4 of 2564 | 24.1 ms | 8.7 ms |
| Everything prepared while loading | 120.1 | 1 of 2496 | 12.9 ms | 2.1 ms |
| Everything prepared while loading | 120.0 | 1 of 2577 | 12.9 ms | 2.4 ms |

- Three earlier walks are left out of the table, because a Java build, photo analysis and a game ran at the same time. They reached 115, 118 and 123 a second, with waits of up to 645 ms.
- The long wait in the first two rows came at the same moment both times, when a door opened with a plant in view. A drawing program was built at that moment. Now all of them are built while the page loads, and a browser test fails if a single one comes later.
- The first version of the true mirrors had a worse fault, found before these walks. The picture in the mirror and the main picture threw away each other's programs, so hundreds were built again while a mirror was in view.
- The walk passes the large mirror, but it still does not enter the bathroom.

Standing still, at 3840 x 2160, averaging included:

| View | Middle time between finished pictures | Longest | Sharp after |
|---|---|---|---|
| Right in front of the large mirror | 8.3 ms, was 13.5 ms | 9.8 ms | 137 ms |
| The bathroom mirror | 9.2 ms | 10.9 ms | 152 ms |
| Along the hallway, both doors shut | 8.2 ms | 9.9 ms | 134 ms |
| Sofa, glass table and curtains | 8.1 ms, was 9.8 ms | 10.4 ms | 135 ms |

The page was ready after 2.2 to 2.4 seconds.

## Checkpoint A, 24 December 2026: lamps, wear, relief and light through curtains

The same laptop and browser, on battery, with the same 20 second walk. These numbers count when the graphics chip finished each picture. They were taken before the last two changes of colour, which add almost no work.

| Time of day | Drawn at | Finished a second | Over 12.5 ms after the one before | Longest wait | Our own work, most |
|---|---|---|---|---|---|
| Late afternoon | 1920 x 1080 | 120 | 22 of 2639 | 20.3 ms | 3.1 ms |
| Late afternoon | 1920 x 1080 | 120 | 10 of 2619 | 15.3 ms | 5.1 ms |
| Late afternoon | 1920 x 1080 | 120 | 8 of 2639 | 16.4 ms | 2.7 ms |
| Night, one lamp | 1920 x 1080 | 119.2 | 18 of 2621 | **78.3 ms** | 7 ms |
| Night, one lamp | 1920 x 1080 | 119.7 | 14 of 2632 | **79 ms** | 5.6 ms |
| Night, one lamp | 1920 x 1080 | 120.1 | 12 of 2640 | 18.9 ms | 2.7 ms |
| Night, one lamp | 1920 x 1080 | 120 | 5 of 2562 | 17.3 ms | 2.7 ms |
| Late afternoon | 3840 x 2160 | 118.4 | 7 of 2606 | 17.7 ms | 3.1 ms |
| Late afternoon | 3840 x 2160 | 118.7 | 2 of 2611 | 16.5 ms | 2.8 ms |
| Late afternoon | 3840 x 2160 | 118.5 | 2 of 2609 | 13.8 ms | 2.9 ms |
| Night, one lamp | 3840 x 2160 | 120 | 5 of 2639 | 23.9 ms | 2.8 ms |

- By day all three runs pass: at least 118 pictures a second at 1080p, and no wait over 25 ms.
- **At night two of four runs stopped once for about 78 ms.** That is over the limit. It happened at different moments of the walk, with our own work under 2 ms, while the laptop was also busy with its own tasks. We have not proven the cause.
- By day at 3840 x 2160 the chip is close to its limit. Checkpoint 5 still reached 120 there.
