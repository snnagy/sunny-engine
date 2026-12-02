// Toolkit used to write the starter templates:
//  - a tiny language to write block scripts in JavaScript (saved as normal Blockly JSON,
//    so the scripts open as real blocks the child can read and change);
//  - pixel art from strings (original characters drawn for Sunny Engine);
//  - little sound effects synthesized as WAV files.

import { uid, createProject, createScene, createGameObject, createUiObject, createTileset, createTilemap, createLayer, createAnimation } from '../js/core/project.js';

// ---------------------------------------------------------------- blocks

let n = 0;
const bid = () => `t${(++n).toString(36)}`;

const isBlock = (v) => v && typeof v === 'object' && typeof v.type === 'string';
function val(v) {
  if (isBlock(v)) return { block: v };
  if (typeof v === 'number') return { shadow: { type: 'num', id: bid(), fields: { NUM: v } } };
  return { shadow: { type: 'text', id: bid(), fields: { TEXT: String(v ?? '') } } };
}

function chain(list) {
  const items = [list].flat(Infinity).filter(Boolean);
  for (let i = 0; i < items.length - 1; i++) items[i].next = { block: items[i + 1] };
  return items[0] || null;
}

// B(type, fields, inputs): arrays are statement inputs, everything else a value.
export function B(type, fields = {}, inputs = {}) {
  const b = { type, id: bid(), fields: { ...fields } };
  const ins = {};
  for (const [k, v] of Object.entries(inputs)) {
    if (v === undefined || v === null) continue;
    if (Array.isArray(v)) { const c = chain(v); if (c) ins[k] = { block: c }; } else ins[k] = val(v);
  }
  if (Object.keys(ins).length) b.inputs = ins;
  return b;
}

function hatWith(hat, body) {
  const c = chain(body);
  if (c) hat.next = { block: c };
  return hat;
}

// A workspace from scripts; they are laid out in columns.
export function blocks(...scripts) {
  const list = scripts.flat().filter(Boolean);
  let x = 20, y = 20, col = 0;
  for (const s of list) {
    s.x = x; s.y = y;
    y += 80 + depth(s) * 46;
    if (y > 1400) { col++; x = 20 + col * 520; y = 20; }
  }
  return { blocks: { languageVersion: 0, blocks: list } };
}
function depth(b) {
  let d = 0;
  for (let x = b; x; x = x.next?.block) {
    d++;
    for (const inp of Object.values(x.inputs || {})) if (inp.block && !inp.block.output) d += depthStmt(inp.block);
  }
  return d;
}
function depthStmt(b) { return b.type?.startsWith('co_') || b.next ? depth(b) : 0; }

// Hats
export const when = {
  start: (...body) => hatWith(B('ev_start'), body),
  key: (k, ...body) => hatWith(B('ev_key', { KEY: k }), body),
  click: (...body) => hatWith(B('ev_click'), body),
  receive: (msg, ...body) => hatWith(B('ev_receive', { MSG: msg }), body),
  clone: (...body) => hatWith(B('ev_clone'), body),
  touch: (target, ...body) => hatWith(B('cl_when_touch', { TARGET: target }), body),
  scene: (...body) => hatWith(B('lv_scene_start'), body),
};

