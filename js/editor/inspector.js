// The selected object's panel, docked on the inline-end side.
// Tabs: Costumes, Hitbox and Settings (Blocks and Sounds come in later phases).

import { h, onContext, editInPlace } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../core/i18n.js';
import { getImageUrl, opaqueBounds, getImage, preloadImages, importSoundFile, isSoundFile, soundUrl } from '../core/assets.js';
import { autoContour, convexParts } from '../core/geometry.js';
import { toast } from '../ui/toast.js';
import { uid, createAnimation } from '../core/project.js';
import { objectSize, costumeOf } from '../runtime/renderer2d.js';
import { KIND_STYLE } from '../runtime/hitbox.js';
import { showMenu } from '../ui/menu.js';
import { thumbImg } from './objects-bar.js';
import { openDrawer } from '../ui/drawer.js';

const TABS = [
  { id: 'blocks', icon: 'puzzle', label: 'inspector.blocks' },
  { id: 'costumes', icon: 'costume', label: 'inspector.costumes' },
  { id: 'hitbox', icon: 'hitbox', label: 'inspector.hitbox' },
  { id: 'sounds', icon: 'sound', label: 'inspector.sounds' },
  { id: 'settings', icon: 'sliders', label: 'inspector.settings' },
];

export function createInspector(ed, el) {
  let tab = 'settings';
  let builtFor = null;   // `${objId}:${tab}` the body was built for
  let refreshers = [];   // functions that copy model values into inputs

  const headThumb = h('span', { class: 'insp-thumb' });
  const headName = h('button', { class: 'insp-name', dataset: { tip: t('action.rename') } });
  const closeBtn = h('button', { class: 'btn-icon', html: icon('close'), 'aria-label': t('action.close'), dataset: { tip: t('action.close') }, onclick: () => ed.select(null) });
  const tabBar = h('div', { class: 'insp-tabs', role: 'tablist' });
  const body = h('div', { class: 'insp-body', role: 'tabpanel' });
  el.append(h('header', { class: 'insp-head' }, headThumb, headName, closeBtn), tabBar, body);

  headName.addEventListener('click', () => { const o = ed.selected(); if (o) ed.renameObject(o, headName); });

  // ---------- Small field builders ----------

  // A number box that commits on Enter / leaving the field.
  function numberField(label, get, set, { step = 1, min = -1e6, max = 1e6, suffix = '', into = refreshers } = {}) {
    const input = h('input', { class: 'input', type: 'number', step, min, max });
    input.addEventListener('change', () => {
      const v = Number(input.value);
      if (Number.isFinite(v)) set(Math.min(max, Math.max(min, v)));
      else input.value = get();
    });
    into.push(() => { if (document.activeElement !== input) input.value = get(); });
    return h('label', { class: 'field' }, h('span', {}, label, suffix ? ` (${suffix})` : ''), input);
  }

  // A slider with a value bubble; changes live while dragging (one undo step).
  function sliderField(label, iconName, get, set, { min, max, step = 1, unit = '', merge, into = refreshers }) {
    const input = h('input', { type: 'range', class: 'slider', min, max, step });
    const out = h('output', { class: 'slider-value' });
    const show = () => { out.textContent = `${Math.round(Number(input.value))}${unit}`; };
    input.addEventListener('input', () => { show(); set(Number(input.value), merge); });
    into.push(() => {
      if (document.activeElement !== input) input.value = get();
      show();
    });
    return h('label', { class: 'field' }, h('span', { class: 'field-icon-label' }, h('span', { html: icon(iconName) }), label), h('div', { class: 'slider-row' }, input, out));
  }

  // ---------- Settings tab ----------

  function buildSettings(obj) {
    const tr = () => ed.selected()?.transform ?? obj.transform;
    const edit = (label, fn, opts) => ed.change(label, () => fn(ed.selected()), opts);

    const name = h('input', { class: 'input', maxLength: 40 });
    name.addEventListener('input', () => {
      const v = name.value.trim();
      if (v) edit('rename object', (o) => { o.name = v; }, { merge: `obj-name-${obj.id}` });
    });
    refreshers.push(() => { if (document.activeElement !== name) name.value = ed.selected()?.name ?? ''; });

    const layerSel = h('select', { class: 'input' });
    layerSel.addEventListener('change', () => edit('object layer', (o) => { o.layer = layerSel.value; }));
    refreshers.push(() => {
      const scene = ed.scene();
      layerSel.replaceChildren(...[...scene.layers].reverse().map((l) => h('option', { value: l.id }, l.name)));
      layerSel.value = ed.selected()?.layer ?? '';
    });

    const flip = (axis) => edit('flip', (o) => { o.transform[axis] = -o.transform[axis]; });

    const size = sliderField(t('inspector.size'), 'resize',
      () => Math.round(Math.abs(tr().scaleX) * 100),
      (v, merge) => edit('size', (o) => {
        const k = v / 100;
        const ratio = Math.abs(o.transform.scaleY / (o.transform.scaleX || 1)) || 1;
        o.transform.scaleX = Math.sign(o.transform.scaleX || 1) * k;
        o.transform.scaleY = Math.sign(o.transform.scaleY || 1) * k * ratio;
      }, { merge }),
      { min: 5, max: 400, unit: ' %', merge: `size-${obj.id}` });

    const rotation = sliderField(t('inspector.rotation'), 'rotate',
      () => tr().rotation,
      (v, merge) => edit('rotation', (o) => { o.transform.rotation = v; }, { merge }),
      { min: -180, max: 180, unit: '°', merge: `rot-${obj.id}` });

    const pct = (axis) => numberField(t(axis === 'scaleX' ? 'inspector.width' : 'inspector.height'),
      () => Math.round(Math.abs(tr()[axis]) * 100),
      (v) => edit('stretch', (o) => { o.transform[axis] = Math.sign(o.transform[axis] || 1) * Math.max(1, v) / 100; }),
      { min: 1, max: 2000, suffix: '%' });

    return [
      ...(obj.ui ? buildUi(obj) : []),
      h('label', { class: 'field' }, h('span', {}, t('settings.name')), name),
      h('div', { class: 'field-row' },
        numberField('X', () => Math.round(tr().x), (v) => edit('move', (o) => { o.transform.x = Math.round(v); })),
        numberField('Y', () => Math.round(tr().y), (v) => edit('move', (o) => { o.transform.y = Math.round(v); }))),
      size,
      rotation,
      h('div', { class: 'btn-row' },
        h('button', { class: 'btn', html: icon('flipH'), onclick: () => flip('scaleX') }, t('inspector.flipH')),
        h('button', { class: 'btn', html: icon('flipV'), onclick: () => flip('scaleY') }, t('inspector.flipV'))),
      h('label', { class: 'field' }, h('span', {}, t('inspector.layer')), layerSel),
      h('details', { class: 'more' },
        h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
        h('div', { class: 'field-row' }, pct('scaleX'), pct('scaleY')),
        switchField(t('inspector.template'), () => !!ed.selected()?.isTemplate, (on) => edit('template', (o) => { o.isTemplate = on; })),
        switchField(t('inspector.fixed'), () => !!ed.selected()?.fixed, (on) => edit('fixed', (o) => { o.fixed = on; }))),
      ...buildPhysics(obj, edit),
      ...buildCamera(obj),
    ];
  }

  // ---------- Interface element (Settings tab, for texts / bars / buttons / panels) ----------

  function buildUi(obj) {
    const u = () => ed.selected()?.ui ?? obj.ui;
    const editU = (label, fn, opts) => ed.change(label, () => fn(ed.selected().ui), opts);
    const kind = obj.ui.kind;
    const out = [subTitle('tText', t(`ui.kind.${kind}`))];
    if (kind !== 'bar') {
      const ta = h('textarea', { class: 'input ui-text', rows: 2, maxLength: 400 });
      ta.addEventListener('input', () => editU('ui text', (x) => { x.text = ta.value; }, { merge: `uitext-${obj.id}` }));
      refreshers.push(() => { if (document.activeElement !== ta) ta.value = u().text ?? ''; });
      out.push(h('label', { class: 'field' }, h('span', {}, t('ui.text')), ta), h('p', { class: 'hint' }, t('ui.textHint')));
      out.push(sliderField(t('ui.fontSize'), 'tText', () => u().fontSize, (v, merge) => editU('font size', (x) => { x.fontSize = v; }, { merge }), { min: 8, max: 120, unit: ' px', merge: `fs-${obj.id}` }));
    } else {
      const varSel = h('select', { class: 'input' });
      varSel.addEventListener('change', () => editU('bar variable', (x) => { x.bindVar = varSel.value; }));
      refreshers.push(() => {
        const names = [...(ed.selected()?.variables ?? []), ...ed.project.globals.variables].map((v) => v.name);
        varSel.replaceChildren(h('option', { value: '' }, t('ui.noVar')), ...[...new Set(names)].map((n) => h('option', { value: n }, n)));
        varSel.value = u().bindVar || '';
      });
      out.push(h('div', { class: 'field-row' },
        numberField(t('ui.value'), () => u().value, (v) => editU('bar value', (x) => { x.value = v; }), { step: 1 }),
        numberField(t('ui.max'), () => u().max, (v) => editU('bar max', (x) => { x.max = Math.max(1, v); }), { min: 1 })),
        h('label', { class: 'field' }, h('span', {}, t('ui.bindVar')), varSel));
    }
    const color = (label, key) => {
      const input = h('input', { class: 'input color-input', type: 'color' });
      input.addEventListener('input', () => editU('ui color', (x) => { x[key] = input.value; }, { merge: `uic-${obj.id}-${key}` }));
      const none = h('input', { type: 'checkbox' });
      none.addEventListener('change', () => editU('ui color', (x) => { x[key] = none.checked ? (x[key] || input.value) : null; }));
      refreshers.push(() => { const v = u()[key]; if (document.activeElement !== input) input.value = v || '#000000'; none.checked = !!v; });
      return h('label', { class: 'field ui-color' }, h('span', {}, label), h('div', { class: 'slider-row' }, input, ['bg', 'outline'].includes(key) ? none : ''));
    };
    out.push(h('div', { class: 'field-row' },
      color(t(kind === 'bar' ? 'ui.fill' : 'ui.color'), 'color'),
      color(t('ui.bg'), 'bg'),
      kind === 'text' ? color(t('ui.outline'), 'outline') : ''));
    out.push(h('details', { class: 'more' },
      h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
      h('div', { class: 'field-row' },
        numberField(t('inspector.width'), () => u().w, (v) => editU('ui size', (x) => { x.w = Math.max(4, v); }), { min: 4, max: 4000 }),
        numberField(t('inspector.height'), () => u().h, (v) => editU('ui size', (x) => { x.h = Math.max(4, v); }), { min: 4, max: 4000 })),
      numberField(t('ui.radius'), () => u().radius ?? 0, (v) => editU('ui radius', (x) => { x.radius = Math.max(0, v); }), { min: 0, max: 400 })));
    return out;
  }

  // ---------- Sounds tab ----------

  function buildSounds() {
    const box = h('div', { class: 'sound-list' });
    const fileIn = h('input', { type: 'file', accept: 'audio/*', multiple: true, hidden: true });
    fileIn.addEventListener('change', async () => {
      const metas = [];
      for (const f of [...fileIn.files].filter(isSoundFile)) metas.push(await importSoundFile(ed.project.id, f));
      if (!metas.length) return;
      ed.change('add sounds', () => {
        ed.project.assets.sounds.push(...metas);
        const o = ed.selected();
        (o.sounds ||= []).push(...metas.map((m) => m.id));
      });
    });
    let playing = null;
    refreshers.push(() => {
      const o = ed.selected();
      if (!o) return;
      const rows = (o.sounds || []).map((id) => {
        const meta = ed.project.assets.sounds.find((m) => m.id === id);
        const play = h('button', { class: 'btn-icon', html: icon('play'), 'aria-label': t('ui.listen'), dataset: { tip: t('ui.listen') },
          onclick: async () => {
            playing?.pause();
            const url = await soundUrl(id);
            if (!url) return;
            playing = new Audio(url);
            playing.play().catch(() => {});
          } });
        const del = h('button', { class: 'btn-icon', html: icon('trash'), 'aria-label': t('action.delete'), dataset: { tip: t('action.delete') },
          onclick: () => ed.change('remove sound', () => { const ob = ed.selected(); ob.sounds = ob.sounds.filter((x) => x !== id); }) });
        return h('div', { class: 'sound-row' }, play,
          h('span', { class: 'sound-name' }, meta?.name ?? '?'),
          h('span', { class: 'sound-dur' }, meta?.duration ? `${meta.duration.toFixed(1)} s` : ''), del);
      });
      box.replaceChildren(...rows,
        rows.length ? '' : h('div', { class: 'empty-note' }, h('span', { html: icon('sound') }), h('span', {}, t('ui.noSounds'))),
        h('button', { class: 'btn', html: icon('plus'), onclick: () => fileIn.click() }, t('ui.addSound')),
        fileIn);
    });
    return [box];
  }

  // ---------- Physics and camera (Settings tab) ----------

  function subTitle(iconName, text) {
    return h('h4', { class: 'insp-sub' }, h('span', { html: icon(iconName) }), text);
  }

  function switchField(label, get, set, into = refreshers) {
    const input = h('input', { type: 'checkbox' });
    input.addEventListener('change', () => set(input.checked));
    into.push(() => { input.checked = get(); });
    return h('label', { class: 'switch' }, h('span', {}, label), input);
  }

  function buildPhysics(obj, edit) {
    const ph = () => ed.selected()?.physics ?? obj.physics;
    const types = [['none', 'physNone'], ['static', 'physStatic'], ['dynamic', 'physDynamic'], ['kinematic', 'physKinematic']];
    const row = h('div', { class: 'choice-row four', role: 'radiogroup', 'aria-label': t('physics.title') });
    const buttons = types.map(([type, ic]) => {
      const b = h('button', {
        class: 'choice', role: 'radio', html: icon(ic),
        dataset: { tip: t(`physics.${type}Tip`) },
        onclick: () => edit('physics type', (o) => { o.physics.type = type; }),
      }, h('span', {}, t(`physics.${type}`)));
      row.append(b);
      return [type, b];
    });
    refreshers.push(() => buttons.forEach(([type, b]) => b.setAttribute('aria-checked', String(ph().type === type))));

    const pctSlider = (key, label, ic, max) => sliderField(label, ic,
      () => Math.round((ph()[key] ?? 0) * 100),
      (v, merge) => edit(key, (o) => { o.physics[key] = v / 100; }, { merge }),
      { min: 0, max, unit: ' %', merge: `${key}-${obj.id}` });

    return [
      subTitle('physDynamic', t('physics.title')),
      row,
      h('details', { class: 'more' },
        h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
        pctSlider('gravity', t('physics.gravity'), 'arrowDown', 300),
        pctSlider('bounce', t('physics.bounce'), 'physDynamic', 100),
        pctSlider('friction', t('physics.friction'), 'physStatic', 100),
        numberField(t('physics.mass'), () => ph().mass ?? 1, (v) => edit('mass', (o) => { o.physics.mass = v; }), { min: 0.1, max: 100, step: 0.1 })),
    ];
  }

  function buildCamera(obj) {
    const cam = () => ed.scene().camera;
    return [
      subTitle('camera', t('camera.title')),
      switchField(t('camera.follow'), () => cam().follow === (ed.selected()?.id ?? obj.id),
        (on) => ed.change('camera follow', () => { ed.scene().camera.follow = on ? ed.selected().id : null; })),
      h('details', { class: 'more' },
        h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
        switchField(t('camera.stayInLevel'), () => cam().bounds === 'auto',
          (on) => ed.change('camera bounds', () => { ed.scene().camera.bounds = on ? 'auto' : null; }))),
    ];
  }

  // ---------- Hitbox tab ----------

  const KINDS = ['solid', 'trigger', 'hurt', 'attack'];
  const SHAPES = [['rect', 'square'], ['circle', 'circle'], ['capsule', 'capsule'], ['polygon', 'polygon']];

  function fitRect(o) {
    const size = objectSize(ed.project, o);
    const b = opaqueBounds(costumeOf(o));
    if (!b) return { shape: { type: 'rect', w: size.w, h: size.h }, offset: { x: 0, y: 0 } };
    const w = Math.round(b.x1 - b.x0), hh = Math.round(b.y1 - b.y0);
    return {
      shape: { type: 'rect', w, h: hh },
      offset: { x: Math.round((b.x0 + b.x1) / 2 - size.w / 2), y: Math.round((b.y0 + b.y1) / 2 - size.h / 2) },
    };
  }

  // Outline of the drawing as a polygon (or null if the picture isn't loaded / empty).
  function autoShape(o) {
    const img = getImage(costumeOf(o));
    const c = img && autoContour(img);
    return c ? { shape: { type: 'polygon', points: c.points, parts: c.parts }, offset: { x: 0, y: 0 } } : null;
  }

  // Convert a hitbox's shape, keeping roughly the same place and size.
  function convertShape(x, type) {
    const sh = x.shape;
    if (sh.type === type) return;
    let w, hh;
    if (sh.type === 'circle') { w = hh = sh.r * 2; }
    else if (sh.type === 'polygon') {
      const xs = sh.points.map((p) => p[0]), ys = sh.points.map((p) => p[1]);
      w = Math.max(...xs) - Math.min(...xs); hh = Math.max(...ys) - Math.min(...ys);
    } else { w = sh.w; hh = sh.h; }
    w = Math.max(2, Math.round(w)); hh = Math.max(2, Math.round(hh));
    if (type === 'circle') x.shape = { type, r: Math.round(Math.min(w, hh) / 2) };
    else if (type === 'polygon') {
      const points = [[-w / 2, -hh / 2], [w / 2, -hh / 2], [w / 2, hh / 2], [-w / 2, hh / 2]].map(([a, b]) => [Math.round(a), Math.round(b)]);
      x.shape = { type, points, parts: convexParts(points) };
    } else x.shape = { type, w, h: hh };
  }

  function buildHitboxes() {
    const box = h('div', { class: 'hitbox-list' });
    let sig = null;
    let local = [];
    const editHb = (id, label, fn, opts) => ed.change(label, () => {
      const hb = ed.selected()?.hitboxes.find((x) => x.id === id);
      if (hb) fn(hb);
    }, opts);
    const newHitbox = (o, shapeAndOffset) => {
      const n = o.hitboxes.length;
      return { id: uid('hb'), name: n ? `${t('hitbox.defaultName')} ${n + 1}` : t('hitbox.body'), kind: 'solid', costume: null, enabled: true, ...shapeAndOffset };
    };
    const addHitbox = () => {
      let id = null;
      ed.change('add hitbox', () => { const o = ed.selected(); const hb = newHitbox(o, fitRect(o)); id = hb.id; o.hitboxes.push(hb); });
      ed.selectHitbox(id);
    };
    // ✨ Auto: the selected hitbox becomes the outline of the drawing (or a new one is made).
    const autoHitbox = async () => {
      const o = ed.selected();
      if (o) await preloadImages([costumeOf(o)].filter(Boolean));
      const auto = o && autoShape(o);
      if (!auto) { toast(t('hitbox.autoFailed'), { iconName: 'alert' }); return; }
      const target = o.hitboxes.find((x) => x.id === ed.selectedHitboxId);
      let id = target?.id;
      ed.change('auto hitbox', () => {
        const ob = ed.selected();
        const hb = target && ob.hitboxes.find((x) => x.id === target.id);
        if (hb) { hb.shape = auto.shape; hb.offset = auto.offset; }
        else { const fresh = newHitbox(ob, auto); id = fresh.id; ob.hitboxes.push(fresh); }
      });
      ed.selectHitbox(id);
    };

    function card(hb, into) {
      const get = () => ed.selected()?.hitboxes.find((x) => x.id === hb.id) ?? hb;
      const name = h('input', { class: 'input hb-name', maxLength: 30, 'aria-label': t('settings.name') });
      name.addEventListener('input', () => { const v = name.value.trim(); if (v) editHb(hb.id, 'hitbox name', (x) => { x.name = v; }, { merge: `hbn-${hb.id}` }); });
      into.push(() => { if (document.activeElement !== name) name.value = get().name; });

      const del = h('button', { class: 'btn-icon', html: icon('trash'), 'aria-label': t('action.delete'), dataset: { tip: t('action.delete') },
        onclick: () => ed.change('delete hitbox', () => { const o = ed.selected(); o.hitboxes = o.hitboxes.filter((x) => x.id !== hb.id); }) });

      const kind = h('select', { class: 'input' }, KINDS.map((k) => h('option', { value: k }, t(`hitbox.${k}`))));
      kind.addEventListener('change', () => editHb(hb.id, 'hitbox kind', (x) => { x.kind = kind.value; }));
      const swatch = h('span', { class: 'hb-swatch' });
      into.push(() => {
        kind.value = get().kind;
        swatch.dataset.kind = get().kind;
        swatch.style.setProperty('--c', (KIND_STYLE[get().kind] || KIND_STYLE.solid).color);
      });

      const shapeRow = h('div', { class: 'choice-row four' });
      const shapeBtns = SHAPES.map(([type, ic]) => {
        const b = h('button', { class: 'choice small', html: icon(ic), role: 'radio', dataset: { tip: t(`hitbox.${type}`) }, 'aria-label': t(`hitbox.${type}`),
          onclick: () => editHb(hb.id, 'hitbox shape', (x) => convertShape(x, type)) });
        shapeRow.append(b);
        return [type, b];
      });
      into.push(() => shapeBtns.forEach(([type, b]) => b.setAttribute('aria-checked', String(get().shape.type === type))));

      let dims;
      if (hb.shape.type === 'circle') {
        dims = [numberField(t('hitbox.radius'), () => get().shape.r, (v) => editHb(hb.id, 'hitbox size', (x) => { x.shape.r = v; }), { min: 1, max: 4096, into })];
      } else if (hb.shape.type === 'polygon') {
        const info = h('p', { class: 'hint' });
        into.push(() => { info.textContent = t('hitbox.polygonHint', { n: get().shape.points.length }); });
        dims = [info];
      } else {
        dims = [numberField(t('inspector.width'), () => get().shape.w, (v) => editHb(hb.id, 'hitbox size', (x) => { x.shape.w = v; }), { min: 1, max: 4096, into }),
          numberField(t('inspector.height'), () => get().shape.h, (v) => editHb(hb.id, 'hitbox size', (x) => { x.shape.h = v; }), { min: 1, max: 4096, into })];
      }

      // Only for one costume (e.g. the sword hitbox only on the "attack" costume).
      const costumeSel = h('select', { class: 'input' });
      costumeSel.addEventListener('change', () => editHb(hb.id, 'hitbox costume', (x) => { x.costume = costumeSel.value || null; }));
      into.push(() => {
        const o = ed.selected();
        const opts = [h('option', { value: '' }, t('hitbox.allCostumes'))];
        (o?.costumes ?? []).forEach((id, i) => {
          const meta = ed.project.assets.images.find((a) => a.id === id);
          opts.push(h('option', { value: id }, `${i + 1}. ${meta?.name ?? ''}`));
        });
        costumeSel.replaceChildren(...opts);
        costumeSel.value = get().costume || '';
      });

      const enabled = switchField(t('hitbox.enabled'), () => get().enabled !== false, (on) => editHb(hb.id, 'hitbox on', (x) => { x.enabled = on; }), into);

      const el = h('div', { class: 'hb-card', onpointerdown: () => { if (ed.selectedHitboxId !== hb.id) ed.selectHitbox(hb.id); } },
        h('div', { class: 'hb-head' }, swatch, name, del),
        h('label', { class: 'field' }, h('span', {}, t('hitbox.kind')), kind),
        shapeRow,
        h('div', { class: 'field-row' }, ...dims),
        h('label', { class: 'field' }, h('span', {}, t('hitbox.forCostume')), costumeSel),
        h('details', { class: 'more' },
          h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')),
          h('div', { class: 'field-row' },
            numberField(t('hitbox.offsetX'), () => get().offset.x, (v) => editHb(hb.id, 'hitbox offset', (x) => { x.offset = { ...x.offset, x: v }; }), { into }),
            numberField(t('hitbox.offsetY'), () => get().offset.y, (v) => editHb(hb.id, 'hitbox offset', (x) => { x.offset = { ...x.offset, y: v }; }), { into })),
          enabled));
      into.push(() => el.classList.toggle('selected', ed.selectedHitboxId === hb.id));
      return el;
    }

    const toolRow = () => h('div', { class: 'btn-row' },
      h('button', { class: 'btn', html: icon('plus'), onclick: addHitbox }, t('hitbox.add')),
      h('button', { class: 'btn', html: icon('magic'), dataset: { tip: t('hitbox.autoTip') }, onclick: autoHitbox }, t('hitbox.auto')));

    refreshers.push(() => {
      const o = ed.selected();
      if (!o) return;
      const s = JSON.stringify(o.hitboxes.map((x) => [x.id, x.shape.type]));
      if (s !== sig) {
        sig = s;
        local = [];
        if (!o.hitboxes.length) {
          box.replaceChildren(h('div', { class: 'empty-note' },
            h('span', { html: icon('hitbox') }),
            h('span', {}, t('hitbox.autoNote')),
            toolRow()));
        } else {
          box.replaceChildren(...o.hitboxes.map((x) => card(x, local)), toolRow(),
            h('p', { class: 'hint' }, t('hitbox.editHint')),
            h('p', { class: 'hint' }, t('hitbox.debugHint')));
        }
      }
      local.forEach((fn) => fn());
    });
    return [box];
  }

  // ---------- Blocks tab (the blocks fill the middle; here a small view of the scene) ----------

  function buildBlocksSide() {
    const preview = h('button', { class: 'mini-scene', 'aria-label': t('inspector.backToScene'), dataset: { tip: t('inspector.backToScene') }, onclick: () => { tab = 'settings'; ed.refresh(); } });
    const vars = h('div', { class: 'var-list' });
    refreshers.push(() => {
      preview.replaceChildren(ed.sceneThumb(ed.scene()));
      const o = ed.selected();
      const rows = [
        ...(o?.variables ?? []).map((v) => [v.name, 'inspector.varObject']),
        ...ed.project.globals.variables.map((v) => [v.name, 'inspector.varGame']),
      ];
      const lists = [
        ...(o?.lists ?? []).map((l) => [l, 'inspector.varObject']),
        ...ed.project.globals.lists.map((l) => [l, 'inspector.varGame']),
      ];
      vars.replaceChildren(...rows.map(([name, scope]) => h('div', { class: 'var-row' },
        h('span', { class: 'var-chip', html: icon('box') }, name),
        h('span', { class: 'var-scope' }, t(scope)))),
      ...lists.map(([l, scope]) => h('div', { class: 'var-row' },
        h('button', { class: 'var-chip list', html: icon('layers'), dataset: { tip: t('inspector.editList') }, onclick: () => editList(l.name) }, `${l.name} (${l.items.length})`),
        h('span', { class: 'var-scope' }, t(scope)))));
    });
    return [preview, vars];
  }

  // Lists start with these items when the game starts (one per line).
  function editList(name) {
    const find = () => (ed.selected()?.lists ?? []).find((l) => l.name === name) || ed.project.globals.lists.find((l) => l.name === name);
    const l = find();
    if (!l) return;
    const ta = h('textarea', { class: 'input ui-text list-edit', rows: 14 });
    ta.value = l.items.join('
');
    ta.addEventListener('input', () => ed.change('list items', () => { const x = find(); if (x) x.items = ta.value.split('
').map((v) => v.trim()).filter((v) => v !== ''); }, { merge: `list-${name}` }));
    openDrawer({ title: name, iconName: 'layers', content: [h('p', { class: 'hint' }, t('inspector.listHint')), ta] });
  }

  // ---------- Costumes tab ----------

  function buildCostumes() {
    const grid = h('div', { class: 'costume-grid' });
    refreshers.push(() => {
      const o = ed.selected();
      if (!o) return;
      const tiles = o.costumes.map((assetId, i) => {
        const meta = ed.project.assets.images.find((a) => a.id === assetId);
        const url = getImageUrl(assetId);
        const tile = h('button', {
          class: 'costume-tile', 'aria-current': String(i === o.currentCostume),
          'aria-label': meta?.name || String(i + 1),
          onclick: () => ed.change('costume', () => { ed.selected().currentCostume = i; }),
          ondblclick: () => { ed.change('costume', () => { ed.selected().currentCostume = i; }); ed.openPaint({ objectId: o.id }); },
        },
        h('span', { class: 'costume-num' }, String(i + 1)),
        url ? h('img', { src: url, alt: '', draggable: false }) : h('span', { class: 'placeholder', html: icon('image') }),
        h('span', { class: 'costume-name' }, meta?.name || ''));
        onContext(tile, (e) => showMenu(e.clientX, e.clientY, [
          { label: t('inspector.useCostume'), icon: 'check', disabled: i === o.currentCostume, action: () => ed.change('costume', () => { ed.selected().currentCostume = i; }) },
          { label: t('paint.editCostume'), icon: 'tBrush', action: () => { ed.change('costume', () => { ed.selected().currentCostume = i; }); ed.openPaint({ objectId: o.id }); } },
          { label: t('action.duplicate'), icon: 'copy', action: () => ed.change('duplicate costume', () => { ed.selected().costumes.splice(i + 1, 0, assetId); }) },
          'sep',
          { label: t('action.delete'), icon: 'trash', danger: true, disabled: o.costumes.length < 2, action: () => ed.change('delete costume', () => {
            const ob = ed.selected();
            ob.costumes.splice(i, 1);
            if (ob.currentCostume >= i && ob.currentCostume > 0) ob.currentCostume--;
          }) },
        ]));
        return tile;
      });
      const add = h('button', { class: 'add-tile costume-add', html: icon('plus'), 'aria-label': t('inspector.addCostume'), dataset: { tip: t('inspector.addCostume') }, onclick: () => ed.pickImages({ asCostumes: true }) });
      const draw = h('button', { class: 'add-tile costume-add', html: icon('tBrush'), 'aria-label': t('paint.newCostume'), dataset: { tip: t('paint.newCostume') }, onclick: () => ed.openPaint({ objectId: o.id, newCostume: true }) });
      grid.replaceChildren(...tiles, add, draw);
    });
    return [grid, ...buildAnimations()];
  }

  // ---------- Animations (in the Costumes tab) ----------

  function buildAnimations() {
    const box = h('div', { class: 'anim-list' });
    let sig = null;
    let local = [];
    const editA = (id, label, fn, opts) => ed.change(label, () => {
      const a = ed.selected()?.animations?.find((x) => x.id === id);
      if (a) fn(a);
    }, opts);

    function card(a, into) {
      const get = () => ed.selected()?.animations?.find((x) => x.id === a.id) ?? a;
      const name = h('input', { class: 'input', maxLength: 30, 'aria-label': t('settings.name') });
      name.addEventListener('input', () => { const v = name.value.trim(); if (v) editA(a.id, 'animation name', (x) => { x.name = v; }, { merge: `an-${a.id}` }); });
      into.push(() => { if (document.activeElement !== name) name.value = get().name; });

      // Preview: plays the frames in the little picture.
      const pic = h('img', { class: 'anim-pic', alt: '' });
      let timer = null, frame = 0;
      const stop = () => { clearInterval(timer); timer = null; play.innerHTML = icon('play'); };
      const play = h('button', { class: 'btn-icon', html: icon('play'), 'aria-label': t('anim.preview'), dataset: { tip: t('anim.preview') },
        onclick: () => {
          if (timer) { stop(); return; }
          play.innerHTML = icon('stop');
          timer = setInterval(() => {
            if (!pic.isConnected) { stop(); return; }
            const fr = get().frames;
            if (!fr.length) return;
            frame = (frame + 1) % fr.length;
            pic.src = getImageUrl(fr[frame]) || '';
          }, 1000 / Math.max(1, get().fps));
        } });
      into.push(() => { const fr = get().frames; if (!timer) pic.src = (fr.length && getImageUrl(fr[0])) || ''; });

      const del = h('button', { class: 'btn-icon', html: icon('trash'), 'aria-label': t('action.delete'), dataset: { tip: t('action.delete') },
        onclick: () => ed.change('delete animation', () => { const o = ed.selected(); o.animations = o.animations.filter((x) => x.id !== a.id); }) });

      const fps = sliderField(t('anim.fps'), 'film', () => get().fps, (v, merge) => editA(a.id, 'animation speed', (x) => { x.fps = v; }, { merge }), { min: 1, max: 30, unit: ' i/s', merge: `fps-${a.id}`, into });
      const loop = switchField(t('anim.loop'), () => get().loop !== false, (on) => editA(a.id, 'animation loop', (x) => { x.loop = on; }), into);

      const frames = h('div', { class: 'anim-frames' }, get().frames.map((id, i) => h('button', {
        class: 'anim-frame', 'aria-label': t('anim.removeFrame'), dataset: { tip: t('anim.removeFrame') },
        onclick: () => editA(a.id, 'remove frame', (x) => { x.frames.splice(i, 1); }),
      }, h('img', { src: getImageUrl(id) || '', alt: '' }), h('span', { class: 'anim-x', html: icon('close') }))),
      h('button', { class: 'anim-frame add', html: icon('plus'), 'aria-label': t('anim.addFrame'), dataset: { tip: t('anim.addFrame') },
        onclick: () => editA(a.id, 'add frame', (x) => { const o = ed.selected(); x.frames.push(o.costumes[o.currentCostume]); }) }));

      return h('div', { class: 'hb-card anim-card' },
        h('div', { class: 'hb-head' }, pic, name, play, del),
        frames, fps, loop);
    }

    refreshers.push(() => {
      const o = ed.selected();
      if (!o) return;
      const s = JSON.stringify((o.animations || []).map((x) => [x.id, x.frames]));
      if (s !== sig) {
        sig = s;
        local = [];
        const add = h('button', { class: 'btn', html: icon('plus'), disabled: !o.costumes.length,
          onclick: () => ed.change('new animation', () => {
            const ob = ed.selected();
            (ob.animations ||= []).push(createAnimation(`${t('anim.default')} ${(ob.animations.length || 0) + 1}`, ob.costumes, 8));
          }) }, t('anim.new'));
        box.replaceChildren(...(o.animations || []).map((x) => card(x, local)), add, h('p', { class: 'hint' }, t('anim.hint')));
      }
      local.forEach((fn) => fn());
    });
    return [subTitle('film', t('anim.title')), box];
  }

  // ---------- Render ----------

  function render() {
    const obj = ed.selected();
    el.hidden = !obj || ed.playing;
    ed.showHitboxes = !el.hidden && tab === 'hitbox';
    ed.view = !el.hidden && tab === 'blocks' ? 'blocks' : 'scene';
    document.body.classList.toggle('has-inspector', !el.hidden);
    if (el.hidden) { builtFor = null; return; }

    headThumb.replaceChildren(thumbImg(obj, 'insp-img'));
    if (headName.isConnected) headName.textContent = obj.name;

    tabBar.replaceChildren(...TABS.map((tb) => {
      const b = h('button', {
        class: 'insp-tab', role: 'tab', 'aria-selected': String(tb.id === tab),
        html: icon(tb.icon), 'aria-label': t(tb.label), dataset: { tip: t(tb.label) },
        onclick: () => { tab = tb.id; ed.refresh(); },
      });
      return b;
    }));

    const key = `${obj.id}:${tab}`;
    if (key !== builtFor) {
      builtFor = key;
      refreshers = [];
      body.replaceChildren(...(tab === 'blocks' ? buildBlocksSide() : tab === 'costumes' ? buildCostumes() : tab === 'hitbox' ? buildHitboxes() : tab === 'sounds' ? buildSounds() : buildSettings(obj)));
    }
    refreshers.forEach((fn) => fn());
  }

  // Called during a drag on the stage: only refresh the numbers.
  function refreshValues() {
    if (!el.hidden) refreshers.forEach((fn) => fn());
  }

  return { render, refreshValues, showTab(id) { tab = id; ed.refresh(); } };
}
