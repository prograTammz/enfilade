# Proposal: specs in, homes and films out

Status: **proposed 24 December 2026, not approved.** It widens the [intent](../docs/intent/v1-interiors.md) and the [capability map](capability-map.md). Both stay as they are until you say yes. Each new slice still gets its own spec and plan.

## What you asked for

> "the engine should be able to handle millions if not billions in smart way"
>
> "it should be very quick and simple for agent to construct a scene with a spec/schema file, same for movements to make scenes like product photography/commercial, game scenes, tutorials, showcases, walk through and interactive demos for interiors, etc. and it should have an easy video export"

Films were left for after V1 when we agreed on the intent. This moves them into V1. The success bar for interiors stays the same.

## The main rule: the agent writes a spec, the engine does the rest

> "make the engine take the specs and agent build the specs, agent shouldn't cheat its way like how other agent built the kitchen"

The kitchen page is 774 lines of program code that can only make that one kitchen. Enfilade must never work like that.

1. **An agent only writes data:** the home file, the film file, and 3D models with their sources. No program code and no light made elsewhere. `enfilade check` refuses anything else in a home folder.
2. **The engine knows kinds of things, never one particular thing.** It can build cabinets, lamps and curtains. It does not know your kitchen.
3. **Everything the engine prepares can be thrown away.** Delete it, and the engine makes it again from the spec, with the same picture.
4. **The proof is a different home.** After each slice, a fresh agent describes something new and the engine stays frozen.

### What is prepared and what happens live

The engine decides this by itself, from the spec. For each thing it asks: can this change while someone is looking?

| In the spec | Can it change? | Prepared once | Done live |
|---|---|---|---|
| Walls, fixed furniture | No | Shapes, light, versions with more and less detail | Drawing |
| Lamps, doors, curtains, time of day | Between known states | The light of each source | Mixing the light, moving shadows |
| Cabinet doors and drawers | Along a known path | Their contents | Movement, and showing the contents |
| Camera, reflections, films | Freely | Nothing | Everything |
| Furniture you can move, in a later slice | Freely | Its own shape and shading | Its shadow and the light around it |

The agent only says what opens, switches or moves. `enfilade explain homes/x` prints what the engine decided for each thing, and why.

### A new spec works at once

Preparing is never required before looking. Open a spec that was just written: the shapes are there at once, rough light follows within seconds, and it gets finer while you look. Publishing means letting it finish and saving the result. After a change, only what depends on it is done again.

We measured whether this is realistic. On the Mac mini, rough light rays for the whole apartment take 0.3 seconds. Before that, working out the bounces takes 6 to 10 seconds for each layer, in one go. That part has to run in small steps, and the first blotchy result needs smoothing.

## How an agent would work

Two small files and a few commands. The agent names things and never has to calculate a camera position.

**The home file** says what is there. It exists already. New are ready-made sets: a photo studio with a curved backdrop and softboxes is one line.

**The film file** says what happens:

```json
{
  "film": 1,
  "title": "Evening in the kitchen",
  "time": "dusk",
  "shots": [
    { "id": "arrive", "seconds": 5, "camera": { "move": "walk", "from": "hallway", "to": "kitchen" } },
    { "id": "oven", "seconds": 6, "camera": { "move": "orbit", "around": "oven", "degrees": 60, "lens": 50 } },
    {
      "id": "drawer", "seconds": 5,
      "camera": { "move": "push-in", "on": "plate-drawer" },
      "actions": [{ "at": 1, "open": "plate-drawer" }, { "at": 3, "switch": "cabinet-strips", "to": "on" }],
      "caption": "Everything has its place"
    }
  ]
}
```

| Command | What it does |
|---|---|
| `enfilade schema` | Prints the exact format of both files, so an agent can write them without guessing |
| `enfilade check homes/x` | Also checks films: the camera never goes through a wall, the subject is in the picture and nothing blocks it. Every error says how to fix it |
| `enfilade explain homes/x` | Says what is prepared, what happens live, and why |
| `enfilade shot homes/x --film evening` | One picture per shot on a single sheet, so an agent can judge its film without watching it |
| `enfilade film homes/x evening --out evening.mp4` | Writes the video |

## One file, many uses

