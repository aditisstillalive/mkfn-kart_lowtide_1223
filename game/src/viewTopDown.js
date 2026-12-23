// Fallback view without WebGL: the race from above, sand and sea baked per tide level, with the
// road, item boxes and karts drawn over it.

import { PALETTES } from './config.js';

function bakeGround(world) {
  const { field } = world, pal = PALETTES[world.track.time];
  const c = document.createElement('canvas');
  c.width = field.w; c.height = field.h;
  const g = c.getContext('2d'), img = g.createImageData(field.w, field.h);
  for (let i = 0; i < field.w * field.h; i++) {
    const h = field.height[i], d = world.tide.level - h, t = Math.min(1, d / 0.34);
    const col = d > 0 ? pal.shallow.map((v, k) => v + (pal.deep[k] - v) * t) : h > 1 ? pal.dune : pal.sand;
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
      const { geo, field } = world, zoom = cam.mode === 'tide' ? 1.25 : 1.6;
      ctx.setTransform(zoom, 0, 0, zoom, ctx.canvas.width / 2 - cam.x * zoom, ctx.canvas.height / 2 - cam.y * zoom);
      ctx.drawImage(ground, 0, 0, field.w * field.cell, field.h * field.cell);
      ctx.beginPath();
      for (let i = 0; i <= geo.n; i++) ctx.lineTo(geo.x[i % geo.n], geo.y[i % geo.n]);
      ctx.lineJoin = 'round';
      ctx.lineWidth = geo.halfWidth * 2 + 12; ctx.strokeStyle = '#e0342a'; ctx.stroke();
      ctx.lineWidth = geo.halfWidth * 2 - 4; ctx.strokeStyle = PALETTES[world.track.time].road; ctx.stroke();
      ctx.fillStyle = '#3fe0d8';
      for (const p of world.pickups) if (p.respawn <= 0) ctx.fillRect(p.x - 10, p.y - 10, 20, 20);
      ctx.font = '800 13px system-ui, sans-serif';
      ctx.textAlign = 'center';
      for (const k of world.karts) {
        ctx.save();
        ctx.translate(k.x, k.y); ctx.rotate(k.heading);
        ctx.fillStyle = k.spec.color; ctx.fillRect(-15, -9, 30, 18);
        ctx.restore();
        ctx.fillText(k.isPlayer ? `YOU · P${k.place}` : k.spec.name, k.x, k.y - 22);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      return null;
    },
  };
}
