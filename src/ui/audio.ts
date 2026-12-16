// Âm thanh tổng hợp bằng Web Audio: không dùng file âm thanh nào.
import { settings } from './storage.ts';

let ctx: AudioContext | null = null;

function ac(): AudioContext | null {
  if (!settings.sound) return null;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, start: number, dur: number, type: OscillatorType = 'sine', gain = 0.18, endFreq?: number) {
  const a = ac();
  if (!a) return;
  const t = a.currentTime + start;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + dur + 0.02);
}

export const sfx = {
  /** Gọi trong một thao tác của người chơi để trình duyệt cho phép phát âm thanh. */
  unlock: () => { ac(); },
  click: () => tone(660, 0, 0.06, 'triangle', 0.12),
  go: () => tone(320, 0, 0.18, 'triangle', 0.14, 760),
  honk: () => { tone(300, 0, 0.09, 'square', 0.07); tone(300, 0.12, 0.09, 'square', 0.07); },
  land: () => tone(520, 0, 0.07, 'sine', 0.1, 420),
  reveal: () => { tone(240, 0, 0.08, 'square', 0.05); tone(700, 0.05, 0.12, 'triangle', 0.12, 1100); },
  match: () => [523, 659, 784].forEach((f, i) => tone(f, i * 0.07, 0.16, 'triangle', 0.16)),
  win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.2, 'triangle', 0.16)),
  lose: () => [392, 330, 262].forEach((f, i) => tone(f, i * 0.16, 0.24, 'sine', 0.16)),
  star: (i: number) => tone(880 + i * 220, 0, 0.14, 'triangle', 0.14),
};

export function buzz(ms: number) {
  if (settings.vibrate) navigator.vibrate?.(ms);
}
