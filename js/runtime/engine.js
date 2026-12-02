// The game engine: fixed 60 Hz updates, rendering on every animation frame.
// It plays a *copy* of the project's scenes, so stopping always returns to the
// state built in the editor. Shared by the editor (▶), the player and exported games.

import { Renderer2D, objectSize, orderedObjects } from './renderer2d.js';
import { PhysicsWorld, makeBody } from './physics.js';
import { Input } from './input.js';
import { Camera } from './camera.js';
import { autoHitbox, worldShape, drawHitboxes } from './hitbox.js';
import { Interpreter, hitsPoint } from './interpreter.js';
import { tilesetOf } from './tilemap.js';
import { drawDialog } from './ui.js';
import { AudioPlayer } from './audio.js';

export const STEP = 1 / 60;
const MAX_STEPS_PER_FRAME = 5;

export class Engine {
  // loadSound(assetId) → Promise<ArrayBuffer|null>; texts(key) → a translated word (OK button…)
  constructor({ project, canvas, getImage, loadSound = async () => null, texts = (k) => k }) {
    this.project = project;
    this.canvas = canvas;
    this.getImage = getImage;
    this.texts = texts;
    this.renderer = new Renderer2D(canvas);
    this.input = new Input(canvas);
    this.physics = new PhysicsWorld({ sizeOf: (inst) => objectSize(project, inst) });
    this.audio = new AudioPlayer(loadSound);
    this.interpreter = new Interpreter(this);
    this.debugHitboxes = false;
    this.running = false;
    this.paused = false;   // the "pause" block: the world freezes, interface objects keep working
    this.stopped = false;  // "stop all"
    this.dialog = null;
    this.askBox = null;
    this.time = 0;
    this.scenesStarted = 0;
    this.stepHooks = [];
    this.frame = this.frame.bind(this);
  }

