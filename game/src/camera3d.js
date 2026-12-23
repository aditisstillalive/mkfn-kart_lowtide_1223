// The race camera, looking north across the flats: CHASE (low, easing back at sandbars and the
// finish) and TIDE VIEW (high), switched with C; START frames the grid during the countdown.

import { perspective, lookAt, multiply } from './math3d.js';
import { heightAt } from './heightfield.js';

export const CAMERA_MODES = {
  chase: { label: 'CHASE', dist: 330, pitch: 0.58, lead: 0.2, ahead: 40, wideDist: 520, widePitch: 0.7 },
  tide: { label: 'TIDE VIEW', dist: 800, pitch: 0.74, lead: 0.32, ahead: 110 },
  start: { label: 'START', dist: 540, pitch: 0.48 }, // countdown only; C never selects it
};
const PLAY_MODES = ['chase', 'tide'];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// The height the camera aims at over a point: the sand, or the sea where it covers it.
export const groundUnder = (world, p) => Math.max(heightAt(world.field, p.x, p.y), world.tide.level) * 80;

// The countdown camera: behind the grid and off to one side, looking up the road at the karts and
// the lights on the arch. At the go it hands over to the chosen mode and swings round behind.
export function startCamera3d(world, then) {
  const g = world.geo, k = world.player, tx = g.tx[0], ty = g.ty[0];
  const x = (k.x + g.x[0]) / 2, y = (k.y + g.y[0]) / 2;
  return { mode: 'start', then, x, y, h: groundUnder(world, { x, y }), dist: 540, pitch: 0.48, yaw: wrapAngle(Math.atan2(-tx, -ty) + 0.62 * Math.sign(tx || 1)), shake: 0, shakeT: 0 };
}

// How far CHASE pulls back (0..1) near a sandbar, to show both legs it bridges, or at the finish,
// to show the chasers; at a bar it also tilts down onto the crest.
export function cameraPullBack(world, kart) {
  const near = (x, y) => Math.min(1, Math.max(0, 1 - (Math.hypot(kart.x - x, kart.y - y) - 140) / 320));
  let bar = 0, line = 0;
  for (const b of world.geo.sandbars) for (const [x, y] of b.path) bar = Math.max(bar, near(x, y));
  if (kart.finished || kart.total > (world.laps - 1) * world.geo.length) line = near(world.geo.x[0], world.geo.y[0]);
  return { dist: Math.max(bar, line), tilt: bar };
}
const wanted = (m, pull = { dist: 0, tilt: 0 }) => [m.dist + ((m.wideDist ?? m.dist) - m.dist) * pull.dist, m.pitch + ((m.widePitch ?? m.pitch) - m.pitch) * pull.tilt];
const FOV = 0.72;

export function createCamera3d(kart, mode = 'chase') {
  const cam = { mode, x: 0, y: 0, h: 0, dist: CAMERA_MODES[mode].dist, pitch: CAMERA_MODES[mode].pitch, yaw: 0, shake: 0, shakeT: 0 };
  if (kart) settleCamera3d(cam, kart);
  return cam;
}

// The point the camera aims at: a little ahead of the kart's nose, plus a lead along its velocity.
function aimAt(kart, m) {
  const h = kart.spinT > 0 ? kart.spinFrom : kart.heading; // a spinning kart doesn't whirl the camera
  return [kart.x + kart.vx * m.lead + Math.cos(h) * m.ahead, kart.y + kart.vy * m.lead + Math.sin(h) * m.ahead];
}

// Where the camera comes to rest behind a kart moving steadily.
export function settleCamera3d(cam, kart, groundH = 0, pull) {
  const m = CAMERA_MODES[cam.mode];
  [cam.x, cam.y] = aimAt(kart, m);
  cam.h = groundH;
  [cam.dist, cam.pitch] = wanted(m, pull);
}

export function followCamera3d(cam, kart, dt, groundH = 0, pull) {
  if (cam.mode === 'start') return;
  const m = CAMERA_MODES[cam.mode], [dist, pitch] = wanted(m, pull);
  const k = 1 - Math.exp(-dt * 4.5), z = 1 - Math.exp(-dt * 3);
  const [ax, ay] = aimAt(kart, m);
  cam.x += (ax - cam.x) * k;
  cam.y += (ay - cam.y) * k;
  cam.h += (groundH - cam.h) * k;
  cam.dist += (dist - cam.dist) * z;
  cam.pitch += (pitch - cam.pitch) * z;
  cam.yaw -= cam.yaw * z;
  cam.shake = Math.max(0, cam.shake - dt);
  cam.shakeT += dt;
}

export function cycleCameraMode(cam) {
  cam.mode = PLAY_MODES[(PLAY_MODES.indexOf(cam.mode) + 1) % PLAY_MODES.length];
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
  const flat = cam.dist * Math.cos(cam.pitch), yaw = cam.yaw || 0;
  const eye = [tx + Math.sin(yaw) * flat, cam.h + cam.dist * Math.sin(cam.pitch), tz + Math.cos(yaw) * flat];
  return { vp: multiply(perspective(FOV, w / h, 20, 12000), lookAt(eye, target)), eye };
}
