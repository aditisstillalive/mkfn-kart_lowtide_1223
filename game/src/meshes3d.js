// Geometry for the tilted view, built from the same data the race runs on: a terrain mesh from the
// heightfield, the road ribbon with kerbs on its causeway, a water grid whose depth attribute is
// re-filled from the tide level, and low-poly karts, marker poles, item boxes and hazards.
// GL axes: x = world x, y = height, z = world y.

import { createMeshBuilder, hexToRgb } from './gl3d.js';
import { PALETTES } from './renderTerrain.js';
import { fbm } from './rng.js';
import { WORLD_W, WORLD_H } from './tracks.js';

export const HEIGHT_SCALE = 80;
const TERRAIN_STEP = 2; // heightfield cells per terrain vertex

const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function buildTerrainMesh(world) {
  const { field } = world;
  const pal = PALETTES[world.track.time];
  const sand = pal.sand.map((v) => v / 255), dune = pal.dune.map((v) => v / 255), wetBed = pal.wet.map((v) => v / 255);
  const gw = Math.floor((field.w - 1) / TERRAIN_STEP) + 1, gh = Math.floor((field.h - 1) / TERRAIN_STEP) + 1;
  const pos = new Float32Array(gw * gh * 3), nrm = new Float32Array(gw * gh * 3), col = new Float32Array(gw * gh * 4);
  const H = (cx, cy) => field.height[Math.min(field.h - 1, Math.max(0, cy)) * field.w + Math.min(field.w - 1, Math.max(0, cx))];
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const cx = i * TERRAIN_STEP, cy = j * TERRAIN_STEP, v = j * gw + i;
      const x = cx * field.cell, z = cy * field.cell, h = H(cx, cy);
      pos.set([x, h * HEIGHT_SCALE, z], v * 3);
      const dx = (H(cx + 1, cy) - H(cx - 1, cy)) * HEIGHT_SCALE / (2 * field.cell);
      const dz = (H(cx, cy + 1) - H(cx, cy - 1)) * HEIGHT_SCALE / (2 * field.cell);
      const l = Math.hypot(dx, 1, dz);
      nrm.set([-dx / l, 1 / l, -dz / l], v * 3);
      const n = fbm(x / 140, z / 140, 9, 3);
      let c = sand.map((s) => s * (0.9 + 0.16 * n));
      const tDune = Math.max(0, Math.min(1, (h - 0.95) / 0.2)) * (0.6 + 0.4 * n);
      if (tDune > 0) c = lerp3(c, dune, tDune);
      const low = Math.max(0, Math.min(1, (0.4 - h) / 0.2));
      if (low > 0) c = lerp3(c, wetBed, low * 0.55);
      col.set([c[0], c[1], c[2], 1], v * 4);
    }
  }
  const idx = new Uint32Array((gw - 1) * (gh - 1) * 6);
  let k = 0;
  for (let j = 0; j < gh - 1; j++) for (let i = 0; i < gw - 1; i++) {
    const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  return { pos, nrm, col, idx };
}

function pushQuad(m, p0, p1, p2, p3, color, normal = [0, 1, 0]) {
  for (const p of [p0, p1, p2, p0, p2, p3]) { m.pos.push(p[0], p[1], p[2]); m.nrm.push(...normal); m.col.push(...color); }
}

// The packed road on its causeway, red/white kerbs on both edges and a dashed centre line.
export function buildRoadMesh(world) {
  const geo = world.geo, hw = geo.halfWidth, m = createMeshBuilder();
  const road = hexToRgb(PALETTES[world.track.time].road);
  const at = (i, off, lift) => {
    const j = (i + geo.n) % geo.n;
    return [geo.x[j] - geo.ty[j] * off, geo.roadH[j] * HEIGHT_SCALE + lift, geo.y[j] + geo.tx[j] * off];
  };
  for (let i = 0; i < geo.n; i++) {
    const j = i + 1;
    pushQuad(m, at(i, -hw + 5, 0.8), at(j, -hw + 5, 0.8), at(j, hw - 5, 0.8), at(i, hw - 5, 0.8), [...road, 1]);
    const kerb = Math.floor(i / 3) % 2 ? [0.97, 0.96, 0.93, 1] : [0.91, 0.2, 0.17, 1];
    for (const s of [-1, 1]) {
      pushQuad(m, at(i, s * (hw - 6), 1.0), at(j, s * (hw - 6), 1.0), at(j, s * (hw + 7), 1.0), at(i, s * (hw + 7), 1.0), kerb);
    }
    if (Math.floor(i / 4) % 2 === 0) pushQuad(m, at(i, -1.6, 1.1), at(j, -1.6, 1.1), at(j, 1.6, 1.1), at(i, 1.6, 1.1), [1, 1, 1, 0.75]);
  }
  // Chequered start/finish band.
  for (let r = 0; r < 3; r++) for (let c = 0; c < 16; c++) {
    const o0 = -hw + (c * 2 * hw) / 16, o1 = -hw + ((c + 1) * 2 * hw) / 16;
    const color = (r + c) % 2 ? [0.08, 0.08, 0.08, 1] : [1, 1, 1, 1];
    const i0 = r - 1;
    pushQuad(m, at(i0, o0, 1.3), at(i0 + 1, o0, 1.3), at(i0 + 1, o1, 1.3), at(i0, o1, 1.3), color);
  }
  return m;
}

