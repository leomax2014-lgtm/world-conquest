// Partieanalyse: bewertet jede Stellung und ordnet die Züge ein.
import { Chess, START_FEN, uciToMove } from '../core/rules.js';
import { engine } from './engine.js';

export const CLASSES = {
  best: { name: 'Bester Zug', sym: '★' },
  good: { name: 'Guter Zug', sym: '✓' },
  inaccuracy: { name: 'Ungenauigkeit', sym: '?!' },
  mistake: { name: 'Fehler', sym: '?' },
  blunder: { name: 'Grober Fehler', sym: '??' },
};

// Centipawns (Sicht Weiß) -> Gewinnwahrscheinlichkeit in % für Weiß
export const winPct = (ev) => (ev.mate !== undefined ? (ev.mate > 0 ? 100 : ev.mate < 0 ? 0 : 50) : 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * ev.cp)) - 1));
export function evalText(ev) {
  if (!ev) return '–';
  if (ev.over !== undefined) return ev.over;
  if (ev.mate !== undefined) return `M${Math.abs(ev.mate)}`;
  const v = ev.cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1).replace('-', '−');
}
export const toWhite = (line, turn) => (turn === 'w' ? line : { ...line, ...(line.mate !== undefined ? { mate: -line.mate } : { cp: -line.cp }) });

// Einordnung nach Verlust an Gewinnwahrscheinlichkeit
export function classify(before, after, color, isBest) {
  const s = color === 'w' ? 1 : -1;
  const loss = Math.max(0, s * (winPct(before) - winPct(after)));
  if (isBest) return { cls: 'best', loss: 0 };
  return { cls: loss >= 30 ? 'blunder' : loss >= 20 ? 'mistake' : loss >= 10 ? 'inaccuracy' : 'good', loss };
}
const moveAccuracy = (loss) => Math.min(100, Math.max(0, 103.1668 * Math.exp(-0.04354 * loss) - 3.1669));

export async function analyseGame(rec, { onProgress, signal, movetime = 350, depth = 15 } = {}) {
  const g = new Chess(rec.startFen || START_FEN);
  const fens = [g.fen()], played = [];
  for (const u of rec.moves) { played.push(g.move(uciToMove(u))); fens.push(g.fen()); }
  const evals = []; let engineName = '';
  for (let i = 0; i < fens.length; i++) {
    if (signal?.aborted) return null;
    const pos = new Chess(fens[i]), turn = pos.turn();
    if (pos.isCheckmate()) evals.push({ mate: turn === 'w' ? -0.5 : 0.5, over: turn === 'w' ? '0-1' : '1-0', pv: [] });
    else if (pos.isStalemate() || pos.isInsufficientMaterial()) evals.push({ cp: 0, over: '½', pv: [] });
    else {
      const r = await engine.analyse({ fen: fens[i], movetime, depth });
      if (!r || signal?.aborted) return null;
      if (!r.lines.length) throw new Error('engine_failed');
      engineName = r.engine; evals.push(toWhite(r.lines[0], turn));
    }
    onProgress?.((i + 1) / fens.length, i);
  }
  const moves = played.map((m, i) => {
    const best = evals[i].pv[0];
    return { ...classify(evals[i], evals[i + 1], m.color, best === m.lan), best, color: m.color };
  });
  const side = (c) => {
    const ms = moves.filter((m) => m.color === c); const n = {};
    for (const k in CLASSES) n[k] = ms.filter((m) => m.cls === k).length;
    return { accuracy: ms.length ? ms.reduce((a, m) => a + moveAccuracy(m.loss), 0) / ms.length : null, counts: n };
  };
  // Kritische Stellungen: die größten Umschwünge der Partie
  const critical = moves.map((m, i) => ({ ply: i + 1, loss: m.loss, cls: m.cls })).filter((m) => m.loss >= 12).sort((a, b) => b.loss - a.loss).slice(0, 5).sort((a, b) => a.ply - b.ply);
  return { evals: evals.map(({ cp, mate, over, pv, depth: d }) => ({ cp, mate, over, depth: d, pv: pv.slice(0, 8) })), moves, w: side('w'), b: side('b'), critical, engine: engineName, at: Date.now() };
}
