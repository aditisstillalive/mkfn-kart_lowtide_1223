// Trails on the ground: dark skid marks where karts drift on sand or road (they fade slowly) and
// white wakes where they plough through water (they spread and fade within seconds). Segments come
// from the simulation's world.skids and are kept in a ring of the most recent ones.

import { IDENTITY } from './math3d.js';

const MAX = 6000;
const SKID_LIFE = 14, WAKE_LIFE = 2.6;

export function createTrails(gl) {
  const segs = [];
  const bufs = { pos: gl.createBuffer(), nrm: gl.createBuffer(), col: gl.createBuffer() };
  let lastWorld = null;

  function take(world) {
    if (world !== lastWorld) { segs.length = 0; lastWorld = world; }
    for (const s of world.skids) segs.push(s);
    world.skids.length = 0;
    if (segs.length > MAX) segs.splice(0, segs.length - MAX);
  }

  function draw(world, prog, vp, heightOf) {
    take(world);
    const live = segs.filter((s) => world.time - (s[5] ?? world.time) < (s[4] ? SKID_LIFE : WAKE_LIFE));
    if (!live.length) return;
    const pos = new Float32Array(live.length * 18), col = new Float32Array(live.length * 24), nrm = new Float32Array(live.length * 18);
    live.forEach(([x0, y0, x1, y1, skid, born = world.time], i) => {
      const age = world.time - born, life = skid ? SKID_LIFE : WAKE_LIFE, f = 1 - age / life;
      const dx = x1 - x0, dy = y1 - y0, l = Math.hypot(dx, dy) || 1;
      const w = skid ? 2.4 : 3 + age * 5;
      const nx = (-dy / l) * w, ny = (dx / l) * w;
      const h0 = heightOf(x0, y0), h1 = heightOf(x1, y1);
      const q = [[x0 + nx, h0, y0 + ny], [x1 + nx, h1, y1 + ny], [x1 - nx, h1, y1 - ny], [x0 + nx, h0, y0 + ny], [x1 - nx, h1, y1 - ny], [x0 - nx, h0, y0 - ny]];
      const c = skid ? [0.16, 0.12, 0.09, 0.5 * Math.min(1, f * 2)] : [0.97, 1, 1, 0.75 * f];
      q.forEach((p, v) => { pos.set(p, i * 18 + v * 3); nrm.set([0, 1, 0], i * 18 + v * 3); col.set(c, i * 24 + v * 4); });
    });
    const fill = (b, data, name, n) => {
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      gl.enableVertexAttribArray(prog.loc[name]);
      gl.vertexAttribPointer(prog.loc[name], n, gl.FLOAT, false, 0, 0);
    };
    fill(bufs.pos, pos, 'aPos', 3);
    fill(bufs.nrm, nrm, 'aNrm', 3);
    fill(bufs.col, col, 'aCol', 4);
    gl.uniformMatrix4fv(prog.loc.uModel, false, IDENTITY);
    gl.uniform1f(prog.loc.uLit, 0);
    gl.uniform1f(prog.loc.uAlpha, 1);
    gl.uniform4fv(prog.loc.uTint, [0, 0, 0, 0]);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-3, -6);
    gl.drawArrays(gl.TRIANGLES, 0, live.length * 6);
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  return { draw };
}
