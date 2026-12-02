// Hitbox shapes in world space and collision tests (SAT for convex polygons + circles).
// A hitbox is described in the object's own image pixels, centered on the object;
// it follows the object's position, scale (including flips) and rotation.

const DEG = Math.PI / 180;
const EPS = 0.01;

export const KIND_STYLE = {
  solid:   { color: '#0072B2', dash: [] },        // blue, plain line
  trigger: { color: '#009E73', dash: [8, 6] },    // green, dashed
  hurt:    { color: '#D55E00', dash: [], stripes: true }, // orange-red, striped
  attack:  { color: '#CC79A7', dash: [2, 5] },    // pink, dotted
};

// The hitbox used when an object has none: the whole picture.
export function autoHitbox(size) {
  return { id: 'auto', name: 'body', kind: 'solid', shape: { type: 'rect', w: size.w, h: size.h }, offset: { x: 0, y: 0 }, enabled: true, auto: true };
}

// Hitboxes active for the object's current costume (a hitbox can belong to one costume only).
export function hitboxesOf(obj, size) {
  if (!obj.hitboxes || !obj.hitboxes.length) return [autoHitbox(size)];
  const costume = obj.costumes?.[obj.currentCostume] ?? null;
  return obj.hitboxes.filter((hb) => !hb.costume || hb.costume === costume);
}

// Rounded-end capsule as a convex polygon (w × h box, round on the short side), centered on 0,0.
export function capsulePoints(w, h, seg = 6) {
  const pts = [];
  if (w >= h) {
    const r = h / 2, cx = w / 2 - r;
    for (let i = 0; i <= seg; i++) { const a = -Math.PI / 2 + (Math.PI * i) / seg; pts.push([cx + Math.cos(a) * r, Math.sin(a) * r]); }
    for (let i = 0; i <= seg; i++) { const a = Math.PI / 2 + (Math.PI * i) / seg; pts.push([-cx + Math.cos(a) * r, Math.sin(a) * r]); }
  } else {
    const r = w / 2, cy = h / 2 - r;
    for (let i = 0; i <= seg; i++) { const a = Math.PI + (Math.PI * i) / seg; pts.push([Math.cos(a) * r, -cy + Math.sin(a) * r]); }
    for (let i = 0; i <= seg; i++) { const a = (Math.PI * i) / seg; pts.push([Math.cos(a) * r, cy + Math.sin(a) * r]); }
  }
  return pts;
}

// Outline of a hitbox in the object's own pixels (offset applied). null for circles.
export function localOutline(hb) {
  const o = hb.offset || { x: 0, y: 0 };
  const sh = hb.shape;
  let pts;
  if (sh.type === 'circle') return null;
  if (sh.type === 'polygon' && sh.points?.length >= 3) pts = sh.points;
  else if (sh.type === 'capsule') pts = capsulePoints(sh.w, sh.h);
  else { const hw = sh.w / 2, hh = sh.h / 2; pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]]; }
  return pts.map(([x, y]) => [x + o.x, y + o.y]);
}

export function toWorld(obj, lx, ly) {
  const t = obj.transform;
  const x = lx * t.scaleX, y = ly * t.scaleY;
  const a = (t.rotation || 0) * DEG;
  const c = Math.cos(a), s = Math.sin(a);
  return [t.x + x * c - y * s, t.y + x * s + y * c];
}

// World point → the object's own pixels (inverse of toWorld).
export function toLocal(obj, wx, wy) {
  const t = obj.transform;
  const a = -(t.rotation || 0) * DEG;
  const dx = wx - t.x, dy = wy - t.y;
  const x = dx * Math.cos(a) - dy * Math.sin(a), y = dx * Math.sin(a) + dy * Math.cos(a);
  return [x / (t.scaleX || 1), y / (t.scaleY || 1)];
}

function polyAabb(pts) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of pts) { if (x < x0) x0 = x; if (y < y0) y0 = y; if (x > x1) x1 = x; if (y > y1) y1 = y; }
  return { x0, y0, x1, y1 };
}

function polyShape(pts) {
  let cx = 0, cy = 0;
  for (const [x, y] of pts) { cx += x; cy += y; }
  return { type: 'poly', pts, cx: cx / pts.length, cy: cy / pts.length, aabb: polyAabb(pts) };
}

function circleShape(obj, hb) {
  const o = hb.offset || { x: 0, y: 0 };
  const [x, y] = toWorld(obj, o.x, o.y);
  const r = hb.shape.r * (Math.abs(obj.transform.scaleX) + Math.abs(obj.transform.scaleY)) / 2;
  return { type: 'circle', x, y, r, aabb: { x0: x - r, y0: y - r, x1: x + r, y1: y + r } };
}

// The whole outline in world space (for drawing, clicks and bounds):
// { type: 'poly', pts, cx, cy, aabb } or { type: 'circle', x, y, r, aabb }
export function worldShape(obj, hb) {
  if (hb.shape.type === 'circle') return circleShape(obj, hb);
  return polyShape(localOutline(hb).map(([x, y]) => toWorld(obj, x, y)));
}

