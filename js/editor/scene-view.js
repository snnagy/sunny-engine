// The scene view: draws the current scene and lets you move, resize and rotate objects.
// Drag empty space to pan, mouse wheel to zoom. The game screen is the bright frame.

import { drawSceneObjects, objectSize, orderedObjects, costumeOf } from '../runtime/renderer2d.js';
import { getImage, isOpaqueAt, onImageLoad } from '../core/assets.js';
import { drawHitboxes } from '../runtime/hitbox.js';
import { createHitboxEditor } from './hitbox-editor.js';
import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../core/i18n.js';

const DEG = Math.PI / 180;
const HANDLE = 9;          // handle radius in screen px
const ROT_OFFSET = 34;     // distance of the rotate handle from the top edge
const DRAG_THRESHOLD = 4;

const cssVar = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rot = (x, y, a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];

export function createSceneView(ed, wrap) {
  const canvas = h('canvas', { class: 'scene-canvas' });
  const fitBtn = h('button', { class: 'stage-fab', hidden: true, html: icon('target'), 'aria-label': t('editor.recenter'), dataset: { tip: t('editor.recenter') } });
  const empty = h('button', { class: 'empty-stage', 'aria-label': t('editor.addObject'), dataset: { tip: t('editor.addObject') } },
    h('span', { class: 'empty-plus', html: icon('image') }, h('span', { class: 'badge', html: icon('plus') })));
  wrap.append(canvas, empty, fitBtn);
  const ctx = canvas.getContext('2d');
  const hbEditor = createHitboxEditor(ed);
  ed.hitboxEditor = hbEditor;

  let cssW = 1, cssH = 1, dpr = 1;
  const view = { cx: 0, cy: 0, zoom: 1, fitted: true };
  let hoverId = null;
  let drag = null;
  let raf = 0;
  let colors = {};

  // ---------- Coordinates ----------

  const toScreen = (x, y) => [(x - view.cx) * view.zoom + cssW / 2, (y - view.cy) * view.zoom + cssH / 2];
  const toWorld = (x, y) => [(x - cssW / 2) / view.zoom + view.cx, (y - cssH / 2) / view.zoom + view.cy];
  const viewApi = { toScreen: (x, y) => toScreen(x, y), toWorld: (x, y) => toWorld(x, y), width: () => cssW, height: () => cssH };
  const eventPos = (e) => {
    const r = canvas.getBoundingClientRect();
    return [e.clientX - r.left, e.clientY - r.top];
  };

  function fit() {
    const { width, height } = ed.project.settings;
    const pad = Math.min(48, cssW * 0.06);
    view.zoom = Math.max(0.02, Math.min((cssW - pad * 2) / width, (cssH - pad * 2) / height));
    view.cx = width / 2;
    view.cy = height / 2;
    view.fitted = true;
    fitBtn.hidden = true;
    request();
  }

  function unfit() {
    view.fitted = false;
    fitBtn.hidden = ed.playing;
  }

  function resize() {
    const r = wrap.getBoundingClientRect();
    cssW = Math.max(1, r.width);
    cssH = Math.max(1, r.height);
    dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    if (view.fitted) fit();
    request();
  }
  new ResizeObserver(resize).observe(wrap);
  window.addEventListener('sunny:prefs', () => request());
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => request());
  onImageLoad(() => request());

  // ---------- Geometry of an object ----------

  function box(obj) {
    const { w, h: hh } = objectSize(ed.project, obj);
    const tr = obj.transform;
    return { x: tr.x, y: tr.y, a: tr.rotation * DEG, dw: w * Math.abs(tr.scaleX), dh: hh * Math.abs(tr.scaleY), w, h: hh };
  }

  // World point of a local offset (in displayed pixels, unrotated) from the object's center.
  function localToWorld(b, lx, ly) {
    const [rx, ry] = rot(lx, ly, b.a);
    return [b.x + rx, b.y + ry];
  }

  function hitObject(wx, wy) {
    const list = orderedObjects(ed.scene());
    for (let i = list.length - 1; i >= 0; i--) {
      const { obj } = list[i];
      const tr = obj.transform;
      const b = box(obj);
      let [lx, ly] = rot(wx - tr.x, wy - tr.y, -b.a);
      if (Math.abs(lx) > b.dw / 2 || Math.abs(ly) > b.dh / 2) continue;
      // Into image pixels (undo the flips), then check transparency.
      const ix = (lx / tr.scaleX) + b.w / 2;
      const iy = (ly / tr.scaleY) + b.h / 2;
      // Small objects on screen: the whole box is clickable.
      const small = b.dw * view.zoom < 28 || b.dh * view.zoom < 28;
      if (small || isOpaqueAt(costumeOf(obj), ix, iy)) return obj;
    }
    return null;
  }

  function handles(obj) {
    const b = box(obj);
    const out = [];
    const hw = b.dw / 2, hh = b.dh / 2;
    const [sw, sh] = [b.dw * view.zoom, b.dh * view.zoom];
    for (const sx of [-1, 0, 1]) {
      for (const sy of [-1, 0, 1]) {
        if (!sx && !sy) continue;
        const edge = !sx || !sy;
        if (edge && ((sx && sh < 60) || (sy && sw < 60))) continue; // hide edge handles on small objects
        const [wx, wy] = localToWorld(b, sx * hw, sy * hh);
        const [x, y] = toScreen(wx, wy);
        out.push({ kind: 'scale', sx, sy, x, y, edge });
      }
    }
    // Rotate handle: above the top edge, pointing away from the center.
    const [tx, ty] = toScreen(...localToWorld(b, 0, -hh));
    const [cx, cy] = toScreen(b.x, b.y);
    let dx = tx - cx, dy = ty - cy;
    const len = Math.hypot(dx, dy);
    if (len < 1) { dx = Math.sin(b.a); dy = -Math.cos(b.a); } else { dx /= len; dy /= len; }
    out.push({ kind: 'rotate', x: tx + dx * ROT_OFFSET, y: ty + dy * ROT_OFFSET, ax: tx, ay: ty });
    return out;
  }

  function hitHandle(obj, sx, sy) {
    const r = HANDLE + 5;
    // Rotate first: it sits outside the box, so it never hides a corner.
    const hs = handles(obj).sort((a, b) => (a.kind === 'rotate' ? -1 : b.kind === 'rotate' ? 1 : a.edge - b.edge));
    return hs.find((hd) => Math.hypot(hd.x - sx, hd.y - sy) <= r) || null;
  }

  // ---------- Drawing ----------

  function request() {
    if (!raf) raf = requestAnimationFrame(draw);
  }

  function draw() {
    raf = 0;
    colors = { deep: cssVar('--bg-deep'), accent: cssVar('--accent'), accent2: cssVar('--accent-2'), muted: cssVar('--text-muted'), ok: cssVar('--ok') };
    const s = ed.project.settings;
    const scene = ed.scene();
    const z = view.zoom;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = colors.deep;
    ctx.fillRect(0, 0, cssW, cssH);
    empty.hidden = ed.playing || !scene || scene.objects.length > 0;
    if (ed.playing) return; // the game draws itself on its own canvas

    ctx.setTransform(dpr * z, 0, 0, dpr * z, dpr * (cssW / 2 - view.cx * z), dpr * (cssH / 2 - view.cy * z));
    ctx.imageSmoothingEnabled = !s.pixelArt;
    ctx.fillStyle = s.backgroundColor;
    ctx.fillRect(0, 0, s.width, s.height);
    const [vx0, vy0] = toWorld(0, 0), [vx1, vy1] = toWorld(cssW, cssH);
    if (scene) drawSceneObjects(ctx, ed.project, scene, getImage, { x: 0, y: 0 }, { withFixed: true, view: { x0: vx0, y0: vy0, x1: vx1, y1: vy1 } });
    ed.levelEditor?.draw(ctx, viewApi, z);
    const selected = ed.selected();
    if (selected && ed.showHitboxes) drawHitboxes(ctx, selected, objectSize(ed.project, selected), 1 / z);

    // Dim everything outside the game screen.
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const [fx, fy] = toScreen(0, 0);
    const [fx2, fy2] = toScreen(s.width, s.height);
    ctx.beginPath();
    ctx.rect(0, 0, cssW, cssH);
    ctx.rect(fx, fy, fx2 - fx, fy2 - fy);
    ctx.globalAlpha = 0.6;
    ctx.fillStyle = colors.deep;
    ctx.fill('evenodd');
    ctx.globalAlpha = 1;
    ctx.lineWidth = 2;
    ctx.strokeStyle = colors.muted;
    ctx.strokeRect(fx, fy, fx2 - fx, fy2 - fy);

    if (!scene) return;

    const hover = hoverId && hoverId !== ed.selectedId && scene.objects.find((o) => o.id === hoverId);
    if (hover) outline(hover, colors.accent, 2, [6, 4]);
    const sel = ed.selected();
    if (sel && ed.showHitboxes) { outline(sel, colors.accent2, 1.5, [4, 4]); hbEditor.draw(ctx, viewApi); }
    else if (sel) drawGizmo(sel);
  }

  function outline(obj, color, width, dash = []) {
    const b = box(obj);
    ctx.beginPath();
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      ctx.lineTo(...toScreen(...localToWorld(b, (sx * b.dw) / 2, (sy * b.dh) / 2)));
    }
    ctx.closePath();
    ctx.setLineDash(dash);
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  function drawGizmo(obj) {
    outline(obj, colors.accent2, 2.5);
    for (const hd of handles(obj)) {
      if (hd.kind === 'rotate') {
        ctx.beginPath();
        ctx.moveTo(hd.ax, hd.ay);
        ctx.lineTo(hd.x, hd.y);
        ctx.lineWidth = 2;
        ctx.strokeStyle = colors.accent2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(hd.x, hd.y, HANDLE + 2, 0, Math.PI * 2);
        ctx.fillStyle = colors.accent;
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = '#fff';
        ctx.stroke();
        // little circular arrow
        ctx.beginPath();
        ctx.arc(hd.x, hd.y, 5, -0.2 * Math.PI, 1.3 * Math.PI);
        ctx.strokeStyle = '#3B2600';
        ctx.lineWidth = 2;
        ctx.stroke();
        continue;
      }
      ctx.beginPath();
      if (hd.edge) ctx.roundRect(hd.x - 6, hd.y - 6, 12, 12, 3);
      else ctx.arc(hd.x, hd.y, HANDLE, 0, Math.PI * 2);
      ctx.fillStyle = '#fff';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = colors.accent2;
      ctx.stroke();
    }
  }

  // ---------- Pointer ----------

  function cursorFor(hd, obj) {
    if (!hd) return obj ? 'move' : 'grab';
    if (hd.kind === 'rotate') return 'grab';
    // Pick the resize cursor closest to the handle's on-screen direction.
    const b = box(obj);
    const [cx, cy] = toScreen(b.x, b.y);
    const ang = (Math.atan2(hd.y - cy, hd.x - cx) / DEG + 360) % 180;
    if (ang < 22.5 || ang >= 157.5) return 'ew-resize';
    if (ang < 67.5) return 'nwse-resize';
    if (ang < 112.5) return 'ns-resize';
    return 'nesw-resize';
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (ed.playing || (e.button !== 0 && e.button !== 1 && !(e.button === 2 && ed.tileMode))) return;
    try { canvas.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    const [sx, sy] = eventPos(e);
    const [wx, wy] = toWorld(sx, sy);
    const base = { sx, sy, wx, wy, moved: false };

    if (e.button === 1) { drag = { ...base, type: 'pan', cx: view.cx, cy: view.cy }; return; }

    if (e.button !== 1 && ed.levelEditor?.pointerDown(sx, sy, e, viewApi)) { drag = { ...base, type: 'tiles' }; request(); return; }
    if (hbEditor.pointerDown(sx, sy, e, viewApi)) { drag = { ...base, type: 'hitbox' }; request(); return; }
    const sel = ed.showHitboxes ? null : ed.selected(); // hitbox mode: no resize handles
    const hd = sel && hitHandle(sel, sx, sy);
    if (hd) {
      drag = { ...base, type: hd.kind, handle: hd, obj: sel, start: { ...sel.transform }, b: box(sel) };
      return;
    }
    const obj = hitObject(wx, wy);
    if (obj) {
      if (obj.id !== ed.selectedId) ed.select(obj.id);
      drag = { ...base, type: 'move', obj, start: { ...obj.transform } };
      return;
    }
    drag = { ...base, type: 'pan', cx: view.cx, cy: view.cy, deselect: true };
    canvas.style.cursor = 'grabbing';
  });

  canvas.addEventListener('pointermove', (e) => {
    const [sx, sy] = eventPos(e);
    if (!drag) {
      if (ed.playing) return;
      if (ed.levelEditor?.active()) { ed.levelEditor.pointerMove(sx, sy, e, viewApi); canvas.style.cursor = ed.levelEditor.cursor(); request(); return; }
      const hbCursor = hbEditor.cursor(sx, sy, viewApi);
      if (hbCursor) { canvas.style.cursor = hbCursor; return; }
      const sel = ed.showHitboxes ? null : ed.selected();
      const hd = sel && hitHandle(sel, sx, sy);
      const obj = hd ? sel : hitObject(...toWorld(sx, sy));
      canvas.style.cursor = cursorFor(hd, obj);
      const id = hd ? null : obj?.id ?? null;
      if (id !== hoverId) { hoverId = id; request(); }
      return;
    }
    if (drag.type === 'hitbox') { hbEditor.pointerMove(sx, sy, e, viewApi); request(); return; }
    if (drag.type === 'tiles') { ed.levelEditor.pointerMove(sx, sy, e, viewApi); request(); return; }
    if (!drag.moved && Math.hypot(sx - drag.sx, sy - drag.sy) < DRAG_THRESHOLD) return;
    drag.moved = true;
    const [wx, wy] = toWorld(sx, sy);
    if (drag.type === 'pan') {
      view.cx = drag.cx - (sx - drag.sx) / view.zoom;
      view.cy = drag.cy - (sy - drag.sy) / view.zoom;
      unfit();
    } else if (drag.type === 'move') {
      drag.obj.transform.x = Math.round(drag.start.x + wx - drag.wx);
      drag.obj.transform.y = Math.round(drag.start.y + wy - drag.wy);
      canvas.style.cursor = 'grabbing';
    } else if (drag.type === 'rotate') {
      rotateDrag(wx, wy, e.shiftKey);
    } else if (drag.type === 'scale') {
      scaleDrag(wx, wy, e.shiftKey);
    }
    ed.onLiveChange?.();
    request();
  });

  function rotateDrag(wx, wy, snap) {
    const { start, b } = drag;
    const a0 = Math.atan2(drag.wy - b.y, drag.wx - b.x);
    const a1 = Math.atan2(wy - b.y, wx - b.x);
    let deg = start.rotation + (a1 - a0) / DEG;
    deg = ((deg + 180) % 360 + 360) % 360 - 180;
    if (snap) deg = Math.round(deg / 15) * 15;
    else {
      // Gentle magnet on straight angles.
      const near = Math.round(deg / 90) * 90;
      if (Math.abs(deg - near) < 4) deg = near;
    }
    if (deg === -180) deg = 180;
    drag.obj.transform.rotation = Math.round(deg * 10) / 10;
  }

  // Resize keeping the opposite corner (or edge) in place. Corners keep proportions
  // unless Shift is held.
  function scaleDrag(wx, wy, free) {
    const { handle: hd, start, b } = drag;
    const { sx, sy } = hd;
    const anchor = localToWorld(b, (-sx * b.dw) / 2, (-sy * b.dh) / 2);
    const [px, py] = rot(wx - anchor[0], wy - anchor[1], -b.a);
    const minK = (n) => 4 / Math.max(1, n);
    let kx = 1, ky = 1;
    if (sx && sy && !free) {
      const nx = px * sx, ny = py * sy;
      const k = (nx * b.dw + ny * b.dh) / (b.dw * b.dw + b.dh * b.dh);
      kx = ky = Math.max(k, minK(b.dw), minK(b.dh));
    } else {
      if (sx) kx = Math.max((px * sx) / b.dw, minK(b.dw));
      if (sy) ky = Math.max((py * sy) / b.dh, minK(b.dh));
    }
    const ndw = b.dw * kx, ndh = b.dh * ky;
    const [cx, cy] = rot((sx * ndw) / 2, (sy * ndh) / 2, b.a);
    const tr = drag.obj.transform;
    const round3 = (v) => Math.round(v * 1000) / 1000;
    tr.scaleX = round3(start.scaleX * kx);
    tr.scaleY = round3(start.scaleY * ky);
    // Edge handles: the axis not being dragged stays centered on the anchor line.
    tr.x = Math.round(anchor[0] + cx);
    tr.y = Math.round(anchor[1] + cy);
  }

  function endDrag(e) {
    if (!drag) return;
    const d = drag;
    drag = null;
    canvas.style.cursor = '';
    if (d.type === 'hitbox') { hbEditor.pointerUp(); request(); return; }
    if (d.type === 'tiles') { ed.levelEditor.pointerUp(); request(); return; }
    if (d.type === 'pan') {
      if (!d.moved && d.deselect && ed.selectedId) ed.select(null);
      return;
    }
    if (!d.moved) return;
    const final = { ...d.obj.transform };
    Object.assign(d.obj.transform, d.start);
    ed.change(d.type, () => { Object.assign(d.obj.transform, final); });
    if (e) canvas.releasePointerCapture?.(e.pointerId);
  }
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', (e) => {
    if (drag?.type === 'hitbox') hbEditor.cancel();
    else if (drag?.type === 'tiles') ed.levelEditor.cancel();
    else if (drag && drag.type !== 'pan') Object.assign(drag.obj.transform, drag.start);
    drag = null;
    request();
  });
  canvas.addEventListener('pointerleave', () => { ed.levelEditor?.leave(); if (hoverId && !drag) hoverId = null; request(); });
  canvas.addEventListener('contextmenu', (e) => { if (ed.tileMode) e.preventDefault(); });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (ed.playing) return;
    const [sx, sy] = eventPos(e);
    const [wx, wy] = toWorld(sx, sy);
    const factor = Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0015));
    view.zoom = Math.min(16, Math.max(0.02, view.zoom * factor));
    // Keep the point under the cursor still.
    view.cx = wx - (sx - cssW / 2) / view.zoom;
    view.cy = wy - (sy - cssH / 2) / view.zoom;
    unfit();
    request();
  }, { passive: false });

  fitBtn.addEventListener('click', fit);
  empty.addEventListener('click', () => ed.pickImages());

  // Drop image files onto the stage: a new object where they land.
  wrap.addEventListener('dragover', (e) => {
    if (ed.playing || ![...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) return;
    e.preventDefault();
    wrap.classList.add('drop-target');
  });
  wrap.addEventListener('dragleave', (e) => { if (!wrap.contains(e.relatedTarget)) wrap.classList.remove('drop-target'); });
  wrap.addEventListener('drop', (e) => {
    wrap.classList.remove('drop-target');
    if (ed.playing) return;
    e.preventDefault();
    const [sx, sy] = eventPos(e);
    ed.importImages([...e.dataTransfer.files], toWorld(sx, sy));
  });

  // Zoom on the selected object (F key).
  function frameSelected() {
    const obj = ed.selected();
    if (!obj) { fit(); return; }
    const b = box(obj);
    const size = Math.max(b.dw, b.dh, 16);
    view.zoom = Math.min(16, Math.max(0.02, Math.min(cssW, cssH) / (size * 1.8)));
    view.cx = b.x;
    view.cy = b.y;
    unfit();
    request();
  }

  return {
    request,
    fit,
    frameSelected,
    center: () => [view.cx, view.cy],
    setPlaying() { if (ed.playing) fit(); fitBtn.hidden = ed.playing || view.fitted; request(); },
  };
}
