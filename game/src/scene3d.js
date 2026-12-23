// One WebGL frame: sand, road, scenery, the tide's water, trails, poles, start lights, item boxes,
// hazards, karts, flames, particles. Course meshes are built once and culled by tile.

import { SOLID_VS, SOLID_FS, WATER_VS, WATER_FS, POINTS_VS, POINTS_FS } from './shaders3d.js';
import { compileProgram, uploadMesh, drawMesh, drawMeshRanges, bindAttribute } from './glKit.js';
import { boxVisible, visibleRanges, splitByRegion } from './culling.js';
import { placeModel, IDENTITY, hexToRgb, projectPoint } from './math3d.js';
import { HEIGHT_SCALE, GRID_STEP, gridSize, gridIndices, buildTerrainMesh } from './terrainMesh.js';
import { buildWaterSheet, buildSeaSkirt } from './waterMesh.js';
import { buildRoadMesh } from './roadMesh.js';
import { buildPropsMesh, startLightSpots } from './propMeshes.js';
import { buildKartMesh } from './kartMeshes.js';
import * as pieces from './itemMeshes.js';
import { cameraMatrix } from './camera3d.js';
import { createTrails } from './trails3d.js';
import { PALETTES } from './config.js';
import { heightAt } from './heightfield.js';
import { sandbarOpen } from './tide.js';

export const KART_DRAW_SCALE = 1.7;
const KS = KART_DRAW_SCALE;

