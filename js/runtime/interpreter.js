// Runs block scripts. Each object's saved Blockly JSON is compiled once into plain JS
// closures (no eval). Scripts run cooperatively like Scratch: every script is a
// generator ("thread"); loops and waits yield, and the engine resumes every thread
// once per 60 Hz step. Must never import editor code.

import { objectSize } from './renderer2d.js';
import { hitboxesOf, worldShape, pointInShape } from './hitbox.js';
import { makeBody } from './physics.js';
import { key as cellKey, resolveTile, rowFull, clearRow } from './tilemap.js';

const DEG = Math.PI / 180;
const MAX_CLONES = 300;
const STOP_THREAD = Symbol('stop thread');

const num = (v) => {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
const str = (v) => (v == null ? '' : String(v));
const isNumeric = (v) => typeof v === 'number' || (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v)));
function compare(a, b) {
  if (isNumeric(a) && isNumeric(b)) return num(a) - num(b);
  const x = str(a).toLowerCase(), y = str(b).toLowerCase();
  return x < y ? -1 : x > y ? 1 : 0;
}

let cloneCounter = 0;

export class Interpreter {
  constructor(engine) {
    this.engine = engine;
    this.threads = [];
    this.compiled = new Map();      // source object id → [{ hat, block, run }]
    const g = engine.project.globals.variables || [];
    this.globals = new Map(g.map((v) => [v.name, v.value ?? 0]));
    this.globalLists = new Map((engine.project.globals.lists || []).map((l) => [l.name, [...(l.items || [])]]));
    this.timerStart = 0;
    this.onError = null;            // (objectId, blockId, error) → void
    this.saveKey = `sunny.save.${engine.project.id}.`;
    this.answer = '';
  }

  // ---------- Compilation ----------

  scriptsOf(inst) {
    const id = inst.sourceId || inst.id;
    if (!this.compiled.has(id)) this.compiled.set(id, this.compileObject(inst, id));
    return this.compiled.get(id);
  }

  compileObject(inst, objectId) {
    const ws = inst.scripts?.[0];
    const tops = ws?.blocks?.blocks || [];
    const hats = [];
    for (const top of tops) {
      if (!HATS.has(top.type)) continue; // loose blocks don't run
      try {
        const body = this.compileStack(top.next?.block, objectId);
        hats.push({ type: top.type, fields: top.fields || {}, id: top.id, run: body });
      } catch (err) {
        this.report(objectId, top.id, err);
      }
    }
    return hats;
  }

  // A chain of statement blocks → generator function.
  compileStack(first, objectId) {
    const steps = [];
    for (let b = first; b; b = b.next?.block) {
      const fn = this.compileStatement(b, objectId);
      const id = b.id;
      steps.push((ctx) => { ctx.blockId = id; return fn(ctx); });
    }
    return function* (ctx) {
      for (const s of steps) {
        const r = s(ctx);
        if (r && typeof r.next === 'function') yield* r;
      }
    };
  }

  input(b, name, objectId, fallback = 0) {
    const inp = b.inputs?.[name];
    const blk = inp?.block || inp?.shadow;
    if (!blk) return () => fallback;
    return this.compileValue(blk, objectId);
  }

  stack(b, name, objectId) {
    const first = b.inputs?.[name]?.block;
    return first ? this.compileStack(first, objectId) : function* () {};
  }

