// Low-poly karts, a body shape and driver per racer. Axes: x forward, y up, z right.

import { hexToRgb } from './math3d.js';
import { newMesh, addBox, addCone, pushQuad } from './glKit.js';

const TYRE = [0.1, 0.1, 0.12], HUB = [0.78, 0.78, 0.8];
const pair = (m, x, y, z, sx, sy, sz, c) => { addBox(m, x, y, -z, sx, sy, sz, c); addBox(m, x, y, z, sx, sy, sz, c); };

function wheel(m, x, z, r, w) {
  const n = 8, side = Math.sign(z) || 1;
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, dz) => [x + Math.cos(a) * r, r + Math.sin(a) * r, z + dz];
    const am = (a0 + a1) / 2;
    pushQuad(m, p(a0, -w / 2), p(a1, -w / 2), p(a1, w / 2), p(a0, w / 2), TYRE, [Math.cos(am), Math.sin(am), 0]);
    pushQuad(m, [x, r, z + side * w / 2], p(a0, side * w / 2), p(a1, side * w / 2), [x, r, z + side * w / 2], HUB, [0, 0, side]);
  }
}

// Drivers: a jersey, a face, hair at the back and a hat of their own.
const SKIN = [[0.96, 0.78, 0.62], [0.78, 0.55, 0.38], [0.55, 0.36, 0.24]];
const HATS = {
  marlow(m, x, y) { // open-face red racing helmet, white stripe, goggles up
    const red = [0.95, 0.12, 0.08];
    [[7.5, 5.2], [12.5, 5.7], [15, 5], [16.8, 3.6], [17.9, 1.4]].reduce(([y0, r0], [y1, r1]) => (addCone(m, x - 1.4, 0, y + y0, y + y1, r0, r1, 16, red), [y1, r1]));
    addBox(m, x - 1.2, y + 17.2, 0, 7, 1, 2.2, [1, 1, 1]);
    addBox(m, x + 3.6, y + 14.4, 0, 1.6, 2, 7.6, [0.1, 0.12, 0.16]);
  },
  sunny(m, x, y) { // wide straw sun hat with a red band
    addCone(m, x, 0, y + 13.4, y + 14.2, 10, 10, 14, [0.95, 0.82, 0.45]);
    addCone(m, x, 0, y + 14.2, y + 15.4, 4.8, 4.8, 10, [0.9, 0.15, 0.12]);
    addCone(m, x, 0, y + 15.4, y + 18.4, 4.8, 4, 10, [0.95, 0.82, 0.45]);
  },
  pip(m, x, y) { // blue beanie with a red and yellow propeller
    addCone(m, x, 0, y + 13, y + 17, 4.8, 1.5, 10, [0.15, 0.45, 1]);
    addBox(m, x, y + 18.5, 0, 0.8, 3, 0.8, [0.2, 0.2, 0.2]);
    addBox(m, x + 3.5, y + 20, 0, 7, 0.8, 2, [1, 0.2, 0.15]);
    addBox(m, x - 3.5, y + 20, 0, 7, 0.8, 2, [1, 0.85, 0.1]);
  },
  coral(m, x, y) { // hot-pink hair in two big buns, white headband
    addBox(m, x - 0.5, y + 13.8, 0, 8, 2, 8, [1, 0.45, 0.72]);
    pair(m, x - 1, y + 16.5, 4, 4.4, 4.4, 4.4, [1, 0.45, 0.72]);
    addBox(m, x, y + 12.6, 0, 8.2, 1.2, 8.2, [1, 1, 1]);
  },
  juno(m, x, y) { // tall wizard hat with a gold star
    addCone(m, x, 0, y + 13.2, y + 14, 8, 8, 12, [0.42, 0.2, 0.85]);
    addCone(m, x - 1, 0, y + 14, y + 27, 5, 0.3, 12, [0.42, 0.2, 0.85]);
    addBox(m, x + 3.4, y + 18, 0, 1.2, 3.4, 3.4, [1, 0.85, 0.2]);
  },
  tamsin(m, x, y) { // captain's cap: white crown, navy band and peak, gold badge
    addBox(m, x - 0.5, y + 15, 0, 9.4, 2.6, 9.4, [0.98, 0.98, 0.98]);
    addBox(m, x, y + 13.2, 0, 8.2, 1.4, 8.2, [0.1, 0.14, 0.32]);
    addBox(m, x + 5.4, y + 13, 0, 3.4, 0.8, 7, [0.1, 0.14, 0.32]);
    addBox(m, x + 4.2, y + 15, 0, 0.6, 1.6, 2, [1, 0.8, 0.2]);
  },
};

function driver(m, x, y, id, suit, skin, hair) {
  addBox(m, x, y + 3.5, 0, 6, 7, 8, suit);
  pair(m, x + 3, y + 5, 4.5, 6, 2, 2, suit);
  pair(m, x + 6.2, y + 5, 4.5, 1.6, 2.2, 2.2, skin); // hands on the wheel
  addBox(m, x, y + 10, 0, 7, 7, 7, skin);
  pair(m, x + 3.6, y + 10.8, 1.7, 0.4, 1.8, 1.2, [0.08, 0.08, 0.1]);
  addBox(m, x - 3.2, y + 10.6, 0, 1.4, 6.4, 7.4, hair);
  HATS[id]?.(m, x, y);
}

