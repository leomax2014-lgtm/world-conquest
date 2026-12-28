// Lokaler, ausfallsicherer Speicher. Ohne localStorage (privater Modus) wird im Speicher gehalten.
import { Emitter } from '../core/emitter.js';

const PREFIX = 'chessnova.';
const mem = new Map();
export const storeEvents = new Emitter();

export function read(key, fallback) {
  if (mem.has(key)) return mem.get(key);
  try { const v = localStorage.getItem(PREFIX + key); if (v !== null) { const p = JSON.parse(v); mem.set(key, p); return p; } } catch { /* beschädigt oder gesperrt */ }
  return fallback;
}
export function write(key, value) {
  mem.set(key, value);
  let ok = true;
  try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch { ok = false; }
  storeEvents.emit(key, value);
  return ok;
}
export function remove(key) { mem.delete(key); try { localStorage.removeItem(PREFIX + key); } catch { /* egal */ } storeEvents.emit(key); }
export function clearAll() { mem.clear(); try { for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k); } catch { /* egal */ } }
// Andere Tabs: Zwischenspeicher verwerfen
try { addEventListener('storage', (e) => { if (e.key?.startsWith(PREFIX)) { const k = e.key.slice(PREFIX.length); mem.delete(k); storeEvents.emit(k, read(k)); } }); } catch { /* egal */ }
