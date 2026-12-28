// Hash-Router. Routen sind einfache Namen (#spielen, #partie-<id>), damit Links überall funktionieren.
import { closeDialogs, errorToast } from './kit.js';
import { motion } from '../data/settings.js';
const routes = []; let view, cleanup = null, idx = 0, onChange = () => {}, token = 0;
export const route = (name, load, meta = {}) => routes.push({ name, load, ...meta });
export function go(hash, replace) {
  if (location.hash === `#${hash}`) return render();
  if (replace) { try { history.replaceState({ i: idx }, '', `#${hash}`); render(); } catch { location.hash = hash; } } else location.hash = hash;
}
export const back = (fallback = 'start') => { if (idx > 0) history.back(); else go(fallback, true); };
export function current() {
  let raw = ''; try { raw = decodeURIComponent(location.hash.slice(1)); } catch { /* kaputter Link */ }
  for (const r of routes) { if (raw === r.name) return { r, arg: null }; if (r.arg && raw.startsWith(`${r.name}-`)) return { r, arg: raw.slice(r.name.length + 1) }; }
  return { r: routes[0], arg: null };
}
export async function render() {
  const { r, arg } = current(), my = ++token;
  try { cleanup?.(); } catch (e) { console.error(e); } cleanup = null; closeDialogs();
  const el = document.createElement('div'); el.className = `screen s-${r.name}`; onChange(r);
  view.replaceChildren(el); scrollTo(0, 0); if (motion() !== 'off') el.classList.add('enter');
  let c; try { c = await r.load(el, arg); } catch (e) { errorToast(e); }
  if (my !== token) c?.(); else cleanup = c;
}
export function start(root, cb) {
  view = root; onChange = cb; idx = history.state?.i ?? 0;
  addEventListener('hashchange', () => { if (history.state?.i === undefined) { idx++; try { history.replaceState({ i: idx }, ''); } catch { /* egal */ } } else idx = history.state.i; render(); });
  try { history.replaceState({ i: idx }, ''); } catch { /* egal */ }
  render();
}
