/**
 * Small synthesised sounds for ticks and finishing a column. Generated with
 * Web Audio so the bundle carries no audio files. Every call is best effort:
 * a browser that blocks audio until a gesture simply stays quiet.
 */
let ctx = null;

function audio() {
  if (typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) ctx = new Ctor();
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function note(ac, freq, start, length, gain = 0.12) {
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  osc.type = 'sine';
  osc.frequency.value = freq;
  amp.gain.setValueAtTime(0.0001, start);
  amp.gain.exponentialRampToValueAtTime(gain, start + 0.015);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(amp).connect(ac.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** A short bright "pop" for one tick. */
export function playTick() {
  try {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    note(ac, 880, t, 0.12);
    note(ac, 1320, t + 0.05, 0.14, 0.08);
  } catch {
    // Audio is decoration; never let it break a tick.
  }
}

/** A rising arpeggio for the last chore of the day. */
export function playDone() {
  try {
    const ac = audio();
    if (!ac) return;
    const t = ac.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => note(ac, f, t + i * 0.09, 0.32, 0.1));
  } catch {
    // As above.
  }
}
