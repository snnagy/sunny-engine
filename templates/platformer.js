// Template: platform game (run, jump, stomp, collect, reach the flag).
import { builder, when, S, V, blocks, SFX } from './kit.js';
import * as art from './art.js';
import { grid, menuScene, endScene, pauseMenu } from './shared.js';

export function buildPlatformer(t) {
  const b = builder(t('tpl.platformer.name'), t);
  const P = b.project;
  Object.assign(P.settings, { width: 960, height: 540, pixelArt: true, backgroundColor: '#8ED1FC' });

  const HERO = t('tpl.platformer.hero');
  const ENEMY = t('tpl.platformer.enemy');
  const COIN = t('tpl.platformer.coin');
  const LEVEL = t('tpl.level');
  const sJump = t('tpl.sJump'), sCoin = t('tpl.sCoin'), sHurt = t('tpl.sHurt'), sWin = t('tpl.sWin');
  b.sound(t('tpl.sClick'), SFX.click());
  b.sound(sJump, SFX.jump());
  b.sound(sCoin, SFX.coin());
  b.sound(sHurt, SFX.hurt());
  b.sound(sWin, SFX.win());

  const imgHero = b.image(HERO, art.hero);
  const imgHeroJump = b.image(`${HERO} 2`, art.heroJump);
  const imgPik = b.image(ENEMY, art.pik);
  const imgPik2 = b.image(`${ENEMY} 2`, art.pik2);
  const imgCoin = b.image(COIN, art.coin);
  const imgCoin2 = b.image(`${COIN} 2`, art.coin2);
  const imgFlag = b.image(t('tpl.platformer.flag'), art.flag);
  const imgSign = b.image(t('tpl.sign'), art.sign);
  const imgCloud = b.image(t('tpl.cloud'), art.cloud);
  const imgHills = b.image(t('tpl.hills'), art.hills);

  const ts = b.tileset(t('tpl.tiles'), art.platformTiles, 32,
    { 0: 'solid', 1: 'solid', 2: 'solid', 3: 'oneway', 4: 'solid', 5: 'spikes', 6: 'solid', 7: 'none' },
    [[t('tpl.grass'), 'top', [0, 4]]]);

  b.globals([['pieces', 0], ['vies', 3], ['record', 0], ['invincible', 0]]);

  // ---------- Menu ----------
  menuScene(b, t, {
    title: t('tpl.platformer.title'), hint: t('tpl.platformer.hint'), firstScene: `${LEVEL} 1`,
    art: imgHero, resetVars: [['pieces', 0], ['vies', 3]],
  });

  // ---------- Level 1 ----------
  const lv = b.scene(`${LEVEL} 1`, { layers: [[t('tpl.layerBack'), 0.3], [t('tpl.layerClouds'), 0.6], [t('tpl.layerGame'), 1]] });
  const [back, clouds] = lv.layers;
  lv.camera = { follow: null, bounds: 'auto', zoom: 1 };
  b.object(lv, t('tpl.hills'), { x: 480, y: 400, costumes: [imgHills], layer: back.id });
  b.object(lv, t('tpl.hills'), { x: 1440, y: 400, costumes: [imgHills], layer: back.id });
  for (const [x, y] of [[200, 90], [620, 140], [1050, 80], [1500, 130], [1950, 100]]) b.object(lv, t('tpl.cloud'), { x, y, costumes: [imgCloud], layer: clouds.id });

  const COLS = 72, ROWS = 17;
  const g = grid(COLS, ROWS);
  g.rect(0, 14, 17, 16, 'G').rect(21, 14, 40, 16, 'G').rect(44, 14, COLS - 1, 16, 'G');
  g.rect(0, 0, 0, 13, 'S'); // left wall
  g.rect(9, 10, 12, 10, 'B').set(10, 10, '?');
  g.rect(24, 11, 27, 11, '=').rect(30, 8, 33, 8, '=');
  g.rect(35, 13, 36, 13, '^');
  g.rect(46, 12, 48, 13, 'G').rect(51, 10, 53, 13, 'G');
  g.rect(56, 13, 57, 13, '^');
  g.rect(60, 9, 63, 9, 'B').set(61, 9, '?').set(62, 9, '?');
  g.rect(COLS - 1, 0, COLS - 1, 13, 'S');
  b.tilemap(lv, LEVEL, ts, g.rows(), { G: t('tpl.grass'), B: 1, '?': 2, '=': 3, '^': 5, S: 6 });

  const T = 32;
  // The hero
  b.object(lv, HERO, {
    x: 3 * T, y: 12 * T, costumes: [imgHero, imgHeroJump], scale: 1,
    physics: { type: 'dynamic', gravity: 1.1, friction: 0, bounce: 0, mass: 1 },
    hitboxes: [
      { name: t('tpl.hbBody'), kind: 'solid', shape: { type: 'rect', w: 30, h: 42 }, offset: { x: 0, y: 2 } },
      { name: t('tpl.hbFeet'), kind: 'attack', shape: { type: 'rect', w: 26, h: 8 }, offset: { x: 0, y: 22 } },
    ],
    sounds: [], // sounds are found by name in the whole game
    scripts: blocks(
      when.scene(S.camFollow(), S.set('invincible', 0)),
      // Run with a little acceleration, so it feels smooth.
      when.start(S.forever(
        S.ifElse(V.key('arrowright'),
          [S.vx(V.add(V.vx(), V.mul(V.sub(5, V.vx()), 0.25))), S.face('right')],
          [S.ifElse(V.key('arrowleft'),
            [S.vx(V.add(V.vx(), V.mul(V.sub(-5, V.vx()), 0.25))), S.face('left')],
            [S.vx(V.mul(V.vx(), 0.75))])]),
        // Jump: only from the ground. Letting go early makes a smaller jump.
        S.if(V.and(V.or(V.key('arrowup'), V.key('space')), V.ground()), S.jump(13), S.sound(sJump)),
        S.if(V.and(V.not(V.or(V.key('arrowup'), V.key('space'))), V.lt(V.vy(), -4)), S.vy(V.mul(V.vy(), 0.7))),
        S.ifElse(V.ground(), [S.costume(1)], [S.costume(2)]),
        // Falling into a hole
        S.if(V.and(V.gt(V.y(), 640), V.eq(V.v('invincible'), 0)), S.send('aie')),
        // The feet only stomp while falling (walking into an enemy is not a stomp).
        S.ifElse(V.and(V.gt(V.vy(), 1), V.not(V.ground())), [S.hitbox(true, t('tpl.hbFeet'))], [S.hitbox(false, t('tpl.hbFeet'))]),
      )),
      // Stomp an enemy: bounce up
      when.start(S.forever(S.if(V.and(V.hb(t('tpl.hbFeet'), ENEMY), V.gt(V.vy(), 0)), S.vy(-9)))),
      // Hurt by an enemy (not when landing on it) or by spikes
      when.start(S.forever(
        S.if(V.and(V.eq(V.v('invincible'), 0), V.or(V.and(V.zone('hurt', ENEMY), V.not(V.gt(V.vy(), 1))), V.zone('hurt', LEVEL))), S.send('aie')),
      )),
      when.receive('aie',
        S.if(V.eq(V.v('invincible'), 0),
          S.set('invincible', 1), S.change('vies', -1), S.sound(sHurt), S.shake(6, 0.3),
          S.ifElse(V.lt(V.v('vies'), 1), [S.gotoScene(t('tpl.lost'))], [
            S.if(V.gt(V.y(), 600), S.goto(3 * T, 12 * T), S.vy(0)),
            S.vy(-8),
            S.repeat(8, S.ghost(70), S.wait(0.08), S.ghost(0), S.wait(0.08)),
            S.set('invincible', 0),
          ]))),
    ),
  });

  // Enemies walk and turn around at walls; stomping them makes them disappear.
  const enemyScripts = () => blocks(
    when.start(S.anim(t('tpl.walk')), S.forever(
      S.vx(V.mul(V.v('direction'), 1.6)),
      S.if(V.wall(), S.set('direction', V.mul(V.v('direction'), -1))),
      S.ifElse(V.gt(V.v('direction'), 0), [S.face('right')], [S.face('left')]),
    )),
    when.start(S.waitUntil(V.zone('attack', HERO)), S.sound(sCoin), S.change('pieces', 2), S.physics('none'), S.animStop(), S.ghost(50), S.repeat(6, S.changeY(4), S.wait(0.03)), S.hide()),
  );
  for (const c of [15, 30, 50]) {
    b.object(lv, ENEMY, {
      x: c * T, y: 12 * T, costumes: [imgPik, imgPik2], variables: [['direction', -1]],
      physics: { type: 'dynamic', gravity: 1, friction: 0, bounce: 0, mass: 1 },
      hitboxes: [
        { name: t('tpl.hbBody'), kind: 'solid', shape: { type: 'rect', w: 36, h: 24 }, offset: { x: 0, y: 3 } },
        { name: t('tpl.hbSting'), kind: 'hurt', shape: { type: 'rect', w: 30, h: 18 }, offset: { x: 0, y: 4 } },
      ],
      animations: [[t('tpl.walk'), [imgPik, imgPik2], 4]],
      scripts: enemyScripts(),
    });
  }

  // Coins
  const coinScripts = () => blocks(
    when.start(S.anim(t('tpl.spin'))),
    when.touch(HERO, S.sound(sCoin), S.change('pieces', 1), S.repeat(6, S.changeY(-3), S.wait(0.02)), S.hide()),
  );
  for (const [c, r] of [[6, 12], [7, 12], [8, 12], [10, 8], [25, 9], [26, 9], [31, 6], [32, 6], [42, 9], [47, 10], [52, 8], [61, 7], [62, 7], [66, 12]]) {
    b.object(lv, COIN, { x: c * T + 16, y: r * T + 16, costumes: [imgCoin, imgCoin2], animations: [[t('tpl.spin'), [imgCoin, imgCoin2], 5]], scripts: coinScripts() });
  }

  // Tutorial sign (text appears when you walk by)
  b.object(lv, t('tpl.sign'), {
    x: 6 * T, y: 14 * T - 15, costumes: [imgSign],
    scripts: blocks(when.touch(HERO, S.if(V.eq(V.v('lu'), 0), S.set('lu', 1), S.dialog(t('tpl.platformer.tuto1')), S.dialog(t('tpl.platformer.tuto2'))))),
    variables: [['lu', 0]],
  });

  // Finish flag
  b.object(lv, t('tpl.platformer.flag'), {
    x: 68 * T, y: 14 * T - 26, costumes: [imgFlag],
    scripts: blocks(when.touch(HERO, S.sound(sWin), S.if(V.gt(V.v('pieces'), V.v('record')), S.set('record', V.v('pieces')), S.save('record')), S.wait(0.4), S.gotoScene(t('tpl.won')))),
  });

  // HUD
  b.ui(lv, 'text', t('tpl.hudCoins'), { x: 140, y: 32, w: 260, h: 44, text: t('tpl.platformer.hudCoins'), fontSize: 30 });
  b.ui(lv, 'text', t('tpl.hudLives'), { x: 840, y: 32, w: 220, h: 44, text: t('tpl.platformer.hudLives'), fontSize: 30, align: 'right' });
  pauseMenu(b, lv, t);

  // ---------- End screens ----------
  endScene(b, t, { name: t('tpl.won'), title: t('tpl.wonTitle'), line: t('tpl.platformer.wonLine'), buttonText: t('tpl.menu'), goto: t('tpl.menu'),
    scripts: [when.scene(S.load('record'))] });
  endScene(b, t, { name: t('tpl.lost'), title: t('tpl.lostTitle'), line: t('tpl.platformer.lostLine'), buttonText: t('tpl.retry'), goto: t('tpl.menu') });

  return b;
}
