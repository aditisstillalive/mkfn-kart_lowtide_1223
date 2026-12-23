// Tuning constants for the whole game: kart handling, drift tiers, surfaces, race rules and the roster.
// Every number a designer would want to tweak lives here, so the systems read as plain logic.

export const VIEW_W = 1280;
export const VIEW_H = 800;
export const SIM_HZ = 120;
export const CELL = 4; // world units per heightfield cell

export const KART = {
  length: 30,
  width: 19,
  radius: 13,
  maxSpeed: 430,
  accel: 520,
  brake: 900,
  reverseMax: 140,
  turnRate: 2.7, // rad/s at full steer and speed
  lateralGrip: 9.0,
  rollingDrag: 0.25,
  boostMul: 1.42,
  boostAccel: 900,
};

// Drift: hold the drift key through a corner; charge climbs faster the harder you steer into it.
export const DRIFT = {
  minSpeed: 170,
  minSteer: 0.25,
  baseTurn: 1.25,
  steerTurn: 1.15,
  grip: 0.24,
  tiers: [
    { name: 'RIPPLE', at: 0.75, boost: 0.5, color: '#4fc3ff' },
    { name: 'SWELL', at: 1.55, boost: 0.95, color: '#ffa31a' },
    { name: 'BREAKER', at: 2.5, boost: 1.45, color: '#ff3fb4' },
  ],
};

export const SPIN = { duration: 0.85, speedKeep: 0.3, immuneAfter: 1.1 };

// Surfaces: speed caps the top speed, accel scales throttle, grip scales lateral friction.
export const SURFACES = {
  road: { label: 'PACKED ROAD', speed: 1.0, accel: 1.0, grip: 1.0, drag: 0.0 },
  kerb: { label: 'KERB', speed: 0.95, accel: 0.95, grip: 1.0, drag: 0.05 },
  hard: { label: 'HARD SAND', speed: 0.97, accel: 0.95, grip: 0.92, drag: 0.02 },
  wet: { label: 'WET SAND', speed: 0.66, accel: 0.6, grip: 0.8, drag: 0.6 },
  soft: { label: 'SOFT SAND', speed: 0.58, accel: 0.55, grip: 0.85, drag: 0.8 },
  shallow: { label: 'SHALLOWS', speed: 0.8, accel: 0.75, grip: 0.42, drag: 0.25, spray: true, driftCharge: 1.35 },
  deep: { label: 'DEEP WATER', speed: 0.36, accel: 0.4, grip: 0.55, drag: 1.4, spray: true },
  dune: { label: 'DUNE', speed: 0.42, accel: 0.45, grip: 0.9, drag: 1.2 },
};

export const RACE = { laps: 3, countdown: 3.0, tideTurnSeconds: 5.0, finishCoolDown: 6 };

// Six karts, six colours chosen to stand apart from sand and sea.
export const ROSTER = [
  { id: 'marlow', name: 'MARLOW', color: '#ff3b30', trim: '#ffd9d6', skill: 1.0 },
  { id: 'sunny', name: 'SUNNY', color: '#ffd60a', trim: '#5b4a00', skill: 0.985 },
  { id: 'pip', name: 'PIP', color: '#7ee02a', trim: '#1d4a00', skill: 0.975 },
  { id: 'coral', name: 'CORAL', color: '#ff4fa8', trim: '#ffe0f0', skill: 0.97 },
  { id: 'juno', name: 'JUNO', color: '#9b6bff', trim: '#efe6ff', skill: 0.965 },
  { id: 'tamsin', name: 'TAMSIN', color: '#ff8a1f', trim: '#4a2300', skill: 0.955 },
];

// Colours of the three times of day; sun, sunDir and haze light the 3D view.
export const PALETTES = {
  morning: {
    sand: [236, 214, 166], dune: [150, 172, 96], shallow: [104, 222, 214], deep: [14, 92, 128], wet: [96, 74, 44],
    road: '#8c7f6c', sun: [1.0, 0.98, 0.92], sunDir: [0.45, 0.8, 0.35], haze: [0.55, 0.8, 0.86],
  },
  noon: {
    sand: [242, 222, 170], dune: [128, 170, 84], shallow: [86, 230, 206], deep: [6, 104, 132], wet: [100, 76, 44],
    road: '#8f8270', sun: [1.0, 1.0, 1.0], sunDir: [0.2, 0.95, 0.25], haze: [0.62, 0.88, 0.9],
  },
  sunset: {
    sand: [232, 192, 146], dune: [150, 140, 84], shallow: [118, 200, 206], deep: [38, 64, 118], wet: [90, 58, 40],
    road: '#86766a', sun: [1.0, 0.78, 0.55], sunDir: [-0.7, 0.5, -0.3], haze: [0.95, 0.62, 0.5],
  },
};
