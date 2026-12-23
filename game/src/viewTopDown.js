// The fallback view for browsers without WebGL: a plain top-down map of the same race. Sand and
// sea are baked into one image per tide level (one pixel per heightfield cell, re-baked as the
// water moves); the road, item boxes, hazards and karts are drawn over it, centred where the
// tilted camera would look.

import { PALETTES } from './palettes.js';
import { sandbarOpen } from './tide.js';

function bakeGround(world) {
  const { field, tide } = world, pal = PALETTES[world.track.time];
  const c = document.createElement('canvas');
  c.width = field.w; c.height = field.h;
  const g = c.getContext('2d'), img = g.createImageData(field.w, field.h);
  const drowned = world.geo.sandbars.map((b) => !sandbarOpen(b, tide));
  for (let i = 0; i < field.w * field.h; i++) {
    const h = field.height[i];
    let d = tide.level - h;
    if (d > 0 && field.bar[i] && drowned[field.bar[i] - 1]) d += 0.2;
    let col;
    if (d > 0) {
      const t = Math.min(1, d / 0.34);
      col = pal.shallow.map((v, k) => v + (pal.deep[k] - v) * t);
      if (d < 0.02) col = [240, 252, 250];
    } else col = h > 1 ? pal.dune : pal.sand.map((v) => v * (0.85 + Math.min(0.15, h * 0.2)));
    img.data.set([col[0], col[1], col[2], 255], i * 4);
  }
  g.putImageData(img, 0, 0);
  return c;
}

export function createTopDownView(ctx) {
  let ground = null, bakedFor = null, bakedLevel = -1;
  return {
    kind: 'topdown',
    draw(world, cam) {
      if (bakedFor !== world || Math.abs(world.tide.level - bakedLevel) > 0.004) {
        ground = bakeGround(world); bakedFor = world; bakedLevel = world.tide.level;
      }
      const W = ctx.canvas.width, H = ctx.canvas.height, zoom = cam.mode === 'close' ? 1.6 : 1.25;
      const shake = cam.shake > 0 ? cam.shake * 20 : 0;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = `rgb(${PALETTES[world.track.time].deep.join(',')})`;
      ctx.fillRect(0, 0, W, H);
      ctx.setTransform(zoom, 0, 0, zoom, W / 2 - cam.x * zoom + Math.sin(cam.shakeT * 60) * shake, H / 2 - cam.y * zoom);
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(ground, 0, 0, world.field.w * world.field.cell, world.field.h * world.field.cell);
      const geo = world.geo;
      const loop = (width, style, dash = []) => {
        ctx.beginPath();
        for (let i = 0; i <= geo.n; i++) ctx.lineTo(geo.x[i % geo.n], geo.y[i % geo.n]);
        ctx.lineWidth = width; ctx.strokeStyle = style; ctx.setLineDash(dash); ctx.lineJoin = 'round'; ctx.stroke();
      };
      loop(geo.halfWidth * 2 + 12, '#e8e4da');
      loop(geo.halfWidth * 2 + 12, '#e0342a', [24, 24]);
      loop(geo.halfWidth * 2 - 4, PALETTES[world.track.time].road);
      ctx.setLineDash([]);
      for (const p of world.pickups) {
        if (p.respawn > 0) continue;
        ctx.fillStyle = '#3fe0d8'; ctx.fillRect(p.x - 10, p.y - 10, 20, 20);
        ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.strokeRect(p.x - 10, p.y - 10, 20, 20);
      }
      for (const h of world.hazards) {
        ctx.beginPath(); ctx.arc(h.tx ?? h.x, h.ty ?? h.y, h.r || 40, 0, Math.PI * 2);
        ctx.strokeStyle = '#ff3b30'; ctx.lineWidth = 4; ctx.stroke();
      }
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const k of world.karts) {
        ctx.save();
        ctx.translate(k.x, k.y);
        ctx.rotate(k.heading);
        ctx.fillStyle = k.spec.color; ctx.fillRect(-15, -9, 30, 18);
        ctx.restore();
        ctx.fillStyle = k.isPlayer ? '#fff' : k.spec.color;
        ctx.fillText(k.isPlayer ? `YOU · P${k.place}` : `${k.place} ${k.spec.name}`, k.x, k.y - 22);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return null;
    },
  };
}
