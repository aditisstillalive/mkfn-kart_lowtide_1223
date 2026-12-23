// Course scenery merged into one seeded mesh: grass and palms on dunes, boats, posts, flags, the
// lighthouse, a pier, a wreck, a crowd on a stand by the start, and the start arch.

import { newMesh, appendMesh, addBox, addCone, pushQuad, pushTri } from './glKit.js';
import { HEIGHT_SCALE } from './terrainMesh.js';
import { heightAt } from './heightfield.js';
import { makeRng } from './rng.js';
import { WORLD_W, WORLD_H } from './tracks.js';

const WOOD = [0.55, 0.38, 0.22], DARK_WOOD = [0.36, 0.24, 0.15], WHITE = [0.96, 0.96, 0.94];

function marram(rng) {
  const m = newMesh(), g = [0.5 + rng.range(-0.05, 0.08), 0.62 + rng.range(-0.06, 0.06), 0.3];
  for (let i = 0; i < 5; i++) {
    const a = rng.range(0, Math.PI * 2), lean = rng.range(3, 7), h = rng.range(9, 15);
    const bx = Math.cos(a) * 2, bz = Math.sin(a) * 2;
    pushTri(m, [bx - 1.2, 0, bz], [bx + 1.2, 0, bz], [bx + Math.cos(a) * lean, h, bz + Math.sin(a) * lean], g.map((v) => v * rng.range(0.85, 1.1)));
  }
  return m;
}

function palm(rng) {
  const m = newMesh(), h = rng.range(42, 60), lean = rng.range(4, 10);
  for (let i = 0; i < 6; i++) {
    const t0 = i / 6, t1 = (i + 1) / 6;
    addCone(m, lean * t0 * t0, 0, h * t0, h * t1, 3.2 - t0, 3.0 - t0, 6, i % 2 ? WOOD : DARK_WOOD);
  }
  const top = [lean, h, 0], leaf = [0.22, 0.6, 0.25];
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + rng.range(-0.2, 0.2), c = Math.cos(a), s = Math.sin(a);
    const mid = [lean + c * 14, h + 3, s * 14], tip = [lean + c * 26, h - 8, s * 26];
    const side = [-s * 5, 0, c * 5];
    pushTri(m, top, [mid[0] + side[0], mid[1], mid[2] + side[2]], mid, leaf);
    pushTri(m, top, mid, [mid[0] - side[0], mid[1], mid[2] - side[2]], leaf.map((v) => v * 0.85));
    pushTri(m, [mid[0] + side[0], mid[1], mid[2] + side[2]], tip, [mid[0] - side[0], mid[1], mid[2] - side[2]], leaf.map((v) => v * 0.92));
  }
  return m;
}

function boat(color) {
  const m = newMesh(), hull = color;
  pushQuad(m, [-22, 6, -9], [18, 6, -9], [26, 8, 0], [-22, 6, 9], WHITE, [0, 1, 0]);
  pushQuad(m, [18, 6, -9], [26, 8, 0], [18, 6, 9], [-22, 6, 9], WHITE, [0, 1, 0]);
  for (const s of [-1, 1]) {
    pushQuad(m, [-22, 0, s * 6], [16, 0, s * 6], [18, 6, s * 9], [-22, 6, s * 9], hull);
    pushTri(m, [16, 0, s * 6], [26, 8, 0], [18, 6, s * 9], hull);
  }
  addBox(m, -22, 3, 0, 1, 6, 18, hull);
  addBox(m, 2, 28, 0, 2, 44, 2, WOOD);
  pushTri(m, [4, 12, 0], [4, 48, 0], [22, 12, 0], [0.98, 0.95, 0.86]);
  pushTri(m, [0, 14, 0], [0, 44, 0], [-16, 14, 0], [0.95, 0.4, 0.3]);
  return m;
}

function wreck() {
  const m = newMesh(), rib = [0.3, 0.22, 0.16];
  for (let i = 0; i < 7; i++) {
    const x = -36 + i * 12, h = 14 + Math.sin(i * 1.3) * 5;
    for (const s of [-1, 1]) addBox(m, x, h / 2, s * (14 - Math.abs(i - 3)), 3, h, 3, rib);
  }
  addBox(m, 0, 2, 0, 84, 4, 6, DARK_WOOD);
  addBox(m, -8, 20, 0, 3, 40, 3, rib);
  addBox(m, -8, 34, 0, 16, 2, 2, rib);
  return m;
}

