// Particles and skid marks: drift sparks coloured by charge tier, boost flames, water spray in the
// shallows, sand dust off-road, splash rings, hit stars and pickup glints. Pure visuals.

import { tierColor } from './drift.js';
import { ITEMS } from './items.js';

const MAX = 1400;

export function createParticles() {
  return { list: [] };
}

function add(ps, p) {
  if (ps.list.length >= MAX) ps.list.shift();
  ps.list.push(p);
}

function rearWheels(k) {
  const c = Math.cos(k.heading), s = Math.sin(k.heading);
  const bx = k.x - c * 11, by = k.y - s * 11;
  return [[bx - s * 8, by + c * 8], [bx + s * 8, by - c * 8]];
}

export function emitKartParticles(world, k, dt) {
  const ps = world.particles, rng = world.rng;
  const wheels = rearWheels(k);
  if (k.drift.active) {
    const tier = k.drift.tier;
    const n = tier > 0 ? 3 : 1;
    for (const [wx, wy] of wheels) {
      for (let i = 0; i < n; i++) {
        if (rng.next() > dt * 70) continue;
        add(ps, {
          kind: 'spark', x: wx, y: wy, vx: -k.vx * 0.15 + rng.range(-90, 90), vy: -k.vy * 0.15 + rng.range(-90, 90),
          life: 0.28 + tier * 0.08, t: 0, color: tierColor(tier), size: 2 + tier,
        });
      }
    }
  }
  // Trails: skid marks while drifting, and a wake whenever the kart ploughs through water.
  const wet = k.surface === 'shallow' || k.surface === 'deep';
  if (k.prevWheels && (k.drift.active || (wet && k.speed > 50))) {
    for (let w = 0; w < 2; w++) world.skids.push([k.prevWheels[w][0], k.prevWheels[w][1], wheels[w][0], wheels[w][1], wet ? 0 : 1, world.time]);
  }
  k.prevWheels = wheels;
  if (k.boostT > 0 || k.surgeT > 0) {
    if (rng.next() < dt * 90) {
      const c = Math.cos(k.heading), s = Math.sin(k.heading);
      add(ps, {
        kind: 'flame', x: k.x - c * 17 + rng.range(-3, 3), y: k.y - s * 17 + rng.range(-3, 3),
        vx: -c * 160 + k.vx * 0.5, vy: -s * 160 + k.vy * 0.5, life: 0.3, t: 0,
        color: k.surgeT > 0 ? '#7ff0ff' : k.boostTier >= 3 ? '#ff6ad0' : '#ffb13b', size: 6,
      });
    }
  }
  const sprayKind = k.surface === 'shallow' || k.surface === 'deep';
  const dusty = k.surface === 'soft' || k.surface === 'wet' || k.surface === 'dune';
  if ((sprayKind || dusty) && k.speed > 80 && rng.next() < dt * (sprayKind ? 80 : 40)) {
    const [wx, wy] = wheels[rng.next() < 0.5 ? 0 : 1];
    add(ps, {
      kind: sprayKind ? 'spray' : 'dust', x: wx, y: wy,
      vx: -k.vx * 0.2 + rng.range(-70, 70), vy: -k.vy * 0.2 + rng.range(-70, 70), life: sprayKind ? 0.55 : 0.7, t: 0,
      color: sprayKind ? '#e9fdff' : '#d9c08a', size: sprayKind ? 5 : 6,
    });
  }
  if (k.spinT > 0 && rng.next() < dt * 30) {
    add(ps, { kind: 'star', x: k.x + rng.range(-14, 14), y: k.y + rng.range(-14, 14), vx: rng.range(-30, 30), vy: -60, life: 0.6, t: 0, color: '#fff3a0', size: 4 });
  }
}

export function emitEventParticles(world, e) {
  const ps = world.particles, rng = world.rng;
  if (e.kind === 'splash') {
    add(ps, { kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.7, t: 0, color: '#ffffff', size: e.r });
    for (let i = 0; i < 18; i++) {
      const a = rng.range(0, Math.PI * 2), v = rng.range(60, 220);
      add(ps, { kind: 'spray', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.6, t: 0, color: '#e9fdff', size: 5 });
    }
  } else if (e.kind === 'hit') {
    add(ps, { kind: 'ring', x: e.x, y: e.y, vx: 0, vy: 0, life: 0.45, t: 0, color: '#fff36b', size: 34 });
  } else if (e.kind === 'pickup') {
    for (let i = 0; i < 10; i++) {
      const a = rng.range(0, Math.PI * 2), v = rng.range(40, 140);
      add(ps, { kind: 'spark', x: e.x, y: e.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0.4, t: 0, color: '#9ff7ff', size: 3 });
    }
  } else if (e.kind === 'item' && e.id === 'surge') {
    add(ps, { kind: 'ring', x: e.kart.x, y: e.kart.y, vx: 0, vy: 0, life: 0.6, t: 0, color: ITEMS.surge.color, size: 70 });
  }
}

export function updateParticles(ps, dt) {
  for (const p of ps.list) {
    p.t += dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.exp(-3 * dt);
    p.vy *= Math.exp(-3 * dt);
  }
  ps.list = ps.list.filter((p) => p.t < p.life);
}
