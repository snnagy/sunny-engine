// Polygon helpers for hitboxes: outline from pixels (contour tracing), simplification
// (Douglas–Peucker), and cutting any simple polygon into convex pieces (ear clipping +
// Hertel–Mehlhorn) so the SAT collision test can use them. Used by the editor; the
// game only reads the saved pieces.

// ---------- Basics ----------

export function area(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) a += (pts[j][0] + pts[i][0]) * (pts[j][1] - pts[i][1]);
  return a / 2; // < 0: clockwise on screen (y down)
}

const cross = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);

export function isConvex(pts) {
  let sign = 0;
  for (let i = 0; i < pts.length; i++) {
    const c = cross(pts[i], pts[(i + 1) % pts.length], pts[(i + 2) % pts.length]);
    if (Math.abs(c) < 1e-9) continue;
    if (!sign) sign = Math.sign(c);
    else if (Math.sign(c) !== sign) return false;
  }
  return true;
}

// Remove points that sit on a straight line between their neighbours.
export function removeCollinear(pts) {
  const out = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[(i - 1 + pts.length) % pts.length], c = pts[i], n = pts[(i + 1) % pts.length];
    if (Math.abs(cross(p, c, n)) > 1e-6) out.push(c);
  }
  return out.length >= 3 ? out : pts;
}

// ---------- Outline from an alpha mask ----------

// mask: Uint8Array (1 = solid), w × h. Returns the outline of the biggest blob as
// pixel-corner points, or null.
export function traceLargestBlob(mask, w, h) {
  // 1. Find the biggest connected blob.
  const label = new Int32Array(w * h);
  let best = 0, bestSize = 0, next = 0;
  const stack = [];
  for (let i = 0; i < w * h; i++) {
    if (!mask[i] || label[i]) continue;
    next++;
    let size = 0;
    stack.push(i);
    label[i] = next;
    while (stack.length) {
      const k = stack.pop();
      size++;
      const x = k % w, y = (k / w) | 0;
      if (x > 0 && mask[k - 1] && !label[k - 1]) { label[k - 1] = next; stack.push(k - 1); }
      if (x < w - 1 && mask[k + 1] && !label[k + 1]) { label[k + 1] = next; stack.push(k + 1); }
      if (y > 0 && mask[k - w] && !label[k - w]) { label[k - w] = next; stack.push(k - w); }
      if (y < h - 1 && mask[k + w] && !label[k + w]) { label[k + w] = next; stack.push(k + w); }
    }
    if (size > bestSize) { bestSize = size; best = next; }
  }
  if (!best) return null;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && label[y * w + x] === best;

  // 2. Walk along the blob's outer edge on the grid of pixel corners (marching squares).
  let sx = -1, sy = -1;
  outer: for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(x, y)) { sx = x; sy = y; break outer; }
  // Corner (x, y) is the top-left corner of pixel (x, y). Cell code from the 4 pixels around a corner.
  const code = (x, y) => (solid(x - 1, y - 1) ? 1 : 0) | (solid(x, y - 1) ? 2 : 0) | (solid(x, y) ? 4 : 0) | (solid(x - 1, y) ? 8 : 0);
  const pts = [];
  let x = sx, y = sy, dir = 0; // 0 right, 1 down, 2 left, 3 up
  const DX = [1, 0, -1, 0], DY = [0, 1, 0, -1];
  const limit = 4 * (w + 1) * (h + 1);
  for (let n = 0; n < limit; n++) {
    const c = code(x, y);
    let nd;
    // Keep the solid area on the right-hand side while walking (clockwise on screen).
    // Bits: 1 top-left, 2 top-right, 4 bottom-right, 8 bottom-left pixel is solid.
    switch (c) {
      case 4: case 12: case 13: nd = 0; break;           // go right
      case 2: case 6: case 14: nd = 3; break;            // go up
      case 1: case 3: case 7: nd = 2; break;             // go left
      case 8: case 9: case 11: nd = 1; break;            // go down
      case 5: nd = dir === 1 ? 2 : 0; break;             // diagonal pixels: stay with
      case 10: nd = dir === 0 ? 1 : 3; break;            // the one we were following
      default: nd = dir;
    }
    if (nd !== dir || !pts.length) pts.push([x, y]);
    dir = nd;
    x += DX[dir];
    y += DY[dir];
    if (x === sx && y === sy) break;
  }
  return pts.length >= 3 ? pts : null;
}

// ---------- Simplify ----------

function dpOpen(pts, eps) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts[pts.length - 1]];
  const len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1e-9;
  let max = -1, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const d = Math.abs(cross(a, b, pts[i])) / len;
    if (d > max) { max = d; idx = i; }
  }
  if (max <= eps) return [a, b];
  const left = dpOpen(pts.slice(0, idx + 1), eps);
  const right = dpOpen(pts.slice(idx), eps);
  return [...left.slice(0, -1), ...right];
}

