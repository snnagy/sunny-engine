// Bottom strip: one tile per object of the current scene, plus the ＋ button.

import { h, onContext } from '../ui/dom.js';
import { icon } from '../ui/icons.js';
import { t } from '../core/i18n.js';
import { getImageUrl } from '../core/assets.js';
import { costumeOf } from '../runtime/renderer2d.js';
import { showMenu, showMenuAt } from '../ui/menu.js';

const UI_ICONS = { text: 'tText', bar: 'sliders', button: 'square', panel: 'film' };

export function thumbImg(obj, cls = 'obj-img') {
  if (obj.ui && !obj.costumes.length) return h('span', { class: cls + ' placeholder ui-thumb', html: icon(UI_ICONS[obj.ui.kind] || 'tText') });
  const url = getImageUrl(costumeOf(obj));
  if (!url) return h('span', { class: cls + ' placeholder', html: icon('image') });
  const flip = `scale(${Math.sign(obj.transform.scaleX) || 1}, ${Math.sign(obj.transform.scaleY) || 1})`;
  return h('img', { class: cls, src: url, alt: '', draggable: false, style: { transform: flip } });
}

export function createObjectsBar(ed, el) {
  el.addEventListener('dragover', (e) => {
    if ([...(e.dataTransfer?.items || [])].some((i) => i.kind === 'file')) { e.preventDefault(); el.classList.add('drop-target'); }
  });
  el.addEventListener('dragleave', (e) => { if (!el.contains(e.relatedTarget)) el.classList.remove('drop-target'); });
  el.addEventListener('drop', (e) => {
    el.classList.remove('drop-target');
    e.preventDefault();
    ed.importImages([...e.dataTransfer.files]);
  });

  function render() {
    const scene = ed.scene();
    if (!scene) return;
    const tiles = scene.objects.map((o) => {
      const name = h('span', { class: 'obj-name' }, o.name);
      const tile = h('button', {
        class: 'obj-tile',
        'aria-current': String(o.id === ed.selectedId),
        'aria-label': o.name,
        onclick: () => ed.select(o.id === ed.selectedId ? null : o.id),
        ondblclick: () => ed.renameObject(o, name),
      }, h('span', { class: 'obj-thumb' }, thumbImg(o)), name);
      onContext(tile, (e) => { ed.select(o.id); showMenu(e.clientX, e.clientY, ed.objectMenu(o, name)); });
      return tile;
    });
    const add = h('button', {
      class: 'add-tile obj-add', html: icon('plus'), onclick: () => ed.pickImages(),
      'aria-label': t('editor.addObject'), dataset: { tip: t('editor.addObject') },
    });
    const draw = h('button', {
      class: 'add-tile obj-add', html: icon('tBrush'), onclick: () => ed.openPaint({ newObject: true }),
      'aria-label': t('paint.drawObject'), dataset: { tip: t('paint.drawObject') },
    });
    const uiBtn = h('button', {
      class: 'add-tile obj-add', html: icon('tText'),
      'aria-label': t('ui.add'), dataset: { tip: t('ui.add') },
      onclick: () => showMenuAt(uiBtn, ['text', 'bar', 'button', 'panel'].map((kind) => ({
        label: t(`ui.kind.${kind}`), icon: { text: 'tText', bar: 'sliders', button: 'square', panel: 'film' }[kind], action: () => ed.addUi(kind),
      }))),
    });
    el.replaceChildren(...tiles, add, draw, uiBtn);
    el.querySelector('[aria-current="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  return { render };
}
