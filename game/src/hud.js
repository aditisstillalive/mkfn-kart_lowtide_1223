// The slim race HUD: place/lap/clock, standings, one tide strip with forecast, map, item + drift +
// speed and countdown. HUD_PANELS lists each panel so shots keep karts out from under them.

import { VIEW_W, VIEW_H, DRIFT, SURFACES } from './config.js';
import { ITEMS, ITEM_ORDER } from './items.js';
import { tideWord, sandbarOpenAt } from './tide.js';
import { drawCourseMap } from './minimap.js';
import { drawItemIcon } from './itemIcons.js';

const PANEL = 'rgba(6,26,36,0.86)';

export const HUD_PANELS = {
  place: { x: 16, y: 16, w: 196, h: 92 },
  standings: { x: 16, y: 116, w: 150, h: 136 },
  headline: { x: 340, y: 14, w: 600, h: 50 },
  map: { x: VIEW_W - 216, y: 16, w: 200, h: 136 },
  item: { x: 16, y: VIEW_H - 100, w: 84, h: 84 },
  drift: { x: 108, y: VIEW_H - 76, w: 300, h: 60 },
};

function panel(ctx, { x, y, w, h }, r = 12) {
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

export function drawHud(ctx, world) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const p = world.player;
  drawPlaceAndLap(ctx, world, p);
  drawStandings(ctx, world);
  drawTideStrip(ctx, world);
  drawMap(ctx, world);
  drawItemSlot(ctx, p, world.time);
  drawDriftAndSpeed(ctx, p);
  if (world.phase === 'countdown') drawCountdown(ctx, world);
}

function drawPlaceAndLap(ctx, world, p) {
  const r = HUD_PANELS.place;
  panel(ctx, r);
  text(ctx, `${p.place}`, r.x + 12, r.y + 66, 64, '#ffffff', 900);
  text(ctx, ['st', 'nd', 'rd'][p.place - 1] || 'th', r.x + 50, r.y + 40, 24, '#ffd60a', 900);
  const lap = Math.min(world.laps, Math.max(1, Math.floor(p.total / world.geo.length) + 1));
  text(ctx, 'LAP', r.x + 112, r.y + 26, 13, 'rgba(255,255,255,0.7)');
  text(ctx, `${p.finished ? world.laps : lap}/${world.laps}`, r.x + 110, r.y + 62, 36, '#ffffff', 900);
  text(ctx, formatTime(p.finished ? p.finishTime : world.raceTime), r.x + 12, r.y + 84, 14, '#bff6ff', 700);
  const best = p.lapTimes.length ? Math.min(...p.lapTimes) : Infinity;
  text(ctx, `BEST ${formatTime(best)}`, r.x + 184, r.y + 84, 11, 'rgba(255,255,255,0.6)', 700, 'right');
}

function drawStandings(ctx, world) {
  const list = world.standings || world.karts, r = HUD_PANELS.standings, rowH = 21;
  panel(ctx, r, 10);
  list.forEach((k, i) => {
    const ry = r.y + 6 + i * rowH;
    if (k.isPlayer) { ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(r.x + 3, ry, r.w - 6, rowH - 1); }
    text(ctx, `${i + 1}`, r.x + 10, ry + 15, 12, '#ffffff', 900);
    ctx.fillStyle = k.spec.color;
    ctx.fillRect(r.x + 24, ry + 5, 12, 10);
    text(ctx, k.spec.name, r.x + 42, ry + 15, 12, k.isPlayer ? '#ffffff' : 'rgba(255,255,255,0.85)', k.isPlayer ? 900 : 800);
    if (k.item && k.rouletteT <= 0) drawItemIcon(ctx, k.item, r.x + r.w - 16, ry + 10, 0.3);
  });
}

// This lap's tide in words, then each lap's tide as a chip with its open-bar count.
function drawTideStrip(ctx, world) {
  const r = HUD_PANELS.headline, level = world.tide.level, bars = world.geo.sandbars;
  const open = bars.filter((b) => sandbarOpenAt(b, level));
  const flooded = world.track.fords.some((f) => level >= f.height - 0.06);
  ctx.fillStyle = open.length ? 'rgba(8,96,56,0.9)' : 'rgba(10,46,104,0.9)';
  ctx.beginPath(); ctx.roundRect(r.x, r.y, r.w, r.h, 12); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
  const arrow = world.tide.t < 1 ? (world.tide.to > world.tide.from ? '▲ ' : '▼ ') : '';
  text(ctx, `${arrow}LAP ${world.tide.lap + 1}: ${tideWord(level)}`, r.x + 14, r.y + 22, 17, '#ffffff', 900);
  const detail = open.length
    ? `${open.map((b) => b.name).join(' + ')} OPEN`
    : `ALL BARS DROWNED${flooded ? ' · FORD AWASH' : ''}`;
  text(ctx, detail, r.x + 14, r.y + 41, 12, open.length ? '#b8ffcf' : '#bfe0ff', 900);
  world.tide.schedule.forEach((lv, i) => {
    const cx = r.x + r.w - 3 * 92 - 8 + i * 92, cy = r.y + 7, now = i === world.tide.lap;
    const n = bars.filter((b) => sandbarOpenAt(b, lv)).length;
    ctx.fillStyle = now ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.25)';
    ctx.beginPath(); ctx.roundRect(cx, cy, 86, 36, 7); ctx.fill();
    if (now) { ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 2; ctx.stroke(); }
    text(ctx, `L${i + 1} ${tideWord(lv).split(' ')[0]}`, cx + 43, cy + 15, 11, now ? '#ffd60a' : '#ffffff', 900, 'center');
    text(ctx, `${n}/${bars.length} BARS`, cx + 43, cy + 30, 10, n ? '#2ee06a' : '#ff6b60', 900, 'center');
  });
}