  compileValue(b, objectId) {
    const V = (name, fb) => this.input(b, name, objectId, fb);
    const f = b.fields || {};
    switch (b.type) {
      case 'num': { const v = num(f.NUM); return () => v; }
      case 'text': { const v = str(f.TEXT); return () => v; }

      case 'ev_key_down': { const k = f.KEY; return (c) => c.engine.input.isDown(k); }
      case 'ev_mouse_down': return (c) => c.engine.input.mouse.down;
      case 'ev_mouse_x': return (c) => Math.round(c.engine.mouseWorld()[0]);
      case 'ev_mouse_y': return (c) => Math.round(c.engine.mouseWorld()[1]);
      case 'ev_timer': return (c) => Math.round((c.engine.time - this.timerStart) * 100) / 100;

      case 'mo_x': return (c) => Math.round(c.inst.transform.x * 100) / 100;
      case 'mo_y': return (c) => Math.round(c.inst.transform.y * 100) / 100;
      case 'mo_direction': return (c) => c.inst.transform.rotation;

      case 'ph_vx': return (c) => Math.round((c.inst.body.vx / 60) * 100) / 100;
      case 'ph_vy': return (c) => Math.round((c.inst.body.vy / 60) * 100) / 100;
      case 'ph_on_ground': return (c) => c.inst.body.onGround;
      case 'ph_on_wall': return (c) => c.inst.body.onWall !== 0;
      case 'ph_touching': { const target = f.TARGET; return (c) => this.touching(c.inst, target); }

      case 'cl_hb_touch': {
        const name = f.HB, target = f.TARGET;
        return (c) => !c.inst.hidden && this.instancesNamed(target, c.inst).some((o) => this.engine.physics.touching(c.inst, o, { nameA: name }));
      }
      case 'cl_zone_touch': {
        const kind = f.KIND, target = f.TARGET;
        return (c) => !c.inst.hidden && this.instancesNamed(target, c.inst).some((o) => this.engine.physics.touching(c.inst, o, { kindB: kind, skipKindA: 'attack' })); // my own sword doesn't get me hurt
      }

      case 'lo_costume_num': return (c) => c.inst.currentCostume + 1;
      case 'lo_anim_name': return (c) => c.inst.anim && !c.inst.anim.done ? c.inst.anim.name : '';
      case 'lo_size': return (c) => Math.round(Math.abs(c.inst.transform.scaleX) * 100);

      case 'op_add': { const a = V('A'), bb = V('B'); return (c) => num(a(c)) + num(bb(c)); }
      case 'op_sub': { const a = V('A'), bb = V('B'); return (c) => num(a(c)) - num(bb(c)); }
      case 'op_mul': { const a = V('A'), bb = V('B'); return (c) => num(a(c)) * num(bb(c)); }
      case 'op_div': { const a = V('A'), bb = V('B', 1); return (c) => { const d = num(bb(c)); return d === 0 ? 0 : num(a(c)) / d; }; }
      case 'op_mod': { const a = V('A'), bb = V('B', 1); return (c) => { const d = num(bb(c)); return d === 0 ? 0 : ((num(a(c)) % d) + d) % d; }; }
      case 'op_random': {
        const a = V('FROM'), bb = V('TO');
        return (c) => {
          let lo = num(a(c)), hi = num(bb(c));
          if (lo > hi) [lo, hi] = [hi, lo];
          const ints = Number.isInteger(lo) && Number.isInteger(hi);
          return ints ? lo + Math.floor(Math.random() * (hi - lo + 1)) : lo + Math.random() * (hi - lo);
        };
      }
      case 'op_gt': { const a = V('A'), bb = V('B'); return (c) => compare(a(c), bb(c)) > 0; }
      case 'op_lt': { const a = V('A'), bb = V('B'); return (c) => compare(a(c), bb(c)) < 0; }
      case 'op_eq': { const a = V('A', ''), bb = V('B', ''); return (c) => compare(a(c), bb(c)) === 0; }
      case 'op_and': { const a = V('A', false), bb = V('B', false); return (c) => !!a(c) && !!bb(c); }
      case 'op_or': { const a = V('A', false), bb = V('B', false); return (c) => !!a(c) || !!bb(c); }
      case 'op_not': { const a = V('A', false); return (c) => !a(c); }
      case 'op_join': { const a = V('A', ''), bb = V('B', ''); return (c) => str(a(c)) + str(bb(c)); }
      case 'op_letter': { const n = V('N', 1), s = V('S', ''); return (c) => str(s(c)).charAt(Math.floor(num(n(c))) - 1); }
      case 'op_length': { const s = V('S', ''); return (c) => str(s(c)).length; }
      case 'op_round': { const a = V('A'); return (c) => Math.round(num(a(c))); }
      case 'op_math': {
        const a = V('A');
        const fn = { abs: Math.abs, floor: Math.floor, ceil: Math.ceil, sqrt: (x) => Math.sqrt(Math.max(0, x)),
          sin: (x) => Math.round(Math.sin(x * DEG) * 1e10) / 1e10, cos: (x) => Math.round(Math.cos(x * DEG) * 1e10) / 1e10 }[f.OP] || ((x) => x);
        return (c) => fn(num(a(c)));
      }

      case 'va_get': { const name = f.VAR; return (c) => this.getVar(c.inst, name); }

      // ----- Lists -----
      case 'li_item': { const L = f.LIST, n = V('N', 1); return (c) => { const l = this.list(c.inst, L); return l[Math.floor(num(n(c))) - 1] ?? ''; }; }
      case 'li_random': { const L = f.LIST; return (c) => { const l = this.list(c.inst, L); return l.length ? l[Math.floor(Math.random() * l.length)] : ''; }; }
      case 'li_index': { const L = f.LIST, it = V('ITEM', ''); return (c) => { const x = it(c); return this.list(c.inst, L).findIndex((v) => compare(v, x) === 0) + 1; }; }
      case 'li_length': { const L = f.LIST; return (c) => this.list(c.inst, L).length; }
      case 'li_contains': { const L = f.LIST, it = V('ITEM', ''); return (c) => { const x = it(c); return this.list(c.inst, L).some((v) => compare(v, x) === 0); }; }
      case 'li_get': { const L = f.LIST; return (c) => this.list(c.inst, L).join(' '); }

      // ----- Text & words -----
      case 'tx_word': { const n = V('N', 1), s2 = V('S', ''); return (c) => str(s2(c)).trim().split(/\s+/)[Math.floor(num(n(c))) - 1] ?? ''; }
      case 'tx_word_count': { const s2 = V('S', ''); return (c) => { const x = str(s2(c)).trim(); return x ? x.split(/\s+/).length : 0; }; }
      case 'tx_contains': { const s2 = V('S', ''), sub = V('SUB', ''); return (c) => str(s2(c)).toLowerCase().includes(str(sub(c)).toLowerCase()); }
      case 'tx_shuffle': {
        const s2 = V('S', '');
        return (c) => {
          const a = [...str(s2(c))];
          if (a.length < 2) return a.join('');
          const orig = a.join('');
          for (let tries = 0; tries < 8 && a.join('') === orig; tries++) {
            for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
          }
          return a.join('');
        };
      }
      case 'tx_upper': { const s2 = V('S', ''); return (c) => str(s2(c)).toUpperCase(); }
      case 'tx_lower': { const s2 = V('S', ''); return (c) => str(s2(c)).toLowerCase(); }
      case 'tx_replace': { const a = V('A', ''), b2 = V('B', ''), s2 = V('S', ''); return (c) => { const x = str(a(c)); return x ? str(s2(c)).split(x).join(str(b2(c))) : str(s2(c)); }; }

      // ----- Levels -----
      case 'lv_get_tile': {
        const tmName = f.TM, col = V('COL'), row = V('ROW');
        return (c) => { const t = this.tilemap(tmName); return t ? resolveTile(t.tm, t.ts, Math.floor(num(col(c))), Math.floor(num(row(c)))) + 1 : 0; };
      }
      case 'lv_row_full': { const tmName = f.TM, row = V('ROW'); return (c) => { const t = this.tilemap(tmName); return !!t && rowFull(t.tm, Math.floor(num(row(c)))); }; }
      case 'lv_col_at': { const tmName = f.TM, x = V('X'); return (c) => Math.floor(num(x(c)) / this.tileSize(tmName)); }
      case 'lv_row_at': { const tmName = f.TM, y = V('Y'); return (c) => Math.floor(num(y(c)) / this.tileSize(tmName)); }
      case 'lv_cell_x': { const tmName = f.TM, col = V('COL'); return (c) => (Math.floor(num(col(c))) + 0.5) * this.tileSize(tmName); }
      case 'lv_cell_y': { const tmName = f.TM, row = V('ROW'); return (c) => (Math.floor(num(row(c))) + 0.5) * this.tileSize(tmName); }
      case 'lv_scene_name': return () => this.engine.scene.name;

      // ----- Interface -----
      case 'ui_answer': return () => this.answer;
      case 'ui_paused': return () => this.engine.paused;

      default:
        return () => 0; // unknown reporter: harmless
    }
  }

