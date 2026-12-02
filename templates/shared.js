// Pieces shared by several templates: menus, pause, end screens, a tile-map painter.
import { when, S, V, blocks } from './kit.js';

// Grid painter: rows of characters → cells via a legend (see builder.tilemap).
export function grid(cols, rows) {
  const g = Array.from({ length: rows }, () => Array(cols).fill('.'));
  return {
    rect(c0, r0, c1, r1, ch) { for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (g[r] && c >= 0 && c < cols) g[r][c] = ch; return this; },
    set(c, r, ch) { if (g[r] && c >= 0 && c < cols) g[r][c] = ch; return this; },
    rows: () => g.map((r) => r.join('')),
  };
}

// A title screen: big title, a hint, a Play button that goes to `firstScene`.
export function menuScene(b, t, { title, hint, firstScene, art = null, artScale = 3, resetVars = [], bg = null, textColor = '#FFFFFF' }) {
  const s = b.scene(t('tpl.menu'), { background: bg });
  const { width: W, height: H } = b.project.settings;
  b.ui(s, 'text', t('tpl.title'), { x: W / 2, y: H * 0.22, w: W - 80, h: 90, text: title, fontSize: 56, color: textColor, outline: '#2E2117', align: 'center' });
  if (art) b.object(s, t('tpl.mascot'), { x: W / 2, y: H * 0.48, costumes: [art], scale: artScale });
  b.ui(s, 'text', t('tpl.hint'), { x: W / 2, y: H * 0.66, w: W - 80, h: 70, text: hint, fontSize: 22, color: textColor, outline: '#2E2117', align: 'center' });
  b.ui(s, 'button', t('tpl.playButton'), {
    x: W / 2, y: H * 0.82, w: 240, h: 70, text: t('tpl.play'), fontSize: 32,
    scripts: blocks(when.click(...resetVars.map(([n, v]) => S.set(n, v)), S.sound(t('tpl.sClick')), S.gotoScene(firstScene))),
  });
  return s;
}

// End screen: message, the score, a button back to a scene.
export function endScene(b, t, { name, title, line, buttonText, goto, bg = null, scripts = [] }) {
  const s = b.scene(name, { background: bg });
  const { width: W, height: H } = b.project.settings;
  b.ui(s, 'text', t('tpl.title'), { x: W / 2, y: H * 0.3, w: W - 80, h: 100, text: title, fontSize: 64, color: '#FFFFFF', outline: '#2E2117', align: 'center' });
  b.ui(s, 'text', t('tpl.score'), { x: W / 2, y: H * 0.5, w: W - 80, h: 60, text: line, fontSize: 30, color: '#FFFFFF', outline: '#2E2117', align: 'center', scripts: scripts.length ? blocks(...scripts) : null });
  b.ui(s, 'button', t('tpl.againButton'), {
    x: W / 2, y: H * 0.72, w: 280, h: 70, text: buttonText, fontSize: 30,
    scripts: blocks(when.click(S.sound(t('tpl.sClick')), S.gotoScene(goto))),
  });
  return s;
}

// Pause: P toggles a panel; the "Resume" button closes it. Both are interface objects,
// so they keep working while the world is frozen.
export function pauseMenu(b, s, t) {
  const { width: W, height: H } = b.project.settings;
  const panelName = t('tpl.pausePanel');
  const resumeName = t('tpl.resume');
  const panel = b.ui(s, 'panel', panelName, {
    x: W / 2, y: H / 2 - 30, w: 420, h: 200, text: t('tpl.pauseText'), fontSize: 30, bg: '#2E2117', color: '#FFFFFF', opacity: 0.9,
    scripts: blocks(
      when.scene(S.hide()),
      when.key('p', S.ifElse(V.paused(), [S.resume(), S.hide(), S.hideT(resumeName)], [S.pause(), S.show(), S.showT(resumeName)])),
    ),
  });
  b.ui(s, 'button', resumeName, {
    x: W / 2, y: H / 2 + 40, w: 220, h: 60, text: t('tpl.resumeText'), fontSize: 26,
    scripts: blocks(when.scene(S.hide()), when.click(S.resume(), S.hide(), S.hideT(panelName))),
  });
  return panel;
}
