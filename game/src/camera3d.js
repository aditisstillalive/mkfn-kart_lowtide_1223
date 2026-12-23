// The race camera: CHASE, CLOSE and TIDE VIEW look north, LOOK BACK faces the kart (C); START, FINISH.

import { perspective, lookAt, multiply } from './math3d.js';
import { heightAt } from './heightfield.js';

export const CAMERA_MODES = {
  chase: { label: 'CHASE', dist: 330, pitch: 0.58, lead: 0.2, ahead: 40, wideDist: 520, widePitch: 0.7 },
  close: { label: 'CLOSE', dist: 300, pitch: 0.56, lead: 0.04, ahead: 10 },
  back: { label: 'LOOK BACK', dist: 400, pitch: 0.34, lead: 0, ahead: -70, turn: 0.4 }, // ahead of the kart, facing it
  tide: { label: 'TIDE VIEW', dist: 800, pitch: 0.74, lead: 0.32, ahead: 110 },
  start: { label: 'START', dist: 520, pitch: 0.34 }, // countdown only; C never selects it
  finish: { label: 'FINISH', dist: 420, pitch: 0.2, lead: 0, ahead: -90, turn: 0.5 }, // after the line, looking back
};
const PLAY_MODES = ['chase', 'close', 'back', 'tide'];
const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const groundUnder = (world, p) => Math.max(heightAt(world.field, p.x, p.y), world.tide.level) * 80;

// The countdown camera, off to one side of the grid; at the go it swings into the chosen mode.
export function startCamera3d(world, then) {
  const g = world.geo, k = world.player, tx = g.tx[0], ty = g.ty[0];
  const x = (k.x + g.x[0]) / 2, y = (k.y + g.y[0]) / 2;
  return { mode: 'start', then, x, y, h: groundUnder(world, { x, y }), dist: 520, pitch: 0.34, yaw: wrapAngle(Math.atan2(-tx, -ty) + 1.05 * Math.sign(tx || 1)), shake: 0, shakeT: 0 };
}

// How far CHASE pulls back (0..1) near a sandbar or the finish; at a bar it also tilts down.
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

const facing = (kart) => (kart.spinT > 0 ? kart.spinFrom : kart.heading); // a spin doesn't whirl the camera
function aimAt(kart, m) {
  const h = facing(kart);
  return [kart.x + kart.vx * m.lead + Math.cos(h) * m.ahead, kart.y + kart.vy * m.lead + Math.sin(h) * m.ahead];
}
const yawFor = (kart, m, e = facing(kart) + m.turn) => (m.turn == null ? 0 : Math.atan2(Math.cos(e), Math.sin(e)));

export function settleCamera3d(cam, kart, groundH = 0, pull) {
  const m = CAMERA_MODES[cam.mode];
  [cam.x, cam.y] = aimAt(kart, m);
  cam.h = groundH;
  cam.yaw = yawFor(kart, m);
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
  cam.yaw += wrapAngle(yawFor(kart, m) - cam.yaw) * z;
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

export function cameraMatrix(cam, w, h) {
  const s = cam.shake > 0 ? cam.shake * 14 : 0;
  const tx = cam.x + Math.sin(cam.shakeT * 61) * s, tz = cam.y + Math.cos(cam.shakeT * 53) * s;
  const target = [tx, cam.h, tz];
  const flat = cam.dist * Math.cos(cam.pitch), yaw = cam.yaw || 0;
  const eye = [tx + Math.sin(yaw) * flat, cam.h + cam.dist * Math.sin(cam.pitch), tz + Math.cos(yaw) * flat];
  return { vp: multiply(perspective(FOV, w / h, 20, 12000), lookAt(eye, target)), eye };
}
