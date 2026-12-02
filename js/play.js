// Full-screen player (play.html?project=id): runs the game with the engine.

import { startPage } from './ui/page.js';
import { t } from './core/i18n.js';
import { getProject } from './core/storage.js';
import { preloadImages, getImage, loadSoundData } from './core/assets.js';
import { Engine } from './runtime/engine.js';
import { h } from './ui/dom.js';
import { icon } from './ui/icons.js';

await startPage();

const id = new URLSearchParams(location.search).get('project');
const project = id ? await getProject(id) : null;
const stage = document.getElementById('player-stage');
const canvas = document.getElementById('game');

if (!project) {
  stage.replaceWith(h('div', { class: 'player-msg', html: icon('alert') }, t('play.notFound')));
} else {
  document.title = `${project.name} · Sunny Engine`;
  document.getElementById('back').href = `editor.html?project=${encodeURIComponent(project.id)}`;
  const { width, height, pixelArt } = project.settings;
  if (pixelArt) canvas.style.imageRendering = 'pixelated';
  canvas.tabIndex = -1;

  const fit = () => {
    const scale = Math.min(innerWidth / width, innerHeight / height);
    stage.style.width = `${Math.floor(width * scale)}px`;
    stage.style.height = `${Math.floor(height * scale)}px`;
  };
  addEventListener('resize', fit);
  fit();

  await preloadImages(project.assets.images.map((a) => a.id));
  const engine = new Engine({ project, canvas, getImage, loadSound: loadSoundData, texts: (k) => t(`game.${k}`) });
  engine.start();
  canvas.focus({ preventScroll: true });
}
