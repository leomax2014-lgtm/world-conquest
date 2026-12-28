import test from 'node:test';
import assert from 'node:assert/strict';
import { setup, perft, think } from '../src/engine/mini.js';
import { Chess, START_FEN } from '../src/core/rules.js';

const PERFT = [
  [START_FEN, [20, 400, 8902, 197281]],
  ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1', [48, 2039, 97862]],
  ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1', [14, 191, 2812, 43238]],
  ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1', [6, 264, 9467]],
  ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8', [44, 1486, 62379]],
];
test('Zuggenerator: Perft-Referenzwerte', () => { for (const [fen, ns] of PERFT) ns.forEach((n, i) => assert.equal(perft(setup(fen), i + 1), n, `${fen} Tiefe ${i + 1}`)); });
test('findet Matts und Material', () => {
  assert.equal(think({ fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', movetime: 500 })[0].mate, 1);
  const m2 = think({ fen: 'kbK5/pp6/1P6/8/8/8/8/R7 w - - 0 1', movetime: 3000, depth: 8 })[0];
  assert.equal(m2.mate, 2); assert.equal(m2.pv[0], 'a1a6');
  assert.equal(think({ fen: 'k7/8/8/3q4/8/4N3/8/K7 w - - 0 1', movetime: 500 })[0].pv[0], 'e3d5');
});
test('MultiPV liefert verschiedene legale Züge', () => {
  const l = think({ fen: START_FEN, movetime: 400, multipv: 4 });
  assert.equal(new Set(l.map((x) => x.pv[0])).size, 4);
  for (const x of l) { const g = new Chess(); for (const u of x.pv) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); }
});
test('Selbstpartie bleibt legal und endet', () => {
  const g = new Chess(), mv = [];
  while (!g.isGameOver() && mv.length < 160) { const [l] = think({ fen: START_FEN, moves: mv, movetime: 25 }); g.move({ from: l.pv[0].slice(0, 2), to: l.pv[0].slice(2, 4), promotion: l.pv[0][4] }); mv.push(l.pv[0]); }
  assert.ok(mv.length > 20);
});
