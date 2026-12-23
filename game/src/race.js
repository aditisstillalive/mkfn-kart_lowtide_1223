// The race: builds the world for a course (geometry, heightfield, tide, karts on a staggered grid,
// pickups), runs the countdown, steps every system in order, tracks lap progress and places,
// turns the tide when the leader starts a new lap, and records the finish.

import { ROSTER, RACE } from './config.js';
import { TRACKS } from './tracks.js';
import { buildTrackGeometry, nearestSample, sampleAt } from './trackGeometry.js';
import { buildHeightfield, cellAt } from './heightfield.js';
import { createTide, setTideLap, updateTide, tideWord, sandbarOpenAt, sandbarOpen } from './tide.js';
import { createKart, stepKart, resolveKartBumps } from './kart.js';
import { createAiBrain, aiIntent } from './ai.js';
import { placePickups, updatePickups } from './pickups.js';
import { updateHazards } from './hazards.js';
import { useItem } from './items.js';
import { createParticles, emitKartParticles, emitEventParticles, updateParticles } from './particles.js';
import { makeRng } from './rng.js';

const geoCache = new Map();

function courseFor(trackIndex) {
  if (!geoCache.has(trackIndex)) {
    const geo = buildTrackGeometry(TRACKS[trackIndex]);
    geo.checkpoints = placeCheckpoints(geo);
    geoCache.set(trackIndex, { geo, field: buildHeightfield(geo, 11 + trackIndex * 5) });
  }
  return geoCache.get(trackIndex);
}

// Three gates a lap must pass in order, at its quarters; a gate that falls on a stretch a sandbar
// skips moves to just past that bar's exit, so shortcuts stay legal and water cuts don't.
export function placeCheckpoints(geo) {
  return [0.25, 0.5, 0.75].map((f) => {
    let idx = Math.floor(geo.n * f);
    for (const bar of geo.sandbars) {
      const into = (idx - bar.entryIdx + geo.n) % geo.n, span = (bar.exitIdx - bar.entryIdx + geo.n) % geo.n;
      if (into <= span) idx = (bar.exitIdx + 4) % geo.n;
    }
    return idx;
  }).sort((a, b) => a - b);
}

export function gridSlot(geo, slot) {
  const row = Math.floor(slot / 2), col = slot % 2;
  const s = -(46 + row * 62 + col * 26);
  const p = sampleAt(geo, s + geo.length);
  const off = (col === 0 ? -1 : 1) * geo.halfWidth * 0.36;
  return { x: p.x - p.ty * off, y: p.y + p.tx * off, heading: Math.atan2(p.ty, p.tx), s };
}

export function createRace({ trackIndex = 0, playerKart = 0, seed = 1, allAi = false }) {
  const { geo, field } = courseFor(trackIndex);
  const rng = makeRng(seed);
  // The player starts at the back of the grid: the comeback is the race.
  const order = ROSTER.map((_, i) => i).filter((i) => i !== playerKart);
  order.push(playerKart);
  const karts = order.map((rosterIdx, slot) => {
    const g = gridSlot(geo, slot);
    const k = createKart(ROSTER[rosterIdx], rosterIdx, g.x, g.y, g.heading);
    k.total = g.s;
    k.sampleIdx = nearestSample(geo, g.x, g.y).idx;
    k.place = slot + 1;
    k.isPlayer = rosterIdx === playerKart;
    if (!k.isPlayer || allAi) k.ai = createAiBrain(ROSTER[rosterIdx], makeRng(seed * 31 + rosterIdx));
    return k;
  });
  return {
    track: TRACKS[trackIndex], trackIndex, geo, field, rng, karts,
    player: karts.find((k) => k.isPlayer),
    tide: createTide(TRACKS[trackIndex].tide),
    pickups: placePickups(geo),
    hazards: [], events: [], skids: [], banners: [],
    particles: createParticles(),
    phase: 'countdown', countdown: RACE.countdown, raceTime: 0, time: 0, finishTime: 0,
    laps: RACE.laps,
  };
}

