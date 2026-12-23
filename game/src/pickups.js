// Sea-glass pickups: rows of glowing glass floats across the road. Drive through one to roll an
// item for your race position; it bobs back three seconds later.

import { sampleAt } from './trackGeometry.js';
import { KART } from './config.js';
import { rollItem, grantItem } from './items.js';

export function placePickups(geo) {
  const list = [];
  for (const frac of geo.def.pickups) {
    const s = sampleAt(geo, frac * geo.length);
    const nx = -s.ty, ny = s.tx;
    for (let lane = -2; lane <= 2; lane++) {
      if (lane === 0) continue;
      const off = lane * geo.halfWidth * 0.3;
      list.push({ x: s.x + nx * off, y: s.y + ny * off, respawn: 0, phase: lane });
    }
  }
  return list;
}

export function updatePickups(world, dt) {
  for (const p of world.pickups) {
    if (p.respawn > 0) { p.respawn -= dt; continue; }
    for (const k of world.karts) {
      if (k.item || k.finished) continue;
      if ((k.x - p.x) ** 2 + (k.y - p.y) ** 2 < (KART.radius + 14) ** 2) {
        grantItem(k, rollItem(k.place, world.karts.length, world.rng), world.karts.length);
        p.respawn = 3;
        world.events.push({ kind: 'pickup', x: p.x, y: p.y, kart: k });
        break;
      }
    }
  }
}
