# Checkpoint A: the living room corner, by day and at night

Prepared 25 December 2026. The verdict is the user's.

![Two real photos, checkpoint 5, and the same corner now](checkpoint-a.jpg)

What each step added, from the same spot, up to the evening before:

![Seven pictures from checkpoint 5 to now](checkpoint-a-steps.jpg)

## What to look at

- Stand in the living room and switch the floor lamp and the time of day with the Lights button. Does the night feel like a real evening?
- Go close to the sunlit wall, the floor and the sofa. Do they look used, or still too clean?
- Look at the curtains with the sun behind them, then walk up to one and press E, or tap it. The sun patch should go, and the room should stay bright enough to read in.
- At night, switch off the bathroom lamp, shut the door and look at the floor: a line of light, and a faint glow on the tiles.
- Open and close the doors and tap the switches on the walls.
- Look from the window back into the room. The brightness should change like in your own eyes.
- Compare with the two photos: what is the first thing that gives our picture away?

## My own view

- At night it is a clear step. There was no night before.
- By day the step from checkpoint 5 is real but smaller than I had hoped. Windows have frames, sunlight has soft edges, the throw lies like cloth, and colours are stronger. From across the room it is still a tidy render.
- The photos have three things we do not: many small objects, stronger dark parts, and surfaces that differ from one another. The next steps of the plan go there: finer detail, lamps with real shadows, and moonlight.
- Beside three.js the clearest win is soft sunlight and cloth. The clearest loss is the pale throw in full sun, and leaf shadows at night.

## Known limits

- At night with the lamp off, the living room is black. Moonlight and light from the street come in task 2.23.
- The bookshelves and the hallway table stand 4 mm inside the skirting board.
- Leaves and thin things throw only a soft stain at night, no clear shadow.
- The dark halo around sockets and switches is too strong when you stand close.
- A shut curtain is treated as one bright sheet, so light in the room does not follow each fold.
- The edge of the hallway spots on the wall is a little ragged.
- The creases in the tablecloth belong to the model we imported.
- The iPhone has not been measured with this version.

## Measured

- **Before the curtains and the door gap:** by day, 120 pictures a second at 1080p in three runs, and no wait over 25 ms. At night two of four runs stopped once for about 78 ms, which is over the limit, see [speed](../research/speed.md).
- **With them:** not measured yet. That needs the laptop unlocked and quiet.
- With the curtains shut, a test room keeps 28% of its light, and no edge of sunlight is left on the floor.
- Beside three.js and Babylon.js: [the comparison](../research/comparison.md).
