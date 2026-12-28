// Engine-Verwaltung: Stockfish (WASM-Worker) wenn verfügbar, sonst die eingebaute Engine.
// Anfragen laufen nacheinander; cancel() bricht laufende Anfragen ab.
import { START_FEN } from '../core/rules.js';
import MINI_SRC from 'worker:./mini.worker.js';
import { think } from './mini.js';

export const LEVELS = [
  { id: 1, name: 'Anfänger', rating: 500, mini: { depth: 1, time: 100, noise: 170, blunder: 0.28 } },
  { id: 2, name: 'Leicht', rating: 850, mini: { depth: 2, time: 150, noise: 90, blunder: 0.12 } },
  { id: 3, name: 'Mittel', rating: 1200, mini: { depth: 3, time: 250, noise: 45, blunder: 0.04 } },
  { id: 4, name: 'Fortgeschritten', rating: 1550, sf: { skill: 3, depth: 5, time: 200 }, mini: { depth: 4, time: 350, noise: 22, blunder: 0 } },
  { id: 5, name: 'Schwer', rating: 1900, sf: { skill: 8, depth: 7, time: 300 }, mini: { depth: 6, time: 600, noise: 8, blunder: 0 } },
  { id: 6, name: 'Experte', rating: 2350, sf: { skill: 15, depth: 11, time: 500 }, mini: { depth: 9, time: 1200, noise: 0, blunder: 0 } },
  { id: 7, name: 'Meister', rating: 2850, sf: { skill: 20, depth: 22, time: 1300 }, mini: { depth: 30, time: 2500, noise: 0, blunder: 0 } },
];

// ── Stockfish über UCI ──────────────────────────────────────────────────────
class Stockfish {
  name = 'Stockfish 10';
  static async open() {
    if (!/^https?:$/.test(location.protocol)) throw new Error('needs http');
    const url = new URL('engine/stockfish.wasm.js', document.baseURI);
    const e = new Stockfish();
    e.w = new Worker(url);
    await new Promise((ok, no) => {
      const t = setTimeout(() => no(new Error('timeout')), 12000);
      e.w.onerror = (x) => { clearTimeout(t); no(new Error(x.message || 'worker error')); };
      e.w.onmessage = ({ data }) => { if (String(data).includes('uciok')) { clearTimeout(t); ok(); } };
      e.w.postMessage('uci');
    }).catch((err) => { e.w.terminate(); throw err; });
    e.w.onmessage = ({ data }) => e.line(String(data));
    e.w.onerror = () => { e.dead = true; e.finish?.([]); };
    return e;
  }
  line(l) {
    if (!this.finish) return;
    if (l.startsWith('info') && l.includes(' pv ') && !/(upper|lower)bound/.test(l)) {
      const k = +(l.match(/ multipv (\d+)/)?.[1] ?? 1) - 1, m = l.match(/ score (cp|mate) (-?\d+)/);
      if (!m) return;
      this.lines[k] = { depth: +(l.match(/ depth (\d+)/)?.[1] ?? 0), [m[1]]: +m[2], pv: l.split(' pv ')[1].trim().split(/\s+/) };
      if (k === 0) this.onInfo?.(this.lines.filter(Boolean));
    } else if (l.startsWith('bestmove')) {
      const bm = l.split(' ')[1]; const f = this.finish; this.finish = null;
      f(this.lines.filter(Boolean), bm === '(none)' ? null : bm);
    }
  }
  run({ fen = START_FEN, moves = [], depth, movetime, multipv = 1, skill = 20 }, onInfo) {
    return new Promise((res) => {
      this.lines = []; this.onInfo = onInfo;
      this.finish = (lines, best) => res({ lines, best: best ?? lines[0]?.pv[0] ?? null });
      const p = (c) => this.w.postMessage(c);
      p(`setoption name Skill Level value ${skill}`); p(`setoption name MultiPV value ${multipv}`);
      p(`position fen ${fen}${moves.length ? ' moves ' + moves.join(' ') : ''}`);
      p(`go${depth ? ` depth ${depth}` : ''}${movetime ? ` movetime ${movetime}` : ''}`);
    });
  }
  abort() { if (this.finish) this.w.postMessage('stop'); }
}

