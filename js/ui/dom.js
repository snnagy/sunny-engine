// Tiny DOM builder: h('button', { class: 'btn', onclick: fn }, 'Text', child)

export function h(tag, props = {}, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') el.className = v;
    else if (k === 'html') el.innerHTML = v;
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k in el && typeof v !== 'string') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c == null || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

// Right-click, plus long-press on touch screens.
export function onContext(el, fn) {
  el.addEventListener('contextmenu', (e) => { e.preventDefault(); fn(e); });
  let timer = null;
  el.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    timer = setTimeout(() => fn({ clientX: t.clientX, clientY: t.clientY, target: e.target, preventDefault() {} }), 550);
  }, { passive: true });
  const cancel = () => clearTimeout(timer);
  el.addEventListener('touchend', cancel);
  el.addEventListener('touchmove', cancel);
}

// Make a text element editable in place. Calls onCommit(newText) when done.
export function editInPlace(el, { onCommit, maxLength = 60 }) {
  const old = el.textContent;
  const input = h('input', { class: 'inline-edit', value: old, maxLength, 'aria-label': el.getAttribute('aria-label') || old });
  el.replaceWith(input);
  input.focus();
  input.select();
  let done = false;
  const finish = (save) => {
    if (done) return;
    done = true;
    const v = input.value.trim();
    input.replaceWith(el);
    if (save && v && v !== old) onCommit(v);
  };
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') finish(true);
    else if (e.key === 'Escape') finish(false);
    e.stopPropagation();
  });
  input.addEventListener('blur', () => finish(true));
  input.addEventListener('click', (e) => e.stopPropagation());
}
