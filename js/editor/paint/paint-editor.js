// The costume painter (like Scratch's costume editor, plus the ⊖ Negative tool).
// Opens over the editor. Changes stay local (with their own undo) until "OK": then the
// picture is saved as a NEW asset and the object's costume points to it, as one step of
// the editor's history.

import { h } from '../../ui/dom.js';
import { icon } from '../../ui/icons.js';
import { t } from '../../core/i18n.js';
import { confirmDialog } from '../../ui/dialog.js';
import { toast } from '../../ui/toast.js';
import { getImage, preloadImages, getImageSource, saveImageBlob, getImageUrl } from '../../core/assets.js';
import { createGameObject, uniqueName } from '../../core/project.js';
import { createVectorMode } from './vector.js';
import { createPixelMode, PIXEL_SIZES } from './pixel.js';

const PAPER = 'https://cdn.jsdelivr.net/npm/paper@0.17.0/dist/paper-core.min.js';
let paperPromise = null;
function loadPaper() {
  if (window.paper) return Promise.resolve(window.paper);
  if (!paperPromise) {
    paperPromise = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = PAPER;
      s.onload = () => resolve(window.paper);
      s.onerror = () => { paperPromise = null; reject(new Error('paper.js')); };
      document.head.append(s);
    });
  }
  return paperPromise;
}

const TOOL_ICONS = { select: 'tSelect', reshape: 'tReshape', brush: 'tBrush', eraser: 'tEraser', rect: 'square', ellipse: 'circle', line: 'tLine', polygon: 'polygon', text: 'tText', fill: 'tFill', picker: 'tPicker', move: 'tMove' };
const TOOL_KEYS = { select: 'v', reshape: 'a', brush: 'b', eraser: 'e', rect: 'r', ellipse: 'o', line: 'l', polygon: 'p', text: 't', fill: 'g', picker: 'i', move: 'm' };
const PALETTE = ['#2E2117', '#FFFFFF', '#D8433B', '#FF7A1A', '#FFB400', '#FFE066', '#3F9B44', '#8ED1FC', '#3A72D0', '#8B57D1', '#F28FB1', '#8A5A3B'];

