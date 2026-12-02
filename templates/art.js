// Original pixel art for the starter templates (drawn for Sunny Engine).
import { pixels, painting, strip } from './kit.js';

// Shared palette keys: o outline, w white, k black, y yellow, Y light yellow, r red, R dark red,
// b brown, B dark brown, g green, G dark green, s sky, p purple, P dark purple, n orange,
// a grey, A dark grey, c cyan, C dark cyan, l pink, m magenta, d mouth/dark
const PAL = {
  o: '#2E2117', w: '#FFFFFF', k: '#1A1410', y: '#FFC93C', Y: '#FFE38A', r: '#E5484D', R: '#A9302F',
  b: '#9A5A2E', B: '#6B3A1C', g: '#4CAF50', G: '#2E7D32', s: '#8ED1FC', p: '#8B57D1', P: '#5B2E9E',
  n: '#FF8A1F', a: '#9AA0A6', A: '#5F6368', c: '#4DD0E1', C: '#00838F', l: '#F8A5C2', m: '#D63384', d: '#7A2E1C',
};

// ---------- Sol, the platformer hero ----------
export const hero = pixels([
  '.....oooo.....',
  '...ooyyyyoo...',
  '..oyyyyyyyyo..',
  '.oyyyyyyyyyyo.',
  '.oyywwyywwyyo.',
  '.oyywkyywkyyo.',
  '.oyyyyyyyyyyo.',
  '.oylyyyyyylyo.',
  '.oyyyyddyyyyo.',
  '..oyyyyyyyyo..',
  '..orrrrrrrro..',
  '...orrrrrRo...',
  '....oyyyyo....',
  '...obbo.obbo..',
  '...obbo.obbo..',
  '....oo...oo...',
], PAL, 3);
export const heroJump = pixels([
  '.....oooo.....',
  '...ooyyyyoo...',
  '..oyyyyyyyyo..',
  '.oyyyyyyyyyyo.',
  '.oyywwyywwyyo.',
  '.oyywkyywkyyo.',
  '.oyyyyyyyyyyo.',
  '.oylyyyyyylyo.',
  '.oyyyydddyyyo.',
  '..oyyyyyyyyo..',
  '..orrrrrrrro..',
  '.orrrrrrrrRo..',
  '..oyyyyyyyo...',
  '..obbo..obbo..',
  '..oo......oo..',
], PAL, 3);

// ---------- Pik, a walking spiky blob ----------
export const pik = pixels([
  '...o...o...o..',
  '..opo.opo.opo.',
  '.oppppppppppo.',
  'oppwwppppwwppo',
  'oppwkppppwkppo',
  'opppppppppppPo',
  'oppplllllpppPo',
  'opppppppppppPo',
  '.oPPppppppPPo.',
  '..oo.oo.oo.oo.',
], PAL, 3);
export const pik2 = pixels([
  '..o...o...o...',
  '.opo.opo.opo..',
  '.oppppppppppo.',
  'oppwwppppwwppo',
  'oppkwppppkwppo',
  'opppppppppppPo',
  'opppllllllppPo',
  'opppppppppppPo',
  '.oPPppppppPPo.',
  '.oo.oo.oo.oo..',
], PAL, 3);

export const coin = pixels([
  '...oooo...',
  '..oyYYyo..',
  '.oyYyyyyo.',
  '.oYyyyyyo.',
  '.oyynnyyo.',
  '.oyyyyyyo.',
  '.oyyyyyno.',
  '..oyyyno..',
  '...oooo...',
], PAL, 3);
export const coin2 = pixels([
  '....oo....',
  '...oYyo...',
  '...oyyo...',
  '...oYyo...',
  '...oyno...',
  '...oyyo...',
  '...oyno...',
  '...oyno...',
  '....oo....',
], PAL, 3);

export const flag = pixels([
  'oo........',
  'oyo.......',
  'oyyoooooo.',
  'oyyyyyyyyo',
  'oyyynnyyyo',
  'oyyyyyyyyo',
  'oyyoooooo.',
  'oyo.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'oao.......',
  'ooo.......',
], PAL, 3);

export const sign = pixels([
  'oooooooooooo',
  'obbbbbbbbbbo',
  'obyyyyyyyybo',
  'obbbbbbbbbbo',
  'obyyyyyybbbo',
  'obbbbbbbbbbo',
  'oooooBBooooo',
  '.....oBo....',
  '.....oBo....',
  '.....oBo....',
], PAL, 3);

export const cloud = painting(150, 70, (ctx) => {
  ctx.fillStyle = '#FFFFFF';
  for (const [x, y, r] of [[40, 45, 25], [75, 32, 32], [110, 45, 25], [60, 52, 20], [95, 52, 20]]) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
});