  compileStatement(b, objectId) {
    const V = (name, fb) => this.input(b, name, objectId, fb);
    const f = b.fields || {};
    const self = this;
    switch (b.type) {
      // ----- Events -----
      case 'ev_broadcast': { const m = V('MSG', ''); return (c) => { this.broadcast(str(m(c))); }; }
      case 'ev_broadcast_wait': {
        const m = V('MSG', '');
        return function* (c) {
          const started = self.broadcast(str(m(c)));
          while (started.some((t) => !t.done)) yield;
        };
      }
      case 'ev_reset_timer': return (c) => { this.timerStart = c.engine.time; };

      // ----- Motion -----
      case 'mo_move': {
        const n = V('STEPS');
        return (c) => { const a = c.inst.transform.rotation * DEG, d = num(n(c)); c.inst.transform.x += Math.cos(a) * d; c.inst.transform.y += Math.sin(a) * d; };
      }
      case 'mo_change_x': { const n = V('DX'); return (c) => { c.inst.transform.x += num(n(c)); }; }
      case 'mo_change_y': { const n = V('DY'); return (c) => { c.inst.transform.y += num(n(c)); }; }
      case 'mo_set_x': { const n = V('X'); return (c) => { c.inst.transform.x = num(n(c)); }; }
      case 'mo_set_y': { const n = V('Y'); return (c) => { c.inst.transform.y = num(n(c)); }; }
      case 'mo_goto_xy': { const x = V('X'), y = V('Y'); return (c) => { c.inst.transform.x = num(x(c)); c.inst.transform.y = num(y(c)); }; }
      case 'mo_goto': {
        const target = f.TARGET;
        return (c) => { const p = this.targetPoint(c.inst, target); if (p) [c.inst.transform.x, c.inst.transform.y] = p; };
      }
      case 'mo_glide': {
        const s = V('SECS', 1), x = V('X'), y = V('Y');
        return function* (c) {
          const t = c.inst.transform;
          const dur = Math.max(0, num(s(c))), x0 = t.x, y0 = t.y, x1 = num(x(c)), y1 = num(y(c));
          const start = c.engine.time;
          while (c.engine.time - start < dur) {
            const k = (c.engine.time - start) / dur;
            t.x = x0 + (x1 - x0) * k;
            t.y = y0 + (y1 - y0) * k;
            yield;
          }
          t.x = x1; t.y = y1;
        };
      }
      case 'mo_turn': { const n = V('DEG'); return (c) => { c.inst.transform.rotation = wrapDeg(c.inst.transform.rotation + num(n(c))); }; }
      case 'mo_point': { const n = V('DEG'); return (c) => { c.inst.transform.rotation = wrapDeg(num(n(c))); }; }
      case 'mo_point_towards': {
        const target = f.TARGET;
        return (c) => {
          const p = this.targetPoint(c.inst, target);
          if (p) c.inst.transform.rotation = wrapDeg(Math.atan2(p[1] - c.inst.transform.y, p[0] - c.inst.transform.x) / DEG);
        };
      }
      case 'mo_jump': {
        const n = V('FORCE', 12);
        return (c) => {
          const b2 = c.inst.body;
          if (c.inst.physics?.type !== 'dynamic' || b2.onGround) { b2.vy = -num(n(c)) * 60; b2.onGround = false; }
          if (c.inst.physics?.type !== 'dynamic') c.inst.transform.y -= num(n(c)) * 4; // no physics: a small hop
        };
      }
      case 'mo_dash': {
        const dir = f.DIR, n = V('DIST', 150);
        return function* (c) {
          const b2 = c.inst.body, DUR = 0.15, v = num(n(c)) / DUR;
          let dx = 0, dy = 0;
          if (dir === 'left') dx = -1; else if (dir === 'right') dx = 1; else if (dir === 'up') dy = -1; else if (dir === 'down') dy = 1;
          else dx = c.inst.transform.scaleX < 0 ? -1 : 1;
          if (c.inst.physics?.type === 'dynamic') {
            b2.noGravity = DUR;
            const start = c.engine.time;
            while (c.engine.time - start < DUR) { b2.vx = dx * v; b2.vy = dy * v; yield; }
            b2.vx = 0; if (dy) b2.vy = 0;
          } else {
            const steps = Math.round(DUR * 60);
            for (let i = 0; i < steps; i++) { c.inst.transform.x += (dx * v) / 60; c.inst.transform.y += (dy * v) / 60; yield; }
          }
        };
      }

      // ----- Physics -----
      case 'ph_set_vx': { const n = V('V'); return (c) => { c.inst.body.vx = num(n(c)) * 60; }; }
      case 'ph_set_vy': { const n = V('V'); return (c) => { c.inst.body.vy = num(n(c)) * 60; }; }
      case 'ph_change_vx': { const n = V('V'); return (c) => { c.inst.body.vx += num(n(c)) * 60; }; }
      case 'ph_change_vy': { const n = V('V'); return (c) => { c.inst.body.vy += num(n(c)) * 60; }; }
      case 'ph_gravity': { const n = V('PCT', 100); return (c) => { c.inst.physics.gravity = num(n(c)) / 100; }; }
      case 'ph_type': { const type = f.TYPE; return (c) => { c.inst.physics.type = type; }; }

      // ----- Collisions -----
      case 'cl_hb_enable': {
        const on = f.ON !== 'off', name = f.HB;
        return (c) => { for (const hb of c.inst.hitboxes || []) if (hb.name === name) hb.enabled = on; };
      }

      // ----- Looks -----
      case 'lo_costume': {
        const n = V('COSTUME', 1);
        return (c) => {
          const v = n(c), list = c.inst.costumes;
          if (!list.length) return;
          if (isNumeric(v)) c.inst.currentCostume = ((Math.round(num(v)) - 1) % list.length + list.length) % list.length;
          else {
            const meta = c.engine.project.assets.images;
            const i = list.findIndex((id) => meta.find((m) => m.id === id)?.name === str(v));
            if (i >= 0) c.inst.currentCostume = i;
          }
        };
      }
      case 'lo_next': return (c) => { const n = c.inst.costumes.length; if (n) c.inst.currentCostume = (c.inst.currentCostume + 1) % n; };
      case 'lo_size_set': { const n = V('PCT', 100); return (c) => setSize(c.inst, num(n(c)) / 100); };
      case 'lo_size_change': { const n = V('PCT'); return (c) => setSize(c.inst, Math.abs(c.inst.transform.scaleX) + num(n(c)) / 100); };
      case 'lo_anim_play': { const name = f.ANIM; return (c) => { this.playAnim(c.inst, name); }; }
      case 'lo_anim_wait': {
        const name = f.ANIM;
        return function* (c) {
          const a = self.playAnim(c.inst, name);
          if (!a) return;
          while (c.inst.anim === a && !a.done && !(a.cycles >= 1)) yield;
        };
      }
      case 'lo_anim_stop': return (c) => { c.inst.anim = null; };
      case 'lo_show': return (c) => { c.inst.hidden = false; };
      case 'lo_hide': return (c) => { c.inst.hidden = true; };
      case 'lo_face': {
        const side = f.SIDE;
        return (c) => { const s = Math.abs(c.inst.transform.scaleX); c.inst.transform.scaleX = side === 'left' ? -s : s; };
      }
      case 'lo_front': return (c) => c.engine.restack(c.inst, true);
      case 'lo_back': return (c) => c.engine.restack(c.inst, false);
      case 'lo_ghost': { const n = V('PCT'); return (c) => { c.inst.opacity = 1 - Math.min(100, Math.max(0, num(n(c)))) / 100; }; }

      // ----- Control -----
      case 'co_wait': {
        const s = V('SECS', 1);
        return function* (c) { const end = c.engine.time + num(s(c)); do yield; while (c.engine.time < end); };
      }
      case 'co_repeat': {
        const n = V('TIMES', 10), body = this.stack(b, 'DO', objectId);
        return function* (c) { const times = Math.round(num(n(c))); for (let i = 0; i < times; i++) { yield* body(c); yield; } };
      }
      case 'co_forever': {
        const body = this.stack(b, 'DO', objectId);
        return function* (c) { for (;;) { yield* body(c); yield; } };
      }
      case 'co_if': {
        const cond = V('COND', false), body = this.stack(b, 'DO', objectId);
        return function* (c) { if (cond(c)) yield* body(c); };
      }
      case 'co_if_else': {
        const cond = V('COND', false), yes = this.stack(b, 'DO', objectId), no = this.stack(b, 'ELSE', objectId);
        return function* (c) { if (cond(c)) yield* yes(c); else yield* no(c); };
      }
      case 'co_wait_until': {
        const cond = V('COND', false);
        return function* (c) { while (!cond(c)) yield; };
      }
      case 'co_repeat_until': {
        const cond = V('COND', false), body = this.stack(b, 'DO', objectId);
        return function* (c) { while (!cond(c)) { yield* body(c); yield; } };
      }
      case 'co_stop': {
        const what = f.WHAT;
        return (c) => {
          if (what === 'all') { this.stopAll(); throw STOP_THREAD; }
          if (what === 'this') throw STOP_THREAD;
          for (const t of this.threads) if (t.inst === c.inst && t !== c.thread) t.done = true;
        };
      }
      case 'co_clone': { const target = f.TARGET; return (c) => { this.cloneOf(c.inst, target); }; }
      case 'co_delete_clone': return (c) => { if (c.inst.isClone) { this.engine.removeInstance(c.inst); throw STOP_THREAD; } };

      // ----- Levels -----
      case 'lv_goto_scene': {
        const name = f.SCENE;
        return (c) => {
          const sc = c.engine.project.scenes.find((x) => x.name === name || x.id === name);
          if (sc) { c.engine.gotoScene(sc.id); throw STOP_THREAD; }
        };
      }
      case 'lv_next_scene': return (c) => {
        const list = c.engine.project.scenes;
        const i = list.findIndex((x) => x.id === c.engine.scene.id);
        if (list[i + 1]) { c.engine.gotoScene(list[i + 1].id); throw STOP_THREAD; }
      };
      case 'lv_restart': return (c) => { c.engine.gotoScene(c.engine.scene.id); throw STOP_THREAD; };
      case 'lv_set_tile': {
        const tmName = f.TM, col = V('COL'), row = V('ROW'), tile = V('TILE', 1);
        return (c) => {
          const t = this.tilemap(tmName);
          if (!t) return;
          const k = cellKey(Math.floor(num(col(c))), Math.floor(num(row(c))));
          const n = Math.floor(num(tile(c)));
          if (n <= 0) delete t.tm.cells[k]; else t.tm.cells[k] = n - 1;
        };
      }
      case 'lv_clear_row': { const tmName = f.TM, row = V('ROW'); return (c) => { const t = this.tilemap(tmName); if (t) clearRow(t.tm, Math.floor(num(row(c)))); }; }

      // ----- Camera -----
      case 'ca_follow': { const target = f.TARGET; return (c) => { const o = target === '_myself_' ? c.inst : this.instancesNamed(target)[0]; c.engine.camera.follow = o ? o.id : null; }; }
      case 'ca_stop_follow': return (c) => { c.engine.camera.follow = null; };
      case 'ca_shake': { const p = V('POWER', 8), s2 = V('SECS', 0.4); return (c) => c.engine.camera.startShake(num(p(c)), num(s2(c))); }
      case 'ca_zoom': { const p = V('PCT', 100); return (c) => { c.engine.camera.zoom = Math.max(0.1, Math.min(10, num(p(c)) / 100)); }; }
      case 'ca_goto': { const x = V('X'), y = V('Y'); return (c) => { const cam = c.engine.camera; cam.follow = null; cam.x = num(x(c)) - cam.viewW / 2; cam.y = num(y(c)) - cam.viewH / 2; cam.clamp(); }; }

      // ----- Interface -----
      case 'ui_set_text': {
        const target = f.TARGET, txt = V('TEXT', '');
        return (c) => { for (const o of this.targets(c.inst, target)) if (o.ui) o.ui.text = str(txt(c)); };
      }
      case 'ui_set_bar': {
        const target = f.TARGET, v = V('VALUE'), m = V('MAX', 0);
        return (c) => { for (const o of this.targets(c.inst, target)) if (o.ui) { o.ui.value = num(v(c)); const mx = num(m(c)); if (mx > 0) o.ui.max = mx; o.ui.bindVar = ''; } };
      }
      case 'ui_show': { const target = f.TARGET; return (c) => { for (const o of this.targets(c.inst, target, true)) o.hidden = false; }; }
      case 'ui_hide': { const target = f.TARGET; return (c) => { for (const o of this.targets(c.inst, target, true)) o.hidden = true; }; }
      case 'ui_dialog': {
        const txt = V('TEXT', '');
        return function* (c) {
          let done = false;
          c.engine.showDialog(str(txt(c))).then(() => { done = true; });
          while (!done) yield;
        };
      }
      case 'ui_ask': {
        const txt = V('TEXT', '');
        return function* (c) {
          let done = false;
          c.engine.ask(str(txt(c))).then((a) => { self.answer = a; done = true; });
          while (!done) yield;
        };
      }
      case 'ui_pause': return (c) => { c.engine.paused = true; };
      case 'ui_resume': return (c) => { c.engine.paused = false; };

      // ----- Sound -----
      case 'so_play': { const name = f.SOUND; return (c) => { const id = this.soundId(c.inst, name); if (id) c.engine.audio.play(id); }; }
      case 'so_play_wait': {
        const name = f.SOUND;
        return function* (c) {
          const id = self.soundId(c.inst, name);
          if (!id) return;
          let done = false;
          c.engine.audio.play(id).then((e) => (e ? e.done : null)).then(() => { done = true; });
          while (!done) yield;
        };
      }
      case 'so_stop_all': return (c) => c.engine.audio.stopAll();
      case 'so_music': { const name = f.SOUND; return (c) => { const id = this.soundId(c.inst, name); if (id) c.engine.audio.playMusic(id); }; }
      case 'so_music_stop': return (c) => c.engine.audio.stopMusic();
      case 'so_volume': { const v = V('PCT', 100); return (c) => c.engine.audio.setVolume(num(v(c)) / 100); }

      // ----- Lists -----
      case 'li_add': { const L = f.LIST, it = V('ITEM', ''); return (c) => { this.list(c.inst, L).push(it(c)); }; }
      case 'li_delete': { const L = f.LIST, n = V('N', 1); return (c) => { const l = this.list(c.inst, L); const i = Math.floor(num(n(c))) - 1; if (i >= 0 && i < l.length) l.splice(i, 1); }; }
      case 'li_clear': { const L = f.LIST; return (c) => { this.list(c.inst, L).length = 0; }; }
      case 'li_insert': { const L = f.LIST, it = V('ITEM', ''), n = V('N', 1); return (c) => { const l = this.list(c.inst, L); const i = Math.max(0, Math.min(l.length, Math.floor(num(n(c))) - 1)); l.splice(i, 0, it(c)); }; }
      case 'li_replace': { const L = f.LIST, it = V('ITEM', ''), n = V('N', 1); return (c) => { const l = this.list(c.inst, L); const i = Math.floor(num(n(c))) - 1; if (i >= 0 && i < l.length) l[i] = it(c); }; }

      // ----- Variables -----
      case 'va_set': { const name = f.VAR, v = V('VALUE'); return (c) => this.setVar(c.inst, name, v(c)); }
      case 'va_change': { const name = f.VAR, v = V('VALUE'); return (c) => this.setVar(c.inst, name, num(this.getVar(c.inst, name)) + num(v(c))); }
      case 'va_save': {
        const name = f.VAR;
        return (c) => { try { localStorage.setItem(this.saveKey + name, JSON.stringify(this.getVar(c.inst, name))); } catch { /* storage full or blocked */ } };
      }
      case 'va_load': {
        const name = f.VAR;
        return (c) => {
          try {
            const raw = localStorage.getItem(this.saveKey + name);
            if (raw != null) this.setVar(c.inst, name, JSON.parse(raw));
          } catch { /* ignore broken saves */ }
        };
      }

      default:
        return () => {}; // unknown block: does nothing
    }
  }

