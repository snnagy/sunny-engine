// Unlimited undo / redo for a JSON document edited in place.
// Each step stores only the differences (patches) between before and after.

const isObj = (v) => v !== null && typeof v === 'object';

// List of { path, before, after } describing how `a` became `b`.
export function diff(a, b, path = [], out = []) {
  if (a === b) return out;
  const bothArrays = Array.isArray(a) && Array.isArray(b);
  const bothObjects = isObj(a) && isObj(b) && !Array.isArray(a) && !Array.isArray(b);
  if (bothArrays && a.length === b.length) {
    for (let i = 0; i < a.length; i++) diff(a[i], b[i], [...path, i], out);
  } else if (bothObjects) {
    const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
    for (const k of keys) diff(a[k], b[k], [...path, k], out);
  } else if (!(Number.isNaN(a) && Number.isNaN(b))) {
    out.push({ path, before: structuredClone(a), after: structuredClone(b) });
  }
  return out;
}

function setAt(root, path, value) {
  let o = root;
  for (let i = 0; i < path.length - 1; i++) o = o[path[i]];
  const k = path[path.length - 1];
  if (value === undefined) delete o[k];
  else o[k] = structuredClone(value);
}

const MERGE_WINDOW_MS = 1000;

export class History extends EventTarget {
  constructor(doc) {
    super();
    this.doc = doc;
    this.undoStack = [];
    this.redoStack = [];
  }

  get canUndo() { return this.undoStack.length > 0; }
  get canRedo() { return this.redoStack.length > 0; }

  // Run `fn(doc)` as one undoable step. Steps sharing `merge` within a second
  // become one (typing a name letter by letter = a single undo).
  change(label, fn, { merge = null } = {}) {
    const last = this.undoStack[this.undoStack.length - 1];
    const merging = merge && last && last.merge === merge && Date.now() - last.time < MERGE_WINDOW_MS;
    const before = merging ? last.base : structuredClone(this.doc);
    fn(this.doc);
    const patches = diff(before, this.doc);
    if (merging) {
      if (patches.length) Object.assign(last, { patches, time: Date.now() });
      else this.undoStack.pop();
    } else if (patches.length) {
      this.undoStack.push({ label, patches, merge, time: Date.now(), base: merge ? before : null });
      // Only the newest step may merge; free older snapshots.
      if (last) last.base = null;
    } else {
      return false;
    }
    this.redoStack.length = 0;
    this.emit('do', label);
    return true;
  }

  undo() {
    const step = this.undoStack.pop();
    if (!step) return false;
    step.base = null;
    for (let i = step.patches.length - 1; i >= 0; i--) setAt(this.doc, step.patches[i].path, step.patches[i].before);
    this.redoStack.push(step);
    this.emit('undo', step.label);
    return true;
  }

  redo() {
    const step = this.redoStack.pop();
    if (!step) return false;
    for (const p of step.patches) setAt(this.doc, p.path, p.after);
    this.undoStack.push(step);
    this.emit('redo', step.label);
    return true;
  }

  emit(source, label) {
    this.dispatchEvent(new CustomEvent('change', { detail: { source, label } }));
  }
}
