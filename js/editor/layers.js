// Layers of the current scene: a small chip on the stage opens the list.
// New objects go into the active layer. Parallax lives in each layer's settings.

import { h, onContext, editInPlace } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../core/i18n.js';
import { showMenu, showMenuAt } from '../ui/menu.js';
import { openDrawer, section } from '../ui/drawer.js';
import { toast } from '../ui/toast.js';
import { createLayer, uniqueName } from '../core/project.js';

export function createLayersPanel(ed, wrap) {
  const label = h('span', { class: 'chip-label' });
  const chip = h('button', { class: 'stage-chip', 'aria-expanded': 'false', dataset: { tip: t('editor.layers') }, 'aria-label': t('editor.layers') },
    h('span', { html: icon('layers') }), label);
  const pop = h('div', { class: 'layers-pop', hidden: true, role: 'dialog', 'aria-label': t('editor.layers') });
  wrap.append(chip, pop);

  const close = () => { pop.hidden = true; chip.setAttribute('aria-expanded', 'false'); };
  chip.addEventListener('click', () => {
    pop.hidden = !pop.hidden;
    chip.setAttribute('aria-expanded', String(!pop.hidden));
    if (!pop.hidden) render();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !chip.contains(e.target) && !e.target.closest('.menu')) close();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) close(); });

  const layerIndex = (id) => ed.scene().layers.findIndex((l) => l.id === id);

  function addLayer() {
    const scene = ed.scene();
    const layer = createLayer(uniqueName(`${t('default.layerName')} ${scene.layers.length + 1}`, scene.layers.map((l) => l.name)));
    ed.change('add layer', () => { scene.layers.push(layer); });
    ed.setActiveLayer(layer.id);
  }

  function move(layer, dir) {
    const scene = ed.scene();
    const i = layerIndex(layer.id), j = i + dir;
    if (j < 0 || j >= scene.layers.length) return;
    ed.change('move layer', () => {
      const [l] = scene.layers.splice(i, 1);
      scene.layers.splice(j, 0, l);
    });
  }

  function remove(layer) {
    const scene = ed.scene();
    if (scene.layers.length < 2) return;
    const i = layerIndex(layer.id);
    const target = scene.layers[i > 0 ? i - 1 : 1];
    ed.change('delete layer', () => {
      scene.objects.forEach((o) => { if (o.layer === layer.id) o.layer = target.id; });
      scene.layers.splice(i, 1);
    });
    const step = ed.history.undoStack.at(-1);
    toast(t('editor.layerDeleted', { name: layer.name }), {
      iconName: 'trash',
      action: { label: t('action.undoShort'), fn: () => { if (ed.history.undoStack.at(-1) === step) ed.history.undo(); } },
    });
  }

  function rename(layer, nameEl) {
    editInPlace(nameEl, { onCommit: (v) => ed.change('rename layer', () => { layer.name = v; }) });
  }

  function openSettings(layerId) {
    const get = () => ed.scene().layers.find((l) => l.id === layerId);
    const layer = get();
    if (!layer) return;
    const slider = (axis) => {
      const out = h('output', { class: 'slider-value' });
      const input = h('input', { type: 'range', class: 'slider', min: 0, max: 2, step: 0.05, value: layer.parallax[axis] });
      const show = () => { out.textContent = `${Math.round(input.value * 100)} %`; };
      input.addEventListener('input', () => {
        show();
        const l = get();
        if (l) ed.change('parallax', () => { l.parallax[axis] = Number(input.value); }, { merge: `parallax-${layerId}-${axis}` });
      });
      show();
      return h('label', { class: 'field' }, h('span', {}, t(axis === 'x' ? 'layer.parallaxX' : 'layer.parallaxY')), h('div', { class: 'slider-row' }, input, out));
    };
    const name = h('input', { class: 'input', value: layer.name, maxLength: 40 });
    name.addEventListener('input', () => {
      const v = name.value.trim();
      const l = get();
      if (v && l) ed.change('rename layer', () => { l.name = v; }, { merge: `layer-name-${layerId}` });
    });
    openDrawer({
      title: t('editor.layerSettings'),
      iconName: 'layers',
      content: [
        section(t('settings.name'), 'pencil', name),
        section(t('layer.parallax'), 'layers', [h('p', { class: 'hint' }, t('layer.parallaxHint')), slider('x'), slider('y')]),
      ],
    });
  }

  function layerMenu(layer, nameEl) {
    const scene = ed.scene();
    const i = layerIndex(layer.id);
    return [
      { label: t('action.rename'), icon: 'pencil', action: () => rename(layer, nameEl) },
      { label: t('editor.moveUp'), icon: 'arrowUp', disabled: i === scene.layers.length - 1, action: () => move(layer, 1) },
      { label: t('editor.moveDown'), icon: 'arrowDown', disabled: i === 0, action: () => move(layer, -1) },
      { label: t('editor.layerSettings'), icon: 'settings', action: () => { close(); openSettings(layer.id); } },
      'sep',
      { label: t('action.delete'), icon: 'trash', danger: true, disabled: scene.layers.length < 2, action: () => remove(layer) },
    ];
  }

  function render() {
    const scene = ed.scene();
    if (!scene) return;
    const active = ed.activeLayer();
    label.textContent = active?.name ?? '';
    chip.hidden = ed.playing;
    if (ed.playing) close();
    if (pop.hidden) return;

    // Front layer at the top, like a stack of paper.
    const rows = [...scene.layers].reverse().map((layer) => {
      const name = h('span', { class: 'layer-name' }, layer.name);
      const count = scene.objects.filter((o) => o.layer === layer.id).length;
      const eye = h('button', {
        class: 'btn-icon layer-eye' + (layer.visible ? '' : ' off'),
        html: icon(layer.visible ? 'eye' : 'eyeOff'),
        'aria-pressed': String(!layer.visible),
        'aria-label': t('editor.showLayer'), dataset: { tip: t('editor.showLayer') },
        onclick: () => ed.change('layer visibility', () => { layer.visible = !layer.visible; }),
      });
      const pick = h('button', {
        class: 'layer-pick', 'aria-current': String(layer.id === active?.id),
        onclick: () => ed.setActiveLayer(layer.id),
        ondblclick: () => rename(layer, name),
      }, name, h('span', { class: 'layer-count' }, String(count)));
      const more = h('button', { class: 'btn-icon', html: icon('more'), 'aria-label': t('action.more'), dataset: { tip: t('action.more') } });
      more.addEventListener('click', () => showMenuAt(more, layerMenu(layer, name)));
      const row = h('div', { class: 'layer-row' + (layer.id === active?.id ? ' active' : '') }, eye, pick, more);
      onContext(row, (e) => showMenu(e.clientX, e.clientY, layerMenu(layer, name)));
      return row;
    });
    const add = h('button', { class: 'layer-add', onclick: addLayer, html: icon('plus') }, t('editor.addLayer'));
    pop.replaceChildren(add, ...rows);
  }

  return { render, openSettings };
}
