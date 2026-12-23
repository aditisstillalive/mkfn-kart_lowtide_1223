// What the camera can see: boxes against the view-projection, grid tiles merged into index ranges,
// and loose-triangle meshes split into regions to skip when off screen.

// True unless all eight corners of the box lie outside one clip plane.
export function boxVisible(vp, [x0, y0, z0, x1, y1, z1]) {
  let out = 0b111111;
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const cx = vp[0] * x + vp[4] * y + vp[8] * z + vp[12];
    const cy = vp[1] * x + vp[5] * y + vp[9] * z + vp[13];
    const cz = vp[2] * x + vp[6] * y + vp[10] * z + vp[14];
    const cw = vp[3] * x + vp[7] * y + vp[11] * z + vp[15];
    out &= (cx < -cw) | ((cx > cw) << 1) | ((cy < -cw) << 2) | ((cy > cw) << 3) | ((cz < -cw) << 4) | ((cz > cw) << 5);
    if (!out) return true;
  }
  return false;
}

// Index ranges [start, count] of the visible tiles, neighbours in the buffer merged into one.
export function visibleRanges(vp, tiles) {
  const ranges = [];
  for (const t of tiles) {
    if (!boxVisible(vp, t.box)) continue;
    const last = ranges[ranges.length - 1];
    if (last && last[0] + last[1] === t.start) last[1] += t.count;
    else ranges.push([t.start, t.count]);
  }
  return ranges;
}

// Splits a triangle-soup mesh into square regions by triangle centre, each with its bounding box.
export function splitByRegion(mesh, size) {
  const bins = new Map();
  for (let t = 0; t < mesh.pos.length; t += 9) {
    const cx = (mesh.pos[t] + mesh.pos[t + 3] + mesh.pos[t + 6]) / 3, cz = (mesh.pos[t + 2] + mesh.pos[t + 5] + mesh.pos[t + 8]) / 3;
    const key = `${Math.floor(cx / size)},${Math.floor(cz / size)}`;
    if (!bins.has(key)) bins.set(key, { mesh: { pos: [], nrm: [], col: [] }, box: [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity] });
    const { mesh: m, box } = bins.get(key);
    for (let v = 0; v < 3; v++) {
      const p = t + v * 3;
      for (let a = 0; a < 3; a++) {
        m.pos.push(mesh.pos[p + a]); m.nrm.push(mesh.nrm[p + a]);
        box[a] = Math.min(box[a], mesh.pos[p + a]); box[a + 3] = Math.max(box[a + 3], mesh.pos[p + a]);
      }
      const c = (t / 3 + v) * 4;
      m.col.push(mesh.col[c], mesh.col[c + 1], mesh.col[c + 2], mesh.col[c + 3]);
    }
  }
  return [...bins.values()];
}
