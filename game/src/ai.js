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

// Distance along a polyline to the point nearest (x, y), and the polyline's length.
function alongPath(path, x, y) {
  let best = Infinity, s = 0, run = 0;
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1], dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy);
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (len * len)));
    const d = Math.hypot(ax + dx * t - x, ay + dy * t - y);
    if (d < best) { best = d; s = run + t * len; }
    run += len;
  }
  return { s, total: run, off: best };
}

// Which way a bar's crest bends: +1 clockwise (right), -1 left, 0 straight.
function barBend(path) {
  if (path.length < 3) return 0;
  const [a, b, c] = path;
  return Math.sign((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]));
}

function pointAlong(path, s) {
  for (let i = 0; i < path.length - 1; i++) {
    const [ax, ay] = path[i], [bx, by] = path[i + 1], len = Math.hypot(bx - ax, by - ay);
    if (s <= len || i === path.length - 2) { const t = Math.min(1, s / len); return [ax + (bx - ax) * t, ay + (by - ay) * t]; }
    s -= len;
  }
  return path[path.length - 1];
}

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
    if (kart.ai.rng.next() > 0.35 + kart.ai.nerve * 0.6) continue;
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

  // Give up a shortcut if the tide drowns the bar before we are on it, or a hit knocks us past its exit.
  if (ai.shortcut) {
    const bar = ai.shortcut.bar;
    const pastExit = (kart.sampleIdx - bar.exitIdx + geo.n) % geo.n;
    if ((ai.shortcut.step === 0 && !sandbarOpenAt(bar, world.tide.level)) || (pastExit > 0 && pastExit < geo.n * 0.25)) ai.shortcut = null;
  }

  let tx, ty;
  if (ai.shortcut && ai.shortcut.step === 0) {
    // Ride the road to the bar mouth; once there (or past it), follow the crest.
    const [mx, my] = ai.shortcut.bar.path[0], [nx, ny] = ai.shortcut.bar.path[1];
    tx = mx; ty = my;
    const d = Math.hypot(mx - kart.x, my - kart.y);
    // Brake for a sharp turn-in, so we land on the crest instead of sliding past it into the water.
    if (d < 260 && kart.speed > 290 && Math.abs(wrapAngle(Math.atan2(ny - my, nx - mx) - kart.heading)) > 0.7) intent.brake = 1, intent.throttle = 0;
    if (d < 170 || (mx - kart.x) * (nx - mx) + (my - kart.y) * (ny - my) < 0) ai.shortcut.step = 1;
  }
  if (ai.shortcut && ai.shortcut.step > 0) {
    // Pure pursuit along the crest: aim a fixed distance ahead of our nearest point on it.
    const along = alongPath(ai.shortcut.bar.path, kart.x, kart.y);
    if (along.s > along.total - 40) ai.shortcut = null;
    else {
      [tx, ty] = pointAlong(ai.shortcut.bar.path, along.s + 150);
      ai.shortcut.step = along.s > along.total / 2 ? 2 : 1;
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
  // On a bar, carry the drift from the turn-in along the crest (counter-steering) until it pays a tier.
  const onCrest = ai.shortcut && ai.shortcut.step > 0 && alongPath(ai.shortcut.bar.path, kart.x, kart.y).off < ai.shortcut.bar.radius;
  const carry = onCrest && kart.drift.tier < 2 && Math.abs(diff) < 0.7;
  if (kart.drift.active) intent.drift = carry || (Math.abs(diff) > 0.1 && Math.sign(diff) === kart.drift.dir && kart.drift.tier < 3);
  else if (ai.shortcut && ai.shortcut.step === 0) intent.drift = false; // brake and grip into the mouth
  else if (onCrest && kart.speed > 240) {
    // Flick into a drift along the bar, leaning the way it bends.
    intent.drift = true;
    const bend = barBend(ai.shortcut.bar.path) || Math.sign(diff) || 1;
    intent.steer = bend * Math.max(0.3, Math.abs(intent.steer));
  } else intent.drift = Math.abs(diff) > 0.38 && kart.speed > 240 && targetDist > 150;
  if (Math.abs(diff) > 1.25 && kart.speed > 220) { intent.brake = 1; intent.throttle = 0; }
  // Lift for a hairpin coming up, so the kart doesn't slide wide off the causeway into the sea.
  if (!ai.shortcut) {
    const i0 = kart.sampleIdx, i1 = (i0 + 34) % geo.n, i2 = (i0 + 60) % geo.n;
    const bend = Math.max(Math.abs(wrapAngle(Math.atan2(geo.ty[i1], geo.tx[i1]) - Math.atan2(geo.ty[i0], geo.tx[i0]))), Math.abs(wrapAngle(Math.atan2(geo.ty[i2], geo.tx[i2]) - Math.atan2(geo.ty[i0], geo.tx[i0]))));
    if (bend > 1.2 && kart.speed > 460 - bend * 90) intent.throttle = 0;
    if (bend > 1.6 && kart.speed > 420 - bend * 90) intent.brake = 1;
  }
  if (intent.brake) intent.throttle = 0;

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
