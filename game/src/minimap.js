// The minimap and the tide forecast: the course outline scaled into a box, each sandbar drawn
// green (open) or red (drowned) for a given water level, and karts as coloured dots.

import { sandbarOpenAt } from './tide.js';

function fit(geo, x, y, w, h, pad) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (let i = 0; i < geo.n; i++) {
    minX = Math.min(minX, geo.x[i]); maxX = Math.max(maxX, geo.x[i]);
    minY = Math.min(minY, geo.y[i]); maxY = Math.max(maxY, geo.y[i]);
  }
  const s = Math.min((w - pad * 2) / (maxX - minX), (h - pad * 2) / (maxY - minY));
  const ox = x + (w - (maxX - minX) * s) / 2 - minX * s, oy = y + (h - (maxY - minY) * s) / 2 - minY * s;
  return { s, map: (px, py) => [ox + px * s, oy + py * s] };
}

export function drawCourseMap(ctx, geo, level, x, y, w, h, opts = {}) {
  const { map, s } = fit(geo, x, y, w, h, opts.pad ?? 10);
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.beginPath();
  for (let i = 0; i < geo.n; i += 3) {
    const [px, py] = map(geo.x[i], geo.y[i]);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(3, geo.halfWidth * 2 * s * 0.55);
  ctx.stroke();
  ctx.strokeStyle = '#3d4a57';
  ctx.lineWidth = Math.max(1.5, geo.halfWidth * 2 * s * 0.3);
  ctx.stroke();
  for (const bar of geo.sandbars) {
    const open = sandbarOpenAt(bar, level);
    ctx.beginPath();
    bar.path.forEach(([bx, by], i) => { const [px, py] = map(bx, by); if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py); });
    ctx.strokeStyle = open ? '#2ee06a' : '#ff3b30';
    ctx.lineWidth = opts.barWidth ?? 4;
    ctx.setLineDash(open ? [] : [4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  const [fx, fy] = map(geo.x[0], geo.y[0]);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 2, fy - 6, 4, 12);
  if (opts.karts) {
    for (const k of [...opts.karts].reverse()) {
      const [px, py] = map(k.x, k.y);
      ctx.fillStyle = k.spec.color;
      ctx.beginPath(); ctx.arc(px, py, k.isPlayer ? 6 : 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = k.isPlayer ? '#fff' : 'rgba(0,0,0,0.6)';
      ctx.lineWidth = k.isPlayer ? 2.5 : 1.2;
      ctx.stroke();
    }
  }
  ctx.restore();
}
