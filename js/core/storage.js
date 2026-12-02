// IndexedDB storage. Projects are stored as JSON; asset files (images, sounds)
// go to a separate store as Blobs so undo snapshots stay small.

import { migrate } from './project.js';

const DB_NAME = 'sunny-engine';
const DB_VERSION = 1;
let dbPromise = null;

function openDB() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('projects')) db.createObjectStore('projects', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('assets')) {
        const assets = db.createObjectStore('assets', { keyPath: 'id' });
        assets.createIndex('projectId', 'projectId');
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // Ask the browser not to evict our data under storage pressure.
  navigator.storage?.persist?.().catch(() => {});
  return dbPromise;
}

function run(storeName, mode, fn) {
  return openDB().then((db) => new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    let result;
    const req = fn(store);
    if (req) req.onsuccess = () => { result = req.result; };
    tx.oncomplete = () => resolve(result);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export async function listProjects() {
  const all = await run('projects', 'readonly', (s) => s.getAll());
  return (all || []).map(migrate).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getProject(id) {
  const p = await run('projects', 'readonly', (s) => s.get(id));
  return p ? migrate(p) : null;
}

export function saveProject(project, { touch = true } = {}) {
  if (touch) project.updatedAt = Date.now();
  return run('projects', 'readwrite', (s) => s.put(structuredClone(project)));
}

export async function trashProject(id) {
  const p = await getProject(id);
  if (!p) return;
  p.trashedAt = Date.now();
  await saveProject(p, { touch: false });
}

export async function restoreProject(id) {
  const p = await getProject(id);
  if (!p) return;
  p.trashedAt = null;
  await saveProject(p, { touch: false });
}

export async function deleteProjectForever(id) {
  await run('projects', 'readwrite', (s) => s.delete(id));
  await run('assets', 'readwrite', (s) => {
    const req = s.index('projectId').openCursor(IDBKeyRange.only(id));
    req.onsuccess = () => {
      const cur = req.result;
      if (cur) { cur.delete(); cur.continue(); }
    };
  });
}

// Give a duplicated project its own copies of every asset file (new ids), so deleting
// one project never breaks the other. Returns the project with ids replaced.
export async function cloneAssetsFor(project) {
  const all = [...project.assets.images, ...project.assets.sounds, ...project.assets.fonts];
  let json = JSON.stringify(project);
  for (const a of all) {
    const rec = await getAsset(a.id);
    const newId = a.id.replace(/_[^_]+$/, '_') + Math.random().toString(36).slice(2, 14);
    if (rec) await putAsset({ ...rec, id: newId, projectId: project.id });
    json = json.split(`"${a.id}"`).join(`"${newId}"`);
  }
  return migrate(JSON.parse(json));
}

// Asset files: { id, projectId, blob, mime }
export function putAsset(asset) {
  return run('assets', 'readwrite', (s) => s.put(asset));
}

export function getAsset(id) {
  return run('assets', 'readonly', (s) => s.get(id));
}
