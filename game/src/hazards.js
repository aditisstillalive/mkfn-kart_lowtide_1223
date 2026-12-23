// Item effects loose in the world: kelp slicks, lobbed anchors (with a landing ring telegraphed
// for their whole flight), and gulls that mark their target with a shrinking shadow before diving.
// Every hit goes through spinOut, so a kart spins exactly once per hit.

import { spinOut } from './kart.js';
import { KART } from './config.js';

export function spawnKelp(world, kart) {
  const back = 34;
  world.hazards.push({
    kind: 'kelp', x: kart.x - Math.cos(kart.heading) * back, y: kart.y - Math.sin(kart.heading) * back,
    r: 24, ttl: 28, arm: 0.35, owner: kart, rot: world.time,
  });
}

export function spawnAnchor(world, kart) {
  const reach = 300;
  const tx = kart.x + Math.cos(kart.heading) * reach + kart.vx * 0.4;
  const ty = kart.y + Math.sin(kart.heading) * reach + kart.vy * 0.4;
  world.hazards.push({ kind: 'anchor', x0: kart.x, y0: kart.y, tx, ty, x: kart.x, y: kart.y, t: 0, flight: 0.9, r: 62, owner: kart, landed: false, ttl: 9 });
}

export function spawnGull(world, kart) {
  // The gull goes for the kart ahead; from the lead it doubles back for the kart in second.
  const target = world.karts.find((k) => k.place === kart.place - 1 && !k.finished)
    || world.karts.find((k) => k.place === kart.place + 1 && !k.finished);
  if (!target) return;
  world.hazards.push({ kind: 'gull', target, owner: kart, t: 0, warn: 1.5, x: target.x, y: target.y, done: false });
}

function touches(h, k, r) {
  const dx = k.x - h.x, dy = k.y - h.y;
  return dx * dx + dy * dy < (r + KART.radius) ** 2;
}

export function updateHazards(world, dt) {
  for (const h of world.hazards) {
    if (h.kind === 'kelp') {
      h.ttl -= dt;
      h.arm -= dt;
      for (const k of world.karts) {
        if ((h.arm <= 0 || k !== h.owner) && touches(h, k, h.r * 0.75) && spinOut(k)) { h.ttl = 0; hitEvent(world, k, h); break; }
      }
    } else if (h.kind === 'anchor') {
      if (!h.landed) {
        h.t += dt;
        const p = Math.min(1, h.t / h.flight);
        h.x = h.x0 + (h.tx - h.x0) * p;
        h.y = h.y0 + (h.ty - h.y0) * p;
        h.z = Math.sin(p * Math.PI) * 120;
        if (p >= 1) {
          h.landed = true;
          h.z = 0;
          world.events.push({ kind: 'splash', x: h.x, y: h.y, r: h.r });
          for (const k of world.karts) if (touches(h, k, h.r) && spinOut(k)) hitEvent(world, k, h);
          h.r = 16;
        }
      } else {
        h.ttl -= dt;
        for (const k of world.karts) if (touches(h, k, h.r) && spinOut(k)) hitEvent(world, k, h);
      }
    } else if (h.kind === 'gull') {
      h.t += dt;
      h.x = h.target.x;
      h.y = h.target.y;
      if (h.t >= h.warn && !h.done) {
        h.done = true;
        if (spinOut(h.target)) hitEvent(world, h.target, h);
        world.events.push({ kind: 'splash', x: h.x, y: h.y, r: 30 });
      }
      if (h.t > h.warn + 0.6) h.ttl = 0;
      else h.ttl = 1;
    }
  }
  world.hazards = world.hazards.filter((h) => h.ttl > 0);
}

function hitEvent(world, kart, hazard) {
  world.events.push({ kind: 'hit', kart, by: hazard.kind, x: kart.x, y: kart.y });
}
