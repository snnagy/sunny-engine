// Tooltips for every element with data-tip (set by applyI18n from data-i18n-tip).

let tip = null;
let timer = null;
let target = null;

function show(el) {
  if (!tip) {
    tip = document.createElement('div');
    tip.className = 'tooltip';
    tip.setAttribute('role', 'tooltip');
    document.body.append(tip);
  }
  tip.textContent = el.dataset.tip;
  tip.classList.add('visible');
  const r = el.getBoundingClientRect();
  const t = tip.getBoundingClientRect();
  let x = r.left + r.width / 2 - t.width / 2;
  let y = r.bottom + 8;
  if (y + t.height > innerHeight - 4) y = r.top - t.height - 8;
  x = Math.max(6, Math.min(x, innerWidth - t.width - 6));
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
}

function hide() {
  clearTimeout(timer);
  target = null;
  tip?.classList.remove('visible');
}

export function initTooltips() {
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest?.('[data-tip]');
    if (el === target) return;
    hide();
    if (!el) return;
    target = el;
    timer = setTimeout(() => show(el), 350);
  });
  document.addEventListener('focusin', (e) => {
    const el = e.target.closest?.('[data-tip]');
    hide();
    if (el && el.matches(':focus-visible')) { target = el; show(el); }
  });
  document.addEventListener('focusout', hide);
  document.addEventListener('pointerdown', hide, true);
  window.addEventListener('scroll', hide, true);
}
