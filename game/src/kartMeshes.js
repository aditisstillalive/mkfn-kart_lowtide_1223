// Low-poly karts, one body shape per driver so they read apart by silhouette as well as colour:
// MARLOW's wedge racer, SUNNY's roll-cage buggy, PIP's bubble, CORAL's finned tub, JUNO's jet and
// TAMSIN's truck. Each has a driver with a helmet and one personal detail. Model axes: x forward,
// y up, z to the right; about the size of the simulation's 30 x 19 kart.

import { hexToRgb } from './math3d.js';
import { newMesh, addBox, addCone, pushQuad } from './glKit.js';

const TYRE = [0.1, 0.1, 0.12], HUB = [0.78, 0.78, 0.8];

// An octagonal wheel standing on the ground, axle along z.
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

function driver(m, x, y, suit, helmet, detail) {
  addBox(m, x, y + 3.5, 0, 6, 7, 8, suit);
  addBox(m, x + 3, y + 5, -4.5, 6, 2, 2, suit);
  addBox(m, x + 3, y + 5, 4.5, 6, 2, 2, suit);
  addBox(m, x, y + 10, 0, 7.5, 7, 7.5, helmet);
  addBox(m, x + 3.2, y + 10.4, 0, 1.6, 3, 6.4, [0.08, 0.1, 0.14]);
  if (detail === 'stripe') addBox(m, x, y + 13.7, 0, 7.8, 0.8, 2, suit);
  if (detail === 'antenna') { addBox(m, x - 2, y + 17, 2, 0.8, 8, 0.8, [0.2, 0.2, 0.2]); addBox(m, x - 2, y + 21, 2, 2.4, 2.4, 2.4, [1, 0.9, 0.2]); }
  if (detail === 'ears') { addBox(m, x - 1, y + 15, -3, 2, 4, 1.5, suit); addBox(m, x - 1, y + 15, 3, 2, 4, 1.5, suit); }
  if (detail === 'scarf') addBox(m, x - 7, y + 7, 2, 10, 1.4, 3, [1, 1, 1]);
  if (detail === 'mohawk') addBox(m, x - 0.5, y + 14.5, 0, 6, 2.4, 1.4, [1, 0.35, 0.1]);
  if (detail === 'goggles') addBox(m, x + 1, y + 13.6, 0, 3, 1.6, 7.8, [0.3, 0.9, 1]);
}

const SHAPES = {
  // Low wedge, side pods and a tall rear wing.
  marlow(m, body, trim, dark) {
    addBox(m, 0, 4, 0, 24, 3.5, 14, body);
    addBox(m, 13, 3.5, 0, 10, 2.5, 8, body);
    addBox(m, 2, 5, -8.5, 14, 4, 3, dark);
    addBox(m, 2, 5, 8.5, 14, 4, 3, dark);
    addBox(m, -14, 12, 0, 4, 1.5, 20, trim);
    addBox(m, -13, 8, -7, 1.5, 7, 1.5, dark);
    addBox(m, -13, 8, 7, 1.5, 7, 1.5, dark);
    return { wheels: [[-9, 10.5, 4.5], [9, 10, 4]], seat: -3, seatY: 5, detail: 'stripe' };
  },
  // Short tub on big wheels inside a roll cage.
  sunny(m, body, trim, dark) {
    addBox(m, 0, 7, 0, 20, 5, 13, body);
    addBox(m, 11, 6, 0, 4, 3, 15, dark);
    for (const z of [-6, 6]) { addBox(m, -6, 15, z, 1.4, 14, 1.4, trim); addBox(m, 4, 13, z, 1.4, 10, 1.4, trim); }
    addBox(m, -1, 22, 0, 12, 1.4, 13.4, trim);
    return { wheels: [[-8, 11, 6.5], [8, 11, 6]], seat: -2, seatY: 9, detail: 'goggles' };
  },
  // Rounded bubble body, tiny wheels, a dome over the seat.
  pip(m, body, trim, dark) {
    addCone(m, 0, 0, 2.5, 8, 11, 9, 10, body);
    addCone(m, 0, 0, 8, 11, 9, 5, 10, body, trim);
    addBox(m, 12, 4.5, 0, 5, 3, 8, dark);
    return { wheels: [[-7, 10, 3.5], [7, 10, 3.5]], seat: -2, seatY: 8, detail: 'antenna' };
  },
  // Bathtub with two shark fins.
  coral(m, body, trim, dark) {
    addBox(m, 0, 6, 0, 22, 6, 15, body);
    addBox(m, 0, 9.2, 0, 18, 0.8, 11, dark);
    addBox(m, -11, 13, -5, 6, 8, 1.4, trim);
    addBox(m, -11, 13, 5, 6, 8, 1.4, trim);
    addBox(m, 12, 5, 0, 4, 4, 13, trim);
    return { wheels: [[-8, 10, 4.5], [8, 10, 4.5]], seat: -2, seatY: 8, detail: 'ears' };
  },
  // Long needle nose, twin rear fins, jet nozzle.
  juno(m, body, trim, dark) {
    addBox(m, -2, 4.5, 0, 22, 4, 12, body);
    addBox(m, 14, 4, 0, 12, 3, 6, body);
    addBox(m, 21, 3.8, 0, 4, 2, 3, trim);
    addBox(m, -14, 11, -4.5, 6, 10, 1.2, trim);
    addBox(m, -14, 11, 4.5, 6, 10, 1.2, trim);
    addCone(m, -15, 0, 0, 0.1, 3.5, 3.5, 8, dark);
    addBox(m, -15, 5, 0, 4, 5, 5, dark);
    return { wheels: [[-9, 10, 4], [10, 8.5, 3.5]], seat: -3, seatY: 6, detail: 'mohawk' };
  },
  // Tall square truck with bull bar and roof lights.
  tamsin(m, body, trim, dark) {
    addBox(m, 0, 8, 0, 26, 8, 16, body);
    addBox(m, 14, 6, 0, 2, 6, 17, dark);
    addBox(m, -9, 14, 0, 8, 4, 15, body);
    addBox(m, 6, 12.6, -5, 3, 1.4, 3, [1, 0.95, 0.5]);
    addBox(m, 6, 12.6, 5, 3, 1.4, 3, [1, 0.95, 0.5]);
    return { wheels: [[-9, 11, 5.5], [9, 11, 5.5]], seat: 0, seatY: 12, detail: 'scarf' };
  },
};

export function buildKartMesh(spec) {
  const m = newMesh();
  const body = hexToRgb(spec.color), trim = hexToRgb(spec.trim), dark = body.map((v) => v * 0.55);
  const shape = (SHAPES[spec.id] || SHAPES.marlow)(m, body, trim, dark);
  for (const [x, z, r] of shape.wheels) { wheel(m, x, -z, r, 5); wheel(m, x, z, r, 5); }
  driver(m, shape.seat, shape.seatY, dark, [0.97, 0.97, 0.97].map((v, i) => v * 0.6 + trim[i] * 0.4), shape.detail);
  return m;
}
