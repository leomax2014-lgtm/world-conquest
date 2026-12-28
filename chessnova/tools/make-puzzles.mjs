// Erzeugt Trainingsaufgaben: schwache Selbstpartien -> Stellungen mit genau EINER starken Lösung,
// geprüft mit Stockfish (MultiPV 2). Aufruf: node tools/make-puzzles.mjs <seed> <sekunden> <ausgabe.json>
// ONLY=fork,pin,skewer beschränkt die Suche auf diese Themen (schneller).
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { Chess } from 'chess.js';

const [seedArg = '1', secs = '60', out = 'puzzles-raw.json'] = process.argv.slice(2);
let s = Number(seedArg) * 7919 + 17;
const rnd = () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];

const sf = spawn(process.env.STOCKFISH || '/usr/games/stockfish');
const rl = createInterface({ input: sf.stdout });
let onLine = () => {};
rl.on('line', (l) => onLine(l));
const send = (c) => sf.stdin.write(c + '\n');
send('uci'); send('setoption name Hash value 64');

function evalPos(fen, depth, multipv) {
  return new Promise((res) => {
    const pvs = [];
    onLine = (l) => {
      if (l.startsWith('info') && l.includes(' pv ')) {
        const k = +(l.match(/multipv (\d+)/)?.[1] ?? 1) - 1;
        const m = l.match(/score (cp|mate) (-?\d+)/);
        pvs[k] = { mate: m[1] === 'mate' ? +m[2] : null, cp: m[1] === 'cp' ? +m[2] : (+m[2] > 0 ? 100000 - +m[2] : -100000 - +m[2]), pv: l.split(' pv ')[1].split(' ') };
      } else if (l.startsWith('bestmove')) res(pvs);
    };
    send(`setoption name MultiPV value ${multipv}`);
    send(`position fen ${fen}`);
    send(`go depth ${depth}`);
  });
}

