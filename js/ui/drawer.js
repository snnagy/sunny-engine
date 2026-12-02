// Panel that slides in from the inline-end side (right, or left in RTL).

import { h } from './dom.js';
import { icon } from './icons.js';
import { t } from '../core/i18n.js';

let open = null;

export function closeDrawer() {
  if (!open) return;
  const { el, scrim, onClose, returnFocus } = open;
  open = null;
  el.classList.remove('open');
  scrim.classList.remove('open');
  setTimeout(() => { el.remove(); scrim.remove(); }, 220);
  document.removeEventListener('keydown', onKey);
  onClose?.();
  returnFocus?.focus?.();
}

function onKey(e) {
  if (e.key === 'Escape') closeDrawer();
}

export function openDrawer({ title, iconName, content, onClose }) {
  closeDrawer();
  const closeBtn = h('button', { class: 'btn-icon', onclick: closeDrawer, 'aria-label': t('action.close'), dataset: { tip: t('action.close') }, html: icon('close') });
  const el = h('aside', { class: 'drawer', role: 'dialog', 'aria-label': title },
    h('header', { class: 'drawer-head' },
      h('span', { class: 'drawer-icon', html: icon(iconName || 'settings') }),
      h('h2', {}, title),
      closeBtn),
    h('div', { class: 'drawer-body' }, content));
  const scrim = h('div', { class: 'scrim', onclick: closeDrawer });
  document.body.append(scrim, el);
  open = { el, scrim, onClose, returnFocus: document.activeElement };
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => { el.classList.add('open'); scrim.classList.add('open'); });
  closeBtn.focus({ preventScroll: true });
  return { el, close: closeDrawer };
}

// A titled block inside a drawer. Advanced content goes in `more`, folded by default.
export function section(title, iconName, body, more = null) {
  return h('section', { class: 'drawer-section' },
    h('h3', {}, h('span', { html: icon(iconName) }), title),
    body,
    more ? h('details', { class: 'more' }, h('summary', {}, h('span', { html: icon('chevronDown') }), t('settings.more')), more) : null);
}
