// Context menu. items: [{ label, icon, action, disabled, danger } | 'sep']

import { h } from './dom.js';
import { icon } from './icons.js';

let current = null;

export function closeMenu() {
  if (!current) return;
  current.el.remove();
  document.removeEventListener('pointerdown', current.outside, true);
  window.removeEventListener('blur', closeMenu);
  window.removeEventListener('resize', closeMenu);
  current.returnFocus?.focus?.();
  current = null;
}

export function showMenu(x, y, items) {
  closeMenu();
  const returnFocus = document.activeElement;
  const buttons = [];
  const el = h('div', { class: 'menu', role: 'menu' },
    items.map((it) => {
      if (it === 'sep') return h('div', { class: 'menu-sep', role: 'separator' });
      const b = h('button', {
        class: 'menu-item' + (it.danger ? ' danger' : ''),
        role: 'menuitem',
        disabled: !!it.disabled,
        onclick: () => { closeMenu(); it.action?.(); },
      });
      b.innerHTML = icon(it.icon || 'more');
      b.append(h('span', {}, it.label));
      buttons.push(b);
      return b;
    }));

  el.addEventListener('keydown', (e) => {
    const enabled = buttons.filter((b) => !b.disabled);
    const i = enabled.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); enabled[(i + 1) % enabled.length]?.focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); enabled[(i - 1 + enabled.length) % enabled.length]?.focus(); }
    else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); closeMenu(); }
  });

  document.body.append(el);
  const r = el.getBoundingClientRect();
  const px = Math.max(8, Math.min(x, innerWidth - r.width - 8));
  const py = Math.max(8, Math.min(y, innerHeight - r.height - 8));
  el.style.left = px + 'px';
  el.style.top = py + 'px';

  const outside = (e) => { if (!el.contains(e.target)) closeMenu(); };
  document.addEventListener('pointerdown', outside, true);
  window.addEventListener('blur', closeMenu);
  window.addEventListener('resize', closeMenu);
  current = { el, outside, returnFocus };
  buttons.find((b) => !b.disabled)?.focus({ preventScroll: true });
}

// Open a menu under a button (for "⋯" buttons).
export function showMenuAt(anchor, items) {
  const r = anchor.getBoundingClientRect();
  showMenu(r.left, r.bottom + 6, items);
}