// Water: a grid over the world plus a wide skirt; its per-vertex depth is refreshed from the tide.
export function buildWaterMesh(world) {
  const step = 8, pad = 2400;
  const xs = [], zs = [];
  for (let x = -pad; x <= WORLD_W + pad; x += x < 0 || x >= WORLD_W ? 400 : step) xs.push(x);
  for (let z = -pad; z <= WORLD_H + pad; z += z < 0 || z >= WORLD_H ? 400 : step) zs.push(z);
  const pos = new Float32Array(xs.length * zs.length * 3);
  zs.forEach((z, j) => xs.forEach((x, i) => pos.set([x, 0, z], (j * xs.length + i) * 3)));
  const idx = new Uint32Array((xs.length - 1) * (zs.length - 1) * 6);
  let k = 0;
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) {
    const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1;
    idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
  }
  return { xs, zs, pos, idx, depth: new Float32Array(xs.length * zs.length) };
}

// Box with per-face normals, centred at (cx, cy, cz) in model space (x forward, y up, z right).
export function addBox(m, cx, cy, cz, sx, sy, sz, color) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  const c = [...color, 1].slice(0, 4);
  pushQuad(m, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], c, [0, 1, 0]);
  pushQuad(m, [x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], c, [0, -1, 0]);
  pushQuad(m, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], c, [1, 0, 0]);
  pushQuad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], c, [-1, 0, 0]);
  pushQuad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], c, [0, 0, 1]);
  pushQuad(m, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], c, [0, 0, -1]);
}

// A low-poly kart: chassis and nose in the driver's colour, side pods, four wheels, spoiler,
// a driver with torso and helmet.
export function buildKartMesh(spec) {
  const m = createMeshBuilder();
  const body = hexToRgb(spec.color), trim = hexToRgb(spec.trim);
  const dark = body.map((v) => v * 0.6);
  addBox(m, 0, 4.5, 0, 26, 4, 15, body);
  addBox(m, 13, 4, 0, 8, 3, 11, body);
  addBox(m, 2, 5.5, -8, 14, 3, 3, dark);
  addBox(m, 2, 5.5, 8, 14, 3, 3, dark);
  addBox(m, -14, 10, 0, 3, 2, 18, trim);
  addBox(m, -14, 7.5, -6, 2, 5, 2, dark);
  addBox(m, -14, 7.5, 6, 2, 5, 2, dark);
  for (const [wx, wz, w] of [[-9, -10, 9], [-9, 10, 9], [10, -9.5, 7], [10, 9.5, 7]]) addBox(m, wx, 4, wz, w, w, 5, [0.1, 0.1, 0.12]);
  addBox(m, -3, 10, 0, 7, 7, 8, trim);
  addBox(m, -2, 16, 0, 7.5, 7, 7.5, [0.97, 0.97, 0.97]);
  addBox(m, 1.2, 16.5, 0, 2.2, 3, 6.6, [0.1, 0.12, 0.16]);
  addBox(m, -2, 19.8, 0, 7.6, 0.8, 2, body);
  return m;
}

export function buildPickupMesh() {
  const m = createMeshBuilder();
  addBox(m, 0, 0, 0, 20, 20, 20, [0.22, 0.86, 0.82]);
  addBox(m, 0, 10.3, 0, 21, 1, 21, [0.85, 1, 0.98]);
  addBox(m, 0, -10.3, 0, 21, 1, 21, [0.85, 1, 0.98]);
  return m;
}

export function buildPoleMesh(color) {
  const m = createMeshBuilder();
  addBox(m, 0, 14, 0, 4, 28, 4, color);
  addBox(m, 0, 29, 0, 6, 3, 6, [1, 1, 1]);
  return m;
}

export function buildAnchorMesh() {
  const m = createMeshBuilder(), c = [0.55, 0.6, 0.68];
  addBox(m, 0, 12, 0, 4, 24, 4, c);
  addBox(m, 0, 19, 0, 16, 3, 3, c);
  addBox(m, 0, 1, 0, 22, 3, 4, c);
  addBox(m, -10, 4, 0, 3, 7, 4, c);
  addBox(m, 10, 4, 0, 3, 7, 4, c);
  return m;
}

export function buildGullMesh() {
  const m = createMeshBuilder();
  addBox(m, 0, 0, 0, 12, 4, 5, [0.97, 0.97, 0.97]);
  addBox(m, 0, 2, -11, 6, 1.5, 18, [0.95, 0.95, 0.95]);
  addBox(m, 0, 2, 11, 6, 1.5, 18, [0.95, 0.95, 0.95]);
  addBox(m, -1, 2.5, -20, 5, 1.5, 4, [0.15, 0.15, 0.18]);
  addBox(m, -1, 2.5, 20, 5, 1.5, 4, [0.15, 0.15, 0.18]);
  addBox(m, 7, 0, 0, 3, 2, 2, [1, 0.7, 0]);
  return m;
}

// A flat ring (optionally dashed) lying at height y around (x, z).
export function buildRing(x, y, z, r0, r1, color, dashes = 0) {
  const m = createMeshBuilder(), n = 48;
  for (let i = 0; i < n; i++) {
    if (dashes && Math.floor(i / (n / dashes / 2)) % 2) continue;
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r) => [x + Math.cos(a) * r, y, z + Math.sin(a) * r];
    pushQuad(m, p(a0, r0), p(a0, r1), p(a1, r1), p(a1, r0), color);
  }
  return m;
}

export function buildDisc(x, y, z, rx, rz, color) {
  const m = createMeshBuilder(), n = 28;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    for (const p of [[x, y, z], [x + Math.cos(a0) * rx, y, z + Math.sin(a0) * rz], [x + Math.cos(a1) * rx, y, z + Math.sin(a1) * rz]]) {
      m.pos.push(...p); m.nrm.push(0, 1, 0); m.col.push(...color);
    }
  }
  return m;
}
