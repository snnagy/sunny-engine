// Shared start-up for every page: theme, language, tooltips.

import { initI18n, applyI18n } from '../core/i18n.js';
import { getPrefs, applyTheme } from '../core/prefs.js';
import { initTooltips } from './tooltip.js';
import { icon, logo } from './icons.js';

export async function startPage() {
  applyTheme();
  await initI18n(getPrefs().lang);
  // <span data-icon="play"></span> → SVG icon; <span data-logo></span> → sun logo
  document.querySelectorAll('[data-icon]').forEach((el) => { el.innerHTML = icon(el.dataset.icon); });
  document.querySelectorAll('[data-logo]').forEach((el) => { el.innerHTML = logo(+el.dataset.logo || 40); });
  applyI18n();
  initTooltips();
  document.body.classList.add('ready');
}
