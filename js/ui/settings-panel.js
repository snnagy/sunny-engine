// The ⚙ panel: appearance and language (shared by every page), plus optional extra
// sections given by the page (the editor adds the game's own settings).

import { h } from './dom.js';
import { icon } from './icons.js';
import { openDrawer, section } from './drawer.js';
import { t, LANGUAGES, AVAILABLE, getLang } from '../core/i18n.js';
import { getPrefs, setPref } from '../core/prefs.js';

function themePicker() {
  const current = getPrefs().theme;
  const group = h('div', { class: 'choice-row', role: 'radiogroup', 'aria-label': t('settings.appearance') });
  for (const [value, iconName] of [['light', 'sun'], ['dark', 'moon'], ['auto', 'auto']]) {
    const b = h('button', {
      class: 'choice',
      role: 'radio',
      'aria-checked': String(value === current),
      onclick: () => {
        setPref('theme', value);
        group.querySelectorAll('.choice').forEach((c) => c.setAttribute('aria-checked', String(c === b)));
      },
    });
    b.innerHTML = icon(iconName);
    b.append(h('span', {}, t('theme.' + value)));
    group.append(b);
  }
  return group;
}

function languagePicker() {
  const current = getLang();
  const list = h('div', { class: 'lang-list', role: 'radiogroup', 'aria-label': t('settings.language') });
  for (const l of LANGUAGES.filter((x) => AVAILABLE.includes(x.code))) {
    list.append(h('button', {
      class: 'lang',
      role: 'radio',
      lang: l.code,
      dir: l.rtl ? 'rtl' : 'ltr',
      'aria-checked': String(l.code === current),
      onclick: () => {
        if (l.code === current) return;
        setPref('lang', l.code);
        location.reload();
      },
    }, h('span', { class: 'lang-check', html: icon('check') }), l.name));
  }
  return list;
}

export function openSettings({ sections = [] } = {}) {
  return openDrawer({
    title: t('settings.title'),
    iconName: 'settings',
    content: [
      ...sections,
      section(t('settings.appearance'), 'sun', themePicker()),
      section(t('settings.language'), 'globe', languagePicker()),
    ],
  });
}