function lighthouse() {
  const m = newMesh();
  addCone(m, 0, 0, 0, 10, 34, 34, 10, [0.6, 0.55, 0.5]);
  for (let i = 0; i < 6; i++) addCone(m, 0, 0, 10 + i * 22, 32 + i * 22, 20 - i * 1.6, 18.4 - i * 1.6, 10, i % 2 ? [0.86, 0.15, 0.13] : WHITE);
  addCone(m, 0, 0, 142, 146, 17, 17, 10, [0.2, 0.2, 0.22]);
  addCone(m, 0, 0, 146, 162, 9, 9, 10, [1, 0.94, 0.55]);
  addCone(m, 0, 0, 162, 176, 12, 0.1, 10, [0.86, 0.15, 0.13]);
  return m;
}

function post() {
  const m = newMesh();
  addCone(m, 0, 0, 0, 30, 3.5, 3, 6, DARK_WOOD);
  return m;
}

function flag() {
  const m = newMesh();
  addBox(m, 0, 30, 0, 2.5, 60, 2.5, WHITE);
  pushTri(m, [0, 58, 0], [0, 44, 0], [24, 51, 0], [1, 0.82, 0.1]);
  return m;
}

function spectator(rng) {
  const m = newMesh(), shirt = [rng.range(0.2, 1), rng.range(0.2, 1), rng.range(0.2, 1)];
  const skin = rng.pick([[0.96, 0.8, 0.66], [0.78, 0.56, 0.4], [0.5, 0.33, 0.22], [0.9, 0.7, 0.55]]);
  addBox(m, 0, 4, 0, 4, 8, 5, [0.2, 0.25, 0.4]);
  addBox(m, 0, 12, 0, 5, 8, 7, shirt);
  addBox(m, 0, 18.5, 0, 5, 5, 5, skin);
  if (rng.next() < 0.5) addBox(m, 0, 19, rng.pick([-5, 5]), 1.6, 8, 1.6, skin); // a waving arm
  if (rng.next() < 0.3) addBox(m, 0, 21.5, 0, 6.5, 1.6, 6.5, [1, 0.9, 0.3]); // sun hat
  return m;
}

// Pillars and a banner beam over the line; its lamps are drawn live.
function startArchFrame(geo) {
  const hw = geo.halfWidth + 14;
  const m = newMesh(), y0 = geo.roadH[0] * HEIGHT_SCALE;
  const p = (off, y) => [geo.x[0] - geo.ty[0] * off, y0 + y, geo.y[0] + geo.tx[0] * off];
  const yaw = -Math.atan2(geo.ty[0], geo.tx[0]);
  const pillar = newMesh();
  addBox(pillar, 0, 36, 0, 12, 72, 12, [0.15, 0.18, 0.22]);
  addBox(pillar, 0, 36, 0, 13, 8, 13, [0.98, 0.84, 0.12]);
  for (const s of [-1, 1]) appendMesh(m, pillar, ...p(s * hw, 0), yaw);
  const beam = newMesh();
  addBox(beam, 0, 0, 0, 20, 20, hw * 2 + 12, [0.12, 0.14, 0.18]);
  addBox(beam, 0, 0, 0, 21, 12, hw * 2 - 10, [0.98, 0.84, 0.12]);
  appendMesh(m, beam, ...p(0, 78), yaw);
  return m;
}

// The five start lamps on the beam, in world space.
export function startLightSpots(geo) {
  const y = geo.roadH[0] * HEIGHT_SCALE + 92;
  return [-2, -1, 0, 1, 2].map((i) => ({ x: geo.x[0] - geo.ty[0] * i * 26, y, z: geo.y[0] + geo.tx[0] * i * 26, yaw: -Math.atan2(geo.ty[0], geo.tx[0]) }));
}