  // ---------- Animations ----------

  playAnim(inst, name) {
    const def = (inst.animations || []).find((a) => a.name === name);
    if (!def || !def.frames?.length) return null;
    if (inst.anim?.name === name && !inst.anim.done) return inst.anim; // already playing: keep going
    inst.anim = { name, frames: def.frames, fps: Math.max(0.1, def.fps || 8), loop: def.loop !== false, t: 0, done: false, cycles: 0 };
    return inst.anim;
  }

  // ---------- Variables ----------

  getVar(inst, name) {
    if (inst?.vars?.has(name)) return inst.vars.get(name);
    if (this.globals.has(name)) return this.globals.get(name);
    if (inst?.listVals?.has(name)) return inst.listVals.get(name).join(' ');
    if (this.globalLists.has(name)) return this.globalLists.get(name).join(' ');
    return 0;
  }

  list(inst, name) {
    if (inst?.listVals?.has(name)) return inst.listVals.get(name);
    if (!this.globalLists.has(name)) this.globalLists.set(name, []);
    return this.globalLists.get(name);
  }

  setVar(inst, name, value) {
    if (inst.vars?.has(name)) inst.vars.set(name, value);
    else this.globals.set(name, value);
  }

  // ---------- Targets ----------

  tilemap(name) {
    return this.engine.tilemaps?.find((t) => t.tm.name === name || t.tm.id === name) || null;
  }

