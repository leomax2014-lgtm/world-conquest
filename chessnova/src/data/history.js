// Spielhistorie auf dem Gerät, laufende Partie, lokales Profil und Statistik.
import { read, write } from './store.js';
import { elo, category } from '../core/rules.js';
import { outcomeFor } from '../core/record.js';
import { LEVELS } from '../engine/engine.js';

const MAX = 400;
export const localProfile = () => ({ name: 'Du', avatar: 'n:0', ...read('profile', {}) });
export const saveLocalProfile = (p) => write('profile', { ...localProfile(), ...p });

export const games = () => read('games', []);
export const getGame = (id) => games().find((g) => g.id === id);
export function saveGame(rec) {
  const list = [rec, ...games().filter((g) => g.id !== rec.id)].sort((a, b) => b.endedAt - a.endedAt).slice(0, MAX);
  if (!write('games', list)) write('games', list.slice(0, Math.floor(list.length / 2))); // Speicher voll: ältere Hälfte verwerfen
}
export function mergeGames(list) {
  const have = new Set(games().map((g) => g.id)); const add = list.filter((g) => !have.has(g.id));
  if (add.length) write('games', [...games(), ...add].sort((a, b) => b.endedAt - a.endedAt).slice(0, MAX));
  return add.length;
}
export const deleteGame = (id) => write('games', games().filter((g) => g.id !== id));

export const activeGame = () => read('active', null);
export const setActiveGame = (s) => write('active', s);

// Übungsrating aus Partien gegen den Computer
export const computerRating = () => read('computer', { rating: 800, peak: 800, games: 0, history: [] });
export function recordComputerGame(rec) {
  const o = outcomeFor(rec); if (!o || rec.assisted) return null;
  const c = computerRating();
  const rating = Math.max(100, elo(c.rating, LEVELS[rec.level - 1].rating, { win: 1, draw: 0.5, loss: 0 }[o], c.games < 20 ? 40 : 20));
  write('computer', { rating, peak: Math.max(c.peak, rating), games: c.games + 1, history: [...c.history, { at: rec.endedAt, rating }].slice(-300) });
  return rating - c.rating;
}

export const RANKS = [[0, 'Bauer', 'p'], [900, 'Springer', 'n'], [1150, 'Läufer', 'b'], [1400, 'Turm', 'r'], [1700, 'Dame', 'q'], [2000, 'König', 'k']];
export function rankFor(rating) {
  let i = 0; while (i + 1 < RANKS.length && rating >= RANKS[i + 1][0]) i++;
  const [from, name, piece] = RANKS[i], next = RANKS[i + 1];
  return { name, piece, next: next?.[1], to: next?.[0], progress: next ? (rating - from) / (next[0] - from) : 1 };
}

export function summarize(list) {
  const s = { games: 0, wins: 0, losses: 0, draws: 0, byCategory: {}, byMode: {}, moves: 0, time: 0, streak: 0, best: 0, white: [0, 0], black: [0, 0] };
  let run = 0;
  for (const g of [...list].sort((a, b) => a.endedAt - b.endedAt)) {
    const o = outcomeFor(g); if (!o) continue;
    s.games++; s[{ win: 'wins', loss: 'losses', draw: 'draws' }[o]]++;
    const c = category(g.base, g.inc); s.byCategory[c] = (s.byCategory[c] ?? 0) + 1; s.byMode[g.mode] = (s.byMode[g.mode] ?? 0) + 1;
    s.moves += Math.ceil(g.moves.length / 2); s.time += Math.max(0, g.endedAt - g.startedAt);
    const side = g.me === 'w' ? s.white : s.black; side[1]++; if (o === 'win') side[0]++;
    run = o === 'win' ? run + 1 : 0; s.best = Math.max(s.best, run);
  }
  s.streak = run; s.rate = s.games ? Math.round((s.wins + s.draws / 2) / s.games * 100) : null;
  s.favorite = Object.entries(s.byCategory).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  return s;
}
