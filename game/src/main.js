// LOWTIDE entry point: sets up the canvas, runs the screen flow (title → countdown → race → results,
// with pause), steps the simulation at a fixed rate and draws each frame. ?shot=<scene> renders a
// screenshot scene instead and holds it still.

import { VIEW_W, VIEW_H, SIM_HZ } from './config.js';
import { TRACKS } from './tracks.js';
import { installInput, readDriverIntent, wasPressed, takeClicks, endInputFrame } from './input.js';
import { createRace, stepRace } from './race.js';
import { createCamera, followKart, shakeCamera } from './camera.js';
import { createTerrainLayers } from './renderTerrain.js';
import { renderRace } from './renderScene.js';
import { drawTitle, drawPause, drawResults, hitButton } from './menu.js';
import { buildTrackGeometry } from './trackGeometry.js';
import { unlockAudio, setEngine, blip } from './audio.js';
import { renderShot3d } from './view3d.js';
import { SCENES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const params = new URLSearchParams(location.search);
const shot = params.get('shot');

const app = {
  screen: 'title',
  sel: { track: 0, kart: 0 },
  world: null, layers: null, cam: null,
  titleGeos: TRACKS.map((t) => buildTrackGeometry(t)),
};

function startAttract() {
  app.world = createRace({ trackIndex: app.sel.track, playerKart: app.sel.kart, seed: 77, allAi: true });
  app.world.countdown = 0.01;
  app.layers = createTerrainLayers(app.world);
  app.cam = createCamera(app.world.player.x, app.world.player.y);
}

function startRace() {
  app.world = createRace({ trackIndex: app.sel.track, playerKart: app.sel.kart, seed: (Date.now() % 100000) + 1 });
  app.layers = createTerrainLayers(app.world);
  app.cam = createCamera(app.world.player.x, app.world.player.y);
  app.screen = 'race';
  status.textContent = `Racing ${TRACKS[app.sel.track].name}`;
}

function handleSoundEvents(world) {
  for (const e of world.events) {
    if (e.kind === 'go') blip('go');
    else if (e.kind === 'pickup' && e.kart.isPlayer) blip('pickup');
    else if (e.kind === 'hit' && e.kart.isPlayer) { blip('hit'); shakeCamera(app.cam, 0.35); }
    else if (e.kind === 'lap') blip('lap');
    else if (e.kind === 'item' && e.kart.isPlayer && (e.id === 'clam' || e.id === 'surge')) blip('boost');
  }
}

function updateTitle(dt) {
  if (wasPressed('ArrowLeft')) { app.sel.track = (app.sel.track + 2) % 3; startAttract(); }
  if (wasPressed('ArrowRight')) { app.sel.track = (app.sel.track + 1) % 3; startAttract(); }
  if (wasPressed('ArrowUp')) app.sel.kart = (app.sel.kart + 5) % 6;
  if (wasPressed('ArrowDown')) app.sel.kart = (app.sel.kart + 1) % 6;
  for (const c of takeClicks()) {
    const id = hitButton(c);
    if (!id) continue;
    if (id.startsWith('track')) { app.sel.track = Number(id.slice(5)); startAttract(); }
    else if (id.startsWith('kart')) app.sel.kart = Number(id.slice(4));
    else if (id === 'start') { startRace(); return; }
  }
  if (wasPressed('Enter') || wasPressed('Space')) { startRace(); return; }
  stepRace(app.world, readDriverIntent(), dt);
  const leader = app.world.standings ? app.world.standings[0] : app.world.player;
  followKart(app.cam, leader, dt);
}

function updateRace(dt) {
  const w = app.world;
  if (wasPressed('Escape')) { app.screen = 'paused'; return; }
  if (wasPressed('KeyR')) { startRace(); return; }
  stepRace(w, readDriverIntent(), dt);
  handleSoundEvents(w);
  followKart(app.cam, w.player, dt);
  setEngine(w.player.speed, true);
  // The table slides in just after the player crosses the line; the race finishes behind it.
  if (w.phase === 'results' || (w.phase === 'finishing' && w.raceTime - w.finishTime > 0.6)) { app.screen = 'results'; setEngine(0, false); status.textContent = `Finished P${w.player.place}`; }
}

function updateMenus() {
  const clicks = takeClicks().map(hitButton).filter(Boolean);
  const act = (id) => clicks.includes(id);
  if (app.screen === 'paused') {
    if (wasPressed('Escape') || act('resume')) app.screen = 'race';
    else if (wasPressed('KeyR') || act('restart')) startRace();
    else if (wasPressed('KeyM') || act('menu')) { app.screen = 'title'; startAttract(); }
  } else if (app.screen === 'results') {
    if (wasPressed('KeyR') || act('restart')) startRace();
    else if (wasPressed('KeyN') || act('next')) { app.sel.track = (app.sel.track + 1) % 3; startRace(); }
    else if (wasPressed('KeyM') || wasPressed('Escape') || act('menu')) { app.screen = 'title'; startAttract(); }
  }
}

function draw() {
  const w = app.world;
  if (app.screen === 'title') {
    renderRace(ctx, w, app.layers, app.cam, { hud: false });
    drawTitle(ctx, app.sel, app.titleGeos);
    return;
  }
  renderRace(ctx, w, app.layers, app.cam, { hud: app.screen !== 'results' });
  if (app.screen === 'paused') drawPause(ctx);
  if (app.screen === 'results') drawResults(ctx, w);
}

let last = performance.now(), acc = 0;
function frame(now) {
  const elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += elapsed;
  const dt = 1 / SIM_HZ;
  if (app.screen === 'title') { while (acc >= dt) { updateTitle(dt); acc -= dt; if (app.screen !== 'title') break; } }
  else if (app.screen === 'race') { while (acc >= dt) { updateRace(dt); acc -= dt; if (app.screen !== 'race') break; } }
  else { updateMenus(); acc = 0; }
  if (app.screen === 'results') stepRace(app.world, readDriverIntent(), Math.min(elapsed, 1 / 30));
  acc = Math.min(acc, dt * 4);
  draw();
  endInputFrame();
  requestAnimationFrame(frame);
}

function renderShot(name) {
  const scene = SCENES[name] ? SCENES[name]() : SCENES.cover();
  if (new URLSearchParams(location.search).get('view') === '3d' && scene.view3d) {
    renderShot3d(ctx, scene);
    status.textContent = `Screenshot scene ${name} (tilted view)`;
    return;
  }
  const layers = createTerrainLayers(scene.world);
  renderRace(ctx, scene.world, layers, scene.cam, { hud: !scene.showResults });
  if (scene.showResults) drawResults(ctx, scene.world);
  status.textContent = `Screenshot scene ${name}`;
}

window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('mousedown', unlockAudio, { once: true });
installInput(canvas);

if (shot) renderShot(shot);
else {
  startAttract();
  requestAnimationFrame(frame);
}
