// Rule checks for LOWTIDE, run with `npm test` (node --test): laps and checkpoint gates, the tide's
// effect on sandbars, the item rules, and one key press acting once. No browser needed; the race runs headless.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace } from '../game/src/race.js';
import { sandbarOpenAt } from '../game/src/tide.js';
import { surfaceKindAt } from '../game/src/surface.js';
import { rollItem, itemOddsForPlace, useItem } from '../game/src/items.js';
import { giveBoost } from '../game/src/kart.js';
import { makeRng } from '../game/src/rng.js';
import { installInput, wasPressed, readDriverIntent, endInputFrame } from '../game/src/input.js';
import { createCamera3d, cycleCameraMode } from '../game/src/camera3d.js';

const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, fire: false };
const run = (world, seconds) => { for (let i = 0; i < seconds * 120; i++) stepRace(world, IDLE, 1 / 120); };

test('every kart completes exactly three laps on each course', () => {
  for (const trackIndex of [0, 1, 2]) {
    const world = createRace({ trackIndex, seed: 5, allAi: true });
    for (let i = 0; i < 120 * 200 && !world.karts.every((k) => k.finished); i++) stepRace(world, IDLE, 1 / 120);
    for (const k of world.karts) {
      assert.ok(k.finished, `${k.spec.name} finished on course ${trackIndex}`);
      assert.equal(k.lapTimes.length, 3);
      for (const t of k.lapTimes) assert.ok(t > 12, `lap of ${t.toFixed(1)} s is a real lap`);
    }
  }
});

test('cutting across the water past a gate gains nothing until the gate is driven through', () => {
  const world = createRace({ trackIndex: 0, seed: 2, allAi: true });
  run(world, 4);
  const { geo } = world, k = world.karts[0];
  const gate = geo.checkpoints[k.gate ?? 0];
  // Teleport well past the next gate, as a water cut would.
  const far = (gate + 40) % geo.n;
  k.x = geo.x[far]; k.y = geo.y[far];
  stepRace(world, IDLE, 1 / 120);
  assert.ok(k.total <= gate * geo.step + 24 + 1, 'progress held at the gate');
  // Drive back through the gate: it counts, and progress resumes.
  k.x = geo.x[gate]; k.y = geo.y[gate];
  stepRace(world, IDLE, 1 / 120);
  assert.ok(k.gate >= 1);
});

test('gates never sit on a stretch a sandbar legally skips', () => {
  for (const trackIndex of [0, 1, 2]) {
    const { geo } = createRace({ trackIndex, seed: 1 });
    for (const g of geo.checkpoints) for (const bar of geo.sandbars) {
      const into = (g - bar.entryIdx + geo.n) % geo.n, span = (bar.exitIdx - bar.entryIdx + geo.n) % geo.n;
      assert.ok(into > span, `gate ${g} outside ${bar.name}`);
    }
  }
});

test('a sandbar opens below its crest and drowns above it; a drowned crest drives as deep water', () => {
  const bar = { crest: 0.44 };
  assert.equal(sandbarOpenAt(bar, 0.3), true);
  assert.equal(sandbarOpenAt(bar, 0.74), false);
  const world = createRace({ trackIndex: 0, seed: 1 });
  const [x, y] = world.geo.sandbars[0].path[1];
  world.tide.level = 0.74;
  assert.equal(surfaceKindAt(world, x, y), 'deep');
  world.tide.level = 0.3;
  assert.notEqual(surfaceKindAt(world, x, y), 'deep');
});

test('items: no gull for the leader, stronger items further back', () => {
  const rng = makeRng(9);
  for (let i = 0; i < 400; i++) assert.notEqual(rollItem(1, 6, rng), 'gull');
  const surge = (place) => itemOddsForPlace(place, 6).find((o) => o.id === 'surge').weight;
  assert.ok(surge(6) > surge(1));
});

test('stacked clams need a beat between uses; a smaller boost never lowers the tier', () => {
  const world = createRace({ trackIndex: 0, seed: 1, allAi: true });
  run(world, 4);
  const k = world.karts[0];
  k.item = 'clam'; k.itemCount = 3; k.rouletteT = 0;
  assert.equal(useItem(k, world), true);
  assert.equal(useItem(k, world), false, 'second clam on the same step is refused');
  run(world, 0.5);
  k.spinT = 0;
  assert.equal(useItem(k, world), true);
  k.boostT = 0; giveBoost(k, 1.4, 3); giveBoost(k, 0.5, 1);
  assert.equal(k.boostTier, 3);
});

