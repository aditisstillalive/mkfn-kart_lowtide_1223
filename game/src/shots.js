// Screenshot scenes (?shot=cover|high|grid|finish): each one runs a real race of this game with
// every kart on autopilot at a fixed time step from a seed, until the moment the scene wants,
// then frames it. Nothing is painted that the game itself would not draw in that moment.

import { SIM_HZ } from './config.js';
import { createRace, stepRace } from './race.js';
import { createCamera, clampCamera } from './camera.js';
import { useItem } from './items.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, fire: false };

function runUntil(world, done, maxSeconds = 400) {
  const dt = 1 / SIM_HZ;
  for (let i = 0; i < maxSeconds * SIM_HZ; i++) {
    stepRace(world, IDLE, dt);
    if (done(world)) return true;
  }
  return false;
}

function evenField(world, skill = 1) {
  for (const k of world.karts) if (k.ai) k.ai.skill = skill;
}

function lapIndex(world, k) {
  return Math.floor(k.total / world.geo.length);
}

function onBar(world, k, barIndex) {
  const bar = world.geo.sandbars[barIndex];
  return bar.path.some(([x, y]) => Math.hypot(k.x - x, k.y - y) < 70) && world.field.bar[Math.round(k.y / 4) * world.field.w + Math.round(k.x / 4)] === barIndex + 1;
}

export const SCENES = {
  // Low-tide lap 2 on Gullwing Flats: the pack drifts across the open bar the tide just uncovered.
  cover() {
    // Race several seeds and keep the one whose pack is tightest around the bar at the moment.
    let best = null;
    for (let seed = 1; seed <= 16; seed++) {
      const world = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      evenField(world, 1);
      for (const k of world.karts) k.ai.forceShortcut = true;
      const bar = world.geo.sandbars[0];
      const ok = runUntil(world, (w) => lapIndex(w, w.player) === 1 && w.tide.t >= 0.55 && onBar(w, w.player, 0), 120);
      if (!ok) continue;
      runUntil(world, () => false, 0.2);
      const near = world.karts.filter((k) => Math.abs(k.x - bar.path[1][0]) < 420 && Math.abs(k.y - bar.path[1][1] - 40) < 260).length;
      const score = near * 10 + (world.banners.length ? 5 : 0) + world.karts.filter((k) => k.drift.active).length;
      if (!best || score > best.score) best = { world, score };
    }
    const world = best.world;
    const bar = world.geo.sandbars[0];
    const cam = createCamera(bar.path[1][0], bar.path[1][1] + 30);
    cam.zoom = 1.25;
    clampCamera(cam);
    return { world, cam };
  },
  // High-tide lap 1, same corner: the bar is drowned, the pack takes the long way round the U.
  high() {
    // A race where the player runs mid-pack into the corner, so someone is behind to send a gull.
    let world = null;
    for (let seed = 9; seed < 40 && !world; seed++) {
      const w = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      evenField(w, 1);
      const entry = w.geo.sandbars[0].entryIdx;
      runUntil(w, (r) => lapIndex(r, r.player) === 0 && r.player.sampleIdx > entry - 48, 60);
      if (w.player.place >= 2 && w.player.place <= 4) world = w;
    }
    const bar = world.geo.sandbars[0];
    // The player heads into the U the long way; the kart behind sends a gull, the player lobs an anchor.
    const chaser = world.karts.find((k) => k.place === world.player.place + 1);
    chaser.item = 'gull'; chaser.itemCount = 1; chaser.rouletteT = 0;
    useItem(chaser, world);
    runUntil(world, () => false, 0.55);
    world.player.item = 'anchor'; world.player.itemCount = 1; world.player.rouletteT = 0;
    useItem(world.player, world);
    runUntil(world, () => false, 0.3);
    // Framed on the cover's corner, nudged toward the action: the same bar, the other tide.
    const cam = createCamera(bar.path[1][0] + 170, bar.path[1][1] + 70);
    cam.zoom = 1.3;
    clampCamera(cam);
    return { world, cam };
  },
  // The start grid on Saltmarsh Sprint mid-countdown, pickups lined up ahead.
  grid() {
    const world = createRace({ trackIndex: 1, playerKart: 2, seed: 3 });
    runUntil(world, (w) => w.countdown < 1.6);
    const g = world.geo;
    const cam = createCamera(g.x[12], g.y[12] - 40);
    cam.zoom = 1.55;
    clampCamera(cam);
    return { world, cam };
  },
  // Lighthouse Spit at sunset: the player crosses the line first; the table fills as the rest come in.
  finish() {
    const world = createRace({ trackIndex: 2, playerKart: 0, seed: 12, allAi: true });
    evenField(world, 0.985);
    world.player.ai.skill = 1.04;
    runUntil(world, (w) => w.karts.filter((k) => k.finished).length >= 5);
    const g = world.geo;
    const cam = createCamera(g.x[0] + 230, g.y[0] - 120);
    cam.zoom = 1.5;
    clampCamera(cam);
    world.phase = 'results';
    return { world, cam };
  },
};
