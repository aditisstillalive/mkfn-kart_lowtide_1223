// The tilted view: draws the same race world in raw WebGL from an elevated camera (about 40°),
// with the terrain as real relief, a water plane at the tide level (bars emerge and drown by
// geometry), the causeway road, low-poly karts with blob shadows, item boxes, marker poles,
// hazards and particles. Name tags, signs and the HUD are drawn on the 2D canvas above it.

import { mat4, projectPoint, compileProgram, uploadMesh, drawMesh, hexToRgb } from './gl3d.js';
import {
  HEIGHT_SCALE, buildTerrainMesh, buildRoadMesh, buildWaterMesh, buildKartMesh, buildPickupMesh,
  buildPoleMesh, buildAnchorMesh, buildGullMesh, buildRing, buildDisc,
} from './meshes3d.js';
import { heightAt } from './heightfield.js';
import { sandbarOpen } from './tide.js';
import { PALETTES } from './renderTerrain.js';

const SOLID_VS = `
attribute vec3 aPos; attribute vec3 aNrm; attribute vec4 aCol;
uniform mat4 uVP; uniform mat4 uModel;
varying vec3 vN; varying vec4 vC; varying vec3 vW;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vW = w.xyz; vN = (uModel * vec4(aNrm, 0.0)).xyz; vC = aCol;
  gl_Position = uVP * w;
}`;
const SOLID_FS = `
precision mediump float;
uniform vec3 uLight; uniform vec3 uEye; uniform vec3 uFog; uniform float uLit;
varying vec3 vN; varying vec4 vC; varying vec3 vW;
void main() {
  vec3 n = normalize(vN);
  float d = max(dot(n, uLight), 0.0);
  vec3 c = vC.rgb * mix(1.0, 0.52 + 0.62 * d, uLit);
  float f = smoothstep(1500.0, 3600.0, length(vW - uEye));
  gl_FragColor = vec4(mix(c, uFog, f * 0.75), vC.a);
}`;
const WATER_VS = `
attribute vec3 aPos; attribute float aDepth;
uniform mat4 uVP; uniform float uLevel;
varying float vD; varying vec3 vW;
void main() {
  vD = aDepth; vW = vec3(aPos.x, uLevel, aPos.z);
  gl_Position = uVP * vec4(vW, 1.0);
}`;
const WATER_FS = `
precision mediump float;
uniform vec3 uShallow; uniform vec3 uDeep; uniform vec3 uEye; uniform vec3 uFog; uniform float uTime;
varying float vD; varying vec3 vW;
void main() {
  float t = clamp(vD / 0.34, 0.0, 1.0);
  float e = t * (2.0 - t);
  vec3 c = mix(uShallow, uDeep, e);
  float ripple = sin(vW.x * 0.045 + uTime * 1.3 + sin(vW.z * 0.03) * 2.0) * sin(vW.z * 0.05 - uTime * 0.9);
  c += vec3(0.06) * ripple * (1.0 - e * 0.5);
  float foam = smoothstep(0.03, 0.0, vD);
  c = mix(c, vec3(0.97, 1.0, 0.99), foam * 0.85);
  float a = mix(0.5, 0.94, min(1.0, e * 1.4));
  a = max(a, foam * 0.9);
  float f = smoothstep(1500.0, 3600.0, length(vW - uEye));
  gl_FragColor = vec4(mix(c, uFog, f * 0.75), a);
}`;
const POINT_VS = `
attribute vec3 aPos; attribute vec4 aCol; attribute float aSize;
uniform mat4 uVP; uniform float uScale;
varying vec4 vC;
void main() {
  gl_Position = uVP * vec4(aPos, 1.0);
  gl_PointSize = aSize * uScale / gl_Position.w;
  vC = aCol;
}`;
const POINT_FS = `
precision mediump float;
varying vec4 vC;
void main() {
  vec2 p = gl_PointCoord - 0.5;
  float r = length(p);
  if (r > 0.5) discard;
  gl_FragColor = vec4(vC.rgb, vC.a * smoothstep(0.5, 0.3, r));
}`;

