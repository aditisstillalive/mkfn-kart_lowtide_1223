// The race HUD: place and lap counter, race clock and lap splits, live standings, the item slot
// with its roulette, the drift charge meter with its three tiers, the surface you're on, the
// minimap, the per-lap tide forecast, the tide gauge with each sandbar's crest marked, the
// tide-turn banner and the countdown.

import { VIEW_W, VIEW_H, DRIFT, SURFACES } from './config.js';
import { ITEMS, ITEM_ORDER } from './items.js';
import { tideWord, sandbarOpenAt } from './tide.js';
import { drawCourseMap } from './minimap.js';
import { drawItemIcon } from './itemIcons.js';

const ORD = ['1st', '2nd', '3rd', '4th', '5th', '6th'];
const PANEL = 'rgba(6,26,36,0.9)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function text(ctx, s, x, y, size, color = '#fff', weight = 800, align = 'left') {
  ctx.font = `${weight} ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export function formatTime(t) {
  if (!isFinite(t)) return '--:--.--';
  const m = Math.floor(t / 60), s = t - m * 60;
  return `${m}:${s.toFixed(2).padStart(5, '0')}`;
}

// slim: the tilted view keeps place/lap, item, drift, map and the tide banner, and drops the
// standings table and the tide gauge so the scene has room.
export function drawHud(ctx, world, slim = false) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const p = world.player;
  drawPlaceAndLap(ctx, world, p);
  if (!slim) drawStandings(ctx, world);
  drawItemSlot(ctx, p, world.time);
  drawDriftMeter(ctx, p);
  drawMapAndForecast(ctx, world);
  if (!slim) drawTideGauge(ctx, world);
  drawBanner(ctx, world);
  if (world.phase === 'countdown') drawCountdown(ctx, world);
  if (world.phase === 'finishing') drawFinishFlash(ctx, world);
}

function drawPlaceAndLap(ctx, world, p) {
  panel(ctx, 16, 16, 250, 128);
  const place = ORD[p.place - 1];
  text(ctx, place.replace(/\D+$/, ''), 30, 96, 84, '#ffffff', 900);
  text(ctx, place.replace(/^\d+/, ''), 30 + (p.place >= 10 ? 96 : 50), 66, 30, '#ffd60a', 900);
  text(ctx, `/ ${world.karts.length}`, 30 + 50, 96, 22, 'rgba(255,255,255,0.7)', 800);
  const lap = Math.min(world.laps, Math.max(1, Math.floor(p.total / world.geo.length) + 1));
  text(ctx, 'LAP', 150, 46, 16, 'rgba(255,255,255,0.7)');
  text(ctx, `${p.finished ? world.laps : lap}/${world.laps}`, 150, 92, 46, '#ffffff', 900);
  const t = p.finished ? p.finishTime : world.raceTime;
  text(ctx, formatTime(t), 30, 130, 18, '#bff6ff', 700);
  const best = p.lapTimes.length ? Math.min(...p.lapTimes) : Infinity;
  text(ctx, `BEST ${formatTime(best)}`, 140, 130, 14, 'rgba(255,255,255,0.65)', 700);
}

function drawStandings(ctx, world) {
  const list = world.standings || world.karts;
  const x = 16, y = 152, rowH = 27;
  panel(ctx, x, y, 250, 14 + rowH * list.length);
  const leader = list[0];
  list.forEach((k, i) => {
    const ry = y + 8 + i * rowH;
    if (k.isPlayer) {
      ctx.fillStyle = 'rgba(255,255,255,0.16)';
      ctx.fillRect(x + 4, ry, 242, rowH - 2);
    }
    text(ctx, `${i + 1}`, x + 12, ry + 19, 16, '#ffffff', 900);
    ctx.fillStyle = k.spec.color;
    ctx.beginPath(); ctx.roundRect(x + 32, ry + 5, 28, 15, 4); ctx.fill();
    text(ctx, k.isPlayer ? `${k.spec.name} ◀` : k.spec.name, x + 68, ry + 19, 14, '#ffffff', 800);
    let gap = '';
    if (k.finished) gap = formatTime(k.finishTime);
    else if (k !== leader) gap = `-${Math.max(0, (leader.total - k.total) / 400).toFixed(1)}s`;
    else gap = 'LEAD';
    text(ctx, gap, x + 240, ry + 19, 13, k.spinT > 0 ? '#ffd60a' : 'rgba(255,255,255,0.7)', 700, 'right');
    if (k.item) drawItemIcon(ctx, k.item, x + 166, ry + 12, 0.4);
  });
}

function drawItemSlot(ctx, p, time) {
  const x = 16, y = VIEW_H - 136, s = 120;
  panel(ctx, x, y, s, s, 16);
  if (p.item) {
    let id = p.item;
    if (p.rouletteT > 0) id = ITEM_ORDER[Math.floor(time * 18) % ITEM_ORDER.length];
    drawItemIcon(ctx, id, x + s / 2, y + s / 2 - 8, 1.25);
    text(ctx, p.rouletteT > 0 ? '· · ·' : ITEMS[id].name, x + s / 2, y + s - 12, 12, ITEMS[id].color, 900, 'center');
    if (p.itemCount > 1 && p.rouletteT <= 0) text(ctx, `x${p.itemCount}`, x + s - 12, y + 26, 20, '#fff', 900, 'right');
  } else {
    text(ctx, 'NO ITEM', x + s / 2, y + s / 2 + 5, 13, 'rgba(255,255,255,0.45)', 800, 'center');
  }
  text(ctx, 'ITEM [X]', x + 10, y - 6, 12, 'rgba(255,255,255,0.8)', 800);
}

function drawDriftMeter(ctx, p) {
  const x = 148, y = VIEW_H - 92, w = 300, h = 76;
  panel(ctx, x, y, w, h);
  const max = DRIFT.tiers[2].at * 1.32;
  const charge = p.drift.active ? p.drift.charge : 0;
  text(ctx, p.boostT > 0 ? 'BOOST!' : p.drift.active ? 'DRIFT CHARGE' : 'DRIFT [SPACE]', x + 12, y + 22, 14, p.boostT > 0 ? '#ffb13b' : '#fff', 900);
  const bx = x + 12, by = y + 32, bw = w - 24, bh = 16;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(bx, by, bw, bh);
  let prev = 0;
  DRIFT.tiers.forEach((t, i) => {
    const x0 = bx + (prev / max) * bw, x1 = bx + (t.at / max) * bw;
    ctx.fillStyle = t.color;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x1, by, (i < 2 ? (DRIFT.tiers[i + 1].at - t.at) / max : (max - t.at) / max) * bw, bh);
    ctx.globalAlpha = 1;
    ctx.fillRect(x1 - 1, by - 3, 2, bh + 6);
    text(ctx, t.name, x1 + 4, by + bh + 14, 11, t.color, 900);
    prev = t.at;
    void x0;
  });
  const tier = p.drift.tier;
  ctx.fillStyle = tier > 0 ? DRIFT.tiers[tier - 1].color : '#ffffff';
  ctx.fillRect(bx, by, Math.min(1, charge / max) * bw, bh);
  if (p.boostT > 0) {
    ctx.fillStyle = '#ffb13b';
    ctx.fillRect(bx, by + bh - 4, Math.min(1, p.boostT / 1.5) * bw, 4);
  }
  const surf = SURFACES[p.surface];
  const kmh = Math.round(p.speed * 0.32);
  panel(ctx, x + w + 10, y, 200, h);
  text(ctx, `${kmh}`, x + w + 24, y + 48, 40, '#ffffff', 900);
  text(ctx, 'KM/H', x + w + 24 + ctx.measureText(`${kmh}`).width + 6, y + 48, 13, 'rgba(255,255,255,0.65)', 800);
  text(ctx, `ON ${surf.label}`, x + w + 24, y + 68, 12, surfaceColor(p.surface), 900);
}

function surfaceColor(kind) {
  return { road: '#d9d9d9', kerb: '#ff8a80', hard: '#ffe39a', wet: '#c89b66', soft: '#e8c98a', shallow: '#7ff0ff', deep: '#4aa3ff', dune: '#a8d080' }[kind];
}

function drawMapAndForecast(ctx, world) {
  const x = VIEW_W - 266, y = 16, w = 250, h = 172;
  panel(ctx, x, y, w, h);
  drawCourseMap(ctx, world.geo, world.tide.level, x, y, w, h, { karts: world.karts, pad: 14 });
  text(ctx, world.track.name, x + 10, y + h - 8, 11, 'rgba(255,255,255,0.75)', 900);
  // Forecast: the course at each lap's tide.
  const fy = y + h + 8, fh = 92, fw = (w - 16) / 3;
  panel(ctx, x, fy, w, fh + 26);
  text(ctx, 'TIDE FORECAST', x + 10, fy + 17, 12, '#bff6ff', 900);
  world.tide.schedule.forEach((level, i) => {
    const cx = x + 4 + i * (fw + 4);
    const current = i === world.tide.lap;
    ctx.fillStyle = current ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.roundRect(cx, fy + 24, fw, fh - 2, 8); ctx.fill();
    if (current) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2; ctx.stroke(); }
    drawCourseMap(ctx, world.geo, level, cx, fy + 24, fw, fh - 30, { pad: 6, barWidth: 3.5 });
    const open = world.geo.sandbars.filter((b) => sandbarOpenAt(b, level)).length;
    text(ctx, `LAP ${i + 1}`, cx + 6, fy + fh + 2, 11, current ? '#ffd60a' : '#ffffff', 900);
    text(ctx, tideWord(level).split(' ')[0], cx + fw - 5, fy + fh + 2, 10, level < 0.4 ? '#7ff0ff' : level < 0.6 ? '#bfe6ff' : '#4aa3ff', 900, 'right');
    text(ctx, `${open}/${world.geo.sandbars.length} bars`, cx + fw / 2, fy + fh + 16, 10, open ? '#2ee06a' : '#ff6b60', 800, 'center');
  });
}

function drawTideGauge(ctx, world) {
  const x = VIEW_W - 266, y = 324, w = 250, h = 290;
  panel(ctx, x, y, w, h);
  const tide = world.tide;
  text(ctx, 'TIDE GAUGE', x + 12, y + 22, 13, '#bff6ff', 900);
  const word = tideWord(tide.level);
  text(ctx, word, x + w - 12, y + 22, 13, tide.level < 0.4 ? '#7ff0ff' : '#4aa3ff', 900, 'right');
  const tx = x + 16, ty = y + 34, tw = 46, th = h - 50;
  const lo = 0.1, hi = 0.95;
  const toY = (lv) => ty + th - ((lv - lo) / (hi - lo)) * th;
  ctx.fillStyle = '#e2cf9e';
  ctx.fillRect(tx, ty, tw, th);
  const wy = toY(tide.level);
  const g = ctx.createLinearGradient(0, wy, 0, ty + th);
  g.addColorStop(0, '#5fe3e0');
  g.addColorStop(1, '#0b4f75');
  ctx.fillStyle = g;
  ctx.fillRect(tx, wy, tw, ty + th - wy);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(tx - 4, wy - 2, tw + 8, 4);
  // Arrow showing where the water is heading.
  if (tide.t < 1) {
    const up = tide.to > tide.from;
    text(ctx, up ? '▲ FLOOD' : '▼ EBB', tx + tw / 2, wy + (up ? -8 : 20), 11, '#ffffff', 900, 'center');
  }
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(tx, ty, tw, th);
  // Lap marks on the left edge.
  tide.schedule.forEach((lv, i) => {
    const yy = toY(lv);
    ctx.fillStyle = i === tide.lap ? '#ffd60a' : 'rgba(255,255,255,0.8)';
    ctx.beginPath(); ctx.moveTo(tx - 2, yy); ctx.lineTo(tx - 10, yy - 5); ctx.lineTo(tx - 10, yy + 5); ctx.fill();
    text(ctx, `L${i + 1}`, tx + tw + 6, yy + 4, 10, i === tide.lap ? '#ffd60a' : 'rgba(255,255,255,0.75)', 900);
  });
  // Sandbar crests and the road ford, each a line you can watch the water cross.
  const marks = world.geo.sandbars.map((b) => ({ name: b.name, at: b.crest - 0.04, open: sandbarOpenAt(b, tide.level) }));
  for (const f of world.track.fords) marks.push({ name: 'ROAD FORD', at: f.height, open: tide.level < f.height, ford: true });
  marks.sort((a, b) => b.at - a.at);
  // Labels stack top to bottom at least 30 px apart, each tied to its line by a leader.
  let nextFree = ty + 14;
  marks.forEach((m) => {
    const yy = toY(m.at);
    const ly = Math.min(ty + th - 16, Math.max(nextFree, yy + 4));
    nextFree = ly + 30;
    ctx.strokeStyle = m.open ? '#2ee06a' : '#ff3b30';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 3]);
    ctx.beginPath(); ctx.moveTo(tx, yy); ctx.lineTo(tx + tw + 22, yy); ctx.lineTo(tx + tw + 34, ly - 4); ctx.stroke();
    ctx.setLineDash([]);
    text(ctx, m.name, tx + tw + 38, ly, 11, '#ffffff', 900);
    const state = m.ford ? (m.open ? 'DRY' : 'FLOODED') : m.open ? 'OPEN' : 'DROWNED';
    text(ctx, state, tx + tw + 38, ly + 13, 10, m.open ? '#2ee06a' : '#ff6b60', 900);
  });
}

// Always-on headline: what this lap's tide has done to the course, in one line.
function drawTideHeadline(ctx, world) {
  const level = world.tide.level;
  const bars = world.geo.sandbars;
  const open = bars.filter((b) => sandbarOpenAt(b, level));
  const fords = world.track.fords.filter((f) => level >= f.height).length;
  const x = 282, y = 16, w = VIEW_W - 282 - 282, h = 50;
  ctx.fillStyle = open.length ? 'rgba(8,96,56,0.92)' : 'rgba(10,46,104,0.92)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 1.5; ctx.stroke();
  const arrow = world.tide.t < 1 ? (world.tide.to > world.tide.from ? '▲ ' : '▼ ') : '';
  text(ctx, `${arrow}LAP ${world.tide.lap + 1}: ${tideWord(level)}`, x + 14, y + 22, 18, '#ffffff', 900);
  const detail = open.length
    ? `${open.map((b) => b.name).join(' + ')} OPEN — SHORTCUT${open.length > 1 ? 'S' : ''} UNCOVERED`
    : `ALL ${bars.length} SANDBARS DROWNED${fords ? ' · ROAD FORD FLOODED' : ''}`;
  text(ctx, detail, x + 14, y + 42, 13, open.length ? '#b8ffcf' : '#bfe0ff', 900);
  text(ctx, 'THE TIDE REDRAWS THE TRACK EVERY LAP', x + w - 12, y + 22, 11, 'rgba(255,255,255,0.7)', 800, 'right');
}

function drawBanner(ctx, world) {
  drawTideHeadline(ctx, world);
  const b = world.banners[world.banners.length - 1];
  if (!b) return;
  const a = Math.min(1, b.t * 4, (b.life - b.t) * 2);
  ctx.save();
  ctx.globalAlpha = a;
  const w = 520, x = VIEW_W / 2 - w / 2, y = 78;
  ctx.fillStyle = b.open ? 'rgba(10,110,60,0.9)' : 'rgba(10,50,110,0.9)';
  ctx.beginPath(); ctx.roundRect(x, y, w, 70 + b.lines.length * 20, 14); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, b.title, x + w / 2, y + 34, 30, '#ffffff', 900, 'center');
  text(ctx, b.sub, x + w / 2, y + 56, 14, "#fff6b0", 900, "center");
  b.lines.forEach((l, i) => text(ctx, l, x + w / 2, y + 78 + i * 20, 16, l.endsWith("OPEN") ? "#9dffb8" : "#ffb0a8", 900, "center"));
  ctx.restore();
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown);
  const f = world.countdown - Math.floor(world.countdown);
  ctx.save();
  ctx.globalAlpha = 0.5 + f * 0.5;
  text(ctx, `${n}`, VIEW_W / 2 - 15, 240, 110 + f * 40, '#ffd60a', 900, 'center');
  ctx.restore();
  text(ctx, 'HOLD ↑ TO REV · DRIFT WITH SPACE · ITEMS WITH X', VIEW_W / 2 - 15, 94, 15, '#ffffff', 800, 'center');
}

function drawFinishFlash(ctx, world) {
  const p = world.player;
  text(ctx, p.place === 1 ? 'FIRST ACROSS THE LINE!' : `FINISHED ${ORD[p.place - 1]}`, VIEW_W / 2 - 70, VIEW_H / 2 - 60, 56, '#ffd60a', 900, 'center');
}

// A short message in the middle of the screen, such as the camera mode after pressing C.
export function drawToast(ctx, msg) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '900 20px system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 36;
  panel(ctx, VIEW_W / 2 - w / 2, 150, w, 40, 10);
  text(ctx, msg, VIEW_W / 2, 177, 20, '#ffffff', 900, 'center');
}
