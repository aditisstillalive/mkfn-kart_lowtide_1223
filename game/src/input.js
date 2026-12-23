// Keyboard and mouse input: held keys make a driver intent, clicks queue; reading a press uses it.

const held = new Set();
const pressed = new Set();
const clicks = [];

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
  canvas.addEventListener('mousedown', (e) => clicks.push(toCanvas(e)));
}

const any = (...codes) => codes.some((c) => held.has(c));

export function readDriverIntent() {
  const left = any('ArrowLeft', 'KeyA'), right = any('ArrowRight', 'KeyD');
  return {
    throttle: any('ArrowUp', 'KeyW') ? 1 : 0,
    brake: any('ArrowDown', 'KeyS') ? 1 : 0,
    steer: (right ? 1 : 0) - (left ? 1 : 0),
    drift: any('Space', 'ShiftLeft', 'ShiftRight'),
    fire: !!(wasPressed('KeyX') | wasPressed('KeyE') | wasPressed('ControlLeft')),
  };
}

export function wasPressed(code) {
  return pressed.delete(code);
}

export function takeClicks() {
  return clicks.splice(0, clicks.length);
}

// Unread presses drop only after a frame that ran a step.
export function endInputFrame(stepped) {
  if (stepped) pressed.clear();
}
