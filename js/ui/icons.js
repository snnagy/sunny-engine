// Sunny Engine icon set: 24×24, rounded 2.25 strokes, drawn for this project.

// Chunky gear with 8 rounded teeth, generated so it stays perfectly regular.
function gearPath() {
  const teeth = 8, rOut = 10, rIn = 7.6, cx = 12, cy = 12;
  const pts = [];
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const w = (Math.PI * 2) / teeth;
    const at = (ang, r) => [cx + Math.cos(ang) * r, cy + Math.sin(ang) * r];
    pts.push(at(a - w * 0.5, rIn), at(a - w * 0.22, rIn), at(a - w * 0.15, rOut), at(a + w * 0.15, rOut), at(a + w * 0.22, rIn));
  }
  return 'M' + pts.map(([x, y]) => `${x.toFixed(2)} ${y.toFixed(2)}`).join('L') + 'Z';
}

const cloud = '<path d="M7 18.5a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 9.5a4.5 4.5 0 0 1-.5 9z"/>';

const PATHS = {
  play: '<path d="M8 5.6v12.8a1.1 1.1 0 0 0 1.68.93l10.1-6.4a1.1 1.1 0 0 0 0-1.86L9.68 4.67A1.1 1.1 0 0 0 8 5.6z" fill="currentColor"/>',
  stop: '<rect x="6" y="6" width="12" height="12" rx="2.6" fill="currentColor"/>',
  undo: '<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
  redo: '<path d="m15 14 5-5-5-5"/><path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
  settings: `<path d="${gearPath()}"/><circle cx="12" cy="12" r="3"/>`,
  plus: '<path d="M12 5v14M5 12h14"/>',
  trash: '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="m6 7 1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12"/><path d="M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"/>',
  copy: '<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
  pencil: '<path d="M4 20h4L19 9a2.83 2.83 0 0 0-4-4L4 16z"/><path d="m13.5 6.5 4 4"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7.5"/>',
  saved: cloud + '<path d="m9.5 13.5 2 2 3.5-3.5"/>',
  saving: cloud + '<path d="M12 16.5v-5M9.5 14l2.5-2.5 2.5 2.5"/>',
  alert: '<path d="M12 4 2.8 19.5h18.4z"/><path d="M12 10v4.5"/><circle cx="12" cy="17.2" r=".7" fill="currentColor"/>',
  back: '<path d="M15 5 8 12l7 7"/>',
  close: '<path d="M6 6l12 12M18 6 6 18"/>',
  more: '<circle cx="5.5" cy="12" r="1.6" fill="currentColor"/><circle cx="12" cy="12" r="1.6" fill="currentColor"/><circle cx="18.5" cy="12" r="1.6" fill="currentColor"/>',
  restore: '<path d="M4 12a8 8 0 1 0 2.4-5.7"/><path d="M4 4v5h5"/>',
  star: '<path d="m12 3.5 2.6 5.3 5.9.9-4.25 4.1 1 5.8L12 16.9l-5.25 2.7 1-5.8L3.5 9.7l5.9-.9z" fill="currentColor"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  moon: '<path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z"/>',
  auto: '<circle cx="12" cy="12" r="8.5"/><path d="M12 3.5a8.5 8.5 0 0 1 0 17z" fill="currentColor"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z"/>',
  image: '<rect x="3.5" y="4.5" width="17" height="15" rx="3"/><circle cx="9" cy="10" r="1.75"/><path d="m4 18 5-5 4 4 2.5-2.5L20 19"/>',
  fullscreen: '<path d="M4 9V5a1 1 0 0 1 1-1h4M15 4h4a1 1 0 0 1 1 1v4M20 15v4a1 1 0 0 1-1 1h-4M9 20H5a1 1 0 0 1-1-1v-4"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  target: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
  layers: '<path d="m12 3.5 9 4.75-9 4.75-9-4.75z"/><path d="m3 12.25 9 4.75 9-4.75"/><path d="m3 16.25 9 4.75 9-4.75"/>',
  eye: '<path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M2.5 12S6 5.5 12 5.5c2 0 3.7.7 5.1 1.7M21.5 12s-3.5 6.5-9.5 6.5c-2 0-3.7-.7-5.1-1.7"/><path d="M4 20 20 4"/>',
  arrowUp: '<path d="M12 19V5M6 11l6-6 6 6"/>',
  arrowDown: '<path d="M12 5v14M6 13l6 6 6-6"/>',
  costume: '<path d="M9 3.5 4 6 2.5 11l3 1.2V20.5h13V12.2l3-1.2L20 6l-5-2.5c-.4 1.6-1.6 2.5-3 2.5S9.4 5.1 9 3.5z"/>',
  sliders: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2.25"/><circle cx="9" cy="17" r="2.25"/>',
  resize: '<rect x="3.5" y="11" width="9.5" height="9.5" rx="2"/><path d="M13 4h7v7M20 4l-7 7"/>',
  rotate: '<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>',
  flipH: '<path d="M12 3v18" stroke-dasharray="2 3"/><path d="M9 7 3.5 17H9zM15 7l5.5 10H15z"/>',
  flipV: '<path d="M3 12h18" stroke-dasharray="2 3"/><path d="M7 9 17 3.5V9zM7 15l10 5.5V15z"/>',
  toFront: '<rect x="9" y="9" width="11" height="11" rx="2.5" fill="currentColor"/><path d="M15 6V5a1.5 1.5 0 0 0-1.5-1.5h-8A1.5 1.5 0 0 0 4 5v8.5A1.5 1.5 0 0 0 5.5 15H6"/>',
  toBack: '<rect x="4" y="4" width="11" height="11" rx="2.5" fill="currentColor"/><path d="M18 9h.5A1.5 1.5 0 0 1 20 10.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 9 18.5V18"/>',
  bolt: '<path d="M13.5 2.5 5 13.5h6l-1 8 8.5-11h-6z"/>',
  move: '<path d="M12 3v18M3 12h18M12 3 9.5 5.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5"/>',
  loop: '<path d="M17 4.5 20 7.5l-3 3"/><path d="M4 12V11a3.5 3.5 0 0 1 3.5-3.5H20"/><path d="M7 19.5 4 16.5l3-3"/><path d="M20 12v1a3.5 3.5 0 0 1-3.5 3.5H4"/>',
  calc: '<rect x="3.5" y="3.5" width="17" height="17" rx="3.5"/><path d="M7 8.5h4M9 6.5v4M13.5 8.5h4M7 15.5l3.5 0M13.5 14h4M13.5 17h4"/>',
  box: '<path d="M3.5 7.5 12 3.5l8.5 4v9L12 20.5l-8.5-4z"/><path d="M3.5 7.5 12 11.5l8.5-4M12 11.5v9"/>',
  puzzle: '<path d="M4 8.5h4a2 2 0 1 1 4 0h4v4a2 2 0 1 1 0 4v3.5H4v-4a2 2 0 1 0 0-4z"/>',
  hitbox: '<rect x="4" y="4" width="16" height="16" rx="3" stroke-dasharray="3 3"/><circle cx="12" cy="12" r="3" fill="currentColor"/>',
  physNone: '<circle cx="12" cy="12" r="8"/><path d="M6.5 17.5l11-11"/>',
  physStatic: '<rect x="3" y="14" width="18" height="6" rx="1.5"/><path d="M9 14v6M15 14v6M3 17h18"/><path d="M12 4v6M9 7l3 3 3-3" opacity=".45"/>',
  physDynamic: '<circle cx="12" cy="8" r="4.5"/><path d="M3 20.5h18"/><path d="M8 15.5c1 1.2 2.3 1.8 4 1.8s3-.6 4-1.8" opacity=".55"/>',
  physKinematic: '<rect x="5" y="14" width="14" height="5" rx="1.5"/><path d="M2.5 9h6M2.5 9l2.5-2.5M2.5 9 5 11.5M21.5 9h-6M21.5 9 19 6.5M21.5 9 19 11.5"/>',
  camera: '<rect x="2.5" y="6.5" width="13" height="11" rx="2.5"/><path d="m15.5 10.5 6-3.5v10l-6-3.5z"/>',
  square: '<rect x="5" y="5" width="14" height="14" rx="2.5"/>',
  capsule: '<rect x="3" y="7" width="18" height="10" rx="5"/>',
  polygon: '<path d="M5 6.5 12 3l7 5-2 10H8.5L4 13z"/><circle cx="5" cy="6.5" r="1.3" fill="currentColor"/><circle cx="19" cy="8" r="1.3" fill="currentColor"/><circle cx="8.5" cy="18" r="1.3" fill="currentColor"/>',
  circle: '<circle cx="12" cy="12" r="7.5"/>',
  magic: '<path d="m4 20 11-11"/><path d="m13 7 2-2 4 4-2 2z"/><path d="M6 4v3M4.5 5.5h3M18 15v3M16.5 16.5h3M10 2.5v2M9 3.5h2"/>',
  open: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M18 14v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4"/>',
};

export function icon(name, cls = '') {
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.25" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${PATHS[name] || ''}</svg>`;
}

// The Sunny Engine logo: a geometric sun.
export function logo(size = 40) {
  let rays = '';
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const long = i % 2 === 0;
    const r1 = 12.5, r2 = long ? 18.5 : 16;
    const x1 = 20 + Math.cos(a) * r1, y1 = 20 + Math.sin(a) * r1;
    const x2 = 20 + Math.cos(a) * r2, y2 = 20 + Math.sin(a) * r2;
    rays += `<line x1="${x1.toFixed(2)}" y1="${y1.toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}"/>`;
  }
  return `<svg class="logo" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">
    <g stroke="var(--sun-ray)" stroke-width="3.2" stroke-linecap="round">${rays}</g>
    <circle cx="20" cy="20" r="9" fill="var(--sun-core)"/>
  </svg>`;
}