test('a gull from the leader hunts the kart in second; a surge ends a drift cleanly', () => {
  const world = createRace({ trackIndex: 0, seed: 1, allAi: true });
  run(world, 6);
  const leader = world.karts.find((k) => k.place === 1);
  leader.item = 'gull'; leader.itemCount = 1; leader.rouletteT = 0; leader.spinT = 0;
  useItem(leader, world);
  const gull = world.hazards.find((h) => h.kind === 'gull');
  assert.ok(gull, 'the gull flies');
  assert.equal(gull.target.place, 2);
  const k = world.karts.find((x) => x.place === 3);
  Object.assign(k.drift, { active: true, dir: 1, charge: 1.2, tier: 1 });
  k.item = 'surge'; k.itemCount = 1; k.rouletteT = 0; k.spinT = 0; k.itemCooldown = 0;
  useItem(k, world);
  assert.equal(k.drift.active, false);
  assert.equal(k.drift.charge, 0);
  assert.equal(k.drift.tier, 0);
});

// Moves a kart straight through gate g at a sideways offset from the centreline, a step at a time;
// false if the world's edge pushed it somewhere else on the way.
function driveThroughGate(world, k, g, offset) {
  const { geo } = world, nx = -geo.ty[g], ny = geo.tx[g];
  k.sampleIdx = g - 10; k.total = (g - 10) * geo.step;
  let stayed = true;
  for (let a = -40; a <= 40; a += 4) {
    const x = geo.x[g] + geo.tx[g] * a + nx * offset, y = geo.y[g] + geo.ty[g] * a + ny * offset;
    Object.assign(k, { x, y, vx: 0, vy: 0, speed: 0 });
    stepRace(world, IDLE, 1 / 120);
    stayed &&= Math.hypot(k.x - x, k.y - y) < 5;
  }
  return stayed;
}

test('a gate counts when crossed wide of the road on either side, but not from far off course', () => {
  let cuts = 0;
  for (const trackIndex of [0, 1, 2]) for (const [offset, counts] of [[1, true], [-1, true], [3, false], [-3, false]]) {
    const world = createRace({ trackIndex, seed: 1 });
    run(world, 3.2);
    const g = world.geo.checkpoints[0], k = world.player;
    if (!driveThroughGate(world, k, g, offset * (world.geo.halfWidth + 150))) { assert.ok(!counts); continue; }
    if (!counts) cuts++;
    assert.equal(k.gate === 1, counts, `course ${trackIndex}, offset ${offset}`);
  }
  assert.ok(cuts >= 3, 'cuts were tried inside the map');
});

test('a kart knocked wide at every gate still finishes the race', () => {
  for (const trackIndex of [0, 1, 2]) {
    const world = createRace({ trackIndex, seed: 4, allAi: true });
    const { geo } = world, k = world.player, knocked = new Set();
    for (let i = 0; i < 120 * 300 && !k.finished; i++) {
      const g = geo.checkpoints[k.gate ?? 0], key = `${k.lap}:${k.gate ?? 0}`;
      const along = (k.x - geo.x[g]) * geo.tx[g] + (k.y - geo.y[g]) * geo.ty[g];
      if (g !== undefined && along > -90 && along < -60 && !knocked.has(key)) {
        knocked.add(key); // shoved sideways past the old 138-unit reach of the gate
        const side = knocked.size % 2 ? 1 : -1, off = side * (geo.halfWidth + 110);
        k.x += -geo.ty[g] * off; k.y += geo.tx[g] * off;
      }
      stepRace(world, IDLE, 1 / 120);
    }
    assert.ok(k.finished, `knocked kart finished course ${trackIndex}`);
    assert.ok(knocked.size >= 3, 'it was knocked at the gates');
  }
});

test('one key press acts exactly once, whatever the number of sim steps in its frame', () => {
  const on = {};
  globalThis.window = { addEventListener: (type, fn) => { on[type] = fn; } };
  installInput({ addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1, height: 1 }), width: 1, height: 1 });
  const press = (code) => { on.keydown({ code, key: code, preventDefault() {} }); on.keyup({ code }); };
  for (const steps of [0, 1, 2, 4]) {
    const cam = createCamera3d(null, 'chase');
    let kart = 0, fired = 0;
    const step = () => {
      if (wasPressed('KeyC')) cycleCameraMode(cam);
      if (wasPressed('ArrowDown')) kart++;
      if (readDriverIntent().fire) fired++;
    };
    const frame = (n) => { for (let i = 0; i < n; i++) step(); endInputFrame(n > 0); };
    press('KeyC'); press('ArrowDown'); press('KeyX');
    frame(steps);
    for (let f = 0; f < 3; f++) frame(1);
    assert.equal(cam.mode, 'close', `camera with ${steps} steps`);
    assert.equal(kart, 1, `kart selection with ${steps} steps`);
    assert.equal(fired, 1, `item fire with ${steps} steps`);
  }
});
