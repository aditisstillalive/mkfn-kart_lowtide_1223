// Kart physics: throttle and steering split into forward and sideways velocity, surface grip and
// drag from the tide, drift and boost, kart-to-kart bumps, and a spin-out that happens exactly once
// per hit (a spinning or just-recovered kart cannot be spun again).

import { KART, SPIN, SURFACES } from './config.js';
import { createDriftState, updateDrift, driftTurnRate, cancelDrift } from './drift.js';
import { surfaceKindAt } from './surface.js';
import { WORLD_W, WORLD_H } from './tracks.js';

export function createKart(spec, index, x, y, heading) {
  return {
    spec, index, x, y, heading, vx: 0, vy: 0, speed: 0,
    drift: createDriftState(),
    boostT: 0, boostTier: 0, spinT: 0, spinFrom: 0, immuneT: 0, surgeT: 0,
    shield: false, item: null, itemCount: 0, rouletteT: 0,
    surface: 'road',
    total: 0, sampleIdx: 0, lap: 0, finished: false, finishTime: 0, lapTimes: [], lapStart: 0,
    place: index + 1, hits: 0, shortcuts: 0, onBar: -1,
    isPlayer: false, ai: null, slip: 0,
  };
}

// A boost never shortens or downgrades one already running.
export function giveBoost(kart, seconds, tier = 0) {
  kart.boostTier = kart.boostT > 0 ? Math.max(kart.boostTier, tier) : tier;
  kart.boostT = Math.max(kart.boostT, seconds);
}

// A hit spins the kart once. Returns true if it took effect.
export function spinOut(kart) {
  if (kart.spinT > 0 || kart.immuneT > 0 || kart.surgeT > 0 || kart.finished) return false;
  if (kart.shield) {
    kart.shield = false;
    kart.immuneT = 0.6;
    return false;
  }
  kart.spinT = SPIN.duration;
  kart.spinFrom = kart.heading;
  kart.vx *= SPIN.speedKeep;
  kart.vy *= SPIN.speedKeep;
  kart.boostT = 0;
  kart.hits++;
  cancelDrift(kart.drift);
  return true;
}

export function stepKart(kart, intent, world, dt) {
  const kind = surfaceKindAt(world, kart.x, kart.y);
  const surf = SURFACES[kind];
  kart.surface = kind;

  const cos = Math.cos(kart.heading), sin = Math.sin(kart.heading);
  let vf = kart.vx * cos + kart.vy * sin;
  let vl = -kart.vx * sin + kart.vy * cos;

  kart.immuneT = Math.max(0, kart.immuneT - dt);
  if (kart.spinT > 0) {
    kart.spinT -= dt;
    const p = 1 - Math.max(0, kart.spinT) / SPIN.duration;
    kart.heading = kart.spinFrom + Math.PI * 2 * (1 - (1 - p) * (1 - p));
    if (kart.spinT <= 0) { kart.heading = kart.spinFrom; kart.immuneT = SPIN.immuneAfter; }
    vf *= Math.exp(-2.5 * dt);
    vl *= Math.exp(-4 * dt);
  } else {
    const boosting = kart.boostT > 0 || kart.surgeT > 0;
    // A boost lifts you over soft sand and shallows, but deep water still holds you back.
    const surfSpeed = boosting && kart.surface !== 'deep' ? Math.max(surf.speed, 0.92) : surf.speed;
    const maxV = KART.maxSpeed * (kart.ai ? kart.ai.skill : 1) * surfSpeed * (boosting ? (kart.surgeT > 0 ? 1.55 : KART.boostMul) : 1);
    if (intent.throttle && vf < maxV) vf += (KART.accel * surf.accel + (boosting ? KART.boostAccel : 0)) * dt;
    if (intent.brake) vf -= (vf > 0 ? KART.brake : KART.accel * 0.6) * dt;
    if (vf < -KART.reverseMax) vf = -KART.reverseMax;
    if (vf > maxV) vf -= (vf - maxV) * 2.2 * dt;
    vf *= Math.exp(-(KART.rollingDrag + surf.drag) * dt * (intent.throttle ? 0.3 : 1));

    const earned = updateDrift(kart.drift, intent, vf, surf.driftCharge || 1, dt);
    if (earned > 0) giveBoost(kart, earned, kart.drift.cashedTier);

    const speedFactor = Math.min(1, Math.abs(vf) / 160) * Math.sign(vf || 1);
    let turn;
    if (kart.drift.active) turn = driftTurnRate(kart.drift, intent.steer) * Math.min(1, Math.abs(vf) / 200);
    else turn = KART.turnRate * intent.steer * speedFactor * (1 - Math.min(0.35, Math.abs(vf) / KART.maxSpeed * 0.3));
    kart.heading += turn * dt;

    const grip = KART.lateralGrip * surf.grip * (kart.drift.active ? 0.24 : 1);
    vl *= Math.exp(-grip * dt);
  }

  kart.boostT = Math.max(0, kart.boostT - dt);
  kart.surgeT = Math.max(0, kart.surgeT - dt);

  // Tyres bite: velocity follows the new heading, fully on grip, only partly mid-drift or mid-spin
  // (the rest carries on in the old direction, which is the slide you see).
  const c2 = Math.cos(kart.heading), s2 = Math.sin(kart.heading);
  const oldVx = vf * cos - vl * sin, oldVy = vf * sin + vl * cos;
  const newVx = vf * c2 - vl * s2, newVy = vf * s2 + vl * c2;
  const bite = kart.spinT > 0 ? 0 : kart.drift.active ? 0.3 : 1;
  kart.vx = oldVx + (newVx - oldVx) * bite;
  kart.vy = oldVy + (newVy - oldVy) * bite;

  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;
  if (kart.x < 20) { kart.x = 20; kart.vx = Math.abs(kart.vx) * 0.3; }
  if (kart.y < 20) { kart.y = 20; kart.vy = Math.abs(kart.vy) * 0.3; }
  if (kart.x > WORLD_W - 20) { kart.x = WORLD_W - 20; kart.vx = -Math.abs(kart.vx) * 0.3; }
  if (kart.y > WORLD_H - 20) { kart.y = WORLD_H - 20; kart.vy = -Math.abs(kart.vy) * 0.3; }

  kart.speed = Math.hypot(kart.vx, kart.vy);
  kart.slip = Math.abs(-kart.vx * s2 + kart.vy * c2);
}

export function resolveKartBumps(karts) {
  const r = KART.radius * 2;
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i], b = karts[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d2 = dx * dx + dy * dy;
      if (d2 >= r * r || d2 === 0) continue;
      const d = Math.sqrt(d2), nx = dx / d, ny = dy / d, push = (r - d) / 2;
      a.x -= nx * push; a.y -= ny * push; b.x += nx * push; b.y += ny * push;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const imp = rel * 0.6;
        a.vx += nx * imp; a.vy += ny * imp; b.vx -= nx * imp; b.vy -= ny * imp;
      }
      // A surging kart bowls others over.
      if (a.surgeT > 0) spinOut(b);
      if (b.surgeT > 0) spinOut(a);
    }
  }
}
