// AI drivers: chase a lookahead point on the racing line, drift through tight bends to bank boost,
// read the tide gauge like a player (take a sandbar only while it is clear of the water), and fire
// items with a little hesitation. No speed rubber band: an AI's pace is its skill, nothing else.

import { sandbarOpenAt } from './tide.js';

export function createAiBrain(spec, rng) {
  return {
    skill: spec.skill,
    lane: rng.range(-0.35, 0.35),
    nerve: rng.range(0.55, 1.0), // how readily it gambles on a sandbar
    shortcut: null,
    decided: new Set(),
    holdItem: 0,
    stuckT: 0,
    reverseT: 0,
    rng,
  };
}

const wrapAngle = (a) => Math.atan2(Math.sin(a), Math.cos(a));

function pickShortcut(kart, world) {
  const geo = world.geo;
  for (const bar of geo.sandbars) {
    const ahead = (bar.entryIdx - kart.sampleIdx + geo.n) % geo.n;
    if (ahead > 45 || ahead < 2) continue;
    const key = `${bar.name}:${Math.floor(kart.total / geo.length)}`;
    if (kart.ai.decided.has(key)) continue;
    kart.ai.decided.add(key);
    // Margin grows with caution: timid drivers want the bar well clear of the water.
    const margin = 0.02 + (1 - kart.ai.nerve) * 0.08;
    if (!sandbarOpenAt({ crest: bar.crest - margin }, world.tide.level)) continue;
    if (kart.ai.forceShortcut === false) continue;
    if (kart.ai.forceShortcut !== true && kart.ai.rng.next() > 0.35 + kart.ai.nerve * 0.6) continue;
    // Ride the road to the bar mouth, then swing onto the crest: the turn-in is where you drift.
    return { bar, step: 0 };
  }
  return null;
}

export function aiIntent(kart, world, dt) {
  const ai = kart.ai, geo = world.geo;
  const intent = { throttle: 1, brake: 0, steer: 0, drift: false, fire: false };

  if (!ai.shortcut) {
    const sc = pickShortcut(kart, world);
    if (sc) ai.shortcut = sc;
  }

  let tx, ty;
  if (ai.shortcut) {
    const path = ai.shortcut.bar.path;
    const p = path[ai.shortcut.step];
    tx = p[0]; ty = p[1];
    // Arrived, or already past it (the next point is nearer along the way): move on.
    const next = path[ai.shortcut.step + 1];
    const passed = next && (tx - kart.x) * (next[0] - tx) + (ty - kart.y) * (next[1] - ty) < 0;
    if (Math.hypot(tx - kart.x, ty - kart.y) < 110 || passed) {
      ai.shortcut.step++;
      if (ai.shortcut.step >= path.length) ai.shortcut = null;
    }
  }
  if (!ai.shortcut && tx === undefined) {
    const look = Math.round(7 + kart.speed * 0.055);
    const i = (kart.sampleIdx + look) % geo.n;
    const lane = ai.lane * geo.halfWidth * 0.35;
    tx = geo.racingLine.x[i] - geo.ty[i] * lane;
    ty = geo.racingLine.y[i] + geo.tx[i] * lane;
  }

  const want = Math.atan2(ty - kart.y, tx - kart.x);
  const diff = wrapAngle(want - kart.heading);
  intent.steer = Math.max(-1, Math.min(1, diff * 2.6));

  // Drift through bends that need more than a gentle steer; let go once lined up.
  // Never start one onto a point too close to reach, and cash a full charge rather than circle.
  const targetDist = Math.hypot(tx - kart.x, ty - kart.y);
  if (kart.drift.active) intent.drift = Math.abs(diff) > 0.1 && Math.sign(diff) === kart.drift.dir && kart.drift.tier < 3;
  else intent.drift = Math.abs(diff) > 0.38 && kart.speed > 240 && targetDist > 150;
  if (Math.abs(diff) > 1.25 && kart.speed > 220) { intent.brake = 1; intent.throttle = 0; }

  // Unstick: back up and turn away if pinned.
  if (ai.reverseT > 0) {
    ai.reverseT -= dt;
    intent.throttle = 0; intent.brake = 1; intent.steer = -Math.sign(diff) || 1; intent.drift = false;
  } else if (kart.speed < 25 && world.raceTime > 1) {
    ai.stuckT += dt;
    if (ai.stuckT > 1.2) { ai.reverseT = 0.8; ai.stuckT = 0; }
  } else ai.stuckT = 0;

  // Some drivers save their item for the right moment.
  if (kart.item && kart.rouletteT <= 0 && !ai.holdItems) {
    ai.holdItem += dt;
    if (ai.holdItem > 0.6 + ai.nerve * 1.6) { intent.fire = true; ai.holdItem = 0; }
  }
  return intent;
}
