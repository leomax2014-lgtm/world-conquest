// Analyse: Partie nachspielen, bewerten, Varianten ausprobieren
import { h, set, put, btn, card, icon, iconBtn, toast, errorToast, copy, empty, confirmBox, segmented } from '../kit.js';
import { t } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { topbar, gameRow, REASONS } from '../parts.js';
import { Board } from '../board.js';
import { moveList, figurine } from '../moves.js';
import { Chess, START_FEN, uciToMove, kingSquare, timeLabel } from '../../core/rules.js';
import { parseInput, toPGN, fromServer, resultTag } from '../../core/record.js';
import { games, getGame, saveGame, deleteGame } from '../../data/history.js';
import { deleteRemoteGame } from '../../online/sync.js';
import { engine } from '../../engine/engine.js';
import { analyseGame, CLASSES, evalText, winPct, toWhite } from '../../engine/analysis.js';
import { backend } from '../../online/backend.js';
import { moveSound } from '../../audio/sound.js';
import { askPromotion } from './game.js';
import { settings } from '../../data/settings.js';

const temp = new Map();
export function analyzeMenu(el) {
  const list = games(); const inp = h('textarea', { id: 'pgn-in', rows: 5, placeholder: t('PGN oder FEN einfügen'), spellcheck: 'false' });
  const load = () => { try { const r = parseInput(inp.value); temp.set(r.id, r); go(`analyse-${r.id}`); } catch { toast(t('Das ist kein gültiges PGN oder FEN.'), { kind: 'bad', ic: 'close' }); } };
  el.append(topbar(t('Partien analysieren')), h('div.columns', h('div', card(null, h('h2', t('Deine Partien')), list.length ? list.slice(0, 12).map(gameRow) : h('p.muted', t('Nach deiner ersten Partie erscheint sie hier.')), list.length > 12 && btn(t('Alle ansehen'), () => go('verlauf'), { kind: 'plain' }))), h('div', card(null, h('h2', t('Partie importieren')), inp, btn(t('Laden'), load, { kind: 'primary wide', ic: 'analyse' })), card(null, h('h2', t('Freies Brett')), h('p.muted', t('Stelle Züge frei und lass die Engine mitrechnen.')), btn(t('Leere Analyse öffnen'), () => { const now = Date.now(), r = { id: `import-${now}`, mode: 'import', white: { name: 'Weiß' }, black: { name: 'Schwarz' }, me: null, base: null, inc: 0, moves: [], times: [], result: null, startedAt: now, endedAt: now }; temp.set(r.id, r); go(`analyse-${r.id}`); }, { kind: 'wide', ic: 'board' })))));
}

