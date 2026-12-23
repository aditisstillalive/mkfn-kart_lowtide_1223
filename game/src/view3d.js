// Composes a tilted-view frame: the WebGL scene on an offscreen canvas, copied onto the game
// canvas, then the projected signs and kart tags, then the slim 2D HUD on top.

import { createRenderer3d, drawOverlayLabels } from './render3d.js';
import { HEIGHT_SCALE } from './meshes3d.js';
import { drawHud } from './hud.js';

export function renderShot3d(ctx, scene) {
  const { world } = scene;
  const glCanvas = document.createElement('canvas');
  glCanvas.width = ctx.canvas.width;
  glCanvas.height = ctx.canvas.height;
  const r3d = createRenderer3d(glCanvas, world);
  const v = scene.view3d;
  const view = {
    target: [v.x, (v.h ?? 0.5) * HEIGHT_SCALE, v.y],
    yaw: v.yaw ?? 0, pitch: v.pitch ?? 0.72, dist: v.dist ?? 1050, fov: v.fov ?? 0.72,
  };
  const { vp } = r3d.render(view);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(glCanvas, 0, 0);
  drawOverlayLabels(ctx, world, r3d, vp);
  drawHud(ctx, world, true);
}
