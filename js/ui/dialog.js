// Confirmation dialog, only used for things that can't be undone.

import { h } from './dom.js';
import { icon } from './icons.js';

export function confirmDialog({ title, text, confirmLabel, cancelLabel, iconName = 'alert', danger = true }) {
  return new Promise((resolve) => {
    const cancel = h('button', { class: 'btn btn-big', value: 'no' }, cancelLabel);
    const ok = h('button', { class: 'btn btn-big ' + (danger ? 'btn-danger' : 'btn-accent'), value: 'yes' }, confirmLabel);
    const badge = h('div', { class: 'dialog-icon' + (danger ? ' danger' : ''), html: icon(iconName) });
    const dlg = h('dialog', { class: 'dialog' },
      h('form', { method: 'dialog' },
        badge,
        h('h2', {}, title),
        text ? h('p', {}, text) : null,
        h('div', { class: 'dialog-actions' }, cancel, ok)));
    document.body.append(dlg);
    dlg.addEventListener('close', () => {
      resolve(dlg.returnValue === 'yes');
      dlg.remove();
    });
    dlg.showModal();
    cancel.focus(); // safe choice first
  });
}