export const hills = painting(960, 300, (ctx, w, h) => {
  ctx.fillStyle = '#7CC67A';
  for (const [x, r] of [[120, 160], [430, 220], [760, 180], [1000, 160]]) { ctx.beginPath(); ctx.arc(x, h + 40, r, Math.PI, 0); ctx.fill(); }
  ctx.fillStyle = '#5FAE5D';
  for (const [x, r] of [[280, 120], [600, 140], [880, 110]]) { ctx.beginPath(); ctx.arc(x, h + 30, r, Math.PI, 0); ctx.fill(); }
});

// Platformer tiles, 16 px drawn at 2× = 32 px
const T = (rows) => pixels(rows, PAL, 2);
const grassTop = T(['gggggggggggggggg', 'gGggggGggggGgggg', 'GGgGGgGGgGGgGGgG', 'bGbbGbbbGbbGbbGb', 'bbbbbbbbbbbbbbbb', 'bbbBbbbbbbbbBbbb', 'bbbbbbbbBbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bBbbbbbbbbbbbbBb', 'bbbbbbBbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbBbbbbb', 'bbbBbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbBbbbbbBbb', 'bbbbbbbbbbbbbbbb']);
const dirt = T(['bbbbbbbbbbbbbbbb', 'bbbBbbbbbbbbBbbb', 'bbbbbbbbBbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bBbbbbbbbbbbbbBb', 'bbbbbbBbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbbbbBbbbbb', 'bbbBbbbbbbbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbbbbBbbbbbBbb', 'bbbbbbbbbbbbbbbb', 'bBbbbbbbbbbbbbbb', 'bbbbbbbbbBbbbbbb', 'bbbbbbbbbbbbbbbb', 'bbbbBbbbbbbbbbBb']);
const brick = T(['oooooooooooooooo', 'onnnnnnoonnnnnno', 'onnnnnnoonnnnnno', 'oRRRRRRooRRRRRRo', 'oooooooooooooooo', 'nnnoonnnnnnnoonn', 'nnnoonnnnnnnoonn', 'RRRooRRRRRRRooRR', 'oooooooooooooooo', 'onnnnnnoonnnnnno', 'onnnnnnoonnnnnno', 'oRRRRRRooRRRRRRo', 'oooooooooooooooo', 'nnnoonnnnnnnoonn', 'nnnoonnnnnnnoonn', 'oooooooooooooooo']);
const qblock = T(['oooooooooooooooo', 'oyyyyyyyyyyyyyyo', 'oyoyyyyyyyyyyoyo', 'oyyyyoooooyyyyyo', 'oyyyoonnnoonyyyo', 'oyyyoonyyyoonyyo', 'oyyyyyyyyoonyyyo', 'oyyyyyyyoonyyyyo', 'oyyyyyyoonyyyyyo', 'oyyyyyyoonyyyyyo', 'oyyyyyyynnyyyyyo', 'oyyyyyyoonyyyyyo', 'oyyyyyyoonyyyyyo', 'oyoyyyyynnyyyoyo', 'oyyyyyyyyyyyyyyo', 'oooooooooooooooo']);
const plank = T(['oooooooooooooooo', 'onnnnnnnnnnnnnno', 'onbnnnnnnnnnbnno', 'oooooooooooooooo', '.ob..........bo.', '.ob..........bo.', '................', '................', '................', '................', '................', '................', '................', '................', '................', '................']);
const spikes = T(['................', '................', '................', '................', '................', '................', '...o...o...o...o', '..oao.oao.oao.oa', '..oao.oao.oao.oa', '.oaaaoaaaoaaaoaa', '.oaaaoaaaoaaaoaa', 'oaaaaaaaaaaaaaaa', 'oAAAAAAAAAAAAAAA', 'oooooooooooooooo', '................', '................']);
const stone = T(['oooooooooooooooo', 'oaaaaaaaaaaaaaAo', 'oaaaaaaaaaaaaaAo', 'oaaaAaaaaaaaaaAo', 'oaaaaaaaaaAaaaAo', 'oaaaaaaaaaaaaaAo', 'oaaaaaaAaaaaaaAo', 'oaaaaaaaaaaaaaAo', 'oaAaaaaaaaaaaaAo', 'oaaaaaaaaaaAaaAo', 'oaaaaaaaaaaaaaAo', 'oaaaaAaaaaaaaaAo', 'oaaaaaaaaaaaaaAo', 'oaaaaaaaaaaaaaAo', 'oAAAAAAAAAAAAAAo', 'oooooooooooooooo']);
export const platformTiles = strip([grassTop, brick, qblock, plank, dirt, spikes, stone, null], 32, 4);
// indices: 0 grass top, 1 brick, 2 ?, 3 plank (one-way), 4 dirt, 5 spikes, 6 stone