The same shots can play as a video, or live on a page. Live, a shot can wait for the visitor.

| You want | How it is made |
|---|---|
| Product photo or commercial | Studio set, `orbit` and `push-in`, a chosen lens and focus |
| Showcase or walkthrough | `walk` from room to room, with lamps and doors as actions |
| Tutorial | Each step has a caption and `"until": "opened:plate-drawer"` |
| Interactive demo | The visitor walks freely, and films start when something is touched |
| Game scene | A place to walk around in, with cut scenes. No scores, enemies or game rules |

## Video

- **Not recorded live.** Each picture of the video gets as much time as it needs, so a slow computer gives the same film.
- **Better than live.** Every picture is averaged from many slightly shifted ones, as when you stand still today. That gives clean edges, and also soft motion and a focus like that of a real camera.
- **Easy.** One command for agents, one button on the page. MP4 at up to 4K and 60 pictures a second, wide, square or upright for phones.
- **Repeatable.** The same files give the same film.

## Huge detail

The reasoning and sources are in [how to show millions of triangles](../docs/research/huge-detail.md).

1. **The engine draws what lands on a pixel.** Near things are fine, far things coarse, and hidden things are skipped.
2. **Import does the work.** It makes the simple shape for bumping, the medium one for light, the fine one for looks, and relief pictures. It also finds out which parts only show when something opens. The agent only runs `enfilade import`, without choosing any numbers. The versions already come in slice 2, the patches in slice 4.
3. **Billions, if things repeat.** A billion different triangles would be a download of about 14 GB, so no web page can do that. Millions of different ones can arrive bit by bit.
4. **The first task is a test.** It shows whether an existing library works together with our saved light, or whether we build a smaller version ourselves.

## New order

| Slice | What you can try at the end | Changed? |
|---|---|---|
| 1. The apartment, rough | Built. Its proof moves to the end of slice 2 | |
| 2. Real light | A home that looks real, lamps, night, your kitchen built from a spec, curtains, door gap. New specs light up live, heavy models can be imported, and hidden parts are skipped | Wider, see its [spec](SPEC-slice-2-real-light.md) |
| 3. Films and showcases | A product commercial, a walkthrough and a tutorial, each written by an agent and saved as video | **New** |
| 4. Huge detail | Detail that arrives bit by bit. A home with very detailed models and a hall with a thousand chairs, both at full speed | **New** |
| 5. Things that move | Move the sofa and chairs, and light follows | Was 3 |
| 6. Getting around | Tap to go, room jumps, whole-home overview | Was 4 |
| 7. Phone quality | Full quality on an iPhone 17 | Was 5 |
| 8. From a brief | Homes and films made by fresh agents from one paragraph, then the blind test | Was 6, wider |

Films come before huge detail because they make the engine easy for agents to use, and every later slice can then show itself in a film.

## New module

| Module | Responsibility | Depends on |
|---|---|---|
| `direction` | Reads film files, plans camera paths, runs actions on time, waits for the visitor | `scene-contract`, `navigation`, `physics` |

Video writing goes into `agent-tools`, detail and hiding into `asset-pipeline` and `rendering`.

## Success criteria to add

1. **Films from one paragraph.** Fresh agents, who only see the public guide, each make a product commercial, a walkthrough and a tutorial. All three pass `enfilade check` without anyone touching the code, and you judge the videos.
2. **Short files.** A furnished room takes at most 40 lines, and a film of 20 seconds at most 30.
3. **Quick answers.** `check` answers within 2 seconds. The first rough picture comes within 15 seconds of saving a file.
4. **Same film twice.** Two exports on the same Mac are the same picture for picture, within the limit we already use.
5. **Huge detail.** A scene with 1 billion placed triangles and one with 5 million different ones both keep 118 pictures a second at 1080p on the laptop. Hiding and coarser detail are not visible in a comparison.

These numbers are my proposal. We have not measured any of them yet.

## Needs your yes later

- **Mediabunny,** a free library that writes MP4 files, at the start of slice 3.
- **three-virtual-geometry,** a free library for huge detail, for the test at the start of slice 4.

## Out of scope

- Characters that walk and talk, and game rules.
- Music and voices in the video. Captions come first.
- A visual film editor. Agents write the file, and you watch the result.
