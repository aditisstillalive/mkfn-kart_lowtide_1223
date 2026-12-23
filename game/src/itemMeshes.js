// Pieces drawn many times a frame: item box, anchor, gull, bar poles, lamps, flame, discs.

import { newMesh, addBox, addCone, pushQuad, pushTri } from './glKit.js';

const UP = [0, 1, 0];

export function itemBox() {
  // A 13-unit glass cube, white rims and a plus on every face.
  const m = newMesh(), glass = [0.2, 0.8, 0.82, 0.92], rim = [0.9, 1, 0.98, 1], E = 6.7;
  addBox(m, 0, 0, 0, 13, 13, 13, glass);
  for (const a of [-E, E]) for (const b of [-E, E]) {
    addBox(m, 0, a, b, 14, 1.2, 1.2, rim);
    addBox(m, a, b, 0, 1.2, 1.2, 14, rim);
    addBox(m, a, 0, b, 1.2, 14, 1.2, rim);
  }
  const W = 13.6, L = 8, T = 2.2;
  addBox(m, 0, 0, 0, W, L, T, rim); addBox(m, 0, 0, 0, W, T, L, rim);
  addBox(m, 0, 0, 0, L, W, T, rim); addBox(m, 0, 0, 0, T, W, L, rim);
  addBox(m, 0, 0, 0, L, T, W, rim); addBox(m, 0, 0, 0, T, L, W, rim);
  return m;
}

export function anchor() {
  const m = newMesh(), c = [0.5, 0.56, 0.64];
  addBox(m, 0, 13, 0, 4, 24, 4, c);
  addBox(m, 0, 21, 0, 16, 3, 3, c);
  addCone(m, 0, 0, 25, 27, 3.5, 3.5, 8, c);
  addBox(m, 0, 2, 0, 24, 3, 4, c);
  addBox(m, -11, 5, 0, 3, 8, 4, c);
  addBox(m, 11, 5, 0, 3, 8, 4, c);
  return m;
}

export function gull() {
  const m = newMesh(), white = [0.97, 0.97, 0.97], grey = [0.72, 0.75, 0.8], tip = [0.12, 0.12, 0.15];
  addBox(m, 0, 0, 0, 14, 5, 6, white);
  addBox(m, 9, 1, 0, 5, 4, 4.5, white);
  addBox(m, 13, 0.5, 0, 4, 1.4, 1.6, [1, 0.7, 0.05]);
  addBox(m, -9, 0.5, 0, 6, 1.4, 6, grey);
  for (const s of [-1, 1]) {
    pushQuad(m, [4, 1.5, s * 3], [-4, 1.5, s * 3], [-3, 5.5, s * 14], [3, 5.5, s * 14], grey, UP);
    pushQuad(m, [3, 5.5, s * 14], [-3, 5.5, s * 14], [-1, 3, s * 24], [1.5, 3, s * 24], white, UP);
    pushTri(m, [1.5, 3, s * 24], [-1, 3, s * 24], [0.5, 2.5, s * 27], tip, UP);
  }
  return m;
}

export function markerPole(color) {
  const m = newMesh();
  addBox(m, 0, 15, 0, 4, 30, 4, color);
  addBox(m, 0, 31.5, 0, 6.5, 3, 6.5, [1, 1, 1]);
  addBox(m, 4.5, 26, 0, 7, 5, 0.8, color);
  return m;
}

export function chevron() {
  const m = newMesh(), c = [0.98, 0.97, 0.9, 1];
  for (const k of [-1, 1]) pushQuad(m, [0, 0, 9], [k * 13, 0, -5], [k * 13, 0, -11], [0, 0, 3], c, UP);
  return m;
}

export function lamp(color) {
  const m = newMesh();
  addBox(m, 0, 0, 0, 14, 8, 16, [0.1, 0.1, 0.12]);
  addBox(m, 0, 4.6, 0, 11, 2, 13, color);
  for (const x of [-7.3, 7.3]) addBox(m, x, 0, 0, 1, 6, 12, color); // faces both ways along the road
  return m;
}

// A flame cone pointing backwards (−x), base at the origin.
export function flame() {
  const m = newMesh();
  const ring = (r, x, n = 8) => Array.from({ length: n }, (_, i) => [x, Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);
  const base = ring(1, 0), mid = ring(0.7, -1.2);
  for (let i = 0; i < 8; i++) {
    const j = (i + 1) % 8;
    pushQuad(m, base[i], base[j], mid[j], mid[i], [1, 0.85, 0.3, 0.95], UP);
    pushTri(m, mid[i], mid[j], [-2.6, 0, 0], [1, 0.45, 0.1, 0.85], UP);
  }
  return m;
}

export function unitDisc(color, n = 28) {
  const m = newMesh();
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    pushTri(m, [0, 0, 0], [Math.cos(a0), 0, Math.sin(a0)], [Math.cos(a1), 0, Math.sin(a1)], color, UP);
  }
  return m;
}

// A flat ring of inner radius `inner` (outer 1); with dashes, every other arc is left out.
export function unitRing(color, inner = 0.88, dashes = 0) {
  const m = newMesh(), n = 64;
  for (let i = 0; i < n; i++) {
    if (dashes && Math.floor((i * dashes * 2) / n) % 2) continue;
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r) => [Math.cos(a) * r, 0, Math.sin(a) * r];
    pushQuad(m, p(a0, inner), p(a0, 1), p(a1, 1), p(a1, inner), color, UP);
  }
  return m;
}
