// The starter templates shown when making a new game.
import { createProject } from '../js/core/project.js';
import { putAsset } from '../js/core/storage.js';
import * as art from './art.js';

// Each template: id, a preview (background color + one of its pictures), and a loader
// (templates load only when chosen, so the home page stays light).
export const TEMPLATES = [
  { id: 'empty', bg: '#FFF3DC', preview: null, load: null },
  { id: 'platformer', bg: '#8ED1FC', preview: art.hero, load: () => import('./platformer.js').then((m) => m.buildPlatformer) },
  { id: 'metroidvania', bg: '#1A1630', preview: art.lumi, load: () => import('./metroidvania.js').then((m) => m.buildMetroidvania) },
  { id: 'blocks', bg: '#25233A', preview: art.blockCells[2], load: () => import('./falling-blocks.js').then((m) => m.buildFallingBlocks) },
  { id: 'words', bg: '#FFE7B3', preview: art.sunBig, load: () => import('./words.js').then((m) => m.buildWords) },
  { id: 'topdown', bg: '#4CAF50', preview: art.kidDown, load: () => import('./topdown.js').then((m) => m.buildTopdown) },
];

// Draw the card picture.
export function drawPreview(tpl, canvas) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = tpl.bg;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  if (!tpl.preview) return;
  const p = tpl.preview;
  const k = Math.min((canvas.width * 0.6) / p.w, (canvas.height * 0.7) / p.h);
  const tmp = document.createElement('canvas');
  tmp.width = p.w; tmp.height = p.h;
  const tc = tmp.getContext('2d');
  tc.imageSmoothingEnabled = false;
  p.draw(tc);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tmp, (canvas.width - p.w * k) / 2, (canvas.height - p.h * k) / 2, p.w * k, p.h * k);
}

// Make a new project from a template (pictures and sounds are saved too).
export async function createFromTemplate(id, t, name) {
  const tpl = TEMPLATES.find((x) => x.id === id);
  if (!tpl?.load) return createProject(name, `${t('default.sceneName')} 1`, `${t('default.layerName')} 1`);
  const build = await tpl.load();
  const b = build(t);
  b.project.name = name;
  return b.finish(putAsset);
}
