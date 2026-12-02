// The editor: wires the top bar, scene list, scene view, object strip, object panel,
// layers, settings, autosave and undo/redo around one shared `ed` object.

import { startPage } from '../ui/page.js';
import { t } from '../core/i18n.js';
import { getProject, saveProject } from '../core/storage.js';
import { createScene, createGameObject, createUiObject, duplicateScene, uniqueName, uid } from '../core/project.js';
import { History } from '../core/history.js';
import { importImageFile, isImageFile, onImageLoad, getImage, saveImageBlob, loadSoundData } from '../core/assets.js';
import { decodeGifFrames } from './paint/gif.js';
import { openPaintEditor } from './paint/paint-editor.js';
import { drawSceneObjects } from '../runtime/renderer2d.js';
import { Engine } from '../runtime/engine.js';
import { h, onContext, editInPlace } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { showMenu } from '../ui/menu.js';
import { toast } from '../ui/toast.js';
import { section } from '../ui/drawer.js';
import { openSettings } from '../ui/settings-panel.js';
import { createSceneView } from './scene-view.js';
import { createObjectsBar } from './objects-bar.js';
import { createInspector } from './inspector.js';
import { createLayersPanel } from './layers.js';
import { createBlocksView } from './blocks-view.js';
import { createLevelEditor } from './level-editor.js';

const $ = (id) => document.getElementById(id);
const ui = {
  play: $('play-btn'), stop: $('stop-btn'), undo: $('undo-btn'), redo: $('redo-btn'),
  name: $('game-name'), save: $('save-state'), settings: $('settings-btn'),
  scenes: $('scenes'), stageWrap: $('stage-wrap'), objects: $('objects'), inspector: $('inspector'),
  file: $('file-input'),
};

await startPage();

const projectId = new URLSearchParams(location.search).get('project');
const project = projectId ? await getProject(projectId) : null;
if (!project || project.trashedAt) {
  document.body.className = 'player';
  document.body.replaceChildren(h('div', { class: 'player-msg', html: icon('alert') },
    t('editor.notFound'),
    h('a', { class: 'btn btn-accent', href: 'index.html' }, t('action.home'))));
  throw new Error('project not found');
}

const history = new History(project);
let currentSceneId = project.settings.startScene ?? project.scenes[0]?.id;
const activeLayers = new Map(); // sceneId → layerId

// Everything the editor modules share.
const ed = {
  project,
  history,
  playing: false,
  tileMode: false,
  selectedId: null,
  view: 'scene', // 'scene' or 'blocks' (what the middle area shows)
  scene: () => project.scenes.find((s) => s.id === currentSceneId) ?? project.scenes[0],
  selected: () => (ed.selectedId && ed.scene()?.objects.find((o) => o.id === ed.selectedId)) || null,
  change: (label, fn, opts) => history.change(label, fn, opts),
  select(id) {
    if (id) ed.tileMode = false;
    if (id !== ed.selectedId) ed.selectedHitboxId = null;
    ed.selectedId = id;
    renderAll();
  },
  selectedHitboxId: null,
  selectHitbox(id) {
    ed.selectedHitboxId = id;
    renderAll();
  },
  activeLayer() {
    const scene = ed.scene();
    return scene.layers.find((l) => l.id === activeLayers.get(scene.id)) ?? scene.layers[scene.layers.length - 1];
  },
  setActiveLayer(id) {
    activeLayers.set(ed.scene().id, id);
    renderAll();
  },
  onLiveChange: () => inspector.refreshValues(),
  refresh: () => renderAll(),
  pickImages,
  viewCenter: () => sceneView.center(),
  openPaint: (opts) => openPaintEditor(ed, opts),
  addUi(kind) {
    const scene = ed.scene();
    const { width, height } = project.settings;
    const pos = { text: [150, 40], bar: [130, 90], button: [width / 2, height / 2], panel: [width / 2, height - 90] }[kind];
    const o = createUiObject(kind, uniqueName(t(`ui.kind.${kind}`), scene.objects.map((x) => x.name)), ed.activeLayer().id,
      kind === 'button' ? { text: t('ui.defaultButton') } : kind === 'panel' ? { text: t('ui.defaultPanel') } : kind === 'text' ? { text: t('blocks.def.score') } : {});
    [o.transform.x, o.transform.y] = pos.map(Math.round);
    ed.change('add interface', () => { scene.objects.push(o); });
    ed.select(o.id);
  },
  importImages,
  renameObject,
  objectMenu,
};

