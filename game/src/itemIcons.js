// Item icons for the HUD slot, standings and menus, drawn from shapes in each item's colour.

import { ITEMS } from './items.js';

export function drawItemIcon(ctx, id, x, y, s) {
  const item = ITEMS[id];
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI * 2); ctx.fill();
  if (id === 'clam') {
    ctx.fillStyle = item.color;
    ctx.beginPath(); ctx.moveTo(-22, 8); ctx.quadraticCurveTo(0, -38, 22, 8); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#b8862b'; ctx.lineWidth = 2.5;
    for (let i = -2; i <= 2; i++) { ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(i * 8, -14 + Math.abs(i) * 4); ctx.stroke(); }
    ctx.fillStyle = '#ff8a1f';
    ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(0, 26); ctx.lineTo(8, 12); ctx.fill();
  } else if (id === 'kelp') {
    ctx.strokeStyle = item.color; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (const dx of [-12, 0, 12]) {
      ctx.beginPath(); ctx.moveTo(dx, 22); ctx.bezierCurveTo(dx - 12, 6, dx + 12, -6, dx - 2, -24); ctx.stroke();
    }
  } else if (id === 'buoy') {
    ctx.lineWidth = 9;
    for (let i = 0; i < 4; i++) {
      ctx.strokeStyle = i % 2 ? '#ffffff' : item.color;
      ctx.beginPath(); ctx.arc(0, 0, 18, (i * Math.PI) / 2, ((i + 1) * Math.PI) / 2); ctx.stroke();
    }
  } else if (id === 'anchor') {
    drawAnchorIcon(ctx, 0, 2, 1.5);
  } else if (id === 'gull') {
    drawGullIcon(ctx, 0, 2, 1.7);
  } else if (id === 'surge') {
    ctx.fillStyle = item.color;
    ctx.beginPath();
    ctx.moveTo(-26, 18); ctx.quadraticCurveTo(-18, -26, 12, -20); ctx.quadraticCurveTo(26, -16, 22, -2);
    ctx.quadraticCurveTo(8, -12, 2, 0); ctx.quadraticCurveTo(-4, 12, 26, 18); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.stroke();
  }
  ctx.restore();
}

function drawAnchorIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = '#2a3140';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(0, 12); ctx.moveTo(-7, -5); ctx.lineTo(7, -5);
  ctx.moveTo(-11, 5); ctx.quadraticCurveTo(0, 18, 11, 5); ctx.stroke();
  ctx.strokeStyle = ITEMS.anchor.color;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.beginPath(); ctx.arc(0, -14, 3.5, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

function drawGullIcon(ctx, x, y, s) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);
  ctx.strokeStyle = '#1d1d24';
  ctx.lineWidth = 6;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-16, -2); ctx.quadraticCurveTo(-8, -10, 0, 0); ctx.quadraticCurveTo(8, -10, 16, -2); ctx.stroke();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3.5;
  ctx.stroke();
  ctx.fillStyle = '#ffb300';
  ctx.beginPath(); ctx.arc(0, 1, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
