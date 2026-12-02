// Sounds with the Web Audio API. Sound files are loaded through `loadBuffer(id)`
// (given by the editor or the exported game), so this file never reads storage itself.

export class AudioPlayer {
  constructor(loadBuffer) {
    this.loadBuffer = loadBuffer;   // (assetId) → Promise<ArrayBuffer | null>
    this.ctx = null;
    this.buffers = new Map();
    this.playing = new Set();
    this.music = null;
    this.volume = 1;
  }

  context() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }

  async buffer(id) {
    if (this.buffers.has(id)) return this.buffers.get(id);
    const ctx = this.context();
    if (!ctx) return null;
    const p = this.loadBuffer(id).then((data) => (data ? ctx.decodeAudioData(data) : null)).catch(() => null);
    this.buffers.set(id, p);
    return p;
  }

  preload(ids) { return Promise.all(ids.map((id) => this.buffer(id))); }

  // Plays a sound; resolves when it has finished.
  async play(id, { loop = false, volume = 1 } = {}) {
    const ctx = this.context();
    const buf = await this.buffer(id);
    if (!ctx || !buf) return;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = loop;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.master);
    const entry = { src, done: null };
    entry.done = new Promise((res) => { src.onended = () => { this.playing.delete(entry); res(); }; });
    this.playing.add(entry);
    src.start();
    return entry;
  }

  async playMusic(id) {
    this.stopMusic();
    this.music = await this.play(id, { loop: true });
  }

  stopMusic() {
    try { this.music?.src.stop(); } catch { /* already stopped */ }
    this.music = null;
  }

  setVolume(v) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.master) this.master.gain.value = this.volume;
  }

  stopAll() {
    for (const e of this.playing) { try { e.src.stop(); } catch { /* already stopped */ } }
    this.playing.clear();
    this.music = null;
  }

  close() {
    this.stopAll();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }
}