export function createRenderer3d(canvas, world) {
  const gl = canvas.getContext('webgl', { antialias: true, preserveDrawingBuffer: true, alpha: false });
  if (!gl) throw new Error('WebGL unavailable');
  if (!gl.getExtension('OES_element_index_uint')) throw new Error('32-bit indices unavailable');
  const solid = compileProgram(gl, SOLID_VS, SOLID_FS);
  const water = compileProgram(gl, WATER_VS, WATER_FS);
  const points = compileProgram(gl, POINT_VS, POINT_FS);
  const pal = PALETTES[world.track.time];

  const terrain = uploadMesh(gl, buildTerrainMesh(world));
  const road = uploadMesh(gl, buildRoadMesh(world));
  const kartMeshes = new Map(world.karts.map((k) => [k, uploadMesh(gl, buildKartMesh(k.spec))]));
  const pickup = uploadMesh(gl, buildPickupMesh());
  const poleOpen = uploadMesh(gl, buildPoleMesh([0.18, 0.88, 0.42]));
  const poleShut = uploadMesh(gl, buildPoleMesh([1, 0.23, 0.19]));
  const anchorMesh = uploadMesh(gl, buildAnchorMesh());
  const gullMesh = uploadMesh(gl, buildGullMesh());

  const w = buildWaterMesh(world);
  const waterBuf = { pos: gl.createBuffer(), depth: gl.createBuffer(), idx: gl.createBuffer(), count: w.idx.length };
  gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf.pos);
  gl.bufferData(gl.ARRAY_BUFFER, w.pos, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, waterBuf.idx);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, w.idx, gl.STATIC_DRAW);
  let bakedLevel = -1;

  // Depth below the tide at every water vertex; a drowned bar reads as the deep channel it drives as.
  function refreshWaterDepth() {
    const level = world.tide.level;
    if (Math.abs(level - bakedLevel) < 0.0005) return;
    bakedLevel = level;
    const drowned = world.geo.sandbars.map((b) => !sandbarOpen(b, world.tide));
    let v = 0;
    for (const z of w.zs) for (const x of w.xs) {
      const inside = x >= 0 && x <= 3600 && z >= 0 && z <= 2400;
      let d = inside ? level - heightAt(world.field, x, z) : 0.5;
      if (inside && d > 0) {
        const id = world.field.bar[Math.min(world.field.h - 1, Math.round(z / 4)) * world.field.w + Math.min(world.field.w - 1, Math.round(x / 4))];
        if (id && drowned[id - 1]) d += 0.2;
      }
      w.depth[v++] = d;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf.depth);
    gl.bufferData(gl.ARRAY_BUFFER, w.depth, gl.DYNAMIC_DRAW);
  }

  const groundY = (x, y) => Math.max(heightAt(world.field, x, y), world.tide.level - 0.05) * HEIGHT_SCALE;

  function render(view) {
    const W = canvas.width, H = canvas.height;
    gl.viewport(0, 0, W, H);
    const fogRgb = pal.deep.map((v) => v / 255);
    gl.clearColor(fogRgb[0], fogRgb[1], fogRgb[2], 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);

    const [tx, ty, tz] = view.target;
    const eye = [tx + Math.sin(view.yaw) * view.dist * Math.cos(view.pitch), ty + view.dist * Math.sin(view.pitch), tz + Math.cos(view.yaw) * view.dist * Math.cos(view.pitch)];
    const vp = mat4.multiply(mat4.perspective(view.fov, W / H, 20, 9000), mat4.lookAt(eye, view.target, [0, 1, 0]));
    const light = (() => { const l = [0.45, 0.8, 0.35]; const n = Math.hypot(...l); return l.map((v) => v / n); })();

    gl.useProgram(solid.program);
    gl.uniformMatrix4fv(solid.loc.uVP, false, vp);
    gl.uniform3fv(solid.loc.uLight, light);
    gl.uniform3fv(solid.loc.uEye, eye);
    gl.uniform3fv(solid.loc.uFog, fogRgb);
    gl.uniform1f(solid.loc.uLit, 1);
    const draw = (mesh, model = mat4.identity()) => { gl.uniformMatrix4fv(solid.loc.uModel, false, model); drawMesh(gl, solid, mesh); };

    draw(terrain);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -2);
    draw(road);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // Sandbar marker poles: green while open, red when drowned, standing in the water either way.
    for (const bar of world.geo.sandbars) {
      const open = sandbarOpen(bar, world.tide);
      for (let s = 0; s < bar.path.length - 1; s++) {
        const [ax, ay] = bar.path[s], [bx, by] = bar.path[s + 1];
        const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
        for (let d = 70; d < len; d += 80) for (const side of [-1, 1]) {
          const px = ax + (bx - ax) * (d / len) + nx * side * bar.radius * 0.62, py = ay + (by - ay) * (d / len) + ny * side * bar.radius * 0.62;
          draw(open ? poleOpen : poleShut, mat4.model(px, heightAt(world.field, px, py) * HEIGHT_SCALE, py, 0));
        }
      }
    }
    for (const p of world.pickups) {
      if (p.respawn > 0) continue;
      draw(pickup, mat4.model(p.x, groundY(p.x, p.y) + 16 + Math.sin(world.time * 3 + p.phase) * 2, p.y, world.time * 1.4 + p.phase, 1.25));
    }
    for (const k of world.karts) {
      const yaw = -(k.heading + (k.drift.active ? k.drift.dir * 0.32 : 0));
      const y = groundY(k.x, k.y) + (k.drift.hop > 0 ? 4 : 0);
      draw(kartMeshes.get(k), mat4.model(k.x, y, k.y, yaw, 1.45));
    }
    for (const h of world.hazards) {
      if (h.kind === 'anchor') draw(anchorMesh, mat4.model(h.x, groundY(h.x, h.y) + (h.z || 0), h.y, world.time * 4, 1.8));
      if (h.kind === 'gull') {
        const p = Math.min(1, h.t / h.warn), a = h.t * 5, rad = 90 * (1 - p);
        const gx = h.x + Math.cos(a) * rad, gz = h.y + Math.sin(a) * rad;
        draw(gullMesh, mat4.model(gx, groundY(h.x, h.y) + 30 + 140 * (1 - p), gz, -a - Math.PI / 2, 1.9));
      }
    }

    // Translucent layers: blob shadows, water, telegraph rings, shields.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(solid.loc.uLit, 0);
    const temp = [];
    const drawTemp = (m) => { const up = uploadMesh(gl, m); temp.push(up); draw(up); };
    for (const k of world.karts) drawTemp(buildDisc(k.x + 5, groundY(k.x, k.y) + 1.5, k.y + 5, 26, 18, [0, 0, 0, 0.32]));

    refreshWaterDepth();
    gl.useProgram(water.program);
    gl.uniformMatrix4fv(water.loc.uVP, false, vp);
    gl.uniform1f(water.loc.uLevel, world.tide.level * HEIGHT_SCALE);
    gl.uniform3fv(water.loc.uShallow, pal.shallow.map((v) => v / 255));
    gl.uniform3fv(water.loc.uDeep, pal.deep.map((v) => v / 255));
    gl.uniform3fv(water.loc.uEye, eye);
    gl.uniform3fv(water.loc.uFog, fogRgb);
    gl.uniform1f(water.loc.uTime, world.time);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf.pos);
    gl.enableVertexAttribArray(water.loc.aPos);
    gl.vertexAttribPointer(water.loc.aPos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, waterBuf.depth);
    gl.enableVertexAttribArray(water.loc.aDepth);
    gl.vertexAttribPointer(water.loc.aDepth, 1, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, waterBuf.idx);
    gl.drawElements(gl.TRIANGLES, waterBuf.count, gl.UNSIGNED_INT, 0);
    gl.disableVertexAttribArray(water.loc.aDepth);

    gl.useProgram(solid.program);
    gl.disable(gl.DEPTH_TEST);
    for (const h of world.hazards) {
      if (h.kind === 'anchor' && !h.landed) {
        const p = Math.min(1, h.t / h.flight), y = groundY(h.tx, h.ty) + 1;
        drawTemp(buildDisc(h.tx, y, h.ty, h.r, h.r, [1, 0.23, 0.19, 0.18 + 0.2 * p]));
        drawTemp(buildRing(h.tx, y + 0.5, h.ty, h.r * (1.4 - 0.4 * p) - 3, h.r * (1.4 - 0.4 * p) + 3, [1, 0.23, 0.19, 0.95], 10));
      }
      if (h.kind === 'gull') {
        const p = Math.min(1, h.t / h.warn), y = groundY(h.x, h.y) + 1;
        drawTemp(buildDisc(h.x, y, h.y, 60 - 36 * p, 30 - 16 * p, [0.08, 0.04, 0.12, 0.2 + 0.35 * p]));
        drawTemp(buildRing(h.x, y + 0.5, h.y, 46 - 22 * p, 50 - 22 * p, [1, 1, 1, 0.95], 8));
      }
      if (h.kind === 'kelp') drawTemp(buildDisc(h.x, groundY(h.x, h.y) + 1, h.y, h.r, h.r, [0.2, 0.65, 0.3, 0.75]));
    }
    for (const k of world.karts) {
      if (k.shield) drawTemp(buildRing(k.x, groundY(k.x, k.y) + 8, k.y, 24, 28, [1, 0.42, 0.24, 0.95], 9));
      if (k.boostT > 0 || k.surgeT > 0) drawTemp(buildDisc(k.x, groundY(k.x, k.y) + 2, k.y, 34, 34, [1, 0.75, 0.3, 0.28]));
    }
    gl.enable(gl.DEPTH_TEST);

    drawParticles(vp);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    for (const t of temp) { gl.deleteBuffer(t.pos); gl.deleteBuffer(t.nrm); gl.deleteBuffer(t.col); }
    return { vp, eye };
  }

  function drawParticles(vp) {
    const list = world.particles.list;
    if (!list.length) return;
    const pos = new Float32Array(list.length * 3), col = new Float32Array(list.length * 4), size = new Float32Array(list.length);
    list.forEach((p, i) => {
      const f = Math.max(0, 1 - p.t / p.life);
      const lift = p.kind === 'spray' ? 6 + (1 - f) * 10 : p.kind === 'flame' ? 6 : 4;
      pos.set([p.x, groundY(p.x, p.y) + lift, p.y], i * 3);
      const rgb = hexToRgb(p.color.length === 7 ? p.color : '#ffffff');
      col.set([...rgb, f * (p.kind === 'ring' ? 0 : 0.9)], i * 4);
      size[i] = (p.kind === 'spray' || p.kind === 'dust' ? p.size * 3.2 : p.size * 4.2) * (p.kind === 'flame' ? f + 0.4 : 1);
    });
    gl.useProgram(points.program);
    gl.uniformMatrix4fv(points.loc.uVP, false, vp);
    gl.uniform1f(points.loc.uScale, canvas.height * 0.9);
    const bind = (name, data, n) => {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
      gl.enableVertexAttribArray(points.loc[name]);
      gl.vertexAttribPointer(points.loc[name], n, gl.FLOAT, false, 0, 0);
      return b;
    };
    const bufs = [bind('aPos', pos, 3), bind('aCol', col, 4), bind('aSize', size, 1)];
    gl.drawArrays(gl.POINTS, 0, list.length);
    gl.disableVertexAttribArray(points.loc.aSize);
    bufs.forEach((b) => gl.deleteBuffer(b));
  }

  // Screen position of a world point at a height above the ground there.
  function toScreen(vp, x, y, lift) {
    return projectPoint(vp, x, groundY(x, y) + lift, y, canvas.width, canvas.height);
  }

  return { render, toScreen, groundY };
}

