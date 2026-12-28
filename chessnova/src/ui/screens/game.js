// Spielansicht für alle Partiearten.
import { h, set, btn, iconBtn, icon, avatar, dialog, confirmBox, toast, errorToast, copy, busy } from '../kit.js';
import { t } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { Board } from '../board.js';
import { moveList } from '../moves.js';
import { REASONS, CAT_NAME } from '../parts.js';
import { settings, motion } from '../../data/settings.js';
import { LocalSession } from '../../core/session.js';
import { OnlineSession } from '../../online/session.js';
import { backend } from '../../online/backend.js';
import { activeGame } from '../../data/history.js';
import { formatClock } from '../../core/clock.js';
import { Chess, other, kingSquare, capturedMaterial, category, timeLabel } from '../../core/rules.js';
import { toPGN } from '../../core/record.js';
import { moveSound, play, buzz } from '../../audio/sound.js';
import { pieceUrl } from '../../skins/pieces.js';
import { notifyUser } from '../notify.js';
import { skinChooser } from './skins.js';

let pending = null;
export function startLocal(session) { pending = session; go('partie'); }

export function localGame(el) {
  let s = pending; pending = null;
  if (!s) { const a = activeGame(); if (!a) { go('spielen', true); return null; } s = new LocalSession({ ...a, human: a.human }); }
  if (!s.plies) play('start');
  return mount(el, s);
}
export async function onlineGame(el, id) {
  if (!/^[0-9a-f-]{36}$/.test(id ?? '')) { go('online', true); return null; }
  await backend.ready; if (!backend.signedIn) { go('konto', true); return null; }
  el.append(h('div.spinner')); const s = new OnlineSession(id);
  try { await s.open(); } catch (e) { errorToast(e); s.dispose(); go('online', true); return null; }
  set(el); if (!s.plies && !s.result) play('start'); return mount(el, s);
}

export function askPromotion(boardEl, color) {
  return new Promise((res) => {
    const done = (v) => { ov.remove(); removeEventListener('keydown', key, true); res(v); }; const key = (e) => { const k = { q: 'q', d: 'q', r: 'r', t: 'r', b: 'b', l: 'b', n: 'n', s: 'n', Escape: null }[e.key]; if (k !== undefined) { e.preventDefault(); e.stopPropagation(); done(k); } };
    const names = { q: 'Dame', r: 'Turm', b: 'Läufer', n: 'Springer' };
    const ov = h('div.promo', { onclick: (e) => { if (e.target === ov) done(null); }, role: 'dialog', 'aria-label': t('Bauernumwandlung') }, h('div.promo-box', h('b', t('Umwandeln in')), h('div.promo-row', ['q', 'r', 'b', 'n'].map((p) => h('button', { type: 'button', onclick: () => done(p) }, h('img', { src: pieceUrl(settings.pieces, color, p), alt: '' }), h('span', t(names[p])))))));
    boardEl.append(ov); addEventListener('keydown', key, true); ov.querySelector('button').focus({ preventScroll: true });
  });
}
const moveTargets = (chess, sq) => { const seen = new Set(); return chess.moves({ square: sq, verbose: true }).filter((m) => !seen.has(m.to) && seen.add(m.to)).map((m) => ({ to: m.to, capture: !!m.captured })); };

