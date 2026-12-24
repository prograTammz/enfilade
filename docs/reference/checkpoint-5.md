# Checkpoint 5: does it look like a real home?

Prepared 24 December 2026. The verdict is the user's.

**First look, 24 December 2026:** not approved. "the mirror reflection is way off", "there are some traces of light left on the bathroom when the door of living room is closed, also some lights are crepping from the floor". This page describes the version after that.

**Second look, 24 December 2026:** not approved. "it doesn't look like a real home, it still looks like bland 3D render from early 2010s even a minecraft shader can do better". The three faults did not come up again. The causes are in [why it looks flat](../research/why-it-looks-flat.md), and the answer is the [slice 2 spec](../../spec/SPEC-slice-2-real-light.md).

![Our rooms beside four of the comparison photos](checkpoint-5.jpg)

The small pictures are [photos 7, 8, 4 and 6](comparison-photos.md). Beside each one is our own hallway mirror with the doors open, bathroom with its door closed, sofa corner and bookshelves. Below them are the living room, the glass table and the bathroom basin. All of ours were taken with the engine as it is, without retouching.

## What to look at

- The floor: the windows lie on it below the real ones. Is the shine right, or too strong or too weak?
- The large mirror in the hallway: walk past it, open a door and look again. Does it show what a real mirror would?
- Close the living room door and go into the bathroom. Is any trace of the sun left, on the walls, the floor or under a door?
- The glass table and the shower screen: are they clear enough, and do they still look like glass?
- Under and between the furniture: does everything stand firmly on the floor now? Is any gap too dark?
- Stop walking and watch the edges. They should settle at once, without a jump.

To see the home without the soft shading, add `?contact=off` to the address.

## Changed after your first look

- **True mirrors.** The room is drawn a second time as the mirror sees it, with doors, sunlight and all. The engine finds mirrors by itself: any large, flat, smooth piece of metal.
- **Light follows the doors.** It used to be calculated once, with every door open, so a closed door left traces of sun behind it. Now each room knows how much daylight reaches it through the doors on the way.
- **Doors close tightly.** They have a stop behind them and reach the floor. The blue line beside the front door is gone.
- **No stutter at mirrors, doors and plants.** Everything the graphics chip needs is now built while the page loads. Before, some of it was built in the middle of the walk.
- **No line below the ceiling.** With a sun as low as ours, a dotted line of sunlight leaked in where a wall meets the ceiling.

## What is new

- **Reflections.** Each room is photographed once from a clear spot while the page loads. Every shiny surface except mirrors then reflects its own room. Nothing extra is downloaded.
- **Metal and glass.** Taps, frames and door handles are metal. Glass is clear and shines more from the side.
- **Soft shading** in the gaps under and between things.
- **Sharp when still.** After you stop, 15 slightly shifted pictures are averaged. Then nothing is drawn until something changes, which saves battery.
- **Curtains** had a hard dark line on some folds. It was already there at checkpoint 4, and it is gone.

## Known limits

- The mirror does not show you, and a mirror seen in another mirror is only roughly right.
- The soft shading in gaps is missing in the picture in the mirror.
- With the doors open, the hallway walls have faint patches. They come from calculating the light with too few rays for such a dark corner, and they were already there at checkpoint 4.
- Shiny floors, glass and taps still reflect the room as it was photographed, with its doors closed.
- A room without windows does not go dark when you close its door. It keeps the same amount of light, but soft and even, as if from a lamp that you cannot see. Real lamps come in slice 2.
- While you walk, edges are only as smooth as before. They become sharp when you stop.
- The sunlit tablecloth still shines like wet cloth, as the original model does.

## Measured

- 120 pictures a second on the laptop at 3840 x 2160, which is more than its own screen has. The longest wait was 12.9 ms, and the limit is 25 ms. At your first look it was 18.6 ms, see [speed](../research/speed.md).
- Right in front of the large mirror a picture takes 8.3 ms, which is just what 120 a second needs. It was 13.5 ms.
- Sharp 0.13 to 0.15 seconds after stopping. The limit is 0.3 seconds.
- The page is ready 2.2 to 2.4 seconds after opening it on the laptop.
- The saved light grew from 1.9 to 3.4 MB, because it now holds the light for open and for shut doors.
- Every engine test passes with the apartment taken away.
- The iPhone is not measured yet. That is task 23, and it needs your yes to share over Tailscale.
