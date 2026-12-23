// The tide: each lap of the race leader sets a new water level from the course's schedule, and the
// sea eases to it over a few seconds. Sandbars open when the water drops below their crest.

import { RACE } from './config.js';

const OPEN_MARGIN = 0.04;

export function createTide(schedule) {
  return { schedule, lap: 0, level: schedule[0], from: schedule[0], to: schedule[0], t: 1, turnedAt: -99, highMark: schedule[0] };
}

export function tideWord(level) {
  if (level < 0.36) return 'LOW TIDE';
  if (level < 0.6) return 'MID TIDE';
  return 'HIGH TIDE';
}

export function setTideLap(tide, lapIndex, now) {
  const lap = Math.max(0, Math.min(tide.schedule.length - 1, lapIndex));
  if (lap === tide.lap) return false;
  tide.lap = lap;
  tide.from = tide.level;
  tide.to = tide.schedule[lap];
  tide.t = 0;
  tide.turnedAt = now;
  return true;
}

export function updateTide(tide, dt) {
  if (tide.t >= 1) return false;
  tide.t = Math.min(1, tide.t + dt / RACE.tideTurnSeconds);
  const e = tide.t * tide.t * (3 - 2 * tide.t);
  tide.level = tide.from + (tide.to - tide.from) * e;
  tide.highMark = Math.max(tide.highMark ?? tide.schedule[0], tide.level);
  return true;
}

export function sandbarOpenAt(bar, level) {
  return level < bar.crest - OPEN_MARGIN;
}

export function sandbarOpen(bar, tide) {
  return sandbarOpenAt(bar, tide.level);
}

// True while the water is rising (flood) rather than falling (ebb).
export function tideRising(tide) {
  return tide.to > tide.from && tide.t < 1;
}
