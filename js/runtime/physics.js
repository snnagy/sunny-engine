// Home-made 2D physics tuned for platform games (PhysicsWorld interface, so a 3D
// engine can be plugged in later). Bodies are game-object instances carrying a `body`:
//   { vx, vy, onGround, onWall (-1 left, 1 right, 0), onCeiling, ground }
// Types: none (ignored), static (never moves), kinematic (moves by its velocity only,
// carries what stands on it), dynamic (gravity, collisions, bounce, friction).

import { hitboxesOf, worldShapes, collide, aabbOverlap } from './hitbox.js';
import { tileShapesIn } from './tilemap.js';

export const GRAVITY = 2000;       // px/s² at gravity 100 %
const MAX_FALL = 2200;             // px/s
const MAX_STEP = 10;               // px moved per sub-step (avoids going through thin floors)
const BOUNCE_MIN = 80;             // slower impacts don't bounce (no endless jitter)

export function makeBody() {
  return { vx: 0, vy: 0, onGround: false, onWall: 0, onCeiling: false, ground: null };
}

export class PhysicsWorld {
  constructor({ sizeOf }) {
    this.sizeOf = sizeOf; // (instance) → { w, h } of its current costume
    this.tilemaps = [];   // [{ tm, ts, pseudo }] set by the engine
    this.dt = 1 / 60;
  }