  tileSize(name) {
    const t = this.tilemap(name);
    return t?.ts?.tileSize || 32;
  }

  soundId(inst, name) {
    const meta = this.engine.project.assets.sounds || [];
    return (inst.sounds || []).find((id) => meta.find((m) => m.id === id)?.name === name)
      || meta.find((m) => m.name === name)?.id || null;
  }

  // Objects targeted by a block: myself, or every object with that name (hidden ones too if asked).
  targets(inst, target, includeHidden = false) {
    if (target === '_myself_') return [inst];
    return this.engine.instances.filter((i) => i.name === target && (includeHidden || !i.hidden));
  }

  instancesNamed(name, except) {
    const list = this.engine.instances.filter((i) => i.name === name && i !== except && !i.hidden);
    for (const t of this.engine.tilemaps || []) if (t.tm.name === name) list.push(t.pseudo);
    return list;
  }

  targetPoint(inst, target) {
    if (target === '_mouse_') return this.engine.mouseWorld();
    const other = this.instancesNamed(target, inst).find((o) => !o.isTilemap);
    return other ? [other.transform.x, other.transform.y] : null;
  }

  touching(inst, target) {
    if (inst.hidden) return false;
    if (target === '_mouse_') {
      const [mx, my] = this.engine.mouseWorld();
      return this.engine.instanceAt(mx, my, inst) === inst;
    }
    return this.instancesNamed(target, inst).some((o) => this.engine.physics.touching(inst, o));
  }