export function createScene3d(canvas) {
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl || !gl.getExtension('OES_element_index_uint')) throw new Error('WebGL with 32-bit indices is unavailable');
  const solid = compileProgram(gl, SOLID_VS, SOLID_FS);
  const water = compileProgram(gl, WATER_VS, WATER_FS);
  const points = compileProgram(gl, POINTS_VS, POINTS_FS);
  const up = (m) => uploadMesh(gl, m);
  const P = {
    box: up(pieces.itemBox()), anchor: up(pieces.anchor()), gull: up(pieces.gull()), flame: up(pieces.flame()),
    poleOpen: up(pieces.markerPole([0.16, 0.85, 0.4])), poleShut: up(pieces.markerPole([1, 0.24, 0.2])), chevron: up(pieces.chevron()),
    lampOff: up(pieces.lamp([0.2, 0.2, 0.22])), lampRed: up(pieces.lamp([1, 0.2, 0.15])), lampGreen: up(pieces.lamp([0.2, 1, 0.4])),
    shadow: up(pieces.unitDisc([0, 0, 0, 1])), disc: up(pieces.unitDisc([1, 1, 1, 1])),
    dashed: up(pieces.unitRing([1, 1, 1, 1], 0.88, 10)),
  };
  const karts = new Map(), skies = new Map();
  const courses = new Map();
  const trails = createTrails(gl);
  const pointBufs = { pos: gl.createBuffer(), col: gl.createBuffer(), size: gl.createBuffer() };
  let ptPos = new Float32Array(0), ptCol = ptPos, ptSize = ptPos;

  function courseFor(world) {
    if (courses.has(world.geo)) return courses.get(world.geo);
    const { field, geo, track } = world;
    const { gw, gh } = gridSize(field);
    const { idx, tiles } = gridIndices(gw, gh, GRID_STEP * field.cell);
    const terrain = uploadMesh(gl, buildTerrainMesh(field, track.time, idx));
    const pieces = (mesh) => splitByRegion(mesh, 600).map((r) => ({ mesh: uploadMesh(gl, r.mesh), box: [r.box[0] - 4, r.box[1] - 4, r.box[2] - 4, r.box[3] + 4, r.box[4] + 4, r.box[5] + 4] }));
    const sheet = buildWaterSheet(field), skirt = buildSeaSkirt(field);
    const waterBuf = (w, index) => {
      const b = (target, data) => { const x = gl.createBuffer(); gl.bindBuffer(target, x); gl.bufferData(target, data, gl.STATIC_DRAW); return x; };
      const a = (data) => b(gl.ARRAY_BUFFER, data);
      return { xz: a(w.xz), ground: a(w.ground), bar: a(w.bar), idx: b(gl.ELEMENT_ARRAY_BUFFER, index), count: index.length };
    };
    const poles = geo.sandbars.map((bar) => {
      const spots = [], arrows = [];
      for (let s = 0; s < bar.path.length - 1; s++) {
        const [ax, ay] = bar.path[s], [bx, by] = bar.path[s + 1];
        const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
        for (let d = 60; d < len - 20; d += 90) for (const side of [-1, 1]) {
          const x = ax + (bx - ax) * (d / len) + nx * side * bar.radius * 0.7, z = ay + (by - ay) * (d / len) + ny * side * bar.radius * 0.7;
          spots.push([x, heightAt(field, x, z) * HEIGHT_SCALE - 2, z]);
        }
        for (let d = 105; d < len - 60; d += 90) {
          const x = ax + (bx - ax) * (d / len), z = ay + (by - ay) * (d / len);
          arrows.push([x, heightAt(field, x, z) * HEIGHT_SCALE + 0.7, z, Math.atan2(bx - ax, by - ay)]);
        }
      }
      return Object.assign(spots, { arrows });
    });
    const c = {
      terrain, tiles, water: waterBuf(sheet, idx), skirt: waterBuf(skirt, skirt.idx), poles, lights: startLightSpots(geo),
      road: pieces(buildRoadMesh(geo, track.time, world.karts.length)), props: pieces(buildPropsMesh(world)),
    };
    courses.set(geo, c);
    return c;
  }

  function kartMesh(spec) {
    if (!karts.has(spec.id)) karts.set(spec.id, uploadMesh(gl, buildKartMesh(spec)));
    return karts.get(spec.id);
  }

  const standY = (world, x, y) => Math.max(heightAt(world.field, x, y), world.tide.level - 0.06) * HEIGHT_SCALE;

  function render(world, cam) {
    const W = canvas.width, H = canvas.height, pal = PALETTES[world.track.time];
    const course = courseFor(world);
    const { vp, eye } = cameraMatrix(cam, W, H);
    const stats = { calls: 0, tris: 0 };
    const ranges = visibleRanges(vp, course.tiles);
    const rangeTris = ranges.reduce((n, r) => n + r[1] / 3, 0);
    gl.viewport(0, 0, W, H);
    gl.clearColor(...pal.haze, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.BLEND);
    gl.useProgram(solid.program);
    const l = Math.hypot(...pal.sunDir);
    gl.uniform3fv(solid.loc.uLight, pal.sunDir.map((v) => v / l));
    gl.uniform3fv(solid.loc.uSun, pal.sun);
    gl.uniform3fv(solid.loc.uHaze, pal.haze);
    const draw = (mesh, model = IDENTITY, opts = {}) => {
      gl.uniformMatrix4fv(solid.loc.uModel, false, model);
      gl.uniform1f(solid.loc.uLit, opts.lit ?? 1);
      gl.uniform1f(solid.loc.uAlpha, opts.alpha ?? 1);
      gl.uniform4fv(solid.loc.uTint, opts.tint ?? [0, 0, 0, 0]);
      if (opts.ranges) drawMeshRanges(gl, solid, mesh, opts.ranges);
      else drawMesh(gl, solid, mesh);
      stats.calls += opts.ranges ? opts.ranges.length : 1;
      stats.tris += opts.ranges ? rangeTris : mesh.count / 3;
    };
    const drawPieces = (list) => { for (const p of list) if (boxVisible(vp, p.box)) draw(p.mesh); };
    // Sky: clip-space haze to blue.
    const fx = cam.x - eye[0], fz = cam.y - eye[2], fl = Math.hypot(fx, fz) || 1;
    const hz = projectPoint(vp, eye[0] + fx / fl * 11000, 0, eye[2] + fz / fl * 11000, W, H), hy = hz ? 1 - 2 * hz.y / H : -2;
    if (hy < 1) {
      if (!skies.has(pal)) {
        const top = [...pal.haze.map((v, i) => v * [0.5, 0.72, 1.05][i]), 1], low = [...pal.haze, 1];
        skies.set(pal, up({ pos: [-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 0, 0, 1, 1, 0, -1, 1, 0], nrm: Array(18).fill(0), col: [low, low, top, low, top, top].flat() }));
      }
      gl.uniformMatrix4fv(solid.loc.uVP, false, IDENTITY);
      gl.uniform3fv(solid.loc.uEye, [0, 0, 0]);
      gl.disable(gl.DEPTH_TEST);
      gl.depthMask(false);
      draw(skies.get(pal), placeModel(0, hy, 0, 0, 1, 1.01 - hy, 1), { lit: 0 });
    }
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.uniformMatrix4fv(solid.loc.uVP, false, vp);
    gl.uniform3fv(solid.loc.uEye, eye);

    draw(course.terrain, IDENTITY, { ranges });
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(-2, -4);
    drawPieces(course.road);
    gl.disable(gl.POLYGON_OFFSET_FILL);
    drawPieces(course.props);

    world.geo.sandbars.forEach((bar, i) => {
      const mesh = sandbarOpen(bar, world.tide) ? P.poleOpen : P.poleShut;
      const me = world.player, ex = me.x - eye[0], ez = me.y - eye[2], el = ex * ex + ez * ez;
      for (const [x, y, z] of course.poles[i]) {
        const t = ((x - eye[0]) * ex + (z - eye[2]) * ez) / el; // no post before the player
        if (t > 0 && t < 1 && Math.hypot(eye[0] + ex * t - x, eye[2] + ez * t - z) < 26) continue;
        draw(mesh, placeModel(x, y, z, 0.5));
      }
      if (mesh === P.poleOpen) for (const [x, y, z, yaw] of course.poles[i].arrows) draw(P.chevron, placeModel(x, y, z, yaw, 1.6));
    });
    const lit = world.phase === 'countdown' ? Math.min(5, Math.floor((3 - world.countdown) / 0.6) + 1) : 0;
    const green = world.phase !== 'countdown' && world.raceTime < 1.5;
    course.lights.forEach((s, i) => draw(green ? P.lampGreen : i < lit ? P.lampRed : P.lampOff, placeModel(s.x, s.y, s.z, s.yaw), { lit: green || i < lit ? 0 : 1 }));

    const spin = world.time * 1.3, bob = Math.sin(world.time * 2.6) * 2;
    for (const p of world.pickups) {
      if (p.respawn > 0) continue;
      draw(P.box, placeModel(p.x, standY(world, p.x, p.y) + 14 + bob, p.y, spin, 1.15));
    }
    for (const h of world.hazards) {
      if (h.kind === 'anchor') {
        const p = h.landed ? 1 : Math.min(1, h.t / h.flight);
        draw(P.anchor, placeModel(h.x, standY(world, h.x, h.y) + Math.sin(p * Math.PI) * 140, h.y, h.landed ? 0.4 : world.time * 6, 1.8));
      }
      if (h.kind === 'gull') {
        const p = Math.min(1, h.t / h.warn), after = Math.max(0, h.t - h.warn), a = Math.min(h.t, h.warn) * 4.5, rad = 110 * (1 - p) + after * 160;
        const gx = h.x + Math.cos(a) * rad, gz = h.y + Math.sin(a) * rad;
        draw(P.gull, placeModel(gx, standY(world, h.x, h.y) + 22 + 170 * (1 - p) * (1 - p) + after * 260, gz, -a - Math.PI / 2, 2.2, 2.2, 2.2, (1 - p) * 0.5));
      }
    }
    for (const k of world.karts) {
      const yaw = -(k.heading + (k.drift.active ? k.drift.dir * 0.34 : 0));
      const roll = k.drift.active ? k.drift.dir * 0.1 : 0;
      const y = Math.max(...[[0, 0], [24, 24], [24, -24], [-24, 24], [-24, -24]].map(([a, b]) => standY(world, k.x + a, k.y + b))) + (k.drift.hop > 0 ? 5 : 0);
      const flash = k.immuneT > 0 && Math.floor(world.time * 16) % 2 ? [1, 1, 1, 0.5] : undefined;
      draw(kartMesh(k.spec), placeModel(k.x, y, k.y, yaw, KS, KS, KS, roll), { tint: flash });
    }

    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const k of world.karts) draw(P.shadow, placeModel(k.x + 4, Math.max(heightAt(world.field, k.x, k.y) * HEIGHT_SCALE, 0) + 1.6, k.y + 5, -k.heading, 19 * KS, 1, 13 * KS), { lit: 0, alpha: 0.3 });
    drawWater(world, course, vp, eye, pal, ranges, stats);
    stats.tris += rangeTris;
    gl.useProgram(solid.program);
    trails.draw(world, solid, vp, (x, y) => standY(world, x, y) + 0.8);
    gl.useProgram(solid.program);
    for (const h of world.hazards) {
      if (h.kind === 'anchor' && !h.landed) {
        const p = Math.min(1, h.t / h.flight), y = standY(world, h.tx, h.ty) + 2.5, r = h.r * (1.4 - 0.4 * p);
        draw(P.disc, placeModel(h.tx, y, h.ty, 0, h.r, 1, h.r), { lit: 0, alpha: 0.2 + 0.25 * p, tint: [1, 0.2, 0.15, 1] });
        draw(P.dashed, placeModel(h.tx, y + 0.5, h.ty, world.time, r, 1, r), { lit: 0, tint: [1, 0.2, 0.15, 1] });
      }
      if (h.kind === 'gull') {
        const p = Math.min(1, h.t / h.warn), y = standY(world, h.x, h.y) + 2.5;
        draw(P.shadow, placeModel(h.x, y, h.y, 0, 56 - 30 * p, 1, 34 - 16 * p), { lit: 0, alpha: 0.25 + 0.35 * p });
        draw(P.dashed, placeModel(h.x, y + 0.5, h.y, -world.time * 2, 52 - 24 * p, 1, 52 - 24 * p), { lit: 0 });
      }
      if (h.kind === 'kelp') draw(P.disc, placeModel(h.x, standY(world, h.x, h.y) + 2, h.y, 0, h.r, 1, h.r), { lit: 0, alpha: 0.8, tint: [0.18, 0.55, 0.25, 1] });
    }
    for (const k of world.karts) {
      const y = standY(world, k.x, k.y);
      if (k.shield) draw(P.dashed, placeModel(k.x, y + 6, k.y, world.time * 3, 20 * KS, 1, 20 * KS), { lit: 0, tint: [1, 0.42, 0.24, 1] });
      if (k.boostT > 0 || k.surgeT > 0) {
        const c = Math.cos(k.heading), s = Math.sin(k.heading), len = 7 + Math.min(1, (k.boostT || 0.5) * 2) * (5 + 2 * k.boostTier);
        const tint = k.surgeT > 0 ? [0.5, 0.95, 1, 0.6] : k.boostTier >= 3 ? [1, 0.42, 0.82, 0.5] : undefined;
        draw(P.flame, placeModel(k.x - c * 14 * KS, y + 5 * KS, k.y - s * 14 * KS, -k.heading, len * KS * 0.75, 3.4 * KS, 3.4 * KS), { lit: 0, alpha: 0.9, tint });
        draw(P.disc, placeModel(k.x, y + 2, k.y, 0, 25 * KS, 1, 25 * KS), { lit: 0, alpha: 0.22, tint: k.surgeT > 0 ? [0.5, 0.95, 1, 1] : [1, 0.7, 0.25, 1] });
      }
    }
    drawParticles(world, vp);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    stats.calls += 2; // trails and particles
    return { vp, eye, stats, standY: (x, y) => standY(world, x, y) };
  }

  const resetAttributes = () => { for (let i = 0; i < 8; i++) gl.disableVertexAttribArray(i); };

  // One static sea sheet; only the level moves.
  function drawWater(world, course, vp, eye, pal, ranges, stats) {
    resetAttributes();
    gl.useProgram(water.program);
    const L = water.loc, drowned = [0, 1, 2].map((i) => (world.geo.sandbars[i] && !sandbarOpen(world.geo.sandbars[i], world.tide) ? 1 : 0));
    gl.uniformMatrix4fv(L.uVP, false, vp);
    gl.uniform1f(L.uLevel, world.tide.level);
    gl.uniform1f(L.uScale, HEIGHT_SCALE);
    gl.uniform1f(L.uTime, world.time);
    gl.uniform3fv(L.uDrowned, drowned);
    gl.uniform3fv(L.uShallow, pal.shallow.map((v) => v / 255));
    gl.uniform3fv(L.uDeep, pal.deep.map((v) => v / 255));
    gl.uniform3fv(L.uEye, eye);
    gl.uniform3fv(L.uHaze, pal.haze);
    for (const w of [course.water, course.skirt]) {
      bindAttribute(gl, L.aXZ, w.xz, 2);
      bindAttribute(gl, L.aGround, w.ground, 1);
      bindAttribute(gl, L.aBar, w.bar, 1);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, w.idx);
      for (const [start, count] of w === course.water ? ranges : [[0, w.count]]) gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_INT, start * 4);
      stats.calls += w === course.water ? ranges.length : 1;
    }
    resetAttributes();
  }

  function drawParticles(world, vp) {
    const list = world.particles.list;
    if (!list.length) return;
    const n = list.length;
    if (n > ptSize.length) { ptSize = new Float32Array(n * 2); ptPos = new Float32Array(n * 6); ptCol = new Float32Array(n * 8); }
    const pos = ptPos, col = ptCol, size = ptSize;
    list.forEach((p, i) => {
      const f = Math.max(0, 1 - p.t / p.life);
      const lift = p.kind === 'spray' ? 5 + (1 - f) * 16 : p.kind === 'star' ? 26 : 5;
      pos.set([p.x, standY(world, p.x, p.y) + lift, p.y], i * 3);
      col.set(hexToRgb(p.color), i * 4);
      col[i * 4 + 3] = f * 0.95;
      size[i] = p.size * (p.kind === 'spark' ? 4.6 : 3.4);
    });
    resetAttributes();
    gl.useProgram(points.program);
    gl.uniformMatrix4fv(points.loc.uVP, false, vp);
    gl.uniform1f(points.loc.uScale, canvas.height * 0.9);
    const fill = (b, data, loc, n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW); bindAttribute(gl, loc, b, n); };
    fill(pointBufs.pos, pos.subarray(0, n * 3), points.loc.aPos, 3);
    fill(pointBufs.col, col.subarray(0, n * 4), points.loc.aCol, 4);
    fill(pointBufs.size, size.subarray(0, n), points.loc.aSize, 1);
    gl.drawArrays(gl.POINTS, 0, list.length);
    resetAttributes();
  }

  return { render, gl };
}
