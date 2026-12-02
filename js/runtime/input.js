// Keyboard, mouse / touch and gamepad. A gamepad also presses the arrow keys and
// Space / Enter, so every game made for the keyboard works with a controller too.

const NAMES = { ' ': 'space', Spacebar: 'space', Esc: 'escape' };

// Key names used by blocks: 'arrowleft', 'space', 'a', 'enter'…
export function keyName(e) {
  const k = NAMES[e.key] ?? e.key;
  return k.length === 1 ? k.toLowerCase() : k.toLowerCase();
}

const PREVENT = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'space', 'tab']);

// Standard gamepad buttons → keys.
const PAD_KEYS = { 0: 'space', 1: 'x', 2: 'z', 3: 'c', 9: 'enter', 12: 'arrowup', 13: 'arrowdown', 14: 'arrowleft', 15: 'arrowright' };

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.pressed = new Set();   // went down since the last game step
    this.released = new Set();
    this.padDown = new Set();
    this.mouse = { x: 0, y: 0, down: false, pressed: false, inside: false }; // in game-screen pixels
    this.listeners = [];
    this.onKey = null;          // (name) → called on each key press (for "when key pressed" blocks)
    this.onClick = null;        // (x, y) → called on each click in game-screen pixels
  }

  on(target, type, fn, opts) {
    target.addEventListener(type, fn, opts);
    this.listeners.push([target, type, fn, opts]);
  }

  attach() {
    this.on(window, 'keydown', (e) => {
      if (e.target.closest?.('input, textarea, [contenteditable]')) return;
      const k = keyName(e);
      if (PREVENT.has(k)) e.preventDefault();
      if (e.repeat) return;
      this.press(k);
    });
    this.on(window, 'keyup', (e) => this.release(keyName(e)));
    this.on(window, 'blur', () => { for (const k of [...this.down]) this.release(k); this.mouse.down = false; });

    const pos = (e) => {
      const r = this.canvas.getBoundingClientRect();
      this.mouse.x = ((e.clientX - r.left) / r.width) * this.canvas.width;
      this.mouse.y = ((e.clientY - r.top) / r.height) * this.canvas.height;
    };
    this.on(this.canvas, 'pointerdown', (e) => {
      pos(e);
      try { this.canvas.setPointerCapture?.(e.pointerId); } catch { /* pointer already gone */ }
      this.mouse.down = true;
      this.mouse.pressed = true;
      this.onClick?.(this.mouse.x, this.mouse.y);
      this.canvas.focus?.({ preventScroll: true });
    });
    this.on(this.canvas, 'pointermove', (e) => { pos(e); });
    this.on(this.canvas, 'pointerup', (e) => { pos(e); this.mouse.down = false; });
    this.on(this.canvas, 'pointercancel', () => { this.mouse.down = false; });
    this.on(this.canvas, 'pointerenter', () => { this.mouse.inside = true; });
    this.on(this.canvas, 'pointerleave', () => { this.mouse.inside = false; });
    this.on(this.canvas, 'contextmenu', (e) => e.preventDefault());
  }

  detach() {
    for (const [t, type, fn, opts] of this.listeners) t.removeEventListener(type, fn, opts);
    this.listeners = [];
  }

  press(k) {
    if (this.down.has(k)) return;
    this.down.add(k);
    this.pressed.add(k);
    this.onKey?.(k);
  }

  release(k) {
    if (!this.down.delete(k)) return;
    this.released.add(k);
  }

  // Read gamepads (called once per frame).
  pollGamepads() {
    const pads = navigator.getGamepads ? [...navigator.getGamepads()].filter(Boolean) : [];
    const now = new Set();
    for (const p of pads) {
      p.buttons.forEach((b, i) => { if (b.pressed && PAD_KEYS[i]) now.add(PAD_KEYS[i]); });
      const [ax = 0, ay = 0] = p.axes;
      if (ax < -0.5) now.add('arrowleft');
      if (ax > 0.5) now.add('arrowright');
      if (ay < -0.5) now.add('arrowup');
      if (ay > 0.5) now.add('arrowdown');
    }
    for (const k of now) if (!this.padDown.has(k)) this.press(k);
    for (const k of this.padDown) if (!now.has(k)) this.release(k);
    this.padDown = now;
  }

  isDown(k) { return this.down.has(k) || (k === 'any' && this.down.size > 0); }
  wasPressed(k) { return this.pressed.has(k) || (k === 'any' && this.pressed.size > 0); }

  // After each game step: "pressed" only lasts one step.
  endStep() {
    this.pressed.clear();
    this.released.clear();
    this.mouse.pressed = false;
  }
}
