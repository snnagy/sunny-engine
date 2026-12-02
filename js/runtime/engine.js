// The game engine: fixed 60 Hz updates, rendering on every animation frame.
// It plays a *copy* of the project's scene, so stopping always returns to the
// state built in the editor. Shared by the editor (▶) and exported games.

import { Renderer2D, objectSize, orderedObjects } from './renderer2d.js';
import { PhysicsWorld, makeBody } from './physics.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { autoHitbox, worldShape, drawHitboxes } from './hitbox.js';
import { Interpreter, hitsPoint } from './interpreter.js';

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
    this.interpreter = new Interpreter(this);
    this.debugHitboxes = false;
    this.running = false;
    this.paused = false;
    this.time = 0;
    this.stepHooks = [];   // extra (dt) → void callbacks run before physics
    this.frame = this.frame.bind(this);
  }

  start(sceneId = this.project.settings.startScene) {
    const { width, height, pixelArt } = this.project.settings;
    this.renderer.init({ width, height, pixelArt });
    this.input.attach();
    this.input.onKey = (k) => {
      if (k === 'h') this.debugHitboxes = !this.debugHitboxes;
      if (!this.paused) this.interpreter.keyPressed(k);
    };
    this.input.onClick = (sx, sy) => {
      if (this.paused) return;
      const [x, y] = this.camera.screenToWorld(sx, sy);
      const hit = this.instanceAt(x, y);
      if (hit) this.interpreter.clicked(hit);
    };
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
      inst.hidden = !!inst.isTemplate; // templates only exist to be cloned
      inst.opacity = 1;
      this.byId.set(inst.id, inst);
    }
    const { width, height } = this.project.settings;
    this.camera = new Camera(width, height, this.scene.camera);
    this.camera.computeBounds(this.instances.filter((i) => !i.hidden), (i) => worldShape(i, autoHitbox(objectSize(this.project, i))).aabb);
    this.camera.snap(this.find);
    this.interpreter.threads = [];
    this.interpreter.sceneStarted();
  }

  find = (id) => this.byId.get(id) || null;

  // ---------- Instances (clones) ----------

  addInstance(inst, before = null) {
    const i = before ? this.instances.indexOf(before) : -1;
    if (i >= 0) this.instances.splice(i, 0, inst); else this.instances.push(inst);
    this.byId.set(inst.id, inst);
  }

  removeInstance(inst) {
    const i = this.instances.indexOf(inst);
    if (i >= 0) this.instances.splice(i, 1);
    this.byId.delete(inst.id);
    this.interpreter.killThreadsOf(inst);
  }

  restack(inst, toFront) {
    const i = this.instances.indexOf(inst);
    if (i < 0) return;
    this.instances.splice(i, 1);
    if (toFront) this.instances.push(inst); else this.instances.unshift(inst);
  }

  // Topmost visible instance under a world point.
  instanceAt(x, y) {
    const list = orderedObjects(this.scene);
    for (let i = list.length - 1; i >= 0; i--) {
      const inst = list[i].obj;
      if (!inst.hidden && hitsPoint(this.project, inst, x, y)) return inst;
    }
    return null;
  }

  mouseWorld() {
    return this.camera.screenToWorld(this.input.mouse.x, this.input.mouse.y);
  }

  // ---------- Loop ----------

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
    if (!this.paused) {
      this.interpreter.step(dt);
      this.animate(dt);
      for (const fn of this.stepHooks) fn(dt);
      this.physics.step(dt, this.instances);
      this.time += dt;
    }
    this.camera.update(dt, this.find);
    this.input.endStep();
  }

  // Play animations: switch costumes at the animation's speed.
  animate(dt) {
    for (const inst of this.instances) {
      const a = inst.anim;
      if (!a || a.done) continue;
      a.t += dt;
      const n = a.frames.length;
      let i = Math.floor(a.t * a.fps);
      if (i >= n) {
        a.cycles = Math.floor(i / n);
        if (a.loop) i %= n;
        else { i = n - 1; a.done = true; }
      }
      const c = inst.costumes.indexOf(a.frames[i]);
      if (c >= 0) inst.currentCostume = c;
    }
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
