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

Phases 1–3 done: home page, editor with scenes, layers and a scene view (move, resize, rotate, pan, zoom),
image import, object panel (costumes, hitboxes, physics, camera), game engine (60 Hz loop, SAT collisions,
platform physics, keyboard/mouse/gamepad input, following camera), autosave, unlimited undo/redo, trash. See [PLAN.md](PLAN.md).