export function buildPropsMesh(world) {
  const { geo, field, track } = world;
  const rng = makeRng(track.id.length * 97 + 13);
  const out = newMesh();
  const ground = (x, z) => heightAt(field, x, z) * HEIGHT_SCALE;
  const offRoad = (x, z, d) => field.roadDist[Math.floor(z / field.cell) * field.w + Math.floor(x / field.cell)] > d;
  // Grass and palms wherever the sand rises into dunes.
  for (let tries = 0, grass = 0, palms = 0; tries < 30000 && (grass < 520 || palms < 16); tries++) {
    const x = rng.range(20, WORLD_W - 20), z = rng.range(20, WORLD_H - 20), h = heightAt(field, x, z);
    if (h < 0.98 || !offRoad(x, z, geo.halfWidth + 24)) continue;
    if (palms < 16 && h > 1.08 && rng.next() < 0.08) { appendMesh(out, palm(rng), x, ground(x, z) - 1, z, rng.range(0, 6.3)); palms++; }
    else if (grass < 520) { appendMesh(out, marram(rng), x, ground(x, z) - 0.5, z, rng.range(0, 6.3), rng.range(0.9, 1.4)); grass++; }
  }
  for (const p of track.props) {
    const y = ground(p.x, p.y);
    if (p.kind === 'boat') appendMesh(out, boat(rng.pick([[0.2, 0.45, 0.8], [0.85, 0.3, 0.2], [0.15, 0.6, 0.5]])), p.x, Math.max(y, 0.5 * HEIGHT_SCALE) - 2, p.y, -(p.a || 0), 1.3);
    if (p.kind === 'post') appendMesh(out, post(), p.x, y, p.y);
    if (p.kind === 'flag') appendMesh(out, flag(), p.x, y, p.y);
    if (p.kind === 'lighthouse') appendMesh(out, lighthouse(), p.x, y - 2, p.y, 0, 0.85);
  }
  // The crowd and pier stand on the far side of the start straight, so they never hide the road.
  const away = -Math.sign(geo.tx[0]) || 1;
  // A tiered wooden stand: one plank step per row, on posts down to the sand or the sea floor.
  for (let i = -26; i < 14; i++) {
    if (Math.abs(i) < 3) continue; // gap for the arch pillar
    const j = (i + geo.n) % geo.n, face = -Math.atan2(-geo.tx[j] * away, geo.ty[j] * away);
    const base = geo.roadH[j] * HEIGHT_SCALE - 2;
    for (let row = 0; row < 3; row++) {
      const off = away * (geo.halfWidth + 26 + row * 11);
      const x = geo.x[j] - geo.ty[j] * off, z = geo.y[j] + geo.tx[j] * off, deck = base + row * 6;
      const step = newMesh(), drop = deck - Math.min(ground(x, z), base) + 4;
      addBox(step, 0, -1.5, 0, 11, 3, 10, row % 2 ? WOOD : DARK_WOOD);
      if (i % 4 === 0) addBox(step, 0, -drop / 2, 0, 2.5, drop, 2.5, DARK_WOOD);
      appendMesh(out, step, x, deck, z, face);
      if (rng.next() < 0.25) continue;
      appendMesh(out, spectator(rng), x + rng.range(-2, 2), deck, z, face);
    }
  }
  // The pier runs from the road's edge out over the water.
  const pj = Math.floor(geo.n * 0.05);
  for (let k = 0; k < 22; k++) {
    const off = away * (geo.halfWidth + 16 + k * 14);
    const x = geo.x[pj] - geo.ty[pj] * off, z = geo.y[pj] + geo.tx[pj] * off;
    const plank = newMesh();
    addBox(plank, 0, 0, 0, 30, 2, 13, k % 2 ? WOOD : DARK_WOOD);
    for (const s of [-1, 1]) addBox(plank, 0, -30, s * 13, 3, 60, 3, DARK_WOOD);
    appendMesh(out, plank, x, Math.max(0.86 * HEIGHT_SCALE, Math.min(ground(x, z), geo.roadH[pj] * HEIGHT_SCALE) + 1), z, -Math.atan2(geo.tx[pj] * away, -geo.ty[pj] * away));
  }
  // The wreck: the lowest open flat well away from the road.
  let best = null;
  for (let t = 0; t < 4000; t++) {
    const x = rng.range(300, WORLD_W - 300), z = rng.range(300, WORLD_H - 300), h = heightAt(field, x, z);
    if (offRoad(x, z, 230) && h > 0.18 && h < 0.3 && (!best || Math.abs(x - WORLD_W / 2) < Math.abs(best.x - WORLD_W / 2))) best = { x, z };
  }
  if (best) appendMesh(out, wreck(), best.x, ground(best.x, best.z) - 3, best.z, 0.7);
  appendMesh(out, startArchFrame(geo));
  return out;
}
