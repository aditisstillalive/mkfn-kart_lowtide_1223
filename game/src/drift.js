// Drift with intent: start a drift by holding the drift key into a turn, steer into it to charge
// faster, and release to cash the charge as a boost. Three tiers, each with its own spark colour.

import { DRIFT } from './config.js';

export function createDriftState() {
  return { active: false, dir: 0, charge: 0, tier: 0, hop: 0 };
}

export function tierForCharge(charge) {
  let tier = 0;
  DRIFT.tiers.forEach((t, i) => { if (charge >= t.at) tier = i + 1; });
  return tier;
}

export function tierColor(tier) {
  return tier > 0 ? DRIFT.tiers[tier - 1].color : '#ffffff';
}

// Returns the boost seconds earned when a drift ends this step, else 0.
export function updateDrift(drift, intent, speed, chargeMul, dt) {
  if (!drift.active) {
    if (intent.drift && Math.abs(intent.steer) >= DRIFT.minSteer && speed >= DRIFT.minSpeed && !drift.blocked) {
      drift.active = true;
      drift.dir = Math.sign(intent.steer);
      drift.charge = 0;
      drift.tier = 0;
      drift.hop = 0.12;
    }
    if (!intent.drift) drift.blocked = false;
    return 0;
  }
  drift.hop = Math.max(0, drift.hop - dt);
  if (!intent.drift || speed < DRIFT.minSpeed * 0.6) {
    const earned = drift.tier > 0 ? DRIFT.tiers[drift.tier - 1].boost : 0;
    drift.cashedTier = drift.tier;
    drift.active = false;
    drift.charge = 0;
    drift.tier = 0;
    drift.blocked = intent.drift;
    return earned;
  }
  const into = Math.max(0, intent.steer * drift.dir);
  drift.charge += dt * (0.55 + 0.75 * into) * chargeMul;
  drift.tier = tierForCharge(drift.charge);
  return 0;
}

export function driftTurnRate(drift, steer) {
  return drift.dir * (DRIFT.baseTurn + DRIFT.steerTurn * steer * drift.dir);
}

export function cancelDrift(drift) {
  drift.active = false;
  drift.charge = 0;
  drift.tier = 0;
}
