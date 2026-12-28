// Trainingsinhalte: interaktive Grundlektionen und geprüfte Aufgaben (puzzles.json)
import PUZZLES from './puzzles.json';
import { read, write } from './store.js';

export const THEMES = {
  mate1: { name: 'Matt in 1', ask: 'Setze in einem Zug matt.' }, mate2: { name: 'Matt in 2', ask: 'Erzwinge das Matt in zwei Zügen.' }, mate3: { name: 'Matt in 3', ask: 'Erzwinge das Matt in drei Zügen.' },
  tactic: { name: 'Taktik', ask: 'Finde den stärksten Zug.' }, fork: { name: 'Gabeln', ask: 'Greife zwei Ziele mit einer Figur an.' }, pin: { name: 'Fesselungen', ask: 'Nutze eine Figur, die nicht wegziehen darf.' },
  skewer: { name: 'Spieß', ask: 'Vertreibe die wertvolle Figur und schlage dahinter.' }, double: { name: 'Doppelangriff', ask: 'Schaffe zwei Drohungen auf einmal.' }, endgame: { name: 'Endspiele', ask: 'Finde den einzigen Zug, der gewinnt.' },
};
export const puzzles = PUZZLES.map((p) => ({ theme: p.t, fen: p.f, moves: p.m.split(' '), rating: p.r, id: p.id }));

// Sterne-Lektionen: Figur frei bewegen, bis alle Felder besucht sind. Aufgaben-Lektionen: richtigen Zug finden.
export const LESSONS = [
  { id: 'rook', piece: 'r', name: 'Der Turm', text: 'Türme ziehen beliebig weit geradeaus: waagerecht oder senkrecht. Sammle alle Sterne.', fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a6', 'f6', 'f2'] },
  { id: 'bishop', piece: 'b', name: 'Der Läufer', text: 'Läufer ziehen beliebig weit diagonal und bleiben immer auf ihrer Feldfarbe.', fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['g5', 'd8', 'a5'] },
  { id: 'queen', piece: 'q', name: 'Die Dame', text: 'Die Dame verbindet Turm und Läufer: gerade und diagonal, beliebig weit.', fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['h5', 'e8', 'a4', 'f4'] },
  { id: 'knight', piece: 'n', name: 'Der Springer', text: 'Springer ziehen zwei Felder geradeaus und eins zur Seite. Sie dürfen als Einzige über andere Figuren springen.', fen: '8/8/8/8/8/8/PPP5/1N6 w - - 0 1', stars: ['c3', 'd5', 'f6', 'g4'] },
  { id: 'king', piece: 'k', name: 'Der König', text: 'Der König zieht genau ein Feld in jede Richtung. Geht er verloren, ist die Partie vorbei.', fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['f2', 'g3', 'g4'] },
  { id: 'pawn', piece: 'p', name: 'Der Bauer', text: 'Bauern ziehen ein Feld vorwärts, vom Start aus auch zwei. Sie schlagen aber schräg nach vorn. Schlage beide Figuren.', fen: '8/8/8/3n4/2b5/8/3P4/8 w - - 0 1', stars: ['c4', 'd5'], hint: 'Ziehe erst nach d3, dann schlage auf c4 und d5.' },
  { id: 'promo', piece: 'q', name: 'Umwandlung', text: 'Erreicht ein Bauer die letzte Reihe, wird er zu Dame, Turm, Läufer oder Springer. Hol dir eine Dame.', fen: '8/3P4/8/8/7k/8/8/4K3 w - - 0 1', ok: ['d7d8q'], done: 'Fast immer ist die Dame die beste Wahl.' },
  { id: 'castle', piece: 'k', name: 'Die Rochade', text: 'König und Turm ziehen gemeinsam: Der König geht zwei Felder zum Turm. Beide dürfen noch nicht gezogen haben, der Weg muss frei und unbedroht sein. Rochiere kurz.', fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 0 1', ok: ['e1g1'], done: 'Dein König steht sicher und der Turm ist im Spiel.' },
  { id: 'enpassant', piece: 'p', name: 'En passant', text: 'Schwarz hat eben einen Bauern von d7 nach d5 gezogen, direkt neben deinen. Du darfst ihn jetzt schlagen, als wäre er nur ein Feld gegangen. Das gilt nur sofort.', fen: '4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1', last: { from: 'd7', to: 'd5' }, ok: ['e5d6'], done: 'Der Bauer auf d5 verschwindet, obwohl du auf d6 landest.' },
  { id: 'check', piece: 'b', name: 'Schach abwehren', text: 'Dein König steht im Schach. Du kannst wegziehen, dazwischenstellen oder die Angreiferin schlagen. Finde den besten Weg.', fen: '4k3/8/8/8/4q3/8/6B1/4K3 w - - 0 1', ok: ['g2e4'], done: 'Die Angreiferin zu schlagen ist hier am stärksten.' },
  { id: 'mate', piece: 'r', name: 'Schachmatt', text: 'Schachmatt heißt: Der König steht im Schach und kann nicht entkommen. Der schwarze König ist hinter seinen Bauern gefangen.', fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ok: ['d1d8'], done: 'Das nennt man Grundreihenmatt.' },
  { id: 'stalemate', piece: 'q', name: 'Patt vermeiden', text: 'Hat ein Spieler keinen legalen Zug und steht nicht im Schach, ist die Partie remis. Setze hier matt, ohne Patt zu erlauben.', fen: '7k/8/5K2/8/8/8/8/6Q1 w - - 0 1', ok: ['g1g7'], done: 'Matt. Auf f7 hätte dein König nur ein Patt erreicht.' },
];

const fresh = { solved: {}, lessons: {}, attempts: 0, correct: 0, streak: 0, best: 0 };
export const progress = () => ({ ...fresh, ...read('training', {}) });
export function recordAttempt(id, ok) { const p = progress(); p.attempts++; if (ok) { p.correct++; p.streak++; p.best = Math.max(p.best, p.streak); p.solved = { ...p.solved, [id]: Math.min(p.solved[id] ?? 1, 1) }; } else { p.streak = 0; } p.at = Date.now(); write('training', p); }
export function markSolvedLater(id) { const p = progress(); if (!p.solved[id]) { p.solved = { ...p.solved, [id]: 2 }; p.at = Date.now(); write('training', p); } }
export function lessonDone(id) { const p = progress(); p.lessons = { ...p.lessons, [id]: true }; p.at = Date.now(); write('training', p); }
export function nextPuzzle(theme, after) {
  const p = progress(), pool = puzzles.filter((x) => theme === 'mix' || x.theme === theme).sort((a, b) => a.rating - b.rating), open = pool.filter((x) => !p.solved[x.id] && x.id !== after);
  if (theme === 'mix') { const o = open.slice(0, 12); return o.length ? o[Math.floor(Math.random() * o.length)] : pool[Math.floor(Math.random() * pool.length)]; }
  if (open.length) return open[0]; const i = pool.findIndex((x) => x.id === after); return pool[(i + 1) % pool.length];
}
