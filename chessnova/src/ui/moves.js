// Zugliste mit Figurensymbolen, Sprungmarken und optionalen Bewertungen
import { h, set } from './kit.js';
import { CLASSES } from '../engine/analysis.js';
import { t } from '../i18n/i18n.js';
const FIG = { K: '♚', Q: '♛', R: '♜', B: '♝', N: '♞' };
export const figurine = (san) => san.replace(/[KQRBN]/g, (c) => `${FIG[c]}\uFE0E`);
export function moveList(onPick) {
  const el = h('ol.moves', { 'aria-label': t('Zugliste') }); let n = -1, key = '';
  return { el, update(sans, active, cls = []) {
    const k = sans.join() + cls.length; if (k !== key) { key = k; set(el); for (let i = 0; i < sans.length; i += 2) el.append(h('li', h('span.no', `${i / 2 + 1}.`), ...[i, i + 1].filter((j) => j < sans.length).map((j) => h('button', { type: 'button', data: { p: j + 1 }, class: cls[j] ? `c-${cls[j]}` : '', 'aria-label': `${sans[j]}${cls[j] ? `, ${t(CLASSES[cls[j]].name)}` : ''}`, onclick: () => onPick(j + 1) }, figurine(sans[j]), cls[j] && !['good', 'best'].includes(cls[j]) && h('i', CLASSES[cls[j]].sym))))); if (!sans.length) el.append(h('li.none', t('Noch keine Züge'))); n = -1; }
    if (active !== n) { n = active; el.querySelector('.on')?.classList.remove('on'); const b = el.querySelector(`[data-p="${active}"]`); if (b) { b.classList.add('on'); const r = b.getBoundingClientRect(), p = el.getBoundingClientRect(); el.scrollLeft += r.left - p.left - p.width / 2 + r.width / 2; el.scrollTop += r.top - p.top - p.height / 2 + r.height / 2; } else { el.scrollLeft = 0; el.scrollTop = 0; } }
  } };
}
