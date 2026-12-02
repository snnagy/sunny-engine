// Vector drawing mode, built on Paper.js. The costume's center is the origin (0, 0),
// shown by a small cross: the drawing is exported around it so the object never jumps.
//
// Negative shapes (the ⊖ tool): an item with data.negative = true.
//  - on its own it is just shown faded and dashed (it carves nothing, and isn't exported);
//  - inside a group it carves the shapes of that group (blend mode destination-out in an
//    isolated group), so you can still move the hole around. "Apply" makes it permanent.

const GRID = 8;

export const VECTOR_TOOLS = ['select', 'reshape', 'brush', 'eraser', 'rect', 'ellipse', 'line', 'polygon', 'text', 'fill', 'picker'];

export function createVectorMode(host, state, hooks) {
  const paper = window.paper;
  const canvas = document.createElement('canvas');
  canvas.className = 'paint-canvas-el';
  canvas.setAttribute('resize', 'true');
  host.append(canvas);

  const scope = new paper.PaperScope();
  scope.setup(canvas);
  const { Path, Point, Rectangle, Group, Layer, PointText, Raster, Color, CompoundPath } = scope;
  const project = scope.project;
  const view = scope.view;

  // Layers: background (checkerboard + guides), the user's drawing layers, the UI overlay.
  const bgLayer = project.activeLayer;
  bgLayer.name = '__bg';
  bgLayer.locked = true;
  let drawLayers = [new Layer({ name: hooks.layerName(1) })];
  let current = drawLayers[0];
  const uiLayer = new Layer({ name: '__ui' });
  uiLayer.locked = true;
  current.activate();

  const isUi = (l) => l === bgLayer || l === uiLayer;
  let selection = [];
  let onion = null;

  // ---------- Background ----------

  function drawBackground() {
    bgLayer.removeChildren();
    bgLayer.activate();
    const b = view.bounds.expand(40 / view.zoom);
    // (the checkerboard is drawn by CSS behind the transparent canvas)
    if (onion) {
      const o = onion.clone();
      o.opacity = 0.3;
      bgLayer.addChild(o);
    }
    if (state.snap) {
      const g = new Group();
      for (let x = Math.floor(b.left / GRID) * GRID; x < b.right; x += GRID) g.addChild(new Path.Line({ from: [x, b.top], to: [x, b.bottom] }));
      for (let y = Math.floor(b.top / GRID) * GRID; y < b.bottom; y += GRID) g.addChild(new Path.Line({ from: [b.left, y], to: [b.right, y] }));
      g.strokeColor = new Color(0.5, 0.4, 0.3, 0.15);
      g.strokeWidth = 1 / view.zoom;
    }
    // center cross: the costume's center
    const s = 10 / view.zoom;
    const cross = new Group([new Path.Line({ from: [-s, 0], to: [s, 0] }), new Path.Line({ from: [0, -s], to: [0, s] })]);
    cross.strokeColor = '#FF7A1A';
    cross.strokeWidth = 2 / view.zoom;
    current.activate();
  }

  // ---------- Helpers ----------

  const snapPt = (p) => (state.snap ? new Point(Math.round(p.x / GRID) * GRID, Math.round(p.y / GRID) * GRID) : p);
  const tol = () => 8 / view.zoom;

  function fillColor(bounds) {
    if (state.fill === 'none') return null;
    if (state.gradient === 'solid' || !bounds) return state.fill;
    const radial = state.gradient === 'radial';
    return {
      gradient: { stops: [state.fill, state.fill2], radial },
      origin: radial ? bounds.center : bounds.leftCenter,
      destination: radial ? bounds.rightCenter : bounds.rightCenter.add([0.0001, 0]),
    };
  }
  const strokeStyle = () => (state.stroke === 'none' || state.strokeWidth <= 0 ? { strokeColor: null } : { strokeColor: state.stroke, strokeWidth: state.strokeWidth });

  function topItem(item) {
    while (item && item.parent && !(item.parent instanceof Layer)) item = item.parent;
    return item;
  }

  function hitItem(point, opts = { fill: true, stroke: true, tolerance: tol() }) {
    const res = project.hitTest(point, { ...opts, match: (h) => !isUi(h.item.layer) && h.item.layer?.visible !== false });
    return res || null;
  }

  function allDrawn() {
    return drawLayers.flatMap((l) => l.getItems({ recursive: true, match: (i) => i.parent === l || i.parent instanceof Group }));
  }

  function changed(label = 'edit') {
    refreshNegatives();
    drawSelection();
    hooks.onChange(label);
  }

  // ---------- Negative shapes ----------

  function refreshNegatives() {
    for (const layer of drawLayers) {
      for (const it of layer.getItems({ recursive: true, match: (i) => i.data?.negative })) {
        const inGroup = it.parent instanceof Group && !(it.parent instanceof Layer);
        if (inGroup) {
          it.blendMode = 'destination-out';
          it.opacity = 1;
          it.parent.isolated = true;
        } else {
          it.blendMode = 'normal';
          it.opacity = 0.35;
        }
      }
      // groups without negatives no longer need isolation
      for (const g of layer.getItems({ recursive: true, class: Group })) {
        if (!g.children.some((c) => c.data?.negative)) g.isolated = false;
      }
    }
    drawNegativeOutlines();
  }

  let negOverlay = null;
  function drawNegativeOutlines() {
    negOverlay?.remove();
    uiLayer.activate();
    negOverlay = new Group();
    for (const layer of drawLayers) {
      if (!layer.visible) continue;
      for (const it of layer.getItems({ recursive: true, match: (i) => i.data?.negative })) {
        if (!(it instanceof Path || it instanceof CompoundPath)) continue;
        const c = it.clone({ insert: false });
        c.fillColor = null;
        c.blendMode = 'normal';
        c.opacity = 1;
        c.strokeColor = '#D8433B';
        c.strokeWidth = 2 / view.zoom;
        c.dashArray = [6 / view.zoom, 4 / view.zoom];
        negOverlay.addChild(c);
      }
    }
    current.activate();
  }

  function toggleNegative() {
    for (const it of selection) {
      const targets = it instanceof Group ? [] : [it];
      for (const t of targets) t.data.negative = !t.data.negative;
    }
    changed('negative');
  }

  // Make holes permanent: every positive shape of the group is cut by the negatives.
  function applyNegatives() {
    for (const g of selection.filter((s) => s instanceof Group)) {
      const negs = g.children.filter((c) => c.data?.negative && (c instanceof Path || c instanceof CompoundPath));
      if (!negs.length) continue;
      for (const child of [...g.children]) {
        if (child.data?.negative || !(child instanceof Path || child instanceof CompoundPath)) continue;
        let res = child;
        for (const n of negs) {
          const n2 = n.clone({ insert: false });
          n2.blendMode = 'normal';
          const next = res.subtract(n2, { insert: false });
          if (res !== child) res.remove();
          res = next;
        }
        res.data = { ...child.data };
        child.replaceWith(res);
      }
      negs.forEach((n) => n.remove());
      g.isolated = false;
    }
    changed('apply negative');
  }

  // ---------- Selection box ----------

  let selBox = null;
  function selectionBounds() {
    if (!selection.length) return null;
    return selection.reduce((b, it) => (b ? b.unite(it.bounds) : it.bounds.clone()), null);
  }

  function drawSelection() {
    selBox?.remove();
    selBox = null;
    selection = selection.filter((s) => s.parent);
    hooks.onSelection(selection);
    if (!selection.length) return;
    uiLayer.activate();
    const b = selectionBounds();
    const z = view.zoom;
    const rect = new Path.Rectangle({ rectangle: b, strokeColor: '#FF7A1A', strokeWidth: 1.5 / z, dashArray: [5 / z, 3 / z] });
    const handles = [b.topLeft, b.topRight, b.bottomRight, b.bottomLeft].map((p, i) => {
      const h = new Path.Rectangle({ point: p.subtract(5 / z), size: [10 / z, 10 / z], fillColor: 'white', strokeColor: '#FF7A1A', strokeWidth: 2 / z });
      h.data = { handle: 'corner', i };
      return h;
    });
    const top = b.topCenter.subtract([0, 26 / z]);
    const stem = new Path.Line({ from: b.topCenter, to: top, strokeColor: '#FF7A1A', strokeWidth: 1.5 / z });
    const rot = new Path.Circle({ center: top, radius: 7 / z, fillColor: '#FFB400', strokeColor: 'white', strokeWidth: 2 / z });
    rot.data = { handle: 'rotate' };
    selBox = new Group([rect, stem, ...handles, rot]);
    current.activate();
  }

  function select(items, add = false) {
    selection = add ? [...new Set([...selection, ...items])] : items;
    drawSelection();
  }

  function handleAt(point) {
    if (!selBox) return null;
    const res = uiLayer.hitTest(point, { fill: true, tolerance: 4 / view.zoom, match: (h) => h.item.data?.handle });
    return res?.item.data ?? null;
  }

  // ---------- Tools ----------

  const tools = {};
  let drag = null;

  // Select / move / scale / rotate
  tools.select = {
    down(e) {
      const hd = handleAt(e.point);
      const b = selectionBounds();
      if (hd && b) {
        if (hd.handle === 'rotate') drag = { type: 'rotate', center: b.center, last: e.point };
        else {
          const corners = [b.topLeft, b.topRight, b.bottomRight, b.bottomLeft];
          drag = { type: 'scale', anchor: corners[(hd.i + 2) % 4], corner: corners[hd.i], box: b.clone() };
        }
        return;
      }
      const hit = hitItem(e.point);
      if (hit) {
        const it = topItem(hit.item);
        if (!selection.includes(it)) select([it], e.modifiers.shift);
        else if (e.modifiers.shift) select(selection.filter((s) => s !== it));
        drag = { type: 'move', last: snapPt(e.point), moved: false };
        return;
      }
      if (!e.modifiers.shift) select([]);
      drag = { type: 'marquee', from: e.point };
    },
    drag(e) {
      if (!drag) return;
      if (drag.type === 'move') {
        const p = snapPt(e.point);
        const d = p.subtract(drag.last);
        if (!d.isZero()) { selection.forEach((it) => it.translate(d)); drag.last = p; drag.moved = true; drawSelection(); }
      } else if (drag.type === 'rotate') {
        const a0 = drag.last.subtract(drag.center).angle, a1 = e.point.subtract(drag.center).angle;
        let delta = a1 - a0;
        if (e.modifiers.shift) { drag.acc = (drag.acc || 0) + delta; delta = Math.round(drag.acc / 15) * 15 - (drag.applied || 0); drag.applied = (drag.applied || 0) + delta; }
        selection.forEach((it) => it.rotate(delta, drag.center));
        drag.last = e.point;
        drag.moved = true;
        drawSelection();
      } else if (drag.type === 'scale') {
        const { anchor, box } = drag;
        const p = snapPt(e.point);
        const w0 = box.width || 1, h0 = box.height || 1;
        let fx = Math.abs(p.x - anchor.x) / w0, fy = Math.abs(p.y - anchor.y) / h0;
        if (!e.modifiers.shift) fx = fy = Math.max(fx, fy);
        fx = Math.max(fx, 0.01); fy = Math.max(fy, 0.01);
        const cur = selectionBounds();
        const kx = (w0 * fx) / (cur.width || 1), ky = (h0 * fy) / (cur.height || 1);
        selection.forEach((it) => it.scale(kx, ky, anchor));
        drag.moved = true;
        drawSelection();
      } else if (drag.type === 'marquee') {
        drag.rect?.remove();
        uiLayer.activate();
        drag.rect = new Path.Rectangle({ from: drag.from, to: e.point, strokeColor: '#FF7A1A', strokeWidth: 1 / view.zoom, dashArray: [4 / view.zoom, 3 / view.zoom], fillColor: new Color(1, 0.6, 0.2, 0.08) });
        current.activate();
      }
    },
    up(e) {
      if (!drag) return;
      if (drag.type === 'marquee') {
        drag.rect?.remove();
        const r = new Rectangle(drag.from, e.point);
        if (r.width > 2 / view.zoom || r.height > 2 / view.zoom) {
          const items = drawLayers.filter((l) => l.visible && !l.locked).flatMap((l) => l.children.filter((c) => r.intersects(c.bounds)));
          select(items, e.modifiers.shift);
        }
      } else if (drag.moved) changed(drag.type);
      drag = null;
    },
  };

  // Reshape: edit the points of a path
  tools.reshape = {
    down(e) {
      const hit = project.hitTest(e.point, { segments: true, handles: true, stroke: true, fill: true, tolerance: tol(), match: (h) => !isUi(h.item.layer) && (h.item instanceof Path) });
      project.deselectAll();
      if (!hit) { drag = null; drawSelection(); return; }
      const path = hit.item;
      path.fullySelected = true;
      if (hit.type === 'segment') drag = { type: 'seg', seg: hit.segment };
      else if (hit.type === 'handle-in') drag = { type: 'hin', seg: hit.segment };
      else if (hit.type === 'handle-out') drag = { type: 'hout', seg: hit.segment };
      else if (hit.type === 'stroke' && hit.location) {
        const seg = path.insert(hit.location.index + 1, hit.point);
        drag = { type: 'seg', seg, moved: true };
      } else drag = { type: 'path', path, last: e.point };
    },
    drag(e) {
      if (!drag) return;
      drag.moved = true;
      if (drag.type === 'seg') drag.seg.point = snapPt(e.point);
      else if (drag.type === 'hin') drag.seg.handleIn = e.point.subtract(drag.seg.point);
      else if (drag.type === 'hout') drag.seg.handleOut = e.point.subtract(drag.seg.point);
      else if (drag.type === 'path') { drag.path.translate(e.point.subtract(drag.last)); drag.last = e.point; }
    },
    up() { if (drag?.moved) changed('reshape'); drag = null; },
    dbl(point) {
      const hit = project.hitTest(point, { segments: true, tolerance: tol(), match: (h) => !isUi(h.item.layer) && h.item instanceof Path });
      if (hit?.type === 'segment') {
        const path = hit.item;
        if (path.segments.length > (path.closed ? 3 : 2)) { hit.segment.remove(); changed('remove point'); }
      }
    },
    leave() { project.deselectAll(); },
  };

  // Brush strokes become filled shapes, so the eraser and fill bucket work on them.
  function strokeOutline(points, width) {
    const half = Math.max(0.5, width / 2);
    if (points.length < 2 || points[0].getDistance(points[points.length - 1]) < 0.5 && points.length < 4) {
      return new Path.Circle({ center: points[0], radius: half, insert: false });
    }
    const line = new Path({ segments: points, insert: false });
    line.simplify(Math.max(0.5, half / 6));
    const len = line.length;
    const left = [], right = [];
    const step = Math.max(0.75, half / 2);
    for (let s = 0; s <= len; s += step) {
      const p = line.getPointAt(s), n = line.getNormalAt(s);
      if (!p || !n) continue;
      left.push(p.add(n.multiply(half)));
      right.push(p.subtract(n.multiply(half)));
    }
    let shape = new Path({ segments: [...left, ...right.reverse()], closed: true, insert: false });
    shape = shape.unite(new Path.Circle({ center: line.firstSegment.point, radius: half, insert: false }), { insert: false });
    shape = shape.unite(new Path.Circle({ center: line.lastSegment.point, radius: half, insert: false }), { insert: false });
    return shape;
  }

  let livePath = null;
  tools.brush = {
    down(e) { drag = { pts: [e.point] }; livePath = new Path({ segments: [e.point], strokeColor: state.fill === 'none' ? '#000' : state.fill, strokeWidth: state.brushSize, strokeCap: 'round', strokeJoin: 'round' }); },
    drag(e) { if (!drag) return; drag.pts.push(e.point); livePath.add(e.point); },
    up() {
      if (!drag) return;
      livePath.remove();
      const shape = strokeOutline(drag.pts, state.brushSize);
      shape.fillColor = fillColor(shape.bounds) || '#000';
      current.addChild(shape);
      drag = null;
      changed('brush');
    },
  };

  tools.eraser = {
    down(e) { drag = { pts: [e.point] }; livePath = new Path({ segments: [e.point], strokeColor: new Color(1, 1, 1, 0.7), strokeWidth: state.brushSize, strokeCap: 'round', strokeJoin: 'round' }); uiLayer.addChild(livePath); },
    drag(e) { if (!drag) return; drag.pts.push(e.point); livePath.add(e.point); },
    up() {
      if (!drag) return;
      livePath.remove();
      const eraser = strokeOutline(drag.pts, state.brushSize);
      let did = false;
      for (const layer of drawLayers) {
        if (!layer.visible || layer.locked) continue;
        for (const it of layer.getItems({ recursive: true, match: (i) => (i instanceof Path || i instanceof CompoundPath) && !(i.parent instanceof CompoundPath) })) {
          if (!it.bounds.intersects(eraser.bounds)) continue;
          if (!it.closed && !(it instanceof CompoundPath)) continue; // open lines are left alone
          const res = it.subtract(eraser, { insert: false });
          res.data = { ...it.data };
          if (res.isEmpty?.() || (res.area !== undefined && Math.abs(res.area) < 0.5)) it.remove();
          else it.replaceWith(res);
          did = true;
        }
      }
      drag = null;
      if (did) changed('erase');
    },
  };

  function shapeTool(make) {
    return {
      down(e) { drag = { from: snapPt(e.point) }; },
      drag(e) {
        if (!drag) return;
        drag.item?.remove();
        let to = snapPt(e.point);
        let from = drag.from;
        if (e.modifiers.shift) { const d = to.subtract(from); const m = Math.max(Math.abs(d.x), Math.abs(d.y)); to = from.add([Math.sign(d.x || 1) * m, Math.sign(d.y || 1) * m]); }
        if (e.modifiers.alt) from = from.subtract(to.subtract(from));
        drag.item = make(from, to, e.modifiers.shift);
      },
      up() {
        if (!drag) return;
        const it = drag.item;
        drag = null;
        if (!it || (it.bounds.width < 1 && it.bounds.height < 1)) { it?.remove(); return; }
        if (it.closed) it.fillColor = fillColor(it.bounds);
        select([it]);
        changed('shape');
      },
    };
  }
  tools.rect = shapeTool((a, b) => new Path.Rectangle({ from: a, to: b, fillColor: fillColor(new Rectangle(a, b)), ...strokeStyle() }));
  tools.ellipse = shapeTool((a, b) => new Path.Ellipse({ rectangle: new Rectangle(a, b), fillColor: fillColor(new Rectangle(a, b)), ...strokeStyle() }));
  tools.line = shapeTool((a, b, shift) => {
    if (shift) {
      const d = b.subtract(a);
      const ang = Math.round(d.angle / 45) * 45;
      b = a.add(new Point({ length: d.length, angle: ang }));
    }
    return new Path.Line({ from: a, to: b, strokeColor: state.stroke === 'none' ? state.fill : state.stroke, strokeWidth: Math.max(1, state.strokeWidth), strokeCap: 'round' });
  });

  // Polygon: click to add points, click the first point / double-click / Enter to close.
  let poly = null;
  function closePolygon() {
    if (!poly) return;
    poly.preview?.remove();
    const pts = poly.path.segments.map((s) => s.point);
    poly.path.remove();
    poly = null;
    if (pts.length < 3) return;
    const p = new Path({ segments: pts, closed: true });
    p.fillColor = fillColor(p.bounds);
    Object.assign(p, strokeStyle());
    select([p]);
    changed('polygon');
  }
  tools.polygon = {
    down(e) {
      const p = snapPt(e.point);
      if (!poly) {
        poly = { path: new Path({ segments: [p], strokeColor: '#FF7A1A', strokeWidth: 2 / view.zoom }) };
        return;
      }
      if (p.getDistance(poly.path.firstSegment.point) < tol() && poly.path.segments.length > 2) { closePolygon(); return; }
      poly.path.add(p);
    },
    move(e) {
      if (!poly) return;
      poly.preview?.remove();
      poly.preview = new Path.Line({ from: poly.path.lastSegment.point, to: snapPt(e.point), strokeColor: '#FF7A1A', strokeWidth: 1 / view.zoom, dashArray: [4 / view.zoom, 3 / view.zoom] });
    },
    dbl() { closePolygon(); },
    key(k) { if (k === 'enter') closePolygon(); if (k === 'escape' && poly) { poly.preview?.remove(); poly.path.remove(); poly = null; } },
    leave() { if (poly) { poly.preview?.remove(); poly.path.remove(); poly = null; } },
  };

  // Text: click, type, Enter.
  tools.text = {
    down(e) {
      hooks.askText(e.event, (text) => {
        if (!text) return;
        const t = new PointText({ point: e.point, content: text, fillColor: state.fill === 'none' ? '#000' : state.fill, fontFamily: 'Nunito Variable, Nunito, sans-serif', fontWeight: 800, fontSize: Math.max(8, state.brushSize * 2) });
        select([t]);
        changed('text');
      });
    },
  };

  tools.fill = {
    down(e) {
      const hit = hitItem(e.point, { fill: true, stroke: false, tolerance: 0 });
      if (!hit) return;
      const it = hit.item;
      if (it instanceof Raster) return;
      it.fillColor = fillColor(it.bounds);
      changed('fill');
    },
  };

  tools.picker = {
    down(e) {
      const hit = hitItem(e.point);
      const c = hit?.item.fillColor || hit?.item.strokeColor;
      if (c && c.type !== 'gradient') hooks.onPick(c.toCSS(true));
    },
  };

  // ---------- Wiring the Paper tool ----------

  const tool = new scope.Tool();
  tool.minDistance = 0;
  const T = () => tools[state.tool] || tools.select;
  tool.onMouseDown = (e) => { if (e.event.button === 0 || e.event.pointerType === 'touch') T().down?.(e); };
  tool.onMouseDrag = (e) => T().drag?.(e);
  tool.onMouseUp = (e) => T().up?.(e);
  tool.onMouseMove = (e) => T().move?.(e);
  tool.activate();
  canvas.addEventListener('dblclick', (ev) => {
    const r = canvas.getBoundingClientRect();
    T().dbl?.(view.viewToProject(new Point(ev.clientX - r.left, ev.clientY - r.top)));
  });

  // Pan with the middle button or Space + drag; zoom with the wheel.
  let pan = null, spaceDown = false;
  canvas.addEventListener('pointerdown', (ev) => {
    if (ev.button === 1 || (ev.button === 0 && spaceDown)) {
      pan = { x: ev.clientX, y: ev.clientY, c: view.center };
      ev.stopImmediatePropagation();
    }
  }, true);
  window.addEventListener('pointermove', (ev) => {
    if (!pan) return;
    view.center = pan.c.subtract(new Point(ev.clientX - pan.x, ev.clientY - pan.y).divide(view.zoom));
    drawBackground();
  });
  window.addEventListener('pointerup', () => { pan = null; });
  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const r = canvas.getBoundingClientRect();
    const mouse = view.viewToProject(new Point(ev.clientX - r.left, ev.clientY - r.top));
    const z = Math.min(32, Math.max(0.1, view.zoom * Math.exp(-ev.deltaY * 0.0015)));
    const k = view.zoom / z;
    view.zoom = z;
    view.center = mouse.add(view.center.subtract(mouse).multiply(k));
    redrawUi();
  }, { passive: false });

  function redrawUi() { drawBackground(); drawSelection(); drawNegativeOutlines(); }

  // ---------- Content ----------

  function contentLayers() { return drawLayers; }

  function fit() {
    const b = drawLayers.reduce((acc, l) => (l.children.length ? (acc ? acc.unite(l.bounds) : l.bounds) : acc), null) || new Rectangle(-120, -90, 240, 180);
    const box = b.unite(new Rectangle(-60, -60, 120, 120));
    view.viewSize = new scope.Size(host.clientWidth, host.clientHeight);
    view.zoom = Math.min(8, Math.max(0.1, Math.min(view.viewSize.width / (box.width * 1.3), view.viewSize.height / (box.height * 1.3))));
    view.center = box.center;
    redrawUi();
  }

  new ResizeObserver(() => {
    if (!host.clientWidth) return;
    view.viewSize = new scope.Size(host.clientWidth, host.clientHeight);
    redrawUi();
  }).observe(host);

  function snapshot() {
    return JSON.stringify(drawLayers.map((l) => l.exportJSON({ asString: false })));
  }

  function restore(snap) {
    select([]);
    drawLayers.forEach((l) => l.remove());
    const arr = JSON.parse(snap);
    drawLayers = arr.map((json) => {
      const l = new Layer();
      l.importJSON(json);
      return l;
    });
    if (!drawLayers.length) drawLayers = [new Layer({ name: hooks.layerName(1) })];
    // keep the UI layer on top
    uiLayer.bringToFront();
    current = drawLayers[drawLayers.length - 1];
    current.activate();
    refreshNegatives();
    hooks.onLayers();
  }

  async function load({ source, image }) {
    if (source?.kind === 'vector' && source.layers) restore(JSON.stringify(source.layers));
    else if (image) {
      const r = new Raster(image); // an <img> or a <canvas>
      r.position = new Point(0, 0);
      r.smoothing = state.pixelArt ? 'off' : 'high';
    }
    hooks.onLayers();
    fit();
  }

  // Export the drawing around the center (0, 0) as a PNG.
  async function exportImage() {
    select([]);
    project.deselectAll();
    const hiddenNegs = [];
    for (const l of drawLayers) for (const it of l.getItems({ recursive: true, match: (i) => i.data?.negative && !(i.parent instanceof Group) })) { if (it.visible) { it.visible = false; hiddenNegs.push(it); } }
    let bounds = null;
    for (const l of drawLayers) if (l.visible && l.children.length) bounds = bounds ? bounds.unite(l.strokeBounds) : l.strokeBounds;
    if (!bounds || bounds.width < 1 || bounds.height < 1) { hiddenNegs.forEach((i) => { i.visible = true; }); return null; }
    const mx = Math.ceil(Math.max(Math.abs(bounds.left), Math.abs(bounds.right))) + 1;
    const my = Math.ceil(Math.max(Math.abs(bounds.top), Math.abs(bounds.bottom))) + 1;
    const W = Math.min(2048, mx * 2), H = Math.min(2048, my * 2);
    const out = document.createElement('canvas');
    out.width = W; out.height = H;
    const octx = out.getContext('2d');
    for (const l of drawLayers) {
      if (!l.visible || !l.children.length) continue;
      const r = l.rasterize({ resolution: 72, insert: false });
      if (!r || !r.canvas) continue;
      const rb = r.bounds;
      octx.drawImage(r.canvas, Math.round(rb.left + W / 2), Math.round(rb.top + H / 2), rb.width, rb.height);
    }
    hiddenNegs.forEach((i) => { i.visible = true; });
    const blob = await new Promise((res) => out.toBlob(res, 'image/png'));
    return { blob, width: W, height: H, source: { kind: 'vector', layers: JSON.parse(snapshot()) } };
  }

  // ---------- Selection actions ----------

  function action(name) {
    const sel = selection;
    if (name === 'delete') { sel.forEach((s) => s.remove()); select([]); changed('delete'); return; }
    if (name === 'selectAll') { select(current.children.slice()); return; }
    if (!sel.length) return;
    const b = selectionBounds();
    switch (name) {
      case 'duplicate': { const copies = sel.map((s) => s.clone().translate([10, 10])); select(copies); break; }
      case 'group': {
        const sorted = [...sel].sort((a, b2) => a.index - b2.index);
        const g = new Group();
        g.insertAbove(sorted[sorted.length - 1]);
        sorted.forEach((s) => g.addChild(s));
        select([g]);
        break;
      }
      case 'ungroup': {
        const out = [];
        for (const g of sel.filter((s) => s instanceof Group)) {
          const kids = g.removeChildren();
          g.parent.insertChildren(g.index, kids);
          g.remove();
          out.push(...kids);
        }
        select(out.length ? out : sel);
        break;
      }
      case 'front': sel.forEach((s) => s.bringToFront()); break;
      case 'back': [...sel].reverse().forEach((s) => s.sendToBack()); break;
      case 'forward': sel.forEach((s) => { const n = s.nextSibling; if (n) s.insertAbove(n); }); break;
      case 'backward': sel.forEach((s) => { const p = s.previousSibling; if (p) s.insertBelow(p); }); break;
      case 'flipH': sel.forEach((s) => s.scale(-1, 1, b.center)); break;
      case 'flipV': sel.forEach((s) => s.scale(1, -1, b.center)); break;
      case 'rotate90': sel.forEach((s) => s.rotate(90, b.center)); break;
      case 'negative': toggleNegative(); return;
      case 'apply': applyNegatives(); return;
      case 'alignLeft': case 'alignCenter': case 'alignRight': case 'alignTop': case 'alignMiddle': case 'alignBottom': {
        // one item: align on the costume center; several: align on the selection box
        const ref = sel.length === 1 ? new Rectangle(0, 0, 0, 0) : b;
        for (const s of sel) {
          const ib = s.bounds;
          const d = {
            alignLeft: [ref.left - ib.left, 0], alignCenter: [ref.center.x - ib.center.x, 0], alignRight: [ref.right - ib.right, 0],
            alignTop: [0, ref.top - ib.top], alignMiddle: [0, ref.center.y - ib.center.y], alignBottom: [0, ref.bottom - ib.bottom],
          }[name];
          s.translate(d);
        }
        break;
      }
      case 'recolor': sel.forEach((s) => { if (!(s instanceof Raster) && !(s instanceof Group)) s.fillColor = fillColor(s.bounds); }); break;
      default: return;
    }
    changed(name);
  }

  function nudge(dx, dy) {
    if (!selection.length) return false;
    selection.forEach((s) => s.translate([dx, dy]));
    changed('nudge');
    return true;
  }

  // ---------- Layers (simple) ----------

  const layers = {
    list: () => drawLayers.map((l) => ({ name: l.name, visible: l.visible, locked: l.locked, active: l === current })),
    add() { const l = new Layer({ name: hooks.layerName(drawLayers.length + 1) }); l.insertAbove(drawLayers[drawLayers.length - 1]); drawLayers.push(l); current = l; l.activate(); uiLayer.bringToFront(); changed('layer'); hooks.onLayers(); },
    remove(i) { if (drawLayers.length < 2) return; const [l] = drawLayers.splice(i, 1); l.remove(); current = drawLayers[Math.min(i, drawLayers.length - 1)]; current.activate(); select([]); changed('layer'); hooks.onLayers(); },
    activate(i) { current = drawLayers[i]; current.activate(); select([]); hooks.onLayers(); },
    toggle(i) { drawLayers[i].visible = !drawLayers[i].visible; changed('layer'); hooks.onLayers(); },
    move(i, dir) {
      const j = i + dir;
      if (j < 0 || j >= drawLayers.length) return;
      const l = drawLayers[i];
      if (dir > 0) l.insertAbove(drawLayers[j]); else l.insertBelow(drawLayers[j]);
      drawLayers.splice(i, 1); drawLayers.splice(j, 0, l);
      changed('layer'); hooks.onLayers();
    },
  };

  return {
    kind: 'vector',
    tools: VECTOR_TOOLS,
    load,
    snapshot,
    restore,
    exportImage,
    action,
    nudge,
    layers,
    fit,
    zoom(dir) { view.zoom = Math.min(32, Math.max(0.1, view.zoom * (dir > 0 ? 1.25 : 0.8))); redrawUi(); },
    setTool(name) { T().leave?.(); state.tool = name; select(name === 'select' ? selection : []); },
    key(k) { T().key?.(k); },
    setSpace(on) { spaceDown = on; canvas.style.cursor = on ? 'grab' : ''; },
    setOnion(img) {
      onion?.remove();
      onion = null;
      if (img) { onion = new Raster(img); onion.remove(); onion.position = new Point(0, 0); }
      drawBackground();
    },
    refreshBackground: redrawUi,
    hasSelection: () => selection.length > 0,
    selectionInfo: () => ({ count: selection.length, groups: selection.some((s) => s instanceof Group), negatives: selection.some((s) => s.data?.negative), groupWithNegative: selection.some((s) => s instanceof Group && s.children.some((c) => c.data?.negative)) }),
    destroy() { tool.remove(); scope.project.remove(); canvas.remove(); },
    contentLayers,
  };
}