// ---------- Autosave ----------

let saveTimer = null;
let saveInFlight = Promise.resolve();

function setSaveState(state) {
  ui.save.dataset.state = state;
  ui.save.innerHTML = icon(state === 'error' ? 'alert' : state);
  const label = t('save.' + state);
  ui.save.dataset.tip = label;
  ui.save.setAttribute('aria-label', label);
}

function scheduleSave() {
  setSaveState('saving');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSave, 400);
}

function flushSave() {
  if (!saveTimer) return saveInFlight;
  clearTimeout(saveTimer);
  saveTimer = null;
  saveInFlight = saveInFlight
    .then(() => saveProject(project))
    .then(() => { if (!saveTimer) setSaveState('saved'); })
    .catch((err) => { console.error(err); setSaveState('error'); });
  return saveInFlight;
}

document.addEventListener('visibilitychange', () => { if (document.hidden) flushSave(); });
window.addEventListener('pagehide', flushSave);

history.addEventListener('change', () => {
  scheduleSave();
  renderAll();
});

// ---------- Modules ----------

const sceneView = createSceneView(ed, ui.stageWrap);
const layersPanel = createLayersPanel(ed, ui.stageWrap);
const objectsBar = createObjectsBar(ed, ui.objects);
const inspector = createInspector(ed, ui.inspector);
const blocksView = createBlocksView(ed, ui.stageWrap);
const levelEditor = createLevelEditor(ed, ui.stageWrap);
ed.levelEditor = levelEditor.api;
ed.sceneThumb = (scene) => sceneThumb(scene);

let imageRenderQueued = false;
onImageLoad(() => {
  if (imageRenderQueued) return;
  imageRenderQueued = true;
  setTimeout(() => { imageRenderQueued = false; renderAll(); }, 50);
});

// ---------- Top bar ----------

function renderTopBar() {
  ui.name.textContent = project.name;
  document.title = `${project.name} · Sunny Engine`;
  ui.undo.disabled = !history.canUndo;
  ui.redo.hidden = !history.canRedo;
  ui.play.disabled = ed.playing;
  ui.stop.disabled = !ed.playing;
}

ui.name.addEventListener('click', () => {
  editInPlace(ui.name, { onCommit: (v) => ed.change('rename game', () => { project.name = v; }) });
});

ui.undo.addEventListener('click', () => { blocksView.flush(); history.undo(); });
ui.redo.addEventListener('click', () => history.redo());
onContext(ui.undo, (e) => showMenu(e.clientX, e.clientY, [
  { label: t('action.undoShort'), icon: 'undo', disabled: !history.canUndo, action: () => history.undo() },
  { label: t('action.redoShort'), icon: 'redo', disabled: !history.canRedo, action: () => history.redo() },
]));

// ▶ plays the scene being edited on a copy; ⏹ throws the copy away.
let engine = null;
let gameCanvas = null;
let fitObserver = null;

function fitGameCanvas() {
  if (!gameCanvas) return;
  const { width, height } = project.settings;
  const r = ui.stageWrap.getBoundingClientRect();
  const k = Math.max(0.05, Math.min((r.width - 32) / width, (r.height - 32) / height));
  gameCanvas.style.width = `${Math.floor(width * k)}px`;
  gameCanvas.style.height = `${Math.floor(height * k)}px`;
}

