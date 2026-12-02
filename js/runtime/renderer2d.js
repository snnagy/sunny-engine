// 2D Canvas renderer. Shared by the editor and the game; must never import editor code.
// Implements the Renderer interface (init, drawSprite, drawTilemap, drawUI, resize) so a
// Three.js renderer3d.js can replace it later.

import { drawTilemap } from './tilemap.js';
import { drawUiObject } from './ui.js';

const PLACEHOLDER = { w: 64, h: 64 };

export function costumeOf(obj) {
  return obj.costumes[obj.currentCostume] ?? obj.costumes[0] ?? null;
}

export function assetSize(project, id) {
  const a = id && project.assets.images.find((i) => i.id === id);
  return a ? { w: a.width, h: a.height } : PLACEHOLDER;
}

// Unscaled size of an object: its current costume, or its box for interface elements.
export function objectSize(project, obj) {
  if (obj.ui && !obj.costumes.length) return { w: obj.ui.w, h: obj.ui.h };
  return assetSize(project, costumeOf(obj));
}

// Objects in drawing order: layers back to front, then array order inside a layer.
// Objects whose layer no longer exists are drawn with the first layer.
export function orderedObjects(scene, { includeHidden = false } = {}) {
  const layerIds = new Set(scene.layers.map((l) => l.id));
  const out = [];
  scene.layers.forEach((layer, i) => {
    if (!layer.visible && !includeHidden) return;
    for (const o of scene.objects) {
      if (o.layer === layer.id || (i === 0 && !layerIds.has(o.layer))) out.push({ obj: o, layer });
    }
  });
  return out;
}

function drawPlaceholder(ctx, w, h) {
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  ctx.strokeStyle = 'rgba(0,0,0,.35)';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.roundRect(-w / 2, -h / 2, w, h, 10);
  ctx.fill();
  ctx.stroke();
  ctx.setLineDash([]);
}

// Draw one object (the caller has already set up the camera or the screen space).
export function drawSprite(ctx, project, obj, img, getVar = null) {
  if (obj.ui && !obj.costumes.length) { drawUiObject(ctx, obj, getVar); return; }
  const t = obj.transform;
  const { w, h } = objectSize(project, obj);
  ctx.save();
  if (obj.opacity != null && obj.opacity < 1) ctx.globalAlpha *= Math.max(0, obj.opacity);
  ctx.translate(t.x, t.y);
  if (t.rotation) ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale(t.scaleX, t.scaleY);
  if (img) ctx.drawImage(img, -w / 2, -h / 2, w, h);
  else drawPlaceholder(ctx, w, h);
  ctx.restore();
}

// Draw a scene in world coordinates: per layer, its tilemaps then its objects.
// camera = top-left of the view in world units (+ size of the view, for tile culling);
// each layer scrolls by camera × parallax (parallax 1 = moves with the world).
// Fixed (interface) objects are skipped unless `withFixed` (the editor shows them in place).
export function drawSceneObjects(ctx, project, scene, getImage, camera = { x: 0, y: 0 }, { withFixed = false, getVar = null, view = null } = {}) {
  const tilemaps = scene.tilemaps || [];
  const byLayer = new Map();
  for (const { obj, layer } of orderedObjects(scene)) {
    if (!byLayer.has(layer)) byLayer.set(layer, []);
    byLayer.get(layer).push(obj);
  }
  for (const layer of scene.layers) {
    if (!layer.visible) continue;
    const dx = -camera.x * (layer.parallax.x - 1), dy = -camera.y * (layer.parallax.y - 1);
    ctx.save();
    ctx.translate(dx, dy);
    const vr = view ? { x0: view.x0 - dx, y0: view.y0 - dy, x1: view.x1 - dx, y1: view.y1 - dy } : { x0: -1e5, y0: -1e5, x1: 1e5, y1: 1e5 };
    for (const tm of tilemaps) if (tm.layer === layer.id) drawTilemap(ctx, project, tm, getImage, vr);
    for (const obj of byLayer.get(layer) || []) {
      if (obj.hidden || (obj.fixed && !withFixed)) continue;
      drawSprite(ctx, project, obj, getImage(costumeOf(obj)), getVar);
    }
    ctx.restore();
  }
}

// Interface objects, drawn on top in screen space.
export function drawFixedObjects(ctx, project, scene, getImage, getVar) {
  for (const { obj } of orderedObjects(scene)) {
    if (!obj.fixed || obj.hidden) continue;
    drawSprite(ctx, project, obj, getImage(costumeOf(obj)), getVar);
  }
}

export class Renderer2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = null;
  }

  init({ width, height, pixelArt }) {
    this.ctx = this.canvas.getContext('2d');
    this.pixelArt = pixelArt;
    this.resize(width, height);
  }

  resize(width, height) {
    this.canvas.width = width;
    this.canvas.height = height;
    this.ctx.imageSmoothingEnabled = !this.pixelArt;
  }

  // A whole frame: background, world through the camera, then the interface.
  drawScene(project, scene, getImage, camera = { x: 0, y: 0, zoom: 1 }, getVar = null) {
    const { ctx } = this;
    const { width, height, backgroundColor } = project.settings;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = !this.pixelArt;
    ctx.fillStyle = scene.backgroundColor || backgroundColor;
    ctx.fillRect(0, 0, width, height);
    const z = camera.zoom || 1;
    ctx.setTransform(z, 0, 0, z, -camera.x * z, -camera.y * z);
    const view = { x0: camera.x, y0: camera.y, x1: camera.x + width / z, y1: camera.y + height / z };
    drawSceneObjects(ctx, project, scene, getImage, camera, { getVar, view });
    this.worldTransform = ctx.getTransform();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    drawFixedObjects(ctx, project, scene, getImage, getVar);
  }

  drawSprite(project, obj, img) { drawSprite(this.ctx, project, obj, img); }
  drawTilemap(project, tm, getImage, view) { drawTilemap(this.ctx, project, tm, getImage, view); }
  drawUI(project, scene, getImage, getVar) { drawFixedObjects(this.ctx, project, scene, getImage, getVar); }
}
