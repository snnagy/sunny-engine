// 2D Canvas renderer. Shared by the editor and the game; must never import editor code.
// Implements the Renderer interface (init, drawSprite, drawTilemap, drawUI, resize) so a
// Three.js renderer3d.js can replace it later.

const PLACEHOLDER = { w: 64, h: 64 };

export function costumeOf(obj) {
  return obj.costumes[obj.currentCostume] ?? obj.costumes[0] ?? null;
}

export function assetSize(project, id) {
  const a = id && project.assets.images.find((i) => i.id === id);
  return a ? { w: a.width, h: a.height } : PLACEHOLDER;
}

// Unscaled size of an object's current costume.
export function objectSize(project, obj) {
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

// Draw one object in world coordinates (the caller has already set up the camera).
export function drawSprite(ctx, project, obj, img) {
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

// Draw every visible object of a scene. camera = top-left of the view in world units;
// each layer scrolls by camera × parallax (parallax 1 = moves with the world).
export function drawSceneObjects(ctx, project, scene, getImage, camera = { x: 0, y: 0 }) {
  let lastLayer = null;
  for (const { obj, layer } of orderedObjects(scene)) {
    if (obj.hidden) continue;
    if (layer !== lastLayer) {
      if (lastLayer) ctx.restore();
      ctx.save();
      ctx.translate(-camera.x * (layer.parallax.x - 1), -camera.y * (layer.parallax.y - 1));
      lastLayer = layer;
    }
    drawSprite(ctx, project, obj, getImage(costumeOf(obj)));
  }
  if (lastLayer) ctx.restore();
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

  // Draws a whole frame: background, then objects seen through the camera.
  drawScene(project, scene, getImage, camera = { x: 0, y: 0, zoom: 1 }) {
    const { ctx } = this;
    const { width, height, backgroundColor } = project.settings;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = backgroundColor;
    ctx.fillRect(0, 0, width, height);
    const z = camera.zoom || 1;
    ctx.setTransform(z, 0, 0, z, -camera.x * z, -camera.y * z);
    drawSceneObjects(ctx, project, scene, getImage, camera);
  }

  drawSprite(project, obj, img) { drawSprite(this.ctx, project, obj, img); }
  drawTilemap() { /* phase 7 */ }
  drawUI() { /* phase 7 */ }
}