  start(sceneId = this.project.settings.startScene) {
    const { width, height, pixelArt } = this.project.settings;
    this.renderer.init({ width, height, pixelArt });
    this.input.attach();
    this.input.onKey = (k) => {
      if (k === 'h' && !this.askBox) this.debugHitboxes = !this.debugHitboxes;
      if (this.dialog && (k === 'space' || k === 'enter' || k === 'z' || k === 'x')) { this.nextDialog(); return; }
      if (!this.stopped && !this.dialog && !this.askBox) this.interpreter.keyPressed(k, this.paused);
    };
    this.input.onClick = (sx, sy) => {
      this.audio.context(); // browsers only allow sound after a click or a key
      if (this.dialog) { this.nextDialog(); return; }
      if (this.stopped || this.askBox) return;
      const hit = this.instanceAt(sx, sy, { screen: true });
      if (hit && (!this.paused || hit.fixed)) this.interpreter.clicked(hit);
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
    this.audio.close();
    this.closeAsk(null);
  }

  loadScene(id) {
    const src = this.project.scenes.find((s) => s.id === id) ?? this.project.scenes[0];
    this.scene = structuredClone(src);
    this.scene.tilemaps ||= [];
    this.instances = this.scene.objects;
    this.byId = new Map();
    for (const inst of this.instances) {
      inst.body = makeBody();
      inst.hidden = !!inst.isTemplate; // templates only exist to be cloned
      inst.opacity = 1;
      inst.anim = null;
      this.byId.set(inst.id, inst);
    }
    // Tilemaps take part in collisions and can be named in blocks ("touching Level?").
    this.tilemaps = this.scene.tilemaps.map((tm) => {
      const ts = tilesetOf(this.project, tm);
      return { tm, ts, pseudo: { id: tm.id, name: tm.name, isTilemap: true, tm, ts, physics: { type: 'static' }, body: makeBody(), transform: { x: 0, y: 0 } } };
    });
    this.physics.tilemaps = this.tilemaps;
    const { width, height } = this.project.settings;
    this.camera = new Camera(width, height, this.scene.camera);
    const boxes = this.instances.filter((i) => !i.hidden && !i.fixed).map((i) => worldShape(i, autoHitbox(objectSize(this.project, i))).aabb);
    for (const { tm, ts } of this.tilemaps) {
      const S = ts?.tileSize || 32;
      for (const k of Object.keys(tm.cells)) { const [c, r] = k.split(',').map(Number); boxes.push({ x0: c * S, y0: r * S, x1: (c + 1) * S, y1: (r + 1) * S }); }
    }
    this.camera.computeBounds(boxes, (b) => b);
    this.camera.snap(this.find);
    this.paused = false;
    this.dialog = null;
    this.closeAsk(null);
    this.interpreter.threads = [];
    this.interpreter.touchState = new Map();
    this.interpreter.sceneStarted(this.scenesStarted === 0);
    this.scenesStarted++;
  }

  // Asked by a block; the change happens between two steps.
  gotoScene(id) { this.pendingScene = id; }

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

  // Topmost visible instance under a point. With { screen: true } the point is in screen
  // pixels: interface objects are checked first, then the world under the camera.
  instanceAt(x, y, { screen = false } = {}) {
    const list = orderedObjects(this.scene);
    if (screen) {
      for (let i = list.length - 1; i >= 0; i--) {
        const inst = list[i].obj;
        if (inst.fixed && !inst.hidden && hitsPoint(this.project, inst, x, y)) return inst;
      }
      [x, y] = this.camera.screenToWorld(x, y);
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const inst = list[i].obj;
      if (!inst.fixed && !inst.hidden && hitsPoint(this.project, inst, x, y)) return inst;
    }
    return null;
  }

  mouseWorld() {
    return this.camera.screenToWorld(this.input.mouse.x, this.input.mouse.y);
  }

  getVarFor = (name, inst) => this.interpreter.getVar(inst, name);

  // ---------- Dialog box & questions ----------

  showDialog(text) {
    return new Promise((resolve) => { this.dialog = { text: String(text), start: this.time, resolve }; });
  }

  nextDialog() {
    const d = this.dialog;
    if (!d) return;
    const full = (this.time - d.start) * 45 >= d.text.length;
    if (!full) { d.start = -1e9; return; } // first press: show the whole text
    this.dialog = null;
    d.resolve();
  }

  // A text box over the game, for "ask and wait".
  ask(question) {
    return new Promise((resolve) => {
      const host = this.canvas.parentElement || document.body;
      const box = document.createElement('form');
      box.className = 'game-ask';
      const label = document.createElement('label');
      label.textContent = question;
      const input = document.createElement('input');
      input.className = 'input';
      input.autocomplete = 'off';
      const ok = document.createElement('button');
      ok.className = 'btn btn-accent';
      ok.textContent = this.texts('ok');
      label.append(input);
      box.append(label, ok);
      host.append(box);
      box.addEventListener('submit', (e) => { e.preventDefault(); this.closeAsk(input.value); });
      input.addEventListener('keydown', (e) => e.stopPropagation());
      this.askBox = { box, resolve };
      setTimeout(() => input.focus(), 0);
    });
  }

  closeAsk(answer) {
    if (!this.askBox) return;
    const { box, resolve } = this.askBox;
    this.askBox = null;
    box.remove();
    resolve(answer ?? '');
    this.canvas.focus?.({ preventScroll: true });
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
    if (this.pendingScene) { const id = this.pendingScene; this.pendingScene = null; this.loadScene(id); }
    this.time += dt;
    if (!this.stopped) {
      const frozen = this.paused || !!this.dialog || !!this.askBox;
      // While paused, only interface objects (pause menu…) keep running their scripts.
      this.interpreter.step(dt, { onlyFixed: this.paused && !this.dialog && !this.askBox, waitingOnly: !!(this.dialog || this.askBox) });
      if (!frozen) {
        this.animate(dt);
        for (const fn of this.stepHooks) fn(dt);
        this.physics.step(dt, this.instances);
      }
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
    this.renderer.drawScene(this.project, this.scene, this.getImage, view, this.getVarFor);
    const ctx = this.renderer.ctx;
    if (this.debugHitboxes) {
      ctx.setTransform(this.renderer.worldTransform);
      for (const inst of this.instances) {
        if (inst.hidden || inst.fixed) continue;
        drawHitboxes(ctx, inst, objectSize(this.project, inst), 1 / (view.zoom || 1));
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      for (const inst of this.instances) if (inst.fixed && !inst.hidden) drawHitboxes(ctx, inst, objectSize(this.project, inst), 1);
    }
    if (this.dialog) drawDialog(ctx, this.project.settings.width, this.project.settings.height, this.dialog, this.time);
  }
}
