// Helpers to declare blocks compactly. Every visible word comes from lang/xx.json.
// A block = { def (Blockly JSON definition), toolbox (entry with default shadows) }.
// The meaning of each block type lives in runtime/interpreter.js, never here.

import { t } from '../../core/i18n.js';

// Live editor state the dynamic dropdowns read (set by blocks-view.js).
export const blockCtx = {
  project: null,
  scene: () => null,
  object: () => null,
  // Values found in the scripts being loaded, so a saved choice is never rejected
  // by its dropdown (e.g. an object that was renamed since).
  knownVars: new Set(),
  knownTargets: new Set(),
  knownHitboxes: new Set(),
  knownAnims: new Set(),
  knownScenes: new Set(),
  knownTilemaps: new Set(),
  knownSounds: new Set(),
  knownLists: new Set(),
};

// Collect dropdown values used in saved scripts (called before loading them).
export function rememberValues(json) {
  const walk = (b) => {
    if (!b || typeof b !== 'object') return;
    if (b.fields?.VAR) blockCtx.knownVars.add(b.fields.VAR);
    if (b.fields?.TARGET) blockCtx.knownTargets.add(b.fields.TARGET);
    if (b.fields?.HB) blockCtx.knownHitboxes.add(b.fields.HB);
    if (b.fields?.ANIM) blockCtx.knownAnims.add(b.fields.ANIM);
    if (b.fields?.SCENE) blockCtx.knownScenes.add(b.fields.SCENE);
    if (b.fields?.TM) blockCtx.knownTilemaps.add(b.fields.TM);
    if (b.fields?.SOUND) blockCtx.knownSounds.add(b.fields.SOUND);
    if (b.fields?.LIST) blockCtx.knownLists.add(b.fields.LIST);
    for (const v of Object.values(b)) if (v && typeof v === 'object') walk(v);
  };
  walk(json);
}

// ---------- Arguments ----------

export const num = (name, value = 0) => ({ arg: { type: 'input_value', name }, shadow: { type: 'num', fields: { NUM: value } } });
export const text = (name, value = '') => ({ arg: { type: 'input_value', name }, shadow: { type: 'text', fields: { TEXT: value } } });
export const bool = (name) => ({ arg: { type: 'input_value', name, check: 'Boolean' } });
export const stmt = (name) => ({ arg: { type: 'input_statement', name } });
export const field = (name, value = '') => ({ arg: { type: 'field_input', name, text: value } });
export const drop = (name, options) => ({ arg: { type: 'field_dropdown', name, options } });

// Translated fixed options: opts('DIR', ['left', 'right']) → labels from "opt.left"…
export const opts = (name, values) => drop(name, values.map((v) => [t(`opt.${v}`), v]));

// Keeps a saved value that is no longer in the list (renamed object…) selectable.
function withCurrent(field, list, known) {
  const add = (v) => { if (v && !list.some((o) => o[1] === v)) list.push([v, v]); };
  add(field?.getValue?.());
  for (const v of known) add(v);
  return list.length ? list : [['?', '']];
}

// Objects of the current scene by name (+ optional "mouse" / "myself").
export function objectOptions({ mouse = false, myself = false } = {}) {
  return function () {
    const list = [];
    if (myself) list.push([t('opt.myself'), '_myself_']);
    if (mouse) list.push([t('opt.mouse'), '_mouse_']);
    const self = blockCtx.object();
    const names = new Set();
    for (const o of blockCtx.scene()?.objects ?? []) {
      if (o.id === self?.id && !myself) continue;
      if (!names.has(o.name)) { names.add(o.name); list.push([o.name, o.name]); }
    }
    for (const m of blockCtx.scene()?.tilemaps ?? []) if (!names.has(m.name)) { names.add(m.name); list.push([m.name, m.name]); }
    return withCurrent(this, list, [...blockCtx.knownTargets].filter((v) => !v.startsWith('_')));
  };
}

export function variableOptions() {
  return function () {
    const p = blockCtx.project;
    const o = blockCtx.object();
    const list = [];
    for (const v of o?.variables ?? []) list.push([v.name, v.name]);
    for (const v of p?.globals.variables ?? []) if (!list.some((x) => x[1] === v.name)) list.push([v.name, v.name]);
    return withCurrent(this, list, blockCtx.knownVars);
  };
}

