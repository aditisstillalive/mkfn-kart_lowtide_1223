// Labels over the 3D frame: each sandbar's OPEN/DROWNED board and a tag per kart, lifted clear of
// other tags and karts with a leader line.

import { HUD_PANELS } from './hud.js';
import { projectPoint } from './math3d.js';
import { sandbarOpen } from './tide.js';

function kartScreenSpots(world, frame, w, h) {
  return world.karts.map((k) => {
    const y = frame.standY(k.x, k.y);
    return { k, body: projectPoint(frame.vp, k.x, y + 10, k.y, w, h), top: projectPoint(frame.vp, k.x, y + 42, k.y, w, h) };
  }).filter((s) => s.body && s.top);
}

function barBoardSpot(world, frame, bar, w, h) {
  const mid = bar.path[Math.floor(bar.path.length / 2)];
  return projectPoint(frame.vp, mid[0], frame.standY(mid[0], mid[1] + bar.radius + 40), mid[1] + bar.radius + 40, w, h);
}

export function drawSceneLabels(ctx, world, frame) {
  const W = ctx.canvas.width, H = ctx.canvas.height;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const spots = kartScreenSpots(world, frame, W, H).sort((a, b) => b.body.y - a.body.y);
  // A kart's screen box grows with its projected height (it is 32 units from body to tag anchor).
  const bodies = spots.map(({ k, body, top }) => {
    const r = Math.max(20, (body.y - top.y) * 1.25);
    return { k, x0: body.x - r, x1: body.x + r, y0: top.y, y1: body.y + r * 0.6 };
  });
  const boards = [];
  for (const bar of world.geo.sandbars) {
    const s = barBoardSpot(world, frame, bar, W, H);
    if (!s || s.depth > 2600) continue;
    const open = sandbarOpen(bar, world.tide);
    const label = `${bar.name} · ${open ? 'OPEN' : 'DROWNED'}`;
    const size = Math.max(13, Math.min(22, 15000 / s.depth));
    ctx.font = `900 ${size}px system-ui, sans-serif`;
    const w = ctx.measureText(label).width + size * 1.3;
    if (s.x < -200 || s.x > W + 200) continue;
    s.x = Math.max(w / 2 + 8, Math.min(W - w / 2 - 8, s.x)); // the whole board on screen, off every kart
    const hit = (r) => s.x - w / 2 < r.x1 && s.x + w / 2 > r.x0 && s.y - size < r.y1 && s.y + size > r.y0;
    for (let n = 0; n < 40 && bodies.some(hit); n++) s.y += 6;
    if (Object.values(HUD_PANELS).some((p) => hit({ x0: p.x, x1: p.x + p.w, y0: p.y, y1: p.y + p.h }))) continue;
    ctx.fillStyle = open ? 'rgba(18,118,52,0.92)' : 'rgba(150,22,22,0.92)';
    boards.push({ x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - size * 0.85, y1: s.y + size * 0.85 });
    ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y - size * 0.85, w, size * 1.7, 8); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, s.x, s.y + 1);
  }
  const placed = [...boards];
  ctx.font = '800 14px system-ui, sans-serif';
  for (const { k, top } of spots) {
    if (world.phase === 'countdown' && !k.isPlayer) continue; // on the grid only YOU is tagged
    const name = k.isPlayer ? `YOU · P${k.place}` : `${k.place} ${k.spec.name}`;
    const label = k.spinT > 0 ? `${name} · SPUN!` : name;
    const w = ctx.measureText(label).width + 14;
    const hits = (r) => placed.some((p) => r.x0 < p.x1 && r.x1 > p.x0 && r.y0 < p.y1 && r.y1 > p.y0)
      || bodies.some((b) => b.k !== k && r.x0 < b.x1 && r.x1 > b.x0 && r.y0 < b.y1 && r.y1 > b.y0);
    let lift = 0, rect;
    do {
      rect = { x0: top.x - w / 2, x1: top.x + w / 2, y0: top.y - 24 - lift, y1: top.y - 2 - lift };
      if (!hits(rect)) break;
      lift += 4;
    } while (lift < 220);
    placed.push(rect);
    k.tagRect = rect;
    if (lift > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(top.x, rect.y1); ctx.stroke();
    }
    ctx.fillStyle = k.isPlayer ? '#ffffff' : 'rgba(10,20,30,0.8)';
    ctx.beginPath(); ctx.roundRect(rect.x0, rect.y0, w, 22, 6); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#111' : k.spec.color;
    ctx.fillText(label, top.x, rect.y0 + 11.5);
  }
  ctx.restore();
}
