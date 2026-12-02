// Small messages at the bottom of the screen, optionally with an action (e.g. Undo).

import { h } from './dom.js';
import { icon } from './icons.js';

let host = null;

export function toast(message, { action = null, iconName = 'check', timeout = 6000 } = {}) {
  if (!host) {
    host = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' });
    document.body.append(host);
  }
  const el = h('div', { class: 'toast' });
  el.innerHTML = icon(iconName);
  el.append(h('span', { class: 'toast-text' }, message));
  const close = () => {
    el.classList.add('leaving');
    setTimeout(() => el.remove(), 200);
  };
  if (action) {
    const b = h('button', { class: 'toast-action', onclick: () => { close(); action.fn(); } });
    b.innerHTML = icon(action.icon || 'undo');
    b.append(h('span', {}, action.label));
    el.append(b);
  }
  host.append(el);
  setTimeout(close, timeout);
  return close;
}