// Douglas–Peucker on a closed outline. Grows the tolerance until at most `maxPoints` remain.
export function simplifyClosed(pts, eps = 1, maxPoints = 32) {
  let far = 0, fd = -1;
  for (let i = 1; i < pts.length; i++) {
    const d = (pts[i][0] - pts[0][0]) ** 2 + (pts[i][1] - pts[0][1]) ** 2;
    if (d > fd) { fd = d; far = i; }
  }
  let out = pts;
  for (let e = eps; e < 1e4; e *= 1.4) {
    const a = dpOpen(pts.slice(0, far + 1), e);
    const b = dpOpen([...pts.slice(far), pts[0]], e);
    out = removeCollinear([...a.slice(0, -1), ...b.slice(0, -1)]);
    if (out.length <= maxPoints) break;
  }
  return out;
}

// ---------- Convex pieces ----------

function pointInTri(p, a, b, c) {
  const d1 = cross(a, b, p), d2 = cross(b, c, p), d3 = cross(c, a, p);
  const neg = d1 < 0 || d2 < 0 || d3 < 0, pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}

// Ear clipping. Returns triangles as index triples into `pts`.
function triangulate(pts) {
  const n = pts.length;
  const idx = [...Array(n).keys()];
  if (area(pts) > 0) idx.reverse(); // walk clockwise on screen: convex corners then have cross > 0
  const tris = [];
  let guard = 0;
  while (idx.length > 3 && guard++ < 5000) {
    let clipped = false;
    for (let i = 0; i < idx.length; i++) {
      const ia = idx[(i - 1 + idx.length) % idx.length], ib = idx[i], ic = idx[(i + 1) % idx.length];
      const a = pts[ia], b = pts[ib], c = pts[ic];
      if (cross(a, b, c) <= 1e-9) continue; // reflex or flat corner
      let inside = false;
      for (const j of idx) {
        if (j === ia || j === ib || j === ic) continue;
        if (pointInTri(pts[j], a, b, c)) { inside = true; break; }
      }
      if (inside) continue;
      tris.push([ia, ib, ic]);
      idx.splice(i, 1);
      clipped = true;
      break;
    }
    if (!clipped) break; // not a simple polygon: give up on the rest
  }
  if (idx.length === 3) tris.push([...idx]);
  return tris;
}

// Merge triangles into as few convex pieces as possible (Hertel–Mehlhorn).
export function convexParts(points) {
  const pts = removeCollinear(points);
  if (pts.length < 3) return [];
  if (isConvex(pts)) return [pts.map((p) => [...p])];
  let polys = triangulate(pts);
  let merged = true;
  while (merged) {
    merged = false;
    outer: for (let i = 0; i < polys.length; i++) {
      for (let j = i + 1; j < polys.length; j++) {
        const A = polys[i], B = polys[j];
        for (let ai = 0; ai < A.length; ai++) {
          const a0 = A[ai], a1 = A[(ai + 1) % A.length];
          const bi = B.findIndex((v, k) => v === a1 && B[(k + 1) % B.length] === a0);
          if (bi < 0) continue;
          // Shared edge a0→a1 in A is a1→a0 in B: stitch B's other vertices in between.
          const rest = [];
          for (let k = 2; k < B.length; k++) rest.push(B[(bi + k) % B.length]);
          const cand = [...A.slice(0, ai + 1), ...rest, ...A.slice(ai + 1)];
          if (isConvex(cand.map((v) => pts[v]))) {
            polys[i] = cand;
            polys.splice(j, 1);
            merged = true;
            break outer;
          }
        }
      }
    }
  }
  return polys.map((poly) => poly.map((v) => [...pts[v]]));
}

// ---------- Ready-made shapes ----------

// Outline of the opaque pixels of an image, in image pixels centered on the image
// (the hitbox coordinate system). Returns { points, parts } or null.
export function autoContour(img, { maxPoints = 24 } = {}) {
  const W = img.naturalWidth || img.width, H = img.naturalHeight || img.height;
  if (!W || !H) return null;
  const k = Math.min(1, 160 / Math.max(W, H));
  const w = Math.max(2, Math.round(W * k)), h = Math.max(2, Math.round(H * k));
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const cx = c.getContext('2d', { willReadFrequently: true });
  cx.drawImage(img, 0, 0, w, h);
  let data;
  try { data = cx.getImageData(0, 0, w, h).data; } catch { return null; }
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = data[i * 4 + 3] > 40 ? 1 : 0;
  const outline = traceLargestBlob(mask, w, h);
  if (!outline) return null;
  const simple = simplifyClosed(outline, 1, maxPoints);
  const sx = W / w, sy = H / h;
  const points = simple.map(([x, y]) => [Math.round(x * sx - W / 2), Math.round(y * sy - H / 2)]);
  const parts = convexParts(points);
  return parts.length ? { points, parts } : null;
}
