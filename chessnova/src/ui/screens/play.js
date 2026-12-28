import { h, set, btn, card, segmented, confirmBox, field } from '../kit.js';
import { t } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { topbar, tile, timePicker, sidePicker } from '../parts.js';
import { settings } from '../../data/settings.js';
import { LEVELS } from '../../engine/engine.js';
import { LocalSession, computerPlayer } from '../../core/session.js';
import { activeGame, setActiveGame, localProfile } from '../../data/history.js';
import { read, write } from '../../data/store.js';
import { backend } from '../../online/backend.js';
import { startLocal } from './game.js';

async function confirmReplace() {
  if (!activeGame()) return true;
  const ok = await confirmBox(t('Laufende Partie verwerfen?'), t('Es gibt noch eine angefangene Partie. Ein neues Spiel ersetzt sie.'), t('Neues Spiel'), { danger: true }); if (ok) setActiveGame(null); return ok;
}
export const meLocal = () => { const p = backend.profile; if (p) return { name: p.username, avatar: p.avatar }; const l = localProfile(); return { name: l.name, avatar: l.avatar }; };

export function playMenu(el) {
  el.append(topbar(t('Spielen')), h('div.play-grid.tall', tile('globe', t('Online spielen'), t('Gegner in deiner Stärke finden'), () => go('online'), 'big a1'), tile('friends', t('Freund herausfordern'), t('Per Link oder Raumcode'), () => go('freund'), 'big a2'), tile('phone', t('Lokales Spiel'), t('Zu zweit an einem Gerät'), () => go('lokal'), 'big a3'), tile('cpu', t('Gegen Computer spielen'), t('Sieben Stufen'), () => go('computer'), 'big a4')));
}
export function computerSetup(el) {
  let time = settings.lastTime, level = settings.level, side = settings.side; const info = h('div.level-info');
  const show = () => { const l = LEVELS[level - 1]; set(info, h('b', t(l.name)), h('span', t('Spielstärke etwa {n}', { n: l.rating }))); };
  const range = h('input', { type: 'range', min: '1', max: '7', step: '1', value: String(level), 'aria-label': t('Schwierigkeit'), oninput: () => { level = +range.value; settings.level = level; show(); } }); show();
  el.append(topbar(t('Gegen Computer spielen')), h('div.setup', card(null, h('h2', t('Schwierigkeit')), info, range, h('div.ticks', LEVELS.map((l) => h('span', l.id)))), card(null, h('h2', t('Deine Farbe')), sidePicker(side, (v) => { side = v; settings.side = v; })), card(null, h('h2', t('Zeitkontrolle')), timePicker(time, (v) => { time = v; })),
    h('div.sticky-cta', btn(t('Partie starten'), async () => { if (!(await confirmReplace())) return; const human = side === 'r' ? (Math.random() < 0.5 ? 'w' : 'b') : side, me = meLocal(), cpu = computerPlayer(level); startLocal(new LocalSession({ mode: 'computer', ...time, level, human, players: human === 'w' ? { w: me, b: cpu } : { w: cpu, b: me } })); }, { kind: 'primary xl wide', ic: 'play' }))));
}
export function localSetup(el) {
  let time = settings.lastTime; const names = { w: '', b: '', ...read('localNames', {}) };
  const inp = (c, ph) => h('input', { id: `name-${c}`, maxlength: '20', value: names[c], placeholder: ph, autocomplete: 'off', oninput: (e) => { names[c] = e.target.value; write('localNames', names); } });
  el.append(topbar(t('Lokales Spiel'), { sub: t('Zwei Spieler, ein Gerät, kein Internet nötig') }), h('div.setup', card(null, h('h2', t('Spieler')), h('div.two', field(t('Spieler 1 (Weiß)'), inp('w', t('Spieler 1'))), field(t('Spieler 2 (Schwarz)'), inp('b', t('Spieler 2')))), btn(t('Farben tauschen'), () => { [names.w, names.b] = [names.b, names.w]; write('localNames', names); el.querySelector('#name-w').value = names.w; el.querySelector('#name-b').value = names.b; }, { ic: 'flip' })),
    card(null, h('h2', t('Brett drehen')), segmented([['auto', t('Nach jedem Zug')], ['table', t('Gegenüber')], ['off', t('Nie')]], settings.flip, (v) => { settings.flip = v; }, t('Brett drehen')), h('p.muted.small', t('„Gegenüber“ stellt die schwarzen Figuren auf den Kopf, wenn ihr euch am Tisch gegenübersitzt.'))), card(null, h('h2', t('Zeitkontrolle')), timePicker(time, (v) => { time = v; })),
    h('div.sticky-cta', btn(t('Partie starten'), async () => { if (!(await confirmReplace())) return; startLocal(new LocalSession({ mode: 'local', ...time, players: { w: { name: names.w.trim() || t('Spieler 1'), avatar: 'k:4' }, b: { name: names.b.trim() || t('Spieler 2'), avatar: 'k:0' } } })); }, { kind: 'primary xl wide', ic: 'play' }))));
}
