// Menus drawn on the canvas: the title screen (course cards with their tide schedules, kart colour
// picker, start button) over a live attract race, the pause card, and the results table with
// race-again / next-course buttons. Mouse clicks and keys both work.

import { VIEW_W, VIEW_H, ROSTER } from './config.js';
import { TRACKS } from './tracks.js';
import { ITEMS, ITEM_ORDER } from './items.js';
import { tideWord } from './tide.js';
import { drawCourseMap } from './minimap.js';
import { drawItemIcon } from './itemIcons.js';
import { formatTime } from './hud.js';

let buttons = [];

function button(ctx, id, label, x, y, w, h, primary) {
  ctx.fillStyle = primary ? '#ffd60a' : 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.fill();
  ctx.strokeStyle = primary ? '#fff3a0' : 'rgba(255,255,255,0.4)';
  ctx.lineWidth = 2; ctx.stroke();
  ctx.font = '900 20px system-ui, sans-serif';
  ctx.fillStyle = primary ? '#1b1500' : '#ffffff';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(label, x + w / 2, y + h / 2 + 1);
  buttons.push({ id, x, y, w, h });
}

export function hitButton(click) {
  const b = buttons.find((b) => click.x >= b.x && click.x <= b.x + b.w && click.y >= b.y && click.y <= b.y + b.h);
  return b ? b.id : null;
}