  // ---------- Threads ----------

  startThread(inst, hat) {
    // Scratch rule: an event restarts a script that is already running.
    for (const t of this.threads) if (t.inst === inst && t.hat === hat && !t.done) t.done = true;
    const ctx = { inst, engine: this.engine, interp: this, blockId: hat.id, thread: null };
    const thread = { inst, hat, ctx, gen: hat.run(ctx), done: false };
    ctx.thread = thread;
    this.threads.push(thread);
    return thread;
  }

  startHats(type, match = null, only = null) {
    const started = [];
    for (const inst of [...this.engine.instances]) {
      if (only && inst !== only) continue;
      if (inst.isTemplate && type !== 'ev_clone') continue;
      for (const hat of this.scriptsOf(inst)) {
        if (hat.type !== type) continue;
        if (match && !match(hat.fields)) continue;
        started.push(this.startThread(inst, hat));
      }
    }
    return started;
  }

  sceneStarted(first = true) {
    for (const inst of this.engine.instances) {
      if (!inst.vars) inst.vars = new Map((inst.variables || []).map((v) => [v.name, v.value ?? 0]));
      if (!inst.listVals) inst.listVals = new Map((inst.lists || []).map((l) => [l.name, [...(l.items || [])]]));
    }
    if (first) this.startHats('ev_start');
    this.startHats('lv_scene_start');
  }

