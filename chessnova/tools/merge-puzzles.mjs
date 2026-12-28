// Führt Generator-Ausgaben zusammen, entfernt Dubletten, prüft jede Lösung mit chess.js und schreibt src/data/puzzles.json
import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Chess } from 'chess.js';
const MAX = { mate1: 24, mate2: 24, mate3: 20, tactic: 24, fork: 20, pin: 20, skewer: 20, double: 20, endgame: 24 };
const seen = new Set(), by = {};
for (const f of process.argv.slice(2)) for (const p of JSON.parse(readFileSync(f))) {
  const key = p.f.split(' ').slice(0, 2).join(' '); if (seen.has(key)) continue; seen.add(key);
  const g = new Chess(p.f); for (const u of p.m.split(' ')) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  if (p.t.startsWith('mate') && !g.isCheckmate()) throw new Error('kein Matt: ' + p.f);
  (by[p.t] ??= []).push({ ...p, id: createHash('sha1').update(key).digest('hex').slice(0, 8) });
}
const out = Object.keys(MAX).flatMap((t) => { const l = (by[t] ?? []).sort((a, b) => a.r - b.r); const n = Math.min(MAX[t], l.length); return Array.from({ length: n }, (_, i) => l[Math.floor(i * l.length / n)]); });
writeFileSync('src/data/puzzles.json', `[\n${out.map((p) => JSON.stringify(p)).join(',\n')}\n]\n`);
console.log(Object.fromEntries(Object.keys(MAX).map((t) => [t, out.filter((p) => p.t === t).length])), out.length);
