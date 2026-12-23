// Track geometry: turns a course's control points into an evenly spaced closed centreline, with
// tangents, normals, road height per sample, a racing line, the nearest-sample search that drives
// lap progress, and each sandbar's entry and exit along the lap.

const STEP = 8;

function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function sampleClosedSpline(points) {
  const dense = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let k = 0; k < 40; k++) {
      const t = k / 40;
      dense.push([catmull(p0[0], p1[0], p2[0], p3[0], t), catmull(p0[1], p1[1], p2[1], p3[1], t)]);
    }
  }
  // Resample by arc length to an even STEP.
  const out = [dense[0]];
  let carry = 0;
  for (let i = 1; i <= dense.length; i++) {
    const a = dense[i - 1], b = dense[i % dense.length];
    let seg = Math.hypot(b[0] - a[0], b[1] - a[1]);
    let start = 0;
    while (carry + seg - start >= STEP) {
      const need = STEP - carry;
      start += need;
      const t = start / seg;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
      carry = 0;
    }
    carry += seg - start;
  }
  if (Math.hypot(out[out.length - 1][0] - out[0][0], out[out.length - 1][1] - out[0][1]) < STEP * 0.5) out.pop();
  return out;
}

function roadHeightAt(def, frac) {
  for (const f of def.fords) {
    const w = 0.025;
    if (frac > f.from - w && frac < f.to + w) {
      const edge = Math.min((frac - (f.from - w)) / w, ((f.to + w) - frac) / w, 1);
      const e = edge * edge * (3 - 2 * edge);
      return 0.95 + (f.height - 0.95) * e;
    }
  }
  return 0.95;
}

export function buildTrackGeometry(def) {
  const pts = sampleClosedSpline(def.points);
  const n = pts.length;
  const x = new Float32Array(n), y = new Float32Array(n), tx = new Float32Array(n), ty = new Float32Array(n);
  const roadH = new Float32Array(n);
  for (let i = 0; i < n; i++) { x[i] = pts[i][0]; y[i] = pts[i][1]; }
  for (let i = 0; i < n; i++) {
    const a = (i - 1 + n) % n, b = (i + 1) % n;
    const dx = x[b] - x[a], dy = y[b] - y[a], l = Math.hypot(dx, dy) || 1;
    tx[i] = dx / l; ty[i] = dy / l;
    roadH[i] = roadHeightAt(def, i / n);
  }
  const geo = { def, n, x, y, tx, ty, roadH, step: STEP, length: n * STEP, halfWidth: def.halfWidth };
  geo.racingLine = buildRacingLine(geo);
  geo.sandbars = def.sandbars.map((bar) => describeSandbar(geo, bar));
  return geo;
}

// An elastic-band racing line: repeatedly pull each point toward its neighbours' midpoint,
// clamped inside the road, so it cuts apexes the way a good driver does.
function buildRacingLine(geo) {
  const { n, x, y, tx, ty, halfWidth } = geo;
  const off = new Float32Array(n);
  const limit = halfWidth * 0.62;
  for (let iter = 0; iter < 260; iter++) {
    for (let i = 0; i < n; i++) {
      const a = (i - 6 + n) % n, b = (i + 6) % n;
      const ax = x[a] - ty[a] * off[a], ay = y[a] + tx[a] * off[a];
      const bx = x[b] - ty[b] * off[b], by = y[b] + tx[b] * off[b];
      const mx = (ax + bx) / 2, my = (ay + by) / 2;
      // Project the midpoint onto this sample's normal (-ty, tx).
      const want = (mx - x[i]) * -ty[i] + (my - y[i]) * tx[i];
      off[i] += (want - off[i]) * 0.5;
      if (off[i] > limit) off[i] = limit;
      if (off[i] < -limit) off[i] = -limit;
    }
  }
  const lx = new Float32Array(n), ly = new Float32Array(n);
  for (let i = 0; i < n; i++) { lx[i] = x[i] - ty[i] * off[i]; ly[i] = y[i] + tx[i] * off[i]; }
  return { x: lx, y: ly, off };
}

export function nearestSample(geo, px, py, hint = -1, back = 0.15, fwd = 0.35) {
  const { n, x, y } = geo;
  let best = -1, bestD = Infinity;
  if (hint < 0) {
    for (let i = 0; i < n; i++) {
      const d = (x[i] - px) ** 2 + (y[i] - py) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  } else {
    const from = -Math.floor(back * n), to = Math.floor(fwd * n);
    for (let k = from; k <= to; k++) {
      const i = (((hint + k) % n) + n) % n;
      const d = (x[i] - px) ** 2 + (y[i] - py) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  return { idx: best, dist: Math.sqrt(bestD) };
}

export function sampleAt(geo, s) {
  const { n, step } = geo;
  const f = ((s / step) % n + n) % n;
  const i = Math.floor(f), j = (i + 1) % n, t = f - i;
  return {
    x: geo.x[i] + (geo.x[j] - geo.x[i]) * t,
    y: geo.y[i] + (geo.y[j] - geo.y[i]) * t,
    tx: geo.tx[i], ty: geo.ty[i], idx: i,
  };
}

function describeSandbar(geo, bar) {
  const a = bar.path[0], b = bar.path[bar.path.length - 1];
  const entry = nearestSample(geo, a[0], a[1]).idx;
  const exit = nearestSample(geo, b[0], b[1]).idx;
  let skipped = (exit - entry + geo.n) % geo.n;
  return { ...bar, entryIdx: entry, exitIdx: exit, skippedLength: skipped * geo.step };
}

// Signed lateral offset of a point from the centreline at sample i (positive = right of travel).
export function lateralOffset(geo, i, px, py) {
  return (px - geo.x[i]) * -geo.ty[i] + (py - geo.y[i]) * geo.tx[i];
}
