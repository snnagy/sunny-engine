// Game camera. (x, y) is the top-left corner of what the screen shows, in world pixels.
// It can follow an object smoothly and stay inside bounds ('auto' = around the level).

export class Camera {
  constructor(screenW, screenH, cfg = {}) {
    this.w = screenW;
    this.h = screenH;
    this.zoom = cfg.zoom || 1;
    this.follow = cfg.follow || null;     // instance id
    this.boundsCfg = cfg.bounds ?? null;  // null | 'auto' | {x, y, w, h}
    this.bounds = null;
    this.x = 0;
    this.y = 0;
    this.shake = { time: 0, power: 0 };
    this.offX = 0;
    this.offY = 0;
  }

  get viewW() { return this.w / this.zoom; }
  get viewH() { return this.h / this.zoom; }

  // 'auto' bounds: the box around every object of the level, at least as big as the screen.
  computeBounds(instances, boxOf) {
    if (!this.boundsCfg) { this.bounds = null; return; }
    if (typeof this.boundsCfg === 'object') { this.bounds = this.boundsCfg; return; }
    let x0 = 0, y0 = 0, x1 = this.w, y1 = this.h;
    for (const i of instances) {
      const b = boxOf(i);
      x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0);
      x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
    }
    this.bounds = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  clamp() {
    const b = this.bounds;
    if (!b) return;
    const vw = this.viewW, vh = this.viewH;
    this.x = vw >= b.w ? b.x + (b.w - vw) / 2 : Math.min(Math.max(this.x, b.x), b.x + b.w - vw);
    this.y = vh >= b.h ? b.y + (b.h - vh) / 2 : Math.min(Math.max(this.y, b.y), b.y + b.h - vh);
  }

  targetFor(inst) {
    return [inst.transform.x - this.viewW / 2, inst.transform.y - this.viewH / 2];
  }

  snap(find) {
    const target = this.follow && find(this.follow);
    if (target) [this.x, this.y] = this.targetFor(target);
    this.clamp();
  }

  update(dt, find) {
    const target = this.follow && find(this.follow);
    if (target) {
      const [tx, ty] = this.targetFor(target);
      const k = 1 - Math.exp(-dt * 8);
      this.x += (tx - this.x) * k;
      this.y += (ty - this.y) * k;
    }
    this.clamp();
    if (this.shake.time > 0) {
      this.shake.time -= dt;
      const p = this.shake.power * Math.max(0, Math.min(1, this.shake.time * 4));
      this.offX = (Math.random() * 2 - 1) * p;
      this.offY = (Math.random() * 2 - 1) * p;
    } else {
      this.offX = this.offY = 0;
    }
  }

  startShake(power, seconds) {
    this.shake = { time: seconds, power };
  }

  // What the renderer needs.
  view() {
    return { x: this.x + this.offX, y: this.y + this.offY, zoom: this.zoom };
  }

  screenToWorld(sx, sy) {
    return [this.x + sx / this.zoom, this.y + sy / this.zoom];
  }
}
