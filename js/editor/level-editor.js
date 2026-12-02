// Tile mode: paint levels with tiles on the stage.
// A chip on the stage turns tile mode on; a panel at the bottom of the stage shows the
// tileset (click a tile to pick it), smart terrains, and the tools.
// Pro: B brush, R rectangle, G fill, E eraser, I picker; right-click picks; Shift+drag = rectangle.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../core/i18n.js';
import { toast } from '../ui/toast.js';
import { uid, createTileset, createTilemap, uniqueName } from '../core/project.js';
import { getImage, importImageFile, isImageFile, preloadImages } from '../core/assets.js';
import { key, resolveTile, tilesetOf, COLLISIONS } from '../runtime/tilemap.js';

const TOOLS = [['brush', 'tBrush', 'b'], ['rect', 'square', 'r'], ['fill', 'tFill', 'g'], ['eraser', 'tEraser', 'e'], ['picker', 'tPicker', 'i']];
const SIZES = [16, 24, 32, 48, 64, 96, 128];

export function createLevelEditor(ed, wrap) {
  const chip = h('button', { class: 'stage-chip tiles-chip', 'aria-pressed': 'false', dataset: { tip: t('tiles.mode') }, 'aria-label': t('tiles.mode') },
    h('span', { html: icon('grid') }), h('span', { class: 'chip-label' }, t('tiles.title')));
  const panel = h('div', { class: 'tile-panel', hidden: true });
  wrap.append(chip, panel);

  let tool = 'brush';
  let pick = null;            // { tile: index } or { terrain: id }
  let tilemapId = null;
  let collisionMode = false;
  let drag = null;
  let hover = null;

  const scene = () => ed.scene();
  const tilemap = () => scene().tilemaps?.find((m) => m.id === tilemapId) || scene().tilemaps?.[0] || null;
  const tileset = () => { const tm = tilemap(); return tm ? tilesetOf(ed.project, tm) : ed.project.tilesets[0] || null; };
  const value = () => (pick?.terrain ? `t:${pick.terrain}` : pick?.tile ?? null);

  chip.addEventListener('click', () => setMode(!ed.tileMode));
  function setMode(on) {
    ed.tileMode = on;
    if (on) ed.select(null); else ed.refresh();
  }

  // ---------- Creating tilesets and tilemaps ----------

  function askTileSize(defaultSize) {
    return new Promise((resolve) => {
      const sel = h('select', { class: 'input' }, SIZES.map((s) => h('option', { value: s }, `${s} × ${s} px`)));
      sel.value = String(defaultSize);
      const dlg = h('dialog', { class: 'dialog' },
        h('form', { method: 'dialog' },
          h('div', { class: 'dialog-icon', html: icon('grid') }),
          h('h2', {}, t('tiles.sizeTitle')),
          h('p', {}, t('tiles.sizeText')),
          h('label', { class: 'field' }, sel),
          h('div', { class: 'dialog-actions' },
            h('button', { class: 'btn btn-big', value: 'no' }, t('action.cancel')),
            h('button', { class: 'btn btn-big btn-accent', value: 'yes' }, t('blocks.create')))));
      document.body.append(dlg);
      dlg.addEventListener('close', () => { dlg.remove(); resolve(dlg.returnValue === 'yes' ? Number(sel.value) : null); });
      dlg.showModal();
    });
  }

  function addTileset(meta, size) {
    const cols = Math.max(1, Math.floor(meta.width / size)), rows = Math.max(1, Math.floor(meta.height / size));
    const ts = createTileset(meta.name || t('tiles.tileset'), meta.id, size, cols, rows);
    // Tiles start solid: most tiles of a level are ground.
    ts.tiles.forEach((tile) => { tile.c = 'solid'; });
    let tm = tilemap();
    ed.change('new tileset', () => {
      if (!ed.project.assets.images.some((a) => a.id === meta.id)) ed.project.assets.images.push(meta);
      ed.project.tilesets.push(ts);
      if (!tm) {
        tm = createTilemap(uniqueName(t('tiles.mapName'), scene().objects.map((o) => o.name)), ts.id, ed.activeLayer().id);
        scene().tilemaps.push(tm);
      } else tm.tileset = ts.id;
    });
    tilemapId = tm.id;
    pick = { tile: 0 };
    ed.refresh();
  }

  async function importTileset() {
    const input = h('input', { type: 'file', accept: 'image/png,image/gif,image/webp' });
    input.addEventListener('change', async () => {
      const f = input.files[0];
      if (!isImageFile(f)) return;
      const meta = await importImageFile(ed.project.id, f);
      const guess = [32, 16, 64, 48].find((s) => meta.width % s === 0 && meta.height % s === 0 && meta.width / s <= 32) || 32;
      const size = await askTileSize(guess);
      if (size) addTileset(meta, size);
    });
    input.click();
  }

  async function drawTileset() {
    const size = await askTileSize(32);
    if (!size) return;
    ed.openPaint({ asset: true, pixelSize: size * 4, name: t('tiles.tileset'), onSave: (meta) => addTileset(meta, size) });
  }

  function newTilemap() {
    const ts = tileset();
    if (!ts) return;
    const tm = createTilemap(uniqueName(t('tiles.mapName'), [...(scene().tilemaps || []).map((m) => m.name), ...scene().objects.map((o) => o.name)]), ts.id, ed.activeLayer().id);
    ed.change('new tilemap', () => { scene().tilemaps.push(tm); });
    tilemapId = tm.id;
    ed.refresh();
  }

  function addTerrain(mode) {
    const ts = tileset();
    if (!ts || pick?.tile == null) { toast(t('tiles.pickFirst'), { iconName: 'alert' }); return; }
    const i = pick.tile;
    const tiles = mode === 'top' ? [i, i + ts.cols] : Array.from({ length: 16 }, (_, k) => i + k);
    if (tiles.some((x) => x >= ts.cols * ts.rows)) { toast(t('tiles.terrainTooFar'), { iconName: 'alert' }); return; }
    const terrain = { id: uid('ter'), name: `${t('tiles.terrain')} ${ts.terrains.length + 1}`, mode, tiles };
    ed.change('new terrain', () => { ed.project.tilesets.find((x) => x.id === ts.id).terrains.push(terrain); });
    pick = { terrain: terrain.id };
    ed.refresh();
  }

  // ---------- Panel ----------

  function tileThumb(ts, i, size = 40) {
    const c = h('canvas', { width: size, height: size, class: 'tile-thumb' });
    const img = getImage(ts.image);
    if (img) {
      const cx = c.getContext('2d');
      cx.imageSmoothingEnabled = false;
      cx.drawImage(img, (i % ts.cols) * ts.tileSize, Math.floor(i / ts.cols) * ts.tileSize, ts.tileSize, ts.tileSize, 0, 0, size, size);
    }
    return c;
  }

  function render() {
    chip.setAttribute('aria-pressed', String(!!ed.tileMode));
    chip.hidden = ed.playing || ed.view === 'blocks';
    panel.hidden = !ed.tileMode || ed.playing;
    document.body.classList.toggle('tile-mode', !!ed.tileMode && !ed.playing);
    if (panel.hidden) return;
    const ts = tileset();
    const tm = tilemap();
    if (ts) preloadImages([ts.image]);

    if (!ts) {
      panel.replaceChildren(h('div', { class: 'tile-empty' },
        h('span', { html: icon('grid') }),
        h('span', {}, t('tiles.empty')),
        h('button', { class: 'btn btn-accent', html: icon('image'), onclick: importTileset }, t('tiles.import')),
        h('button', { class: 'btn', html: icon('tBrush'), onclick: drawTileset }, t('tiles.draw'))));
      return;
    }

    // Top row: tilemap, tools, options
    const mapSel = h('select', { class: 'input tm-select', 'aria-label': t('tiles.map') },
      (scene().tilemaps || []).map((m) => h('option', { value: m.id }, m.name)));
    mapSel.value = tm?.id || '';
    mapSel.addEventListener('change', () => { tilemapId = mapSel.value; ed.refresh(); });
    const tsSel = h('select', { class: 'input tm-select', 'aria-label': t('tiles.tileset') },
      ed.project.tilesets.map((x) => h('option', { value: x.id }, x.name)));
    tsSel.value = ts.id;
    tsSel.addEventListener('change', () => { if (tm) ed.change('tileset', () => { tm.tileset = tsSel.value; }); pick = { tile: 0 }; });

    const tools = TOOLS.map(([id, ic, k]) => h('button', {
      class: 'paint-tool small', 'aria-pressed': String(tool === id && !collisionMode), html: icon(ic),
      'aria-label': `${t(`paint.tool.${id === 'rect' ? 'rect' : id}`)} (${k.toUpperCase()})`, dataset: { tip: `${t(`paint.tool.${id === 'rect' ? 'rect' : id}`)} (${k.toUpperCase()})` },
      onclick: () => { tool = id; collisionMode = false; render(); },
    }));
    const collBtn = h('button', { class: 'paint-tool small', 'aria-pressed': String(collisionMode), html: icon('hitbox'), 'aria-label': t('tiles.collisions'), dataset: { tip: t('tiles.collisions') }, onclick: () => { collisionMode = !collisionMode; render(); } });

    const widthIn = h('input', { class: 'input mini', type: 'number', min: 0, max: 999, value: tm?.width || 0, 'aria-label': t('tiles.width') });
    const heightIn = h('input', { class: 'input mini', type: 'number', min: 0, max: 999, value: tm?.height || 0, 'aria-label': t('tiles.height') });
    widthIn.addEventListener('change', () => tm && ed.change('tilemap size', () => { tm.width = Math.max(0, Math.round(Number(widthIn.value) || 0)); }));
    heightIn.addEventListener('change', () => tm && ed.change('tilemap size', () => { tm.height = Math.max(0, Math.round(Number(heightIn.value) || 0)); }));
    const nameIn = h('input', { class: 'input', value: tm?.name || '', maxLength: 30, 'aria-label': t('settings.name') });
    nameIn.addEventListener('change', () => { const v = nameIn.value.trim(); if (v && tm) ed.change('tilemap name', () => { tm.name = v; }); });

    const top = h('div', { class: 'tile-top' },
      mapSel,
      h('button', { class: 'btn-icon small', html: icon('plus'), 'aria-label': t('tiles.newMap'), dataset: { tip: t('tiles.newMap') }, onclick: newTilemap }),
      h('span', { class: 'sep' }),
      ...tools, collBtn,
      h('span', { class: 'spacer' }),
      h('details', { class: 'more tile-more' },
        h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
        h('div', { class: 'tile-more-body' },
          h('label', { class: 'field' }, h('span', {}, t('settings.name')), nameIn),
          h('label', { class: 'field' }, h('span', {}, t('tiles.tileset')), tsSel),
          h('div', { class: 'field-row' },
            h('label', { class: 'field' }, h('span', {}, t('tiles.width')), widthIn),
            h('label', { class: 'field' }, h('span', {}, t('tiles.height')), heightIn)),
          h('p', { class: 'hint' }, t('tiles.sizeHint')),
          h('div', { class: 'btn-row' },
            h('button', { class: 'btn', html: icon('image'), onclick: importTileset }, t('tiles.import')),
            h('button', { class: 'btn', html: icon('tBrush'), onclick: drawTileset }, t('tiles.draw'))))),
      h('button', { class: 'btn-icon small', html: icon('close'), 'aria-label': t('action.close'), dataset: { tip: t('action.close') }, onclick: () => setMode(false) }));

    // Palette: terrains first, then every tile of the tileset
    const terrains = ts.terrains.map((ter) => h('button', {
      class: 'tile-pick terrain', 'aria-pressed': String(pick?.terrain === ter.id), dataset: { tip: `${ter.name} (${t(`tiles.mode.${ter.mode}`)})` }, 'aria-label': ter.name,
      onclick: () => { pick = { terrain: ter.id }; collisionMode = false; if (tool === 'picker' || tool === 'eraser') tool = 'brush'; render(); },
      oncontextmenu: (e) => { e.preventDefault(); ed.change('delete terrain', () => { const x = ed.project.tilesets.find((y) => y.id === ts.id); x.terrains = x.terrains.filter((y) => y.id !== ter.id); }); },
    }, tileThumb(ts, ter.tiles[0], 40), h('span', { class: 'terrain-badge', html: icon('magic') })));
    const tiles = ts.tiles.map((tile, i) => h('button', {
      class: 'tile-pick', 'aria-pressed': String(pick?.tile === i && !collisionMode), dataset: { coll: tile.c, tip: `${i + 1} · ${t(`tiles.c.${tile.c}`)}` }, 'aria-label': String(i + 1),
      onclick: () => {
        if (collisionMode) {
          const next = COLLISIONS[(COLLISIONS.indexOf(tile.c) + 1) % COLLISIONS.length];
          ed.change('tile collision', () => { ed.project.tilesets.find((x) => x.id === ts.id).tiles[i].c = next; });
          return;
        }
        pick = { tile: i };
        if (tool === 'picker' || tool === 'eraser') tool = 'brush';
        render();
      },
    }, tileThumb(ts, i, 40), collisionMode ? h('span', { class: `coll-badge coll-${tile.c}` }) : ''));
    const terrainAdd = h('div', { class: 'terrain-add' },
      h('button', { class: 'btn small-btn', html: icon('magic'), dataset: { tip: t('tiles.terrainTopTip') }, onclick: () => addTerrain('top') }, t('tiles.terrainTop')),
      h('button', { class: 'btn small-btn', html: icon('magic'), dataset: { tip: t('tiles.terrain16Tip') }, onclick: () => addTerrain('blob16') }, t('tiles.terrain16')));

    panel.replaceChildren(top,
      h('div', { class: 'tile-palette' }, ...terrains, ...tiles),
      collisionMode ? h('p', { class: 'hint' }, t('tiles.collisionHint')) : terrainAdd);
  }

  // ---------- Painting on the stage ----------

  function cellAt(v, sx, sy) {
    const S = tileset()?.tileSize || 32;
    const [wx, wy] = v.toWorld(sx, sy);
    return [Math.floor(wx / S), Math.floor(wy / S)];
  }

  function fillFrom(tm, ts, c, r, val) {
    const target = tm.cells[key(c, r)];
    if (target === val) return;
    const limit = tm.width && tm.height ? null : 2000;
    const inBounds = (x, y) => (tm.width ? x >= 0 && x < tm.width : true) && (tm.height ? y >= 0 && y < tm.height : true);
    const stack = [[c, r]];
    const seen = new Set();
    let n = 0;
    while (stack.length) {
      const [x, y] = stack.pop();
      const k = key(x, y);
      if (seen.has(k) || !inBounds(x, y) || tm.cells[k] !== target) continue;
      seen.add(k);
      if (limit && ++n > limit) break;
      if (val == null) delete tm.cells[k]; else tm.cells[k] = val;
      stack.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  }

  function line(a, b, fn) {
    let [x0, y0] = a; const [x1, y1] = b;
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (;;) { fn(x0, y0); if (x0 === x1 && y0 === y1) break; const e2 = 2 * err; if (e2 >= dy) { err += dy; x0 += sx; } if (e2 <= dx) { err += dx; y0 += sy; } }
  }

  const api = {
    active: () => !!ed.tileMode && !ed.playing,

    pointerDown(sx, sy, e, v) {
      if (!api.active()) return false;
      const tm = tilemap(), ts = tileset();
      if (!tm || !ts) return true;
      const cell = cellAt(v, sx, sy);
      const t0 = e.button === 2 ? 'picker' : e.shiftKey && tool === 'brush' ? 'rect' : tool;
      if (t0 === 'picker') {
        const val = tm.cells[key(...cell)];
        if (typeof val === 'string') pick = { terrain: val.slice(2) };
        else if (typeof val === 'number') pick = { tile: val };
        if (tool === 'picker') tool = 'brush';
        render();
        return true;
      }
      const val = t0 === 'eraser' ? null : value();
      if (val == null && t0 !== 'eraser') { toast(t('tiles.pickFirst'), { iconName: 'alert' }); return true; }
      drag = { tm, t0, val, start: cell, last: cell, before: structuredClone(tm.cells) };
      if (t0 === 'fill') fillFrom(tm, ts, cell[0], cell[1], val);
      else if (t0 !== 'rect') { if (val == null) delete tm.cells[key(...cell)]; else tm.cells[key(...cell)] = val; }
      return true;
    },

    pointerMove(sx, sy, e, v) {
      if (!api.active()) return false;
      hover = cellAt(v, sx, sy);
      if (!drag) return true;
      const cell = hover;
      if (drag.t0 === 'brush' || drag.t0 === 'eraser') {
        line(drag.last, cell, (c, r) => { if (drag.val == null) delete drag.tm.cells[key(c, r)]; else drag.tm.cells[key(c, r)] = drag.val; });
      } else if (drag.t0 === 'rect') {
        drag.tm.cells = structuredClone(drag.before);
        const [c0, r0] = drag.start;
        for (let r = Math.min(r0, cell[1]); r <= Math.max(r0, cell[1]); r++) for (let c = Math.min(c0, cell[0]); c <= Math.max(c0, cell[0]); c++) drag.tm.cells[key(c, r)] = drag.val;
      }
      drag.last = cell;
      return true;
    },

    pointerUp() {
      if (!drag) return api.active();
      const d = drag;
      drag = null;
      const after = d.tm.cells;
      d.tm.cells = d.before;
      ed.change('paint tiles', () => { d.tm.cells = after; });
      return true;
    },

    cancel() { if (drag) { drag.tm.cells = drag.before; drag = null; } },

    cursor() { return api.active() ? (tool === 'picker' ? 'copy' : 'crosshair') : null; },

    // Grid + hovered cell, drawn in world coordinates by the scene view.
    draw(ctx, v, zoom) {
      if (!api.active()) return;
      const ts = tileset();
      const tm = tilemap();
      if (!ts) return;
      const S = ts.tileSize;
      const [x0, y0] = v.toWorld(0, 0);
      const [x1, y1] = v.toWorld(v.width(), v.height());
      if (S * zoom >= 6) {
        ctx.beginPath();
        for (let x = Math.floor(x0 / S) * S; x <= x1; x += S) { ctx.moveTo(x, y0); ctx.lineTo(x, y1); }
        for (let y = Math.floor(y0 / S) * S; y <= y1; y += S) { ctx.moveTo(x0, y); ctx.lineTo(x1, y); }
        ctx.strokeStyle = 'rgba(46,33,23,.18)';
        ctx.lineWidth = 1 / zoom;
        ctx.stroke();
      }
      if (tm && (tm.width || tm.height)) {
        ctx.strokeStyle = '#FF7A1A';
        ctx.lineWidth = 2 / zoom;
        ctx.setLineDash([6 / zoom, 4 / zoom]);
        ctx.strokeRect(0, 0, (tm.width || 0) * S || x1, (tm.height || 0) * S || y1);
        ctx.setLineDash([]);
      }
      if (hover) {
        const [c, r] = hover;
        const val = value();
        if (tool !== 'eraser' && val != null && tm) {
          const idx = typeof val === 'number' ? val : resolveTile({ cells: { ...tm.cells, [key(c, r)]: val } }, ts, c, r);
          const img = getImage(ts.image);
          if (img && idx >= 0) {
            ctx.globalAlpha = 0.6;
            ctx.drawImage(img, (idx % ts.cols) * S, Math.floor(idx / ts.cols) * S, S, S, c * S, r * S, S, S);
            ctx.globalAlpha = 1;
          }
        }
        ctx.strokeStyle = tool === 'eraser' ? '#D8433B' : '#FF7A1A';
        ctx.lineWidth = 2 / zoom;
        ctx.strokeRect(c * S, r * S, S, S);
      }
    },

    key(e) {
      if (!api.active()) return false;
      const k = e.key.toLowerCase();
      if (k === 'escape') { setMode(false); return true; }
      const found = TOOLS.find(([, , kk]) => kk === k);
      if (found && !e.ctrlKey && !e.metaKey) { tool = found[0]; collisionMode = false; render(); return true; }
      return false;
    },

    leave() { hover = null; },
  };

  return { render, api, setMode };
}

