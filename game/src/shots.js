// Screenshot scenes (?shot=cover|high|grid|finish): seeded races scored through the game camera.

import { SIM_HZ, VIEW_W, VIEW_H } from './config.js';
import { createRace, stepRace } from './race.js';
import { useItem } from './items.js';
import { createCamera3d, startCamera3d, settleCamera3d, cameraPullBack, groundUnder, cameraMatrix } from './camera3d.js';
import { projectPoint } from './math3d.js';
import { heightAt } from './heightfield.js';
import { HUD_PANELS } from './hud.js';
import { HEIGHT_SCALE } from './terrainMesh.js';

const DT = 1 / SIM_HZ;
const hand = (k, item, itemCount) => Object.assign(k, { item, itemCount, rouletteT: 0, spinT: 0, itemCooldown: 0 });
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, fire: false };

function runUntil(world, done, maxSeconds = 400) {
  for (let i = 0; i < maxSeconds * SIM_HZ; i++) if ((stepRace(world, IDLE, DT), done(world))) return true;
  return false;
}

const lapIndex = (world, k) => Math.floor(k.total / world.geo.length);

function onBar(world, k, barIndex) {
  const bar = world.geo.sandbars[barIndex];
  return world.field.bar[Math.round(k.y / 4) * world.field.w + Math.round(k.x / 4)] === barIndex + 1
    && bar.path.some(([x, y]) => Math.hypot(k.x - x, k.y - y) < 190);
}

function playCamera(world, mode) {
  const cam = createCamera3d(null, mode);
  settleCamera3d(cam, world.player, groundUnder(world, world.player), mode === 'chase' ? cameraPullBack(world, world.player) : undefined);
  return cam;
}

// A moment through the camera: kart screen spots, and a penalty for anything under the HUD.
function lookThrough(world, cam) {
  const { vp } = cameraMatrix(cam, VIEW_W, VIEW_H);
  const at = (x, y, lift = 10) => projectPoint(vp, x, Math.max(heightAt(world.field, x, y), world.tide.level - 0.06) * HEIGHT_SCALE + lift, y, VIEW_W, VIEW_H);
  const panels = Object.values(HUD_PANELS);
  const covered = (p, pad) => !p || p.x < pad || p.x > VIEW_W - pad || p.y < pad || p.y > VIEW_H - pad
    || panels.some((r) => p.x > r.x - pad && p.x < r.x + r.w + pad && p.y > r.y - pad && p.y < r.y + r.h + pad);
  const spots = world.karts.map((k) => ({ k, body: at(k.x, k.y), tag: at(k.x, k.y, 62) }));
  const inFrame = (p, m) => p && p.x > -m && p.x < VIEW_W + m && p.y > -m && p.y < VIEW_H + m;
  const shown = spots.filter((s) => inFrame(s.body, 40));
  let bad = 0, minGap = Infinity;
  for (const s of shown) {
    bad += covered(s.body, 30) + covered(s.tag, 14) / 2;
    for (const o of shown) if (o !== s) minGap = Math.min(minGap, Math.hypot(s.body.x - o.body.x, s.body.y - o.body.y));
  }
  for (const p of world.pickups) { const s = at(p.x, p.y, 17); if (p.respawn <= 0 && inFrame(s, 0) && covered(s, 12)) bad += 0.25; }
  const player = spots.find((s) => s.k === world.player).body;
  return { at, covered, shown, bad, minGap, player };
}

