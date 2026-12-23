// Rule checks for LOWTIDE's simulation, run with `npm test` (node --test): laps and checkpoint gates,
// the tide's effect on sandbars, and the item rules. No browser needed; the race runs headless.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRace, stepRace } from '../game/src/race.js';
import { sandbarOpenAt } from '../game/src/tide.js';
import { surfaceKindAt } from '../game/src/surface.js';
import { rollItem, itemOddsForPlace, useItem } from '../game/src/items.js';
import { giveBoost } from '../game/src/kart.js';
import { makeRng } from '../game/src/rng.js';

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