// 2D overlay in screen space: sandbar boards, pickup marks and non-stacking kart tags.
export function drawOverlayLabels(ctx, world, r3d, vp) {
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const bar of world.geo.sandbars) {
    const mid = bar.path[Math.floor(bar.path.length / 2)];
    const s = r3d.toScreen(vp, mid[0], mid[1] + bar.radius + 30, 4);
    if (!s) continue;
    const open = sandbarOpen(bar, world.tide);
    const label = `${bar.name} · ${open ? 'OPEN' : 'DROWNED'}`;
    ctx.font = '900 20px system-ui, sans-serif';
    const w = ctx.measureText(label).width + 26;
    ctx.fillStyle = open ? 'rgba(20,120,50,0.92)' : 'rgba(150,20,20,0.9)';
    ctx.beginPath(); ctx.roundRect(s.x - w / 2, s.y - 17, w, 34, 9); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillText(label, s.x, s.y + 1);
  }
  ctx.font = '900 15px system-ui, sans-serif';
  for (const p of world.pickups) {
    if (p.respawn > 0) continue;
    const s = r3d.toScreen(vp, p.x, p.y, 16);
    if (!s || s.depth > 1400) continue; // far boxes would show through the map panel
    ctx.font = '900 20px system-ui, sans-serif';
    ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(0,70,80,0.9)'; ctx.strokeText('?', s.x, s.y);
    ctx.fillStyle = '#ffffff'; ctx.fillText('?', s.x, s.y);
  }
  // Kart tags: lowest on screen first; each lifts until clear of tags already placed.
  // Each kart's body on screen blocks tags too, so no tag hides a kart.
  const tags = world.karts.map((k) => ({ k, s: r3d.toScreen(vp, k.x, k.y, 26), b: r3d.toScreen(vp, k.x, k.y, 8) })).filter((t) => t.s && t.b).sort((a, b) => b.s.y - a.s.y);
  const placed = tags.map(({ k, b }) => ({ k, x0: b.x - 26, x1: b.x + 26, y0: b.y - 22, y1: b.y + 18 }));
  ctx.font = '800 14px system-ui, sans-serif';
  for (const { k, s } of tags) {
    const label = k.isPlayer ? `YOU · P${k.place}` : `${k.place} ${k.spec.name}`;
    const w = ctx.measureText(label).width + 14;
    let lift = 0, rect;
    do {
      rect = { x0: s.x - w / 2, x1: s.x + w / 2, y0: s.y - 26 - lift, y1: s.y - 4 - lift };
      if (!placed.some((p) => p.k !== k && rect.x0 < p.x1 && rect.x1 > p.x0 && rect.y0 < p.y1 && rect.y1 > p.y0)) break;
      lift += 4;
    } while (lift < 200);
    placed.push(rect);
    if (lift > 0) { ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x, rect.y1); ctx.stroke(); }
    ctx.fillStyle = k.isPlayer ? '#ffffff' : 'rgba(10,20,30,0.78)';
    ctx.beginPath(); ctx.roundRect(rect.x0, rect.y0, w, 22, 6); ctx.fill();
    ctx.fillStyle = k.isPlayer ? '#111' : k.spec.color;
    ctx.fillText(label, s.x, rect.y0 + 11.5);
  }
  ctx.restore();
}
