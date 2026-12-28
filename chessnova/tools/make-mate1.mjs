// Matt-in-1-Aufgaben aus Selbstpartien der eingebauten Engine: genau ein Mattzug.
import { writeFileSync } from 'node:fs';
import { think } from '../src/engine/mini.js';
import { Chess } from 'chess.js';
const [out = 'mate1.json', want = '30'] = process.argv.slice(2);
const found = [], pats = {}; const t0 = Date.now();
while (found.length < +want && Date.now() - t0 < 50000) {
  const g = new Chess();
  for (let i = 0; i < 4; i++) { const m = g.moves(); g.move(m[Math.random() * m.length | 0]); }
  for (let k = 0; k < 120 && !g.isGameOver(); k++) {
    const mates = g.moves({ verbose: true }).filter((m) => m.san.endsWith('#'));
    if (mates.length === 1 && g.moves().length > 12) {
      const m = mates[0], pat = m.piece; const men = g.board().flat().filter(Boolean).length;
      if ((pats[pat] ?? 0) < (pat === 'q' ? 12 : 7) && men >= 7) { pats[pat] = (pats[pat] ?? 0) + 1; found.push({ t: 'mate1', f: g.fen(), m: m.lan, r: Math.round((420 + men * 9 + (m.captured ? 0 : 60) + (pat === 'n' ? 90 : 0)) / 10) * 10 }); }
      break;
    }
    const l = think({ fen: g.fen(), depth: 2, movetime: 60, multipv: 6 });
    const p = l[Math.random() < 0.3 ? Math.random() * l.length | 0 : 0].pv[0];
    g.move({ from: p.slice(0, 2), to: p.slice(2, 4), promotion: p[4] });
  }
}
writeFileSync(out, JSON.stringify(found)); console.log(found.length, pats);
