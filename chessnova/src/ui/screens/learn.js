// Lernen: Lektionen und Aufgaben
import { h, set, btn, card, icon, iconBtn } from '../kit.js';
import { t, num } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { topbar } from '../parts.js';
import { Board } from '../board.js';
import { figurine } from '../moves.js';
import { Chess, uciToMove, kingSquare } from '../../core/rules.js';
import { THEMES, LESSONS, puzzles, progress, recordAttempt, markSolvedLater, lessonDone, nextPuzzle } from '../../data/training.js';
import { askPromotion } from './game.js';
import { moveSound, play, buzz } from '../../audio/sound.js';
import { pieceUrl } from '../../skins/pieces.js';
import { settings } from '../../data/settings.js';

export function learnMenu(el) {
  const p = progress(), acc = p.attempts ? Math.round(p.correct / p.attempts * 100) : null; const next = LESSONS.find((l) => !p.lessons[l.id]);
  const stat = (v, l) => h('div.stat', h('b', v), h('span', l));
  el.append(topbar(t('Schach lernen')), h('div.stats-row', stat(num(Object.keys(p.solved).length), t('Aufgaben gelöst')), stat(acc === null ? '–' : `${acc} %`, t('Beim ersten Versuch')), stat(num(p.streak), t('Aktuelle Serie')), stat(num(p.best), t('Beste Serie'))),
    h('button.resume', { type: 'button', onclick: () => go('training-mix') }, h('span.tile-ic', icon('target')), h('span.grow', h('b', t('Gemischtes Training')), h('small', t('Aufgaben passend zu deinem Fortschritt'))), icon('next')),
    h('h2.sec', t('Aufgaben')), h('div.theme-grid', Object.entries(THEMES).map(([id, th]) => { const all = puzzles.filter((x) => x.theme === id), n = all.filter((x) => p.solved[x.id]).length; return h('button.theme', { type: 'button', onclick: () => go(`training-${id}`) }, h('b', t(th.name)), h('small', `${n} / ${all.length}`), h('span.bar', h('i', { style: { width: `${n / Math.max(1, all.length) * 100}%` } }))); })),
    h('h2.sec', t('Grundlagen')), h('div.lesson-grid', LESSONS.map((l) => h('button.lesson', { type: 'button', class: `${p.lessons[l.id] ? 'done' : ''} ${l === next ? 'next' : ''}`, onclick: () => go(`lektion-${l.id}`) }, h('img', { src: pieceUrl(settings.pieces, 'w', l.piece), alt: '' }), h('b', t(l.name)), p.lessons[l.id] && icon('check')))));
}

function trainer(el, title, fallback) {
  const o = { info: h('div.train-info'), feedback: h('div.feedback', { 'aria-live': 'polite' }), actions: h('div.train-actions') };
  o.mount = (board) => el.append(topbar(title, { fallback }), h('div.game', h('div.stage', h('div.board-wrap', board.el)), h('aside.panel.train', o.info, o.feedback, o.actions)));
  o.say = (kind, head, text) => set(o.feedback, h('div', { class: `fb ${kind}` }, icon({ ok: 'check', bad: 'close', hint: 'bulb' }[kind]), h('div', h('b', head), text && h('span', text)))); return o;
}
const targetsOf = (g, sq) => { const seen = new Set(); return g.moves({ square: sq, verbose: true }).filter((m) => !seen.has(m.to) && seen.add(m.to)).map((m) => ({ to: m.to, capture: !!m.captured })); };

export function lesson(el, id) {
  const i = LESSONS.findIndex((l) => l.id === id), L = LESSONS[i]; if (!L) { go('lernen', true); return null; }
  let g = new Chess(L.fen, { skipValidation: true }), stars = new Set(L.stars ?? []), done = false, last = L.last, lock = false; const T = trainer(el, t(L.name), 'lernen');
  const board = new Board({ targets: (sq) => (done || lock || g.get(sq)?.color !== 'w' ? [] : targetsOf(g, sq)), onMove }); T.mount(board);
  const chk = () => { const k = g.findPiece({ type: 'k', color: g.turn() })[0]; return k && g.inCheck() ? k : null; };
  const draw = () => board.set({ fen: g.fen(), last, check: chk(), mate: !!L.ok && done && g.isCheckmate(), stars: [...stars] }); T.info.append(h('p', t(L.text)));
  const finish = () => { done = true; lessonDone(L.id); play('correct'); T.say('ok', t('Geschafft!'), L.done && t(L.done)); const n = LESSONS[i + 1]; set(T.actions, btn(n ? t('Weiter: {n}', { n: t(n.name) }) : t('Zu den Aufgaben'), () => go(n ? `lektion-${n.id}` : 'training-mate1', true), { kind: 'primary xl wide', ic: 'next' })); draw(); };
  const reset = () => { g = new Chess(L.fen, { skipValidation: true }); stars = new Set(L.stars ?? []); last = L.last; lock = false; done = false; set(T.feedback); draw(); };
  async function onMove(from, to) {
    const p = g.get(from); let promotion; if (p.type === 'p' && to[1] === '8') { promotion = await askPromotion(board.el, 'w'); if (!promotion) return; } const m = g.move({ from, to, promotion }); last = m; moveSound(m);
    if (L.stars) { stars.delete(to); const f = g.fen().split(' '); f[1] = 'w'; f[3] = '-'; g = new Chess(f.join(' '), { skipValidation: true }); if (!stars.size) return finish(); draw(); if (p.type === 'p' && !g.moves().length) { T.say('bad', t('Der Bauer steckt fest.'), t(L.hint)); } return; }
    if (L.ok.includes(m.lan)) return finish(); draw(); lock = true; play('wrong'); T.say('bad', t('Noch nicht ganz.'), g.isStalemate() ? t('Das ist Patt, also remis. Versuch es noch einmal.') : t('Versuch es noch einmal.')); setTimeout(() => { if (lock) { g.undo(); last = L.last; lock = false; draw(); } }, 900);
  }
  T.actions.append(btn(t('Von vorn'), reset, { ic: 'restart' })); draw(); return () => board.destroy();
}

