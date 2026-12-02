// Full-screen player (play.html?project=id). Shows the start scene; the game loop
// (engine.js) plugs in here in phase 3.

import { startPage } from './ui/page.js';
import { t } from './core/i18n.js';
import { getProject } from './core/storage.js';
import { preloadImages, getImage } from './core/assets.js';
import { Renderer2D } from './runtime/renderer2d.js';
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
  const { width, height, pixelArt, startScene } = project.settings;
  const scene = project.scenes.find((s) => s.id === startScene) ?? project.scenes[0];
  if (pixelArt) canvas.style.imageRendering = 'pixelated';

  const renderer = new Renderer2D(canvas);
  renderer.init({ width, height, pixelArt });
  await preloadImages(project.assets.images.map((a) => a.id));
  renderer.drawScene(project, scene, getImage);

  const fit = () => {
    const scale = Math.min(innerWidth / width, innerHeight / height);
    stage.style.width = `${Math.floor(width * scale)}px`;
    stage.style.height = `${Math.floor(height * scale)}px`;
  };
  addEventListener('resize', fit);
  fit();
}
