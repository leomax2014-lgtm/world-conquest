// Fachliche Bausteine, die mehrere Ansichten teilen.
import { h, set, icon, avatar, btn, iconBtn, segmented, dialog, field } from './kit.js';
import { t, date } from '../i18n/i18n.js';
import { TIME_CONTROLS, category, timeLabel } from '../core/rules.js';
import { outcomeFor, recCategory, recTime } from '../core/record.js';
import { settings } from '../data/settings.js';
import { back, go } from './router.js';

export const CAT_NAME = { bullet: 'Bullet', blitz: 'Blitz', rapid: 'Rapid', classical: 'Klassisch', unlimited: 'Ohne Zeitlimit' };
export const REASONS = {
  checkmate: 'durch Schachmatt', resign: 'durch Aufgabe', timeout: 'auf Zeit', abandoned: 'Gegner hat die Partie verlassen', stalemate: 'durch Patt', insufficient: 'zu wenig Material', threefold: 'dreifache Stellungswiederholung', fifty: '50-Züge-Regel',
  agreement: 'durch Einigung', timeout_insufficient: 'Zeit abgelaufen, aber kein Matt möglich', aborted: 'Partie abgebrochen', not_started: 'Es wurde nicht rechtzeitig gezogen', imported: '',
};
export const topbar = (title, { fallback, right, sub } = {}) => h('header.topbar', iconBtn('back', t('Zurück'), () => back(fallback)), h('div.grow', h('h1', title), sub && h('p', sub)), right);

// Zeitkontrolle wählen, inkl. eigener Zeit
export function timePicker(value, onChange, { unlimited = true } = {}) {
  let cur = value; const el = h('div.times', { role: 'radiogroup', 'aria-label': t('Zeitkontrolle') }); const same = (a, b) => a.base === b.base && a.inc === b.inc;
  const list = TIME_CONTROLS.filter((x) => unlimited || x.base !== null);
  const draw = () => {
    const custom = !list.some((x) => same(x, cur));
    set(el, ...list.map((x) => h('button.time', { type: 'button', role: 'radio', 'aria-checked': String(same(x, cur)), class: same(x, cur) ? 'on' : '', onclick: () => pick(x) }, h('b', x.base === null ? '∞' : timeLabel(x.base, x.inc)), h('small', t(x.base === null ? 'Ohne Limit' : CAT_NAME[category(x.base, x.inc)])))),
      h('button.time', { type: 'button', role: 'radio', 'aria-checked': String(custom), class: custom ? 'on' : '', onclick: openCustom }, h('b', custom ? timeLabel(cur.base, cur.inc) : icon('settings')), h('small', t('Eigene'))));
  };
  const pick = (x) => { cur = { base: x.base, inc: x.inc }; settings.lastTime = cur; draw(); onChange(cur); };
  const openCustom = () => {
    let m = cur.base ? Math.max(0.5, cur.base / 60) : 10, inc = cur.inc; const out = h('p.big-time'); const show = () => { out.textContent = `${timeLabel(m * 60, inc)} · ${t(CAT_NAME[category(m * 60, inc)])}`; };
    const steps = [0.5, 1, 1.5, 2, 3, 4, 5, 6, 7, 8, 10, 12, 15, 20, 25, 30, 45, 60, 90, 120, 180], incs = [0, 1, 2, 3, 5, 8, 10, 15, 20, 30, 45, 60]; const near = (a, v) => a.reduce((b, x, i) => (Math.abs(x - v) < Math.abs(a[b] - v) ? i : b), 0);
    m = steps[near(steps, m)]; inc = incs[near(incs, inc)]; show();
    dialog(t('Eigene Zeitkontrolle'), (close) => [out, field(t('Minuten pro Spieler'), h('input', { type: 'range', min: '0', max: String(steps.length - 1), value: String(steps.indexOf(m)), oninput: (e) => { m = steps[e.target.value]; show(); } })), field(t('Sekunden pro Zug dazu'), h('input', { type: 'range', min: '0', max: String(incs.length - 1), value: String(incs.indexOf(inc)), oninput: (e) => { inc = incs[e.target.value]; show(); } })), btn(t('Übernehmen'), () => { pick({ base: m * 60, inc }); close(); }, { kind: 'primary wide' })]);
  };
  if (!unlimited && cur.base === null) cur = { base: 600, inc: 0 };
  draw(); return el;
}
export const sidePicker = (value, onChange) => segmented([['w', t('Weiß')], ['r', t('Zufall')], ['b', t('Schwarz')]], value, onChange, t('Deine Farbe'));

export const opponentOf = (r) => (r.me === 'b' ? r.white : r.black);
export function gameRow(r) {
  const o = outcomeFor(r), opp = opponentOf(r), res = r.result ? (r.result.winner === null ? '½–½' : r.result.winner === 'w' ? '1–0' : '0–1') : '–'; const d = r.me && r.delta?.[r.me];
  return h('button.game-row', { type: 'button', onclick: () => go(`analyse-${r.id}`) }, h('span', { class: `res ${o ?? 'none'}`, 'aria-label': o ? t({ win: 'Sieg', loss: 'Niederlage', draw: 'Remis' }[o]) : res }, o ? icon({ win: 'check', loss: 'close', draw: 'half' }[o]) : res),
    avatar(opp.avatar, 38), h('span.grow', h('b', r.me ? t(opp.name) : `${t(r.white.name)} – ${t(r.black.name)}`), h('small', `${date(r.endedAt)} · ${t(CAT_NAME[recCategory(r)])} ${recTime(r)} · ${t('{n} Züge', { n: Math.ceil(r.moves.length / 2) })}`)),
    d !== undefined && d !== null && d !== false && h('span', { class: `delta ${d >= 0 ? 'up' : 'down'}` }, `${d >= 0 ? '+' : '−'}${Math.abs(d)}`), icon('next'));
}
export const tile = (ic, title, sub, onclick, cls = '') => h('button.tile', { type: 'button', class: cls, onclick }, h('span.tile-ic', icon(ic)), h('span.grow', h('b', title), sub && h('small', sub)));
