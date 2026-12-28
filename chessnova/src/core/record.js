// Partie-Datensatz (Spielhistorie) und PGN-Austausch.
import { Chess, START_FEN, uciToMove, timeLabel, category } from './rules.js';

const pad = (n) => String(n).padStart(2, '0');
export const resultTag = (r) => (!r ? '*' : r.winner === 'w' ? '1-0' : r.winner === 'b' ? '0-1' : '1/2-1/2');

export function replay(rec) {
  const g = new Chess(rec.startFen || START_FEN);
  for (const u of rec.moves) g.move(uciToMove(u));
  return g;
}

export function toPGN(rec) {
  const g = replay(rec);
  const d = new Date(rec.startedAt);
  const tags = {
    Event: `ChessNova ${rec.mode}`, Site: 'ChessNova', Date: `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`, Round: '-',
    White: rec.white.name, Black: rec.black.name, Result: resultTag(rec.result),
    TimeControl: rec.base === null ? '-' : `${rec.base}+${rec.inc}`,
  };
  if (rec.white.rating) tags.WhiteElo = String(rec.white.rating);
  if (rec.black.rating) tags.BlackElo = String(rec.black.rating);
  if (rec.result?.reason) tags.Termination = rec.result.reason;
  for (const [k, v] of Object.entries(tags)) g.setHeader(k, String(v).replace(/["\\\]]/g, ''));
  return g.pgn({ maxWidth: 80, newline: '\n' });
}

// Liest PGN oder FEN; wirft bei ungültiger Eingabe.
export function parseInput(text) {
  const src = text.trim();
  if (!src) throw new Error('empty');
  if (/^[pnbrqkPNBRQK1-8]+(\/[pnbrqkPNBRQK1-8]+){7}\s+[wb]/.test(src)) {
    const parts = src.split(/\s+/);
    const fen = [parts[0], parts[1], parts[2] ?? '-', parts[3] ?? '-', parts[4] ?? '0', parts[5] ?? '1'].join(' ');
    const g = new Chess(fen);
    return base({ startFen: g.fen() });
  }
  const g = new Chess();
  g.loadPgn(src);
  const hist = g.history({ verbose: true });
  if (!hist.length) throw new Error('empty');
  const h = g.getHeaders();
  const res = { '1-0': 'w', '0-1': 'b', '1/2-1/2': null }[h.Result];
  const name = (v, d) => (v && v !== '?' ? v.slice(0, 40) : d);
  return base({
    startFen: hist[0].before === START_FEN ? undefined : hist[0].before,
    moves: hist.map((m) => m.lan),
    white: { name: name(h.White, 'Weiß'), rating: Number(h.WhiteElo) || undefined },
    black: { name: name(h.Black, 'Schwarz'), rating: Number(h.BlackElo) || undefined },
    result: res === undefined ? null : { winner: res, reason: 'imported' },
  });
}
function base(x) {
  const now = Date.now();
  return { id: `import-${now}`, mode: 'import', white: { name: 'Weiß' }, black: { name: 'Schwarz' }, me: null, base: null, inc: 0, moves: [], times: [], result: null, startedAt: now, endedAt: now, ...x };
}

// Serverzeile (online) -> gleicher Datensatz wie bei lokalen Partien
export function fromServer(g, myId) {
  const p = (j, r) => ({ name: j?.username ?? '—', avatar: j?.avatar, rating: r, id: j?.id });
  return {
    id: g.id, mode: 'online', white: p(g.white_player, g.white_rating), black: p(g.black_player, g.black_rating),
    me: g.white === myId ? 'w' : g.black === myId ? 'b' : null, owner: myId,
    base: g.base_ms === null ? null : g.base_ms / 1000, inc: g.inc_ms / 1000, rated: g.rated,
    moves: g.moves, times: g.move_ms, result: { winner: g.winner, reason: g.reason },
    delta: g.rated ? { w: g.white_delta, b: g.black_delta } : null,
    startedAt: Date.parse(g.created_at), endedAt: Date.parse(g.finished_at ?? g.created_at),
  };
}

export const outcomeFor = (rec) => (!rec.result || !rec.me ? null : rec.result.winner === null ? 'draw' : rec.result.winner === rec.me ? 'win' : 'loss');
export const recCategory = (rec) => category(rec.base, rec.inc);
export const recTime = (rec) => timeLabel(rec.base, rec.inc);
