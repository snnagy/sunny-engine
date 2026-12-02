# Sunny Engine

A 2D game engine that runs entirely in the browser. Make games with Scratch-style blocks, no code.

Live: https://snnagy.github.io/sunny-engine/

## Run locally

ES modules need a web server (opening the files directly won't work):

```
python -m http.server 8173
```

Then open http://localhost:8173.

## Status

Phases 1–6 done:
- Home page with games, trash, light/dark themes, French and English
- Editor: scenes, layers, scene view (move, resize, rotate, pan, zoom), image import,
  object panel (blocks, costumes, hitboxes, physics, camera), autosave, unlimited undo/redo
- Game engine: 60 Hz loop, SAT collisions, platform physics, keyboard/mouse/gamepad input, following camera
- Scratch-style blocks (Blockly, zelos look): events, motion, physics, looks, control, operators,
  variables (per object or for the whole game, savable in the browser), clones
- Hitboxes of any shape: rectangle, circle, capsule, polygon (concave ones are cut into convex
  pieces), automatic outline from the picture, per-costume hitboxes, mouse editing on the stage,
  Collisions blocks (named hitboxes, attack / hurt zones, "when I touch")
- Costume painter (Paper.js): vector and pixel modes, Scratch-like tools, layers, gradients,
  the Negative tool (a shape that cuts holes in its group, non-destructive until applied),
  onion skin, PNG export, animated GIF import, animations with speed and loop + blocks

See [PLAN.md](PLAN.md) for the roadmap.
