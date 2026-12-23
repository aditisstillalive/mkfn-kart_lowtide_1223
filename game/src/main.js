// LOWTIDE entry point: sets up the canvas and the view (tilted WebGL, or top-down without WebGL),
// runs the screen flow (title → countdown → race → results, with pause), steps the simulation at a
// fixed rate and draws each frame. ?shot=<scene> renders a screenshot scene instead and holds it.

import { VIEW_W, VIEW_H, SIM_HZ } from './config.js';
import { TRACKS } from './tracks.js';
import { installInput, readDriverIntent, wasPressed, takeClicks, endInputFrame } from './input.js';
import { createRace, stepRace } from './race.js';
import { createCamera3d, followCamera3d, shakeCamera3d, cycleCameraMode, CAMERA_MODES } from './camera3d.js';
import { createView } from './view.js';
import { drawHud, drawToast } from './hud.js';
import { drawTitle, drawPause, drawResults, hitButton } from './menu.js';
import { buildTrackGeometry } from './trackGeometry.js';
import { heightAt } from './heightfield.js';
import { unlockAudio, setEngine, blip } from './audio.js';
import { SCENES } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW_W;
canvas.height = VIEW_H;

const shot = new URLSearchParams(location.search).get('shot');

const app = {
  screen: 'title',
  sel: { track: 0, kart: 0 },
  camMode: 'tide',
  world: null, cam: null, view: null, toast: null,
  titleGeos: TRACKS.map((t) => buildTrackGeometry(t)),
};

const groundUnder = (world, k) => Math.max(heightAt(world.field, k.x, k.y), world.tide.level) * 80;

function startAttract() {
  app.world = createRace({ trackIndex: app.sel.track, playerKart: app.sel.kart, seed: 77, allAi: true });
  app.world.countdown = 0.01;
  app.cam = createCamera3d(app.world.player, 'tide');
}

function startRace() {
  app.world = createRace({ trackIndex: app.sel.track, playerKart: app.sel.kart, seed: (Date.now() % 100000) + 1 });
  app.cam = createCamera3d(app.world.player, app.camMode);
  app.screen = 'race';
  status.textContent = `Racing ${TRACKS[app.sel.track].name}`;
}

function handleSoundEvents(world) {
  for (const e of world.events) {
    if (e.kind === 'go') blip('go');
    else if (e.kind === 'beep') blip('beep');
    else if (e.kind === 'tide') blip(e.rising ? 'tideIn' : 'tideOut');
    else if (e.kind === 'pickup' && e.kart.isPlayer) blip('pickup');
    else if (e.kind === 'hit' && e.kart.isPlayer) { blip('hit'); shakeCamera3d(app.cam, 0.35); }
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
  followCamera3d(app.cam, leader, dt, groundUnder(app.world, leader));
}

function updateRace(dt) {
  const w = app.world;
  if (wasPressed('Escape')) { app.screen = 'paused'; return; }
  if (wasPressed('KeyR')) { startRace(); return; }
  if (wasPressed('KeyC')) { app.toast = { text: `CAMERA: ${cycleCameraMode(app.cam)}`, t: 1.4 }; app.camMode = app.cam.mode; }
  stepRace(w, readDriverIntent(), dt);
  handleSoundEvents(w);
  followCamera3d(app.cam, w.player, dt, groundUnder(w, w.player));
  setEngine(w.player.speed, true);
  if (app.toast) { app.toast.t -= dt; if (app.toast.t <= 0) app.toast = null; }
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
  app.view.draw(w, app.cam);
  if (app.screen === 'title') { drawTitle(ctx, app.sel, app.titleGeos); return; }
  if (app.screen !== 'results') drawHud(ctx, w);
  if (app.toast) drawToast(ctx, app.toast.text);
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
  if (app.screen === 'results') {
    stepRace(app.world, readDriverIntent(), Math.min(elapsed, 1 / 30));
    followCamera3d(app.cam, app.world.player, elapsed, groundUnder(app.world, app.world.player));
  }
  acc = Math.min(acc, dt * 4);
  draw();
  endInputFrame();
  requestAnimationFrame(frame);
}

// A screenshot scene: a real race state seen through one of the play camera modes.
function renderShot(name) {
  const scene = SCENES[name] ? SCENES[name]() : SCENES.cover();
  if (!scene.cam.mode) { const c = createCamera3d(null, 'tide'); c.x = scene.cam.x; c.y = scene.cam.y - 60; c.h = 40; scene.cam = c; }
  app.view.draw(scene.world, scene.cam);
  if (scene.showResults) drawResults(ctx, scene.world, true);
  else drawHud(ctx, scene.world);
  status.textContent = `Screenshot scene ${name}, ${CAMERA_MODES[scene.cam.mode].label} camera, ${app.view.kind} view`;
}

window.addEventListener('keydown', unlockAudio, { once: true });
window.addEventListener('mousedown', unlockAudio, { once: true });
installInput(canvas);

app.view = await createView(ctx);
if (shot) renderShot(shot);
else {
  startAttract();
  requestAnimationFrame(frame);
}
