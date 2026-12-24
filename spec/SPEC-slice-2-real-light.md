# Spec: A home that looks real (slice 2)

Status: **proposed 24 December 2026, not approved.** It builds on the [slice 1 spec](SPEC-slice-1-apartment.md). Commands, code style and rules stay the same unless this page says otherwise.

## Objective

Someone who walks through the apartment should think of a real home, by day and by lamplight. At checkpoint 5 the user said:

> "it doesn't look like a real home, it still looks like bland 3D render from early 2010s even a minecraft shader can do better"

The causes are in [why it looks flat](../docs/research/why-it-looks-flat.md). The main one is that the light is calculated for empty rooms.

## What you asked for

| Your words | What you can do at the end |
|---|---|
| "Add more lights" | Switch seven groups of lamps, each with its own colour and strength |
| "dark and night options" | Choose morning, late afternoon, dusk or night |
| "see how different light sources act together" | Mix any lamps with any time of day. Their light adds up as it does in reality |
| "add another room which is the same exact kitchen" | Walk from the hallway into your kitchen, with its 51 doors and drawers that open |
| "make the engine take the specs and agent build the specs" | Change a cabinet's width or front in the home file and see the kitchen change at once |
| "take heavy assets and handle it brilliantly" | Import a model with millions of triangles, without choosing any settings |
| "bathroom door add a gap at bottom" | Shut the door and see light come in under it |
| "close the curtains to block the direct light but dont make it blackout" | Close them. The sun patches go, the cloth glows, and the room stays softly lit |
| "it doesn't look like a real home" | Judge one finished corner first, before the rest is built |
| "hide the parts the will be hidden and parts that will be shown" | Open a drawer and see what is in it. While it is shut, its contents cost nothing |

## Decisions to approve

1. **One corner first.** The sofa corner gets everything in the next section, in late afternoon and at night. You judge it beside photos 1 and 4 and your kitchen. If you say no, we change the method before spending time on the other rooms.
2. **Light is calculated with the furniture in place.** This gives the biggest gain. The price comes in the slice where furniture moves: when someone moves a sofa, the light around it must be worked out again.
3. **Light is saved in layers, one for each source,** and added up while you walk: sky, sun, each lamp group, closed curtains and the gap under a door. Switching a lamp then costs nothing to calculate.
4. **Four times of day, not a slider.** Sunlight bounces differently for each position of the sun, and each position needs its own layer.
5. **Closed curtains and door gaps work the same way.** Both are openings that glow with the light behind them. The engine gets one general feature, not two special cases.
6. **Your kitchen is built from a spec, not copied.** The home file describes rows of cabinets: widths, drawers, fronts, handles and worktops. The engine builds them, and could build any other kitchen, wardrobe or bathroom cabinet the same way. The original is only the yardstick we compare with. Appliances and small things, such as the oven, taps and pots, come in as 3D models, as any agent would do it. Colours and textures are yours, and the light is new.
7. **Your kitchen stays out of the public repository.** Enfilade is public on GitHub. The kitchen gets its own private repository that only your two Macs hold. The public apartment stays without it, and engine tests use a small made-up kitchen.
8. **The engine decides what to prepare and what to do live.** The rule is in the [wider plan](proposal-films-and-detail.md). A freshly written spec opens at once, with rough light that gets finer while you look. Prepared files are only a store, and can always be deleted.
9. **Heavy models come in whole.** Today, import cuts larger models down for good, to 20,000 triangles unless the agent picks another number. Instead, it keeps the original and makes several versions: one to bump into, one for the light, and some for near and far.
10. **Hidden things are not drawn.** Contents of a shut drawer or cabinet are skipped until it opens a crack. So are rooms you cannot see through any open door, window or mirror. Your kitchen page already does the first part: it draws about 44,000 of its 289,000 triangles while shut. Everything you bump into stays a simple box or hull, as today.
11. **Phase 6 of slice 1 moves to the end of this slice.** The tour, iPhone test, public guide, your camera spots and the surprise home then test the version that matters, once.