function drawMap(ctx, world) {
  const r = HUD_PANELS.map;
  panel(ctx, r);
  drawCourseMap(ctx, world.geo, world.tide.level, r.x, r.y, r.w, r.h, { karts: world.karts, pad: 12 });
  text(ctx, world.track.name, r.x + 10, r.y + r.h - 7, 10, 'rgba(255,255,255,0.75)', 900);
}

function drawItemSlot(ctx, p, time) {
  const r = HUD_PANELS.item;
  panel(ctx, r, 14);
  if (p.item) {
    const id = p.rouletteT > 0 ? ITEM_ORDER[Math.floor(time * 18) % ITEM_ORDER.length] : p.item;
    drawItemIcon(ctx, id, r.x + r.w / 2, r.y + r.h / 2 - 6, 0.9);
    text(ctx, p.rouletteT > 0 ? '· · ·' : ITEMS[id].name, r.x + r.w / 2, r.y + r.h - 8, 10, ITEMS[id].color, 900, 'center');
    if (p.itemCount > 1 && p.rouletteT <= 0) text(ctx, `x${p.itemCount}`, r.x + r.w - 8, r.y + 20, 16, '#fff', 900, 'right');
  } else text(ctx, 'NO ITEM', r.x + r.w / 2, r.y + r.h / 2 + 4, 11, 'rgba(255,255,255,0.45)', 800, 'center');
  text(ctx, 'ITEM [X]', r.x + 4, r.y - 5, 11, 'rgba(255,255,255,0.85)', 800);
}

function drawDriftAndSpeed(ctx, p) {
  const r = HUD_PANELS.drift;
  panel(ctx, r);
  const max = DRIFT.tiers[2].at * 1.32;
  const charge = p.drift.active ? p.drift.charge : 0;
  text(ctx, p.boostT > 0 ? 'BOOST!' : p.drift.active ? 'DRIFT' : 'DRIFT [SPACE]', r.x + 10, r.y + 18, 12, p.boostT > 0 ? '#ffb13b' : '#fff', 900);
  const kmh = Math.round(p.speed * 0.32);
  text(ctx, `${kmh} KM/H · ${SURFACES[p.surface].label}`, r.x + r.w - 10, r.y + 18, 12, SURFACES[p.surface].spray ? '#7ff0ff' : '#ffe39a', 900, 'right');
  const bx = r.x + 10, by = r.y + 25, bw = r.w - 20, bh = 13;
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(bx, by, bw, bh);
  DRIFT.tiers.forEach((t, i) => {
    const x1 = bx + (t.at / max) * bw, next = i < 2 ? DRIFT.tiers[i + 1].at : max;
    ctx.fillStyle = t.color;
    ctx.globalAlpha = 0.25;
    ctx.fillRect(x1, by, ((next - t.at) / max) * bw, bh);
    ctx.globalAlpha = 1;
    ctx.fillRect(x1 - 1, by - 2, 2, bh + 4);
    text(ctx, t.name, x1 + 3, by + bh + 12, 10, t.color, 900);
  });
  ctx.fillStyle = p.drift.tier > 0 ? DRIFT.tiers[p.drift.tier - 1].color : '#ffffff';
  ctx.fillRect(bx, by, Math.min(1, charge / max) * bw, bh);
  if (p.boostT > 0) { ctx.fillStyle = '#ffb13b'; ctx.fillRect(bx, by + bh - 3, Math.min(1, p.boostT / 1.5) * bw, 3); }
}

function drawCountdown(ctx, world) {
  const n = Math.ceil(world.countdown), f = world.countdown - Math.floor(world.countdown);
  ctx.save();
  ctx.globalAlpha = 0.5 + f * 0.5;
  text(ctx, `${n}`, VIEW_W / 2, 250, 100 + f * 40, '#ffd60a', 900, 'center');
  ctx.restore();
  text(ctx, 'HOLD ↑ TO REV · DRIFT WITH SPACE · ITEMS WITH X · C CAMERA', VIEW_W / 2, 92, 14, '#ffffff', 800, 'center');
}

// A short message mid-screen, such as the camera mode after C.
export function drawToast(ctx, msg) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.font = '900 20px system-ui, sans-serif';
  const w = ctx.measureText(msg).width + 36;
  panel(ctx, { x: VIEW_W / 2 - w / 2, y: 150, w, h: 40 }, 10);
  text(ctx, msg, VIEW_W / 2, 177, 20, '#ffffff', 900, 'center');
}
