// Screenshot scenes (?shot=cover|high|grid|finish). Each runs real races of this game from seeds
// with every kart on autopilot at the fixed time step, scores candidate moments as the player's own
// camera would show them (karts, tags and item boxes projected to the screen, none under a HUD
// panel, karts apart, the action in frame), then replays the best seed to the best moment. The
// camera is the play camera settled on the player in one of its named modes; nothing is painted
// that the game would not draw in that moment.

import { SIM_HZ, VIEW_W, VIEW_H } from './config.js';
import { createRace, stepRace } from './race.js';
import { useItem } from './items.js';
import { createCamera3d, settleCamera3d, cameraMatrix } from './camera3d.js';
import { projectPoint } from './math3d.js';
import { heightAt } from './heightfield.js';
import { HUD_PANELS } from './hud.js';
import { HEIGHT_SCALE } from './terrainMesh.js';

const DT = 1 / SIM_HZ;
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, fire: false };

function runUntil(world, done, maxSeconds = 400) {
  for (let i = 0; i < maxSeconds * SIM_HZ; i++) {
    stepRace(world, IDLE, DT);
    if (done(world)) return true;
  }
  return false;
}

const lapIndex = (world, k) => Math.floor(k.total / world.geo.length);
const groundH = (world, k) => Math.max(heightAt(world.field, k.x, k.y), world.tide.level) * HEIGHT_SCALE;

function onBar(world, k, barIndex) {
  const bar = world.geo.sandbars[barIndex];
  return world.field.bar[Math.round(k.y / 4) * world.field.w + Math.round(k.x / 4)] === barIndex + 1
    && bar.path.some(([x, y]) => Math.hypot(k.x - x, k.y - y) < 190);
}

function playCamera(world, mode) {
  const cam = createCamera3d(null, mode);
  settleCamera3d(cam, world.player, groundH(world, world.player));
  return cam;
}

// How a moment looks through the camera: screen spots for karts (body and tag), and a penalty for
// anything under a HUD panel or the tide banner, or karts piled on one another.
function lookThrough(world, cam) {
  const { vp } = cameraMatrix(cam, VIEW_W, VIEW_H);
  const at = (x, y, lift = 10) => projectPoint(vp, x, Math.max(heightAt(world.field, x, y), world.tide.level - 0.06) * HEIGHT_SCALE + lift, y, VIEW_W, VIEW_H);
  const panels = Object.values(HUD_PANELS);
  const b = world.banners[world.banners.length - 1];
  if (b && b.t < b.life) panels.push({ x: VIEW_W / 2 - 240, y: 74, w: 480, h: 62 + b.lines.length * 18 });
  const covered = (p, pad) => !p || p.x < pad || p.x > VIEW_W - pad || p.y < pad || p.y > VIEW_H - pad
    || panels.some((r) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad);
  const spots = world.karts.map((k) => ({ k, body: at(k.x, k.y), tag: at(k.x, k.y, 44) }));
  const shown = spots.filter((s) => s.body && s.body.x > -40 && s.body.x < VIEW_W + 40 && s.body.y > -40 && s.body.y < VIEW_H + 40);
  let bad = 0, minGap = Infinity;
  for (const s of shown) {
    if (covered(s.body, 30)) bad++;
    if (covered(s.tag, 14)) bad += 0.5;
  }
  for (let i = 0; i < shown.length; i++) for (let j = i + 1; j < shown.length; j++) {
    minGap = Math.min(minGap, Math.hypot(shown[i].body.x - shown[j].body.x, shown[i].body.y - shown[j].body.y));
  }
  for (const p of world.pickups) if (p.respawn <= 0) { const s = at(p.x, p.y, 17); if (s && s.x > 0 && s.x < VIEW_W && s.y > 0 && s.y < VIEW_H && covered(s, 12)) bad += 0.25; }
  const player = spots.find((s) => s.k === world.player).body;
  return { at, covered, shown, bad, minGap, player };
}

// Try each seed's race from its starting moment for a window of steps and keep the best-scoring
// moment; then replay that seed to that step. `act` runs before every step (scripted item use).
function bestMoment(seeds, start, seconds, score, act = () => {}) {
  let best = null;
  for (const seed of seeds) {
    const w = start(seed);
    if (!w) continue;
    best = best || { seed, step: 0, score: -Infinity };
    for (let i = 0; i < seconds * SIM_HZ; i++) {
      const s = score(w);
      if (s > -Infinity && (!best || s > best.score)) best = { seed, step: i, score: s };
      act(w);
      stepRace(w, IDLE, DT);
    }
  }
  const world = start(best.seed);
  for (let i = 0; i < best.step; i++) { act(world); stepRace(world, IDLE, DT); }
  return world;
}

