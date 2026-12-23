// The tilted race camera: always looking north across the flats from the south, high enough that
// a corner, both its legs and the sandbar between them share the frame. It follows a kart with a
// little lead along its velocity and shakes on a hit. Two named modes, switched in play with C:
// TIDE VIEW (high) and CLOSE (lower and nearer). Screenshots use these same modes.

import { perspective, lookAt, multiply } from './math3d.js';

export const CAMERA_MODES = {
  tide: { label: 'TIDE VIEW', dist: 800, pitch: 0.74, lead: 0.32, ahead: 110 },
  close: { label: 'CLOSE', dist: 560, pitch: 0.64, lead: 0.26, ahead: 50 },
};
const FOV = 0.72;

export function createCamera3d(kart, mode = 'tide') {
  const cam = { mode, x: 0, y: 0, h: 0, dist: CAMERA_MODES[mode].dist, pitch: CAMERA_MODES[mode].pitch, shake: 0, shakeT: 0 };
  if (kart) settleCamera3d(cam, kart);
  return cam;
}

// The point the camera aims at: a little ahead of the kart's nose, plus a lead along its velocity.
function aimAt(kart, m) {
  const h = kart.spinT > 0 ? kart.spinFrom : kart.heading; // a spinning kart doesn't whirl the camera
  return [kart.x + kart.vx * m.lead + Math.cos(h) * m.ahead, kart.y + kart.vy * m.lead + Math.sin(h) * m.ahead];
}

// Where the camera comes to rest behind a kart moving steadily.
export function settleCamera3d(cam, kart, groundH = 0) {
  const m = CAMERA_MODES[cam.mode];
  [cam.x, cam.y] = aimAt(kart, m);
  cam.h = groundH;
  cam.dist = m.dist;
  cam.pitch = m.pitch;
}

export function followCamera3d(cam, kart, dt, groundH = 0) {
  const m = CAMERA_MODES[cam.mode];
  const k = 1 - Math.exp(-dt * 4.5), z = 1 - Math.exp(-dt * 3);
  const [ax, ay] = aimAt(kart, m);
  cam.x += (ax - cam.x) * k;
  cam.y += (ay - cam.y) * k;
  cam.h += (groundH - cam.h) * k;
  cam.dist += (m.dist - cam.dist) * z;
  cam.pitch += (m.pitch - cam.pitch) * z;
  cam.shake = Math.max(0, cam.shake - dt);
  cam.shakeT += dt;
}

export function cycleCameraMode(cam) {
  const names = Object.keys(CAMERA_MODES);
  cam.mode = names[(names.indexOf(cam.mode) + 1) % names.length];
  return CAMERA_MODES[cam.mode].label;
}

export function shakeCamera3d(cam, seconds) {
  cam.shake = Math.max(cam.shake, seconds);
}

// View-projection matrix and eye position for a canvas of w x h.
export function cameraMatrix(cam, w, h) {
  const s = cam.shake > 0 ? cam.shake * 14 : 0;
  const tx = cam.x + Math.sin(cam.shakeT * 61) * s, tz = cam.y + Math.cos(cam.shakeT * 53) * s;
  const target = [tx, cam.h, tz];
  const eye = [tx, cam.h + cam.dist * Math.sin(cam.pitch), tz + cam.dist * Math.cos(cam.pitch)];
  return { vp: multiply(perspective(FOV, w / h, 20, 12000), lookAt(eye, target)), eye };
}
