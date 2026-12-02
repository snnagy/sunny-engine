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
