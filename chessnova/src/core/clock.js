// Schachuhr für lokale Partien. Rechnet mit Zeitstempeln statt mit Intervallen,
// bleibt also auch dann exakt, wenn der Browser Timer drosselt.
import { other } from './rules.js';

export class Clock {
  constructor(baseMs, incMs, saved) {
    this.unlimited = baseMs === null;
    this.inc = incMs;
    this.ms = saved ? { ...saved } : { w: baseMs, b: baseMs };
    this.running = null;
    this.since = 0;
  }
  remaining(color) {
    if (this.unlimited) return null;
    const used = this.running === color ? Date.now() - this.since : 0;
    return Math.max(0, this.ms[color] - used);
  }
  start(color) { this.#settle(); this.running = color; this.since = Date.now(); }
  pause() { this.#settle(); this.running = null; }
  // Spieler hat gezogen: Zeit abziehen, Inkrement gutschreiben, Gegner starten
  press(color) {
    this.#settle();
    if (!this.unlimited) this.ms[color] += this.inc;
    this.running = other(color); this.since = Date.now();
  }
  set(ms) { this.ms = { ...ms }; if (this.running) this.since = Date.now(); }
  flagged() { return !this.unlimited && this.running && this.remaining(this.running) <= 0 ? this.running : null; }
  snapshot() { return { w: this.remaining('w'), b: this.remaining('b') }; }
  #settle() {
    if (this.running && !this.unlimited) this.ms[this.running] = this.remaining(this.running);
    this.since = Date.now();
  }
}

export function formatClock(ms) {
  if (ms === null || ms === undefined) return '∞';
  const s = ms / 1000;
  if (s < 10) return s < 0.05 ? '0:00' : `0:0${(Math.floor(s * 10) / 10).toFixed(1)}`;
  const t = Math.ceil(s), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), r = String(t % 60).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}
