# Enfilade V1 intent: agent-first interiors engine

Confirmed 23 December 2026, with the name, the Pascal comparison and the 120 fps target added the same day. Widened on 24 December 2026 with the main rule, films and huge detail, and [approved by the user](../../spec/proposal-films-and-detail.md). Changes to this file need a new confirmation.

- **Outcome:** an agent-first 3D engine. From a brief or floor plan, a developer's own coding agent builds a realistic, furnished home that people can walk through in the browser.
- **Main rule:** the agent writes a spec, the engine does the rest. Agents only write data. The engine knows kinds of things, never one particular home, and decides by itself what to prepare and what to do live.
- **User:** developers building interior applications with Claude Code, Codex, Cursor or similar.
- **Exceptional interiors:** true-to-scale rooms, daylight and lamps that bounce naturally, convincing materials, glass and mirrors, and assets light enough for a phone.
- **Exceptional navigation:** walk, tap a spot to go there, or jump between rooms and a whole-home overview. Visitors never pass through a wall, snag in a doorway or lose their bearings.
- **Strong physics:** furniture sits, collides and fits properly, doors work, and pieces can be moved around.
- **Films and showcases:** an agent describes camera moves and actions in a short file. It becomes a product commercial, a walkthrough, a tutorial or an interactive demo, and one command saves it as video.
- **Huge detail:** heavy models come in without settings. The engine draws only what can be seen, as finely as the screen can show.
- **Success:** 10 interior briefs, each built by the same agent three times: with this engine, with plain three.js and with Pascal Editor. Nobody edits the code by hand. In a blind test on laptop and phone, this engine wins at least 8 of 10 against plain three.js and at least 6 of 10 against Pascal. In all 10, every room is reachable, nothing floats or overlaps, and the scene holds 120 fps at 1080p on an M1 Pro. The phone target is 120 fps on an iPhone 17, wherever the browser allows it.

## How we work

- Spec first, then small increments. No engine code before the module map, spec and plan are approved.
- Every increment has unit, integration and end-to-end tests. It ends with a small walkable room or home, built by a fresh agent from the public docs.
- Check the 5-hour usage limit before each increment and start only if there is room. If the limit gets close, commit working code, pause, and continue after the reset.
- Between increments, wait until the result has been tried and approved.

## Assumptions, confirmed with the intent

- Browser first, on computers and phones. One early ThreeRT test on the Mac.
- three.js r188, pinned to the exact version, with no fork.
- Controls are keyboard and mouse, trackpad, and touch.
- Furniture comes from the developer's own 3D files, plus a small starter set with free licences.

## Out of scope for V1 (deferred)

| Idea | Why it waits |
|---|---|
| Ecommerce shop pages | Product films are in V1. Prices, baskets and variants come second |
| Game rules, enemies, talking characters | Enfilade makes places and films, not games |
| Live collaboration and hackathons | Add-on that needs a stable scene format first |
| Video and audio calls | Add-on that plugs in an existing calling service |
| iPhone LiDAR capture | Needs a separate iPhone app |
| 3D reconstruction | Separate pipeline |
| Native apps and ray tracing | ThreeRT's targets still lack sound, gamepad or saves in places |
| Hosted app with a built-in agent | Developers use their own agent for now |
| Visual editor, gamepad, generated 3D models | Not needed to pass the V1 test |
