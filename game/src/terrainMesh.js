// The sand mesh: a vertex every two heightfield cells, coloured sand to dune grass with a damp band,
// on the same grid as the water sheet so the shoreline is exact.

import { PALETTES } from './config.js';
import { fbm } from './rng.js';

export const HEIGHT_SCALE = 80;
export const GRID_STEP = 2; // heightfield cells per vertex

export function gridSize(field) {
  return { gw: Math.floor((field.w - 1) / GRID_STEP) + 1, gh: Math.floor((field.h - 1) / GRID_STEP) + 1 };
}

// Grid triangles laid out tile by tile, each tile with its index range and box, to draw only those in view.
const TILE = 24;
export function gridIndices(gw, gh, spacing) {
  const idx = new Uint32Array((gw - 1) * (gh - 1) * 6), tiles = [];
  let k = 0;
  for (let tj = 0; tj < gh - 1; tj += TILE) for (let ti = 0; ti < gw - 1; ti += TILE) {
    const start = k, i1 = Math.min(gw - 1, ti + TILE), j1 = Math.min(gh - 1, tj + TILE);
    for (let j = tj; j < j1; j++) for (let i = ti; i < i1; i++) {
      const a = j * gw + i, b = a + 1, c = a + gw, d = c + 1;
      idx[k++] = a; idx[k++] = c; idx[k++] = b; idx[k++] = b; idx[k++] = c; idx[k++] = d;
    }
    tiles.push({ start, count: k - start, box: [ti * spacing, -12, tj * spacing, i1 * spacing, 200, j1 * spacing] });
  }
  return { idx, tiles };
}

const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

export function buildTerrainMesh(field, time, idx) {
  const pal = PALETTES[time];
  const sand = pal.sand.map((v) => v / 255), dune = pal.dune.map((v) => v / 255), wet = pal.wet.map((v) => v / 255);
  const { gw, gh } = gridSize(field);
  const pos = new Float32Array(gw * gh * 3), nrm = new Float32Array(gw * gh * 3), col = new Float32Array(gw * gh * 4);
  const raw = (cx, cy) => field.height[Math.min(field.h - 1, Math.max(0, cy)) * field.w + Math.min(field.w - 1, Math.max(0, cx))];
  // Heights averaged over a 3 x 3 cell patch, so dune rims and bank edges come out smooth.
  const H = (cx, cy) => (raw(cx - 1, cy - 1) + raw(cx, cy - 1) + raw(cx + 1, cy - 1) + raw(cx - 1, cy) + raw(cx, cy) + raw(cx + 1, cy) + raw(cx - 1, cy + 1) + raw(cx, cy + 1) + raw(cx + 1, cy + 1)) / 9;
  for (let j = 0; j < gh; j++) {
    for (let i = 0; i < gw; i++) {
      const cx = i * GRID_STEP, cy = j * GRID_STEP, v = j * gw + i;
      const x = cx * field.cell, z = cy * field.cell, h = H(cx, cy);
      pos[v * 3] = x; pos[v * 3 + 1] = h * HEIGHT_SCALE; pos[v * 3 + 2] = z;
      const dx = (H(cx + 1, cy) - H(cx - 1, cy)) * HEIGHT_SCALE / (2 * field.cell);
      const dz = (H(cx, cy + 1) - H(cx, cy - 1)) * HEIGHT_SCALE / (2 * field.cell);
      const l = Math.hypot(dx, 1, dz);
      nrm[v * 3] = -dx / l; nrm[v * 3 + 1] = 1 / l; nrm[v * 3 + 2] = -dz / l;
      const n = fbm(x / 120, z / 120, 9, 3);
      let c = sand.map((s) => s * (0.9 + 0.17 * n));
      const grass = Math.max(0, Math.min(1, (h - 0.95) / 0.2)) * (0.55 + 0.45 * n);
      if (grass > 0) c = mix3(c, dune, grass);
      const damp = Math.max(0, Math.min(1, (0.42 - h) / 0.22));
      if (damp > 0) c = mix3(c, wet, damp * 0.5);
      col[v * 4] = c[0]; col[v * 4 + 1] = c[1]; col[v * 4 + 2] = c[2]; col[v * 4 + 3] = 1;
    }
  }
  return { pos, nrm, col, idx };
}
