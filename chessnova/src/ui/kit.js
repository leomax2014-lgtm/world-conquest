// Wiederverwendbare Bausteine: Karten, Dialoge, Meldungen, Schalter, Avatare, Uhren.
import { h, set, put, add } from './dom.js';
import { icon } from './icons.js';
import { t } from '../i18n/i18n.js';
import { pieceUrl } from '../skins/pieces.js';
import { motion } from '../data/settings.js';

export { h, add, set, put, icon };
export const btn = (label, onclick, { kind = '', ic, ...rest } = {}) => h('button.btn', { class: kind, type: 'button', onclick, ...rest }, ic && icon(ic), label && h('span', label));
export const iconBtn = (ic, label, onclick, props = {}) => h('button.icon-btn', { type: 'button', 'aria-label': label, title: label, onclick, ...props }, icon(ic));
export const card = (props, ...k) => h('section.card', props, ...k);

const AV = ['#5b6cff,#23d3ee', '#ff5f8f,#8a3dff', '#f6b73c,#c4541b', '#22c58b,#0c6b74', '#9aa7c2,#3b455e', '#d946ef,#4338ca', '#38bdf8,#1e40af', '#fb7185,#b91c1c'];
export const AVATARS = ['k', 'q', 'r', 'b', 'n', 'p'].flatMap((p, i) => [`${p}:${i}`, `${p}:${(i + 4) % 8}`]);
export function avatar(a, size = 44, online) {
  const s = { width: `${size}px`, height: `${size}px` }; let el;
  if (a === 'cpu') el = h('span.av.cpu', { style: s }, icon('cpu'));
  else if (typeof a === 'string' && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(a)) el = h('span.av', { style: s }, h('img', { src: a, alt: '' }));
  else { const [p, c] = /^[kqrbnp]:[0-7]$/.test(a ?? '') ? a.split(':') : ['p', 4]; const [x, y] = AV[c].split(','); el = h('span.av', { style: { ...s, background: `linear-gradient(145deg,${x},${y})` } }, h('img', { src: pieceUrl('minimal', 'w', p), alt: '' })); }
  if (online !== undefined && online !== null) el.append(h('i', { class: online ? 'on' : 'off' }));
  return el;
}

// ── Dialog: gibt { close, el } zurück; Escape, Hintergrund und Fokus inklusive ──
export function dialog(title, body, { onClose, wide, sheet = true, dismiss = true, cls = '' } = {}) {
  const prev = document.activeElement; let closed = false;
  const close = (v) => { if (closed) return; closed = true; removeEventListener('keydown', key, true); wrap.classList.add('out'); setTimeout(() => wrap.remove(), motion() === 'off' ? 0 : 200); prev?.focus?.({ preventScroll: true }); onClose?.(v); };
  const box = h('div.dialog', { class: `${wide ? 'wide' : ''} ${cls}`, role: 'dialog', 'aria-modal': 'true', 'aria-label': title || t('Dialog'), tabindex: '-1' }, title && h('header', h('h2', title), dismiss && iconBtn('close', t('Schließen'), () => close())), h('div.dialog-body', typeof body === 'function' ? body(close) : body));
  const wrap = h('div.scrim', { class: sheet ? 'sheet' : '', onclick: (e) => { if (dismiss && e.target === wrap) close(); } }, box);
  const key = (e) => { if (wrap !== [...document.querySelectorAll('.scrim:not(.out)')].at(-1)) return; if (e.key === 'Escape' && dismiss) { e.stopPropagation(); close(); } else if (e.key === 'Tab') { const f = [...box.querySelectorAll('button,input,select,textarea,a[href],[tabindex="0"]')].filter((x) => !x.disabled && x.offsetParent); if (!f.length) return; const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); } } };
  addEventListener('keydown', key, true); document.body.append(wrap); box.focus({ preventScroll: true });
  return { close, el: box };
}
export const closeDialogs = () => document.querySelectorAll('.scrim').forEach((e) => e.remove());
export function confirmBox(title, text, yes, { danger, no = t('Abbrechen') } = {}) {
  return new Promise((res) => dialog(title, (close) => [text && h('p.muted', text), h('div.row.end', btn(no, () => close(false)), btn(yes, () => close(true), { kind: danger ? 'danger' : 'primary' }))], { onClose: (v) => res(v === true), sheet: false }));
}
let toasts;
export function toast(msg, { ic = 'bell', kind = '', action, ms = 4200 } = {}) {
  toasts ??= h('div.toasts', { role: 'status', 'aria-live': 'polite' }); if (!toasts.isConnected) document.body.append(toasts);
  const el = h('div.toast', { class: kind }, icon(ic), h('span', msg)); const rm = () => { el.classList.add('out'); setTimeout(() => el.remove(), 220); };
  for (const a of [action].flat().filter(Boolean)) el.append(btn(a.label, () => { rm(); a.run(); }, { kind: 'small' })); toasts.append(el); while (toasts.children.length > 3) toasts.firstChild.remove(); setTimeout(rm, ms); return rm;
}
export const errorToast = (e) => { if (!(e instanceof Error) || !e.code) console.error(e); toast(t(e?.message || 'Das hat nicht geklappt.'), { kind: 'bad', ic: 'close' }); };