// Hitbox names of the object being edited ("body" when it has none).
export function hitboxOptions() {
  return function () {
    const list = [];
    for (const hb of blockCtx.object()?.hitboxes ?? []) if (!list.some((o) => o[1] === hb.name)) list.push([hb.name, hb.name]);
    if (!list.length) list.push([t('hitbox.body'), 'body']);
    return withCurrent(this, list, blockCtx.knownHitboxes);
  };
}

// Animation names of the object being edited.
export function animOptions() {
  return function () {
    const list = (blockCtx.object()?.animations ?? []).map((a) => [a.name, a.name]);
    return withCurrent(this, list, blockCtx.knownAnims);
  };
}

export function listOptions() {
  return function () {
    const p = blockCtx.project;
    const o = blockCtx.object();
    const list = [];
    for (const l of o?.lists ?? []) list.push([l.name, l.name]);
    for (const l of p?.globals.lists ?? []) if (!list.some((x) => x[1] === l.name)) list.push([l.name, l.name]);
    return withCurrent(this, list, blockCtx.knownLists);
  };
}

export function sceneOptions() {
  return function () {
    const list = (blockCtx.project?.scenes ?? []).map((sc) => [sc.name, sc.name]);
    return withCurrent(this, list, blockCtx.knownScenes);
  };
}

export function tilemapOptions() {
  return function () {
    const list = (blockCtx.scene()?.tilemaps ?? []).map((m) => [m.name, m.name]);
    return withCurrent(this, list, blockCtx.knownTilemaps);
  };
}

export function soundOptions() {
  return function () {
    const meta = blockCtx.project?.assets.sounds ?? [];
    const list = (blockCtx.object()?.sounds ?? []).map((id) => meta.find((m) => m.id === id)).filter(Boolean).map((m) => [m.name, m.name]);
    return withCurrent(this, list, blockCtx.knownSounds);
  };
}

export const KEYS = ['space', 'arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'enter', 'any',
  ...'abcdefghijklmnopqrstuvwxyz'.split(''), ...'0123456789'.split('')];
export const keyOptions = (name) => drop(name, KEYS.map((k) => [k.length === 1 ? k.toUpperCase() : t(`key.${k}`), k]));

// ---------- Shapes ----------

function make(shape, type, key, args = [], extra = {}) {
  const def = { type, message0: t(key), args0: args.map((a) => a.arg), inputsInline: true, ...extra };
  if (shape === 'stack') { def.previousStatement = null; def.nextStatement = null; }
  if (shape === 'hat') def.nextStatement = null;
  if (shape === 'cap') def.previousStatement = null;
  if (shape === 'reporter') def.output = null;
  if (shape === 'bool') def.output = 'Boolean';
  const inputs = {};
  for (const a of args) if (a.shadow) inputs[a.arg.name] = { shadow: a.shadow };
  return { def, toolbox: { kind: 'block', type, ...(Object.keys(inputs).length ? { inputs } : {}) } };
}

export const stack = (...a) => make('stack', ...a);
export const hat = (...a) => make('hat', ...a);
export const cap = (...a) => make('cap', ...a);
export const reporter = (...a) => make('reporter', ...a);
export const boolean = (...a) => make('bool', ...a);

// A C-shaped block: message has the statement as its last %n.
export const cblock = (type, key, args, { last = false } = {}) => make(last ? 'cap' : 'stack', type, key, args);

// if / else needs two text lines.
export function ifElse(type) {
  const def = {
    type,
    message0: t('blocks.co_if'), args0: [{ type: 'input_value', name: 'COND', check: 'Boolean' }],
    message1: '%1', args1: [{ type: 'input_statement', name: 'DO' }],
    message2: t('blocks.co_else'),
    message3: '%1', args3: [{ type: 'input_statement', name: 'ELSE' }],
    previousStatement: null, nextStatement: null, inputsInline: true,
  };
  return { def, toolbox: { kind: 'block', type } };
}
