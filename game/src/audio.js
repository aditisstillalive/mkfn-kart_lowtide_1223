// Synthesised sound, no audio files: an engine tone that follows the player's speed, and short
// blips for countdown, boost, pickups, hits and the tide turning. Starts on the first key or click.

let ac = null, engine = null, engineGain = null;

export function unlockAudio() {
  if (ac) return;
  try {
    ac = new AudioContext();
    engine = ac.createOscillator();
    engine.type = 'sawtooth';
    const filter = ac.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    engineGain = ac.createGain();
    engineGain.gain.value = 0;
    engine.connect(filter).connect(engineGain).connect(ac.destination);
    engine.start();
  } catch {
    ac = null;
  }
}

export function setEngine(speed, active) {
  if (!ac) return;
  engine.frequency.setTargetAtTime(55 + speed * 0.32, ac.currentTime, 0.05);
  engineGain.gain.setTargetAtTime(active ? 0.035 : 0, ac.currentTime, 0.1);
}

export function blip(kind) {
  if (!ac) return;
  const tones = { count: [440, 0.12], go: [880, 0.3], boost: [300, 0.25], pickup: [1200, 0.08], hit: [140, 0.35], tide: [220, 0.8], lap: [660, 0.2] };
  const [f, d] = tones[kind] || [500, 0.1];
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = kind === 'hit' ? 'square' : 'triangle';
  o.frequency.setValueAtTime(f, ac.currentTime);
  if (kind === 'boost' || kind === 'tide') o.frequency.exponentialRampToValueAtTime(f * 2.5, ac.currentTime + d);
  if (kind === 'hit') o.frequency.exponentialRampToValueAtTime(50, ac.currentTime + d);
  g.gain.setValueAtTime(0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
  o.connect(g).connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + d);
}
