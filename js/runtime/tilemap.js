// Tile grids (Mario levels, Tetris boards…). A cell holds a tile number of the tileset,
// or a terrain ("t:<id>") whose real tile is chosen from its neighbours:
//   - 'top'    : 2 tiles [top, inside]  → grass on top, earth below
//   - 'blob16' : 16 tiles, chosen by which sides (up 1, right 2, down 4, left 8) have the same terrain
// Collision kinds per tile: none, solid, slopeR (◢ rises to the right), slopeL (◣), oneway, spikes.

export const COLLISIONS = ['none', 'solid', 'slopeR', 'slopeL', 'oneway', 'spikes'];

export const key = (c, r) => `${c},${r}`;
export const parseKey = (k) => k.split(',').map(Number);

export function tilesetOf(project, tm) {
  return project.tilesets?.find((t) => t.id === tm.tileset) || null;
}

// Real tile index shown at (c, r), or -1 when empty.
export function resolveTile(tm, ts, c, r) {
  const v = tm.cells[key(c, r)];
  if (v == null) return -1;
  if (typeof v === 'number') return v;
  const id = v.slice(2);
  const terrain = ts?.terrains.find((x) => x.id === id);
  if (!terrain || !terrain.tiles.length) return -1;
  const same = (dc, dr) => tm.cells[key(c + dc, r + dr)] === v;
  if (terrain.mode === 'top') return same(0, -1) ? terrain.tiles[1] ?? terrain.tiles[0] : terrain.tiles[0];
  if (terrain.mode === 'blob16') {
    const mask = (same(0, -1) ? 1 : 0) | (same(1, 0) ? 2 : 0) | (same(0, 1) ? 4 : 0) | (same(-1, 0) ? 8 : 0);
    return terrain.tiles[mask] ?? terrain.tiles[0];
  }
  return terrain.tiles[0];
}

export function collisionAt(tm, ts, c, r) {
  const i = resolveTile(tm, ts, c, r);
  return i < 0 ? 'none' : ts?.tiles[i]?.c || 'none';
}

// Draw the tiles visible in `view` = { x0, y0, x1, y1 } (world units).
export function drawTilemap(ctx, project, tm, getImage, view) {
  const ts = tilesetOf(project, tm);
  const img = ts && getImage(ts.image);
  const S = ts?.tileSize || 32;
  const c0 = Math.floor(view.x0 / S) - 1, c1 = Math.ceil(view.x1 / S) + 1;
  const r0 = Math.floor(view.y0 / S) - 1, r1 = Math.ceil(view.y1 / S) + 1;
  const many = (c1 - c0) * (r1 - r0) > Object.keys(tm.cells).length;
  const draw = (c, r) => {
    const i = resolveTile(tm, ts, c, r);
    if (i < 0) return;
    if (img) ctx.drawImage(img, (i % ts.cols) * S, Math.floor(i / ts.cols) * S, S, S, c * S, r * S, S + 0.01, S + 0.01);
    else { ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.fillRect(c * S, r * S, S, S); }
  };
  // Walk whichever is smaller: the screen or the list of painted cells.
  if (many) {
    for (const k of Object.keys(tm.cells)) {
      const [c, r] = parseKey(k);
      if (c >= c0 && c <= c1 && r >= r0 && r <= r1) draw(c, r);
    }
  } else {
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (tm.cells[key(c, r)] != null) draw(c, r);
  }
}

// Collision shapes of the tiles touching a box: [{ shape, kind, oneway }]
export function tileShapesIn(tm, ts, box) {
  const S = ts?.tileSize || 32;
  const out = [];
  const c0 = Math.floor(box.x0 / S), c1 = Math.floor((box.x1 - 0.001) / S);
  const r0 = Math.floor(box.y0 / S), r1 = Math.floor((box.y1 - 0.001) / S);
  if ((c1 - c0 + 1) * (r1 - r0 + 1) > 4000) return out;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const kind = collisionAt(tm, ts, c, r);
      if (kind === 'none') continue;
      const x0 = c * S, y0 = r * S, x1 = x0 + S, y1 = y0 + S;
      let pts;
      if (kind === 'slopeR') pts = [[x0, y1], [x1, y0], [x1, y1]];
      else if (kind === 'slopeL') pts = [[x0, y0], [x1, y1], [x0, y1]];
      else if (kind === 'spikes') pts = [[x0, y0 + S * 0.4], [x1, y0 + S * 0.4], [x1, y1], [x0, y1]];
      else pts = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
      let cx = 0, cy = 0;
      for (const [x, y] of pts) { cx += x; cy += y; }
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      out.push({
        kind: kind === 'spikes' ? 'hurt' : 'solid',
        oneway: kind === 'oneway',
        shape: { type: 'poly', pts, cx: cx / pts.length, cy: cy / pts.length, aabb: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } },
      });
    }
  }
  return out;
}

// Falling-blocks helpers.
export function rowFull(tm, r) {
  if (!tm.width) return false;
  for (let c = 0; c < tm.width; c++) if (tm.cells[key(c, r)] == null) return false;
  return true;
}

// Remove row r; every row above falls down by one.
export function clearRow(tm, r) {
  const next = {};
  for (const [k, v] of Object.entries(tm.cells)) {
    const [c, rr] = parseKey(k);
    if (rr === r) continue;
    next[key(c, rr < r ? rr + 1 : rr)] = v;
  }
  tm.cells = next;
}
