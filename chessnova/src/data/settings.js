import { read, write, storeEvents } from './store.js';

const DEFAULTS = {
  theme: 'dark', lang: 'de', board: 'royal', pieces: 'classic',
  animations: 'full', sound: true, volume: 0.7, haptics: true,
  coords: true, legal: true, check: true, lastMove: true,
  flip: 'auto', autoQueen: false, confirmResign: true, liveEngine: true,
  lowTime: true, notify: false,
  lastTime: { base: 600, inc: 0 }, level: 3, side: 'r',
};
export const settings = new Proxy({}, {
  get: (_, k) => ({ ...DEFAULTS, ...read('settings', {}) })[k],
  set: (_, k, v) => { write('settings', { ...read('settings', {}), [k]: v }); return true; },
});
export const allSettings = () => ({ ...DEFAULTS, ...read('settings', {}) });
export const mergeSettings = (o) => write('settings', { ...read('settings', {}), ...Object.fromEntries(Object.entries(o).filter(([k]) => k in DEFAULTS)) });
export const onSettings = (fn) => storeEvents.on('settings', () => fn(allSettings()));

export function applySettings() {
  const s = allSettings(), r = document.documentElement;
  const theme = s.theme === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : s.theme;
  r.dataset.theme = theme; r.dataset.board = s.board; r.lang = s.lang;
  const reduce = s.animations === 'full' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : s.animations;
  r.dataset.motion = reduce;
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', theme === 'light' ? '#e9edf5' : '#06080f');
}
export const motion = () => document.documentElement.dataset.motion;
