// The sea: a sheet on the terrain grid carrying each vertex's ground height and sandbar id (the
// water shader turns those into depth, foam and breakers at the current tide), plus a wide skirt of
// open sea around the course.

import { gridSize, GRID_STEP } from './terrainMesh.js';

export function buildWaterSheet(field) {
  const { gw, gh } = gridSize(field);
  const xz = new Float32Array(gw * gh * 2), ground = new Float32Array(gw * gh), bar = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    const v = j * gw + i, c = j * GRID_STEP * field.w + i * GRID_STEP;
    xz[v * 2] = i * GRID_STEP * field.cell; xz[v * 2 + 1] = j * GRID_STEP * field.cell;
    ground[v] = field.height[c];
    bar[v] = field.bar[c];
  }
  return { xz, ground, bar };
}

// Eight quads of deep sea framing the course out to the horizon.
export function buildSeaSkirt(field) {
  const W = (gridSize(field).gw - 1) * GRID_STEP * field.cell, H = (gridSize(field).gh - 1) * GRID_STEP * field.cell, P = 6000;
  const xs = [-P, 0, W, W + P], zs = [-P, 0, H, H + P];
  const xz = [], idx = [];
  for (const z of zs) for (const x of xs) xz.push(x, z);
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    if (i === 1 && j === 1) continue;
    const a = j * 4 + i;
    idx.push(a, a + 4, a + 1, a + 1, a + 4, a + 5);
  }
  return { xz: new Float32Array(xz), ground: new Float32Array(16).fill(-1), bar: new Float32Array(16), idx: new Uint32Array(idx) };
}