// options: { objectId } to edit costumes of an object (starts on its current costume),
//          { objectId, newCostume: true } to start a blank costume,
//          { newObject: true } to draw a brand new object.
export async function openPaintEditor(ed, options) {
  try {
    await loadPaper();
  } catch {
    toast(t('paint.loadError'), { iconName: 'alert' });
    return;
  }
  const P = ed.project;
  const findObj = () => (options.objectId ? ed.scene().objects.find((o) => o.id === options.objectId) : null);
  let index = options.newCostume || options.newObject ? null : findObj()?.currentCostume ?? null;
  let createdObjectId = null;

  const state = { tool: 'brush', fill: '#FF7A1A', fill2: '#FFE066', gradient: 'solid', stroke: '#2E2117', strokeWidth: 0, brushSize: 12, snap: false, mirror: false, pixelArt: !!P.settings.pixelArt };
  let mode = null;
  let undoStack = [];
  let redoStack = [];
  let dirty = false;
  let onionOn = false;

  // ---------- DOM ----------

  const nameInput = h('input', { class: 'input paint-name', maxLength: 40, 'aria-label': t('settings.name') });
  const btn = (ic, tip, onclick, cls = 'btn-icon') => h('button', { class: cls, html: icon(ic), 'aria-label': tip, dataset: { tip }, onclick });
  const undoBtn = btn('undo', t('action.undo'), () => undo());
  const redoBtn = btn('redo', t('action.redo'), () => redo());
  const modeRow = h('div', { class: 'seg', role: 'radiogroup', 'aria-label': t('paint.mode') });
  const snapBtn = btn('grid', t('paint.snap'), () => { state.snap = !state.snap; snapBtn.setAttribute('aria-pressed', String(state.snap)); mode.refreshBackground(); });
  const onionBtn = btn('onion', t('paint.onion'), () => { onionOn = !onionOn; onionBtn.setAttribute('aria-pressed', String(onionOn)); applyOnion(); });
  const exportBtn = btn('download', t('paint.exportPng'), () => exportPng());
  const okBtn = h('button', { class: 'btn btn-accent', html: icon('check'), onclick: () => done() }, t('paint.ok'));
  const cancelBtn = btn('close', t('paint.cancel'), () => cancel());

  const strip = h('div', { class: 'paint-strip' });
  const toolsCol = h('div', { class: 'paint-tools', role: 'toolbar', 'aria-label': t('paint.tools') });
  const stage = h('div', { class: 'paint-stage' });
  const props = h('div', { class: 'paint-props' });

  const root = h('div', { class: 'paint', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('paint.title') },
    h('header', { class: 'paint-head' },
      cancelBtn,
      h('span', { class: 'paint-title', html: icon('tBrush') }),
      nameInput,
      modeRow,
      h('span', { class: 'spacer' }),
      undoBtn, redoBtn,
      btn('zoomOut', t('paint.zoomOut'), () => mode.zoom(-1)),
      btn('target', t('editor.recenter'), () => mode.fit()),
      btn('zoomIn', t('paint.zoomIn'), () => mode.zoom(1)),
      snapBtn, onionBtn, exportBtn,
      okBtn),
    h('div', { class: 'paint-body' }, strip, toolsCol, stage, props));
  document.body.append(root);
  document.body.classList.add('painting');

  // ---------- Undo (local) ----------

  function pushSnapshot() {
    undoStack.push(mode.snapshot());
    if (undoStack.length > 120) undoStack.shift();
    redoStack = [];
    updateButtons();
  }
  function undo() {
    if (undoStack.length < 2) return;
    redoStack.push(undoStack.pop());
    mode.restore(undoStack[undoStack.length - 1]);
    dirty = true;
    updateButtons();
    renderProps();
  }
  function redo() {
    const s = redoStack.pop();
    if (!s) return;
    undoStack.push(s);
    mode.restore(s);
    dirty = true;
    updateButtons();
    renderProps();
  }
  function updateButtons() {
    undoBtn.disabled = undoStack.length < 2;
    redoBtn.disabled = !redoStack.length;
  }

  const hooks = {
    onChange() { dirty = true; pushSnapshot(); renderProps(); },
    onSelection() { renderProps(); },
    onLayers() { renderProps(); },
    onPick(color) { state.fill = color; renderProps(); },
    layerName: (n) => `${t('paint.layer')} ${n}`,
    askText(ev, cb) {
      const input = h('input', { class: 'input paint-text-input', placeholder: t('paint.typeText') });
      const r = stage.getBoundingClientRect();
      input.style.left = `${ev.clientX - r.left}px`;
      input.style.top = `${ev.clientY - r.top}px`;
      stage.append(input);
      input.focus();
      let done2 = false;
      const finish = (ok) => { if (done2) return; done2 = true; const v = input.value.trim(); input.remove(); if (ok && v) cb(v); };
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
      input.addEventListener('blur', () => finish(true));
    },
  };

  // ---------- Modes ----------

  async function currentImage() {
    const o = findObj();
    const id = index != null ? o?.costumes[index] : null;
    if (!id) return { id: null, image: null, source: null };
    await preloadImages([id]);
    return { id, image: getImage(id), source: await getImageSource(id) };
  }

  async function startMode(kind, content) {
    mode?.destroy();
    stage.replaceChildren();
    mode = kind === 'pixel' ? createPixelMode(stage, state, hooks) : createVectorMode(stage, state, hooks);
    if (!mode.tools.includes(state.tool)) state.tool = mode.tools.includes('brush') ? 'brush' : mode.tools[0];
    mode.setTool(state.tool);
    await mode.load(content);
    undoStack = [];
    redoStack = [];
    pushSnapshot();
    renderModeRow();
    renderTools();
    renderProps();
    applyOnion();
  }

  async function switchMode(kind) {
    if (kind === mode.kind) return;
    // Convert the drawing: vector → pixels, or pixels → a picture inside the vector drawing.
    let image = null;
    if (mode.kind === 'pixel') image = mode.canvas();
    else {
      const out = await mode.exportImage();
      if (out) image = await blobImage(out.blob);
    }
    await startMode(kind, { image, source: null });
    dirty = true;
  }

  function blobImage(blob) {
    return new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = URL.createObjectURL(blob); });
  }

  async function loadCostume() {
    if (options.asset) {
      nameInput.value = options.name || t('paint.drawing');
      dirty = false;
      await startMode('pixel', { image: null, source: null });
      mode.setSize(options.pixelSize || 128, options.pixelSize || 128);
      undoStack = []; pushSnapshot(); dirty = false;
      renderProps();
      strip.replaceChildren();
      return;
    }
    const o = findObj();
    const meta = index != null && o ? P.assets.images.find((a) => a.id === o.costumes[index]) : null;
    nameInput.value = meta?.name || (o ? `${t('paint.costume')} ${(o.costumes.length || 0) + (index == null ? 1 : 0)}` : t('paint.drawing'));
    const { image, source } = await currentImage();
    const kind = source?.kind === 'pixel' || (!source && P.settings.pixelArt && !image) ? 'pixel'
      : source?.kind === 'vector' ? 'vector'
      : image ? (P.settings.pixelArt ? 'pixel' : 'vector') : (P.settings.pixelArt ? 'pixel' : 'vector');
    dirty = false;
    await startMode(kind, { image, source });
    renderStrip();
  }

  // ---------- Saving ----------

  async function commit() {
    if (!dirty && index != null && !options.asset) return true;
    const out = await mode.exportImage();
    if (!out) { toast(t('paint.empty'), { iconName: 'alert' }); return false; }
    const name = nameInput.value.trim() || t('paint.costume');
    const meta = await saveImageBlob(P.id, out.blob, { name, width: out.width, height: out.height, source: out.source });
    if (options.asset) { options.onSave?.(meta); dirty = false; return true; }
    let o = findObj() || (createdObjectId && ed.scene().objects.find((x) => x.id === createdObjectId));
    if (!o && options.newObject) {
      const scene = ed.scene();
      const obj = createGameObject(uniqueName(name, scene.objects.map((x) => x.name)), ed.activeLayer().id);
      const [cx, cy] = ed.viewCenter();
      obj.transform.x = Math.round(cx);
      obj.transform.y = Math.round(cy);
      obj.costumes = [meta.id];
      ed.change('draw object', () => { P.assets.images.push(meta); scene.objects.push(obj); });
      createdObjectId = obj.id;
      options.objectId = obj.id;
      options.newObject = false;
      index = 0;
    } else {
      ed.change('paint costume', () => {
        P.assets.images.push(meta);
        const ob = findObj();
        if (index == null) { ob.costumes.push(meta.id); index = ob.costumes.length - 1; }
        else ob.costumes[index] = meta.id;
        ob.currentCostume = index;
      });
    }
    dirty = false;
    renderStrip();
    return true;
  }

  async function done() {
    if (await commit()) close();
  }

  async function cancel() {
    if (dirty) {
      const ok = await confirmDialog({ title: t('paint.discardTitle'), text: t('paint.discardText'), confirmLabel: t('paint.discard'), cancelLabel: t('paint.keepEditing') });
      if (!ok) return;
    }
    close();
  }

  function close() {
    window.removeEventListener('keydown', onKey, true);
    window.removeEventListener('keyup', onKeyUp, true);
    mode?.destroy();
    root.remove();
    document.body.classList.remove('painting');
    if (createdObjectId) ed.select(createdObjectId);
    else ed.refresh();
  }

  async function exportPng() {
    const out = await mode.exportImage();
    if (!out) return;
    const a = h('a', { href: URL.createObjectURL(out.blob), download: `${nameInput.value.trim() || 'costume'}.png` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  // ---------- Onion skin: the previous costume, faded, under the drawing ----------

  async function applyOnion() {
    const o = findObj();
    if (!onionOn || !o || !o.costumes.length) { mode.setOnion(null); return; }
    const i = index == null ? o.costumes.length - 1 : (index - 1 + o.costumes.length) % o.costumes.length;
    if (i === index) { mode.setOnion(null); return; }
    await preloadImages([o.costumes[i]]);
    mode.setOnion(getImage(o.costumes[i]));
  }

  // ---------- UI renders ----------

  function renderModeRow() {
    modeRow.replaceChildren(...[['vector', 'vector'], ['pixel', 'pixel']].map(([k, ic]) => h('button', {
      class: 'seg-btn', role: 'radio', 'aria-checked': String(mode.kind === k), html: icon(ic),
      onclick: () => switchMode(k),
    }, t(`paint.${k}`))));
  }

  function renderTools() {
    toolsCol.replaceChildren(...mode.tools.map((tool) => {
      const tip = `${t(`paint.tool.${tool}`)} (${TOOL_KEYS[tool].toUpperCase()})`;
      return h('button', {
        class: 'paint-tool', 'aria-pressed': String(state.tool === tool), html: icon(TOOL_ICONS[tool]),
        'aria-label': tip, dataset: { tip },
        onclick: () => { mode.setTool(tool); renderTools(); renderProps(); },
      });
    }));
  }

  function renderStrip() {
    const o = findObj();
    const items = (o?.costumes ?? []).map((id, i) => {
      const url = getImageUrl(id);
      return h('button', {
        class: 'strip-item', 'aria-current': String(i === index),
        onclick: async () => {
          if (i === index) return;
          if (dirty && !(await commit())) return;
          index = i;
          loadCostume();
        },
      }, h('span', { class: 'strip-num' }, String(i + 1)), url ? h('img', { src: url, alt: '' }) : h('span', { html: icon('image') }));
    });
    if (index == null) items.push(h('button', { class: 'strip-item', 'aria-current': 'true' }, h('span', { class: 'strip-num' }, '+'), h('span', { html: icon('tBrush') })));
    const add = h('button', {
      class: 'add-tile strip-add', html: icon('plus'), 'aria-label': t('paint.newCostume'), dataset: { tip: t('paint.newCostume') },
      onclick: async () => {
        if (dirty && !(await commit())) return;
        if (!findObj()) return;
        index = null;
        loadCostume();
      },
    });
    strip.replaceChildren(...items, findObj() ? add : '');
  }

  // Properties: colors always; selection actions and layers when they make sense.
  function colorRow(label, key, { allowNone = true } = {}) {
    const input = h('input', { type: 'color', class: 'color-swatch', value: state[key] === 'none' ? '#000000' : state[key] });
    input.addEventListener('input', () => { state[key] = input.value; if (key === 'fill' && mode.hasSelection()) mode.action('recolor'); renderSwatches(); });
    const none = allowNone ? h('button', {
      class: 'btn-icon small none-btn', 'aria-pressed': String(state[key] === 'none'), html: icon('physNone'),
      'aria-label': t('paint.noColor'), dataset: { tip: t('paint.noColor') },
      onclick: () => { state[key] = state[key] === 'none' ? input.value : 'none'; renderProps(); },
    }) : null;
    return h('div', { class: 'color-row' }, h('span', { class: 'color-label' }, label), input, none);
  }

  let swatchesEl = null;
  function renderSwatches() {
    if (!swatchesEl) return;
    swatchesEl.querySelectorAll('.swatch').forEach((s) => s.setAttribute('aria-pressed', String(s.dataset.c.toLowerCase() === String(state.fill).toLowerCase())));
  }

  function slider(label, key, min, max) {
    const out = h('output', { class: 'slider-value' }, String(state[key]));
    const input = h('input', { type: 'range', class: 'slider', min, max, value: state[key] });
    input.addEventListener('input', () => { state[key] = Number(input.value); out.textContent = input.value; });
    return h('label', { class: 'field' }, h('span', {}, label), h('div', { class: 'slider-row' }, input, out));
  }

  function actionBtn(ic, name, label) {
    return h('button', { class: 'btn-icon act', html: icon(ic), 'aria-label': label, dataset: { tip: label }, onclick: () => mode.action(name) });
  }

  function renderProps() {
    const sec = (title, ...kids) => h('section', { class: 'props-sec' }, h('h4', {}, title), ...kids);
    swatchesEl = h('div', { class: 'swatches' }, PALETTE.map((c) => h('button', {
      class: 'swatch', style: { background: c }, dataset: { c, tip: c }, 'aria-label': c,
      onclick: () => { state.fill = c; if (mode.hasSelection()) mode.action('recolor'); renderProps(); },
    })));
    const parts = [sec(t('paint.color'), swatchesEl, colorRow(t('paint.fill'), 'fill'))];
    if (mode.kind === 'vector') {
      const grad = h('select', { class: 'input' }, ['solid', 'linear', 'radial'].map((g) => h('option', { value: g }, t(`paint.grad.${g}`))));
      grad.value = state.gradient;
      grad.addEventListener('change', () => { state.gradient = grad.value; if (mode.hasSelection()) mode.action('recolor'); renderProps(); });
      parts[0].append(
        h('label', { class: 'field' }, h('span', {}, t('paint.gradient')), grad),
        state.gradient !== 'solid' ? colorRow(t('paint.fill2'), 'fill2', { allowNone: false }) : '',
        colorRow(t('paint.stroke'), 'stroke'),
        slider(t('paint.strokeWidth'), 'strokeWidth', 0, 40));
    }
    parts.push(sec(t('paint.brushSize'), slider('', 'brushSize', 1, 100)));

    if (mode.kind === 'vector') {
      const info = mode.selectionInfo();
      if (info.count) {
        parts.push(sec(t('paint.selection'),
          h('div', { class: 'act-grid' },
            actionBtn('group', 'group', t('paint.act.group')),
            info.groups ? actionBtn('ungroup', 'ungroup', t('paint.act.ungroup')) : '',
            actionBtn('negative', 'negative', t('paint.act.negative')),
            info.groupWithNegative ? actionBtn('apply', 'apply', t('paint.act.apply')) : '',
            actionBtn('toFront', 'front', t('paint.act.front')),
            actionBtn('toBack', 'back', t('paint.act.back')),
            actionBtn('arrowUp', 'forward', t('paint.act.forward')),
            actionBtn('arrowDown', 'backward', t('paint.act.backward')),
            actionBtn('flipH', 'flipH', t('inspector.flipH')),
            actionBtn('flipV', 'flipV', t('inspector.flipV')),
            actionBtn('rotate90', 'rotate90', t('paint.act.rotate90')),
            actionBtn('copy', 'duplicate', t('action.duplicate')),
            actionBtn('trash', 'delete', t('action.delete'))),
          h('details', { class: 'more' },
            h('summary', {}, h('span', { html: icon('chevronDown') }), t('paint.align')),
            h('div', { class: 'act-grid' }, ['alignLeft', 'alignCenter', 'alignRight', 'alignTop', 'alignMiddle', 'alignBottom'].map((a) => actionBtn(a, a, t(`paint.act.${a}`)))))));
      }
      const L = mode.layers;
      parts.push(sec(t('paint.layers'),
        h('div', { class: 'paint-layers' }, [...L.list()].map((l, i) => ({ ...l, i })).reverse().map((l) => h('div', { class: 'pl-row' + (l.active ? ' active' : '') },
          h('button', { class: 'btn-icon small', html: icon(l.visible ? 'eye' : 'eyeOff'), 'aria-label': t('editor.showLayer'), onclick: () => L.toggle(l.i) }),
          h('button', { class: 'pl-name', onclick: () => L.activate(l.i) }, l.name),
          h('button', { class: 'btn-icon small', html: icon('arrowUp'), 'aria-label': t('editor.moveUp'), onclick: () => L.move(l.i, 1) }),
          h('button', { class: 'btn-icon small', html: icon('arrowDown'), 'aria-label': t('editor.moveDown'), onclick: () => L.move(l.i, -1) }),
          h('button', { class: 'btn-icon small', html: icon('trash'), 'aria-label': t('action.delete'), onclick: () => L.remove(l.i) })))),
        h('button', { class: 'btn small-btn', html: icon('plus'), onclick: () => L.add() }, t('editor.addLayer'))));
    } else {
      const [w, hh] = mode.size();
      const sizeSel = h('select', { class: 'input' }, PIXEL_SIZES.map((s) => h('option', { value: s }, `${s} × ${s}`)));
      if (!PIXEL_SIZES.includes(w) || w !== hh) sizeSel.prepend(h('option', { value: `${w}x${hh}` }, `${w} × ${hh}`));
      sizeSel.value = PIXEL_SIZES.includes(w) && w === hh ? String(w) : `${w}x${hh}`;
      sizeSel.addEventListener('change', () => { const v = Number(sizeSel.value); if (v) mode.setSize(v, v); renderProps(); });
      const mirror = h('label', { class: 'switch' }, h('span', {}, t('paint.mirror')), h('input', { type: 'checkbox', checked: state.mirror, onchange: (e) => { state.mirror = e.target.checked; } }));
      parts.push(sec(t('paint.pixelGrid'),
        h('label', { class: 'field' }, h('span', {}, t('paint.gridSize')), sizeSel),
        mirror,
        h('div', { class: 'act-grid' },
          actionBtn('flipH', 'flipH', t('inspector.flipH')),
          actionBtn('flipV', 'flipV', t('inspector.flipV')),
          actionBtn('trash', 'clear', t('paint.clear')))));
    }
    props.replaceChildren(...parts);
    renderSwatches();
  }

  // ---------- Keyboard (pro shortcuts) ----------

  function onKey(e) {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.closest('input, textarea, select')) { if (e.key === 'Escape') e.target.blur(); return; }
    e.stopPropagation();
    const k = e.key.toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); undo(); return; }
    if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); redo(); return; }
    if (mod && k === 'd') { e.preventDefault(); mode.action('duplicate'); return; }
    if (mod && k === 'g') { e.preventDefault(); mode.action(e.shiftKey ? 'ungroup' : 'group'); return; }
    if (mod && k === 'a') { e.preventDefault(); mode.action('selectAll'); return; }
    if (mod && (k === '=' || k === '+')) { e.preventDefault(); mode.zoom(1); return; }
    if (mod && k === '-') { e.preventDefault(); mode.zoom(-1); return; }
    if (mod && k === '0') { e.preventDefault(); mode.fit(); return; }
    if (mod && k === 's') { e.preventDefault(); commit(); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); mode.action('delete'); return; }
    if (e.key === ' ') { e.preventDefault(); mode.setSpace(true); return; }
    if (e.key.startsWith('Arrow')) {
      const s = e.shiftKey ? 10 : 1;
      if (mode.nudge(e.key === 'ArrowLeft' ? -s : e.key === 'ArrowRight' ? s : 0, e.key === 'ArrowUp' ? -s : e.key === 'ArrowDown' ? s : 0)) e.preventDefault();
      return;
    }
    if (k === '[') { state.brushSize = Math.max(1, state.brushSize - 2); renderProps(); return; }
    if (k === ']') { state.brushSize = Math.min(100, state.brushSize + 2); renderProps(); return; }
    if (k === 'enter' || k === 'escape') { mode.key(k); return; }
    if (!mod && !e.altKey) {
      const tool = Object.entries(TOOL_KEYS).find(([name, key]) => key === k && mode.tools.includes(name));
      if (tool) { mode.setTool(tool[0]); renderTools(); renderProps(); }
    }
  }
  function onKeyUp(e) { if (e.key === ' ') mode?.setSpace(false); }
  window.addEventListener('keydown', onKey, true);
  window.addEventListener('keyup', onKeyUp, true);
  nameInput.addEventListener('input', () => { dirty = true; });

  await loadCostume();
  // Handy for debugging from the browser console.
  window.sunnyPaint = { get mode() { return mode; }, state, commit, done, undo, redo };
}