const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
const mv = (u) => ({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
const other = (c) => (c === 'w' ? 'b' : 'w');
const sq = (f, r) => 'abcdefgh'[f] + (r + 1);
const fr = (q) => [q.charCodeAt(0) - 97, +q[1] - 1];
const material = (g, c) => g.board().flat().filter((p) => p && p.color === c && p.type !== 'k').reduce((a, p) => a + VAL[p.type], 0);
const balance = (g, c) => material(g, c) - material(g, other(c));

const attacksFrom = (g, from, me) => g.board().flat().filter((p) => p && p.color !== me && g.attackers(p.square, me).includes(from));
const valuable = (g, p, attackerVal, me) => p.type === 'k' || VAL[p.type] > attackerVal || (p.type !== 'p' && g.attackers(p.square, other(me)).length === 0);

function rays(type) {
  const d = [[1, 0], [-1, 0], [0, 1], [0, -1]], x = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
  return type === 'r' ? d : type === 'b' ? x : type === 'q' ? [...d, ...x] : [];
}
// Zwei gegnerische Figuren hintereinander auf einer Linie des Angreifers
function lineTargets(g, from, me) {
  const p = g.get(from), res = [];
  for (const [dx, dy] of rays(p.type)) {
    let [f, r] = fr(from); const hit = [];
    for (;;) { f += dx; r += dy; if (f < 0 || f > 7 || r < 0 || r > 7) break; const q = g.get(sq(f, r)); if (q) { hit.push({ ...q, square: sq(f, r) }); if (hit.length === 2) break; } }
    if (hit.length === 2 && hit.every((h) => h.color !== me)) res.push(hit);
  }
  return res;
}

function motif(fen, line) {
  const g = new Chess(fen), me = g.turn();
  for (let i = 0; i < line.length; i += 2) {
    const before = new Chess(g.fen());
    const m = g.move(mv(line[i]));
    const reply = line[i + 1], next = line[i + 2];
    if (next) {
      const av = VAL[m.promotion ?? m.piece];
      const hits = attacksFrom(g, m.to, me).filter((p) => valuable(g, p, av, me));
      const cap = mv(next);
      for (const [a, b] of lineTargets(g, m.to, me)) {
        if (cap.from === m.to && cap.to === b.square && (a.type === 'k' || VAL[a.type] > VAL[b.type]) && b.type !== 'p') return 'skewer';
        if ((b.type === 'k' || (b.type === 'q' && a.type !== 'q' && VAL[b.type] > av)) && a.type !== 'p' && (cap.to === a.square || !m.captured)) return 'pin';
      }
      if (hits.length >= 2 && cap.from === m.to) return 'npk'.includes(m.piece) ? 'fork' : 'double';
      // Abzugsangriff / Doppelschach
      const disc = g.board().flat().filter((p) => p && p.color !== me && p.type !== 'p' && g.attackers(p.square, me).some((x) => x !== m.to && !before.attackers(p.square, me).includes(x)));
      if (disc.length && (hits.length || g.inCheck()) && cap) return 'double';
    }
    // Ausnutzen einer bestehenden Fesselung
    if (i === 0 && m.captured === undefined) for (const p of attacksFrom(g, m.to, me)) {
      if (p.type === 'p' || p.type === 'k') continue;
      for (const q of g.board().flat()) if (q && q.color === me && rays(q.type).length && q.square !== m.to)
        if (lineTargets(g, q.square, me).some(([a, b]) => a.square === p.square && b.type === 'k') && next && mv(next).to === p.square) return 'pin';
    }
    if (reply) g.move(mv(reply));
  }
  return null;
}

const ONLY = process.env.ONLY?.split(',');
const found = []; const seen = new Set(); const counts = {};
const LIMIT = { mate1: 14, mate2: 14, mate3: 10, tactic: 12, fork: 12, pin: 10, skewer: 10, double: 12, endgame: 14 };
function add(theme, fen, line, rating) {
  const key = fen.split(' ').slice(0, 2).join(' ');
  if (ONLY && !ONLY.includes(theme)) return false;
  if (seen.has(key) || (counts[theme] ?? 0) >= LIMIT[theme]) return false;
  seen.add(key); counts[theme] = (counts[theme] ?? 0) + 1;
  found.push({ t: theme, f: fen, m: line.join(' '), r: Math.round(rating / 10) * 10 });
  return true;
}

async function tryPosition(fen, endgame) {
  const g = new Chess(fen), me = g.turn();
  if (g.isGameOver() || g.moves().length < 4) return false;
  const quick = await evalPos(fen, 9, 2);
  if (!quick[1]) return false;
  const a = quick[0], b = quick[1];
  if (!(a.cp > 180 && a.cp - b.cp > 150)) return false;
  if (ONLY && !endgame && (a.mate !== null || !ONLY.includes(motif(fen, a.pv.slice(0, 5))))) return false;
  const pv = await evalPos(fen, 16, 2);
  const [x, y] = pv;
  if (!y) return false;
  const pieces = g.board().flat().filter(Boolean).length;
  if (x.mate > 0 && x.mate <= 3) {
    if (y.mate > 0 && y.mate <= x.mate) return false;
    // gesamte Mattfolge verifizieren
    const line = []; const t = new Chess(fen); let n = x.mate;
    while (n > 0) {
      const r = await evalPos(t.fen(), 14, 2);
      if (r[0].mate !== n) return false;
      if (n > 1 && r[1]?.mate > 0 && r[1].mate <= n) return false;
      line.push(r[0].pv[0]); t.move(mv(r[0].pv[0])); n--;
      if (n > 0) { const d = await evalPos(t.fen(), 14, 1); line.push(d[0].pv[0]); t.move(mv(d[0].pv[0])); }
    }
    if (!t.isCheckmate()) return false;
    const quiet = !/[+x#]/.test(new Chess(fen).move(mv(line[0])).san);
    return add('mate' + x.mate, fen, line, [500, 1050, 1500][x.mate - 1] + (quiet ? 250 : 0) + pieces * 7 + rnd() * 60);
  }
  if (x.mate !== null) return false;
  if (!(x.cp >= 200 && y.cp <= 70)) return false;
  // Lösungslinie: solange der eigene Zug eindeutig bleibt
  const line = []; const t = new Chess(fen); const start = balance(t, me);
  for (let k = 0; k < 4; k++) {
    const r = k ? await evalPos(t.fen(), 14, 2) : pv;
    if (k && r[1] && r[0].cp - r[1].cp < 130) break;
    if (k && r[0].cp < 170) return false;
    line.push(r[0].pv[0]); t.move(mv(r[0].pv[0]));
    if (t.isGameOver()) break;
    const d = await evalPos(t.fen(), 14, 1);
    line.push(d[0].pv[0]); t.move(mv(d[0].pv[0]));
    if (t.isGameOver()) break;
  }
  if (line.length % 2 === 0) line.pop();
  const e = new Chess(fen); line.forEach((u) => e.move(mv(u)));
  const gain = balance(e, me) - start;
  const len = (line.length + 1) / 2;
  const rating = 700 + len * 220 + pieces * 10 + rnd() * 80;
  if (endgame) return add('endgame', fen, line, rating + 100);
  if (len < 2 || gain < 2) return false;
  // triviales Zurückschlagen als ersten Zug nicht als Taktik werten
  const theme = motif(fen, line);
  return add(theme ?? 'tactic', fen, line, rating);
}

const EG = [['K', 'P'], ['K', 'P', 'P'], ['K', 'R', 'P'], ['K', 'R'], ['K', 'B', 'P'], ['K', 'N', 'P'], ['K', 'Q']];
function randomEndgame() {
  for (;;) {
    const g = new Chess(); g.clear();
    const w = pick(EG), b = pick(EG.slice(0, 5));
    let ok = true;
    for (const [c, set] of [['w', w], ['b', b]]) for (const p of set) {
      let q; do q = sq(Math.floor(rnd() * 8), p === 'P' ? 1 + Math.floor(rnd() * 6) : Math.floor(rnd() * 8)); while (g.get(q));
      ok = g.put({ type: p.toLowerCase(), color: c }, q) && ok;
    }
    const fen = g.fen().replace(/ [wb] .*/, ` ${pick(['w', 'b'])} - - 0 1`);
    try { const t = new Chess(fen); const o = new Chess(fen.replace(/ ([wb]) /, (_, c) => ` ${other(c)} `)); if (ok && !t.isGameOver() && !o.inCheck()) return fen; } catch { /* ungültig */ }
  }
}

// SPARSE=1: zusätzlich aufgeräumte Zufallsstellungen, in denen Grundmotive häufig sind
function sparse() {
  for (;;) {
    const g = new Chess(); g.clear(); const extra = () => ['k', ...Array.from({ length: 2 + (rnd() < 0.5) }, () => pick(['q', 'r', 'r', 'b', 'n', 'b', 'n'])), ...Array(2 + Math.floor(rnd() * 3)).fill('p')];
    for (const c of ['w', 'b']) for (const type of extra()) { let q; do { const home = type === 'k' || type === 'p'; const r = type === 'p' ? 1 + Math.floor(rnd() * 3) : home ? Math.floor(rnd() * 2) : Math.floor(rnd() * 8); q = sq(Math.floor(rnd() * 8), c === 'w' ? r : 7 - r); } while (g.get(q)); g.put({ type, color: c }, q); }
    const fen = g.fen().replace(/ [wb] .*/, ` ${pick(['w', 'b'])} - - 0 1`);
    try { const t = new Chess(fen), o = new Chess(fen.replace(/ ([wb]) /, (_, c) => ` ${other(c)} `)); if (!t.isGameOver() && !o.inCheck() && !t.inCheck()) return fen; } catch { /* ungültig */ }
  }
}

const end = Date.now() + Number(secs) * 1000;
let games = 0;
while (Date.now() < end) {
  if (!ONLY && (counts.endgame ?? 0) < LIMIT.endgame) for (let i = 0; i < 25; i++) await tryPosition(randomEndgame(), true);
  if (process.env.SPARSE) { for (let i = 0; i < 60; i++) await tryPosition(sparse(), false); writeFileSync(out, JSON.stringify(found)); continue; }
  const g = new Chess();
  for (let i = 0; i < 8; i++) g.move(pick(g.moves()));
  games++;
  for (let ply = 0; ply < 90 && !g.isGameOver() && Date.now() < end; ply++) {
    const c = (await evalPos(g.fen(), 5, 5)).filter(Boolean);
    const best = c[0].cp;
    const cand = c.filter((v) => best - v.cp < (rnd() < 0.18 ? 500 : 60));
    g.move(mv(pick(cand).pv[0]));
    if (!g.isGameOver() && await tryPosition(g.fen(), false)) for (let i = 0; i < 4 && !g.isGameOver(); i++) g.move(pick(g.moves()));
    if (Math.abs(best) > 1500) break;
  }
  writeFileSync(out, JSON.stringify(found));
}
send('quit');
console.log(`seed ${seedArg}: ${games} Partien, ${found.length} Aufgaben`, counts);