function label(ctx, s, x, y, size, color = '#fff', align = 'left', weight = 900) {
  ctx.font = `${weight} ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic';
  ctx.fillText(s, x, y);
}

export function drawTitle(ctx, sel, geos) {
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  g.addColorStop(0, 'rgba(4,30,44,0.55)');
  g.addColorStop(1, 'rgba(4,30,44,0.9)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  label(ctx, 'LOWTIDE', 60, 120, 96, '#ffffff');
  label(ctx, 'THE TIDE REDRAWS THE TRACK EVERY LAP', 64, 160, 24, '#7ff0ff');
  label(ctx, 'Sandbars open at low tide and drown at high tide. Wet sand slows, hard sand grips, shallows drift long.', 64, 192, 16, 'rgba(255,255,255,0.8)', 'left', 600);

  TRACKS.forEach((t, i) => {
    const x = 60 + i * 300, y = 226, w = 284, h = 280;
    const on = i === sel.track;
    ctx.fillStyle = on ? 'rgba(255,214,10,0.18)' : 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.roundRect(x, y, w, h, 16); ctx.fill();
    ctx.strokeStyle = on ? '#ffd60a' : 'rgba(255,255,255,0.25)'; ctx.lineWidth = on ? 3 : 1.5; ctx.stroke();
    label(ctx, `${i + 1}. ${t.name}`, x + 14, y + 30, 19, on ? '#ffd60a' : '#ffffff');
    drawCourseMap(ctx, geos[i], t.tide[1], x + 8, y + 38, w - 16, 150, { pad: 10 });
    t.tide.forEach((lv, l) => {
      const cx = x + 14 + l * 90;
      ctx.fillStyle = lv < 0.4 ? '#1e9aa8' : lv < 0.6 ? '#2a6fa8' : '#1b3f8a';
      ctx.beginPath(); ctx.roundRect(cx, y + 196, 84, 26, 6); ctx.fill();
      label(ctx, `L${l + 1} ${tideWord(lv).split(' ')[0]}`, cx + 42, y + 214, 12, '#fff', 'center');
    });
    wrap(ctx, t.blurb, x + 14, y + 244, w - 28, 15, 'rgba(255,255,255,0.8)');
    buttons.push({ id: `track${i}`, x, y, w, h });
  });

  label(ctx, 'YOUR KART', 60, 548, 18, '#bff6ff');
  ROSTER.forEach((r, i) => {
    const x = 60 + i * 100, y = 560;
    const on = i === sel.kart;
    ctx.fillStyle = r.color;
    ctx.beginPath(); ctx.roundRect(x, y, 88, 52, 10); ctx.fill();
    ctx.strokeStyle = on ? '#ffffff' : 'rgba(0,0,0,0.4)'; ctx.lineWidth = on ? 4 : 2; ctx.stroke();
    label(ctx, r.name, x + 44, y + 32, 14, '#111', 'center');
    buttons.push({ id: `kart${i}`, x, y, w: 88, h: 52 });
  });

  label(ctx, '6 ITEMS · STRONGER THE FURTHER BACK YOU ARE', 680, 548, 16, '#bff6ff');
  ITEM_ORDER.forEach((id, i) => {
    const x = 690 + (i % 3) * 180, y = 580 + Math.floor(i / 3) * 52;
    drawItemIcon(ctx, id, x + 16, y, 0.62);
    label(ctx, ITEMS[id].name, x + 40, y + 5, 13, ITEMS[id].color);
  });

  button(ctx, 'start', 'RACE ▶  (ENTER)', 60, 650, 290, 64, true);
  label(ctx, '↑↓←→ / WASD drive · SPACE drift (hold through the bend, release to boost) · X use item · ESC pause', 380, 690, 15, 'rgba(255,255,255,0.85)', 'left', 700);
  label(ctx, 'Click a course and a kart, or use ← → for course and ↑ ↓ for kart.', 380, 712, 14, 'rgba(255,255,255,0.6)', 'left', 600);
}

function wrap(ctx, s, x, y, w, lh, color) {
  ctx.font = '600 13px system-ui, sans-serif';
  ctx.fillStyle = color; ctx.textAlign = 'left';
  let line = '', yy = y;
  for (const word of s.split(' ')) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > w) { ctx.fillText(line, x, yy); line = word; yy += lh; } else line = test;
  }
  ctx.fillText(line, x, yy);
}

export function drawPause(ctx) {
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = 'rgba(4,20,30,0.6)';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  label(ctx, 'PAUSED', VIEW_W / 2, 330, 64, '#fff', 'center');
  button(ctx, 'resume', 'RESUME (ESC)', VIEW_W / 2 - 150, 380, 300, 56, true);
  button(ctx, 'restart', 'RESTART (R)', VIEW_W / 2 - 150, 450, 300, 56);
  button(ctx, 'menu', 'QUIT TO MENU (M)', VIEW_W / 2 - 150, 520, 300, 56);
}

// A slim results column on the right, so the finish line stays in view beside it.
export function drawResults(ctx, world) {
  buttons = [];
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  const list = world.standings || world.karts;
  const x = 868, y = 96, w = 396, rowH = 34, h = 118 + rowH * list.length + 132;
  ctx.fillStyle = 'rgba(4,24,36,0.88)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = '#ffd60a'; ctx.lineWidth = 3; ctx.stroke();
  const p = world.player;
  label(ctx, p.place === 1 ? 'YOU WIN!' : `YOU FINISHED P${p.place}`, x + w / 2, y + 48, 36, '#ffd60a', 'center');
  label(ctx, `${world.track.name} · TIDE ${world.track.tide.map((l) => tideWord(l).split(' ')[0]).join(' → ')}`, x + w / 2, y + 74, 12, '#bff6ff', 'center');
  const cols = [x + 22, x + 50, x + 230, x + 340];
  ['POS', 'DRIVER', 'TIME', 'BARS'].forEach((t, i) => label(ctx, t, cols[i], y + 102, 11, 'rgba(255,255,255,0.6)'));
  list.forEach((k, i) => {
    const ry = y + 110 + i * rowH;
    if (k.isPlayer) { ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x + 10, ry, w - 20, rowH - 3); }
    label(ctx, `${i + 1}`, cols[0], ry + 23, 18, i === 0 ? '#ffd60a' : '#fff');
    ctx.fillStyle = k.spec.color;
    ctx.beginPath(); ctx.roundRect(cols[1], ry + 9, 22, 14, 4); ctx.fill();
    label(ctx, k.isPlayer ? `${k.spec.name} (YOU)` : k.spec.name, cols[1] + 30, ry + 22, 15, '#fff');
    // Still racing: live gap to the winner and the lap they are on.
    const lapNow = Math.min(world.laps, Math.max(1, Math.floor(k.total / world.geo.length) + 1));
    const gap = `+${Math.max(0, (list[0].total - k.total) / 400).toFixed(1)}s L${lapNow}`;
    label(ctx, k.finished ? formatTime(k.finishTime) : gap, cols[2], ry + 22, 14, k.finished ? '#fff' : '#ffd9a0', 'left', 700);
    label(ctx, `${k.shortcutsTaken || 0}`, cols[3], ry + 22, 14, '#2ee06a', 'left', 800);
  });
  const by = y + 118 + rowH * list.length + 8;
  button(ctx, 'restart', 'RACE AGAIN (R)', x + 16, by, w - 32, 44, true);
  button(ctx, 'next', 'NEXT COURSE (N)', x + 16, by + 52, (w - 40) / 2, 40);
  button(ctx, 'menu', 'MENU (M)', x + 24 + (w - 40) / 2, by + 52, (w - 40) / 2, 40);
}
