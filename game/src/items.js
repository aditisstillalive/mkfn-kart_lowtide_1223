// The six items and who gets them. Odds slide with race position, so the further back you are the
// stronger the item (no rubber band on speed): the leader draws shields and slicks, the tail draws
// gull dives and tide surges. Using an item hands its effect to the hazard system.

import { giveBoost } from './kart.js';
import { cancelDrift } from './drift.js';
import { spawnKelp, spawnAnchor, spawnGull } from './hazards.js';

export const ITEMS = {
  clam: { name: 'CLAM BOOST', color: '#ffe680', odds: [28, 14], blurb: 'burst of speed (x3 at the back)' },
  kelp: { name: 'KELP SLICK', color: '#3fbf5a', odds: [36, 4], blurb: 'drop a slick that spins the next kart' },
  buoy: { name: 'BUOY SHIELD', color: '#ff6a3d', odds: [30, 6], blurb: 'blocks one hit' },
  anchor: { name: 'ANCHOR DROP', color: '#b8c4d6', odds: [6, 20], blurb: 'lob ahead; ring shows where it lands' },
  gull: { name: 'GULL DIVE', color: '#f4f4f4', odds: [0, 26], blurb: 'a gull hunts the kart ahead' },
  surge: { name: 'TIDE SURGE', color: '#36d6ff', odds: [0, 30], blurb: 'ride a wave, bowl karts over' },
};

export const ITEM_ORDER = ['clam', 'kelp', 'buoy', 'anchor', 'gull', 'surge'];

// place 1..n → normalised back-ness 0..1 → weighted draw.
export function itemOddsForPlace(place, count) {
  const back = count > 1 ? (place - 1) / (count - 1) : 0;
  return ITEM_ORDER.map((id) => {
    const [front, tail] = ITEMS[id].odds;
    return { id, weight: front + (tail - front) * back };
  });
}

export function rollItem(place, count, rng) {
  const odds = itemOddsForPlace(place, count).filter((o) => !(o.id === 'gull' && place === 1));
  const total = odds.reduce((s, o) => s + o.weight, 0);
  let r = rng.next() * total;
  for (const o of odds) {
    r -= o.weight;
    if (r <= 0) return o.id;
  }
  return odds[odds.length - 1].id;
}

export function grantItem(kart, id, count) {
  kart.item = id;
  kart.itemCount = id === 'clam' && kart.place >= Math.ceil(count / 2) + 1 ? 3 : 1;
  kart.rouletteT = 0.7;
}

export function useItem(kart, world) {
  if (!kart.item || kart.rouletteT > 0 || kart.spinT > 0 || kart.itemCooldown > 0) return false;
  const id = kart.item;
  if (id === 'clam') giveBoost(kart, 1.1, 2);
  else if (id === 'kelp') spawnKelp(world, kart);
  else if (id === 'buoy') kart.shield = true;
  else if (id === 'anchor') spawnAnchor(world, kart);
  else if (id === 'gull') spawnGull(world, kart);
  else if (id === 'surge') {
    // The wave takes over: any drift ends without paying out, and must be pressed afresh.
    kart.surgeT = 2.3;
    cancelDrift(kart.drift);
    kart.drift.blocked = true;
  }
  world.events.push({ kind: 'item', id, kart });
  kart.itemCount--;
  if (kart.itemCount <= 0) kart.item = null;
  else kart.itemCooldown = 0.45; // stacked clams: a beat between each
  return true;
}
