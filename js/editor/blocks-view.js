// The Blocks tab: a Blockly workspace (Scratch-like "zelos" look) covering the stage,
// showing the selected object's scripts. Every change is saved into the project
// through the editor history, so the top-bar Undo works for blocks too.

import { h } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t, getLang } from '../core/i18n.js';
import { getPrefs } from '../core/prefs.js';
import { categories } from './blocks/index.js';
import { blockCtx, rememberValues } from './blocks/kit.js';

const BLOCKLY_VERSION = '13.5.0';
const CDN = `https://cdn.jsdelivr.net/npm/blockly@${BLOCKLY_VERSION}`;
const BLOCKLY_LANG = { fr: 'fr', en: 'en', zh: 'zh-hans', hi: 'hi', es: 'es', ar: 'ar', bn: 'bn', pt: 'pt', ru: 'ru', ur: 'ur', id: 'id' };

let blocklyPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.onload = resolve;
    s.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.append(s);
  });
}

function loadBlockly() {
  if (!blocklyPromise) {
    blocklyPromise = loadScript(`${CDN}/blockly_compressed.js`)
      .then(() => loadScript(`${CDN}/msg/${BLOCKLY_LANG[getLang()] || 'en'}.js`).catch(() => {}))
      .then(() => window.Blockly);
  }
  return blocklyPromise;
}

const shade = (hex, k) => {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((v) => ch(v).toString(16).padStart(2, '0')).join('');
};

