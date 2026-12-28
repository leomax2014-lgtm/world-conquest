// Schachbrett: Zeichnen, Animation, Tippen, Ziehen, Tastatur. Kennt keine Spielregeln;
// legale Ziele liefert die jeweilige Ansicht über opts.targets(square).
import { h, set, svg } from './dom.js';
import { t } from '../i18n/i18n.js';
import { settings, motion, onSettings } from '../data/settings.js';
import { ensurePieceStyles } from '../skins/pieces.js';
import { paintBoard, boardOf } from '../skins/boards.js';

const FILES = 'abcdefgh';
const NAMES = { p: 'Bauer', n: 'Springer', b: 'Läufer', r: 'Turm', q: 'Dame', k: 'König' };
const parse = (fen) => { const m = new Map(); fen.split(' ')[0].split('/').forEach((row, i) => { let f = 0; for (const c of row) if (c > '0' && c < '9') f += +c; else { const l = c.toLowerCase(); m.set(FILES[f] + (8 - i), (c === l ? 'b' : 'w') + l); f++; } }); return m; };

export class Board {
  // opts: targets(sq) -> [{to, capture}], onMove(from,to), skin, pieces, fixed (Vorschau)
  constructor(opts = {}) {
    this.opts = opts; this.side = opts.side ?? 'w'; this.els = new Map(); this.sel = null; this.cursor = null;
    this.canvas = h('canvas.bd-art'); this.marks = h('div.bd-marks'); this.pieces = h('div.bd-pieces'); this.coords = h('div.bd-coords', { 'aria-hidden': 'true' });
    this.over = svg('<svg class="bd-arrows" viewBox="0 0 8 8" aria-hidden="true"></svg>'); this.fx = h('div.bd-fx', { 'aria-hidden': 'true' });
    this.field = h('div.bd-field', this.marks, this.pieces, this.over, this.coords);
    this.el = h('div.board', { tabindex: opts.fixed ? null : '0', role: opts.fixed ? 'img' : 'application', 'aria-label': t('Schachbrett') }, this.canvas, this.fx, this.field);
    this.live = h('div.sr', { 'aria-live': 'polite' }); this.el.append(this.live);
    this.ro = new ResizeObserver(([e]) => this.#paint(e.contentRect.width)); this.ro.observe(this.el);
    if (!opts.fixed) { this.field.addEventListener('pointerdown', (e) => this.#down(e)); this.el.addEventListener('keydown', (e) => this.#key(e)); this.off = onSettings(() => this.refresh()); }
    this.refresh();
  }
  destroy() { this.ro.disconnect(); this.off?.(); this.#dropListeners?.(); }

  refresh() {
    const skin = this.opts.skin ?? settings.board, pset = this.opts.pieces ?? settings.pieces; const changed = this.skin && this.skin !== skin;
    this.skin = skin; this.pset = pset; this.el.dataset.skin = skin; const b = boardOf(skin);
    this.el.style.setProperty('--frame', `${b.frame * 100}%`); this.el.style.setProperty('--co-l', b.coords[0]); this.el.style.setProperty('--co-d', b.coords[1]);
    ensurePieceStyles(pset); for (const e of this.els.values()) e.className = `${this.#cls(e.dataset.p)}${e.classList.contains('fallen') ? ' fallen' : ''}`;
    this.#paint(this.el.clientWidth, changed); this.#drawCoords(); if (this.state) this.#drawMarks();
  }
  #cls(p) { return `pc p-${p} ps-${this.pset}`; }
  #paint(w, swap) {
    if (!w) return; const px = Math.max(60, Math.round(w));
    if (swap && motion() !== 'off') { const old = this.canvas; const n = h('canvas.bd-art.swap-in'); paintBoard(n, this.skin, px); old.after(n); this.canvas = n; setTimeout(() => old.remove(), 520); } else paintBoard(this.canvas, this.skin, px);
  }
  #xy(s) { let x = FILES.indexOf(s[0]), y = 8 - +s[1]; if (this.side === 'b') { x = 7 - x; y = 7 - y; } return [x, y]; }
  #at(e) { const r = this.field.getBoundingClientRect(); let x = Math.floor((e.clientX - r.left) / r.width * 8), y = Math.floor((e.clientY - r.top) / r.height * 8); if (x < 0 || y < 0 || x > 7 || y > 7) return null; if (this.side === 'b') { x = 7 - x; y = 7 - y; } return FILES[x] + (8 - y); }
  #place(e, s) { const [x, y] = this.#xy(s); e.style.setProperty('--x', `${x * 100}%`); e.style.setProperty('--y', `${y * 100}%`); e.dataset.s = s; }
  #make(p, s) { const e = h('div', { class: this.#cls(p), data: { p } }); this.#place(e, s); this.pieces.append(e); return e; }

  // state: { fen, last:{from,to}, check:'e1'|null, marks:{sq:{cls,sym}}, mate }
  set(state, { animate = true } = {}) {
    this.state = state; const want = parse(state.fen), used = new Set(), gone = [], next = new Map();
    for (const [s, e] of this.els) if (want.get(s) === e.dataset.p) { next.set(s, e); used.add(s); } else gone.push([s, e]);
    const anim = animate && motion() !== 'off'; this.el.classList.toggle('no-anim', !anim);
    for (const [s, p] of want) {
      if (used.has(s)) continue;
      const hint = state.last?.to === s ? state.last.from : state.back?.from === s ? state.back.to : null;
      let i = gone.findIndex(([g, e]) => g === hint && (e.dataset.p === p || (e.dataset.p[1] === 'p' && e.dataset.p[0] === p[0]))); // Umwandlung
      if (i < 0) { let best = 99; gone.forEach(([g, e], k) => { if (e.dataset.p !== p) return; const d = Math.abs(g.charCodeAt(0) - s.charCodeAt(0)) + Math.abs(g[1] - s[1]); if (d < best) { best = d; i = k; } }); }
      if (i >= 0) { const e = gone.splice(i, 1)[0][1]; e.classList.add('moving'); setTimeout(() => e.classList.remove('moving'), 260); if (e.dataset.p !== p) { e.dataset.p = p; e.className = `${this.#cls(p)} moving pop`; } this.#place(e, s); next.set(s, e); } else { const e = this.#make(p, s); if (anim) e.classList.add('born'); next.set(s, e); }
    }
    for (const [, e] of gone) { if (anim) { e.classList.add('dying'); setTimeout(() => e.remove(), 280); } else e.remove(); }
    this.els = next; this.sel = null; this.#drawMarks();
    this.el.classList.toggle('mated', !!state.mate);
    for (const [s, e] of next) e.classList.toggle('fallen', !!state.mate && s === state.check);
  }
  flip(side) { if (side === this.side) return; this.side = side; for (const [s, e] of this.els) this.#place(e, s); this.#drawCoords(); this.#drawMarks(); this.arrows(this.arrowList ?? []); }
  tableMode(on) { this.el.classList.toggle('table-mode', on); } // Schwarz steht gegenüber: schwarze Figuren auf dem Kopf

  #sq(s, cls, kid) { const [x, y] = this.#xy(s); return h('div', { class: `mk ${cls}`, style: { left: `${x * 12.5}%`, top: `${y * 12.5}%` } }, kid); }
  #drawMarks() {
    const st = this.state, out = []; if (!st) return;
    if (st.last && (this.opts.fixed || settings.lastMove)) out.push(this.#sq(st.last.from, 'last'), this.#sq(st.last.to, 'last'));
    if (st.check && (settings.check || st.mate)) out.push(this.#sq(st.check, st.mate ? 'check mate' : 'check'));
    if (this.sel) { out.push(this.#sq(this.sel, 'sel')); if (settings.legal) for (const m of this.opts.targets(this.sel)) out.push(this.#sq(m.to, m.capture ? 'cap' : 'dot')); }
    if (this.hover) out.push(this.#sq(this.hover, 'hov')); if (this.cursor) out.push(this.#sq(this.cursor, 'cur'));
    for (const s of st.hint ?? []) out.push(this.#sq(s, 'hint'));
    for (const s of st.stars ?? []) out.push(this.#sq(s, 'star'));
    set(this.marks, ...out); this.badges?.remove(); this.badges = null;
    if (st.badge) { this.badges = this.#sq(st.badge.sq, `badge ${st.badge.cls}`, h('i', st.badge.sym)); this.field.append(this.badges); }
  }
  #drawCoords() {
    set(this.coords); if (this.opts.fixed || !settings.coords) return;
    for (let i = 0; i < 8; i++) { const f = this.side === 'w' ? FILES[i] : FILES[7 - i], r = this.side === 'w' ? 8 - i : i + 1;
      this.coords.append(h('span', { class: `cf ${i % 2 ? 'on-l' : 'on-d'}`, style: { left: `${i * 12.5}%` } }, f), h('span', { class: `cr ${i % 2 ? 'on-d' : 'on-l'}`, style: { top: `${i * 12.5}%` } }, r)); }
  }
  arrows(list) {
    this.arrowList = list; set(this.over);
    for (const { from, to, color = '#35d0ff' } of list) {
      const [a, b] = this.#xy(from), [c, d] = this.#xy(to), dx = c - a, dy = d - b, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, x1 = a + 0.5 + ux * 0.3, y1 = b + 0.5 + uy * 0.3, x2 = c + 0.5 - ux * 0.42, y2 = d + 0.5 - uy * 0.42;
      const g = document.createElementNS('http://www.w3.org/2000/svg', 'path'); const w = 0.085, hw = 0.21;
      g.setAttribute('d', `M${x1 - uy * w} ${y1 + ux * w}L${x2 - uy * w} ${y2 + ux * w}L${x2 - uy * hw} ${y2 + ux * hw}L${x2 + ux * 0.34} ${y2 + uy * 0.34}L${x2 + uy * hw} ${y2 - ux * hw}L${x2 + uy * w} ${y2 - ux * w}L${x1 + uy * w} ${y1 - ux * w}Z`); g.setAttribute('fill', color); g.setAttribute('opacity', '.82'); this.over.append(g);
    }
  }
  deselect() { this.sel = null; if (this.state) this.#drawMarks(); }
  #select(s) { this.sel = s; this.#drawMarks(); }
  #try(from, to) { if (!this.opts.targets(from).some((m) => m.to === to)) return false; this.sel = null; this.hover = null; this.#drawMarks(); this.opts.onMove(from, to); return true; }

  #dropListeners = null;
  #down(e) {
    if (e.button || !this.opts.targets || this.#dropListeners) return; const s = this.#at(e); if (!s) return; e.preventDefault(); this.el.focus({ preventScroll: true }); this.cursor = null;
    const was = this.sel; if (was && was !== s && this.#try(was, s)) return;
    const el = this.els.get(s); if (!el || !this.opts.targets(s).length) { this.deselect(); return; }
    this.#select(s); const x0 = e.clientX, y0 = e.clientY, id = e.pointerId; let drag = false;
    const move = (v) => { if (v.pointerId !== id) return; if (!drag && Math.hypot(v.clientX - x0, v.clientY - y0) > 5) { drag = true; el.classList.add('drag'); } if (!drag) return; const r = this.field.getBoundingClientRect(), k = r.width / 8; el.style.setProperty('--x', `${(v.clientX - r.left - k / 2) / k * 100}%`); el.style.setProperty('--y', `${(v.clientY - r.top - k * (v.pointerType === 'touch' ? 1 : 0.5)) / k * 100}%`); const o = this.#at(v); if (o !== this.hover) { this.hover = o; this.#drawMarks(); } };
    const up = (v) => { if (v.pointerId !== id) return; this.#dropListeners(); el.classList.remove('drag'); this.hover = null; if (!drag) { if (was === s) this.deselect(); return; } const o = v.type === 'pointerup' ? this.#at(v) : null; this.#place(el, s); if (!this.els.has(s)) return; if (!(o && o !== s && this.#try(s, o))) this.#drawMarks(); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    this.#dropListeners = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); this.#dropListeners = null; };
  }
  #key(e) {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] }[e.key]; if (!this.opts.targets) return;
    if (d && d[0] && !this.cursor) return; // links/rechts blättert durch die Partie, bis der Feldcursor aktiv ist
    if (d) { e.preventDefault(); e.stopPropagation(); const k = this.side === 'w' ? 1 : -1; let c = this.cursor ?? (this.side === 'w' ? 'e2' : 'e7'); if (this.cursor) c = FILES[Math.min(7, Math.max(0, FILES.indexOf(c[0]) + d[0] * k))] + Math.min(8, Math.max(1, +c[1] + d[1] * k)); this.cursor = c; const p = this.els.get(c)?.dataset.p; this.live.textContent = `${c} ${p ? `${t(NAMES[p[1]])} ${t(p[0] === 'w' ? 'Weiß' : 'Schwarz')}` : t('leer')}`; this.#drawMarks(); } else if ((e.key === 'Enter' || e.key === ' ') && this.cursor) { e.preventDefault(); if (this.sel && this.#try(this.sel, this.cursor)) return; if (this.opts.targets(this.cursor).length) this.#select(this.cursor); } else if (e.key === 'Escape') { this.cursor = null; this.deselect(); }
  }
  announce(txt) { this.live.textContent = txt; }
}

// Statisches Vorschaubrett
export function miniBoard(fen, { skin, pieces, last, side } = {}) { const b = new Board({ fixed: true, skin, pieces, side }); b.set({ fen, last }, { animate: false }); b.el.classList.add('mini'); return b; }
