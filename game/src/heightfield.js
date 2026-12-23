// The tidal flat as a heightfield: seabed ripples, the raised road causeway (dipping into fords),
// sandbar ridges and dunes. Water covers every cell lower than the tide, so this one grid decides
// what is road, sand, shallows or sea on every lap.

import { CELL } from './config.js';
import { WORLD_W, WORLD_H } from './tracks.js';
import { fbm } from './rng.js';

const smooth = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function buildHeightfield(geo, seed) {
  const w = Math.ceil(WORLD_W / CELL), h = Math.ceil(WORLD_H / CELL);
  const height = new Float32Array(w * h);
  const roadDist = new Float32Array(w * h).fill(1e9);
  const roadIdx = new Int32Array(w * h).fill(-1);
  const bar = new Int8Array(w * h); // sandbar id + 1 on a crest cell
  const dune = new Uint8Array(w * h);

  for (let cy = 0; cy < h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const x = cx * CELL, y = cy * CELL;
      const edge = Math.min(x, y, WORLD_W - x, WORLD_H - y);
      const ripple = Math.sin(x * 0.045 + Math.sin(y * 0.011) * 3) * 0.012;
      height[cy * w + cx] = 0.1 + 0.2 * fbm(x / 700, y / 700, seed) + ripple - (1 - smooth(edge / 260)) * 0.1;
    }
  }

  // Stamp the road: nearest centreline distance, kept per cell for surfaces and edges.
  const reach = geo.halfWidth + 60;
  const rc = Math.ceil(reach / CELL);
  for (let i = 0; i < geo.n; i++) {
    const sx = geo.x[i], sy = geo.y[i];
    const c0 = Math.floor(sx / CELL), r0 = Math.floor(sy / CELL);
    for (let cy = Math.max(0, r0 - rc); cy <= Math.min(h - 1, r0 + rc); cy++) {
      for (let cx = Math.max(0, c0 - rc); cx <= Math.min(w - 1, c0 + rc); cx++) {
        const k = cy * w + cx;
        const d = Math.hypot(cx * CELL - sx, cy * CELL - sy);
        if (d < roadDist[k]) { roadDist[k] = d; roadIdx[k] = i; }
      }
    }
  }
  for (let k = 0; k < w * h; k++) {
    if (roadIdx[k] < 0) continue;
    const rh = geo.roadH[roadIdx[k]];
    const d = roadDist[k] - geo.halfWidth;
    const hh = d <= 0 ? rh : rh - smooth(d / 60) * (rh - height[k]);
    if (hh > height[k]) height[k] = hh;
  }

  // Sandbars: a flat crest you can drive at low tide, shoulders that stay wet.
  geo.sandbars.forEach((sb, id) => {
    const xs = sb.path.map((p) => p[0]), ys = sb.path.map((p) => p[1]);
    const minX = Math.max(0, Math.floor((Math.min(...xs) - sb.radius) / CELL)), maxX = Math.min(w - 1, Math.ceil((Math.max(...xs) + sb.radius) / CELL));
    const minY = Math.max(0, Math.floor((Math.min(...ys) - sb.radius) / CELL)), maxY = Math.min(h - 1, Math.ceil((Math.max(...ys) + sb.radius) / CELL));
    for (let cy = minY; cy <= maxY; cy++) {
      for (let cx = minX; cx <= maxX; cx++) {
        const x = cx * CELL, y = cy * CELL;
        let d = Infinity;
        for (let s = 0; s < sb.path.length - 1; s++) d = Math.min(d, distToSegment(x, y, sb.path[s][0], sb.path[s][1], sb.path[s + 1][0], sb.path[s + 1][1]));
        d += (fbm(x / 90, y / 90, seed + 7) - 0.5) * 18;
        if (d > sb.radius) continue;
        const plateau = sb.radius * 0.58;
        const hh = d < plateau ? sb.crest : sb.crest - smooth((d - plateau) / (sb.radius - plateau)) * (sb.crest - 0.08);
        const k = cy * w + cx;
        if (hh > height[k]) height[k] = hh;
        // The whole ridge, shoulders too, belongs to the bar: drowned means drowned edge to edge.
        if (d < sb.radius * 0.9 && roadDist[k] > geo.halfWidth) bar[k] = id + 1;
      }
    }
  });

  // Dunes: grassy islands that never flood and are slow to cross.
  for (const [dx, dy, r] of geo.def.dunes) {
    if (r <= 0) continue;
    const rc2 = Math.ceil(r * 1.3 / CELL);
    const c0 = Math.floor(dx / CELL), r0 = Math.floor(dy / CELL);
    for (let cy = Math.max(0, r0 - rc2); cy <= Math.min(h - 1, r0 + rc2); cy++) {
      for (let cx = Math.max(0, c0 - rc2); cx <= Math.min(w - 1, c0 + rc2); cx++) {
        const x = cx * CELL, y = cy * CELL;
        const k = cy * w + cx;
        if (roadDist[k] < geo.halfWidth + 30) continue;
        const wob = r * (0.8 + 0.4 * fbm(x / 120, y / 120, seed + 31));
        const d = Math.hypot(x - dx, y - dy) / wob;
        if (d >= 1) continue;
        const hh = 0.5 + 0.75 * smooth(1 - d);
        if (hh > height[k]) height[k] = hh;
        if (hh > 1.0) dune[k] = 1;
      }
    }
  }

  return { w, h, cell: CELL, height, roadDist, roadIdx, bar, dune };
}

export function heightAt(field, x, y) {
  const fx = Math.max(0, Math.min(field.w - 1.001, x / field.cell));
  const fy = Math.max(0, Math.min(field.h - 1.001, y / field.cell));
  const ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
  const k = iy * field.w + ix, H = field.height;
  const a = H[k] + (H[k + 1] - H[k]) * tx;
  const b = H[k + field.w] + (H[k + field.w + 1] - H[k + field.w]) * tx;
  return a + (b - a) * ty;
}

export function cellAt(field, x, y) {
  const cx = Math.max(0, Math.min(field.w - 1, Math.round(x / field.cell)));
  const cy = Math.max(0, Math.min(field.h - 1, Math.round(y / field.cell)));
  return cy * field.w + cx;
}