// Statements
export const S = {
  set: (v, x) => B('va_set', { VAR: v }, { VALUE: x }),
  change: (v, x) => B('va_change', { VAR: v }, { VALUE: x }),
  save: (v) => B('va_save', { VAR: v }),
  load: (v) => B('va_load', { VAR: v }),
  forever: (...body) => B('co_forever', {}, { DO: body }),
  repeat: (times, ...body) => B('co_repeat', {}, { TIMES: times, DO: body }),
  if: (cond, ...body) => B('co_if', {}, { COND: cond, DO: body }),
  ifElse: (cond, yes, no) => B('co_if_else', {}, { COND: cond, DO: yes, ELSE: no }),
  wait: (s) => B('co_wait', {}, { SECS: s }),
  waitUntil: (c) => B('co_wait_until', {}, { COND: c }),
  repeatUntil: (c, ...body) => B('co_repeat_until', {}, { COND: c, DO: body }),
  stop: (what = 'this') => B('co_stop', { WHAT: what }),
  clone: (target = '_myself_') => B('co_clone', { TARGET: target }),
  deleteClone: () => B('co_delete_clone'),
  send: (m) => B('ev_broadcast', {}, { MSG: m }),
  sendWait: (m) => B('ev_broadcast_wait', {}, { MSG: m }),
  resetTimer: () => B('ev_reset_timer'),
  goto: (x, y) => B('mo_goto_xy', {}, { X: x, Y: y }),
  gotoObj: (t) => B('mo_goto', { TARGET: t }),
  setX: (x) => B('mo_set_x', {}, { X: x }),
  setY: (y) => B('mo_set_y', {}, { Y: y }),
  changeX: (d) => B('mo_change_x', {}, { DX: d }),
  changeY: (d) => B('mo_change_y', {}, { DY: d }),
  glide: (s, x, y) => B('mo_glide', {}, { SECS: s, X: x, Y: y }),
  point: (d) => B('mo_point', {}, { DEG: d }),
  jump: (f) => B('mo_jump', {}, { FORCE: f }),
  dash: (dir, d) => B('mo_dash', { DIR: dir }, { DIST: d }),
  vx: (v) => B('ph_set_vx', {}, { V: v }),
  vy: (v) => B('ph_set_vy', {}, { V: v }),
  addVx: (v) => B('ph_change_vx', {}, { V: v }),
  addVy: (v) => B('ph_change_vy', {}, { V: v }),
  gravity: (p) => B('ph_gravity', {}, { PCT: p }),
  physics: (type) => B('ph_type', { TYPE: type }),
  hitbox: (on, name) => B('cl_hb_enable', { ON: on ? 'on' : 'off', HB: name }),
  costume: (c) => B('lo_costume', {}, { COSTUME: c }),
  nextCostume: () => B('lo_next'),
  anim: (name) => B('lo_anim_play', { ANIM: name }),
  animWait: (name) => B('lo_anim_wait', { ANIM: name }),
  animStop: () => B('lo_anim_stop'),
  size: (p) => B('lo_size_set', {}, { PCT: p }),
  show: () => B('lo_show'),
  hide: () => B('lo_hide'),
  face: (side) => B('lo_face', { SIDE: side }),
  front: () => B('lo_front'),
  ghost: (p) => B('lo_ghost', {}, { PCT: p }),
  sound: (name) => B('so_play', { SOUND: name }),
  music: (name) => B('so_music', { SOUND: name }),
  musicStop: () => B('so_music_stop'),
  gotoScene: (name) => B('lv_goto_scene', { SCENE: name }),
  nextScene: () => B('lv_next_scene'),
  restart: () => B('lv_restart'),
  setTile: (tm, c, r, tile) => B('lv_set_tile', { TM: tm }, { COL: c, ROW: r, TILE: tile }),
  clearRow: (tm, r) => B('lv_clear_row', { TM: tm }, { ROW: r }),
  camFollow: (t = '_myself_') => B('ca_follow', { TARGET: t }),
  shake: (p, s) => B('ca_shake', {}, { POWER: p, SECS: s }),
  text: (target, txt) => B('ui_set_text', { TARGET: target }, { TEXT: txt }),
  bar: (target, v, max) => B('ui_set_bar', { TARGET: target }, { VALUE: v, MAX: max }),
  showT: (target) => B('ui_show', { TARGET: target }),
  hideT: (target) => B('ui_hide', { TARGET: target }),
  dialog: (txt) => B('ui_dialog', {}, { TEXT: txt }),
  ask: (txt) => B('ui_ask', {}, { TEXT: txt }),
  pause: () => B('ui_pause'),
  resume: () => B('ui_resume'),
  listAdd: (item, list) => B('li_add', { LIST: list }, { ITEM: item }),
  listDelete: (i, list) => B('li_delete', { LIST: list }, { N: i }),
  listClear: (list) => B('li_clear', { LIST: list }),
};