// The best-scoring step over the seeds, replayed; `act` runs each step.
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
  // Gullwing lap 2, LOW camera: the hero mid-drift on the open bar, boosting, rivals near.
  cover() {
    const start = (seed) => {
      const w = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      w.player.ai.nerve = 1;
      w.player.ai.holdItems = true;
      const entry = w.geo.sandbars[0].entryIdx;
      if (!runUntil(w, (r) => lapIndex(r, r.player) === 1 && r.tide.t >= 0.6 && r.player.sampleIdx > entry - 60, 90)) return null;
      hand(w.player, 'clam', 3);
      return w;
    };
    const act = (w) => {
      const p = w.player;
      if (!w.clamFired && p.drift.tier >= 1 && onBar(w, p, 0)) { useItem(p, w); w.clamFired = true; }
    };
    const score = (w) => {
      const p = w.player, bar = w.geo.sandbars[0];
      if (!onBar(w, p, 0) || !p.drift.active || p.surface !== 'hard') return -Infinity;
      const view = lookThrough(w, playCamera(w, 'low')), me = view.player;
      const mid = Math.hypot(p.x - bar.path[1][0], p.y - bar.path[1][1]);
      if (mid > 160 || !(p.boostT > 0) || view.shown.some((s) => s.k !== p && s.body.depth < me.depth * 1.1)) return -Infinity;
      const rivals = view.shown.filter((s) => s.k !== p && !view.covered(s.body, 90) && Math.hypot(s.body.x - me.x, s.body.y - me.y) > 240);
      const cut = w.karts.map((k) => view.at(k.x, k.y)).filter((b) => b && b.depth < 1500 && Math.abs(b.x - VIEW_W / 2) > VIEW_W / 2 - 80 && Math.abs(b.x - VIEW_W / 2) < VIEW_W / 2 + 300).length;
      const gap = (s) => s.k.total - p.total;
      const near = rivals.filter((s) => Math.abs(gap(s)) < 200 && s.body.depth < me.depth * 1.4).length, ahead = rivals.some((s) => gap(s) >= 200 && s.body.y > 220);
      const third = Math.min(Math.abs(me.x - VIEW_W / 3), Math.abs(me.x - VIEW_W * 2 / 3));
      return p.drift.tier * 30 + (p.boostT > 0 ? 40 : 0) + Math.min(2, near) * 60 + (ahead ? 50 : 0) - third / 4
        - cut * 50 - view.bad * 15 - Math.abs(me.y - VIEW_H * 0.6) / 6 - mid / 3;
    };
    const world = bestMoment([...Array(24).keys()].map((i) => i + 1), start, 4, score, act);
    return { world, cam: playCamera(world, 'low') };
  },
  // Lap 1 high tide, CHASE camera: a rival bogged on the drowned bar, a gull striking the player.
  high() {
    const start = (seed) => {
      const w = createRace({ trackIndex: 0, playerKart: 0, seed, allAi: true });
      const bar = w.geo.sandbars[0];
      if (!runUntil(w, (r) => lapIndex(r, r.player) === 0 && r.player.sampleIdx > bar.exitIdx - 150 - (seed % 4) * 10, 60)) return null;
      const [mx, my] = bar.path[0];
      w.gambler = w.karts.filter((k) => k !== w.player).sort((a, b) => Math.hypot(a.x - mx, a.y - my) - Math.hypot(b.x - mx, b.y - my))[0];
      w.gambler.ai.shortcut = { bar, step: 1 };
      w.player.ai.holdItems = true;
      hand(w.player, 'anchor', 1);
      w.barRef = bar;
      return w;
    };
    const act = (w) => {
      const p = w.player;
      if (w.gullSent || p.sampleIdx < w.barRef.exitIdx - 100) return;
      const chaser = w.karts.find((k) => k.place === p.place + 1 && k !== w.gambler) || w.karts.find((k) => k !== p && k !== w.gambler);
      useItem(hand(chaser, 'gull', 1), w);
      w.gullSent = true;
    };
    const score = (w) => {
      const g = w.hazards.find((h) => h.kind === 'gull');
      if (!g || g.target !== w.player || g.t < g.warn + 0.04 || g.t > g.warn + 0.3 || !(g.target.spinT > 0)) return -Infinity;
      const view = lookThrough(w, playCamera(w, 'chase')), crest = view.at(...w.barRef.path[1], 0);
      const hit = view.shown.find((s) => s.k === g.target);
      const gam = view.shown.find((s) => s.k === w.gambler);
      if (!hit || view.covered(hit.body, 40)) return -Infinity;
      const bogged = gam && onBar(w, w.gambler, 0) && w.gambler.surface === 'deep' && !view.covered(gam.body, 40) ? 120 : 0;
      const centred = Math.hypot(hit.body.x - VIEW_W / 2, hit.body.y - VIEW_H / 2) / 8;
      const offRoad = w.player.surface === 'deep' || w.player.surface === 'shallow' ? 120 : 0;
      const bar = crest && crest.x > 300 && crest.x < VIEW_W - 300 && crest.y > 200 ? 80 : 0;
      return 100 + bogged + bar - centred - offRoad - view.bad * 40 - (view.minGap < 90 ? 50 : 0);
    };
    const world = bestMoment([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16], start, 6, score, act);
    return { world, cam: playCamera(world, 'chase') };
  },
  // Saltmarsh grid mid-countdown through the START camera.
  grid() {
    const world = createRace({ trackIndex: 1, playerKart: 2, seed: 3 });
    runUntil(world, (w) => w.countdown < 1.5);
    return { world, cam: startCamera3d(world, 'chase') };
  },
  // Lighthouse Spit at sunset, FINISH camera: rivals chasing under the arch, the whole lighthouse.
  finish() {
    const start = ([seed, skill]) => {
      const w = createRace({ trackIndex: 2, playerKart: 0, seed, allAi: true });
      for (const k of w.karts) k.ai.skill = 1;
      w.player.ai.skill = skill;
      if (!runUntil(w, (r) => r.player.finished || r.karts.some((k) => k.finished), 300) || !w.player.finished) return null;
      return w;
    };
    const score = (w) => {
      if (w.raceTime - w.finishTime < 0.4) return -Infinity;
      const view = lookThrough(w, playCamera(w, 'finish'));
      const line = view.at(w.geo.x[0], w.geo.y[0], 0), ends = [0, 152].map((h) => view.at(1100, 1822, h));
      if (!line || ends.some((e) => !e || e.y < 15 || e.x < 40 || e.x > 900)) return -Infinity;
      const behind = view.shown.filter((s) => s.k !== w.player && !view.covered(s.body, 20)).length;
      return behind * 40 + (line.x > 120 && line.x < 880 ? 80 : 0) - view.bad * 20 - (view.minGap < 90 ? 40 : 0);
    };
    const world = bestMoment([[5, 1], [32, 1], [6, 0.96], [9, 0.96], [11, 1]], start, 2.5, score);
    return { world, cam: playCamera(world, 'finish'), showResults: true };
  },
};
