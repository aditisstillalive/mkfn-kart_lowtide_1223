// The course on top of the sand: the packed road with red-and-white kerbs for clear edges, the
// chequered start/finish, sandbar marker poles and their live OPEN / DROWNED boards, and props.

import { sandbarOpen } from './tide.js';
import { sampleAt } from './trackGeometry.js';

function tracePath(ctx, xs, ys, n) {
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  for (let i = 1; i < n; i++) ctx.lineTo(xs[i], ys[i]);
  ctx.closePath();
}

export function drawRoad(ctx, world, pal) {
  const geo = world.geo, hw = geo.halfWidth;
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  tracePath(ctx, geo.x, geo.y, geo.n);
  ctx.strokeStyle = 'rgba(40,30,20,0.25)';
  ctx.lineWidth = hw * 2 + 30;
  ctx.stroke();
  ctx.strokeStyle = '#f6f2ea';
  ctx.lineWidth = hw * 2 + 14;
  ctx.stroke();
  ctx.strokeStyle = '#e8322b';
  ctx.setLineDash([26, 26]);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = pal.roadEdge;
  ctx.lineWidth = hw * 2 - 2;
  ctx.stroke();
  ctx.strokeStyle = pal.road;
  ctx.lineWidth = hw * 2 - 8;
  ctx.stroke();
  // Racing-line groove worn into the road by everyone who drove it well.
  tracePath(ctx, geo.racingLine.x, geo.racingLine.y, geo.n);
  ctx.strokeStyle = 'rgba(60,48,36,0.22)';
  ctx.lineWidth = 26;
  ctx.stroke();
  tracePath(ctx, geo.x, geo.y, geo.n);
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3;
  ctx.setLineDash([30, 40]);
  ctx.stroke();
  ctx.restore();
  drawFinishLine(ctx, geo);
}

function drawFinishLine(ctx, geo) {
  const p = sampleAt(geo, 0);
  const a = Math.atan2(p.ty, p.tx);
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(a);
  const sq = 10, rows = 3, cols = Math.ceil((geo.halfWidth * 2) / sq);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      ctx.fillStyle = (r + c) % 2 ? '#111' : '#fff';
      ctx.fillRect(-rows * sq / 2 + r * sq, -geo.halfWidth + c * sq, sq, sq);
    }
  }
  // Gantry posts either side.
  ctx.fillStyle = '#222';
  ctx.fillRect(-6, -geo.halfWidth - 22, 12, 14);
  ctx.fillRect(-6, geo.halfWidth + 8, 12, 14);
  ctx.restore();
}

// Grid boxes painted on the road behind the line.
export function drawGridBoxes(ctx, world, gridSlot) {
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.7)';
  ctx.lineWidth = 3;
  for (let i = 0; i < world.karts.length; i++) {
    const g = gridSlot(world.geo, i);
    ctx.save();
    ctx.translate(g.x, g.y);
    ctx.rotate(g.heading);
    ctx.beginPath();
    ctx.moveTo(22, -14); ctx.lineTo(-18, -14); ctx.moveTo(22, 14); ctx.lineTo(-18, 14); ctx.moveTo(22, -14); ctx.lineTo(22, 14);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

export function drawSandbarMarkers(ctx, world, zoom) {
  for (const bar of world.geo.sandbars) {
    const open = sandbarOpen(bar, world.tide);
    // Marker poles along both edges of the bar's crest.
    for (let s = 0; s < bar.path.length - 1; s++) {
      const [ax, ay] = bar.path[s], [bx, by] = bar.path[s + 1];
      const len = Math.hypot(bx - ax, by - ay), nx = -(by - ay) / len, ny = (bx - ax) / len;
      for (let d = 70; d < len; d += 80) {
        for (const side of [-1, 1]) {
          const px = ax + (bx - ax) * (d / len) + nx * side * bar.radius * 0.62;
          const py = ay + (by - ay) * (d / len) + ny * side * bar.radius * 0.62;
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.beginPath(); ctx.arc(px + 3, py + 3, 5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = open ? '#2ee06a' : '#ff3b30';
          ctx.beginPath(); ctx.arc(px, py, 5.5, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff';
          ctx.beginPath(); ctx.arc(px, py, 2.2, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    // Live board at the middle of the bar.
    const mid = bar.path[Math.floor(bar.path.length / 2)];
    const s = 1 / zoom;
    ctx.save();
    // Hung below the bar, clear of the name tags that ride above karts crossing it.
    ctx.translate(mid[0], mid[1] + bar.radius + 26);
    ctx.scale(s * 1.35, s * 1.35);
    ctx.font = '900 15px system-ui, sans-serif';
    const label = `${bar.name} · ${open ? 'OPEN' : 'DROWNED'}`;
    const w = ctx.measureText(label).width + 22;
    ctx.fillStyle = open ? 'rgba(20,120,50,0.92)' : 'rgba(150,20,20,0.88)';
    ctx.beginPath(); ctx.roundRect(-w / 2, -14, w, 28, 8); ctx.fill();
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = '#fff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }
}

export function drawProps(ctx, world) {
  for (const p of world.track.props) {
    ctx.save();
    ctx.translate(p.x, p.y);
    if (p.kind === 'boat') {
      ctx.rotate(p.a);
      ctx.fillStyle = 'rgba(0,0,0,0.2)';
      ctx.beginPath(); ctx.ellipse(6, 6, 46, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f4efe6';
      ctx.beginPath(); ctx.moveTo(-44, -14); ctx.lineTo(30, -14); ctx.quadraticCurveTo(52, 0, 30, 14); ctx.lineTo(-44, 14); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#2b6cb0';
      ctx.fillRect(-40, -10, 64, 20);
      ctx.fillStyle = '#7a5230';
      ctx.fillRect(-12, -8, 18, 16);
    } else if (p.kind === 'post') {
      ctx.fillStyle = '#5a3d22';
      ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#7d5a35';
      ctx.beginPath(); ctx.arc(-1, -1, 5, 0, Math.PI * 2); ctx.fill();
    } else if (p.kind === 'flag') {
      ctx.fillStyle = '#333'; ctx.fillRect(-2, -40, 4, 40);
      ctx.fillStyle = '#ffd60a'; ctx.beginPath(); ctx.moveTo(2, -40); ctx.lineTo(30, -32); ctx.lineTo(2, -24); ctx.fill();
    } else if (p.kind === 'lighthouse') {
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.arc(8, 8, 44, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#6b6b6b'; ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
      for (let r = 38; r > 0; r -= 10) {
        ctx.fillStyle = (r / 10) % 2 < 1 ? '#f4f1ea' : '#d8342c';
        ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#ffe680'; ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.fill();
      const a = world.time * 0.8;
      ctx.fillStyle = 'rgba(255,240,160,0.22)';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, 420, a - 0.18, a + 0.18); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
