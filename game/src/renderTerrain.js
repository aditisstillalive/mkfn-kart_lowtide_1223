// Terrain painting: the sand and dunes are baked once per course (hillshaded heightfield with
// ripple texture), the water layer is re-baked whenever the tide moves (depth-tinted sea, a foam
// line at the waterline, darkened wet sand just above it), and skid marks build up on their own layer.

import { WORLD_W, WORLD_H } from './tracks.js';
import { fbm } from './rng.js';

export const PALETTES = {
  morning: { sand: [236, 214, 166], dune: [150, 172, 96], shallow: [104, 222, 214], deep: [14, 92, 128], wet: [96, 74, 44], road: '#8c7f6c', roadEdge: '#5e5444', sky: '#bfefff' },
  noon: { sand: [242, 222, 170], dune: [128, 170, 84], shallow: [86, 230, 206], deep: [6, 104, 132], wet: [100, 76, 44], road: '#8f8270', roadEdge: '#5f5545', sky: '#e8fbff' },
  sunset: { sand: [232, 192, 146], dune: [150, 140, 84], shallow: [118, 200, 206], deep: [38, 64, 118], wet: [90, 58, 40], road: '#86766a', roadEdge: '#56483f', sky: '#ffc59a' },
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

export function createTerrainLayers(world) {
  const { field } = world;
  const pal = PALETTES[world.track.time];
  const ground = makeCanvas(field.w, field.h);
  const g = ground.getContext('2d');
  const img = g.createImageData(field.w, field.h);
  const H = field.height, w = field.w;
  const grain = new Float32Array(field.w * field.h);
  for (let cy = 0; cy < field.h; cy++) {
    for (let cx = 0; cx < w; cx++) {
      const k = cy * w + cx;
      const hx = H[Math.min(k + 1, H.length - 1)] - H[Math.max(k - 1, 0)];
      const hy = H[Math.min(k + w, H.length - 1)] - H[Math.max(k - w, 0)];
      const shade = Math.max(0.82, Math.min(1.12, 1 + (-hx - hy) * 2.2));
      const x = cx * field.cell, y = cy * field.cell;
      const ripple = 0.94 + 0.06 * Math.sin(x * 0.09 + Math.sin(y * 0.02) * 4 + fbm(x / 300, y / 300, 5) * 6);
      const n = fbm(x / 60, y / 60, 9, 2);
      grain[k] = n;
      let base = pal.sand;
      if (field.dune[k]) {
        const t = Math.min(1, (H[k] - 1.0) / 0.15) * (0.6 + 0.4 * n);
        base = base.map((v, i) => v + (pal.dune[i] - v) * t);
      } else if (H[k] < 0.32) {
        base = base.map((v) => v * 0.78);
      }
      const f = shade * ripple * (0.93 + 0.12 * n);
      img.data[k * 4] = Math.min(255, base[0] * f);
      img.data[k * 4 + 1] = Math.min(255, base[1] * f);
      img.data[k * 4 + 2] = Math.min(255, base[2] * f);
      img.data[k * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  const water = makeCanvas(field.w, field.h);
  const marks = makeCanvas(WORLD_W / 2, WORLD_H / 2);
  return { ground, water, waterImg: water.getContext('2d').createImageData(field.w, field.h), grain, marks, pal, bakedLevel: -1 };
}

export function bakeWater(layers, world) {
  const { field } = world;
  const level = world.tide.level;
  if (Math.abs(level - layers.bakedLevel) < 0.002) return;
  layers.bakedLevel = level;
  // The strandline: a band of washed-up weed where the highest tide so far reached.
  const mark = world.tide.highMark ?? level;
  const showMark = mark - level > 0.05;
  const pal = layers.pal, d = layers.waterImg.data, H = field.height, grain = layers.grain;
  for (let k = 0; k < H.length; k++) {
    const depth = level - H[k];
    const o = k * 4;
    if (depth > 0) {
      const t = Math.min(1, depth / 0.34);
      const e = t * (2 - t);
      const n = grain[k] * 0.12;
      // Foam fades out over the first few centimetres of water.
      const foam = Math.max(0, 1 - depth / 0.02) * (0.7 + 0.3 * grain[k]);
      const r = pal.shallow[0] + (pal.deep[0] - pal.shallow[0]) * e + n * 60;
      const gg = pal.shallow[1] + (pal.deep[1] - pal.shallow[1]) * e + n * 60;
      const b = pal.shallow[2] + (pal.deep[2] - pal.shallow[2]) * e + n * 40;
      d[o] = r + (250 - r) * foam;
      d[o + 1] = gg + (255 - gg) * foam;
      d[o + 2] = b + (252 - b) * foam;
      d[o + 3] = Math.max(120 + 125 * Math.min(1, e * 1.4), 200 * foam);
    } else if (depth > -0.07) {
      const t = 1 + depth / 0.07;
      d[o] = pal.wet[0]; d[o + 1] = pal.wet[1]; d[o + 2] = pal.wet[2]; d[o + 3] = 30 + 90 * t;
    } else if (showMark && Math.abs(H[k] - mark) < 0.007 && grain[k] > 0.38) {
      d[o] = 52; d[o + 1] = 70; d[o + 2] = 34; d[o + 3] = 150 + grain[k] * 100;
    } else if (showMark && H[k] < mark) {
      // Sand the sea has only just left is still damp.
      d[o] = pal.wet[0]; d[o + 1] = pal.wet[1]; d[o + 2] = pal.wet[2]; d[o + 3] = 28;
    } else {
      d[o + 3] = 0;
    }
  }
  layers.water.getContext('2d').putImageData(layers.waterImg, 0, 0);
}

export function drawSkids(layers, world) {
  if (!world.skids.length) return;
  const m = layers.marks.getContext('2d');
  m.lineCap = 'round';
  for (const [x1, y1, x2, y2, dark] of world.skids) {
    m.strokeStyle = dark ? 'rgba(40,30,20,0.28)' : 'rgba(255,255,255,0.25)';
    m.lineWidth = 2.2;
    m.beginPath();
    m.moveTo(x1 / 2, y1 / 2);
    m.lineTo(x2 / 2, y2 / 2);
    m.stroke();
  }
  world.skids.length = 0;
}

export function drawGroundLayer(ctx, layers) {
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(layers.ground, 0, 0, WORLD_W, WORLD_H);
}

export function drawWaterLayer(ctx, layers, world) {
  ctx.drawImage(layers.water, 0, 0, WORLD_W, WORLD_H);
}

export function drawMarksLayer(ctx, layers) {
  ctx.drawImage(layers.marks, 0, 0, WORLD_W, WORLD_H);
}