// Values
export const V = {
  v: (name) => B('va_get', { VAR: name }),
  key: (k) => B('ev_key_down', { KEY: k }),
  mouseDown: () => B('ev_mouse_down'),
  timer: () => B('ev_timer'),
  x: () => B('mo_x'),
  y: () => B('mo_y'),
  vx: () => B('ph_vx'),
  vy: () => B('ph_vy'),
  ground: () => B('ph_on_ground'),
  wall: () => B('ph_on_wall'),
  touching: (t) => B('ph_touching', { TARGET: t }),
  hb: (hb, t) => B('cl_hb_touch', { HB: hb, TARGET: t }),
  zone: (kind, t) => B('cl_zone_touch', { KIND: kind, TARGET: t }),
  costume: () => B('lo_costume_num'),
  add: (a, b) => B('op_add', {}, { A: a, B: b }),
  sub: (a, b) => B('op_sub', {}, { A: a, B: b }),
  mul: (a, b) => B('op_mul', {}, { A: a, B: b }),
  div: (a, b) => B('op_div', {}, { A: a, B: b }),
  mod: (a, b) => B('op_mod', {}, { A: a, B: b }),
  random: (a, b) => B('op_random', {}, { FROM: a, TO: b }),
  round: (a) => B('op_round', {}, { A: a }),
  abs: (a) => B('op_math', { OP: 'abs' }, { A: a }),
  floor: (a) => B('op_math', { OP: 'floor' }, { A: a }),
  gt: (a, b) => B('op_gt', {}, { A: a, B: b }),
  lt: (a, b) => B('op_lt', {}, { A: a, B: b }),
  eq: (a, b) => B('op_eq', {}, { A: a, B: b }),
  and: (a, b) => B('op_and', {}, { A: a, B: b }),
  or: (a, b) => B('op_or', {}, { A: a, B: b }),
  not: (a) => B('op_not', {}, { A: a }),
  join: (a, b) => B('op_join', {}, { A: a, B: b }),
  length: (s) => B('op_length', {}, { S: s }),
  upper: (s) => B('tx_upper', {}, { S: s }),
  shuffle: (s) => B('tx_shuffle', {}, { S: s }),
  answer: () => B('ui_answer'),
  paused: () => B('ui_paused'),
  tile: (tm, c, r) => B('lv_get_tile', { TM: tm }, { COL: c, ROW: r }),
  rowFull: (tm, r) => B('lv_row_full', { TM: tm }, { ROW: r }),
  colAt: (tm, x) => B('lv_col_at', { TM: tm }, { X: x }),
  rowAt: (tm, y) => B('lv_row_at', { TM: tm }, { Y: y }),
  cellX: (tm, c) => B('lv_cell_x', { TM: tm }, { COL: c }),
  cellY: (tm, r) => B('lv_cell_y', { TM: tm }, { ROW: r }),
  item: (i, list) => B('li_item', { LIST: list }, { N: i }),
  randomItem: (list) => B('li_random', { LIST: list }),
  listLength: (list) => B('li_length', { LIST: list }),
};

// ---------------------------------------------------------------- pixel art

// Draw a sprite from strings: each character is a palette key, '.' is empty.
export function pixels(rows, palette, scale = 3) {
  const h = rows.length, w = Math.max(...rows.map((r) => r.length));
  return {
    w: w * scale, h: h * scale, pixel: true,
    draw(ctx) {
      for (let y = 0; y < h; y++) for (let x = 0; x < rows[y].length; x++) {
        const c = palette[rows[y][x]];
        if (!c) continue;
        ctx.fillStyle = c;
        ctx.fillRect(x * scale, y * scale, scale, scale);
      }
    },
  };
}

