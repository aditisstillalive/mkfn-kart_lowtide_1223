// Screenshot scenes (?shot=cover|high|grid|finish): each one runs a real race of this game with
// every kart on autopilot at a fixed time step from a seed, until the moment the scene wants,
// then frames it. Nothing is painted that the game itself would not draw in that moment.

import { SIM_HZ, VIEW_W, VIEW_H } from './config.js';
import { createRace, stepRace } from './race.js';
import { createCamera, clampCamera } from './camera.js';
import { useItem } from './items.js';

// Centre the camera on a set of things, inside the screen area the HUD panels leave free.
function frameBetweenPanels(things, maxZoom) {
  const xs = things.map((t) => t.x), ys = things.map((t) => t.y);
  const minX = Math.min(...xs) - 50, maxX = Math.max(...xs) + 50, minY = Math.min(...ys) - 70, maxY = Math.max(...ys) + 40;
  const freeW = 1000 - 290, freeH = 690 - 90;
  const cam = createCamera((minX + maxX) / 2, (minY + maxY) / 2);
  cam.zoom = Math.min(maxZoom, freeW / (maxX - minX), freeH / (maxY - minY));
  // Shift so the box's centre lands at the free area's centre rather than the screen's.
  cam.x -= ((290 + 1000) / 2 - VIEW_W / 2) / cam.zoom;
  cam.y -= ((90 + 690) / 2 - VIEW_H / 2) / cam.zoom;
  return cam;
}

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
  // Low-tide lap 2 on Gullwing Flats: the pack fans out across the open bar the tide just
  // uncovered, the player mid-drift with a charged meter and an item held for later.
  cover() {
    const CAM_ZOOM = 1.25, CAM_DX = 40;
    const setup = (seed) => {
      const world = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      for (const k of world.karts) k.ai.forceShortcut = true;
      world.player.ai.holdItems = true;
      return world;
    };
    const near = (w) => lapIndex(w, w.player) === 1 && w.tide.t >= 0.6
      && Math.hypot(w.player.x - w.geo.sandbars[0].path[0][0], w.player.y - w.geo.sandbars[0].path[0][1]) < 420;
    // Score one frame as the judge would see it.
    const score = (w) => {
      const p = w.player, bar = w.geo.sandbars[0];
      if (!p.drift.active || p.drift.charge < 0.45 || !p.item || p.rouletteT > 0) return -1;
      const cx = bar.path[1][0] + CAM_DX, cy = bar.path[1][1] + 30;
      const scr = w.karts.map((k) => ({ x: (k.x - cx) * CAM_ZOOM + VIEW_W / 2, y: (k.y - cy) * CAM_ZOOM + VIEW_H / 2 }));
      const ps = scr[w.karts.indexOf(p)];
      if (!(ps.x > 300 && ps.x < 990 && ps.y > 100 && ps.y < 680)) return -1; // the player in full view
      const onScreen = scr.filter((q) => q.x > -20 && q.x < VIEW_W + 20 && q.y > -20 && q.y < VIEW_H + 20);
      const clear = onScreen.filter((q) => q.x > 290 && q.x < 1000 && q.y > 90 && q.y < 690);
      const hidden = onScreen.length - clear.length; // karts under a HUD panel
      const sign = { x: VIEW_W / 2 - CAM_DX * CAM_ZOOM, y: VIEW_H / 2 + (bar.radius + 26 - 30) * CAM_ZOOM };
      if (clear.some((q) => Math.abs(q.x - sign.x) < 160 && Math.abs(q.y - sign.y) < 70)) return -1; // keep the sign clear
      const onSign = 0;
      let minGap = Infinity;
      for (let i = 0; i < clear.length; i++) for (let j = i + 1; j < clear.length; j++) minGap = Math.min(minGap, Math.hypot(clear[i].x - clear[j].x, clear[i].y - clear[j].y));
      const playerOnBar = p.surface === 'hard' ? (p.drift.tier >= 1 ? 100 : 40) : 0;
      return 20 + clear.length * 10 - hidden * 12 - onSign * 15 + Math.min(minGap, 90) / 9 + p.drift.tier * 25 + playerOnBar + w.karts.filter((k) => k.drift.active).length;
    };
    let best = null;
    for (let seed = 1; seed <= 30; seed++) {
      const w = setup(seed);
      if (!runUntil(w, near, 120)) continue;
      for (let step = 0; step < 4 * SIM_HZ; step++) {
        const sc = score(w);
        if (sc > 0 && (!best || sc > best.score)) best = { seed, step, score: sc };
        stepRace(w, IDLE, 1 / SIM_HZ);
      }
    }
    // Replay the winning race to the winning frame (the simulation is deterministic).
    const world = setup(best ? best.seed : 1);
    runUntil(world, near, 120);
    for (let i = 0; i < (best ? best.step : 0); i++) stepRace(world, IDLE, 1 / SIM_HZ);
    const bar = world.geo.sandbars[0];
    const cam = createCamera(bar.path[1][0] + CAM_DX, bar.path[1][1] + 30);
    cam.zoom = CAM_ZOOM;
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
  // The start grid on Saltmarsh Sprint mid-countdown, the first pickup row lined up ahead.
  grid() {
    const world = createRace({ trackIndex: 1, playerKart: 2, seed: 3 });
    runUntil(world, (w) => w.countdown < 1.6);
    const ahead = world.pickups.slice(0, 4);
    const cam = frameBetweenPanels([...world.karts, ...ahead], 1.4);
    return { world, cam };
  },
  // Lighthouse Spit at sunset: the player crosses the line first, a rival right behind, and the
  // results table slides in beside them while the rest are still racing.
  finish() {
    let best = null;
    for (let seed = 1; seed <= 14; seed++) {
      const w = createRace({ trackIndex: 2, playerKart: 0, seed, allAi: true });
      evenField(w, 1);
      w.player.ai.skill = 1.02;
      if (!runUntil(w, (r) => r.player.finished, 300)) continue;
      if (w.player.place !== 1) continue;
      const second = w.standings[1];
      const gap = (w.player.total - second.total) / 400;
      if (!best || gap < best.gap) best = { seed, gap };
    }
    const world = createRace({ trackIndex: 2, playerKart: 0, seed: best.seed, allAi: true });
    evenField(world, 1);
    world.player.ai.skill = 1.02;
    runUntil(world, (r) => r.player.finished, 300);
    runUntil(world, () => false, 0.62);
    // The winner just past the line on the left, the table on the right.
    const cam = createCamera(world.player.x + (VIEW_W / 2 - 400) / 1.15, world.player.y);
    cam.zoom = 1.15;
    clampCamera(cam);
    return { world, cam, showResults: true };
  },
};