const SHAPES = {
  // Low wedge, side pods and a tall rear wing.
  marlow(m, body, trim, dark) {
    addBox(m, 0, 4, 0, 24, 3.5, 14, body);
    addBox(m, 13, 3.5, 0, 10, 2.5, 8, body);
    pair(m, 2, 5, 8.5, 14, 4, 3, dark);
    addBox(m, -14, 12, 0, 4, 1.5, 20, trim);
    pair(m, -13, 8, 7, 1.5, 7, 1.5, dark);
    return { wheels: [[-9, 10.5, 4.5], [9, 10, 4]], seat: -3, seatY: 5, suit: [0.97, 0.97, 0.97], skin: 0, hair: [0.25, 0.15, 0.08] };
  },
  // Short tub on big wheels inside a roll cage.
  sunny(m, body, trim, dark) {
    addBox(m, 0, 7, 0, 20, 5, 13, body);
    addBox(m, 11, 6, 0, 4, 3, 15, dark);
    pair(m, -6, 15, 6, 1.4, 14, 1.4, trim);
    pair(m, 4, 13, 6, 1.4, 10, 1.4, trim);
    pair(m, -1, 22, 6, 12, 1.4, 1.4, trim);
    return { wheels: [[-8, 11, 6.5], [8, 11, 6]], seat: -2, seatY: 9, suit: [0.15, 0.4, 0.95], skin: 1, hair: [0.1, 0.08, 0.06] };
  },
  // Rounded bubble body, tiny wheels, a dome over the seat.
  pip(m, body, trim, dark) {
    addCone(m, 0, 0, 2.5, 8, 11, 9, 10, body);
    addCone(m, 0, 0, 8, 11, 9, 5, 10, body, trim);
    addBox(m, 12, 4.5, 0, 5, 3, 8, dark);
    return { wheels: [[-7, 10, 3.5], [7, 10, 3.5]], seat: -2, seatY: 8, suit: [1, 0.55, 0.1], skin: 0, hair: [0.95, 0.6, 0.2] };
  },
  // Bathtub with two shark fins.
  coral(m, body, trim, dark) {
    addBox(m, 0, 6, 0, 22, 6, 15, body);
    addBox(m, 0, 9.2, 0, 18, 0.8, 11, dark);
    pair(m, -11, 13, 5, 6, 8, 1.4, trim);
    addBox(m, 12, 5, 0, 4, 4, 13, trim);
    return { wheels: [[-8, 10, 4.5], [8, 10, 4.5]], seat: -2, seatY: 8, suit: [0.1, 0.75, 0.75], skin: 2, hair: [1, 0.45, 0.72] };
  },
  // Long needle nose, twin rear fins, jet nozzle.
  juno(m, body, trim, dark) {
    addBox(m, -2, 4.5, 0, 22, 4, 12, body);
    addBox(m, 14, 4, 0, 12, 3, 6, body);
    addBox(m, 21, 3.8, 0, 4, 2, 3, trim);
    pair(m, -14, 11, 4.5, 6, 10, 1.2, trim);
    addCone(m, -15, 0, 0, 0.1, 3.5, 3.5, 8, dark);
    addBox(m, -15, 5, 0, 4, 5, 5, dark);
    return { wheels: [[-9, 10, 4], [10, 8.5, 3.5]], seat: -3, seatY: 6, suit: [0.85, 0.85, 0.9], skin: 0, hair: [0.85, 0.85, 0.9] };
  },
  // Tall square truck with bull bar and roof lights.
  tamsin(m, body, trim, dark) {
    addBox(m, 0, 8, 0, 26, 8, 16, body);
    addBox(m, 14, 6, 0, 2, 6, 17, dark);
    addBox(m, -9, 14, 0, 8, 4, 15, body);
    pair(m, 6, 12.6, 5, 3, 1.4, 3, [1, 0.95, 0.5]);
    return { wheels: [[-9, 11, 5.5], [9, 11, 5.5]], seat: 0, seatY: 12, suit: [0.1, 0.14, 0.32], skin: 1, hair: [0.55, 0.12, 0.05] };
  },
};

export function buildKartMesh(spec) {
  const m = newMesh();
  const body = hexToRgb(spec.color), trim = hexToRgb(spec.trim), dark = body.map((v) => v * 0.55);
  const shape = (SHAPES[spec.id] || SHAPES.marlow)(m, body, trim, dark);
  for (const [x, z, r] of shape.wheels) { wheel(m, x, -z, r, 5); wheel(m, x, z, r, 5); }
  driver(m, shape.seat, shape.seatY, spec.id, shape.suit, SKIN[shape.skin], shape.hair);
  return m;
}
