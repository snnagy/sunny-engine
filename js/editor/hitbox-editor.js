// Edit hitboxes with the mouse on the stage (when the Hitbox tab is open).
//  - click a hitbox to select it, drag it to move it
//  - rectangle / capsule: drag a corner (the opposite corner stays put)
//  - circle: drag the round handle to change the radius
//  - polygon: drag a point; click a "+" on an edge to add a point; double-click a point to remove it
//  - Shift snaps to an 8 px grid; arrow keys nudge (Shift = 10 px); Delete removes the hitbox
// Every drag is one undo step.

import { hitboxesOf, worldShape, toWorld, toLocal, pointInShape, localOutline, KIND_STYLE } from '../runtime/hitbox.js';
import { objectSize } from '../runtime/renderer2d.js';
import { convexParts } from '../core/geometry.js';

const R = 7;        // handle radius (screen px)
const GRAB = 12;    // how close the pointer must be to grab a handle

const snap = (v, on) => (on ? Math.round(v / 8) * 8 : Math.round(v));

export function createHitboxEditor(ed) {
  let drag = null;

  const obj = () => ed.selected();
  const selected = () => obj()?.hitboxes.find((h) => h.id === ed.selectedHitboxId) ?? null;

  // Handles of the selected hitbox, in screen coordinates.
  function handles(o, hb, v) {
    const out = [];
    const S = (lx, ly) => v.toScreen(...toWorld(o, lx, ly));
    const off = hb.offset;
    const sh = hb.shape;
    if (sh.type === 'circle') {
      const [x, y] = S(off.x + sh.r, off.y);
      out.push({ kind: 'radius', x, y });
    } else if (sh.type === 'polygon') {
      const pts = sh.points;
      pts.forEach(([px, py], i) => {
        const [x, y] = S(px + off.x, py + off.y);
        out.push({ kind: 'vertex', i, x, y });
      });
      pts.forEach(([px, py], i) => {
        const [qx, qy] = pts[(i + 1) % pts.length];
        const [x, y] = S((px + qx) / 2 + off.x, (py + qy) / 2 + off.y);
        out.push({ kind: 'insert', i, x, y });
      });
    } else {
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const [x, y] = S(off.x + (sx * sh.w) / 2, off.y + (sy * sh.h) / 2);
        out.push({ kind: 'corner', sx, sy, x, y });
      }
    }
    return out;
  }

  function hitHandle(o, hb, v, sx, sy) {
    // Vertices before edge "+" handles, so a point always wins.
    const list = handles(o, hb, v).sort((a, b) => (a.kind === 'insert') - (b.kind === 'insert'));
    return list.find((hd) => Math.hypot(hd.x - sx, hd.y - sy) <= GRAB) || null;
  }

  function hitboxAt(o, wx, wy) {
    const list = hitboxesOf(o, objectSize(ed.project, o)).filter((h) => !h.auto);
    // The selected one first, then from the last drawn (on top).
    const sel = selected();
    const order = sel ? [sel, ...list.filter((h) => h !== sel).reverse()] : [...list].reverse();
    return order.find((h) => pointInShape(worldShape(o, h), wx, wy)) || null;
  }

  function begin(o, hb, type, extra, sx, sy, v) {
    drag = { o, hb, type, ...extra, before: structuredClone({ shape: hb.shape, offset: hb.offset }), sx, sy, start: toLocal(o, ...v.toWorld(sx, sy)), moved: false };
  }

  function recomputeParts(hb) {
    if (hb.shape.type === 'polygon') hb.shape.parts = convexParts(hb.shape.points);
  }

  return {
    // Returns true when the pointer event belongs to the hitbox editor.
    pointerDown(sx, sy, e, v) {
      const o = obj();
      if (!o || !ed.showHitboxes) return false;
      const hb = selected();
      if (hb && (!hb.costume || hb.costume === o.costumes[o.currentCostume])) {
        const hd = hitHandle(o, hb, v, sx, sy);
        if (hd?.kind === 'insert') {
          // Add a point in the middle of that edge, and start dragging it.
          const pts = hb.shape.points;
          const [ax, ay] = pts[hd.i], [bx, by] = pts[(hd.i + 1) % pts.length];
          begin(o, hb, 'vertex', { i: hd.i + 1 }, sx, sy, v);
          pts.splice(hd.i + 1, 0, [Math.round((ax + bx) / 2), Math.round((ay + by) / 2)]);
          drag.moved = true;
          return true;
        }
        if (hd) {
          if (hd.kind === 'vertex' && e.detail >= 2 && hb.shape.points.length > 3) {
            // Double-click on a point: remove it.
            const before = structuredClone(hb.shape);
            hb.shape.points.splice(hd.i, 1);
            recomputeParts(hb);
            const after = structuredClone(hb.shape);
            hb.shape = before;
            ed.change('remove point', () => { hb.shape = after; });
            return true;
          }
          begin(o, hb, hd.kind, { i: hd.i, cx: hd.sx, cy: hd.sy }, sx, sy, v);
          return true;
        }
      }
      const [wx, wy] = v.toWorld(sx, sy);
      const hit = hitboxAt(o, wx, wy);
      if (!hit) return false;
      if (hit.id !== ed.selectedHitboxId) ed.selectHitbox(hit.id);
      begin(o, hit, 'move', {}, sx, sy, v);
      return true;
    },

    pointerMove(sx, sy, e, v) {
      if (!drag) return false;
      if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < 3) return true;
      drag.moved = true;
      const { o, hb, before } = drag;
      const [lx, ly] = toLocal(o, ...v.toWorld(sx, sy));
      const sh = hb.shape;
      if (drag.type === 'move') {
        hb.offset = { x: snap(before.offset.x + lx - drag.start[0], e.shiftKey), y: snap(before.offset.y + ly - drag.start[1], e.shiftKey) };
      } else if (drag.type === 'corner') {
        // Opposite corner stays where it was.
        const ox = before.offset.x - (drag.cx * before.shape.w) / 2;
        const oy = before.offset.y - (drag.cy * before.shape.h) / 2;
        const px = snap(lx, e.shiftKey), py = snap(ly, e.shiftKey);
        const w = Math.max(2, Math.abs(px - ox)), h = Math.max(2, Math.abs(py - oy));
        sh.w = w; sh.h = h;
        hb.offset = { x: Math.round(ox + (drag.cx * w) / 2), y: Math.round(oy + (drag.cy * h) / 2) };
      } else if (drag.type === 'radius') {
        sh.r = Math.max(2, snap(Math.hypot(lx - hb.offset.x, ly - hb.offset.y), e.shiftKey));
      } else if (drag.type === 'vertex') {
        sh.points[drag.i] = [snap(lx - hb.offset.x, e.shiftKey), snap(ly - hb.offset.y, e.shiftKey)];
      }
      ed.onLiveChange?.();
      return true;
    },

    pointerUp() {
      if (!drag) return false;
      const d = drag;
      drag = null;
      if (!d.moved) return true;
      recomputeParts(d.hb);
      const after = structuredClone({ shape: d.hb.shape, offset: d.hb.offset });
      d.hb.shape = d.before.shape;
      d.hb.offset = d.before.offset;
      ed.change('edit hitbox', () => { d.hb.shape = after.shape; d.hb.offset = after.offset; });
      return true;
    },

    cancel() {
      if (!drag) return;
      drag.hb.shape = drag.before.shape;
      drag.hb.offset = drag.before.offset;
      drag = null;
    },

    cursor(sx, sy, v) {
      const o = obj(), hb = selected();
      if (!o || !ed.showHitboxes) return null;
      const hd = hb && hitHandle(o, hb, v, sx, sy);
      if (hd) return hd.kind === 'insert' ? 'copy' : 'crosshair';
      return hitboxAt(o, ...v.toWorld(sx, sy)) ? 'move' : null;
    },

    // Draw the selected hitbox's outline and handles (ctx in screen pixels).
    draw(ctx, v) {
      const o = obj(), hb = selected();
      if (!o || !hb || !ed.showHitboxes) return;
      if (hb.costume && hb.costume !== o.costumes[o.currentCostume]) return;
      const color = (KIND_STYLE[hb.kind] || KIND_STYLE.solid).color;
      ctx.save();
      ctx.lineWidth = 3;
      ctx.strokeStyle = color;
      ctx.beginPath();
      if (hb.shape.type === 'circle') {
        const [cx, cy] = v.toScreen(...toWorld(o, hb.offset.x, hb.offset.y));
        const [ex, ey] = v.toScreen(...toWorld(o, hb.offset.x + hb.shape.r, hb.offset.y));
        ctx.arc(cx, cy, Math.hypot(ex - cx, ey - cy), 0, Math.PI * 2);
      } else {
        localOutline(hb).forEach(([lx, ly], i) => { const [x, y] = v.toScreen(...toWorld(o, lx, ly)); if (i) ctx.lineTo(x, y); else ctx.moveTo(x, y); });
        ctx.closePath();
      }
      ctx.stroke();
      for (const hd of handles(o, hb, v)) {
        ctx.beginPath();
        if (hd.kind === 'insert') {
          ctx.arc(hd.x, hd.y, R - 2, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255,255,255,.85)';
          ctx.fill();
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = color;
          ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(hd.x - 3, hd.y); ctx.lineTo(hd.x + 3, hd.y);
          ctx.moveTo(hd.x, hd.y - 3); ctx.lineTo(hd.x, hd.y + 3);
          ctx.stroke();
        } else {
          if (hd.kind === 'corner') ctx.rect(hd.x - R + 1, hd.y - R + 1, (R - 1) * 2, (R - 1) * 2);
          else ctx.arc(hd.x, hd.y, R, 0, Math.PI * 2);
          ctx.fillStyle = '#fff';
          ctx.fill();
          ctx.lineWidth = 2.5;
          ctx.strokeStyle = color;
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    // Keyboard: nudge or delete the selected hitbox. Returns true if handled.
    key(e) {
      const o = obj(), hb = selected();
      if (!o || !hb || !ed.showHitboxes) return false;
      if (e.key === 'Delete' || e.key === 'Backspace') {
        ed.change('delete hitbox', () => { o.hitboxes = o.hitboxes.filter((h) => h.id !== hb.id); });
        ed.selectHitbox(null);
        return true;
      }
      if (e.key.startsWith('Arrow')) {
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
        const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
        ed.change('nudge hitbox', () => { hb.offset = { x: hb.offset.x + dx, y: hb.offset.y + dy }; }, { merge: `hb-nudge-${hb.id}` });
        return true;
      }
      return false;
    },
  };
}