// ---------- Lumi, the metroidvania wanderer ----------
const NIGHT = { ...PAL, o: '#0E0B14', h: '#E8E3F5', H: '#B9B0D6', e: '#FFD36B', v: '#3B2F5C', V: '#251D3B', s: '#D6E9FF' };
export const lumi = pixels([
  '....oooooo....',
  '...ohhhhhho...',
  '..ohhhhhhhho..',
  '..ohhoohoohho.',
  '..ohhoehoeho..',
  '..ohhhhhhhho..',
  '...ohhhhhho...',
  '..ovvvvvvvvo..',
  '.ovvvvvvvvvvo.',
  '.ovvVvvvvVvvo.',
  '.ovvVvvvvVvvo.',
  '..ovvvvvvvvo..',
  '..ovvo..ovvo..',
  '..oVVo..oVVo..',
  '...oo....oo...',
], NIGHT, 3);
export const lumiAttack = pixels([
  '....oooooo..........',
  '...ohhhhhho.........',
  '..ohhhhhhhho....ss..',
  '..ohhoohoohho....ss.',
  '..ohhoehoeho......s.',
  '..ohhhhhhhho......ss',
  '...ohhhhhho.......ss',
  '..ovvvvvvvvoooooosss',
  '.ovvvvvvvvvvaaaaas..',
  '.ovvVvvvvVvvo....ss.',
  '.ovvVvvvvVvvo...ss..',
  '..ovvvvvvvvo...ss...',
  '..ovvo..ovvo........',
  '..oVVo..oVVo........',
  '...oo....oo.........',
], NIGHT, 3);
export const crawler = pixels([
  '....oooooo....',
  '..oommmmmmoo..',
  '.ommmlllllmmo.',
  'ommmllmmmllmmo',
  'omwkmmmmmmwkmo',
  'ommmmmmmmmmmmo',
  '.oommmmmmmmoo.',
  '.o.o.o..o.o.o.',
], NIGHT, 3);
export const portal = painting(64, 96, (ctx, w, h) => {
  const g = ctx.createRadialGradient(w / 2, h / 2, 4, w / 2, h / 2, w / 2);
  g.addColorStop(0, '#FFF6C9'); g.addColorStop(0.5, '#FFD36B'); g.addColorStop(1, 'rgba(255,211,107,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); ctx.fill();
});
export const mask = pixels(['.oooo.', 'ohhhho', 'ohoohoh', 'ohhhho', '.ohho.', '..oo..'], NIGHT, 4);
const caveRock = T(['oooooooooooooooo', 'ovvvvvvvvvvvvvVo', 'ovVvvvvvvvvvvvVo', 'ovvvvvvVvvvvvvVo', 'ovvvvvvvvvvvvvVo', 'ovvvvvvvvvvVvvVo', 'ovvVvvvvvvvvvvVo', 'ovvvvvvvvvvvvvVo', 'ovvvvvVvvvvvvvVo', 'ovvvvvvvvvvvvvVo', 'ovvvvvvvvvvvVvVo', 'ovVvvvvvvvvvvvVo', 'ovvvvvvvvvvvvvVo', 'ovvvvvvVvvvvvvVo', 'oVVVVVVVVVVVVVVo', 'oooooooooooooooo']);
const caveTop = T(['hhhhhhhhhhhhhhhh', 'HhhHhhhHhhhHhhhH', 'HHvHHvHHvHHvHHvH', 'vvvvvvvvvvvvvvvv', 'vVvvvvvvvvvvvvVv', 'vvvvvvVvvvvvvvvv', 'vvvvvvvvvvvVvvvv', 'vvvVvvvvvvvvvvvv', 'vvvvvvvvvvvvvvVv', 'vvvvvvvVvvvvvvvv', 'vVvvvvvvvvvvvvvv', 'vvvvvvvvvvvvVvvv', 'vvvvVvvvvvvvvvvv', 'vvvvvvvvvvvvvvvv', 'vvvvvvvvvVvvvvVv', 'vvvvvvvvvvvvvvvv']);
const caveFill = T(['vvvvvvvvvvvvvvvv', 'vVvvvvvvvvvvvvVv', 'vvvvvvVvvvvvvvvv', 'vvvvvvvvvvvVvvvv', 'vvvVvvvvvvvvvvvv', 'vvvvvvvvvvvvvvVv', 'vvvvvvvVvvvvvvvv', 'vVvvvvvvvvvvvvvv', 'vvvvvvvvvvvvVvvv', 'vvvvVvvvvvvvvvvv', 'vvvvvvvvvvvvvvvv', 'vvvvvvvvvVvvvvVv', 'vvvvvvvvvvvvvvvv', 'vVvvvvvvvvvvvvvv', 'vvvvvvVvvvvvvvvv', 'vvvvvvvvvvvvVvvv']);
const caveLedge = T(['oooooooooooooooo', 'oHHHHHHHHHHHHHHo', 'ovvvvvvvvvvvvvvo', 'oooooooooooooooo', '................', '................', '................', '................', '................', '................', '................', '................', '................', '................', '................', '................']);
const thorns = T(['................', '................', '................', '................', '................', '.......o........', '..o...omo...o...', '.omo..omo..omo..', '.omo.ommmo.omo.o', 'ommmoommmoommmom', 'ommmmmmmmmmmmmmm', 'oVVVVVVVVVVVVVVV', 'oooooooooooooooo', '................', '................', '................']);
export const caveTiles = strip([caveTop, caveRock, caveLedge, thorns, caveFill, null, null, null].map((p) => p && { ...p, draw: (ctx) => { ctx.save(); p.draw(ctx); ctx.restore(); } }), 32, 4);
export const NIGHT_PAL = NIGHT;

// ---------- Falling blocks: one tile per color, 12 px at 2× = 24 px ----------
const cell = (fill, light, dark) => pixels([
  'oooooooooooo', 'oLLLLLLLLLLo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oLffffffffDo', 'oDDDDDDDDDDo', 'oooooooooooo',
], { o: '#1C1B2B', f: fill, L: light, D: dark }, 2);
export const BLOCK_COLORS = [
  ['#4DD0E1', '#B2EBF2', '#00838F'], ['#FFC93C', '#FFE38A', '#C68A00'], ['#8B57D1', '#C6A7F0', '#5B2E9E'],
  ['#4CAF50', '#A5D6A7', '#2E7D32'], ['#E5484D', '#F5A5A8', '#A9302F'], ['#3A72D0', '#A8C3F0', '#1F4A96'], ['#FF8A1F', '#FFC58F', '#B35A00'],
];
export const blockCells = BLOCK_COLORS.map(([f, l, d]) => cell(f, l, d));
export const blockTiles = strip([...blockCells, pixels(['oooooooooooo', 'oAAAAAAAAAAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAaaaaaaaaAo', 'oAAAAAAAAAAo', 'oooooooooooo'], { o: '#1C1B2B', a: '#3A3950', A: '#2A2940' }, 2)], 24, 8);

// ---------- Top-down adventure ----------
const TD = { ...PAL, h: '#FFD2A6', H: '#D9A07A', t: '#2F6FD1', T: '#1F4A96', e: '#3A2A1A' };
export const kidDown = pixels([
  '....oooooo....',
  '...onnnnnno...',
  '..onnnnnnnno..',
  '..onhhhhhhno..',
  '..ohhkhhkhho..',
  '..ohhhhhhhho..',
  '...ohhddhho...',
  '..ottttttttO..',
  '.ohttttttttho.',
  '.ohtTttttTtho.',
  '..otttttttto..',
  '..oTTo..oTTo..',
  '..obbo..obbo..',
  '...oo....oo...',
], TD, 3);
export const kidUp = pixels([
  '....oooooo....',
  '...onnnnnno...',
  '..onnnnnnnno..',
  '..onnnnnnnno..',
  '..onnnnnnnno..',
  '..ohnnnnnnho..',
  '...ohhhhhho...',
  '..ottttttttO..',
  '.ohttttttttho.',
  '.ohttttttttho.',
  '..otttttttto..',
  '..oTTo..oTTo..',
  '..obbo..obbo..',
  '...oo....oo...',
], TD, 3);
export const kidSide = pixels([
  '....oooooo....',
  '...onnnnnno...',
  '..onnnnnnnno..',
  '..onnnhhhhho..',
  '..onnhhhhkho..',
  '..onhhhhhhho..',
  '...ohhhhddo...',
  '...otttttto...',
  '..ottttttho...',
  '..otTttttho...',
  '...ottttto....',
  '...oTo.oTo....',
  '...obo.obo....',
  '....o...o.....',
], TD, 3);
export const slime = pixels([
  '....oooooo....',
  '..oogggggggo..',
  '.oggYgggggggo.',
  '.ogYggggggggo.',
  'oggwkggggwkggo',
  'ogggggggggggGo',
  'oggggggggggGGo',
  '.oGGGGGGGGGGo.',
  '..oooooooooo..',
], PAL, 3);
export const keyArt = pixels(['..ooo.......', '.oyyyo......', 'oyo.oyoooooo', 'oyo.oyyyyyyo', '.oyyyoooyoyo', '..ooo...o.o.'], PAL, 3);
export const door = pixels([
  '.oooooooooo.', 'obbbbbbbbbbo', 'obBbbbbbbBbo', 'obBbbbbbbBbo', 'obBbbbbbbBbo', 'obBbbbbyybbo', 'obBbbbbyybbo', 'obBbbbbbbBbo', 'obBbbbbbbBbo', 'obBbbbbbbBbo', 'obbbbbbbbbbo', 'oooooooooooo',
], PAL, 4);
const grassTD = T(['gggggggggggggggg', 'gggGgggggggggggg', 'gggggggggGgggggg', 'gggggggggggggggg', 'gGgggggggggggggg', 'ggggggGggggggGgg', 'gggggggggggggggg', 'ggggggggggggggggg', 'gggggggggGgggggg', 'gGgggggggggggggg', 'gggggggggggggggg', 'gggggGgggggggGgg', 'gggggggggggggggg', 'ggggggggggggggggg', 'gggGgggggggggggg', 'gggggggggggggggg']);
const hedge = T(['oooooooooooooooo', 'oGGgGGGgGGGgGGGo', 'oGgGGgGGgGGgGgGo', 'ogGGGgGGGgGGGgGo', 'oGGgGGGgGGGgGGGo', 'oGgGGgGGgGGgGgGo', 'ogGGGgGGGgGGGgGo', 'oGGgGGGgGGGgGGGo', 'oGgGGgGGgGGgGgGo', 'ogGGGgGGGgGGGgGo', 'oGGgGGGgGGGgGGGo', 'oGgGGgGGgGGgGgGo', 'ogGGGgGGGgGGGgGo', 'oGGgGGGgGGGgGGGo', 'oGGGGGGGGGGGGGGo', 'oooooooooooooooo']);
const water = T(['ssssssssssssssss', 'sswwssssssssssss', 'ssssssssssswwsss', 'ssssssssssssssss', 'ssssswwsssssssss', 'ssssssssssssssss', 'sswsssssssswssss', 'ssssssssssssssss', 'ssssssssswwsssss', 'ssssssssssssssss', 'swwsssssssssssss', 'ssssssssssssswss', 'ssssssswsssssss', 'ssssssssssssssss', 'sssswssssssswsss', 'ssssssssssssssss']);
const path = T(['YYYYYYYYYYYYYYYY', 'YYYyYYYYYYYYYYYY', 'YYYYYYYYYyYYYYYY', 'YYYYYYYYYYYYYYYY', 'YyYYYYYYYYYYYyYY', 'YYYYYYyYYYYYYYYY', 'YYYYYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY', 'YYYYYYYYYyYYYYYY', 'YyYYYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY', 'YYYYYyYYYYYYYyYY', 'YYYYYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY', 'YYYyYYYYYYYYYYYY', 'YYYYYYYYYYYYYYYY']);
export const topdownTiles = strip([grassTD, hedge, water, path], 32, 4);

// ---------- Word game ----------
export const letterTile = painting(64, 64, (ctx) => {
  ctx.fillStyle = '#FFE38A'; ctx.strokeStyle = '#2E2117'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.roundRect(4, 4, 56, 56, 12); ctx.fill(); ctx.stroke();
  ctx.fillStyle = '#C68A00'; ctx.fillRect(10, 48, 44, 6);
});
export const sunBig = painting(220, 220, (ctx, w, h) => {
  ctx.translate(w / 2, h / 2);
  ctx.strokeStyle = '#FF8A1F'; ctx.lineWidth = 12; ctx.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; ctx.beginPath(); ctx.moveTo(Math.cos(a) * 70, Math.sin(a) * 70); ctx.lineTo(Math.cos(a) * (i % 2 ? 92 : 104), Math.sin(a) * (i % 2 ? 92 : 104)); ctx.stroke(); }
  ctx.fillStyle = '#FFB400'; ctx.beginPath(); ctx.arc(0, 0, 58, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2E2117'; ctx.beginPath(); ctx.arc(-18, -8, 7, 0, Math.PI * 2); ctx.arc(18, -8, 7, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#2E2117'; ctx.lineWidth = 6; ctx.beginPath(); ctx.arc(0, 8, 22, 0.2, Math.PI - 0.2); ctx.stroke();
});