function updateProgress(world, kart) {
  const geo = world.geo;
  const near = nearestSample(geo, kart.x, kart.y, kart.sampleIdx, 0.12, 0.3);
  let delta = near.idx - kart.sampleIdx;
  if (delta > geo.n / 2) delta -= geo.n;
  if (delta < -geo.n / 2) delta += geo.n;
  kart.total += delta * geo.step;
  kart.sampleIdx = near.idx;
  // Gates: drive through the next one (within reach of its centre) to pass it; until then progress
  // stops at it, so cutting across the water past a gate gains nothing.
  const gates = geo.checkpoints || [];
  const next = kart.gate ?? 0;
  if (next < gates.length) {
    const g = gates[next];
    if (Math.hypot(kart.x - geo.x[g], kart.y - geo.y[g]) < geo.halfWidth + 60) kart.gate = next + 1;
    else {
      const cap = (kart.bestLapReached ?? 0) * geo.length + g * geo.step + 24;
      if (kart.total > cap) { kart.total = cap; kart.sampleIdx = g; }
    }
  }
  // Count each sandbar crossed, once per bar per lap.
  const barId = world.field.bar[cellAt(world.field, kart.x, kart.y)];
  if (barId && sandbarOpen(geo.sandbars[barId - 1], world.tide)) {
    const key = `${barId}:${Math.floor(kart.total / geo.length)}`;
    kart.barsSeen = kart.barsSeen || new Set();
    if (!kart.barsSeen.has(key)) { kart.barsSeen.add(key); kart.shortcutsTaken = (kart.shortcutsTaken || 0) + 1; }
  }
  const lapAfter = Math.floor(kart.total / geo.length);
  // Only a new highest lap counts: backing over the line and crossing it again logs nothing.
  if (lapAfter > (kart.bestLapReached ?? 0) && !kart.finished && (kart.gate ?? 0) >= gates.length) {
    kart.bestLapReached = lapAfter;
    kart.gate = 0;
    kart.lapTimes.push(world.raceTime - kart.lapStart);
    kart.lapStart = world.raceTime;
    if (lapAfter >= world.laps) {
      kart.finished = true;
      kart.finishTime = world.raceTime;
      world.events.push({ kind: 'finish', kart });
    } else if (kart.isPlayer) world.events.push({ kind: 'lap', kart, lap: lapAfter + 1 });
  }
  kart.lap = Math.max(0, Math.min(world.laps - 1, lapAfter));
}

function rankKarts(world) {
  const sorted = [...world.karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.total - a.total;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  world.standings = sorted;
}

function announceTide(world) {
  const level = world.tide.to;
  const opened = world.geo.sandbars.filter((b) => sandbarOpenAt(b, level)).map((b) => b.name);
  const drowned = world.geo.sandbars.filter((b) => !sandbarOpenAt(b, level)).map((b) => b.name);
  world.banners.push({
    title: `LAP ${world.tide.lap + 1} · ${tideWord(level)}`,
    sub: opened.length ? 'THE SEA FALLS · SHORTCUTS UNCOVERED' : 'THE SEA RISES · SHORTCUTS DROWNED',
    lines: [...opened.map((n) => `${n} OPEN`), ...drowned.map((n) => `${n} DROWNED`)],
    open: opened.length, t: 0, life: RACE.tideTurnSeconds + 3,
  });
}

export function stepRace(world, playerIntent, dt) {
  world.time += dt;
  world.events.length = 0;
  if (world.phase === 'countdown') {
    const before = Math.ceil(world.countdown);
    world.countdown -= dt;
    if (Math.ceil(world.countdown) < before && world.countdown > 0) world.events.push({ kind: 'beep' });
    if (world.countdown <= 0) { world.phase = 'racing'; world.events.push({ kind: 'go' }); announceTide(world); }
    // Karts sit on the grid; holding throttle revs the engine only.
    return;
  }
  world.raceTime += dt;
  for (const k of world.karts) {
    k.rouletteT = Math.max(0, k.rouletteT - dt);
    k.itemCooldown = Math.max(0, (k.itemCooldown || 0) - dt);
    // A finished player hands the wheel to an autopilot for the victory lap.
    if (k.finished && !k.ai) k.ai = createAiBrain(k.spec, makeRng(97));
    let intent = k.ai ? aiIntent(k, world, dt) : playerIntent;
    if (k.finished) intent = { ...intent, fire: false, throttle: 0.6 };
    if (intent.fire) useItem(k, world);
    stepKart(k, intent, world, dt);
    updateProgress(world, k);
    emitKartParticles(world, k, dt);
  }
  resolveKartBumps(world.karts);
  updateHazards(world, dt);
  updatePickups(world, dt);
  rankKarts(world);

  const leaderLap = Math.max(...world.karts.map((k) => Math.floor(k.total / world.geo.length)));
  if (setTideLap(world.tide, Math.min(world.laps - 1, leaderLap), world.raceTime)) {
    announceTide(world);
    world.events.push({ kind: 'tide', rising: world.tide.to > world.tide.from });
  }
  updateTide(world.tide, dt);

  for (const e of world.events) emitEventParticles(world, e);
  updateParticles(world.particles, dt);
  for (const b of world.banners) b.t += dt;
  world.banners = world.banners.filter((b) => b.t < b.life);

  if (world.player.finished && world.phase === 'racing') { world.phase = 'finishing'; world.finishTime = world.raceTime; }
  if (world.phase === 'finishing' && (world.raceTime - world.finishTime > RACE.finishCoolDown || world.karts.every((k) => k.finished))) world.phase = 'results';
}
