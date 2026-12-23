// World effects: sea-glass pickups, kelp slicks, anchors in flight with their landing ring,
// gull shadows closing on a target (items read before they hit), and all particles.

import { ITEMS } from './items.js';

export function drawPickups(ctx, world) {
  const t = world.time;
  for (const p of world.pickups) {
    if (p.respawn > 0) continue;
    const bob = Math.sin(t * 3 + p.phase) * 2;
    ctx.save();
    ctx.translate(p.x, p.y + bob);
    ctx.rotate(t * 1.4 + p.phase);
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.fillRect(-9, -5, 20, 20);
    const g = ctx.createLinearGradient(-12, -12, 12, 12);
    g.addColorStop(0, '#d8fffb');
    g.addColorStop(0.5, '#38e1d2');
    g.addColorStop(1, '#1a8fb8');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.roundRect(-12, -12, 24, 24, 5); ctx.fill();
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5; ctx.stroke();
    ctx.rotate(-(t * 1.4 + p.phase));
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 16px system-ui, sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('?', 0, 1);
    ctx.restore();
  }
}

export function drawHazards(ctx, world) {
  for (const h of world.hazards) {
    if (h.kind === 'kelp') {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.fillStyle = 'rgba(30,90,40,0.45)';
      ctx.beginPath(); ctx.arc(0, 0, h.r + 4, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#3fbf5a';
      ctx.lineWidth = 5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const a = i * 0.9 + h.rot;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(Math.cos(a + 0.6) * h.r * 0.7, Math.sin(a + 0.6) * h.r * 0.7, Math.cos(a) * h.r, Math.sin(a) * h.r);
        ctx.stroke();
      }
      ctx.restore();
    } else if (h.kind === 'anchor') {
      if (!h.landed) {
        // Telegraph: the landing ring tightens as the anchor falls.
        const p = Math.min(1, h.t / h.flight);
        ctx.save();
        ctx.strokeStyle = '#ff3b30';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.beginPath(); ctx.arc(h.tx, h.ty, h.r * (1.4 - 0.4 * p), 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = `rgba(255,59,48,${0.12 + 0.2 * p})`;
        ctx.beginPath(); ctx.arc(h.tx, h.ty, h.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        ctx.fillStyle = 'rgba(0,0,0,0.3)';
        ctx.beginPath(); ctx.arc(h.x, h.y, 10, 0, Math.PI * 2); ctx.fill();
        drawAnchorIcon(ctx, h.x, h.y - h.z, 1.3);
      } else {
        drawAnchorIcon(ctx, h.x, h.y, 1.1);
      }
    } else if (h.kind === 'gull') {
      const p = Math.min(1, h.t / h.warn);
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.fillStyle = `rgba(20,10,30,${0.15 + 0.35 * p})`;
      ctx.beginPath(); ctx.ellipse(0, 0, 60 - 36 * p, 30 - 16 * p, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.beginPath(); ctx.arc(0, 0, 48 - 22 * p, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
      // The gull itself, circling high then stooping in.
      const a = h.t * 5, rad = 90 * (1 - p);
      drawGullIcon(ctx, Math.cos(a) * rad, Math.sin(a) * rad - 60 * (1 - p), 1.4 + (1 - p));
      ctx.restore();
    }
  }
}

export function drawAnchorIcon(ctx, x, y, s) {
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

export function drawGullIcon(ctx, x, y, s) {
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

export function drawParticles(ctx, world) {
  for (const p of world.particles.list) {
    const f = 1 - p.t / p.life;
    ctx.globalAlpha = Math.max(0, f);
    ctx.fillStyle = p.color;
    if (p.kind === 'ring') {
      ctx.strokeStyle = p.color;
      ctx.lineWidth = 4 * f;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (1.2 - f * 0.6), 0, Math.PI * 2); ctx.stroke();
    } else if (p.kind === 'spark') {
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    } else if (p.kind === 'star') {
      ctx.font = `900 ${12 * f + 6}px system-ui`;
      ctx.fillText('✦', p.x, p.y);
    } else {
      const r = p.size * (p.kind === 'flame' ? f : 1.6 - f * 0.6);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
