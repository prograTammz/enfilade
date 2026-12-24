# Why the apartment looks like a 3D render

24 December 2026. Written after the user said at checkpoint 5: "it still looks like bland 3D render from early 2010s even a minecraft shader can do better".

## What is missing

| Cause | How we know |
|---|---|
| **The light is calculated for empty rooms.** The sofa, table, rug and shelves are left out. They cast no soft shade on walls and floor, and their colour never bounces onto anything | `src/rendering/bake.ts` only adds the building |
| **Furniture is lit from a coarse grid of points,** so light changes little across a sofa or a bookshelf | `src/rendering/probes.ts` |
| **Relief only shows in direct sun.** In bounced light, plaster, tiles and wood grain are flat, because the saved light does not know which way it came from | `onSurfaces` in `src/rendering/room-light.ts` |
| **There is one kind of light.** Low sun and sky, no lamps. Real rooms mix warm and cold light | `homes/apartment/home.json` |
| **The rooms are bare.** No skirting boards, door frames, window handles, sockets, switches or ceiling lamps, and every built edge is perfectly sharp | the pictures |
| **The camera evens everything out.** Every room is lifted to about the same brightness, and the garden is as readable as the room. A photo would let the window burn out | `src/rendering/eye.ts` |

The saved light has one point every 1.7 cm on walls and floors. That is fine enough, so a bigger picture alone would not help.

## A quick test: is it only the camera?

No. Top row: today. Middle: less brightening, more contrast and colour. Bottom: the same with deeper soft shading.

![Three rows of the same three views](camera-test.jpg)

It has more depth, but it still looks like a render, and the hallway turns muddy. The camera comes last, after the light and the surfaces.

## What the sources teach

**Grand Theft Auto VI.** Rockstar answered technical questions in writing, [published by Wccftech](https://wccftech.com/grand-theft-auto-vi-amd-fsr-4-xbox-series-s-ray-tracing/).

| Rockstar says | What we take from it |
|---|---|
| Light bounces by ray tracing on every console | Bounced light matters most. They pay for it with 30 pictures a second, drawn at 1440p on a PS5 and enlarged to 4K |
| Lamps and sun are calibrated to real physical values | Lamps in the home file get real lumens and colour temperature |
| One library of physically based materials covers everything | All surfaces follow the same rules |
| The picture goes through steps modelled on film cameras | Exposure, burnt-out highlights and glare belong together |

They said nothing about tricks on the processor, or about interiors. Articles that claim more are guessing.

We want 120 pictures a second in a browser, and browsers give no access to ray tracing hardware. So we calculate the bounced light beforehand. A home hardly changes, so we can afford far more rays than a game can.

**Realistic Minecraft.** The shapes stay plain boxes, so the realism comes from light and surfaces.

- The [LabPBR texture standard](https://shaderlabs.org/wiki/LabPBR_Material_Standard) stores much more than colour for every point: smoothness, reflectance, relief, depth, shade in small gaps, light passing through, and glow.
- [One path-traced pack](https://github.com/MahoganyTown/Minecraft-PTGI) lists bounced light, cleaning up its noise, glare and colour grading. Its author says few rays flicker, and more rays with four bounces are very clean.
- [A review of another pack](https://www.realtimerendering.com/blog/messing-about-with-seus-for-minecraft/) finds that detailed relief and shine textures make it much better.

**The user's kitchen.** Its light was calculated with every cabinet and pot in place, from three kinds of source: window, ceiling spots and strips under the cabinets. That is probably the main reason why it has more depth than our apartment.