// A free drawing with canvas code: draw(ctx, w, h).
export const painting = (w, h, draw, pixel = false) => ({ w, h, pixel, draw: (ctx) => draw(ctx, w, h) });

// Join several pictures side by side (tilesets): every piece must be tile × tile.
export function strip(pieces, tile, cols) {
  const rows = Math.ceil(pieces.length / cols);
  return {
    w: cols * tile, h: rows * tile, pixel: true,
    draw(ctx) {
      pieces.forEach((p, i) => {
        if (!p) return;
        ctx.save();
        ctx.translate((i % cols) * tile, Math.floor(i / cols) * tile);
        ctx.beginPath(); ctx.rect(0, 0, tile, tile); ctx.clip();
        p.draw(ctx);
        ctx.restore();
      });
    },
  };
}

// ---------------------------------------------------------------- sounds

// A short sound from a function of time → [-1, 1]. Returns a WAV Blob.
export function synth(seconds, fn, rate = 22050) {
  const len = Math.round(seconds * rate);
  const buf = new ArrayBuffer(44 + len * 2);
  const v = new DataView(buf);
  const w = (o, s) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + len * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, len * 2, true);
  for (let i = 0; i < len; i++) {
    const t = i / rate;
    const env = Math.min(1, t * 200) * Math.max(0, 1 - t / seconds);
    v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, fn(t) * env)) * 14000, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}
const sq = (f, t) => (Math.sin(2 * Math.PI * f * t) > 0 ? 1 : -1);
export const SFX = {
  jump: () => synth(0.22, (t) => sq(300 + t * 1800, t) * 0.5),
  coin: () => synth(0.3, (t) => sq(t < 0.08 ? 988 : 1319, t) * 0.45),
  hurt: () => synth(0.35, (t) => (Math.random() * 2 - 1) * 0.6 * (1 - t * 2) + sq(140 - t * 200, t) * 0.3),
  click: () => synth(0.08, (t) => sq(660, t) * 0.4),
  win: () => synth(0.9, (t) => sq([523, 659, 784, 1047][Math.min(3, Math.floor(t / 0.18))], t) * 0.4),
  hit: () => synth(0.15, (t) => (Math.random() * 2 - 1) * 0.7 + sq(90, t) * 0.3),
  line: () => synth(0.4, (t) => sq(440 + t * 900, t) * 0.4),
  drop: () => synth(0.1, (t) => sq(180 - t * 400, t) * 0.5),
  wrong: () => synth(0.35, (t) => sq(220 - t * 120, t) * 0.4),
};

// ---------------------------------------------------------------- project builder