// Convex pieces in world space, for collisions. A concave polygon is stored with its
// convex `parts` (computed by the editor).
export function worldShapes(obj, hb) {
  const sh = hb.shape;
  if (sh.type === 'circle') return [circleShape(obj, hb)];
  if (sh.type === 'polygon' && sh.parts?.length) {
    const o = hb.offset || { x: 0, y: 0 };
    return sh.parts.map((part) => polyShape(part.map(([x, y]) => toWorld(obj, x + o.x, y + o.y))));
  }
  return [worldShape(obj, hb)];
}

export function aabbOverlap(a, b) {
  return a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0;
}

function project(pts, nx, ny) {
  let min = Infinity, max = -Infinity;
  for (const [x, y] of pts) { const d = x * nx + y * ny; if (d < min) min = d; if (d > max) max = d; }
  return [min, max];
}

function axesOf(pts) {
  const axes = [];
  for (let i = 0; i < pts.length; i++) {
    const [x1, y1] = pts[i], [x2, y2] = pts[(i + 1) % pts.length];
    let nx = y1 - y2, ny = x2 - x1;
    const len = Math.hypot(nx, ny);
    if (len < 1e-9) continue;
    axes.push([nx / len, ny / len]);
  }
  return axes;
}

const center = (s) => (s.type === 'circle' ? [s.x, s.y] : [s.cx, s.cy]);

// Minimum push that moves shape `a` out of shape `b`: { nx, ny, depth } (n points from b to a), or null.
export function collide(a, b) {
  if (!aabbOverlap(a.aabb, b.aabb)) return null;
  if (a.type === 'circle' && b.type === 'circle') {
    let dx = a.x - b.x, dy = a.y - b.y;
    const d = Math.hypot(dx, dy);
    const depth = a.r + b.r - d;
    if (depth <= EPS) return null;
    if (d < 1e-9) { dx = 0; dy = -1; } else { dx /= d; dy /= d; }
    return { nx: dx, ny: dy, depth };
  }
  const axes = [];
  if (a.type === 'poly') axes.push(...axesOf(a.pts));
  if (b.type === 'poly') axes.push(...axesOf(b.pts));
  // Circle vs polygon: also test the axis toward the polygon's closest corner.
  const circle = a.type === 'circle' ? a : b.type === 'circle' ? b : null;
  if (circle) {
    const poly = circle === a ? b : a;
    let best = null, bestD = Infinity;
    for (const [x, y] of poly.pts) { const d = (x - circle.x) ** 2 + (y - circle.y) ** 2; if (d < bestD) { bestD = d; best = [x, y]; } }
    const dx = best[0] - circle.x, dy = best[1] - circle.y, len = Math.hypot(dx, dy);
    if (len > 1e-9) axes.push([dx / len, dy / len]);
  }
  const proj = (s, nx, ny) => (s.type === 'circle'
    ? [s.x * nx + s.y * ny - s.r, s.x * nx + s.y * ny + s.r]
    : project(s.pts, nx, ny));

  let depth = Infinity, nx = 0, ny = 0;
  for (const [ax, ay] of axes) {
    const [a0, a1] = proj(a, ax, ay);
    const [b0, b1] = proj(b, ax, ay);
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (overlap <= EPS) return null;
    if (overlap < depth) { depth = overlap; nx = ax; ny = ay; }
  }
  const [ca0, ca1] = center(a), [cb0, cb1] = center(b);
  if ((ca0 - cb0) * nx + (ca1 - cb1) * ny < 0) { nx = -nx; ny = -ny; }
  return { nx, ny, depth };
}

export function pointInShape(s, x, y) {
  if (s.type === 'circle') return (x - s.x) ** 2 + (y - s.y) ** 2 <= s.r * s.r;
  const { x0, y0, x1, y1 } = s.aabb;
  if (x < x0 || x > x1 || y < y0 || y > y1) return false;
  let inside = false;
  const p = s.pts;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

// Draw hitboxes of an object (ctx already in world coordinates). `px` = one screen pixel in world units.
export function drawHitboxes(ctx, obj, size, px = 1, { only = null } = {}) {
  for (const hb of hitboxesOf(obj, size)) {
    if (only && hb.id !== only) continue;
    const st = KIND_STYLE[hb.kind] || KIND_STYLE.solid;
    const s = worldShape(obj, hb);
    ctx.save();
    ctx.globalAlpha = hb.enabled === false ? 0.35 : 1;
    ctx.beginPath();
    if (s.type === 'circle') ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
    else { s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
    ctx.fillStyle = st.color + '33';
    ctx.fill();
    if (st.stripes) {
      ctx.save();
      ctx.clip();
      ctx.beginPath();
      const { x0, y0, x1, y1 } = s.aabb;
      const gap = 10 * px;
      for (let d = x0 - (y1 - y0); d < x1; d += gap) { ctx.moveTo(d, y1); ctx.lineTo(d + (y1 - y0), y0); }
      ctx.strokeStyle = st.color + '88';
      ctx.lineWidth = 3 * px;
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      if (s.type === 'circle') ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      else { s.pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath(); }
    }
    ctx.setLineDash(st.dash.map((d) => d * px));
    ctx.lineWidth = 2 * px;
    ctx.strokeStyle = st.color;
    ctx.stroke();
    ctx.restore();
  }
}
