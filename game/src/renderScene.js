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
  if (opts.hud !== false) drawHud(ctx, world);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
}