function setPlaying(on) {
  if (on === ed.playing) return;
  ed.playing = on;
  document.body.classList.toggle('playing', on);
  if (on) {
    gameCanvas = h('canvas', { class: 'game-canvas', tabIndex: -1, 'aria-label': project.name });
    if (project.settings.pixelArt) gameCanvas.style.imageRendering = 'pixelated';
    ui.stageWrap.append(gameCanvas);
    fitObserver = new ResizeObserver(fitGameCanvas);
    fitObserver.observe(ui.stageWrap);
    fitGameCanvas();
    blocksView.flush();
    blocksView.clearErrors();
    engine = new Engine({ project, canvas: gameCanvas, getImage, loadSound: loadSoundData, texts: (k) => t(`game.${k}`) });
    engine.interpreter.onError = (objectId, blockId) => {
      blocksView.markError(objectId, blockId);
      const obj = project.scenes.flatMap((s) => s.objects).find((o) => o.id === objectId);
      toast(t('blocks.errorToast', { name: obj?.name ?? '?' }), { iconName: 'alert' });
    };
    engine.start(ed.scene().id);
    window.sunnyEngine = engine; // handy for debugging from the browser console
    gameCanvas.focus({ preventScroll: true });
  } else {
    engine?.stop();
    engine = null;
    fitObserver?.disconnect();
    gameCanvas?.remove();
    gameCanvas = null;
  }
  sceneView.setPlaying();
  renderAll();
  if (!on) ui.play.focus({ preventScroll: true });
}
ui.play.addEventListener('click', () => setPlaying(true));
ui.stop.addEventListener('click', () => setPlaying(false));
onContext(ui.play, (e) => showMenu(e.clientX, e.clientY, [
  { label: t('action.playFullscreen'), icon: 'fullscreen', action: openFullscreenPlayer },
]));

async function openFullscreenPlayer() {
  await flushSave();
  window.open(`play.html?project=${encodeURIComponent(project.id)}`, '_blank');
}

// ---------- Images → objects / costumes ----------

let pickMode = null;

function pickImages(opts = {}) {
  pickMode = opts;
  ui.file.value = '';
  ui.file.click();
}

ui.file.addEventListener('change', () => {
  const files = [...ui.file.files];
  if (pickMode?.asCostumes) addCostumes(files);
  else importImages(files);
});

// Each file becomes a group of pictures: one picture, or every frame of an animated GIF
// (then an animation is made from them too).
async function readImages(files) {
  const groups = [];
  for (const f of files.filter(isImageFile)) {
    try {
      const frames = await decodeGifFrames(f);
      const name = (f.name || '').replace(/\.[^.]+$/, '').slice(0, 40) || t('default.objectName');
      if (frames) {
        const metas = [];
        for (const [i, fr] of frames.entries()) {
          metas.push(await saveImageBlob(project.id, fr.blob, { name: `${name} ${i + 1}`, width: fr.width, height: fr.height }));
        }
        const avg = frames.reduce((a, fr) => a + (fr.duration || 100), 0) / frames.length;
        groups.push({ metas, anim: { id: uid('anim'), name, frames: metas.map((m) => m.id), fps: Math.max(1, Math.min(60, Math.round(1000 / avg))), loop: true } });
      } else {
        groups.push({ metas: [await importImageFile(project.id, f)], anim: null });
      }
    } catch (err) {
      console.warn(err);
      toast(t('editor.importError'), { iconName: 'alert' });
    }
  }
  if (files.length && !files.some(isImageFile)) toast(t('editor.importError'), { iconName: 'alert' });
  return groups;
}

// One new object per file, placed at `at` (world point) or the middle of the view.
async function importImages(files, at = null) {
  if (ed.playing) return;
  const groups = await readImages(files);
  if (!groups.length) return;
  const scene = ed.scene();
  const layer = ed.activeLayer();
  const { width, height } = project.settings;
  const [cx, cy] = at ?? sceneView.center();
  const objs = groups.map(({ metas, anim }, i) => {
    const m = metas[0];
    const o = createGameObject(uniqueName(anim?.name || m.name || t('default.objectName'), scene.objects.map((x) => x.name)), layer.id);
    o.costumes = metas.map((x) => x.id);
    if (anim) o.animations = [anim];
    // Big pictures start at a size that fits comfortably on the game screen.
    const k = Math.min(1, (width * 0.6) / m.width, (height * 0.6) / m.height);
    const sc = Math.round(k * 100) / 100 || 0.01;
    o.transform.scaleX = sc;
    o.transform.scaleY = sc;
    o.transform.x = Math.round(cx + i * 24);
    o.transform.y = Math.round(cy + i * 24);
    return o;
  });
  ed.change('add objects', () => {
    project.assets.images.push(...groups.flatMap((g) => g.metas));
    scene.objects.push(...objs);
  });
  ed.select(objs[objs.length - 1].id);
}

