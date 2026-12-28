// Jeder deutsche Text, der durch t() läuft, braucht eine englische Übersetzung.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import en from '../src/i18n/en.js';
const ROOT = new URL('../src/', import.meta.url); const files = readdirSync(ROOT, { recursive: true }).filter((f) => f.endsWith('.js') && !f.includes('i18n'));
export function collect() {
  const out = new Set(), str = /'((?:[^'\\]|\\.)*)'/g;
  for (const f of files) { const s = readFileSync(new URL(f, ROOT), 'utf8');
    for (let i = s.search(/\bt\(/), m; i >= 0; ) { let d = 0, j = i + 1; do { if (s[j] === "'") { j++; while (s[j] !== "'") { if (s[j] === '\\') j++; j++; } } else if (s[j] === '(') d++; else if (s[j] === ')') d--; j++; } while (d); const body = s.slice(i, j).replace(/\{ ?\w+: [^{}]*\}\)$/, (x) => (/^\{ ?[a-z]: '/.test(x) && !/\bn: '/.test(x) ? x : ')')); while ((m = str.exec(body))) out.add(m[1]); const n = s.slice(i + 2).search(/\bt\(/); i = n < 0 ? -1 : i + 2 + n; }
    for (const m of s.matchAll(/\b(?:name|note|ask|text|done|hint): '((?:[^'\\]|\\.)*)'/g)) out.add(m[1]);
    if (/parts.js|backend.js/.test(f)) for (const m of s.matchAll(/\w+: '([A-ZÄÖÜa-zäöü][^']{3,})'/g)) out.add(m[1]);
  }
  for (const x of ['Bauer', 'Springer', 'Läufer', 'Turm', 'Dame', 'König', 'Start', 'Spielen', 'Lernen', 'Analyse', 'Profil', 'Freunde', 'Rangliste', 'Statistiken', 'Brettdesigns', 'Einstellungen']) out.add(x);
  return [...out].filter((x) => /[A-Za-zÄÖÜäöü]{2}/.test(x) && !/^[a-z]+([-:.]\w+)*$|^(secret_key|Test_Spieler|primary wide|Stockfish 10|ChessNova-Engine|ChessNova|Matt|M\d)/.test(x) || ['durch Patt'].includes(x));
}
test('Englische Übersetzung ist vollständig', () => { const miss = collect().filter((x) => en[x] === undefined); assert.deepEqual(miss, []); });
test('Platzhalter stimmen überein', () => { for (const [k, v] of Object.entries(en)) assert.deepEqual((v.match(/\{\w\}/g) ?? []).sort(), (k.match(/\{\w\}/g) ?? []).sort(), k); });
