// Alle Klänge werden live synthetisiert – keine Audiodateien nötig.
import { settings } from '../data/settings.js';
let ctx = null, master = null;
function ac() {
  if (!ctx) { const C = globalThis.AudioContext ?? globalThis.webkitAudioContext; if (!C) return null; ctx = new C(); master = ctx.createDynamicsCompressor(); master.connect(ctx.destination); }
  if (ctx.state !== 'running') ctx.resume().catch(() => {});
  return ctx;
}
// iOS erlaubt Ton erst nach einer Berührung
export const unlockAudio = () => { const once = () => { ac(); removeEventListener('pointerup', once); }; addEventListener('pointerup', once); };

function tone(f, t, dur, { type = 'sine', gain = 0.3, to, attack = 0.004 } = {}) {
  const o = ctx.createOscillator(), g = ctx.createGain(), s = ctx.currentTime + t; o.type = type; o.frequency.setValueAtTime(f, s); if (to) o.frequency.exponentialRampToValueAtTime(to, s + dur);
  g.gain.setValueAtTime(0.0001, s); g.gain.exponentialRampToValueAtTime(gain * settings.volume + 0.0001, s + attack); g.gain.exponentialRampToValueAtTime(0.0001, s + dur); o.connect(g).connect(master); o.start(s); o.stop(s + dur + 0.02);
}
let nb = null;
function knock(t, { freq = 900, gain = 0.8, dur = 0.07, q = 1.2 } = {}) {
  if (!nb) { nb = ctx.createBuffer(1, ctx.sampleRate / 4, ctx.sampleRate); const d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.currentTime + t, n = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); n.buffer = nb; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(gain * settings.volume, s); g.gain.exponentialRampToValueAtTime(0.0001, s + dur); n.connect(f).connect(g).connect(master); n.start(s); n.stop(s + dur + 0.02);
}
const S = {
  move() { knock(0, { freq: 780, gain: 0.9 }); tone(190, 0, 0.09, { gain: 0.35, to: 120 }); },
  capture() { knock(0, { freq: 1500, gain: 0.9, dur: 0.05 }); knock(0.045, { freq: 620, gain: 1, dur: 0.1 }); tone(150, 0.045, 0.14, { gain: 0.45, to: 80 }); },
  castle() { S.move(); knock(0.11, { freq: 700, gain: 0.8 }); tone(180, 0.11, 0.09, { gain: 0.3, to: 120 }); },
  check() { S.move(); tone(740, 0.05, 0.22, { type: 'triangle', gain: 0.22 }); tone(988, 0.13, 0.3, { type: 'triangle', gain: 0.2 }); },
  mate() { S.capture(); [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12 + i * 0.09, 0.7, { type: 'triangle', gain: 0.22 })); tone(98, 0.1, 1.2, { gain: 0.4 }); },
  start() { [392, 523, 784].forEach((f, i) => tone(f, i * 0.08, 0.35, { type: 'triangle', gain: 0.18 })); },
  end() { [659, 523, 392].forEach((f, i) => tone(f, i * 0.13, 0.5, { type: 'triangle', gain: 0.18 })); },
  low() { tone(880, 0, 0.09, { type: 'square', gain: 0.07 }); tone(880, 0.16, 0.09, { type: 'square', gain: 0.07 }); },
  correct() { tone(659, 0, 0.16, { type: 'triangle', gain: 0.2 }); tone(988, 0.1, 0.36, { type: 'triangle', gain: 0.2 }); },
  wrong() { tone(233, 0, 0.18, { type: 'triangle', gain: 0.28 }); tone(185, 0.13, 0.3, { type: 'triangle', gain: 0.28 }); },
  notify() { tone(880, 0, 0.18, { gain: 0.18 }); tone(1175, 0.12, 0.3, { gain: 0.16 }); },
};
export function play(name) { if (!settings.sound || settings.volume <= 0) return; try { if (ac()) S[name]?.(); } catch { /* Ton ist optional */ } }
export function moveSound(m) { play(m.san.endsWith('#') ? 'mate' : m.san.endsWith('+') ? 'check' : m.captured ? 'capture' : 'kq'.includes(m.flags) || m.san.startsWith('O') ? 'castle' : 'move'); }
export const buzz = (p) => { if (settings.haptics) try { navigator.vibrate?.(p); } catch { /* nicht unterstützt */ } };
