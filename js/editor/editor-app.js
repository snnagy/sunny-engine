// The editor: top bar, scene list, stage preview, settings, autosave, undo/redo.

import { startPage } from '../ui/page.js';
import { t } from '../core/i18n.js';
import { getProject, saveProject } from '../core/storage.js';
import { createScene, duplicateScene, uniqueName } from '../core/project.js';
import { History } from '../core/history.js';
import { h, onContext, editInPlace } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { showMenu } from '../ui/menu.js';
import { toast } from '../ui/toast.js';
import { section } from '../ui/drawer.js';
import { openSettings } from '../ui/settings-panel.js';

const $ = (id) => document.getElementById(id);
const ui = {
  play: $('play-btn'), stop: $('stop-btn'), undo: $('undo-btn'), redo: $('redo-btn'),
  name: $('game-name'), save: $('save-state'), settings: $('settings-btn'),
  scenes: $('scenes'), stageWrap: $('stage-wrap'), stage: $('stage'), canvas: $('stage-canvas'), empty: $('empty-stage'),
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
let playing = false;

const currentScene = () => project.scenes.find((s) => s.id === currentSceneId) ?? project.scenes[0];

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

// ---------- Changes ----------

history.addEventListener('change', () => {
  scheduleSave();
  render();
});

function change(label, fn, opts) {
  history.change(label, fn, opts);
}

// ---------- Top bar ----------

function renderTopBar() {
  ui.name.textContent = project.name;
  document.title = `${project.name} · Sunny Engine`;
  ui.undo.disabled = !history.canUndo;
  ui.redo.hidden = !history.canRedo;
  ui.play.disabled = playing;
  ui.stop.disabled = !playing;
}

ui.name.addEventListener('click', () => {
  editInPlace(ui.name, { onCommit: (v) => change('rename game', (p) => { p.name = v; }) });
});

ui.undo.addEventListener('click', () => history.undo());
ui.redo.addEventListener('click', () => history.redo());
onContext(ui.undo, (e) => showMenu(e.clientX, e.clientY, [
  { label: t('action.undoShort'), icon: 'undo', disabled: !history.canUndo, action: () => history.undo() },
  { label: t('action.redoShort'), icon: 'redo', disabled: !history.canRedo, action: () => history.redo() },
]));

function setPlaying(on) {
  playing = on;
  document.body.classList.toggle('playing', on);
  renderTopBar();
  (on ? ui.stop : ui.play).focus({ preventScroll: true });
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

document.addEventListener('keydown', (e) => {
  const typing = e.target.closest('input, textarea, select, [contenteditable]');
  const mod = e.ctrlKey || e.metaKey;
  if (mod && !typing) {
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) { e.preventDefault(); history.undo(); }
    else if (k === 'y' || (k === 'z' && e.shiftKey)) { e.preventDefault(); history.redo(); }
  } else if (e.key === 'Escape' && playing) {
    setPlaying(false);
  }
});

// ---------- Scenes ----------

function renderScenes() {
  const tiles = project.scenes.map((s) => {
    const name = h('span', { class: 'scene-name' }, s.name);
    const isStart = s.id === project.settings.startScene;
    const tile = h('button', {
      class: 'scene-tile',
      'aria-current': String(s.id === currentScene()?.id),
      onclick: () => { currentSceneId = s.id; render(); },
      ondblclick: () => renameScene(s, name),
    },
    h('span', { class: 'scene-thumb', style: { background: project.settings.backgroundColor } }),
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
    { label: t('editor.setStartScene'), icon: 'star', disabled: s.id === project.settings.startScene, action: () => change('start scene', (p) => { p.settings.startScene = s.id; }) },
    'sep',
    { label: t('action.delete'), icon: 'trash', danger: true, disabled: project.scenes.length < 2, action: () => deleteScene(s) },
  ];
}

function sceneNames() { return project.scenes.map((s) => s.name); }

function addScene() {
  const scene = createScene(uniqueName(`${t('default.sceneName')} ${project.scenes.length + 1}`, sceneNames()));
  change('add scene', (p) => { p.scenes.push(scene); });
  currentSceneId = scene.id;
  render();
}

function dupScene(s) {
  const copy = duplicateScene(s, uniqueName(t('default.copyOf', { name: s.name }), sceneNames()));
  change('duplicate scene', (p) => { p.scenes.splice(p.scenes.findIndex((x) => x.id === s.id) + 1, 0, copy); });
  currentSceneId = copy.id;
  render();
}

function renameScene(s, nameEl) {
  editInPlace(nameEl, { onCommit: (v) => change('rename scene', (p) => { p.scenes.find((x) => x.id === s.id).name = v; }) });
}

function deleteScene(s) {
  if (project.scenes.length < 2) return;
  change('delete scene', (p) => {
    p.scenes = p.scenes.filter((x) => x.id !== s.id);
    if (p.settings.startScene === s.id) p.settings.startScene = p.scenes[0].id;
  });
  const step = history.undoStack.at(-1);
  toast(t('editor.sceneDeleted', { name: s.name }), {
    iconName: 'trash',
    action: {
      label: t('action.undoShort'),
      fn: () => { if (history.undoStack.at(-1) === step) { history.undo(); currentSceneId = s.id; render(); } },
    },
  });
}

// ---------- Stage ----------

function fitStage() {
  const { width, height } = project.settings;
  const r = ui.stageWrap.getBoundingClientRect();
  const pad = 40;
  const scale = Math.max(0.05, Math.min((r.width - pad) / width, (r.height - pad) / height));
  ui.stage.style.width = `${Math.floor(width * scale)}px`;
  ui.stage.style.height = `${Math.floor(height * scale)}px`;
}

function renderStage() {
  const { width, height, backgroundColor, pixelArt } = project.settings;
  if (ui.canvas.width !== width) ui.canvas.width = width;
  if (ui.canvas.height !== height) ui.canvas.height = height;
  ui.stage.classList.toggle('pixel', pixelArt);
  const ctx = ui.canvas.getContext('2d');
  ctx.fillStyle = backgroundColor;
  ctx.fillRect(0, 0, width, height);
  ui.empty.hidden = (currentScene()?.objects.length ?? 0) > 0;
  fitStage();
}

new ResizeObserver(fitStage).observe(ui.stageWrap);

// ---------- Settings ----------

let settingsFields = null;

function gameSection() {
  const s = project.settings;
  const name = h('input', { class: 'input', value: project.name, maxLength: 60 });
  name.addEventListener('input', () => {
    const v = name.value.trim();
    if (v) change('rename game', (p) => { p.name = v; }, { merge: 'game-name' });
  });
  const bg = h('input', { class: 'input color-input', type: 'color', value: s.backgroundColor });
  bg.addEventListener('input', () => change('background', (p) => { p.settings.backgroundColor = bg.value; }, { merge: 'bg' }));
  const pixel = h('input', { type: 'checkbox', checked: s.pixelArt });
  pixel.addEventListener('change', () => change('pixel art', (p) => { p.settings.pixelArt = pixel.checked; }));

  const sizeInput = (key) => {
    const input = h('input', { class: 'input', type: 'number', min: 64, max: 4096, step: 1, value: s[key] });
    input.addEventListener('change', () => {
      const v = Math.round(Number(input.value));
      if (v >= 64 && v <= 4096) change('size', (p) => { p.settings[key] = v; });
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

// Keep the open settings panel in sync after undo/redo.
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

function render() {
  if (!project.scenes.some((s) => s.id === currentSceneId)) currentSceneId = project.scenes[0]?.id;
  renderTopBar();
  renderScenes();
  renderStage();
  renderSettings();
}

setSaveState('saved');
render();