// Collects pictures and sounds while a template is written, then saves them.
export function builder(name, t) {
  const images = [];   // { meta, art }
  const sounds = [];   // { meta, blob }
  const project = createProject(name, t('default.sceneName') + ' 1', t('default.layerName') + ' 1');
  project.scenes = [];
  return {
    project,
    image(name, art) {
      const meta = { id: uid('img'), name, width: art.w, height: art.h, mime: 'image/png', editable: art.pixel ? 'pixel' : null };
      images.push({ meta, art });
      project.assets.images.push(meta);
      return meta.id;
    },
    sound(name, blob) {
      const meta = { id: uid('snd'), name, duration: 0, mime: 'audio/wav' };
      sounds.push({ meta, blob });
      project.assets.sounds.push(meta);
      return meta.id;
    },
    scene(name, opts = {}) {
      const s = createScene(name, t('default.layerName') + ' 1');
      if (opts.background) s.backgroundColor = opts.background;
      if (opts.layers) {
        s.layers = opts.layers.map(([lname, px]) => { const l = createLayer(lname); l.parallax = { x: px, y: px }; return l; });
      }
      project.scenes.push(s);
      return s;
    },
    object(scene, name, { x = 0, y = 0, costumes = [], layer = null, scale = 1, physics = null, hitboxes = null, scripts = null, variables = [], lists = [], sounds: snd = [], animations = [], template = false } = {}) {
      const o = createGameObject(name, layer ?? scene.layers[scene.layers.length - 1].id);
      Object.assign(o.transform, { x, y, scaleX: scale, scaleY: scale });
      o.costumes = costumes;
      if (physics) Object.assign(o.physics, physics);
      if (hitboxes) o.hitboxes = hitboxes.map((hb) => ({ id: uid('hb'), enabled: true, offset: { x: 0, y: 0 }, kind: 'solid', costume: null, ...hb }));
      if (scripts) o.scripts = [scripts];
      o.variables = variables.map(([vn, value]) => ({ name: vn, value }));
      o.lists = lists.map(([ln, items]) => ({ name: ln, items }));
      o.sounds = snd;
      o.animations = animations.map(([an, frames, fps, loop = true]) => ({ ...createAnimation(an, frames, fps), loop }));
      o.isTemplate = template;
      scene.objects.push(o);
      return o;
    },
    ui(scene, kind, name, { x, y, scripts = null, ...props }) {
      const o = createUiObject(kind, name, scene.layers[scene.layers.length - 1].id, props);
      o.transform.x = x; o.transform.y = y;
      if (scripts) o.scripts = [scripts];
      scene.objects.push(o);
      return o;
    },
    tileset(name, art, tile, collisions = {}, terrains = []) {
      const imageId = this.image(name, art);
      const ts = createTileset(name, imageId, tile, Math.floor(art.w / tile), Math.floor(art.h / tile));
      for (const [i, c] of Object.entries(collisions)) ts.tiles[i].c = c;
      ts.terrains = terrains.map(([tn, mode, tiles]) => ({ id: uid('ter'), name: tn, mode, tiles }));
      project.tilesets.push(ts);
      return ts;
    },
    tilemap(scene, name, ts, rows, legend, { layer = null, width = 0, height = 0, origin = [0, 0] } = {}) {
      const tm = createTilemap(name, ts.id, layer ?? scene.layers[scene.layers.length - 1].id);
      rows.forEach((row, r) => [...row].forEach((ch, c) => {
        const v = legend[ch];
        if (v === undefined || v === null) return;
        tm.cells[`${c + origin[0]},${r + origin[1]}`] = typeof v === 'string' ? `t:${ts.terrains.find((x) => x.name === v).id}` : v;
      }));
      tm.width = width; tm.height = height;
      scene.tilemaps.push(tm);
      return tm;
    },
    globals(vars = [], lists = []) {
      project.globals.variables = vars.map(([vn, value]) => ({ name: vn, value }));
      project.globals.lists = lists.map(([ln, items]) => ({ name: ln, items }));
    },
    // Render pictures and save everything. putAsset({ id, projectId, blob, mime, source }).
    async finish(putAsset) {
      for (const { meta, art } of images) {
        const c = document.createElement('canvas');
        c.width = art.w; c.height = art.h;
        const ctx = c.getContext('2d');
        ctx.imageSmoothingEnabled = false;
        art.draw(ctx);
        const blob = await new Promise((res) => c.toBlob(res, 'image/png'));
        await putAsset({ id: meta.id, projectId: project.id, blob, mime: 'image/png', source: art.pixel && art.w <= 256 && art.h <= 256 ? { kind: 'pixel' } : null });
      }
      for (const { meta, blob } of sounds) {
        await putAsset({ id: meta.id, projectId: project.id, blob, mime: 'audio/wav' });
        meta.duration = Math.round((blob.size - 44) / 2 / 22050 * 100) / 100;
      }
      project.settings.startScene = project.scenes[0]?.id;
      return project;
    },
  };
}
