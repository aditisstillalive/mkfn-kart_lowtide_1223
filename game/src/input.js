// Keyboard and mouse input: held keys become a driver intent (throttle, brake, steer, drift, fire),
// clicks are queued in canvas coordinates for the menus.

const held = new Set();
const pressed = new Set();
const clicks = [];
let pointer = { x: 0, y: 0 };

export function installInput(canvas) {
  window.addEventListener('keydown', (e) => {
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
    if (!held.has(e.code)) pressed.add(e.code);
    held.add(e.code);
  });
  window.addEventListener('keyup', (e) => held.delete(e.code));
  window.addEventListener('blur', () => held.clear());
  const toCanvas = (e) => {
    const r = canvas.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * canvas.width, y: ((e.clientY - r.top) / r.height) * canvas.height };
  };
  canvas.addEventListener('mousemove', (e) => { pointer = toCanvas(e); });
  canvas.addEventListener('mousedown', (e) => { pointer = toCanvas(e); clicks.push(pointer); });
}

const any = (...codes) => codes.some((c) => held.has(c));

export function readDriverIntent() {
  const left = any('ArrowLeft', 'KeyA'), right = any('ArrowRight', 'KeyD');
  return {
    throttle: any('ArrowUp', 'KeyW') ? 1 : 0,
    brake: any('ArrowDown', 'KeyS') ? 1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: any('Space', 'ShiftLeft', 'ShiftRight'),
    fire: pressed.has('KeyX') || pressed.has('KeyE') || pressed.has('ControlLeft'),
  };
}

export function wasPressed(code) {
  return pressed.has(code);
}

export function takeClicks() {
  return clicks.splice(0, clicks.length);
}

export function pointerPos() {
  return pointer;
}

export function endInputFrame() {
  pressed.clear();
}
