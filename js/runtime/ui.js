// Drawing of interface elements (text, bar, button, panel) and of the game's own
// dialog box. Interface objects are fixed to the screen: x, y are screen pixels.

const FONT = "'Nunito Variable', Nunito, system-ui, sans-serif";

// "Score: {score}" → "Score: 12". `getVar(name)` gives a variable's value.
export function formatText(text, getVar) {
  if (!getVar) return String(text ?? '');
  return String(text ?? '').replace(/\{([^{}]+)\}/g, (m, name) => {
    const v = getVar(name.trim());
    return v === undefined ? m : String(typeof v === 'number' ? Math.round(v * 100) / 100 : v);
  });
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, Math.max(0, Math.min(r || 0, w / 2, h / 2)));
}

function wrapLines(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) { out.push(line); line = word; } else line = test;
    }
    out.push(line);
  }
  return out;
}

function drawText(ctx, text, x, y, w, h, u, align = u.align || 'center') {
  ctx.font = `800 ${u.fontSize || 24}px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.textAlign = align;
  const lines = wrapLines(ctx, text, w - 16);
  const lh = (u.fontSize || 24) * 1.2;
  const tx = align === 'left' ? x + 8 : align === 'right' ? x + w - 8 : x + w / 2;
  let ty = y + h / 2 - ((lines.length - 1) * lh) / 2;
  for (const line of lines) {
    if (u.outline) { ctx.lineJoin = 'round'; ctx.lineWidth = Math.max(2, (u.fontSize || 24) / 6); ctx.strokeStyle = u.outline; ctx.strokeText(line, tx, ty); }
    ctx.fillStyle = u.color || '#fff';
    ctx.fillText(line, tx, ty);
    ty += lh;
  }
}

// Draw one interface object centered on its transform (like sprites), size ui.w × ui.h.
export function drawUiObject(ctx, obj, getVarFor) {
  const getVar = getVarFor ? (name) => getVarFor(name, obj) : null;
  const u = obj.ui;
  const t = obj.transform;
  const w = u.w, h = u.h;
  ctx.save();
  if (obj.opacity != null && obj.opacity < 1) ctx.globalAlpha *= obj.opacity;
  ctx.translate(t.x, t.y);
  if (t.rotation) ctx.rotate((t.rotation * Math.PI) / 180);
  ctx.scale(Math.abs(t.scaleX), Math.abs(t.scaleY));
  const x = -w / 2, y = -h / 2;
  if (u.kind === 'bar') {
    const max = Math.max(0.0001, Number(u.max) || 1);
    const raw = u.bindVar && getVar ? getVar(u.bindVar) : u.value;
    const k = Math.max(0, Math.min(1, (Number(raw) || 0) / max));
    roundRect(ctx, x, y, w, h, u.radius);
    ctx.fillStyle = u.bg || '#000';
    ctx.fill();
    if (k > 0) {
      const pad = Math.min(4, h / 6);
      roundRect(ctx, x + pad, y + pad, (w - pad * 2) * k, h - pad * 2, (u.radius || 0) - pad);
      ctx.fillStyle = u.color || '#3F9B44';
      ctx.fill();
    }
  } else {
    if (u.bg) {
      ctx.save();
      if (u.opacity != null) ctx.globalAlpha *= u.opacity;
      roundRect(ctx, x, y, w, h, u.radius);
      ctx.fillStyle = u.bg;
      ctx.fill();
      ctx.restore();
      if (u.kind === 'button') { ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,0,0,.18)'; roundRect(ctx, x + 2, y + 2, w - 4, h - 4, u.radius); ctx.stroke(); }
    }
    const text = formatText(u.text, getVar);
    if (text) drawText(ctx, text, x, y, w, h, u, u.kind === 'text' ? u.align : 'center');
  }
  ctx.restore();
}

// The dialog box shown by the "dialog" block, at the bottom of the screen.
export function drawDialog(ctx, width, height, dialog, time) {
  const w = Math.min(width - 40, 760), h = Math.max(110, height * 0.22);
  const x = (width - w) / 2, y = height - h - 20;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  roundRect(ctx, x, y, w, h, 22);
  ctx.fillStyle = 'rgba(255,255,255,.95)';
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = '#FFB400';
  ctx.stroke();
  // typewriter effect
  const shown = dialog.text.slice(0, Math.floor((time - dialog.start) * 45));
  drawText(ctx, shown, x + 10, y, w - 20, h - 14, { fontSize: 24, color: '#2E2117' }, 'left');
  // "next" arrow
  if (shown.length >= dialog.text.length) {
    const bob = Math.sin(time * 6) * 3;
    ctx.beginPath();
    ctx.moveTo(x + w - 34, y + h - 26 + bob);
    ctx.lineTo(x + w - 18, y + h - 26 + bob);
    ctx.lineTo(x + w - 26, y + h - 16 + bob);
    ctx.closePath();
    ctx.fillStyle = '#FF7A1A';
    ctx.fill();
  }
  ctx.restore();
}