export const SCENES = {
  // Lap 2 at low tide on Gullwing Flats, CLOSE camera: the player mid-drift on the uncovered bar with
  // tier sparks and a clam boost flaming, both legs of the U in frame, rivals close behind.
  cover() {
    const start = (seed) => {
      const w = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      w.player.ai.nerve = 1;
      w.player.ai.holdItems = true;
      const entry = w.geo.sandbars[0].entryIdx;
      if (!runUntil(w, (r) => lapIndex(r, r.player) === 1 && r.tide.t >= 0.6 && r.player.sampleIdx > entry - 60, 90)) return null;
      w.player.item = 'clam'; w.player.itemCount = 3; w.player.rouletteT = 0;
      return w;
    };
    // The player fires one clam once the drift on the bar has reached a tier.
    const act = (w) => {
      const p = w.player;
      if (!w.clamFired && p.drift.tier >= 1 && onBar(w, p, 0)) { useItem(p, w); w.clamFired = true; }
    };
    const score = (w) => {
      const p = w.player, bar = w.geo.sandbars[0];
      if (!onBar(w, p, 0) || !p.drift.active) return -Infinity;
      const view = lookThrough(w, playCamera(w, 'close'));
      const ends = [bar.path[0], bar.path[2]].map(([x, y]) => view.at(x, y, 0));
      const legs = ends.filter((e) => e && e.x > 40 && e.x < VIEW_W - 40).length;
      const close = view.shown.filter((s) => s.k !== p && Math.hypot(s.body.x - view.player.x, s.body.y - view.player.y) < 330).length;
      const mid = Math.hypot(p.x - bar.path[1][0], p.y - bar.path[1][1]);
      return p.drift.tier * 30 + (p.boostT > 0 ? 40 : 0) + (p.item ? 10 : 0) + legs * 25 + Math.min(3, close) * 12 - mid / 3
        - view.bad * 40 - (view.minGap < 46 ? 60 : 0) - Math.abs(view.player.x - VIEW_W / 2) / 20;
    };
    const world = bestMoment([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12], start, 4, score, act);
    return { world, cam: playCamera(world, 'close') };
  },
  // Lap 1 at high tide, the same corner from the TIDE VIEW camera: breakers over the drowned bar,
  // a rival who gambled on it wallowing in deep water, and a gull striking a kart that spins.
  high() {
    const start = (seed) => {
      const w = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      const bar = w.geo.sandbars[0];
      // The player comes up the U's far leg toward the bar's exit, looking straight at the drowned bar.
      if (!runUntil(w, (r) => lapIndex(r, r.player) === 0 && r.player.sampleIdx > bar.exitIdx - 85 - (seed % 4) * 8, 60)) return null;
      const p = w.player;
      // The kart nearest the bar mouth gambles on the drowned crest.
      const mouth = bar.path[0];
      const gambler = w.karts.filter((k) => k !== p).sort((a, b) => Math.hypot(a.x - mouth[0], a.y - mouth[1]) - Math.hypot(b.x - mouth[0], b.y - mouth[1]))[0];
      gambler.ai.shortcut = { bar, step: 1 };
      // The kart behind the player sends a gull at them.
      const chaser = w.karts.find((k) => k.place === p.place + 1);
      if (!chaser) return null;
      chaser.item = 'gull'; chaser.itemCount = 1; chaser.rouletteT = 0;
      useItem(chaser, w);
      w.gambler = gambler;
      return w;
    };
    const score = (w) => {
      const g = w.hazards.find((h) => h.kind === 'gull');
      if (!g || g.t < g.warn + 0.04 || g.t > g.warn + 0.3 || !(g.target.spinT > 0)) return -Infinity;
      const view = lookThrough(w, playCamera(w, 'tide'));
      const hit = view.shown.find((s) => s.k === g.target);
      const gam = view.shown.find((s) => s.k === w.gambler);
      if (!hit || view.covered(hit.body, 40)) return -Infinity;
      const bogged = gam && onBar(w, w.gambler, 0) && w.gambler.surface === 'deep' ? 60 : gam ? 15 : 0;
      const centred = Math.hypot(hit.body.x - VIEW_W / 2, hit.body.y - VIEW_H / 2) / 8;
      const offRoad = w.player.surface === 'deep' || w.player.surface === 'shallow' ? 120 : 0;
      return 100 + bogged - centred - offRoad - view.bad * 40 - (view.minGap < 46 ? 50 : 0);
    };
    const world = bestMoment([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], start, 2.6, score);
    return { world, cam: playCamera(world, 'tide') };
  },
  // The start grid on Saltmarsh Sprint mid-countdown, as the player sees it from the back row:
  // all six karts, the start arch with its lights, and the first item boxes on the road ahead.
  grid() {
    const world = createRace({ trackIndex: 1, playerKart: 2, seed: 3 });
    runUntil(world, (w) => w.countdown < 1.5);
    return { world, cam: playCamera(world, 'tide') };
  },
  // Lighthouse Spit at sunset: the player crosses the line first with the lighthouse beyond, rivals
  // behind, and the slim results column beside them while the rest still race.
  finish() {
    const start = (seed) => {
      const w = createRace({ trackIndex: 2, playerKart: 0, seed, allAi: true });
      for (const k of w.karts) k.ai.skill = 1;
      w.player.ai.skill = 1.02;
      if (!runUntil(w, (r) => r.player.finished, 300) || w.player.place !== 1) return null;
      runUntil(w, () => false, 0.62);
      return w;
    };
    const score = (w) => {
      if (w.raceTime - w.finishTime < 0.62) return -Infinity;
      const view = lookThrough(w, playCamera(w, 'tide'));
      const behind = view.shown.filter((s) => s.k !== w.player && s.body.x < 860).length;
      return behind * 30 - view.bad * 20 - (view.minGap < 46 ? 40 : 0);
    };
    const world = bestMoment([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14], start, 1 / SIM_HZ, score);
    return { world, cam: playCamera(world, 'tide'), showResults: true };
  },
};
