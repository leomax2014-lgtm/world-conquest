// Online-Partie: Züge werden sofort angezeigt, aber erst der Server entscheidet.
// Jede Abweichung wird durch den Serverstand ersetzt.
import { Session } from '../core/session.js';
import { Chess, uciToMove, other } from '../core/rules.js';
import { fromServer } from '../core/record.js';
import { saveGame } from '../data/history.js';
import { backend } from './backend.js';

const arr = (v) => (Array.isArray(v) ? v : typeof v === 'string' ? v.replace(/^[{[]|[}\]]$/g, '').split(',').filter(Boolean).map((s) => s.replace(/^"|"$/g, '')) : []);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export class OnlineSession extends Session {
  mode = 'online'; row = null; my = null; opponentOnline = null; link = 'connecting'; sending = false;
  constructor(id) { super(); this.id = id; this.clock = { remaining: (c) => this.#remaining(c), unlimited: false }; }

  async open() {
    this.#apply(await backend.rpc('get_game', { p_game: this.id }), true);
    this.sub = backend.subscribe(`game:${this.id}`, [{ table: 'games', filter: `id=eq.${this.id}` }], (row) => this.#apply(row),
      (ok) => { this.#link(ok ? 'online' : 'connecting'); if (ok) this.sync(); }, backend.user.id);
    this.sub.presence((ids) => { if (this.my) { const on = ids.includes(this.players[other(this.my)].id); if (on !== this.opponentOnline) { this.opponentOnline = on; this.awaySince = on ? null : Date.now(); this.emit('change'); } } });
    this.sub.open();
    this.offs = [backend.on('net', (ok) => { this.#link(ok ? this.link === 'offline' ? 'online' : this.link : 'offline'); if (ok) this.sync(); })];
    this.onVis = () => { if (!document.hidden) this.sync(); }; document.addEventListener('visibilitychange', this.onVis);
    this.timer = setInterval(() => this.#tick(), 100);
  }
  get bottom() { return this.my ?? 'w'; }
  get watching() { return this.my === null; }
  #link(s) { if (this.link !== s) { this.link = s; this.emit('change'); } }
  canMove(c) { return !this.result && c === this.my && this.turn === c && !this.sending; }

  #remaining(c) {
    const r = this.row; if (!r || r.base_ms === null) return null;
    let ms = c === 'w' ? r.white_ms : r.black_ms;
    if (r.status === 'active' && r.ply >= 2 && (r.ply % 2 === 0 ? 'w' : 'b') === c) ms -= (this.sentAt ?? backend.serverNow()) - Date.parse(r.turn_started_at);
    return Math.max(0, Math.min(ms, c === 'w' ? r.white_ms : r.black_ms));
  }
  #tick() {
    if (this.result || this.closed) return;
    const now = Date.now(), r = this.row;
    const flagged = r.base_ms !== null && r.ply >= 2 && this.#remaining(this.turn) <= 0;
    const noStart = r.base_ms !== null && r.ply < 2 && backend.serverNow() - Date.parse(r.turn_started_at) > 61000;
    const every = flagged || noStart ? 1000 : this.link === 'online' ? 15000 : 4000; // Sicherheitsnetz neben Realtime
    if (now - (this.lastSync ?? 0) > every) this.sync();
    this.emit('tick');
  }
  async sync() {
    if (this.closed || this.syncing) return;
    this.syncing = true; this.lastSync = Date.now();
    try { this.#apply(await backend.rpc('get_game', { p_game: this.id })); if (this.link === 'offline') this.#link('online'); } catch (e) { if (e.code === 'network') this.#link('offline'); }
    this.syncing = false;
  }

  #apply(raw, first) {
    if (!raw?.id || this.closed) return;
    const row = { ...this.row, ...raw, moves: arr(raw.moves), move_ms: arr(raw.move_ms).map(Number) };
    if (this.row && (row.ply < this.row.ply || (this.row.status !== 'active' && row.status === 'active'))) return; // veraltetes Ereignis
    const prev = this.row; this.row = row; this.clock.unlimited = row.base_ms === null;
    if (first) {
      this.my = row.white === backend.user?.id ? 'w' : row.black === backend.user?.id ? 'b' : null;
      const p = (j, r) => ({ id: j?.id, name: j?.username ?? '—', avatar: j?.avatar ?? 'p:0', rating: r });
      this.players = { w: p(row.white_player, row.white_rating), b: p(row.black_player, row.black_rating) };
    }
    if (this.sending && row.status === 'active' && row.ply === this.plies - 1 && row.moves.every((u, i) => u === this.#uci()[i])) { this.emit('change'); return; } // eigener Zug unterwegs
    // Züge übernehmen: fehlende anhängen, sonst neu aufbauen
    const mine = this.#uci(); let k = 0; while (k < mine.length && mine[k] === row.moves[k]) k++;
    let last = null;
    if (k < mine.length) { this.chess = new Chess(); for (const u of row.moves) this.chess.move(uciToMove(u)); this.emit('reset'); } else for (const u of row.moves.slice(k)) last = this.chess.move(uciToMove(u));
    if (last && !first) this.emit('move', last);
    const offer = row.draw_offer ?? null; if (offer !== this.drawOffer) { const had = this.drawOffer; this.drawOffer = offer; if (offer && offer !== this.my && this.my) this.emit('draw-offered'); else if (!offer && had === this.my && row.status === 'active' && this.my && prev?.ply === row.ply) this.emit('draw-declined'); }
    if (row.status !== 'active' && !this.result) {
      this.result = row.status === 'aborted' ? { winner: null, reason: row.reason ?? 'aborted' } : { winner: row.winner ?? null, reason: row.reason };
      if (row.status === 'finished') { this.record = fromServer(row, backend.user?.id); if (this.my) saveGame(this.record); }
      this.delta = this.my && row.rated && row.status === 'finished' ? (this.my === 'w' ? row.white_delta : row.black_delta) : null;
      if (!first) this.emit('end', this.result); backend.loadProfile().catch(() => {});
    }
    if (row.rematch_id && row.rematch_id !== prev?.rematch_id && this.my && !first) this.emit('rematch', row.rematch_id);
    else if (row.rematch_offer && row.rematch_offer !== prev?.rematch_offer && row.rematch_offer !== this.my && this.my) this.emit('rematch-offered');
    this.emit('change');
  }
  #uci() { return this.chess.history({ verbose: true }).map((m) => m.lan); }

  move(mv) {
    if (!this.canMove(this.my)) return null;
    let m; try { m = this.chess.move(mv); } catch { return null; }
    this.sentAt = backend.serverNow();
    this.emit('move', m); this.#send(this.plies - 1, m.lan);
    return m;
  }
  async #send(ply, uci) {
    this.sending = true; this.emit('change');
    for (let i = 0; !this.closed; i++) {
      try {
        const row = await backend.rpc('make_move', { p_game: this.id, p_ply: ply, p_uci: uci });
        this.sending = false; this.sentAt = null; this.#link(this.link === 'offline' ? 'online' : this.link); this.#apply(row); return;
      } catch (e) {
        if (e.code === 'network') { this.#link('offline'); await sleep(Math.min(4000, 500 * 2 ** i)); continue; } // Server erkennt doppelte Züge
        this.sending = false; this.sentAt = null; this.emit('error', e); this.lastSync = 0;
        this.chess.undo(); this.emit('reset'); this.sync(); return;
      }
    }
  }
  async #act(name, args = {}) { try { this.#apply(await backend.rpc(name, { p_game: this.id, ...args })); } catch (e) { this.emit('error', e); this.sync(); } }
  resign() { return this.#act('resign_game'); }
  offerDraw() { return this.#act('offer_draw'); }
  respondDraw(yes) { return this.#act('respond_draw', { p_accept: yes }); }
  claim() { return this.#act('claim_abandoned'); }
  rematch() { return this.#act('offer_rematch'); }
  dispose() { this.closed = true; clearInterval(this.timer); this.sub?.close(); this.offs?.forEach((f) => f()); document.removeEventListener('visibilitychange', this.onVis); super.dispose(); }
}
