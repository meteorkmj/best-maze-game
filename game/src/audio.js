// Tiny WebAudio synth: footsteps, pickups, alarms and a soft level-clear
// arpeggio. No audio files, nothing loads over the network.

let ctx = null;
let muted = false;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

function ensureContext() {
  if (typeof window === 'undefined') return null;
  if (!ctx) {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return null;
    ctx = new AudioCtor();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, duration, type = 'sine', gain = 0.08, delay = 0, slideTo = null) {
  if (muted) return;
  const audio = ensureContext();
  if (!audio) return;
  const start = audio.currentTime + delay;
  const osc = audio.createOscillator();
  const amp = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(amp).connect(audio.destination);
  osc.start(start);
  osc.stop(start + duration + 0.05);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, 'triangle', 0.018); },
  bump() { tone(90, 0.09, 'square', 0.03); },
  shard() { tone(880, 0.16, 'sine', 0.07); tone(1318, 0.22, 'sine', 0.06, 0.07); },
  flask() { tone(520, 0.14, 'triangle', 0.06, 0, 760); },
  flare() { tone(300, 0.35, 'sawtooth', 0.025, 0, 900); },
  compass() { tone(660, 0.12, 'sine', 0.05); tone(990, 0.16, 'sine', 0.045, 0.09); },
  shadeHit() { tone(220, 0.4, 'sawtooth', 0.07, 0, 70); },
  unlock() { [523, 659, 784].forEach((f, i) => tone(f, 0.2, 'triangle', 0.06, i * 0.09)); },
  clear() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.3, 'triangle', 0.07, i * 0.11)); },
  out() { [392, 330, 262].forEach((f, i) => tone(f, 0.32, 'sine', 0.06, i * 0.16)); },
};