  keyPressed(k, paused = false) {
    for (const t of this.startHats('ev_key', (f) => f.KEY === k || f.KEY === 'any')) {
      if (paused && !t.inst.fixed) t.done = true; // while paused only the interface reacts
    }
  }

  clicked(inst) {
    this.startHats('ev_click', null, inst);
  }

  broadcast(msg) {
    const m = msg.trim().toLowerCase();
    return this.startHats('ev_receive', (f) => str(f.MSG).trim().toLowerCase() === m);
  }

  cloneOf(inst, target) {
    const src = target === '_myself_' ? inst : this.engine.instances.find((i) => i.name === target);
    if (!src || this.engine.instances.filter((i) => i.isClone).length >= MAX_CLONES) return;
    const { body, vars, listVals, ...rest } = src;
    void listVals;
    const clone = structuredClone(rest);
    clone.id = `${src.sourceId || src.id}~${++cloneCounter}`;
    clone.sourceId = src.sourceId || src.id;
    clone.isClone = true;
    clone.isTemplate = false;
    clone.hidden = src.isTemplate ? false : src.hidden;
    clone.body = makeBody();
    clone.body.vx = body.vx; clone.body.vy = body.vy;
    clone.vars = new Map(vars || []);
    clone.listVals = new Map([...(src.listVals || new Map())].map(([k, v]) => [k, [...v]]));
    this.engine.addInstance(clone, src);
    this.startHats('ev_clone', null, clone);
  }

