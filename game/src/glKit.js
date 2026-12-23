// WebGL plumbing: compile a program and find its inputs, build meshes in plain arrays, upload them
// to buffers and draw them. Meshes carry position, normal and RGBA colour per vertex.

export function compileProgram(gl, vsSrc, fsSrc) {
  const make = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  };
  const program = gl.createProgram();
  gl.attachShader(program, make(gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(program, make(gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  const loc = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_ATTRIBUTES); i++) {
    const a = gl.getActiveAttrib(program, i);
    loc[a.name] = gl.getAttribLocation(program, a.name);
  }
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const u = gl.getActiveUniform(program, i);
    loc[u.name.replace(/\[0\]$/, '')] = gl.getUniformLocation(program, u.name);
  }
  return { program, loc };
}

export function newMesh() {
  return { pos: [], nrm: [], col: [] };
}

// Append one mesh to another, moved by (dx, dy, dz) and turned by yaw about the vertical.
export function appendMesh(into, m, dx = 0, dy = 0, dz = 0, yaw = 0, scale = 1) {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (let i = 0; i < m.pos.length; i += 3) {
    const x = m.pos[i] * scale, y = m.pos[i + 1] * scale, z = m.pos[i + 2] * scale;
    into.pos.push(dx + c * x + s * z, dy + y, dz - s * x + c * z);
    const nx = m.nrm[i], nz = m.nrm[i + 2];
    into.nrm.push(c * nx + s * nz, m.nrm[i + 1], -s * nx + c * nz);
  }
  for (const v of m.col) into.col.push(v);
  return into;
}

export function pushTri(m, a, b, c, color, normal) {
  let n = normal;
  if (!n) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...n) || 1;
    n = n.map((v) => v / l);
    if (n[1] < -0.2) n = n.map((v) => -v); // keep flat pieces lit from above whichever way they wind
  }
  for (const p of [a, b, c]) { m.pos.push(p[0], p[1], p[2]); m.nrm.push(n[0], n[1], n[2]); m.col.push(color[0], color[1], color[2], color[3] ?? 1); }
}

export function pushQuad(m, a, b, c, d, color, normal) {
  pushTri(m, a, b, c, color, normal);
  pushTri(m, a, c, d, color, normal);
}

// An axis-aligned box centred at (cx, cy, cz) with size (sx, sy, sz); model axes x forward, y up.
export function addBox(m, cx, cy, cz, sx, sy, sz, color) {
  const x0 = cx - sx / 2, x1 = cx + sx / 2, y0 = cy - sy / 2, y1 = cy + sy / 2, z0 = cz - sz / 2, z1 = cz + sz / 2;
  pushQuad(m, [x0, y1, z0], [x0, y1, z1], [x1, y1, z1], [x1, y1, z0], color, [0, 1, 0]);
  pushQuad(m, [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1], color, [1, 0, 0]);
  pushQuad(m, [x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], color, [-1, 0, 0]);
  pushQuad(m, [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], color, [0, 0, 1]);
  pushQuad(m, [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [x1, y0, z0], color, [0, 0, -1]);
}

// A tapered prism along y: an n-sided ring of radius r0 at y0 narrowing to r1 at y1.
export function addCone(m, cx, cz, y0, y1, r0, r1, n, color, capColor = color) {
  for (let i = 0; i < n; i++) {
    const a0 = (i / n) * Math.PI * 2, a1 = ((i + 1) / n) * Math.PI * 2;
    const p = (a, r, y) => [cx + Math.cos(a) * r, y, cz + Math.sin(a) * r];
    const am = (a0 + a1) / 2, slope = (r0 - r1) / Math.max(1e-3, y1 - y0);
    const nl = Math.hypot(1, slope);
    pushQuad(m, p(a0, r0, y0), p(a1, r0, y0), p(a1, r1, y1), p(a0, r1, y1), color, [Math.cos(am) / nl, slope / nl, Math.sin(am) / nl]);
    if (r1 > 0) pushTri(m, [cx, y1, cz], p(a0, r1, y1), p(a1, r1, y1), capColor, [0, 1, 0]);
  }
}

export function uploadMesh(gl, mesh, usage) {
  const buf = (data) => {
    const b = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, b);
    gl.bufferData(gl.ARRAY_BUFFER, data instanceof Float32Array ? data : new Float32Array(data), usage ?? gl.STATIC_DRAW);
    return b;
  };
  const out = { pos: buf(mesh.pos), nrm: buf(mesh.nrm), col: buf(mesh.col), count: mesh.pos.length / 3 };
  if (mesh.idx) {
    out.idx = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, out.idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.idx, gl.STATIC_DRAW);
    out.count = mesh.idx.length;
  }
  return out;
}

export function bindAttribute(gl, loc, buffer, size) {
  if (loc === undefined || loc < 0) return;
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, size, gl.FLOAT, false, 0, 0);
}

// Draws only the given [start, count] index ranges of an indexed mesh.
export function drawMeshRanges(gl, prog, mesh, ranges) {
  bindAttribute(gl, prog.loc.aPos, mesh.pos, 3);
  bindAttribute(gl, prog.loc.aNrm, mesh.nrm, 3);
  bindAttribute(gl, prog.loc.aCol, mesh.col, 4);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
  for (const [start, count] of ranges) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4);
}

export function drawMesh(gl, prog, mesh) {
  bindAttribute(gl, prog.loc.aPos, mesh.pos, 3);
  bindAttribute(gl, prog.loc.aNrm, mesh.nrm, 3);
  bindAttribute(gl, prog.loc.aCol, mesh.col, 4);
  if (mesh.idx) {
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.idx);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
  } else gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
}
