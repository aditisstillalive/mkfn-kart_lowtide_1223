// Kart sprites drawn from shapes: body in the driver's colour, wheels, helmet, number, drift lean,
// boost glow, buoy shield ring, and a name tag so every kart reads at a glance. The player gets a
// pointer marker.

import { KART } from './config.js';
import { tierColor } from './drift.js';

export function drawKart(ctx, k, zoom, time) {
  const L = KART.length, W = KART.width;
  ctx.save();
  ctx.translate(k.x, k.y);

  if (k.boostT > 0 || k.surgeT > 0) {
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, 40);
    g.addColorStop(0, k.surgeT > 0 ? 'rgba(120,240,255,0.55)' : 'rgba(255,190,80,0.5)');
    g.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(0, 0, 40, 0, Math.PI * 2); ctx.fill();
  }
  if (k.surgeT > 0) {
    // The wave the kart rides: a crescent of surf ahead of it.
    ctx.save();
    ctx.rotate(k.heading);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 7;
    ctx.beginPath(); ctx.arc(-6, 0, 34, -1.0, 1.0); ctx.stroke();
    ctx.strokeStyle = 'rgba(54,214,255,0.8)';
    ctx.lineWidth = 12;
    ctx.beginPath(); ctx.arc(-12, 0, 30, -1.1, 1.1); ctx.stroke();
    ctx.restore();
  }

  ctx.rotate(k.heading + (k.drift.active ? k.drift.dir * 0.32 : 0));
  const hop = k.drift.hop > 0 ? 4 : 0;
  // Shadow
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath(); ctx.roundRect(-L / 2 + 3, -W / 2 + 4, L, W, 6); ctx.fill();
  ctx.translate(-hop * 0.3, -hop);
  // Wheels
  ctx.fillStyle = '#1b1b1f';
  for (const [wx, wy] of [[-10, -W / 2 - 2], [-10, W / 2 - 3], [9, -W / 2 - 1], [9, W / 2 - 4]]) ctx.fillRect(wx - 5, wy, 10, 5);
  // Body
  ctx.fillStyle = k.spec.color;
  ctx.beginPath();
  ctx.moveTo(L / 2, -W * 0.32);
  ctx.quadraticCurveTo(L / 2 + 4, 0, L / 2, W * 0.32);
  ctx.lineTo(-L / 2 + 3, W / 2);
  ctx.lineTo(-L / 2, W * 0.3);
  ctx.lineTo(-L / 2, -W * 0.3);
  ctx.lineTo(-L / 2 + 3, -W / 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.55)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  // Spoiler and nose stripe
  ctx.fillStyle = k.spec.trim;
  ctx.fillRect(-L / 2 - 3, -W / 2 + 1, 4, W - 2);
  ctx.fillRect(4, -2, L / 2 - 4, 4);
  // Helmet
  ctx.fillStyle = '#fafafa';
  ctx.beginPath(); ctx.arc(-3, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = k.spec.color;
  ctx.fillRect(-4, -6, 3, 12);
  ctx.fillStyle = '#20232a';
  ctx.beginPath(); ctx.arc(-1, 0, 3, -1.2, 1.2); ctx.fill();
  ctx.restore();

  if (k.shield || k.shieldPop > 0) {
    ctx.save();
    ctx.translate(k.x, k.y);
    ctx.globalAlpha = k.shield ? 0.95 : k.shieldPop / 0.4;
    ctx.strokeStyle = '#ff6a3d';
    ctx.lineWidth = 4;
    ctx.setLineDash([9, 7]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath(); ctx.arc(0, 0, 25 + (k.shield ? 0 : (0.4 - k.shieldPop) * 40), 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

function tagLabel(k) {
  return k.isPlayer ? `YOU · P${k.place}` : `${k.place} ${k.spec.name}`;
}

// Name tags never stack: lowest kart first, each later tag lifts until it overlaps no other,
// with a thin leader back to its kart.
export function drawKartTags(ctx, karts, zoom) {
  ctx.save();
  ctx.font = '800 13px system-ui, sans-serif';
  // Every kart body is an obstacle too, so a tag never hides another kart.
  const placed = karts.map((k) => ({ x0: (k.x - 19) * zoom, x1: (k.x + 19) * zoom, y0: (k.y - 17) * zoom, y1: (k.y + 17) * zoom }));
  const lifts = new Map();
  for (const k of [...karts].sort((a, b) => b.y - a.y)) {
    const w = ctx.measureText(tagLabel(k)).width + 12;
    const X = k.x * zoom, Y = (k.y - 30) * zoom;
    let lift = 0;
    const hit = (r) => placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0);
    let rect;
    do {
      rect = { x0: X - w / 2 - 2, x1: X + w / 2 + 2, y0: Y - 40 - lift, y1: Y - 3 - lift };
      if (!hit(rect)) break;
      lift += 4;
    } while (lift < 240);
    placed.push(rect);
    lifts.set(k, lift);
  }
  ctx.restore();
  for (const k of karts) drawKartTag(ctx, k, zoom, lifts.get(k));
}

export function drawKartTag(ctx, k, zoom, lift = 0) {
  const s = 1 / zoom;
  ctx.save();
  ctx.translate(k.x, k.y - 30);
  ctx.scale(s, s);
  if (lift > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -lift - 5); ctx.stroke();
    ctx.translate(0, -lift);
  }
  ctx.font = '800 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const label = tagLabel(k);
  const w = ctx.measureText(label).width + 12;
  ctx.fillStyle = k.isPlayer ? '#ffffff' : 'rgba(10,20,30,0.72)';
  ctx.beginPath(); ctx.roundRect(-w / 2, -24, w, 19, 6); ctx.fill();
  ctx.fillStyle = k.isPlayer ? '#111' : k.spec.color;
  ctx.fillText(label, 0, -14);
  if (k.isPlayer) {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.moveTo(-6, -5); ctx.lineTo(6, -5); ctx.lineTo(0, 3); ctx.fill();
  }
  if (k.spinT > 0) {
    ctx.fillStyle = '#ffd60a';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.fillText('SPUN!', 0, -36);
  }
  if (k.drift.active && k.drift.tier > 0) {
    ctx.fillStyle = tierColor(k.drift.tier);
    ctx.font = '900 12px system-ui, sans-serif';
    ctx.fillText('◆'.repeat(k.drift.tier), 0, -34);
  }
  ctx.restore();
}