  stopAll() {
    for (const t of this.threads) t.done = true;
    this.engine.stopped = true;
    this.engine.audio?.stopAll();
  }

  killThreadsOf(inst) {
    for (const t of this.threads) if (t.inst === inst) t.done = true;
  }

  // "when I touch …" hats start when the touching begins (not on every frame).
  checkTouchHats() {
    if (!this.touchState) this.touchState = new Map();
    for (const inst of this.engine.instances) {
      if (inst.isTemplate) continue;
      for (const hat of this.scriptsOf(inst)) {
        if (hat.type !== 'cl_when_touch') continue;
        const key = `${inst.id}|${hat.id}`;
        const now = this.touching(inst, hat.fields.TARGET);
        if (now && !this.touchState.get(key)) this.startThread(inst, hat);
        this.touchState.set(key, now);
      }
    }
  }

  step(dt, { onlyFixed = false, waitingOnly = false } = {}) {
    if (!onlyFixed && !waitingOnly) this.checkTouchHats();
    const list = this.threads;
    for (let i = 0; i < list.length; i++) {
      const t = list[i];
      if (t.done) continue;
      if (onlyFixed && !t.inst.fixed) continue;
      if (waitingOnly) continue; // a dialog / question is open: everything waits
      try {
        if (t.gen.next().done) t.done = true;
      } catch (err) {
        t.done = true;
        if (err !== STOP_THREAD) this.report(t.inst.sourceId || t.inst.id, t.ctx.blockId, err);
      }
    }
    if (list.some((t) => t.done)) this.threads = list.filter((t) => !t.done);
  }

  report(objectId, blockId, err) {
    console.warn('[sunny] block error', objectId, blockId, err);
    this.onError?.(objectId, blockId, err);
  }
}

const HATS = new Set(['ev_start', 'ev_key', 'ev_click', 'ev_receive', 'ev_clone', 'cl_when_touch', 'lv_scene_start']);

function wrapDeg(d) {
  let r = ((d + 180) % 360 + 360) % 360 - 180;
  if (r === -180) r = 180;
  return Math.round(r * 1000) / 1000;
}

function setSize(inst, k) {
  const t = inst.transform;
  const s = Math.max(0.01, k);
  const ratio = Math.abs(t.scaleY / (t.scaleX || 1)) || 1;
  t.scaleX = Math.sign(t.scaleX || 1) * s;
  t.scaleY = Math.sign(t.scaleY || 1) * s * ratio;
}

// For instanceAt (clicks) — exported so the engine shares the same test.
export function hitsPoint(project, inst, x, y) {
  for (const hb of hitboxesOf(inst, objectSize(project, inst))) {
    if (hb.enabled === false) continue;
    if (pointInShape(worldShape(inst, hb), x, y)) return true;
  }
  return false;
}