// ── Eingebaute Engine im Blob-Worker (oder notfalls im Hauptthread) ─────────
class Mini {
  name = 'ChessNova-Engine';
  static open() {
    const e = new Mini(); e.spawn(); return e;
  }
  spawn() {
    try {
      const url = URL.createObjectURL(new Blob([MINI_SRC], { type: 'text/javascript' }));
      this.w = new Worker(url);
      this.w.onmessage = ({ data }) => { if (this.pending?.id === data.id) { const p = this.pending; this.pending = null; p.res({ lines: data.lines, best: data.lines[0]?.pv[0] ?? null }); } };
      this.w.onerror = (x) => { x.preventDefault?.(); this.w = null; const p = this.pending; this.pending = null; if (p) this.inline(p.req).then(p.res); };
    } catch { this.w = null; }
  }
  inline(req) { return new Promise((r) => setTimeout(() => { let lines = []; try { lines = think({ ...req, movetime: Math.min(req.movetime ?? 300, 400) }); } catch { /* leer */ } r({ lines, best: lines[0]?.pv[0] ?? null }); }, 30)); }
  run({ fen = START_FEN, moves = [], depth, movetime, multipv }) {
    const req = { fen, moves, depth: depth ?? 30, movetime: movetime ?? 1500, multipv: multipv ?? 1 };
    if (!this.w) return this.inline(req);
    return new Promise((res) => { const id = Math.random(); this.pending = { id, res, req }; this.w.postMessage({ id, req }); });
  }
  abort() { if (this.pending && this.w) { const p = this.pending; this.pending = null; this.w.terminate(); this.spawn(); p.res({ lines: [], best: null }); } }
}

const gauss = () => Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());

class EngineHub {
  #sf = null; #mini = null; #tail = Promise.resolve(); #current = null; #gen = 0;
  get mini() { return (this.#mini ??= Mini.open()); }
  // Stockfish nur bei Bedarf laden; bei Fehlschlag dauerhaft auf Mini ausweichen
  strong() {
    if (this.#sf?.dead) this.#sf = null;
    return (this.#sfPromise ??= Stockfish.open().then((e) => (this.#sf = e), () => null)).then((e) => (e && !e.dead ? e : this.mini));
  }
  #sfPromise = null;
  #enqueue(job) {
    const gen = this.#gen;
    const p = this.#tail.then(() => (gen === this.#gen ? job() : null));
    this.#tail = p.catch(() => {});
    return p;
  }
  cancel() { this.#gen++; this.#current?.abort(); }

  // Zug des Computergegners
  async bestMove({ fen, moves, level }) {
    const L = LEVELS[level - 1];
    return this.#enqueue(async () => {
      if (L.sf) {
        const e = await this.strong();
        if (e !== this.mini) { this.#current = e; const r = await e.run({ fen, moves, skill: L.sf.skill, depth: L.sf.depth, movetime: L.sf.time }); if (r.best) return r.best; }
      }
      this.#current = this.mini;
      const { lines, best } = await this.mini.run({ fen, moves, depth: L.mini.depth, movetime: L.mini.time, multipv: L.mini.noise ? 12 : 1 });
      if (!lines.length) return best;
      if (Math.random() < L.mini.blunder) return lines[Math.floor(Math.random() * lines.length)].pv[0];
      const val = (l) => (l.mate !== undefined ? Math.sign(l.mate) * (3000 - Math.abs(l.mate)) : l.cp);
      return lines.map((l) => ({ u: l.pv[0], v: val(l) + gauss() * L.mini.noise })).sort((a, b) => b.v - a.v)[0].u;
    });
  }
  // Stellung bewerten; Ergebnis aus Sicht der Seite am Zug
  async analyse(req, onInfo) {
    return this.#enqueue(async () => {
      const e = await this.strong(); this.#current = e;
      return { ...(await e.run(req, onInfo)), engine: e.name };
    });
  }
}
export const engine = new EngineHub();
