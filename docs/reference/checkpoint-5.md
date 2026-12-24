# Checkpoint 5: does it look like a real home?

Prepared 24 December 2026. The verdict is the user's.

![Our rooms beside four of the comparison photos](checkpoint-5.jpg)

The small pictures are [photos 7, 8, 4 and 6](comparison-photos.md). Beside each one is our own hallway mirror, bathroom, sofa corner and bookshelves. Below them are the living room, the glass table and the bathroom basin. All of ours were taken with the engine as it is, without retouching.

## What to look at

- The floor: the windows lie on it below the real ones. Is the shine right, or too strong or too weak?
- The large mirror in the hallway: walk past it. Does it show the room where you expect it?
- The glass table and the shower screen: are they clear enough, and do they still look like glass?
- Under and between the furniture: does everything stand firmly on the floor now? Is any gap too dark?
- Stop walking and watch the edges. They should settle at once, without a jump.

To see the home without the soft shading, add `?contact=off` to the address.

## What is new

- **Reflections.** Each room is photographed once from a clear spot while the page loads. Every shiny surface then reflects its own room. Nothing extra is downloaded.
- **Metal and glass.** Taps, frames and door handles are metal. Glass is clear and shines more from the side.
- **Soft shading** in the gaps under and between things.
- **Sharp when still.** After you stop, 15 slightly shifted pictures are averaged. Then nothing is drawn until something changes, which saves battery.
- **Curtains** had a hard dark line on some folds. It was already there at checkpoint 4, and it is gone.

## Known limits

- The mirror does not show you, and it does not show doors that you open. The rooms are photographed with their doors closed. A true mirror is planned for slice 2.
- Things in the mirror that could not be seen from the spot where the room was photographed are blurred. Edges in it are slightly jagged.
- An open door still reflects the room it closed off.
- While you walk, edges are only as smooth as before. They become sharp when you stop.
- A thin blue line shows beside the closed front door. It is daylight through a 4 mm gap, because our doors have no frame that stops it. It was already there at checkpoint 4.
- A bright strip lies on the bathroom floor by the east wall. It is sunlight that comes in line through the open doors, and it was already there at checkpoint 4.
- The sunlit tablecloth still shines like wet cloth, as the original model does.

## Measured

- 120 pictures a second on the laptop at 3840 x 2160, which is more than its own screen has. One of four walks fell to 115. The longest wait was 18.6 ms, and the limit is 25 ms, see [speed](../research/speed.md).
- With the large mirror filling the view, a picture takes about 13.5 ms at that size, so walking right up to it is probably slower than 120. Task 22 measures it.
- Sharp 0.13 to 0.25 seconds after stopping. The limit is 0.3 seconds.
- The page is ready 2.2 to 3 seconds after opening it on the laptop.
- Every engine test passes with the apartment taken away.
- The iPhone is not measured yet. That is task 23, and it needs your yes to share over Tailscale.
