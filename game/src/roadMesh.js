// The road on its causeway: surface, kerbs, centre dashes, chequered line and grid boxes.

import { PALETTES } from './config.js';
import { hexToRgb } from './math3d.js';
import { newMesh, pushQuad } from './glKit.js';
import { HEIGHT_SCALE } from './terrainMesh.js';
import { gridSlot } from './trackGeometry.js';

const UP = [0, 1, 0];

export function buildRoadMesh(geo, time, karts) {
  const hw = geo.halfWidth, m = newMesh();
  const road = [...hexToRgb(PALETTES[time].road), 1];
  const at = (i, off, lift) => {
    const j = ((i % geo.n) + geo.n) % geo.n;
    return [geo.x[j] - geo.ty[j] * off, geo.roadH[j] * HEIGHT_SCALE + lift, geo.y[j] + geo.tx[j] * off];
  };
  for (let i = 0; i < geo.n; i++) {
    const j = i + 1;
    for (const [a, b] of [[5 - hw, -hw / 3], [-hw / 3, hw / 3], [hw / 3, hw - 5]]) { // patchy asphalt, the odd puddle
      const t = Math.abs(Math.sin(i * 12.99 + a) * 437.5) % 1, wet = Math.abs(Math.sin(Math.floor(i / 5) * 7.3 + a) * 91.7) % 1 > 0.97;
      pushQuad(m, at(i, a, 0.8), at(j, a, 0.8), at(j, b, 0.8), at(i, b, 0.8), road.map((v, k) => (k < 3 ? v * (wet ? 0.8 : 0.95 + 0.06 * t) : 1)), UP);
    }
    const kerb = Math.floor(i / 3) % 2 ? [0.97, 0.96, 0.93, 1] : [0.9, 0.18, 0.15, 1];
    for (const s of [-1, 1]) pushQuad(m, at(i, s * (hw - 6), 1.4), at(j, s * (hw - 6), 1.4), at(j, s * (hw + 6), 1.0), at(i, s * (hw + 6), 1.0), kerb, UP);
    if (Math.floor(i / 4) % 2 === 0) pushQuad(m, at(i, -1.6, 1.1), at(j, -1.6, 1.1), at(j, 1.6, 1.1), at(i, 1.6, 1.1), [0.96, 0.95, 0.9, 1], UP);
  }
  for (let r = 0; r < 3; r++) for (let c = 0; c < 14; c++) {
    const o0 = -hw + 5 + (c * (2 * hw - 10)) / 14, o1 = -hw + 5 + ((c + 1) * (2 * hw - 10)) / 14;
    pushQuad(m, at(r - 1, o0, 1.3), at(r, o0, 1.3), at(r, o1, 1.3), at(r - 1, o1, 1.3), (r + c) % 2 ? [0.08, 0.08, 0.08, 1] : [1, 1, 1, 1], UP);
  }
  // Grid boxes: an open white bracket per slot.
  for (let i = 0; i < karts; i++) {
    const g = gridSlot(geo, i), c = Math.cos(g.heading), s = Math.sin(g.heading);
    const y = geo.roadH[Math.round(((g.s + geo.length) % geo.length) / geo.step) % geo.n] * HEIGHT_SCALE + 1.3;
    const P = (fx, fz) => [g.x + c * fx - s * fz, y, g.y + s * fx + c * fz];
    const bar = (x0, z0, x1, z1) => pushQuad(m, P(x0, z0), P(x1, z0), P(x1, z1), P(x0, z1), [1, 1, 1, 0.9], UP);
    bar(-18, -15.5, 22, -12.5);
    bar(-18, 12.5, 22, 15.5);
    bar(20, -15.5, 23, 15.5);
  }
  return m;
}