## How it gets its real look

In this order. Each step is judged in the sofa corner before the next one.

1. **Light:** furniture takes part in the calculation. Sofas, shelves, tables and cabinets get their own finely saved light. Relief also shows in bounced light.
2. **Lamps:** real lumens and colour temperature. Lampshades let light through, and shadows are soft near a lampshade and sharper near a small bulb.
3. **The building:** skirting boards, door and window frames, handles, sockets, switches, ceiling lamps, and slightly rounded edges. The engine builds them from the home file, so every home gets them.
4. **Surfaces:** wear and smudges in the shine, uneven paint, tiles that differ a little, a second fine layer for looking closely, soft fuzz on cloth, and light through curtains and leaves.
5. **Camera:** it adapts to what you look at, as an eye does. Windows may burn out by day, lamps get a little glare, and night stays dark.

## The lamps

| Lamp | Room | Light |
|---|---|---|
| Floor lamp, already there | Living room | Very warm, through a shade |
| Lamp over the dining table | Living room | Warm, downwards |
| Screen on the bookshelf | Living room | Cold and weak |
| Ceiling lamp | Hallway | Warm white |
| Lamp at the mirror | Bathroom | Neutral |
| Ceiling spots | Kitchen | As in your kitchen |
| Strips under the cabinets | Kitchen | As in your kitchen |

Outside at night there is a dark sky and faint street light.

## The home file

```json
{
  "times": [{ "id": "late-afternoon", "sun": { "compass": 255, "height": 10.5 }, "sky": "sky/afternoon" }],
  "openings": [{ "id": "bathroom-door", "gap": 0.012 }],
  "lamps": [{ "id": "floor-lamp-bulb", "item": "floor-lamp", "lumens": 800, "kelvin": 2700, "switch": "reading" }],
  "curtains": [{ "window": "south-window", "items": ["curtain-a", "curtain-b"], "lets-through": 0.35 }]
}
```

A row of cabinets looks like this. It is an example, not your real kitchen:

```json
{
  "id": "sink-wall", "room": "kitchen",
  "make": {
    "kind": "cabinets", "wall": 2, "depth": 0.6, "height": 0.9,
    "front": { "style": "framed", "material": "oak" }, "handle": "black-bar", "top": "white-stone",
    "units": [
      { "id": "sink", "width": 0.9, "doors": 2, "holds": "steel-sink" },
      { "id": "plate-drawer", "width": 0.6, "drawers": [0.14, 0.28, 0.28], "inside": ["plates"] }
    ]
  }
}
```

Homes without these entries keep working.

## Controls

- **E, or a tap,** works on whatever you look at: door, curtain, lamp switch, cabinet or drawer.
- **A small panel** has the four times of day and all lamp groups. It works with keyboard, mouse and touch.

## What each module does in this slice

| Module | In this slice |
|---|---|
| `scene-contract` | Times, lamps, curtains, door gaps and trim, with errors that say how to fix them |
| `asset-pipeline` | Build cabinets from the spec. Import heavy models in several versions. Give large pieces their own place in the saved light |
| `home-builder` | What is inside what, and which rooms can be seen from where. Skirting boards, frames, sockets, rounded edges, gaps under doors |
| `rendering` | Light layers, lamps, curtains that let light through, surfaces, camera |
| `physics` | Curtains, cabinet doors and drawers that move and do not pass through you |
| `controls` | Use what you look at, and the panel |
| `runtime` | Decide what is prepared and what happens live. Follow changes in the spec while it is open. Load the light for the current time first and the rest afterwards |
| `agent-tools` | Pictures and checks for any time, lamps, curtains and doors. `enfilade explain`. Refuse program code in a home folder |

## Testing

As in slice 1: unit tests for calculations, browser tests for what you see, and each fault gets a test that fails first. New here:

- **Known answers:** a bare bulb in a plain test room must give the light level that physics predicts.
- **Adding up:** two lamps together must equal the sum of each one alone.
- **Darkness:** with everything off, a closed room must be dark.

## Success criteria

1. **It looks real.** You approve the sofa corner, and later all rooms, beside the photos. Your words are written down.
2. **It is your kitchen, from a spec.** Every visible measurement is within 1 mm of the original, and all 51 moving parts open as they did there. You compare the two side by side. The kitchen folder holds only data.
3. **Lamps are right.** Light from a bare bulb is within 5% of the physical value. Two lamps together are within 2% of their sum.
4. **Night is dark.** At night, with all lamps off and the door shut and without a gap, the bathroom gets less than 1% of its light with the lamp on.
5. **The gap shows.** With a 12 mm gap, light lies on the bathroom floor behind the shut door and fades with distance. Without a gap there is none.
6. **Curtains soften.** Closed, they leave no sharp sun patch, and the room keeps between 10% and 40% of its light.
7. **Fast.** The laptop limit stays: at least 118 pictures a second at 1080p and no wait over 25 ms. It now also holds with all lamps on, in the kitchen, and while you switch lamps or the time of day.
8. **Small enough.** The first visit downloads at most 25 MB before you can walk. Models, textures, sky and light take 13 MB today, without the kitchen.
9. **Hiding is invisible.** Pictures with hiding switched on and off are the same, in every room and with doors and drawers open and shut. With the kitchen shut, at most 60,000 of its triangles are drawn.
10. **No shortcuts.** With all prepared files deleted, the engine makes them again and the picture differs in at most 0.1% of pixels. A fresh agent describes a different kitchen, and the frozen engine builds it.
11. **Live.** After saving a changed spec, the new shape shows within 1 second and rough light within 5 seconds on the laptop. It then gets finer by itself. This is a target, not yet measured there.
12. **Heavy models.** A model of 5 million triangles imports without any settings. From 1 m away it looks the same as the original, and the speed limit still holds.
13. **Nothing breaks.** All tests of slice 1 still pass, and the engine still contains nothing about the apartment or the kitchen.

## Risks

| Risk | What we do |
|---|---|
| It still does not look real enough | The one-corner test finds out early, before most of the work |
| Too much saved light to download. A full layer takes almost 2 MB today, and there will be more than ten | Each layer only holds the rooms its source reaches. The current time loads first |
| The kitchen has about 289,000 triangles, and all of them count when everything is open | Measure with everything open before going on, and simplify the contents if needed |
| Live light starts blotchy and takes too long to settle | It is the second thing we build, right after the corner. If 5 seconds is out of reach, you hear the real number before we go on |
| Many lamps with shadows cost too much | Their shadows are saved, and only redrawn when a door or curtain moves |
| The calculation gets slow with furniture | The full version runs on the mini. The rough one is what you see live |

## Order

1. The sofa corner, by day and at night. You judge it.
2. A changed spec lights up live.
3. All rooms, with lamps, times of day, curtains and the door gap.
4. Your kitchen from a spec, heavy models and hidden parts.
5. Proof: speed, iPhone, public guide, your camera spots and the surprise home.

You approve each step before the next one starts.

## Boundaries

- **Ask first:** the list of downloads. We need a dusk sky and a night sky, and probably better textures and a few lamps and small items. You get the full list with sizes and licences, all free to use.
- **Changed:** slice 1 forbade copying anything from your kitchen. You asked for the kitchen itself, so its measurements, colours, textures and appliance models may now be used in your apartment. Its program code and its saved light may not.
- **Never:** put your kitchen, or pictures of it, on GitHub without your clear yes.

## Out of scope

- Moving furniture: its own slice.
- A free time-of-day slider, weather and moving clouds.
- Calculating bounced light live, as GTA VI does. Browsers give no access to the hardware for it.
- Millions of triangles, films and video export: their own slices, see the [wider plan](proposal-films-and-detail.md).
- Full quality on the iPhone: its own slice. This slice only has to run there steadily.
