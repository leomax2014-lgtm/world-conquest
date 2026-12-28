// Deutsch ist Quellsprache; en.js enthält die Übersetzungen. {x} sind Platzhalter.
import { settings } from '../data/settings.js';
import en from './en.js';
export const LANGS = { de: 'Deutsch', en: 'English' };
export function t(s, vars) {
  let r = settings.lang === 'en' ? en[s] ?? s : s;
  if (vars) for (const [k, v] of Object.entries(vars)) r = r.replaceAll(`{${k}}`, v);
  return r;
}
export const locale = () => (settings.lang === 'en' ? 'en-GB' : 'de-DE');
export const num = (n) => Number(n).toLocaleString(locale());
export const date = (ms) => new Date(ms).toLocaleDateString(locale(), { day: 'numeric', month: 'short', year: 'numeric' });
export const dateTime = (ms) => new Date(ms).toLocaleString(locale(), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export function duration(ms) { const s = Math.round(ms / 1000), m = Math.floor(s / 60), hh = Math.floor(m / 60); return hh ? `${hh} Std. ${m % 60} Min.`.replace(/Std\./, settings.lang === 'en' ? 'h' : 'Std.').replace(/Min\./, settings.lang === 'en' ? 'min' : 'Min.') : m ? `${m}:${String(s % 60).padStart(2, '0')} ${settings.lang === 'en' ? 'min' : 'Min.'}` : `${s} ${settings.lang === 'en' ? 's' : 'Sek.'}`; }
