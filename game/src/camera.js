// Chase camera: follows a kart with a lead in its direction of travel, eased, and pulls back a
// touch at speed so the racing line ahead stays in view.

import { VIEW_W, VIEW_H } from './config.js';
import { WORLD_W, WORLD_H } from './tracks.js';

export function createCamera(x, y) {
  return { x, y, zoom: 1.45 };
}

export function followKart(cam, k, dt) {
  const lead = 0.45;
  const tx = k.x + k.vx * lead, ty = k.y + k.vy * lead;
  const e = 1 - Math.exp(-dt * 4);
  cam.x += (tx - cam.x) * e;
  cam.y += (ty - cam.y) * e;
  const wantZoom = 1.5 - Math.min(0.2, k.speed / 3000);
  cam.zoom += (wantZoom - cam.zoom) * e * 0.5;
  clampCamera(cam);
  cam.shake = Math.max(0, (cam.shake || 0) - dt);
}

// A short jolt when the followed kart is hit.
export function shakeCamera(cam, seconds) {
  cam.shake = Math.max(cam.shake || 0, seconds);
}

export function clampCamera(cam) {
  const hw = VIEW_W / 2 / cam.zoom, hh = VIEW_H / 2 / cam.zoom;
  cam.x = Math.max(hw, Math.min(WORLD_W - hw, cam.x));
  cam.y = Math.max(hh, Math.min(WORLD_H - hh, cam.y));
}

export function applyCamera(ctx, cam) {
  const j = cam.shake > 0 ? cam.shake * 30 : 0;
  const jx = j * Math.sin(cam.shake * 97), jy = j * Math.cos(cam.shake * 73);
  ctx.setTransform(cam.zoom, 0, 0, cam.zoom, VIEW_W / 2 - cam.x * cam.zoom + jx, VIEW_H / 2 - cam.y * cam.zoom + jy);
}
