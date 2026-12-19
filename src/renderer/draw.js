function fit(canvas) {
  const r = canvas.getBoundingClientRect(); const d = devicePixelRatio || 1; const w = Math.round(r.width * d); const h = Math.round(r.height * d);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const g = canvas.getContext('2d'); g.setTransform(d, 0, 0, d, 0, 0); g.clearRect(0, 0, r.width, r.height); return [g, r.width, r.height];
}

function lids(g, cx, cy, half, up, down) {
  g.beginPath(); g.moveTo(cx - half, cy); g.quadraticCurveTo(cx, cy - up * 2, cx + half, cy); g.quadraticCurveTo(cx, cy + down * 2, cx - half, cy); g.closePath();
}

// A pair of eyes whose lids follow the measured openness, behind the same fog as the screen.
function drawEye(canvas, open, fog = 0) {
  const [g, W, H] = fit(canvas); const o = Math.max(0.02, Math.min(1.1, open));
  for (const side of [-1, 1]) {
    const cx = W / 2 + side * W * 0.2; const cy = H * 0.54; const half = W * 0.135;
    lids(g, cx, cy, half, 27 * o, 17 * o); g.fillStyle = '#eef3f2'; g.fill();
    g.save(); lids(g, cx, cy, half, 27 * o, 17 * o); g.clip();
    g.fillStyle = '#2f7483'; g.beginPath(); g.arc(cx, cy - 3, 25, 0, 7); g.fill();
    g.fillStyle = '#0f2127'; g.beginPath(); g.arc(cx, cy - 3, 12, 0, 7); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(cx + 8, cy - 11, 4, 0, 7); g.fill(); g.restore();
    g.lineWidth = 4; g.lineCap = 'round'; g.strokeStyle = '#0f2127'; g.beginPath(); g.moveTo(cx - half, cy); g.quadraticCurveTo(cx, cy - 54 * o, cx + half, cy); g.stroke();
  }
  if (fog > 0) { g.fillStyle = `rgba(223,231,232,${0.75 * fog})`; g.fillRect(0, 0, W, H); }
}

// Live view without showing the face: only the points the SDK gives us.
const UPPER = [[33, 160, 159, 158, 133], [362, 385, 386, 387, 263]];
const LOWER = [[33, 144, 145, 153, 133], [362, 380, 374, 373, 263]];
function drawFace(canvas, pts, open) {
  const [g, W, H] = fit(canvas); let a = 1e9, b = -1e9, c = 1e9, d = -1e9;
  for (const p of pts) { a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.y); d = Math.max(d, p.y); }
  const k = (H * 1.45) / (d - c); const X = (p) => W / 2 - (p.x - (a + b) / 2) * k; const Y = (p) => H * 0.5 + (p.y - (c + (d - c) * 0.36)) * k;
  g.fillStyle = '#8fb4bc'; for (const p of pts) g.fillRect(X(p) - 0.9, Y(p) - 0.9, 1.8, 1.8);
  g.lineWidth = 3; g.lineCap = 'round'; g.lineJoin = 'round'; g.strokeStyle = open < 0.68 ? '#ffb066' : '#ffffff';
  for (const line of [...UPPER, ...LOWER]) { g.beginPath(); line.forEach((i, n) => (n ? g.lineTo(X(pts[i]), Y(pts[i])) : g.moveTo(X(pts[i]), Y(pts[i])))); g.stroke(); }
}

function drawGaps(canvas, gaps, line) {
  const [g, W, H] = fit(canvas); if (!gaps.length) return;
  const left = 34; const base = H - 6; const top = Math.max(line * 1.4, ...gaps.map((x) => x.ms)); const y = (ms) => base - (ms / top) * (base - 10);
  const step = (W - left) / gaps.length; const bar = Math.max(1, Math.min(18, step * 0.72));
  g.font = '13px "Avenir Next",sans-serif'; g.fillStyle = '#4b6067'; g.textBaseline = 'middle';
  g.fillText(`${Math.round(top / 1000)} s`, 0, y(top) + 4); g.fillText('0', 0, base - 4);
  gaps.forEach((x, i) => { g.fillStyle = x.ms > line ? '#c8651b' : '#1f4e5a'; g.fillRect(left + i * step, y(x.ms), bar, base - y(x.ms)); });
  g.strokeStyle = '#17282d'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(left, y(line)); g.lineTo(W, y(line)); g.stroke(); g.setLineDash([]);
}

module.exports = { drawEye, drawFace, drawGaps };
