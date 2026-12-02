// Project data model. Plain JSON objects only (no classes) so they can be cloned,
// diffed for undo, stored in IndexedDB and embedded in exported games.

export const FORMAT_VERSION = 1;

export function uid(prefix = 'id') {
  const rnd = (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(16).slice(2) + Date.now().toString(16));
  return `${prefix}_${rnd.replace(/-/g, '').slice(0, 12)}`;
}

export function createLayer(name = 'Layer') {
  return { id: uid('layer'), name, parallax: { x: 1, y: 1 }, visible: true };
}

export function createScene(name, layerName = 'Layer 1', type = 'level') {
  const layer = createLayer(layerName);
  return {
    id: uid('scene'),
    name,
    type, // "level" | "menu" | "ui"
    camera: { follow: null, bounds: null, zoom: 1 },
    layers: [layer],
    tilemaps: [],
    objects: [],
  };
}

export function createHitbox(name = 'body', kind = 'solid') {
  return {
    id: uid('hb'),
    name,
    kind, // "solid" | "trigger" | "hurt" | "attack"
    shape: { type: 'rect', w: 32, h: 32 },
    offset: { x: 0, y: 0 },
    enabled: true,
  };
}

export function createGameObject(name, layerId) {
  return {
    id: uid('obj'),
    name,
    layer: layerId,
    transform: { x: 0, y: 0, z: 0, rotation: 0, scaleX: 1, scaleY: 1 }, // z kept for future 3D
    costumes: [],
    currentCostume: 0,
    animations: [],
    hitboxes: [],
    physics: { type: 'none', gravity: 1, friction: 0.2, bounce: 0, mass: 1 },
    variables: [],
    scripts: [],
    isTemplate: false,
  };
}

export function createProject(name, firstSceneName, layerName) {
  const now = Date.now();
  const scene = createScene(firstSceneName, layerName);
  return {
    id: uid('proj'),
    name,
    version: FORMAT_VERSION,
    createdAt: now,
    updatedAt: now,
    trashedAt: null,
    settings: {
      width: 960,
      height: 540,
      pixelArt: false,
      backgroundColor: '#8ED1FC',
      startScene: scene.id,
      dimension: '2d',
    },
    assets: { images: [], sounds: [], fonts: [] },
    scenes: [scene],
    globals: { variables: [], lists: [] },
  };
}

// Bring an older or partial project up to the current format.
export function migrate(p) {
  p.version ??= FORMAT_VERSION;
  p.trashedAt ??= null;
  p.settings = { width: 960, height: 540, pixelArt: false, backgroundColor: '#8ED1FC', dimension: '2d', ...p.settings };
  p.assets = { images: [], sounds: [], fonts: [], ...p.assets };
  p.globals = { variables: [], lists: [], ...p.globals };
  p.scenes ??= [];
  if (!p.scenes.some((s) => s.id === p.settings.startScene)) p.settings.startScene = p.scenes[0]?.id ?? null;
  return p;
}

// Copy with fresh ids for the project, scenes, layers and objects.
export function duplicateProject(p, newName) {
  const copy = structuredClone(p);
  const now = Date.now();
  copy.id = uid('proj');
  copy.name = newName;
  copy.createdAt = now;
  copy.updatedAt = now;
  copy.trashedAt = null;
  const sceneMap = {};
  for (const s of copy.scenes) {
    const old = s.id;
    s.id = uid('scene');
    sceneMap[old] = s.id;
  }
  copy.settings.startScene = sceneMap[copy.settings.startScene] ?? copy.scenes[0]?.id ?? null;
  return copy;
}

export function createAnimation(name, frames, fps = 8) {
  return { id: uid('anim'), name, frames: [...frames], fps, loop: true };
}

export function duplicateScene(scene, newName) {
  const copy = structuredClone(scene);
  copy.id = uid('scene');
  copy.name = newName;
  const layerMap = {};
  for (const l of copy.layers) { const old = l.id; l.id = uid('layer'); layerMap[old] = l.id; }
  const objMap = {};
  for (const o of copy.objects) { const old = o.id; o.id = uid('obj'); objMap[old] = o.id; o.layer = layerMap[o.layer] ?? o.layer; }
  if (copy.camera.follow) copy.camera.follow = objMap[copy.camera.follow] ?? null;
  return copy;
}

// "My game", "My game 2", "My game 3"…
export function uniqueName(base, taken) {
  const set = new Set(taken);
  if (!set.has(base)) return base;
  let i = 2;
  while (set.has(`${base} ${i}`)) i++;
  return `${base} ${i}`;
}
