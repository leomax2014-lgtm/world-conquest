// Schachregeln rund um chess.js: Ende einer Partie, Zeitkategorien, Remis-Gründe.
import { Chess } from 'chess.js';
export { Chess };

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const other = (c) => (c === 'w' ? 'b' : 'w');
export const uciToMove = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });

export const TIME_CONTROLS = [
  { base: 60, inc: 0 }, { base: 120, inc: 1 },
  { base: 180, inc: 0 }, { base: 180, inc: 2 }, { base: 300, inc: 0 }, { base: 300, inc: 3 },
  { base: 600, inc: 0 }, { base: 900, inc: 10 },
  { base: 1800, inc: 0 },
  { base: null, inc: 0 },
];
export const CATEGORIES = ['bullet', 'blitz', 'rapid', 'classical', 'unlimited'];

// Gleiche Einteilung wie private.category() auf dem Server
export function category(base, inc) {
  if (base === null || base === undefined) return 'unlimited';
  const est = base + 40 * inc;
  return est < 180 ? 'bullet' : est < 480 ? 'blitz' : est < 1500 ? 'rapid' : 'classical';
}

export function timeLabel(base, inc) {
  if (base === null || base === undefined) return '∞';
  const m = base / 60;
  const s = Number.isInteger(m) ? String(m) : base < 60 ? `${base}s` : String(m).replace('.', ',');
  return `${s}+${inc}`;
}

// Kann diese Farbe theoretisch noch mattsetzen? (Zeitüberschreitung gegen blanken König = Remis)
export function canMate(chess, color) {
  const own = chess.board().flat().filter((p) => p && p.color === color && p.type !== 'k').map((p) => p.type);
  return !(own.length === 0 || (own.length === 1 && 'nb'.includes(own[0])));
}

// null solange die Partie läuft, sonst { winner, reason }
export function boardResult(chess) {
  if (chess.isCheckmate()) return { winner: other(chess.turn()), reason: 'checkmate' };
  if (chess.isStalemate()) return { winner: null, reason: 'stalemate' };
  if (chess.isInsufficientMaterial()) return { winner: null, reason: 'insufficient' };
  if (chess.isThreefoldRepetition()) return { winner: null, reason: 'threefold' };
  if (chess.isDrawByFiftyMoves()) return { winner: null, reason: 'fifty' };
  return null;
}

export function timeoutResult(chess, loser) {
  const w = other(loser);
  return canMate(chess, w) ? { winner: w, reason: 'timeout' } : { winner: null, reason: 'timeout_insufficient' };
}

const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9 };
// Geschlagene Figuren und Materialvorsprung für die Spielerleisten
export function capturedMaterial(chess) {
  const taken = { w: [], b: [] }; // taken.w = von Weiß geschlagene (schwarze) Figuren
  for (const m of chess.history({ verbose: true })) if (m.captured) taken[m.color].push(m.captured);
  const score = { w: 0, b: 0 };
  for (const p of chess.board().flat()) if (p && VALUE[p.type]) score[p.color] += VALUE[p.type];
  const order = 'pnbrq';
  for (const c of ['w', 'b']) taken[c].sort((a, b) => order.indexOf(a) - order.indexOf(b));
  return { taken, lead: score.w - score.b };
}

export function kingSquare(chess, color) { return chess.findPiece({ type: 'k', color })[0]; }

export function elo(rating, opponent, score, k = 24) {
  return Math.round(rating + k * (score - 1 / (1 + 10 ** ((opponent - rating) / 400))));
}