function mount(el, s) {
  const online = s.mode === 'online', local = s.mode === 'local'; let viewPly = null, flipped = false, ended = false, endTimer, turnTimer, warned = { w: false, b: false }, dead = false, draw$ = null;
  const board = new Board({ side: s.bottom, targets: (sq) => { const c = s.turn; const p = s.chess.get(sq); if (viewPly !== null || !p || p.color !== c || !s.canMove(c)) return []; return moveTargets(s.chess, sq); }, onMove: tryMove });
  const list = moveList((n) => { viewPly = n >= s.plies ? null : n; draw(); });
  const bars = { w: bar('w'), b: bar('b') }, topSlot = h('div.slot'), botSlot = h('div.slot'), status = h('div.status', { 'aria-live': 'polite' }), controls = h('div.controls'), cover = h('div.cover', { hidden: true }), banner = h('div.banner', { hidden: true });
  const title = online ? `${t(s.row.rated ? 'Gewertet' : 'Ungewertet')} · ${t(CAT_NAME[s.row.category])} ${timeLabel(s.row.base_ms === null ? null : s.row.base_ms / 1000, s.row.inc_ms / 1000)}` : `${t(local ? 'Lokales Spiel' : 'Computer')} · ${t(CAT_NAME[category(s.cfg.base, s.cfg.inc)])} ${timeLabel(s.cfg.base, s.cfg.inc)}`;
  const link = h('span.link-state', { hidden: !online });
  el.append(h('header.game-top', iconBtn('back', t('Zurück'), leave), h('span.grow', title), link, iconBtn('dots', t('Menü'), menu)), h('div.game', h('div.stage', topSlot, h('div.board-wrap', board.el, cover), botSlot), h('aside.panel', status, banner, list.el, controls)));
  document.documentElement.classList.add('in-game');

  function bar(c) {
    const p = s.players[c], cap = h('div.cap'), clock = h('div.clock', { role: 'timer' }), dot = h('i.dot'), av = h('span.av-slot'); let key = null;
    const root = h('div.player', av, h('div.grow', h('div.pname', h('b', t(p.name)), p.rating && h('span', p.rating), dot), cap), clock);
    if (online && p.id) { root.classList.add('tap'); root.addEventListener('click', () => { if (s.result || s.watching) go(`spieler-${p.id}`); }); }
    return { root, clock, update() {
      const st = c === other(s.my ?? 'x') ? s.opponentOnline : null, k = `${p.avatar}${st}`; if (k !== key) { key = k; set(av, avatar(p.avatar, 42, online && st !== null ? st : undefined)); }
      root.classList.toggle('active', !s.result && s.turn === c && !s.paused); dot.className = s.thinking && s.turn === c ? 'dot think' : 'dot';
      const m = capturedMaterial(s.chess), lead = c === 'w' ? m.lead : -m.lead; set(cap, ...m.taken[c].map((x) => h('img', { src: pieceUrl(settings.pieces, other(c), x), alt: '' })), lead > 0 ? h('span', `+${lead}`) : '');
      this.tick();
    }, tick() {
      const ms = s.clock.remaining(c); clock.hidden = s.clock.unlimited; if (s.clock.unlimited) return; clock.textContent = formatClock(ms); const low = !s.result && ms < 10000 && ms > 0 && s.turn === c; clock.classList.toggle('low', ms < 20000 && !s.result);
      if (low && !warned[c] && settings.lowTime && (local || c === s.bottom)) { warned[c] = true; play('low'); } if (ms > 20000) warned[c] = false;
    } };
  }
  const side = () => (flipped ? other(baseSide()) : baseSide());
  function baseSide() { if (local && settings.flip === 'auto' && !s.result) return s.turn; return s.bottom; }

  function draw(opts = {}) {
    if (dead) return;
    const all = s.chess.history({ verbose: true }); let fen = s.chess.fen(), last = all.at(-1);
    if (viewPly !== null) { fen = viewPly ? all[viewPly - 1].after : all[0]?.before ?? fen; last = viewPly ? all[viewPly - 1] : null; }
    const g = viewPly === null ? s.chess : new Chess(fen); const check = g.inCheck() ? kingSquare(g, g.turn()) : null;
    if (board.lastFen !== fen || opts.force) { board.set({ fen, last, check, back: opts.back, mate: viewPly === null && s.result?.reason === 'checkmate' }); board.lastFen = fen; }
    const b = side(); if (b !== board.side) board.flip(b); board.tableMode(local && settings.flip === 'table');
    if (botSlot.firstChild !== bars[b].root) { set(topSlot, bars[other(b)].root); set(botSlot, bars[b].root); }
    topSlot.classList.toggle('upside', local && settings.flip === 'table');
    bars.w.update(); bars.b.update(); list.update(all.map((m) => m.san), viewPly ?? all.length);
    set(status, ...statusText()); drawControls(); drawBanner(); cover.hidden = !s.paused || !!s.result; if (s.paused && !cover.childElementCount) cover.append(icon('pause'), h('b', t('Pausiert')), btn(t('Weiterspielen'), () => s.setPaused(false), { kind: 'primary xl', ic: 'play' }));
    if (online) { link.className = `link-state ${s.link}`; set(link, icon('wifi'), t({ online: 'Verbunden', connecting: 'Verbinde …', offline: 'Keine Verbindung' }[s.link])); }
  }
  function statusText() {
    if (viewPly !== null) return [h('span', t('Rückblick: Zug {n}', { n: Math.ceil(viewPly / 2) })), h('button.link', { type: 'button', onclick: () => { viewPly = null; draw(); } }, t('Zur aktuellen Stellung'))];
    if (s.result) return [h('b', resultTitle(s)), h('span', t(REASONS[s.result.reason] ?? ''))];
    const chk = s.chess.inCheck() ? h('span.pill.bad', t('Schach!')) : null; let txt;
    if (online && s.row.ply < 2 && s.my && s.turn === s.my) txt = t('Du beginnst: ziehe innerhalb einer Minute'); else if (online || s.mode === 'computer') { const mine = s.turn === (online ? s.my : s.human); txt = s.watching ? t('{n} ist am Zug', { n: s.players[s.turn].name }) : mine ? t('Du bist am Zug') : s.thinking ? t('Computer denkt nach …') : t('{n} ist am Zug', { n: t(s.players[s.turn].name) }); } else txt = t('{n} ist am Zug', { n: t(s.players[s.turn].name) });
    return [h('span', txt), chk].filter(Boolean);
  }
  function drawBanner() {
    const offer = s.drawOffer; let kids = null;
    if (offer && !s.result) {
      if (local) kids = [h('span', t('{n} bietet Remis an', { n: s.players[offer].name })), yesNo()]; else if (s.mode === 'computer') kids = [h('span', t('Computer prüft dein Remisangebot …'))]; else if (s.my) kids = offer === s.my ? [h('span', t('Remis angeboten. Warte auf Antwort.'))] : [h('span', t('Dein Gegner bietet Remis an')), yesNo()];
    } else if (online && s.opponentOnline === false && !s.result && s.my && s.awaySince && Date.now() - s.awaySince > 6000) { const long = Date.now() - s.awaySince > 92000 && s.turn !== s.my; kids = [h('span', long ? t('Dein Gegner ist weg.') : t('Dein Gegner hat die Verbindung verloren und kann zurückkommen.')), long && btn(t('Sieg beanspruchen'), () => s.claim(), { kind: 'small primary' })]; }
    const k = kids ? kids.map((x) => x && x.textContent).join() : ''; if (banner.dataset.k !== k) { banner.dataset.k = k; set(banner, ...(kids ?? []).filter(Boolean)); banner.hidden = !kids; }
  }
  const yesNo = () => h('span.row', btn(t('Ablehnen'), () => s.respondDraw(false), { kind: 'small' }), btn(t('Annehmen'), () => s.respondDraw(true), { kind: 'small primary' }));
  function drawControls() {
    const c = (ic, l, fn, off) => h('button.ctl', { type: 'button', onclick: fn, disabled: off }, icon(ic), h('span', l)); const live = !s.result, k = `${live}${s.canUndo}${s.paused}${s.plies < 2}${!!s.drawOffer}${settings.lang}`; if (draw$ === k) return; draw$ = k;
    set(controls, ...(live ? [!online && c(s.paused ? 'play' : 'pause', s.paused ? t('Weiter') : t('Pause'), () => s.setPaused(!s.paused)), !online && c('undo', t('Zurück'), () => { viewPly = null; s.undo(); }, !s.canUndo), c('flip', t('Drehen'), () => { flipped = !flipped; draw(); }), !s.watching && c('half', t('Remis'), offer, s.paused || !!s.drawOffer || s.plies < 2), !s.watching && c('flag', s.plies < 2 ? t('Abbrechen') : t('Aufgeben'), resign)] : [c('flip', t('Drehen'), () => { flipped = !flipped; draw(); }), s.record && c('analyse', t('Analyse'), () => go(`analyse-${s.id}`)), !s.watching && c('restart', t('Revanche'), rematch)]).filter(Boolean));
  }
  async function offer() { if (online && !(await confirmBox(t('Remis anbieten?'), t('Dein Gegner kann annehmen oder ablehnen.'), t('Anbieten')))) return; s.offerDraw(); }
  async function resign() {
    if (s.plies < 2) { if (online) { await s.resign(); } else { s.resign(); go('spielen', true); } return; }
    const who = local ? s.turn : null; if (settings.confirmResign && !(await confirmBox(t('Partie aufgeben?'), local ? t('{n} gibt auf und verliert die Partie.', { n: s.players[who].name }) : t('Die Partie zählt dann als Niederlage.'), t('Aufgeben'), { danger: true }))) return; if (local) s.resign(who); else s.resign();
  }
  async function rematch(e) {
    if (!online) { startLocal(s.rematch(s.mode === 'computer')); return; }
    const b = e?.currentTarget; if (b) await busy(b, () => s.rematch()); else await s.rematch(); if (!s.row.rematch_id && s.row.rematch_offer === s.my) toast(t('Revanche angefragt. Sobald dein Gegner zustimmt, geht es los.'), { ic: 'restart' });
  }
  async function tryMove(from, to) {
    const c = s.turn, p = s.chess.get(from); let promotion;
    if (p?.type === 'p' && (to[1] === '8' || to[1] === '1')) { promotion = settings.autoQueen ? 'q' : await askPromotion(board.el, c); if (!promotion || dead || s.turn !== c) return; }
    if (!s.move({ from, to, promotion })) draw({ force: true });
  }
  function menu() {
    dialog(t('Partie'), (close) => h('div.menu', [[local ? 'flip' : null, t('Brett drehen: {m}', { m: t({ auto: 'Nach jedem Zug', table: 'Gegenüber', off: 'Nie' }[settings.flip]) }), () => { settings.flip = { auto: 'table', table: 'off', off: 'auto' }[settings.flip]; flipped = false; draw(); }], [!online && !s.result ? 'restart' : null, t('Partie neu starten'), async () => { if (await confirmBox(t('Neu starten?'), t('Die aktuelle Partie wird nicht gespeichert.'), t('Neu starten'), { danger: true })) startLocal(s.rematch()); }], ['copy', t('PGN kopieren'), () => copy(toPGN(s.record ?? pgnRec()))], ['copy', t('Stellung (FEN) kopieren'), () => copy(s.chess.fen())], ['sound', settings.sound ? t('Ton ausschalten') : t('Ton einschalten'), () => { settings.sound = !settings.sound; }], ['palette', t('Design wechseln'), () => dialog(t('Design wechseln'), () => skinChooser())]].filter((x) => x[0]).map(([ic, l, fn]) => h('button.menu-row', { type: 'button', onclick: () => { close(); fn(); } }, icon(ic), l))));
  }
  const pgnRec = () => ({ mode: s.mode, startedAt: s.startedAt ?? Date.now(), white: s.players.w, black: s.players.b, base: online ? (s.row.base_ms === null ? null : s.row.base_ms / 1000) : s.cfg.base, inc: online ? s.row.inc_ms / 1000 : s.cfg.inc, startFen: s.cfg?.startFen, moves: s.chess.history({ verbose: true }).map((m) => m.lan), result: s.result });
  async function leave() { if (online && s.my && !s.result && s.plies >= 2 && !(await confirmBox(t('Partie verlassen?'), t('Die Uhr läuft weiter. Du kannst über die Startseite zurückkehren.'), t('Verlassen')))) return; go('start'); }

  function onEnd() {
    if (ended) return; ended = true; viewPly = null; draw({ force: true }); const mate = s.result.reason === 'checkmate'; if (!mate) play('end'); buzz([30, 40, 60]);
    endTimer = setTimeout(() => { if (!dead) endDialog(); }, mate && motion() === 'full' ? 1700 : 550);
  }
  function endDialog() {
    const w = s.result.winner, mine = online ? s.my : s.human, o = !mine ? null : w === null ? 'draw' : w === mine ? 'win' : 'loss', d = online ? s.delta : s.record?.delta?.[mine], aborted = ['aborted', 'not_started'].includes(s.result.reason);
    dialog('', (close) => h('div', { class: `result ${o ?? 'win'}` }, h('div.result-art', h('img', { src: pieceUrl(settings.pieces, w ?? 'w', 'k'), alt: '' }), w === null && h('img', { src: pieceUrl(settings.pieces, 'b', 'k'), alt: '' })), h('h2', resultTitle(s)), h('p.muted', t(REASONS[s.result.reason] ?? '')),
      d !== undefined && d !== null && h('p.result-delta', h('b', { class: d >= 0 ? 'up' : 'down' }, `${d >= 0 ? '+' : '−'}${Math.abs(d)}`), ` ${t(online ? 'Ratingpunkte' : 'Übungsrating')}`), !aborted && h('p.muted.small', t('{n} Züge', { n: Math.ceil(s.plies / 2) })),
      !s.watching && btn(t('Revanche'), (e) => { if (!online) close(); rematch(e); }, { kind: 'primary xl wide', ic: 'restart' }), !aborted && s.record && btn(t('Partie analysieren'), () => { close(); go(`analyse-${s.id}`); }, { kind: 'wide', ic: 'analyse' }), h('div.row.center', btn(t('Brett ansehen'), () => close(), { kind: 'plain' }), btn(t('Startseite'), () => { close(); go('start'); }, { kind: 'plain' }))), { sheet: false });
  }
  const offs = [
    s.on('move', (m) => { viewPly = null; moveSound(m); board.announce(`${s.players[m.color].name}: ${m.san}`); const f = local && settings.flip === 'auto' && !s.result && motion() !== 'off'; if (f) { const keep = board.side; draw$ = null; const chk = s.chess.inCheck() ? kingSquare(s.chess, s.turn) : null; board.set({ fen: s.chess.fen(), last: m, check: chk }); board.lastFen = s.chess.fen(); board.side = keep; clearTimeout(turnTimer); turnTimer = setTimeout(() => draw(), 420); } else draw();
      if (document.hidden && (online ? m.color !== s.my : m.color !== s.human)) notifyUser(t('Du bist am Zug'), `${s.players[m.color].name}: ${m.san}`); }),
    s.on('undo', () => { viewPly = null; draw(); play('move'); }), s.on('reset', () => { viewPly = null; draw({ force: true }); }), s.on('change', () => draw()), s.on('tick', () => { bars.w.tick(); bars.b.tick(); if (online) drawBanner(); }), s.on('end', onEnd),
    s.on('draw-declined', () => toast(t('Remis abgelehnt'), { ic: 'half' })), s.on('draw-offered', () => play('notify')), s.on('error', errorToast),
    s.on('rematch', (id) => go(`live-${id}`)), s.on('rematch-offered', () => { play('notify'); toast(t('Dein Gegner möchte eine Revanche'), { ic: 'restart', ms: 15000, action: { label: t('Annehmen'), run: () => s.rematch() } }); }),
  ];
  const key = (e) => { if (document.querySelector('.scrim') || e.target.closest?.('input,textarea')) return; const n = s.plies; if (e.key === 'ArrowLeft' && !board.cursor) { viewPly = Math.max(0, (viewPly ?? n) - 1); draw(); } else if (e.key === 'ArrowRight' && !board.cursor && viewPly !== null) { viewPly = viewPly + 1 >= n ? null : viewPly + 1; draw(); } else if (e.key === 'f') { flipped = !flipped; draw(); } };
  addEventListener('keydown', key, true);
  draw(); if (s.result) ended = true;
  return () => { dead = true; clearTimeout(endTimer); clearTimeout(turnTimer); removeEventListener('keydown', key, true); offs.forEach((f) => f()); board.destroy(); s.dispose(); document.documentElement.classList.remove('in-game'); };
}
function resultTitle(s) {
  const { winner: w, reason } = s.result; if (['aborted', 'not_started'].includes(reason)) return t('Partie abgebrochen'); if (w === null) return t('Remis'); const mine = s.mode === 'online' ? s.my : s.human; if (mine) return w === mine ? t('Sieg') : t('Niederlage'); return t('{n} gewinnt', { n: s.players[w].name });
}