// Formularteile
export const toggle = (label, note, val, onChange) => { const i = h('input', { type: 'checkbox', checked: val, role: 'switch', onchange: () => onChange(i.checked) }); return h('label.set-row', h('span.grow', h('b', label), note && h('small', note)), i, h('span.switch')); };
export function segmented(options, val, onChange, label) {
  const el = h('div.seg', { role: 'radiogroup', 'aria-label': label });
  const draw = (v) => [...el.children].forEach((b, i) => { const on = options[i][0] === v; b.setAttribute('aria-checked', on); b.classList.toggle('on', on); });
  for (const [v, l] of options) el.append(h('button', { type: 'button', role: 'radio', onclick: () => { draw(v); onChange(v); } }, l)); draw(val); el.setValue = draw; return el;
}
export const field = (label, input, note) => h('label.field', h('span', label), input, note && h('small', note));
export const spinner = () => h('div.spinner', { role: 'status', 'aria-label': t('Lädt') });
export const empty = (ic, title, text, action) => h('div.empty', icon(ic), h('b', title), text && h('p', text), action);
export async function busy(b, fn) { if (b.disabled) return; b.disabled = true; b.classList.add('busy'); try { return await fn(); } finally { b.disabled = false; b.classList.remove('busy'); } }
export async function copy(text, msg) { try { await navigator.clipboard.writeText(text); toast(msg ?? t('Kopiert'), { ic: 'check' }); } catch { dialog(t('Zum Kopieren'), h('textarea', { rows: 6, readonly: true, value: text, onfocus: (e) => e.target.select() })); } }

// Liniendiagramm für Rating-Verläufe
export function lineChart(points, { height = 170, label } = {}) {
  const el = h('div.chart', { style: { height: `${height}px` } }); if (points.length < 2) return empty('stats', t('Noch kein Verlauf'), t('Nach zwei gewerteten Partien siehst du hier deine Kurve.'));
  const draw = () => {
    const w = el.clientWidth; if (!w) return; const v = points.map((p) => p.y), lo = Math.min(...v), hi = Math.max(...v), pad = Math.max(15, (hi - lo) * 0.15), a = lo - pad, b = hi + pad, L = 42, R = 12, T = 12, B = 26; const X = (i) => L + (w - L - R) * i / (points.length - 1), Y = (y) => T + (height - T - B) * (1 - (y - a) / (b - a));
    const step = [10, 25, 50, 100, 200, 500].find((s) => (b - a) / s <= 5) ?? 1000, ticks = []; for (let y = Math.ceil(a / step) * step; y <= b; y += step) ticks.push(y);
    const line = points.map((p, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(p.y).toFixed(1)}`).join('');
    const s = document.createElement('template'); s.innerHTML = `<svg width="${w}" height="${height}" role="img"><defs><linearGradient id="cg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--accent)" stop-opacity=".35"/><stop offset="1" stop-color="var(--accent)" stop-opacity="0"/></linearGradient></defs>${ticks.map((y) => `<path d="M${L} ${Y(y)}H${w - R}" stroke="var(--line)"/><text x="${L - 8}" y="${Y(y) + 4}" text-anchor="end">${y}</text>`).join('')}<path d="${line}L${X(points.length - 1)} ${height - B}L${L} ${height - B}Z" fill="url(#cg)"/><path d="${line}" fill="none" stroke="var(--accent)" stroke-width="2.500" stroke-linejoin="round" stroke-linecap="round"/><circle r="5" fill="var(--accent)" stroke="var(--bg)" stroke-width="2" cx="${X(points.length - 1)}" cy="${Y(v.at(-1))}"/></svg>`;
    const g = s.content.firstChild; g.setAttribute('aria-label', label ?? ''); const cursor = g.querySelector('circle'), tip = h('div.tip'); set(el, g, tip);
    const cap = (i, y) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'text'); e.setAttribute('x', X(i)); e.setAttribute('y', height - 6); e.setAttribute('text-anchor', y); e.textContent = points[i].label; g.append(e); }; cap(0, 'start'); cap(points.length - 1, 'end');
    el.onpointermove = (e) => { const x = e.clientX - el.getBoundingClientRect().left, i = Math.max(0, Math.min(points.length - 1, Math.round((x - L) / (w - L - R) * (points.length - 1)))); cursor.setAttribute('cx', X(i)); cursor.setAttribute('cy', Y(v[i])); tip.textContent = `${v[i]} · ${points[i].label}`; tip.style.left = `${Math.min(w - 70, Math.max(60, X(i)))}px`; tip.style.opacity = 1; }; el.onpointerleave = () => { tip.style.opacity = 0; };
  };
  const ro = new ResizeObserver(draw); ro.observe(el); return el;
}