export async function analyzeGame(el, id) {
  let rec = temp.get(id) ?? getGame(id);
  if (!rec && /^[0-9a-f-]{36}$/.test(id)) { await backend.ready; if (backend.signedIn) try { const g = await backend.rpc('get_game', { p_game: id }); if (g.status === 'active') { go(`live-${id}`, true); return null; } rec = fromServer(g, backend.user.id); } catch (e) { errorToast(e); } }
  if (!rec) { el.append(topbar(t('Analyse'), { fallback: 'analyse' }), empty('search', t('Partie nicht gefunden'), t('Sie wurde vielleicht auf einem anderen Gerät gespielt.'), btn(t('Zur Übersicht'), () => go('analyse', true), { kind: 'primary' }))); return null; }

  const g0 = new Chess(rec.startFen || START_FEN), fens = [g0.fen()], main = []; for (const u of rec.moves) { main.push(g0.move(uciToMove(u))); fens.push(g0.fen()); }
  let ply = 0, vari = [], side = rec.me ?? 'w', live = settings.liveEngine, dead = false, ctl = null, evalT, res = rec.analysis ?? null, liveInfo = null;
  const pos = () => new Chess(vari.length ? vari.at(-1).after : fens[ply]);
  const board = new Board({ side, targets: (sq) => { const g = pos(), p = g.get(sq); if (!p || p.color !== g.turn()) return []; const seen = new Set(); return g.moves({ square: sq, verbose: true }).filter((m) => !seen.has(m.to) && seen.add(m.to)).map((m) => ({ to: m.to, capture: !!m.captured })); }, onMove: async (from, to) => { const g = pos(), p = g.get(from); let promotion; if (p.type === 'p' && '18'.includes(to[1])) { promotion = await askPromotion(board.el, p.color); if (!promotion) return; } const m = g.move({ from, to, promotion }); moveSound(m); if (!vari.length && main[ply]?.lan === m.lan) ply++; else vari.push(m); draw(); } });
  const list = moveList((n) => { vari = []; ply = n; draw(); }), bar = h('div.evalbar', h('i'), h('span')), lines = h('div.lines'), note = h('div.note'), varEl = h('div.vari'), report = h('div.report'), graph = h('div.graph', { role: 'slider', tabindex: '0', 'aria-label': t('Bewertungsverlauf') });
  const nav = h('div.nav', iconBtn('first', t('Anfang'), () => jump(0)), iconBtn('back', t('Zurück'), prev), iconBtn('next', t('Vor'), next), iconBtn('last', t('Ende'), () => jump(main.length)), iconBtn('flip', t('Brett drehen'), () => { side = side === 'w' ? 'b' : 'w'; board.flip(side); }));
  const name = (c) => { const p = c === 'w' ? rec.white : rec.black; return h('span.an-name', h('i', { class: c }), h('b', t(p.name)), p.rating && h('small', p.rating)); };
  el.append(topbar(t('Analyse'), { fallback: 'analyse', sub: [rec.base !== undefined && rec.mode !== 'import' && timeLabel(rec.base, rec.inc), rec.result && `${resultTag(rec.result).replace('1/2-1/2', '½–½').replace('-', '–')} ${t(REASONS[rec.result.reason] ?? '')}`].filter(Boolean).join(' · '), right: h('span.row', iconBtn('copy', t('PGN kopieren'), () => copy(toPGN(rec), t('PGN kopiert'))), !temp.has(id) && getGame(id) && iconBtn('trash', t('Löschen'), async () => { if (!(await confirmBox(t('Partie löschen?'), t('Sie verschwindet aus deinem Verlauf.'), t('Löschen'), { danger: true }))) return; deleteGame(id); deleteRemoteGame(id)?.then?.(() => {}); go('verlauf', true); })) }),
    h('div.game.analysis', h('div.stage', h('div.an-names', name('w'), name('b')), h('div.board-row', bar, h('div.board-wrap', board.el)), nav), h('aside.panel', note, lines, varEl, list.el, graph, report)));

  function jump(n) { vari = []; ply = Math.max(0, Math.min(main.length, n)); draw(); }
  function prev() { if (vari.length) { vari.pop(); draw(); } else if (ply) jump(ply - 1); }
  function next() { if (!vari.length && ply < main.length) { ply++; moveSound(main[ply - 1]); draw(); } }
  function showEval(ev) { const p = ev ? winPct(ev) : 50; bar.firstChild.style.transform = `scaleY(${p / 100})`; bar.classList.toggle('flip', side === 'b'); bar.lastChild.textContent = ev ? evalText(ev) : ''; bar.lastChild.className = p >= 50 ? 'w' : 'b'; }
  const lineText = (fen, pv, n = 6) => { const g = new Chess(fen), out = []; for (const u of pv.slice(0, n)) { try { const no = g.moveNumber(), w = g.turn() === 'w'; const m = g.move(uciToMove(u)); out.push(`${w ? `${no}.` : out.length ? '' : `${no}…`}${figurine(m.san)}`); } catch { break; } } return out.join(' '); };

  function draw() {
    if (dead) return; const g = pos(), last = vari.at(-1) ?? main[ply - 1], inMain = !vari.length, mv = inMain && ply ? res?.moves[ply - 1] : null;
    board.set({ fen: g.fen(), last, check: g.inCheck() ? kingSquare(g, g.turn()) : null, mate: g.isCheckmate(), badge: mv && last ? { sq: last.to, cls: mv.cls, sym: CLASSES[mv.cls].sym } : null });
    list.update(main.map((m) => m.san), ply, res?.moves.map((m) => m.cls) ?? []); set(varEl); if (vari.length) varEl.append(h('b', t('Variante')), h('span', vari.map((m) => figurine(m.san)).join(' ')), h('button.link', { type: 'button', onclick: () => { vari = []; draw(); } }, t('Zur Partie')));
    set(note); board.arrows([]);
    if (mv) { note.append(h('span', { class: `cls ${mv.cls}` }, CLASSES[mv.cls].sym), h('div.grow', h('b', `${figurine(main[ply - 1].san)}: ${t(CLASSES[mv.cls].name)}`), mv.cls !== 'best' && mv.best && h('small', t('Besser war {m}', { m: lineText(fens[ply - 1], [mv.best], 1).replace(/^\d+(\.|…)/, '') }))), h('span.ev', evalText(res.evals[ply]))); if (mv.cls !== 'best' && mv.best) board.arrows([{ from: mv.best.slice(0, 2), to: mv.best.slice(2, 4), color: '#37d67a' }]); }
    showEval(inMain && res ? res.evals[ply] : null); drawGraph(); liveEval(g);
  }
  function liveEval(g) {
    clearTimeout(evalT); if (ctl) return; engine.cancel(); set(lines, h('div.lines-head', h('span', icon('cpu'), t('Engine')), segmented([[true, t('An')], [false, t('Aus')]], live, (v) => { live = v; settings.liveEngine = v; draw(); }, t('Engine')))); if (!live) return;
    const fen = g.fen(), turn = g.turn(), body = h('div'); lines.append(body); if (g.isGameOver()) { body.append(h('p.muted.small', g.isCheckmate() ? t('Schachmatt') : t('Remis'))); showEval(g.isCheckmate() ? { mate: turn === 'w' ? -0.5 : 0.5, over: turn === 'w' ? '0-1' : '1-0' } : { cp: 0 }); return; }
    body.append(h('p.muted.small', t('Rechnet …'))); const mine = (liveInfo = {});
    const show = (ls, nm) => { if (dead || liveInfo !== mine || !ls.length) return; set(body, ...ls.map((l) => { const w = toWhite(l, turn); return h('button.line', { type: 'button', onclick: () => { const m = new Chess(fen).move(uciToMove(l.pv[0])); if (!vari.length && main[ply]?.lan === m.lan) ply++; else vari.push(m); draw(); } }, h('b', evalText(w)), h('span', lineText(fen, l.pv))); }), h('small.muted', `${t('Tiefe {n}', { n: ls[0].depth })}${nm ? ` · ${nm}` : ''}`)); showEval(toWhite(ls[0], turn)); };
    evalT = setTimeout(async () => { const r = await engine.analyse({ fen, multipv: 2, depth: 18, movetime: 2500 }, (ls) => show(ls)).catch(() => null); if (r) show(r.lines, r.engine); }, 220);
  }
  function drawGraph() {
    graph.hidden = !res; if (!res) return; const w = graph.clientWidth || 320, H = 74, n = res.evals.length; const X = (i) => (n < 2 ? 0 : i / (n - 1) * w), Y = (i) => H - winPct(res.evals[i]) / 100 * H; const d = res.evals.map((_, i) => `${i ? 'L' : 'M'}${X(i).toFixed(1)} ${Y(i).toFixed(1)}`).join('');
    const tpl = document.createElement('template'); tpl.innerHTML = `<svg width="100%" height="${H}" viewBox="0 0 ${w} ${H}" preserveAspectRatio="none"><path d="${d}L${w} ${H}L0 ${H}Z" class="g-w"/><path d="M0 ${H / 2}H${w}" class="g-m"/>${res.moves.map((m, i) => (['blunder', 'mistake', 'inaccuracy'].includes(m.cls) ? `<circle cx="${X(i + 1)}" cy="${Y(i + 1)}" r="4" class="g-${m.cls}"/>` : '')).join('')}<path d="M${X(ply)} 0V${H}" class="g-c"/></svg>`; set(graph, tpl.content.firstChild); graph.setAttribute('aria-valuemin', 0); graph.setAttribute('aria-valuemax', main.length); graph.setAttribute('aria-valuenow', ply);
  }
  graph.addEventListener('pointerdown', (e) => { const f = (v) => { const r = graph.getBoundingClientRect(); jump(Math.round((v.clientX - r.left) / r.width * main.length)); }; f(e); const up = () => { removeEventListener('pointermove', f); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); }; addEventListener('pointermove', f); addEventListener('pointerup', up); addEventListener('pointercancel', up); });

  function drawReport() {
    set(report); if (!main.length) return;
    if (ctl) return;
    if (!res) { put(report, h('p.muted', t('Die Engine prüft jeden Zug, markiert Fehler und zeigt bessere Möglichkeiten.')), btn(t('Partie auswerten'), run, { kind: 'primary xl wide', ic: 'analyse' })); return; }
    const pct = (v) => (v === null ? '–' : `${v.toFixed(0)} %`);
    put(report, h('table.acc', h('tbody', h('tr', h('th', t('Genauigkeit')), h('td', h('b', pct(res.w.accuracy))), h('td', h('b', pct(res.b.accuracy)))), Object.entries(CLASSES).map(([k, c]) => h('tr', h('th', h('span', { class: `cls ${k}` }, c.sym), t(c.name)), h('td', res.w.counts[k]), h('td', res.b.counts[k])))), h('thead', h('tr', h('td'), h('td', t('Weiß')), h('td', t('Schwarz'))))),
      res.critical.length > 0 && h('div', h('h3', t('Kritische Stellungen')), h('div.crit', res.critical.map((c) => h('button', { type: 'button', onclick: () => jump(c.ply) }, h('span', { class: `cls ${c.cls}` }, CLASSES[c.cls].sym), `${Math.ceil(c.ply / 2)}${c.ply % 2 ? '.' : '…'} ${figurine(main[c.ply - 1].san)}`)))), h('p.muted.small', t('Ausgewertet mit {e}', { e: res.engine })), btn(t('Neu auswerten'), run, { kind: 'plain' }));
  }
  async function run() {
    clearTimeout(evalT); engine.cancel(); liveInfo = null; ctl = new AbortController(); const prog = h('i'), txt = h('p.muted', t('Auswertung läuft …')); set(lines); set(report, txt, h('div.bar', prog), btn(t('Abbrechen'), () => { ctl?.abort(); engine.cancel(); }, { kind: 'plain' }));
    let out = null; try { out = await analyseGame(rec, { signal: ctl.signal, onProgress: (p) => { prog.style.width = `${p * 100}%`; } }); } catch (e) { console.error(e); toast(t('Die Engine konnte die Partie nicht auswerten.'), { kind: 'bad', ic: 'close' }); }
    ctl = null; if (dead) return; if (out) { res = out; rec = { ...rec, analysis: out }; if (temp.has(id)) temp.set(id, rec); else if (getGame(id)) saveGame(rec); ply = out.critical[0]?.ply ?? main.length; } drawReport(); draw();
  }
  const key = (e) => { if (document.querySelector('.scrim') || e.target.closest?.('input,textarea') || board.cursor) return; const f = { ArrowLeft: prev, ArrowRight: next, Home: () => jump(0), End: () => jump(main.length) }[e.key]; if (f) { e.preventDefault(); f(); } }; addEventListener('keydown', key);
  document.documentElement.classList.add('in-game'); draw(); drawReport();
  return () => { dead = true; ctl?.abort(); engine.cancel(); clearTimeout(evalT); removeEventListener('keydown', key); board.destroy(); document.documentElement.classList.remove('in-game'); };
}
