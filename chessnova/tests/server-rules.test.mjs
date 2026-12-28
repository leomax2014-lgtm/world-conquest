// Vergleicht die SQL-Schachregeln des Servers mit chess.js: gleiche legale Züge, gleiche FEN,
// gleiche Matt-/Patt-/Materialerkennung. Benötigt den Docker-Stack (siehe README).
import test from 'node:test';
import assert from 'node:assert/strict';
import pg from 'pg';
import { Chess } from 'chess.js';

const url = process.env.TEST_DB || 'postgresql://supabase_admin:testpw@localhost:55432/postgres';
const db = new pg.Client(url);
let up = true;
try { await db.connect(); } catch { up = false; }
const opt = { skip: up ? false : 'Test-Datenbank nicht erreichbar' };

let s = 42; const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SPECIAL = [
  'r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',
  '8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',
  'r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',
  'rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',
  '8/8/8/8/k2Pp2Q/8/8/3K4 b - d3 0 1',
  'r3k2r/8/8/8/4q3/8/8/R3K2R w KQkq - 0 1',
  '7k/5Q2/8/6K1/8/8/8/8 w - - 0 1',
];

test('jeder Feld-zu-Feld-Zug: Server akzeptiert genau die legalen Züge', opt, async () => {
  const fens = [...SPECIAL];
  for (let i = 0; i < 14; i++) { const g = new Chess(); const n = 5 + rnd() * 70; for (let k = 0; k < n && !g.isGameOver(); k++) { const m = g.moves(); g.move(m[Math.floor(rnd() * m.length)]); } if (!g.isGameOver()) fens.push(g.fen()); }
  for (const fen of fens) {
    const { rows } = await db.query(`
      with sq as (select chr(97 + f) || r as s from generate_series(0,7) f, generate_series(1,8) r),
      mv as (select a.s || b.s || p as u from sq a, sq b, unnest(array['','q','n']) p)
      select u, (private.chess_move($1, u)).* from mv where (private.chess_move($1, u)).ok`, [fen]);
    const g = new Chess(fen);
    const legal = g.moves({ verbose: true }).filter((m) => !'rb'.includes(m.promotion ?? '-')).map((m) => m.lan).sort();
    assert.deepEqual(rows.map((r) => r.u).sort(), legal, fen);
  }
});

test('Zufallspartien: identische FEN und Endzustände', opt, async () => {
  let plies = 0, mates = 0;
  for (let i = 0; i < 40; i++) {
    const g = new Chess(i % 3 ? undefined : SPECIAL[(i / 3) % SPECIAL.length | 0]);
    let fen = g.fen();
    for (let k = 0; k < 90 && !g.isGameOver(); k++) {
      const ms = g.moves({ verbose: true }); const m = ms.find((x) => x.san.includes('#')) ?? ms[Math.floor(rnd() * ms.length)];
      g.move(m);
      const { rows: [r] } = await db.query('select * from private.chess_move($1,$2)', [fen, m.lan]);
      assert.equal(r.ok, true); assert.equal(r.fen, g.fen());
      assert.equal(r.in_check, g.inCheck(), g.fen()); assert.equal(r.has_move, g.moves().length > 0, g.fen());
      assert.equal(r.insufficient, g.isInsufficientMaterial(), g.fen());
      fen = r.fen; plies++; if (g.isCheckmate()) mates++;
    }
  }
  assert.ok(plies > 1500 && mates > 0, `${plies} Halbzüge, ${mates} Matts`);
});
test.after(() => up && db.end());
