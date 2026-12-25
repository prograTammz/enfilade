# Enfilade beside three.js and Babylon.js

25 December 2026. The user asked: "compare everything with three.js and babylon I want to see if we are on the right track or not".

The same living room, three times: the same furniture files, sizes, paint, sun, sky and lamp. The walls, curtains, books, rug and throw were made by Enfilade and saved in one file for the other two, so nobody had to model anything. All three run on WebGPU.

## By day

![Five spots by day, with two real photos on top](comparison-day.jpg)

## At night, with only the floor lamp on

![The same five spots at night](comparison-night.jpg)

## Are we on the right track?

Yes for light and for how little an agent has to write. Not yet for colour in the sun, lamp shadows and size. By day, plain three.js comes closer to us than expected.

**Where Enfilade is better**

- Edges of sunlight get softer with distance. In three.js they are equally sharp everywhere.
- Curtains let the sun through with their folds. In three.js they turn into white sheets. In Babylon.js they look good in the sun and too dark beside it.
- Curtains can be shut, and light creeps under a door with a gap. The bounced light follows both. In the other two that would need new light or new code.
- Walls and ceiling are clean. three.js leaves thin bright lines where walls meet the ceiling. Babylon.js leaves blotches on the walls, and two chairs turn dark, because its bounced light ignores what stands in the way.
- The camera finds brightness and white balance by itself. In the other two I set both by hand, once for day and once for night.
- You can walk, bump into things, open doors, drawers and curtains, and switch lamps. The other two are only pictures you can look at from any side.

**Where Enfilade loses**

- **Colour in the sun.** The throw's paint has a colour strength of 57%. We first showed it at 10 to 32%, three.js and Babylon.js at 55 to 78%. We found this through the comparison and won part of it back. Close to the sofa in full sun ours is still the palest of the three.
- **Shadows of a lamp.** At night the leaves of the plant throw a clear shadow on the wall in three.js and Babylon.js. Ours is only a soft stain, because light from lamps is saved in too few points. Real shadows for lamps are part of task 2.7.
- **Lamp colour.** Our evening is more yellow, theirs more orange. A real 2700 K bulb seen by a camera lies between them.
- **Fruit and small things look duller** than in three.js.
- **The floor looks dusty** where it mirrors the window, more than in the other two.
- **Size.** We send more program code than three.js, 1.98 MB against 0.33 MB. About as much as Babylon.js.
- **Loading.** The first picture takes 4 seconds, against 3.3 for Babylon.js. three.js needs 1.2 seconds plus 66 seconds to calculate its light. An agent could save that light in a file, with more code.

## Numbers

| | Enfilade | three.js 0.188 | Babylon.js 9.40 |
|---|---|---|---|
| Program code, compressed | 1.98 MB | 0.33 MB | 1.96 MB |
| Models, pictures and light | 21.1 MB, whole home | 11.9 MB, one room | 11.9 MB, one room |
| First picture, on the Mac mini | 3.9 to 4.2 s | 1.2 s, plus 66 s for the light | 3.3 s |
| What an agent writes | 87 lines of data, whole home | 148 lines of code, one room | 156 lines of code, one room |
| Pictures a second, longest wait | not measured yet | not measured yet | not measured yet |

- The code lines leave out 66 shared lines and the 100 lines that save Enfilade's shapes for the others.
- Speed needs a quiet and unlocked laptop. A game was running during the first try and the screen was locked during the second, so both were thrown away.
- The numbers in this table are from before the curtains could close. The home's light grew by 6.5 MB since then, because each window with curtains now has its own.
- Babylon.js was loaded whole. Its documentation describes smaller imports, which would shrink it.

## What each one uses

Each uses what its own documentation offers for a room, and I tuned both until they stopped getting better.

- **three.js:** [RayTracedRadiosity and LightMapper](https://threejs.org/docs/) for bounced light, with stitched seams and filled gutters, a 4096 sun shadow, soft shading in gaps (GTAO), screen reflections, smoothing over time (TRAA), and its material for thin things on the curtains. Real-time bounced light ([VXGI](https://threejs.org/docs/pages/VXGINode.html)) was not used, because saved light looks better in a room that stands still.
- **Babylon.js:** [bounced sunlight from reflective shadow maps](https://doc.babylonjs.com/features/featuresDeepDive/lights/rsmgi/), a [reflection probe](https://doc.babylonjs.com/features/featuresDeepDive/environment/reflectionProbes/) of the room drawn three times so light bounces three times, sun shadows that soften with distance, SSAO2, and see-through curtains. Its screen reflections were tried and left out: they put white specks on the chair. It has no light calculation of its own in its documentation, and the bounced light does not work for a floor lamp.
- Both got the same film look (Khronos neutral), and the same white balance, set by hand.

## What this comparison cannot say

- I wrote all three. An expert in the other two could do better.
- Enfilade is built for this home's kind of scene, and it was tuned while looking at this room. The surprise home at the end of the slice is the real test.
- The judge is the user, not this page.

To repeat it: `node compare/export-room.ts`, then `node compare/shoot.ts three day,night` and `node compare/measure.ts three late-afternoon 3`.