export function training(el, theme) {
  if (theme !== 'mix' && !THEMES[theme]) { go('lernen', true); return null; }
  let P, g, step, failed, over, last, lock, dead = false, back, view; const timers = new Set(), later = (f, ms) => { const x = setTimeout(() => { timers.delete(x); if (!dead) f(); }, ms); timers.add(x); };
  const T = trainer(el, theme === 'mix' ? t('Gemischtes Training') : t(THEMES[theme].name), 'lernen'); const board = new Board({ targets: (sq) => (over || lock || g.get(sq)?.color !== g.turn() ? [] : targetsOf(g, sq)), onMove }); T.mount(board);
  const draw = (x = {}) => { board.set({ fen: g.fen(), last, back, check: g.inCheck() ? kingSquare(g, g.turn()) : null, mate: g.isCheckmate(), ...x }); back = null; };
  function load(p) {
    timers.forEach(clearTimeout); timers.clear(); P = p; g = new Chess(P.fen); step = 0; failed = false; over = false; lock = false; last = null; view = g.turn(); board.flip(view); board.arrows([]); draw(); const pr = progress();
    set(T.info, h('div.task', h('span', { class: `turn ${view}` }), h('div.grow', h('b', view === 'w' ? t('Weiß am Zug') : t('Schwarz am Zug')), h('span', t(THEMES[P.theme].ask)))), h('p.muted.small', `${t(THEMES[P.theme].name)} · ${t('Schwierigkeit {n}', { n: P.rating })}${pr.solved[P.id] ? ` · ${t('schon gelöst')}` : ''} · ${t('Serie {n}', { n: pr.streak })}`));
    set(T.feedback); set(T.actions, btn(t('Tipp'), hint, { ic: 'bulb' }), btn(t('Lösung zeigen'), solution, { ic: 'eye' }), iconBtn('next', t('Überspringen'), () => load(nextPuzzle(theme, P.id))));
  }
  const miss = () => { if (!failed) { failed = true; recordAttempt(P.id, false); } };
  function hint() { miss(); const m = P.moves[step]; draw({ hint: [m.slice(0, 2)] }); T.say('hint', t('Tipp'), t('Die markierte Figur muss ziehen.')); }
  function solution() { miss(); over = true; markSolvedLater(P.id); const run = () => { if (step >= P.moves.length) return end(false); const m = g.move(uciToMove(P.moves[step++])); last = m; moveSound(m); draw(); later(run, 850); }; set(T.actions); T.say('hint', t('So geht es:'), line()); run(); }
  const line = () => { const x = new Chess(P.fen); return P.moves.map((u) => figurine(x.move(uciToMove(u)).san)).join(' '); };
  function end(ok) { over = true; if (ok) { if (!failed) recordAttempt(P.id, true); else markSolvedLater(P.id); play('correct'); buzz(30); T.say('ok', failed ? t('Richtig, im zweiten Anlauf.') : t('Richtig!'), line()); } set(T.actions, btn(t('Nächste Aufgabe'), () => load(nextPuzzle(theme, P.id)), { kind: 'primary xl wide', ic: 'next' }), btn(t('Wiederholen'), () => load(P), { kind: 'plain', ic: 'restart' })); }
  async function onMove(from, to) {
    const p = g.get(from); let promotion; if (p.type === 'p' && '18'.includes(to[1])) { promotion = await askPromotion(board.el, p.color); if (!promotion) return; }
    const want = P.moves[step], m = g.move({ from, to, promotion }); last = m; moveSound(m);
    if (m.lan === want || g.isCheckmate()) { step++; draw(); if (step >= P.moves.length || g.isCheckmate()) return end(true); lock = true; T.say('ok', t('Gut, weiter so.'), t('Finde den nächsten Zug.')); later(() => { const r = g.move(uciToMove(P.moves[step++])); last = r; moveSound(r); lock = false; draw(); }, 550); return; }
    draw({ badge: { sq: to, cls: 'blunder', sym: '✕' } }); lock = true; miss(); play('wrong'); buzz([40, 40, 40]); T.say('bad', t('Falsch'), t('{m} ist nicht der gesuchte Zug. Versuch es noch einmal.', { m: figurine(m.san) })); later(() => { g.undo(); last = g.history({ verbose: true }).at(-1) ?? null; back = { from, to }; lock = false; draw(); }, 950);
  }
  load(nextPuzzle(theme)); return () => { dead = true; timers.forEach(clearTimeout); board.destroy(); };
}
