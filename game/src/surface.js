// What a wheel is on, right now: packed road, kerb, hard sandbar crest, wet sand, soft sand,
// shallows or deep water. Decided from the heightfield against the current tide level.

import { SURFACES } from './config.js';
import { heightAt, cellAt } from './heightfield.js';
import { sandbarOpenAt } from './tide.js';

export function surfaceKindAt(world, x, y) {
  const field = world.field;
  const k = cellAt(field, x, y);
  const h = heightAt(field, x, y);
  const water = world.tide.level;
  const depth = water - h;
  // A sandbar crest obeys the same rule the HUD shows: OPEN is hard sand, DROWNED is deep water
  // (the channel over a drowned bar runs fast and deep, so it is never a profitable cut).
  const barId = field.bar[k];
  if (barId) {
    const bar = world.geo.sandbars[barId - 1];
    if (sandbarOpenAt(bar, water)) return depth > 0 ? 'shallow' : h > bar.crest - 0.03 ? 'hard' : 'wet';
    return depth > 0 ? 'deep' : 'wet';
  }
  if (depth > 0.13) return 'deep';
  if (depth > 0) return 'shallow';
  if (field.dune[k]) return 'dune';
  const rd = field.roadDist[k];
  const hw = world.geo.halfWidth;
  if (rd <= hw - 9) return 'road';
  if (rd <= hw + 2) return 'kerb';
  if (-depth < 0.07) return 'wet';
  return 'soft';
}

export function surfaceAt(world, x, y) {
  return SURFACES[surfaceKindAt(world, x, y)];
}
