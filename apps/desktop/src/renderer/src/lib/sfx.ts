/** 8-bit WebAudio synth. No assets. */
let ctx: AudioContext | null = null;
let enabled = localStorage.getItem('gloire.sound') !== 'off';

export function setSound(on: boolean) {
  enabled = on;
  localStorage.setItem('gloire.sound', on ? 'on' : 'off');
}
export const soundEnabled = () => enabled;

function ac(): AudioContext | null {
  if (!enabled) return null;
  if (!ctx) ctx = new AudioContext();
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function tone(freq: number, t0: number, dur: number, type: OscillatorType = 'square', gain = 0.05) {
  const c = ac();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime + t0);
  g.gain.setValueAtTime(gain, c.currentTime + t0);
  g.gain.setValueAtTime(gain, c.currentTime + t0 + dur * 0.7);
  g.gain.linearRampToValueAtTime(0.0001, c.currentTime + t0 + dur);
  o.connect(g).connect(c.destination);
  o.start(c.currentTime + t0);
  o.stop(c.currentTime + t0 + dur + 0.02);
}

const N = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export const sfx = {
  click: () => tone(N(84), 0, 0.05, 'square', 0.03),
  coin: () => {
    tone(N(83), 0, 0.07, 'square', 0.05);
    tone(N(88), 0.07, 0.25, 'square', 0.05);
  },
  start: () => [60, 64, 67, 72].forEach((n, i) => tone(N(n), i * 0.08, 0.1, 'square', 0.05)),
  reward: () => [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => tone(N(n), i * 0.09, 0.12, 'square', 0.06)),
  conquest: () => {
    [55, 55, 55, 51, 58, 55, 51, 58, 55].forEach((n, i) => tone(N(n), i * 0.14, i === 2 || i === 8 ? 0.4 : 0.12, 'square', 0.06));
    tone(N(43), 0, 1.3, 'triangle', 0.08);
  },
  marshal: () => [76, 80, 83, 88, 92, 95].forEach((n, i) => tone(N(n), i * 0.07, 0.3, 'triangle', 0.07)),
  penalty: () => {
    tone(N(52), 0, 0.12, 'sawtooth', 0.05);
    tone(N(46), 0.12, 0.3, 'sawtooth', 0.05);
  },
  tick: () => tone(N(96), 0, 0.02, 'square', 0.015),
  /** paper slap when a post-it lands */
  stick: () => {
    tone(N(50), 0, 0.04, 'triangle', 0.06);
    tone(N(74), 0.02, 0.05, 'square', 0.02);
  },
  /** peel when a post-it is lifted */
  peel: () => tone(N(70), 0, 0.06, 'sawtooth', 0.015),
};