async function addCostumes(files) {
  const obj = ed.selected();
  if (!obj) return;
  const groups = await readImages(files);
  if (!groups.length) return;
  ed.change('add costumes', () => {
    project.assets.images.push(...groups.flatMap((g) => g.metas));
    const o = ed.selected();
    o.costumes.push(...groups.flatMap((g) => g.metas.map((m) => m.id)));
    o.currentCostume = o.costumes.length - 1;
    for (const g of groups) if (g.anim) (o.animations ||= []).push(g.anim);
  });
}

// Paste an image (Ctrl+V) → new object.
document.addEventListener('paste', (e) => {
  if (e.target.closest('input, textarea, [contenteditable]')) return;
  const files = [...(e.clipboardData?.files || [])].filter(isImageFile);
  if (files.length) { e.preventDefault(); importImages(files); }
});

// ---------- Object actions ----------

function renameObject(obj, nameEl) {
  editInPlace(nameEl, { onCommit: (v) => ed.change('rename object', () => { obj.name = v; }) });
}

function duplicateObject(obj) {
  const scene = ed.scene();
  const copy = structuredClone(obj);
  copy.id = uid('obj');
  copy.name = uniqueName(obj.name, scene.objects.map((o) => o.name));
  copy.transform.x += 24;
  copy.transform.y += 24;
  ed.change('duplicate object', () => { scene.objects.splice(scene.objects.indexOf(obj) + 1, 0, copy); });
  ed.select(copy.id);
}

function deleteObject(obj) {
  const scene = ed.scene();
  ed.change('delete object', () => {
    scene.objects = scene.objects.filter((o) => o.id !== obj.id);
    if (scene.camera.follow === obj.id) scene.camera.follow = null;
  });
  if (ed.selectedId === obj.id) ed.select(null);
  const step = history.undoStack.at(-1);
  toast(t('editor.objectDeleted', { name: obj.name }), {
    iconName: 'trash',
    action: { label: t('action.undoShort'), fn: () => { if (history.undoStack.at(-1) === step) { history.undo(); ed.select(obj.id); } } },
  });
}

function restack(obj, toFront) {
  const scene = ed.scene();
  ed.change(toFront ? 'to front' : 'to back', () => {
    const i = scene.objects.findIndex((o) => o.id === obj.id);
    const [o] = scene.objects.splice(i, 1);
    if (toFront) scene.objects.push(o); else scene.objects.unshift(o);
  });
}

function objectMenu(obj, nameEl) {
  return [
    { label: t('action.rename'), icon: 'pencil', action: () => renameObject(obj, nameEl) },
    { label: t('action.duplicate'), icon: 'copy', action: () => duplicateObject(obj) },
    { label: t('inspector.costumes'), icon: 'costume', action: () => { ed.select(obj.id); inspector.showTab('costumes'); } },
    { label: t('paint.editCostume'), icon: 'tBrush', action: () => { ed.select(obj.id); ed.openPaint({ objectId: obj.id }); } },
    'sep',
    { label: t('editor.bringFront'), icon: 'toFront', action: () => restack(obj, true) },
    { label: t('editor.sendBack'), icon: 'toBack', action: () => restack(obj, false) },
    { label: t('inspector.flipH'), icon: 'flipH', action: () => ed.change('flip', () => { obj.transform.scaleX = -obj.transform.scaleX; }) },
    { label: t(obj.isTemplate ? 'inspector.notTemplate' : 'inspector.makeTemplate'), icon: 'copy', action: () => ed.change('template', () => { obj.isTemplate = !obj.isTemplate; }) },
    'sep',
    { label: t('action.delete'), icon: 'trash', danger: true, action: () => deleteObject(obj) },
  ];
}

// ---------- Keyboard ----------

