// Translations. Every visible string lives in lang/xx.json; missing keys fall back to English.

export const LANGUAGES = [
  { code: 'fr', name: 'Français' },
  { code: 'en', name: 'English' },
  { code: 'zh', name: '中文' },
  { code: 'hi', name: 'हिन्दी' },
  { code: 'es', name: 'Español' },
  { code: 'ar', name: 'العربية', rtl: true },
  { code: 'bn', name: 'বাংলা' },
  { code: 'pt', name: 'Português' },
  { code: 'ru', name: 'Русский' },
  { code: 'ur', name: 'اردو', rtl: true },
  { code: 'id', name: 'Bahasa Indonesia' },
];

// Languages that already have a lang/xx.json file.
export const AVAILABLE = ['fr', 'en'];
const DEFAULT_LANG = 'fr';
const FALLBACK_LANG = 'en';

let dict = {};
let fallback = {};
let current = DEFAULT_LANG;

async function load(code) {
  const url = new URL(`../../lang/${code}.json`, import.meta.url);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`lang ${code}: ${res.status}`);
  return res.json();
}

export function detectLanguage() {
  for (const tag of navigator.languages || [navigator.language || '']) {
    const code = String(tag).toLowerCase().split('-')[0];
    if (AVAILABLE.includes(code)) return code;
  }
  return DEFAULT_LANG;
}

export async function initI18n(code) {
  current = AVAILABLE.includes(code) ? code : detectLanguage();
  const [main, fb] = await Promise.all([
    load(current),
    current === FALLBACK_LANG ? null : load(FALLBACK_LANG).catch(() => ({})),
  ]);
  dict = main;
  fallback = fb || main;
  const info = LANGUAGES.find((l) => l.code === current);
  document.documentElement.lang = current;
  document.documentElement.dir = info && info.rtl ? 'rtl' : 'ltr';
  return current;
}

export function getLang() {
  return current;
}

export function t(key, params) {
  let s = dict[key] ?? fallback[key] ?? key;
  if (params) s = s.replace(/\{(\w+)\}/g, (m, k) => (k in params ? String(params[k]) : m));
  return s;
}

// Fill elements marked with data-i18n (text), data-i18n-tip (tooltip + aria-label),
// data-i18n-placeholder and data-i18n-aria.
export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-tip]').forEach((el) => {
    const s = t(el.dataset.i18nTip);
    el.dataset.tip = s;
    el.setAttribute('aria-label', s);
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => { el.placeholder = t(el.dataset.i18nPlaceholder); });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => { el.setAttribute('aria-label', t(el.dataset.i18nAria)); });
}

// "3 minutes ago", localized by the browser.
export function timeAgo(ts) {
  const rtf = new Intl.RelativeTimeFormat(current, { numeric: 'auto' });
  const sec = Math.round((ts - Date.now()) / 1000);
  const steps = [[60, 'second'], [60, 'minute'], [24, 'hour'], [7, 'day'], [4.35, 'week'], [12, 'month'], [Infinity, 'year']];
  let v = sec;
  for (const [n, unit] of steps) {
    if (Math.abs(v) < n) return rtf.format(Math.round(v), unit);
    v /= n;
  }
  return '';
}