// Category icons in the toolbox, drawn with the app's own SVG icons.
function injectCategoryCss(cats) {
  const rules = cats.map((c) => {
    const svg = icon(c.icon).replace('class="icon "', 'xmlns="http://www.w3.org/2000/svg" width="24" height="24"');
    const uri = `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
    return `.cat-icon.cat-${c.id}{-webkit-mask:${uri} center/22px no-repeat;mask:${uri} center/22px no-repeat;background:${c.colour};}`;
  });
  document.head.append(h('style', {}, rules.join('\n')));
}

export function createBlocksView(ed, wrap) {
  const host = h('div', { class: 'blocks-host', hidden: true });
  const loading = h('div', { class: 'blocks-loading', html: icon('puzzle') });
  host.append(loading);
  wrap.append(host);

  let Blockly = null;
  let ws = null;
  let cats = null;
  let loadedFor = null;   // object id shown
  let lastJson = null;    // JSON string last loaded or saved
  let quiet = false;      // true while we load scripts (ignore change events)
  let saveTimer = null;
  let pendingFor = null;
  const errors = new Map(); // object id → block id with a problem

  function theme() {
    const dark = document.documentElement.dataset.theme === 'dark';
    const blockStyles = {};
    const categoryStyles = {};
    for (const c of cats) {
      blockStyles[`${c.id}_blocks`] = { colourPrimary: c.colour, colourSecondary: shade(c.colour, 0.55), colourTertiary: shade(c.colour, -0.25) };
      categoryStyles[c.id] = { colour: c.colour };
    }
    return Blockly.Theme.defineTheme(dark ? 'sunny-dark' : 'sunny-light', {
      base: Blockly.Themes.Classic,
      blockStyles,
      categoryStyles,
      componentStyles: dark
        ? { workspaceBackgroundColour: '#1B1611', toolboxBackgroundColour: '#261F18', toolboxForegroundColour: '#FBF0DF', flyoutBackgroundColour: '#30271E', flyoutForegroundColour: '#FBF0DF', flyoutOpacity: 0.97, scrollbarColour: '#57483A', insertionMarkerColour: '#FFB400' }
        : { workspaceBackgroundColour: '#FFFBF3', toolboxBackgroundColour: '#FFFFFF', toolboxForegroundColour: '#2E2117', flyoutBackgroundColour: '#FFF3DC', flyoutForegroundColour: '#2E2117', flyoutOpacity: 0.97, scrollbarColour: '#DDC296', insertionMarkerColour: '#FF7A1A' },
      fontStyle: { family: "'Nunito Variable', Nunito, system-ui, sans-serif", weight: '700', size: 12 },
      startHats: true,
    });
  }

  function defineBlocks() {
    const defs = [
      { type: 'num', message0: '%1', args0: [{ type: 'field_number', name: 'NUM', value: 0 }], output: null, style: 'operators_blocks' },
      { type: 'text', message0: '%1', args0: [{ type: 'field_input', name: 'TEXT', text: '' }], output: null, style: 'operators_blocks' },
    ];
    for (const c of cats) for (const it of [...c.items, ...(c.listItems || [])]) defs.push({ ...it.def, style: `${c.id}_blocks` });
    Blockly.common.defineBlocksWithJsonArray(defs);
  }

  function toolbox() {
    return {
      kind: 'categoryToolbox',
      contents: cats.map((c) => ({
        kind: 'category',
        name: t(`cat.${c.id}`),
        categorystyle: c.id,
        cssConfig: { icon: `cat-icon cat-${c.id}` },
        ...(c.custom ? { custom: c.custom } : { contents: c.items.map((it) => it.toolbox) }),
      })),
    };
  }

  // The Variables category lists what exists, plus a "make a variable" button.
  function variablesFlyout() {
    const varCat = cats.find((c) => c.id === 'variables');
    const obj = ed.selected();
    const names = [...(obj?.variables ?? []).map((v) => v.name), ...ed.project.globals.variables.map((v) => v.name)];
    const items = [{ kind: 'button', text: t('blocks.newVariable'), callbackKey: 'SUNNY_NEW_VAR' }];
    for (const name of names) items.push({ kind: 'block', type: 'va_get', fields: { VAR: name } });
    if (names.length) {
      for (const it of varCat.items) {
        if (it.def.type === 'va_get') continue;
        items.push({ ...it.toolbox, fields: { VAR: names[0] } });
      }
    }
    // Lists
    const lists = [...(obj?.lists ?? []).map((l) => l.name), ...ed.project.globals.lists.map((l) => l.name)];
    items.push({ kind: 'sep', gap: 32 }, { kind: 'button', text: t('blocks.newList'), callbackKey: 'SUNNY_NEW_LIST' });
    if (lists.length) for (const it of varCat.listItems) items.push({ ...it.toolbox, fields: { LIST: lists[0] } });
    return items;
  }

  function newVariableDialog(isList = false) {
    const obj = ed.selected();
    if (!obj) return;
    const input = h('input', { class: 'input', maxLength: 30, placeholder: t(isList ? 'blocks.listName' : 'blocks.varName') });
    const scopeObj = h('input', { type: 'radio', name: 'scope', value: 'object', checked: true });
    const scopeAll = h('input', { type: 'radio', name: 'scope', value: 'game' });
    const ok = h('button', { class: 'btn btn-big btn-accent', value: 'yes' }, t('blocks.create'));
    const cancel = h('button', { class: 'btn btn-big', value: 'no', formnovalidate: true }, t('action.cancel'));
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog' },
        h('div', { class: 'dialog-icon', html: icon('box') }),
        h('h2', {}, t(isList ? 'blocks.newList' : 'blocks.newVariable')),
        h('label', { class: 'field' }, input),
        h('div', { class: 'radio-row' },
          h('label', { class: 'radio-card' }, scopeObj, h('span', {}, t('blocks.forThisObject'))),
          h('label', { class: 'radio-card' }, scopeAll, h('span', {}, t('blocks.forAllGame')))),
        h('div', { class: 'dialog-actions' }, cancel, ok)));
    document.body.append(dlg);
    dlg.addEventListener('close', () => {
      const name = input.value.trim();
      dlg.remove();
      if (dlg.returnValue !== 'yes' || !name) return;
      const pool = isList ? [...(obj.lists || []), ...ed.project.globals.lists] : [...obj.variables, ...ed.project.globals.variables];
      if (pool.some((v) => v.name === name)) return;
      ed.change(isList ? 'new list' : 'new variable', () => {
        if (isList) (scopeAll.checked ? ed.project.globals.lists : (ed.selected().lists ||= [])).push({ name, items: [] });
        else (scopeAll.checked ? ed.project.globals.variables : ed.selected().variables).push({ name, value: 0 });
      });
      ws?.refreshToolboxSelection();
    });
    dlg.showModal();
    input.focus();
  }

  async function ensure() {
    if (ws) return true;
    try {
      Blockly = await loadBlockly();
    } catch (err) {
      console.error(err);
      loading.classList.add('failed');
      loading.innerHTML = icon('alert');
      loading.append(h('span', {}, t('blocks.loadError')));
      return false;
    }
    if (ws) return true;
    cats = categories();
    injectCategoryCss(cats);
    defineBlocks();
    // Our own undo (history) handles Ctrl+Z, so blocks join the rest of the editor's undo.
    for (const id of ['undo', 'redo']) { try { Blockly.ShortcutRegistry.registry.unregister(id); } catch { /* not registered */ } }
    for (const id of ['undoWorkspace', 'redoWorkspace']) { try { Blockly.ContextMenuRegistry.registry.unregister(id); } catch { /* not registered */ } }

    loading.remove();
    ws = Blockly.inject(host, {
      renderer: 'zelos',
      theme: theme(),
      toolbox: toolbox(),
      trashcan: true,
      sounds: false,
      move: { scrollbars: true, drag: true, wheel: true },
      zoom: { controls: true, wheel: false, startScale: 0.8, maxScale: 2, minScale: 0.4, scaleSpeed: 1.15 },
      grid: { spacing: 32, length: 2, colour: 'rgba(160,130,90,.18)', snap: false },
      rtl: document.documentElement.dir === 'rtl',
    });
    ws.registerToolboxCategoryCallback('SUNNY_VARIABLES', variablesFlyout);
    ws.registerButtonCallback('SUNNY_NEW_VAR', () => newVariableDialog(false));
    ws.registerButtonCallback('SUNNY_NEW_LIST', () => newVariableDialog(true));
    ws.addChangeListener(onChange);
    new ResizeObserver(() => { if (!host.hidden) Blockly.svgResize(ws); }).observe(host);
    const retheme = () => ws.setTheme(theme());
    window.addEventListener('sunny:prefs', (e) => { if (e.detail.key === 'theme') retheme(); });
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (getPrefs().theme === 'auto') retheme(); });
    return true;
  }

  function onChange(e) {
    if (quiet || e.isUiEvent || !loadedFor) return;
    pendingFor = loadedFor;
    clearTimeout(saveTimer);
    saveTimer = setTimeout(flush, 250);
  }

  function flush() {
    clearTimeout(saveTimer);
    saveTimer = null;
    if (!ws || !pendingFor) return;
    const id = pendingFor;
    pendingFor = null;
    const json = Blockly.serialization.workspaces.save(ws);
    const s = JSON.stringify(json);
    if (s === lastJson) return;
    lastJson = s;
    ed.change('blocks', () => {
      const obj = ed.scene().objects.find((o) => o.id === id);
      if (obj) obj.scripts = [json];
    }, { merge: `blocks-${id}` });
  }

  function load(obj) {
    const json = obj.scripts?.[0] ?? null;
    blockCtx.knownVars.clear();
    blockCtx.knownTargets.clear();
    blockCtx.knownHitboxes.clear();
    blockCtx.knownAnims.clear();
    blockCtx.knownScenes.clear();
    blockCtx.knownTilemaps.clear();
    blockCtx.knownSounds.clear();
    blockCtx.knownLists.clear();
    rememberValues(json);
    quiet = true;
    Blockly.Events.disable();
    try {
      ws.clear();
      if (json) Blockly.serialization.workspaces.load(json, ws);
    } catch (err) {
      console.warn('could not load blocks', err);
    } finally {
      Blockly.Events.enable();
      quiet = false;
    }
    loadedFor = obj.id;
    lastJson = JSON.stringify(json);
    showError(obj.id);
    ws.refreshToolboxSelection?.();
  }

  function showError(objId) {
    const blockId = errors.get(objId);
    if (!ws || !blockId) return;
    const b = ws.getBlockById(blockId);
    if (b) { b.setWarningText(t('blocks.error')); ws.centerOnBlock?.(blockId); }
  }

  async function render() {
    const obj = ed.selected();
    const show = ed.view === 'blocks' && !!obj && !ed.playing;
    document.body.classList.toggle('blocks-mode', show);
    if (!show) {
      if (pendingFor) flush();
      host.hidden = true;
      return;
    }
    host.hidden = false;
    if (!(await ensure())) return;
    if (pendingFor && pendingFor !== obj.id) flush();
    blockCtx.project = ed.project;
    blockCtx.scene = ed.scene;
    blockCtx.object = ed.selected;
    const s = JSON.stringify(obj.scripts?.[0] ?? null);
    if (loadedFor !== obj.id || (s !== lastJson && !pendingFor)) load(obj);
    Blockly.svgResize(ws);
  }

  return {
    render,
    flush,
    // Called by the engine when a block fails while playing.
    markError(objId, blockId) {
      errors.set(objId, blockId);
      if (loadedFor === objId) showError(objId);
    },
    clearErrors() {
      errors.clear();
      ws?.getAllBlocks(false).forEach((b) => b.setWarningText(null));
    },
  };
}
