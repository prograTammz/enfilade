# How to show millions of triangles, or billions

24 December 2026. The user asked for an engine that handles "millions if not billions in smart way", with simple shapes for physics and detailed ones for looks, and that knows what the camera can see.

## The main point

A screen at 1080p has 2 million pixels, and 8 million at 4K. More visible triangles than pixels cannot be seen. So the size of the scene does not matter, as long as the engine only draws what lands on a pixel.

It does matter for the download. Epic says its own format needs [about 14 bytes per triangle](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-technical-details).

| Different triangles | Size at 14 bytes each |
|---|---|
| 1.7 million | 25 MB, our whole budget for a first visit |
| 100 million | 1.4 GB |
| 1 billion | 14 GB |

So billions are possible on a web page only when things repeat: a thousand chairs share one chair. Millions of different triangles are possible if they arrive bit by bit, nearest first.

## Four ways to be smart

| Way | What it does | Where we stand |
|---|---|---|
| **Several versions of each thing** | A simple shape to bump into, a medium one for calculating light, a detailed one to look at | Bumping already uses boxes and hulls. Light uses the building only |
| **Detail in pictures** | Fine relief from a very detailed model is stored in a texture on a simpler one | Textures have relief. Import does not make it from a detailed model yet |
| **Skip what is hidden** | Contents of shut drawers, rooms behind walls, things behind other things or outside the picture | Only things outside the picture are skipped |
| **Detail by size on screen** | Each thing is cut into small patches. Near patches are fine, far ones coarse | Nothing yet. Import cuts larger models down for good, to 20,000 triangles unless told otherwise |

Unreal works like this too: its detailed models are only for looks, while [physics and light baking use a simpler copy](https://dev.epicgames.com/documentation/en-us/unreal-engine/nanite-technical-details). This is common practice in games. We found nothing from Rockstar about how GTA VI does it.

## What each triangle can be

An imported model can be sorted by looking at it from every place a person can stand, once with everything shut and once with each part open:

- **Always worth drawing:** seen while everything is shut.
- **Only when a part is open:** the plates in a cabinet belong to its door.
- **Never seen:** the back of a cabinet against the wall. It can be deleted.

An agent then never has to label anything by hand. Mirrors and shadows need care, because they show things the camera does not see.

## Ready-made code

| | [three-virtual-geometry](https://unpkg.com/three-virtual-geometry@0.1.3/README.md) | [nanite-webgpu](https://github.com/Scthe/nanite-webgpu) |
|---|---|---|
| What it is | A package for three.js on WebGPU, MIT licence | A demonstration, MIT licence |
| Claims, measured by its author | 5.7 billion placed triangles at 160 to 230 pictures a second, at 1080p on an M4 Pro | Scenes of over a billion placed triangles |
| Trouble for us | Version 0.1.3 by one person. One set of texture coordinates, while our saved light needs a second one. Only for things that do not bend | No shadows and no loading bit by bit. Its author says it is not meant for production |

Neither can simply be switched on. A short test must show whether the first one can live with saved light, or whether we build a smaller version ourselves for interiors.

## Writing video in the browser

On the laptop, Chromium 161, Chrome 159 and WebKit 27.2 all answer that they can write H.264 at 4K and 60 pictures a second. We have only asked them, not written a file yet. An MP4 file also needs a container, and [Mediabunny](https://www.npmjs.com/package/mediabunny) (MPL-2.0) is the usual library for that.
