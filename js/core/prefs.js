// User preferences (theme, language, accessibility), remembered in localStorage.
// js/boot.js reads the same key before first paint to avoid a theme flash.

const KEY = 'sunny.prefs';
const DEFAULTS = { theme: 'auto', lang: null };

export function getPrefs() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') };
  } catch {
    return { ...DEFAULTS };
  }
}

export function setPref(key, value) {
  const p = getPrefs();
  p[key] = value;
  localStorage.setItem(KEY, JSON.stringify(p));
  if (key === 'theme') applyTheme();
  window.dispatchEvent(new CustomEvent('sunny:prefs', { detail: { key, value } }));
}

const dark = window.matchMedia('(prefers-color-scheme: dark)');

export function applyTheme() {
  const { theme } = getPrefs();
  const resolved = theme === 'auto' ? (dark.matches ? 'dark' : 'light') : theme;
  document.documentElement.dataset.theme = resolved;
}

dark.addEventListener('change', applyTheme);
