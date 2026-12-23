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
  if (kind === 'tideIn' || kind === 'tideOut') { wash(kind === 'tideIn'); return; }
  const tones = { beep: [440, 0.14], go: [880, 0.35], boost: [300, 0.25], pickup: [1200, 0.08], hit: [140, 0.35], lap: [660, 0.2] };
  const [f, d] = tones[kind] || [500, 0.1];
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = kind === 'hit' ? 'square' : 'triangle';
  o.frequency.setValueAtTime(f, ac.currentTime);
  if (kind === 'boost') o.frequency.exponentialRampToValueAtTime(f * 2.5, ac.currentTime + d);
  if (kind === 'hit') o.frequency.exponentialRampToValueAtTime(50, ac.currentTime + d);
  g.gain.setValueAtTime(kind === 'beep' || kind === 'go' ? 0.12 : 0.08, ac.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + d);
  o.connect(g).connect(ac.destination);
  o.start();
  o.stop(ac.currentTime + d);
}

// The tide turning: a two-second wash of filtered noise that sweeps up as the water comes in and
// down as it drains, under a low horn note.
function wash(rising) {
  const t = ac.currentTime, len = 2.2;
  const buf = ac.createBuffer(1, Math.floor(ac.sampleRate * len), ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ac.createBufferSource();
  src.buffer = buf;
  const filter = ac.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = 0.8;
  filter.frequency.setValueAtTime(rising ? 300 : 1800, t);
  filter.frequency.exponentialRampToValueAtTime(rising ? 1800 : 300, t + len);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.001, t);
  g.gain.exponentialRampToValueAtTime(0.16, t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(filter).connect(g).connect(ac.destination);
  src.start(t);
  const horn = ac.createOscillator(), hg = ac.createGain();
  horn.type = 'sine';
  horn.frequency.setValueAtTime(rising ? 147 : 196, t);
  horn.frequency.linearRampToValueAtTime(rising ? 196 : 147, t + 0.9);
  hg.gain.setValueAtTime(0.06, t);
  hg.gain.exponentialRampToValueAtTime(0.001, t + 1.1);
  horn.connect(hg).connect(ac.destination);
  horn.start(t);
  horn.stop(t + 1.1);
}
