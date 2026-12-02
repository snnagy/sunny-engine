// The game engine: fixed 60 Hz updates, rendering on every animation frame.
// It plays a *copy* of the project's scene, so stopping always returns to the
// state built in the editor. Shared by the editor (▶) and exported games.

import { Renderer2D, objectSize } from './renderer2d.js';
import { PhysicsWorld, makeBody } from './physics.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { autoHitbox, worldShape, drawHitboxes } from './hitbox.js';

export const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

export class Engine {
  constructor({ project, canvas, getImage }) {
    this.project = project;
    this.canvas = canvas;
    this.getImage = getImage;
    this.renderer = new Renderer2D(canvas);
    this.input = new Input(canvas);
    this.physics = new PhysicsWorld({ sizeOf: (inst) => objectSize(project, inst) });
    this.debugHitboxes = false;
    this.running = false;
    this.time = 0;
    this.stepHooks = [];   // (dt) → run before physics each step (the block interpreter plugs in here)
    this.frame = this.frame.bind(this);
  }

  start(sceneId = this.project.settings.startScene) {
    const { width, height, pixelArt } = this.project.settings;
    this.renderer.init({ width, height, pixelArt });
    this.input.attach();
    this.input.onKey = (k) => { if (k === 'h') this.debugHitboxes = !this.debugHitboxes; };
    this.loadScene(sceneId);
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.raf = requestAnimationFrame(this.frame);
  }

  stop() {
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.input.detach();
  }

  loadScene(id) {
    const src = this.project.scenes.find((s) => s.id === id) ?? this.project.scenes[0];
    this.scene = structuredClone(src);
    this.instances = this.scene.objects;
    this.byId = new Map();
    for (const inst of this.instances) {
      inst.body = makeBody();
      inst.hidden = false;
      this.byId.set(inst.id, inst);
    }
    const { width, height } = this.project.settings;
    this.camera = new Camera(width, height, this.scene.camera);
    this.camera.computeBounds(this.instances, (i) => worldShape(i, autoHitbox(objectSize(this.project, i))).aabb);
    this.camera.snap(this.find);
  }

  find = (id) => this.byId.get(id) || null;

  frame(now) {
    if (!this.running) return;
    const dt = Math.min(0.25, (now - this.last) / 1000);
    this.last = now;
    this.acc += dt;
    this.input.pollGamepads();
    let steps = 0;
    while (this.acc >= STEP && steps < MAX_STEPS_PER_FRAME) {
      this.update(STEP);
      this.acc -= STEP;
      steps++;
    }
    if (steps === MAX_STEPS_PER_FRAME) this.acc = 0; // too slow: drop time rather than spiral
    this.render();
    this.raf = requestAnimationFrame(this.frame);
  }

  update(dt) {
    for (const fn of this.stepHooks) fn(dt);
    this.physics.step(dt, this.instances);
    this.camera.update(dt, this.find);
    this.input.endStep();
    this.time += dt;
  }

  render() {
    const view = this.camera.view();
    this.renderer.drawScene(this.project, this.scene, this.getImage, view);
    if (this.debugHitboxes) {
      const ctx = this.renderer.ctx;
      for (const inst of this.instances) {
        if (inst.hidden) continue;
        drawHitboxes(ctx, inst, objectSize(this.project, inst), 1 / (view.zoom || 1));
      }
    }
  }
}
