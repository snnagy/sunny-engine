// Home page: list of games, new game, trash.

import { startPage } from './ui/page.js';
import { t, timeAgo } from './core/i18n.js';
import { listProjects, getProject, saveProject, trashProject, restoreProject, deleteProjectForever, cloneAssetsFor } from './core/storage.js';
import { createProject, duplicateProject, uniqueName } from './core/project.js';
import { h, onContext, editInPlace } from './ui/dom.js';
import { icon } from './ui/icons.js';
import { showMenu, showMenuAt } from './ui/menu.js';
import { toast } from './ui/toast.js';
import { confirmDialog } from './ui/dialog.js';
import { openDrawer, closeDrawer } from './ui/drawer.js';
import { openSettings } from './ui/settings-panel.js';

const grid = document.getElementById('projects');
const trashBtn = document.getElementById('trash-btn');
let projects = [];

const editorUrl = (id) => `editor.html?project=${encodeURIComponent(id)}`;
const playUrl = (id) => `play.html?project=${encodeURIComponent(id)}`;

async function refresh() {
  projects = await listProjects();
  render();
}

function render() {
  const live = projects.filter((p) => !p.trashedAt);
  const newCard = h('button', { class: 'card-new', onclick: newGame },
    h('span', { class: 'plus-sun', html: icon('plus') }),
    h('span', {}, t('home.new')));
  grid.replaceChildren(newCard, ...live.map(card));
  grid.querySelectorAll('.card').forEach((c, i) => { c.style.animationDelay = `${Math.min(i, 12) * 30}ms`; });
  trashBtn.hidden = !projects.some((p) => p.trashedAt);
}

function thumb(p) {
  return h('div', { class: 'card-thumb', style: { background: p.settings.backgroundColor } },
    h('div', { class: 'hill back' }),
    h('div', { class: 'hill' }),
    h('span', { class: 'play-hint', html: icon('pencil') }));
}

function card(p) {
  const name = h('div', { class: 'card-name' }, p.name);
  const open = h('button', { class: 'card-open', onclick: () => { location.href = editorUrl(p.id); } },
    thumb(p),
    h('div', { class: 'card-info' }, name, h('div', { class: 'card-time' }, t('home.edited', { time: timeAgo(p.updatedAt) }))));
  const more = h('button', { class: 'btn-icon card-more', 'aria-label': t('action.more'), dataset: { tip: t('action.more') }, html: icon('more') });
  const el = h('article', { class: 'card' }, open, more);
  const items = () => menuItems(p, name);
  more.addEventListener('click', () => showMenuAt(more, items()));
  onContext(el, (e) => showMenu(e.clientX, e.clientY, items()));
  return el;
}

function menuItems(p, nameEl) {
  return [
    { label: t('action.open'), icon: 'pencil', action: () => { location.href = editorUrl(p.id); } },
    { label: t('action.play'), icon: 'play', action: () => { location.href = playUrl(p.id); } },
    'sep',
    { label: t('action.rename'), icon: 'pencil', action: () => rename(p, nameEl) },
    { label: t('action.duplicate'), icon: 'copy', action: () => duplicate(p) },
    'sep',
    { label: t('action.delete'), icon: 'trash', danger: true, action: () => moveToTrash(p) },
  ];
}

async function newGame() {
  const name = uniqueName(t('default.gameName'), projects.filter((p) => !p.trashedAt).map((p) => p.name));
  const p = createProject(name, `${t('default.sceneName')} 1`, `${t('default.layerName')} 1`);
  await saveProject(p);
  location.href = editorUrl(p.id);
}

function rename(p, nameEl) {
  editInPlace(nameEl, {
    onCommit: async (v) => {
      const fresh = await getProject(p.id);
      fresh.name = v;
      await saveProject(fresh);
      refresh();
    },
  });
}

async function duplicate(p) {
  const full = await getProject(p.id);
  const copy = await cloneAssetsFor(duplicateProject(full, uniqueName(t('default.copyOf', { name: p.name }), projects.map((x) => x.name))));
  await saveProject(copy);
  refresh();
}

async function moveToTrash(p) {
  await trashProject(p.id);
  await refresh();
  toast(t('home.movedToTrash', { name: p.name }), {
    iconName: 'trash',
    action: { label: t('action.undoShort'), icon: 'undo', fn: async () => { await restoreProject(p.id); refresh(); } },
  });
}

function openTrash() {
  const list = h('div', {});
  const fill = () => {
    const trashed = projects.filter((p) => p.trashedAt).sort((a, b) => b.trashedAt - a.trashedAt);
    if (!trashed.length) {
      list.replaceChildren(h('div', { class: 'empty-note', html: icon('trash') }, t('home.trashEmpty')));
      return;
    }
    list.replaceChildren(...trashed.map((p) => h('div', { class: 'trash-item' },
      h('div', { class: 'trash-swatch', style: { background: p.settings.backgroundColor } }),
      h('div', { class: 'trash-name' }, p.name),
      h('button', {
        class: 'btn-icon', 'aria-label': t('action.restore'), dataset: { tip: t('action.restore') }, html: icon('restore'),
        onclick: async () => {
          await restoreProject(p.id);
          await refresh();
          fill();
          toast(t('home.restored', { name: p.name }), { iconName: 'restore' });
        },
      }),
      h('button', {
        class: 'btn-icon danger', 'aria-label': t('action.deleteForever'), dataset: { tip: t('action.deleteForever') }, html: icon('trash'),
        onclick: async () => {
          const ok = await confirmDialog({
            title: t('home.confirmForeverTitle', { name: p.name }),
            text: t('home.confirmForeverText'),
            confirmLabel: t('action.deleteForever'),
            cancelLabel: t('action.keep'),
          });
          if (!ok) return;
          await deleteProjectForever(p.id);
          await refresh();
          if (projects.some((x) => x.trashedAt)) fill(); else closeDrawer();
        },
      }))));
  };
  fill();
  openDrawer({ title: t('home.trash'), iconName: 'trash', content: list });
}

trashBtn.addEventListener('click', openTrash);
document.getElementById('settings-btn').addEventListener('click', () => openSettings());

await startPage();
await refresh();
// Coming back with the browser's Back button: show fresh dates and names.
window.addEventListener('pageshow', (e) => { if (e.persisted) refresh(); });
