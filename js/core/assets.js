// Image assets: import files into IndexedDB, and load them back as drawable images.
// Metadata ({ id, name, width, height, mime }) lives in project.assets.images;
// the file itself is a Blob in the "assets" store.

import { uid } from './project.js';
import { putAsset, getAsset } from './storage.js';

const MAX_SIDE = 1024;
const images = new Map();   // id → HTMLImageElement (decoded)
const urls = new Map();     // id → object URL
const pending = new Map();  // id → Promise
const alphaCache = new Map();
const listeners = new Set();

// Called whenever an image finishes loading (to redraw).
export function onImageLoad(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function blobToImage(blob) {
  const url = URL.createObjectURL(blob);
  const img = new Image();
  img.src = url;
  return img.decode().then(() => ({ img, url }), (err) => { URL.revokeObjectURL(url); throw err; });
}

export function isImageFile(file) {
  return file && /^image\/(png|jpeg|gif|webp|svg\+xml|bmp)$/.test(file.type);
}

// Store an image file for a project. Big pictures are shrunk so projects stay light.
export async function importImageFile(projectId, file) {
  const { img, url } = await blobToImage(file);
  let w = img.naturalWidth || 256;
  let h = img.naturalHeight || 256;
  let blob = file;
  const keepAsIs = file.type === 'image/svg+xml' || file.type === 'image/gif';
  if (!keepAsIs && Math.max(w, h) > MAX_SIDE) {
    const k = MAX_SIDE / Math.max(w, h);
    w = Math.round(w * k);
    h = Math.round(h * k);
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(img, 0, 0, w, h);
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/png';
    blob = await new Promise((res) => c.toBlob(res, type, 0.9));
  }
  URL.revokeObjectURL(url);
  const id = uid('img');
  await putAsset({ id, projectId, blob, mime: blob.type || file.type });
  const name = (file.name || '').replace(/\.[^.]+$/, '').slice(0, 40);
  return { id, name, width: w, height: h, mime: blob.type || file.type };
}

export function isSoundFile(file) {
  return file && /^audio\//.test(file.type);
}

// Store a sound file; metadata { id, name, duration, mime } goes to project.assets.sounds.
export async function importSoundFile(projectId, file) {
  const url = URL.createObjectURL(file);
  const duration = await new Promise((res) => {
    const a = new Audio();
    a.preload = 'metadata';
    a.onloadedmetadata = () => res(Number.isFinite(a.duration) ? Math.round(a.duration * 100) / 100 : 0);
    a.onerror = () => res(0);
    a.src = url;
  });
  URL.revokeObjectURL(url);
  const id = uid('snd');
  await putAsset({ id, projectId, blob: file, mime: file.type });
  return { id, name: (file.name || '').replace(/\.[^.]+$/, '').slice(0, 40), duration, mime: file.type };
}

// Raw bytes of a stored sound (the game engine decodes them).
export async function loadSoundData(id) {
  const rec = await getAsset(id);
  return rec?.blob ? rec.blob.arrayBuffer() : null;
}

const soundUrls = new Map();
export async function soundUrl(id) {
  if (soundUrls.has(id)) return soundUrls.get(id);
  const rec = await getAsset(id);
  const u = rec?.blob ? URL.createObjectURL(rec.blob) : null;
  soundUrls.set(id, u);
  return u;
}

// Save a picture made in the paint editor. Assets never change once saved: editing a
// costume creates a new asset, so undo simply points back to the old one.
// `source` keeps what is needed to edit it again: { kind: 'vector', layers: [...] } or { kind: 'pixel' }.
export async function saveImageBlob(projectId, blob, { name = '', width, height, source = null }) {
  const id = uid('img');
  await putAsset({ id, projectId, blob, mime: blob.type || 'image/png', source });
  return { id, name, width, height, mime: blob.type || 'image/png', editable: source?.kind ?? null };
}

export async function getImageSource(id) {
  return (await getAsset(id))?.source ?? null;
}

function load(id) {
  if (pending.has(id)) return pending.get(id);
  const p = getAsset(id)
    .then((rec) => (rec ? blobToImage(rec.blob) : null))
    .then((res) => {
      if (!res) return null;
      images.set(id, res.img);
      urls.set(id, res.url);
      listeners.forEach((fn) => fn(id));
      return res.img;
    })
    .catch((err) => { console.warn('image load failed', id, err); return null; });
  pending.set(id, p);
  return p;
}

// Synchronous lookup for drawing: returns null (and starts loading) if not ready yet.
export function getImage(id) {
  if (!id) return null;
  const img = images.get(id);
  if (!img) load(id);
  return img || null;
}

export function getImageUrl(id) {
  if (!id) return null;
  const u = urls.get(id);
  if (!u) load(id);
  return u || null;
}

export function preloadImages(ids) {
  return Promise.all(ids.map(load));
}

// Box around the visible pixels of an image, in image pixels: { x0, y0, x1, y1 } or null.
export function opaqueBounds(id) {
  const img = images.get(id);
  if (!img) return null;
  isOpaqueAt(id, 0, 0); // builds the alpha cache
  const d = alphaCache.get(id);
  if (!d?.px) return null;
  let x0 = d.w, y0 = d.h, x1 = -1, y1 = -1;
  for (let y = 0; y < d.h; y++) {
    for (let x = 0; x < d.w; x++) {
      if (d.px[(y * d.w + x) * 4 + 3] > 16) {
        if (x < x0) x0 = x; if (x > x1) x1 = x;
        if (y < y0) y0 = y; if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  return { x0: x0 / d.k, y0: y0 / d.k, x1: (x1 + 1) / d.k, y1: (y1 + 1) / d.k };
}

// Is the pixel at (x, y) of this image visible? Used so clicks pass through transparent areas.
export function isOpaqueAt(id, x, y) {
  const img = images.get(id);
  if (!img) return true;
  let data = alphaCache.get(id);
  if (!data) {
    const w = img.naturalWidth || 256, h = img.naturalHeight || 256;
    const k = Math.min(1, 256 / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * k));
    c.height = Math.max(1, Math.round(h * k));
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, c.width, c.height);
    try {
      data = { k: c.width / w, w: c.width, h: c.height, px: cx.getImageData(0, 0, c.width, c.height).data };
    } catch {
      data = { k: 1, w: 0, h: 0, px: null };
    }
    alphaCache.set(id, data);
  }
  if (!data.px) return true;
  const px = Math.floor(x * data.k), py = Math.floor(y * data.k);
  if (px < 0 || py < 0 || px >= data.w || py >= data.h) return false;
  return data.px[(py * data.w + px) * 4 + 3] > 16;
}
