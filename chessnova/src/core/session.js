// Gemeinsame Basis aller Partien. Die Spielansicht kennt nur diese Schnittstelle;
// lokale, Computer- und Online-Partien unterscheiden sich allein hier.
import { Emitter } from './emitter.js';
import { Chess, START_FEN, other, boardResult, timeoutResult, uciToMove, canMate } from './rules.js';
import { Clock } from './clock.js';
import { engine, LEVELS } from '../engine/engine.js';
import { saveGame, setActiveGame, recordComputerGame } from '../data/history.js';

export class Session extends Emitter {
  chess = new Chess();
  result = null;
  drawOffer = null;
  players = { w: {}, b: {} };
  get turn() { return this.chess.turn(); }
  get lastMove() { return this.chess.history({ verbose: true }).at(-1) ?? null; }
  get plies() { return this.chess.history().length; }
  dispose() { this.clear(); }
}

// Zwei Spieler an einem Gerät oder gegen den Computer
export class LocalSession extends Session {
  constructor(o) {
    super();
    this.cfg = { mode: o.mode, base: o.base, inc: o.inc, level: o.level, human: o.human ?? null, startFen: o.startFen };
    this.mode = o.mode; this.players = o.players; this.id = o.id ?? `${o.mode}-${Date.now()}`;
    this.startedAt = o.startedAt ?? Date.now(); this.times = o.times ?? []; this.assisted = o.assisted ?? false; this.paused = false; this.thinking = false;
    this.chess = new Chess(o.startFen || START_FEN);
    for (const u of o.moves ?? []) this.chess.move(uciToMove(u));
    this.clock = new Clock(o.base === null ? null : o.base * 1000, o.inc * 1000, o.clock);
    this.stamps = o.stamps ?? []; this.turnAt = Date.now();
    if (o.moves?.length) this.paused = true; // fortgesetzte Partie startet pausiert
    this.timer = setInterval(() => this.#tick(), 100);
    if (!this.paused) this.#maybeThink();
  }
  get human() { return this.cfg.human; }
  get bottom() { return this.human ?? 'w'; }
  canMove(c) { return !this.result && !this.paused && this.turn === c && (this.human === null || this.human === c); }

  move(mv) {
    if (this.result || this.paused) return null;
    const c = this.turn; let m;
    try { m = this.chess.move(mv); } catch { return null; }
    this.stamps.push(this.clock.unlimited ? null : this.clock.snapshot());
    this.times.push(Date.now() - this.turnAt); this.turnAt = Date.now();
    if (this.plies >= 2) this.clock.press(c); // die Uhr startet nach dem ersten Zug beider Seiten
    if (this.drawOffer && this.drawOffer !== c) this.drawOffer = null;
    this.#save(); this.emit('move', m);
    const r = boardResult(this.chess);
    if (r) this.#finish(r); else this.#maybeThink();
    return m;
  }
  #maybeThink() {
    if (this.human === null || this.result || this.paused || this.turn === this.human || this.thinking) return;
    this.thinking = true; this.emit('change');
    const n = this.plies, t0 = Date.now(), token = (this.token = {});
    engine.bestMove({ fen: this.cfg.startFen || START_FEN, moves: this.uci(), level: this.cfg.level }).catch(() => null).then(async (u) => {
      const wait = Math.min(650, (this.clock.remaining(this.turn) ?? 1e6) / 40) - (Date.now() - t0);
      if (wait > 0) await new Promise((r) => setTimeout(r, wait));
      if (this.token !== token) return;
      this.thinking = false;
      if (this.result || this.paused || this.plies !== n) return this.emit('change');
      if (!u || !this.move(uciToMove(u))) { const ms = this.chess.moves({ verbose: true }); if (ms.length) this.move(ms[Math.floor(Math.random() * ms.length)]); }
    });
  }
  #cancelThink() { if (this.thinking) { this.token = null; this.thinking = false; engine.cancel(); } }
  #tick() {
    if (this.result) return;
    const f = this.clock.flagged();
    if (f) this.#finish(timeoutResult(this.chess, f)); else this.emit('tick');
  }
  uci() { return this.chess.history({ verbose: true }).map((m) => m.lan); }

  setPaused(p) {
    if (this.result || p === this.paused) return;
    this.paused = p;
    if (p) { this.#cancelThink(); this.clock.pause(); this.#save(); } else { this.turnAt = Date.now(); if (this.plies >= 2) this.clock.start(this.turn); this.#maybeThink(); }
    this.emit('change');
  }
  get canUndo() { return !this.result && !this.paused && this.plies > (this.human === 'b' ? 1 : 0); }
  undo() {
    if (!this.canUndo) return;
    this.#cancelThink();
    const n = this.human !== null && this.turn === this.human ? 2 : 1;
    for (let i = 0; i < n && this.plies; i++) { this.chess.undo(); this.times.pop(); const s = this.stamps.pop(); if (s) this.clock.set(s); }
    if (this.human !== null) this.assisted = true; // zählt nicht fürs Übungsrating
    this.drawOffer = null; this.turnAt = Date.now();
    if (this.plies >= 2) this.clock.start(this.turn); else this.clock.pause();
    this.#save(); this.emit('undo'); this.#maybeThink();
  }
  resign(c = this.human ?? this.turn) { if (!this.result) this.#finish(this.plies < 2 ? { winner: null, reason: 'aborted' } : { winner: other(c), reason: 'resign' }); }
  // Lokal: Angebot an den Mitspieler. Computer: entscheidet anhand der Stellungsbewertung.
  async offerDraw() {
    if (this.result || this.drawOffer) return;
    const c = this.human ?? this.turn; this.drawOffer = c; this.emit('change');
    if (this.human === null) return;
    const wasThinking = this.thinking; if (wasThinking) this.#cancelThink();
    const r = await engine.analyse({ fen: this.chess.fen(), movetime: 400, depth: 12 }).catch(() => null);
    if (this.result) return;
    const l = r?.lines[0]; const cpu = other(this.human);
    const s = l ? (l.mate !== undefined ? Math.sign(l.mate) * 9999 : l.cp) * (this.turn === cpu ? 1 : -1) : 0;
    this.drawOffer = null;
    if (l && this.plies >= 20 && s < -40) this.#finish({ winner: null, reason: 'agreement' });
    else { this.emit('draw-declined'); this.emit('change'); this.#maybeThink(); }
  }
  respondDraw(yes) { if (!this.drawOffer || this.result) return; this.drawOffer = null; if (yes) this.#finish({ winner: null, reason: 'agreement' }); else { this.emit('draw-declined'); this.emit('change'); } }

  #finish(r) {
    this.#cancelThink(); this.clock.pause(); this.result = r; this.drawOffer = null; setActiveGame(null);
    if (r.reason !== 'aborted') {
      this.record = this.toRecord();
      if (this.mode === 'computer') { const d = recordComputerGame(this.record); if (d !== null) this.record.delta = { [this.human]: d }; }
      saveGame(this.record);
    }
    this.emit('end', r);
  }
  toRecord() {
    const { mode, base, inc, level, startFen, human } = this.cfg;
    return { id: this.id, mode, base, inc, level, startFen, me: human, white: this.players.w, black: this.players.b, moves: this.uci(), times: this.times, result: this.result, assisted: this.assisted, startedAt: this.startedAt, endedAt: Date.now() };
  }
  #save() {
    if (this.result) return;
    if (!this.plies) return setActiveGame(null);
    setActiveGame({ ...this.cfg, players: this.players, id: this.id, startedAt: this.startedAt, times: this.times, stamps: this.stamps, assisted: this.assisted, moves: this.uci(), clock: this.clock.unlimited ? null : this.clock.snapshot() });
  }
  rematch(swap = false) {
    const { players: p, cfg } = this, s = swap && cfg.human !== null;
    return new LocalSession({ ...cfg, human: s ? other(cfg.human) : cfg.human, players: s ? { w: p.b, b: p.w } : p });
  }
  dispose() { if (!this.result && this.plies) { this.setPaused(true); } this.#cancelThink(); clearInterval(this.timer); super.dispose(); }
}

export function computerPlayer(level) { const l = LEVELS[level - 1]; return { name: l.name, avatar: 'cpu', rating: l.rating, cpu: true, level }; }
export { canMate };