document.addEventListener('keydown', (e) => {
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  if (typing || document.querySelector('dialog[open]') || document.body.classList.contains('painting')) return;
  const mod = e.ctrlKey || e.metaKey;
  const k = e.key.toLowerCase();
  // Inside the blocks workspace, only our undo/redo; Blockly handles the other keys.
  if (e.target.closest('.blocks-host, .blocklyWidgetDiv, .blocklyDropDownDiv')) {
    if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); blocksView.flush(); history.undo(); }
    else if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); history.redo(); }
    return;
  }
  if (mod && k === 'z' && !e.shiftKey) { e.preventDefault(); history.undo(); return; }
  if (mod && (k === 'y' || (k === 'z' && e.shiftKey))) { e.preventDefault(); history.redo(); return; }
  if (e.key === 'Escape' && ed.playing) { setPlaying(false); return; }
  if (ed.playing) return;

  if (ed.levelEditor?.key(e)) { e.preventDefault(); return; }
  if (ed.hitboxEditor?.key(e)) { e.preventDefault(); return; }
  if (!mod && k === 'f') { sceneView.frameSelected(); return; }
  const obj = ed.selected();
  if (e.key === 'Escape' && obj) { ed.select(null); return; }
  if (!obj) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteObject(obj); }
  else if (mod && k === 'd') { e.preventDefault(); duplicateObject(obj); }
  else if (e.key.startsWith('Arrow') && !e.target.closest('.menu, .layers-pop')) {
    e.preventDefault();
    const step = e.shiftKey ? 10 : 1;
    const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
    const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
    ed.change('nudge', () => { obj.transform.x += dx; obj.transform.y += dy; }, { merge: `nudge-${obj.id}` });
  }
});

// ---------- Scenes ----------

function sceneThumb(scene) {
  const { width, height, backgroundColor } = project.settings;
  const c = h('canvas', { class: 'scene-thumb', width: 160, height: Math.max(1, Math.round((160 * height) / width)) });
  const cx = c.getContext('2d');
  const k = 160 / width;
  cx.fillStyle = backgroundColor;
  cx.fillRect(0, 0, c.width, c.height);
  cx.setTransform(k, 0, 0, k, 0, 0);
  drawSceneObjects(cx, project, scene, getImage, { x: 0, y: 0 }, { withFixed: true });
  return c;
}

function renderScenes() {
  const tiles = project.scenes.map((s) => {
    const name = h('span', { class: 'scene-name' }, s.name);
    const isStart = s.id === project.settings.startScene;
    const tile = h('button', {
      class: 'scene-tile',
      'aria-current': String(s.id === ed.scene()?.id),
      onclick: () => { if (currentSceneId !== s.id) { currentSceneId = s.id; ed.selectedId = null; sceneView.fit(); renderAll(); } },
      ondblclick: () => renameScene(s, name),
    },
    sceneThumb(s),
    name,
    isStart ? h('span', { class: 'scene-start', html: icon('star'), dataset: { tip: t('editor.startScene') } }) : null);
    onContext(tile, (e) => showMenu(e.clientX, e.clientY, sceneMenu(s, name)));
    return tile;
  });
  const add = h('button', { class: 'add-tile', html: icon('plus'), onclick: addScene, 'aria-label': t('editor.addScene'), dataset: { tip: t('editor.addScene') } });
  ui.scenes.replaceChildren(h('div', { class: 'panel-title' }, t('editor.scenes')), ...tiles, add);
}

function sceneMenu(s, nameEl) {
  return [
    { label: t('action.rename'), icon: 'pencil', action: () => renameScene(s, nameEl) },
    { label: t('action.duplicate'), icon: 'copy', action: () => dupScene(s) },
    { label: t('editor.setStartScene'), icon: 'star', disabled: s.id === project.settings.startScene, action: () => ed.change('start scene', () => { project.settings.startScene = s.id; }) },
    'sep',
    { label: t('action.delete'), icon: 'trash', danger: true, disabled: project.scenes.length < 2, action: () => deleteScene(s) },
  ];
}

const sceneNames = () => project.scenes.map((s) => s.name);

function goToScene(id) {
  currentSceneId = id;
  ed.selectedId = null;
  sceneView.fit();
  renderAll();
}

function addScene() {
  const scene = createScene(uniqueName(`${t('default.sceneName')} ${project.scenes.length + 1}`, sceneNames()), `${t('default.layerName')} 1`);
  ed.change('add scene', () => { project.scenes.push(scene); });
  goToScene(scene.id);
}