  // Solid tiles around an instance, as extra "others" for resolve().
  tileOthers(inst) {
    if (!this.tilemaps.length) return [];
    const mine = this.solidShapes(inst);
    if (!mine.length) return [];
    const box = mine.reduce((b, s) => ({ x0: Math.min(b.x0, s.aabb.x0), y0: Math.min(b.y0, s.aabb.y0), x1: Math.max(b.x1, s.aabb.x1), y1: Math.max(b.y1, s.aabb.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
    box.x0 -= 2; box.y0 -= 2; box.x1 += 2; box.y1 += 2;
    const out = [];
    for (const { tm, ts, pseudo } of this.tilemaps) {
      for (const t of tileShapesIn(tm, ts, box)) if (t.kind === 'solid') out.push({ inst: pseudo, shapes: [t.shape], oneway: t.oneway });
    }
    return out;
  }

  solidShapes(inst) {
    const out = [];
    for (const hb of hitboxesOf(inst, this.sizeOf(inst))) {
      if (hb.enabled !== false && hb.kind === 'solid') out.push(...worldShapes(inst, hb));
    }
    return out;
  }

  step(dt, instances) {
    this.dt = dt;
    const active = instances.filter((i) => !i.hidden && i.physics && i.physics.type !== 'none');

    // 1. Kinematic bodies move first; remember how far, to carry riders.
    for (const k of active) {
      if (k.physics.type !== 'kinematic') continue;
      const b = k.body;
      b.dx = b.vx * dt;
      b.dy = b.vy * dt;
      k.transform.x += b.dx;
      k.transform.y += b.dy;
    }

    // 2. Dynamic bodies.
    const others = active.map((inst) => ({ inst, shapes: null }));
    for (const d of active) {
      if (d.physics.type !== 'dynamic') continue;
      const b = d.body;
      const ph = d.physics;

      // Ride moving platforms.
      if (b.onGround && b.ground && b.ground.physics?.type === 'kinematic') {
        d.transform.x += b.ground.body.dx || 0;
        d.transform.y += b.ground.body.dy || 0;
      }

      if (b.noGravity > 0) b.noGravity -= dt; // during a dash
      else b.vy = Math.min(MAX_FALL, b.vy + GRAVITY * (ph.gravity ?? 1) * dt);
      const wasGround = b.onGround;
      b.onGround = false; b.onWall = 0; b.onCeiling = false; b.ground = null;

      // Shapes of everything else, computed once per body step.
      for (const o of others) o.shapes = o.inst === d ? null : this.solidShapes(o.inst);

      const n = Math.min(8, Math.max(1, Math.ceil(Math.max(Math.abs(b.vx), Math.abs(b.vy)) * dt / MAX_STEP)));
      for (let s = 0; s < n; s++) {
        d.transform.x += (b.vx * dt) / n;
        this.resolve(d, others);
        d.transform.y += (b.vy * dt) / n;
        this.resolve(d, others);
      }

      // Stick to the ground when walking down small slopes.
      if (wasGround && !b.onGround && b.vy >= 0) {
        d.transform.y += 4;
        this.resolve(d, others);
        if (!b.onGround) d.transform.y -= 4;
      }

      if (b.onGround && !(b.noGravity > 0)) b.vx *= 1 - Math.min(1, Math.max(0, ph.friction ?? 0.2));
      if (Math.abs(b.vx) < 0.5) b.vx = 0;
    }
  }

  resolve(d, others) {
    const b = d.body;
    const bounce = Math.max(0, Math.min(1, d.physics.bounce ?? 0));
    for (let iter = 0; iter < 4; iter++) {
      let pushed = false;
      const all = this.tilemaps.length ? [...others, ...this.tileOthers(d)] : others;
      for (const mine of this.solidShapes(d)) {
        for (const o of all) {
          if (!o.shapes) continue;
          for (const theirs of o.shapes) {
            if (!aabbOverlap(mine.aabb, theirs.aabb)) continue;
            const hit = collide(mine, theirs);
            if (!hit) continue;
            const other = o.inst;
            const { nx, ny, depth } = hit;
            // One-way platforms only stop you when you land on them from above.
            if (o.oneway && !(ny < -0.5 && b.vy >= 0 && depth <= b.vy * this.dt + 6)) continue;
            if (other.physics.type === 'dynamic') {
              // Share the push according to mass.
              const md = d.physics.mass || 1, mo = other.physics.mass || 1;
              const kd = mo / (md + mo);
              d.transform.x += nx * depth * kd;
              d.transform.y += ny * depth * kd;
              other.transform.x -= nx * depth * (1 - kd);
              other.transform.y -= ny * depth * (1 - kd);
              o.shapes = this.solidShapes(other);
            } else {
              d.transform.x += nx * depth;
              d.transform.y += ny * depth;
            }
            const vn = b.vx * nx + b.vy * ny;
            if (vn < 0) {
              const k = -vn > BOUNCE_MIN ? 1 + bounce : 1;
              b.vx -= k * vn * nx;
              b.vy -= k * vn * ny;
            }
            if (ny < -0.6) { b.onGround = true; b.ground = other; }
            else if (ny > 0.6) b.onCeiling = true;
            if (Math.abs(nx) > 0.6) b.onWall = nx > 0 ? -1 : 1;
            pushed = true;
            break;
          }
          if (pushed) break;
        }
        if (pushed) break;
      }
      if (!pushed) return;
    }
  }

  // Are two instances touching? Optional filters on the hitboxes of each side
  // (by name or by kind), e.g. "my 'sword' hitbox touches an enemy's 'hurt' zone".
  touching(a, b, { nameA = null, kindA = null, kindB = null, skipKindA = null } = {}) {
    if (b.isTilemap) return this.touchingTiles(a, b, { nameA, kindA, kindB, skipKindA });
    for (const ha of hitboxesOf(a, this.sizeOf(a))) {
      if (ha.enabled === false || (kindA && ha.kind !== kindA) || (nameA && ha.name !== nameA) || (skipKindA && ha.kind === skipKindA)) continue;
      const sa = worldShapes(a, ha);
      for (const hb of hitboxesOf(b, this.sizeOf(b))) {
        if (hb.enabled === false || (kindB && hb.kind !== kindB)) continue;
        const sb = worldShapes(b, hb);
        for (const x of sa) for (const y of sb) if (collide(x, y)) return true;
      }
    }
    return false;
  }

  touchingTiles(a, tile, { nameA, kindA, kindB, skipKindA }) {
    for (const ha of hitboxesOf(a, this.sizeOf(a))) {
      if (ha.enabled === false || (kindA && ha.kind !== kindA) || (nameA && ha.name !== nameA) || (skipKindA && ha.kind === skipKindA)) continue;
      for (const sa of worldShapes(a, ha)) {
        const box = { x0: sa.aabb.x0 - 1, y0: sa.aabb.y0 - 1, x1: sa.aabb.x1 + 1, y1: sa.aabb.y1 + 1 };
        for (const t of tileShapesIn(tile.tm, tile.ts, box)) {
          if (kindB && t.kind !== kindB) continue;
          if (collide(sa, t.shape)) return true;
        }
      }
    }
    return false;
  }
}
