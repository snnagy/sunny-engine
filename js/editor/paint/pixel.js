// Pixel mode: a small grid of pixels (16 to 256 wide), shown big with a grid, for pixel art.
// The picture's center is the costume center.

export const PIXEL_TOOLS = ['brush', 'eraser', 'line', 'rect', 'ellipse', 'fill', 'picker', 'move'];
export const PIXEL_SIZES = [16, 24, 32, 48, 64, 96, 128, 192, 256];

function hexToRgba(hex) {
  if (!hex || hex === 'none') return [0, 0, 0, 0];
  const n = parseInt(hex.slice(1, 7), 16);
  return [n >> 16, (n >> 8) & 255, n & 255, 255];
}

export function createPixelMode(host, state, hooks) {
  const view = document.createElement('canvas');
  view.className = 'paint-canvas-el pixel';
  host.append(view);
  const vctx = view.getContext('2d');

  let W = 32, H = 32;
  let img = document.createElement('canvas');      // the real picture
  img.width = W; img.height = H;
  let ictx = img.getContext('2d', { willReadFrequently: true });
  let zoom = 12, ox = 0, oy = 0;                     // screen offset of pixel (0,0)
  let preview = null;                                // shape being drawn (ImageData copy shown over)
  let onion = null;
  let drag = null;
  let spaceDown = false;

  function resizeView() {
    const r = host.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    view.width = Math.max(1, Math.round(r.width * dpr));
    view.height = Math.max(1, Math.round(r.height * dpr));
    view.style.width = r.width + 'px';
    view.style.height = r.height + 'px';
    draw();
  }

  function fit() {
    const r = host.getBoundingClientRect();
    zoom = Math.max(1, Math.floor(Math.min((r.width - 40) / W, (r.height - 40) / H)));
    ox = Math.round((r.width - W * zoom) / 2);
    oy = Math.round((r.height - H * zoom) / 2);
    draw();
  }

  function draw() {
    const dpr = window.devicePixelRatio || 1;
    vctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const dark = document.documentElement.dataset.theme === 'dark';
    vctx.fillStyle = dark ? '#14100C' : '#FBEBCB';
    vctx.fillRect(0, 0, view.width, view.height);
    // checkerboard under the picture
    const c1 = dark ? '#2a231c' : '#ffffff', c2 = dark ? '#332a22' : '#f1e9dc';
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      vctx.fillStyle = ((x >> 1) + (y >> 1)) % 2 ? c2 : c1;
      vctx.fillRect(ox + x * zoom, oy + y * zoom, zoom, zoom);
    }
    vctx.imageSmoothingEnabled = false;
    if (onion) { vctx.globalAlpha = 0.3; vctx.drawImage(onion, ox + (W - onion.width) / 2 * zoom, oy + (H - onion.height) / 2 * zoom, onion.width * zoom, onion.height * zoom); vctx.globalAlpha = 1; }
    vctx.drawImage(preview || img, ox, oy, W * zoom, H * zoom);
    if (zoom >= 6) {
      vctx.strokeStyle = dark ? 'rgba(255,255,255,.08)' : 'rgba(80,50,10,.12)';
      vctx.lineWidth = 1;
      vctx.beginPath();
      for (let x = 0; x <= W; x++) { vctx.moveTo(ox + x * zoom + 0.5, oy); vctx.lineTo(ox + x * zoom + 0.5, oy + H * zoom); }
      for (let y = 0; y <= H; y++) { vctx.moveTo(ox, oy + y * zoom + 0.5); vctx.lineTo(ox + W * zoom, oy + y * zoom + 0.5); }
      vctx.stroke();
    }
    // center guides
    vctx.strokeStyle = '#FF7A1A';
    vctx.lineWidth = 2;
    vctx.strokeRect(ox - 1, oy - 1, W * zoom + 2, H * zoom + 2);
    vctx.beginPath();
    vctx.moveTo(ox + (W / 2) * zoom - 8, oy + (H / 2) * zoom); vctx.lineTo(ox + (W / 2) * zoom + 8, oy + (H / 2) * zoom);
    vctx.moveTo(ox + (W / 2) * zoom, oy + (H / 2) * zoom - 8); vctx.lineTo(ox + (W / 2) * zoom, oy + (H / 2) * zoom + 8);
    vctx.stroke();
  }

  const cell = (e) => {
    const r = view.getBoundingClientRect();
    return [Math.floor((e.clientX - r.left - ox) / zoom), Math.floor((e.clientY - r.top - oy) / zoom)];
  };

  // ---------- Pixel operations ----------

  function plot(ctx, x, y, rgba, size = 1) {
    const h = Math.floor(size / 2);
    const xs = state.mirror ? [x, W - 1 - x] : [x];
    for (const px of xs) {
      if (rgba[3] === 0) ctx.clearRect(px - h, y - h, size, size);
      else { ctx.fillStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3] / 255})`; ctx.fillRect(px - h, y - h, size, size); }
    }
  }

  function lineOn(ctx, x0, y0, x1, y1, rgba, size) {
    let dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1, err = dx + dy;
    for (;;) {
      plot(ctx, x0, y0, rgba, size);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }

  function rectOn(ctx, x0, y0, x1, y1, rgba, filled) {
    const [a, b] = [Math.min(x0, x1), Math.max(x0, x1)], [c, d] = [Math.min(y0, y1), Math.max(y0, y1)];
    if (filled) { for (let y = c; y <= d; y++) lineOn(ctx, a, y, b, y, rgba, 1); return; }
    lineOn(ctx, a, c, b, c, rgba, 1); lineOn(ctx, a, d, b, d, rgba, 1);
    lineOn(ctx, a, c, a, d, rgba, 1); lineOn(ctx, b, c, b, d, rgba, 1);
  }

  function ellipseOn(ctx, x0, y0, x1, y1, rgba, filled) {
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, rx = Math.abs(x1 - x0) / 2 + 0.5, ry = Math.abs(y1 - y0) / 2 + 0.5;
    for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
      for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
        const d = ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2;
        const inside = d <= 1;
        const edge = inside && (((x + 1 - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1 || ((x - 1 - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 > 1
          || ((x - cx) / rx) ** 2 + ((y + 1 - cy) / ry) ** 2 > 1 || ((x - cx) / rx) ** 2 + ((y - 1 - cy) / ry) ** 2 > 1);
        if (filled ? inside : edge) plot(ctx, x, y, rgba, 1);
      }
    }
  }

  function floodFill(x, y, rgba) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const data = ictx.getImageData(0, 0, W, H);
    const px = data.data;
    const i0 = (y * W + x) * 4;
    const target = [px[i0], px[i0 + 1], px[i0 + 2], px[i0 + 3]];
    if (target.every((v, k) => v === rgba[k])) return;
    const same = (i) => px[i] === target[0] && px[i + 1] === target[1] && px[i + 2] === target[2] && px[i + 3] === target[3];
    const stack = [[x, y]];
    while (stack.length) {
      const [cx, cy] = stack.pop();
      if (cx < 0 || cy < 0 || cx >= W || cy >= H) continue;
      const i = (cy * W + cx) * 4;
      if (!same(i)) continue;
      px[i] = rgba[0]; px[i + 1] = rgba[1]; px[i + 2] = rgba[2]; px[i + 3] = rgba[3];
      stack.push([cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]);
    }
    ictx.putImageData(data, 0, 0);
  }

  const color = () => hexToRgba(state.fill === 'none' ? '#000000' : state.fill);
  const clear = [0, 0, 0, 0];
  const size = () => Math.max(1, Math.min(8, Math.round(state.brushSize / 4)));

  function startPreview() {
    preview = document.createElement('canvas');
    preview.width = W; preview.height = H;
    return preview.getContext('2d');
  }

  // ---------- Pointer ----------

  view.addEventListener('pointerdown', (e) => {
    try { view.setPointerCapture(e.pointerId); } catch { /* pointer already gone */ }
    if (e.button === 1 || spaceDown) { drag = { pan: true, x: e.clientX, y: e.clientY, ox, oy }; return; }
    if (e.button !== 0) return;
    const [x, y] = cell(e);
    const t = state.tool;
    if (t === 'fill') { floodFill(x, y, color()); draw(); hooks.onChange('fill'); return; }
    if (t === 'picker') {
      if (x >= 0 && y >= 0 && x < W && y < H) {
        const p = ictx.getImageData(x, y, 1, 1).data;
        if (p[3]) hooks.onPick('#' + [p[0], p[1], p[2]].map((v) => v.toString(16).padStart(2, '0')).join(''));
      }
      return;
    }
    if (t === 'brush' || t === 'eraser') {
      plot(ictx, x, y, t === 'eraser' ? clear : color(), size());
      drag = { t, last: [x, y] };
      draw();
      return;
    }
    if (t === 'move') { drag = { t, start: [x, y], data: ictx.getImageData(0, 0, W, H) }; return; }
    drag = { t, start: [x, y], filled: e.shiftKey };
  });

  view.addEventListener('pointermove', (e) => {
    if (!drag) return;
    if (drag.pan) { ox = drag.ox + e.clientX - drag.x; oy = drag.oy + e.clientY - drag.y; draw(); return; }
    const [x, y] = cell(e);
    if (drag.t === 'brush' || drag.t === 'eraser') {
      lineOn(ictx, drag.last[0], drag.last[1], x, y, drag.t === 'eraser' ? clear : color(), size());
      drag.last = [x, y];
    } else if (drag.t === 'move') {
      ictx.clearRect(0, 0, W, H);
      ictx.putImageData(drag.data, x - drag.start[0], y - drag.start[1]);
    } else {
      const pc = startPreview();
      pc.drawImage(img, 0, 0);
      const [x0, y0] = drag.start;
      if (drag.t === 'line') lineOn(pc, x0, y0, x, y, color(), size());
      if (drag.t === 'rect') rectOn(pc, x0, y0, x, y, color(), e.shiftKey);
      if (drag.t === 'ellipse') ellipseOn(pc, x0, y0, x, y, color(), e.shiftKey);
      drag.end = [x, y];
      drag.filled = e.shiftKey;
    }
    draw();
  });

  view.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (d.pan) return;
    if (preview) { ictx.clearRect(0, 0, W, H); ictx.drawImage(preview, 0, 0); preview = null; }
    draw();
    hooks.onChange(d.t);
  });

  view.addEventListener('wheel', (e) => {
    e.preventDefault();
    const r = view.getBoundingClientRect();
    const mx = e.clientX - r.left, my = e.clientY - r.top;
    const nz = Math.max(1, Math.min(64, Math.round(zoom * (e.deltaY < 0 ? 1.25 : 0.8)) || 1));
    if (nz === zoom) return;
    ox = Math.round(mx - ((mx - ox) * nz) / zoom);
    oy = Math.round(my - ((my - oy) * nz) / zoom);
    zoom = nz;
    draw();
  }, { passive: false });

  new ResizeObserver(resizeView).observe(host);

  // ---------- Content ----------

  function setSize(w, h, { keep = true } = {}) {
    const old = img;
    W = w; H = h;
    img = document.createElement('canvas');
    img.width = W; img.height = H;
    ictx = img.getContext('2d', { willReadFrequently: true });
    ictx.imageSmoothingEnabled = false;
    if (keep) ictx.drawImage(old, Math.round((W - old.width) / 2), Math.round((H - old.height) / 2));
    fit();
  }

  return {
    kind: 'pixel',
    tools: PIXEL_TOOLS,
    async load({ image }) {
      if (image) {
        const w = Math.min(256, image.naturalWidth || image.width), h = Math.min(256, image.naturalHeight || image.height);
        setSize(w, h, { keep: false });
        ictx.imageSmoothingEnabled = false;
        ictx.drawImage(image, 0, 0, w, h);
      } else setSize(32, 32, { keep: false });
      resizeView();
      fit();
    },
    snapshot: () => ({ w: W, h: H, data: ictx.getImageData(0, 0, W, H) }),
    restore(s) { if (s.w !== W || s.h !== H) setSize(s.w, s.h, { keep: false }); ictx.putImageData(s.data, 0, 0); draw(); },
    async exportImage() {
      const blob = await new Promise((res) => img.toBlob(res, 'image/png'));
      return { blob, width: W, height: H, source: { kind: 'pixel' } };
    },
    action(name) {
      if (name === 'flipH' || name === 'flipV') {
        const c = document.createElement('canvas'); c.width = W; c.height = H;
        const cx = c.getContext('2d');
        cx.translate(name === 'flipH' ? W : 0, name === 'flipV' ? H : 0);
        cx.scale(name === 'flipH' ? -1 : 1, name === 'flipV' ? -1 : 1);
        cx.drawImage(img, 0, 0);
        ictx.clearRect(0, 0, W, H); ictx.drawImage(c, 0, 0);
        draw(); hooks.onChange(name);
      } else if (name === 'clear') { ictx.clearRect(0, 0, W, H); draw(); hooks.onChange(name); }
    },
    nudge(dx, dy) {
      const d = ictx.getImageData(0, 0, W, H);
      ictx.clearRect(0, 0, W, H); ictx.putImageData(d, dx, dy);
      draw(); hooks.onChange('nudge');
      return true;
    },
    size: () => [W, H],
    setSize(w, h) { setSize(w, h); hooks.onChange('size'); },
    fit,
    zoom(dir) { zoom = Math.max(1, Math.min(64, Math.round(zoom * (dir > 0 ? 1.25 : 0.8)) || 1)); fit(); },
    setTool(name) { state.tool = name; },
    key() {},
    setSpace(on) { spaceDown = on; view.style.cursor = on ? 'grab' : ''; },
    setOnion(i) { onion = i; draw(); },
    refreshBackground: draw,
    hasSelection: () => false,
    selectionInfo: () => ({ count: 0 }),
    layers: null,
    destroy() { view.remove(); },
    // The current picture as a canvas (to switch to vector mode).
    canvas: () => img,
  };
}