function dupScene(s) {
  const copy = duplicateScene(s, uniqueName(t('default.copyOf', { name: s.name }), sceneNames()));
  ed.change('duplicate scene', () => { project.scenes.splice(project.scenes.findIndex((x) => x.id === s.id) + 1, 0, copy); });
  goToScene(copy.id);
}

function renameScene(s, nameEl) {
  editInPlace(nameEl, { onCommit: (v) => ed.change('rename scene', () => { project.scenes.find((x) => x.id === s.id).name = v; }) });
}

function deleteScene(s) {
  if (project.scenes.length < 2) return;
  ed.change('delete scene', () => {
    project.scenes = project.scenes.filter((x) => x.id !== s.id);
    if (project.settings.startScene === s.id) project.settings.startScene = project.scenes[0].id;
  });
  const step = history.undoStack.at(-1);
  toast(t('editor.sceneDeleted', { name: s.name }), {
    iconName: 'trash',
    action: { label: t('action.undoShort'), fn: () => { if (history.undoStack.at(-1) === step) { history.undo(); goToScene(s.id); } } },
  });
}

// ---------- Settings ----------

let settingsFields = null;

function gameSection() {
  const s = project.settings;
  const name = h('input', { class: 'input', value: project.name, maxLength: 60 });
  name.addEventListener('input', () => {
    const v = name.value.trim();
    if (v) ed.change('rename game', () => { project.name = v; }, { merge: 'game-name' });
  });
  const bg = h('input', { class: 'input color-input', type: 'color', value: s.backgroundColor });
  bg.addEventListener('input', () => ed.change('background', () => { project.settings.backgroundColor = bg.value; }, { merge: 'bg' }));
  const pixel = h('input', { type: 'checkbox', checked: s.pixelArt });
  pixel.addEventListener('change', () => ed.change('pixel art', () => { project.settings.pixelArt = pixel.checked; }));

  const sizeInput = (key) => {
    const input = h('input', { class: 'input', type: 'number', min: 64, max: 4096, step: 1, value: s[key] });
    input.addEventListener('change', () => {
      const v = Math.round(Number(input.value));
      if (v >= 64 && v <= 4096) { ed.change('size', () => { project.settings[key] = v; }); sceneView.fit(); }
      else input.value = project.settings[key];
    });
    return input;
  };
  const width = sizeInput('width');
  const height = sizeInput('height');
  settingsFields = { name, bg, pixel, width, height };

  return section(t('settings.game'), 'image',
    [
      h('label', { class: 'field' }, h('span', {}, t('settings.name')), name),
      h('label', { class: 'field' }, h('span', {}, t('settings.background')), bg),
    ],
    [
      h('div', { class: 'field-row' },
        h('label', { class: 'field' }, h('span', {}, t('settings.width')), width),
        h('label', { class: 'field' }, h('span', {}, t('settings.height')), height)),
      h('label', { class: 'switch' }, h('span', {}, t('settings.pixelArt')), pixel),
      h('button', { class: 'btn', onclick: openFullscreenPlayer, html: icon('fullscreen') }, t('action.playFullscreen')),
    ]);
}

function renderSettings() {
  if (!settingsFields || !settingsFields.name.isConnected) return;
  const f = settingsFields;
  const s = project.settings;
  if (document.activeElement !== f.name) f.name.value = project.name;
  if (document.activeElement !== f.bg) f.bg.value = s.backgroundColor;
  f.pixel.checked = s.pixelArt;
  if (document.activeElement !== f.width) f.width.value = s.width;
  if (document.activeElement !== f.height) f.height.value = s.height;
}

ui.settings.addEventListener('click', () => openSettings({ sections: [gameSection()] }));

// ---------- Render ----------

function renderAll() {
  if (!project.scenes.some((s) => s.id === currentSceneId)) currentSceneId = project.scenes[0]?.id;
  if (ed.selectedId && !ed.selected()) ed.selectedId = null;
  renderTopBar();
  renderScenes();
  objectsBar.render();
  inspector.render();
  blocksView.render();
  levelEditor.render();
  layersPanel.render();
  renderSettings();
  sceneView.request();
}

setSaveState('saved');
renderAll();
window.sunnyEditor = ed; // handy for debugging from the browser console
