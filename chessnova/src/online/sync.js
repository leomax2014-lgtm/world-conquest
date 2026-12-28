// Gleicht Partien, Trainingsfortschritt und Einstellungen mit dem Konto ab.
import { backend } from './backend.js';
import { read, write, storeEvents } from '../data/store.js';
import { games, mergeGames } from '../data/history.js';
import { mergeSettings } from '../data/settings.js';
import { fromServer } from '../core/record.js';

let applying = false; const timers = {};
const uid = () => backend.user?.id;

export function mergeTraining(a = {}, b = {}) {
  const solved = { ...a.solved }; for (const [k, v] of Object.entries(b.solved ?? {})) solved[k] = Math.min(solved[k] ?? v, v);
  const newer = (a.at ?? 0) >= (b.at ?? 0) ? a : b;
  return { ...newer, solved, lessons: { ...b.lessons, ...a.lessons }, attempts: Math.max(a.attempts ?? 0, b.attempts ?? 0), correct: Math.max(a.correct ?? 0, b.correct ?? 0), best: Math.max(a.best ?? 0, b.best ?? 0) };
}
async function push(key) {
  if (!backend.signedIn) return; const value = read(key, null); if (!value) return;
  await backend.client.from('user_data').upsert({ user_id: uid(), key, value, updated_at: new Date().toISOString() });
}
export async function syncAccount() {
  if (!backend.signedIn) return; const me = uid();
  try {
    const { data } = await backend.client.from('user_data').select('key,value');
    applying = true;
    for (const { key, value } of data ?? []) {
      if (key === 'training') write('training', mergeTraining(read('training', {}), value));
      if (key === 'settings' && read('synced', null) !== me) mergeSettings(value);
      if (key === 'computer') { const l = read('computer', null); if (!l || l.games < value.games) write('computer', value); }
    }
    applying = false; write('synced', me);
    await Promise.all(['training', 'settings', 'computer'].map(push));
    // Offline gespielte Partien hochladen, fehlende laden
    const mine = games().filter((g) => (g.mode === 'local' || g.mode === 'computer') && !g.owner);
    const { data: have } = await backend.client.from('saved_games').select('id,data').order('played_at', { ascending: false }).limit(300);
    const ids = new Set((have ?? []).map((x) => x.id)); const up = mine.filter((g) => !ids.has(g.id));
    if (up.length) await backend.client.from('saved_games').upsert(up.map((g) => ({ user_id: me, id: g.id, data: g, played_at: new Date(g.endedAt).toISOString() })));
    mergeGames((have ?? []).map((x) => x.data));
    const online = await backend.rpc('game_history', { p_limit: 100 }); mergeGames(online.map((g) => fromServer(g, me)));
  } catch { applying = false; /* nächster Versuch beim nächsten Start */ }
}
export function initSync() {
  for (const key of ['training', 'settings', 'computer']) storeEvents.on(key, () => { if (applying || !backend.signedIn) return; clearTimeout(timers[key]); timers[key] = setTimeout(() => push(key), 1500); });
  storeEvents.on('games', () => { if (applying || !backend.signedIn) return; clearTimeout(timers.games); timers.games = setTimeout(async () => {
    const g = games()[0]; if (g && !g.owner && (g.mode === 'local' || g.mode === 'computer')) await backend.client.from('saved_games').upsert({ user_id: uid(), id: g.id, data: g, played_at: new Date(g.endedAt).toISOString() });
  }, 1500); });
  backend.on('auth', () => { if (backend.signedIn) syncAccount(); });
}
export const deleteRemoteGame = (id) => (backend.signedIn ? backend.client.from('saved_games').delete().eq('id', id).eq('user_id', uid()) : null);
