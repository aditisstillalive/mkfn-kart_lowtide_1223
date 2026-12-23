// One frame of the race, back to front: sand, road and kerbs, the tide's water layer, skid marks,
// sandbar markers, props, pickups, hazards, karts, particles, name tags, then the HUD.

import { VIEW_W, VIEW_H } from './config.js';
import { applyCamera } from './camera.js';
import { bakeWater, drawSkids, drawGroundLayer, drawWaterLayer, drawMarksLayer } from './renderTerrain.js';
import { drawRoad, drawGridBoxes, drawSandbarMarkers, drawProps } from './renderTrack.js';
import { drawPickups, drawHazards, drawParticles } from './renderEffects.js';
import { drawKart, drawKartTag } from './renderKarts.js';
import { drawHud } from './hud.js';
import { gridSlot } from './race.js';

// Boost that reads: streaks rush past the screen edges while the player boosts or surges.
function drawSpeedStreaks(ctx, world) {
  const p = world.player;
  const strength = Math.max(Math.min(1, p.boostT * 2), p.surgeT > 0 ? 1 : 0);
  if (strength <= 0) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const a = Math.atan2(p.vy, p.vx);
  const cx = VIEW_W / 2, cy = VIEW_H / 2;
  ctx.strokeStyle = p.surgeT > 0 ? 'rgba(160,245,255,0.55)' : 'rgba(255,236,190,0.5)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 26; i++) {
    const ang = i * 2.4 + world.time * 0.7;
    const r0 = 380 + ((i * 53 + world.time * 900) % 260);
    const x = cx + Math.cos(ang) * r0 * 1.4, y = cy + Math.sin(ang) * r0;
    const len = 40 + 60 * strength;
    ctx.globalAlpha = strength * 0.8;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - Math.cos(a) * len, y - Math.sin(a) * len);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

export function renderRace(ctx, world, layers, cam, opts = {}) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b4f75';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  bakeWater(layers, world);
  drawSkids(layers, world);
  applyCamera(ctx, cam);
  drawGroundLayer(ctx, layers);
  drawRoad(ctx, world, layers.pal);
  drawGridBoxes(ctx, world, gridSlot);
  drawWaterLayer(ctx, layers, world);
  drawMarksLayer(ctx, layers);
  drawSandbarMarkers(ctx, world, cam.zoom);
  drawProps(ctx, world);
  drawPickups(ctx, world);
  drawHazards(ctx, world);
  const order = [...world.karts].sort((a, b) => a.y - b.y);
  for (const k of order) drawKart(ctx, k, cam.zoom, world.time);
  drawParticles(ctx, world);
  for (const k of order) drawKartTag(ctx, k, cam.zoom);
  drawSpeedStreaks(ctx, world);
  if (opts.hud !== false) drawHud(ctx, world);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
