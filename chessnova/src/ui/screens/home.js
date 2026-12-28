import { h, set, icon, btn, card } from '../kit.js';
import { t, num } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { tile, gameRow, CAT_NAME } from '../parts.js';
import { games, activeGame, computerRating, rankFor, summarize, localProfile } from '../../data/history.js';
import { read } from '../../data/store.js';
import { backend } from '../../online/backend.js';
import { pieceUrl } from '../../skins/pieces.js';
import { settings } from '../../data/settings.js';
import { timeLabel } from '../../core/rules.js';

export function hero() {
  const p = (c, k, cls) => h('img', { class: cls, src: pieceUrl(settings.pieces, c, k), alt: '', draggable: false });
  return h('div.hero-art', { 'aria-hidden': 'true' }, h('div.hero-floor', h('div.hero-grid')), h('div.hero-glow'), p('b', 'r', 'hp hp1'), p('b', 'n', 'hp hp2'), p('w', 'k', 'hp hp3'), p('w', 'q', 'hp hp4'), p('b', 'b', 'hp hp5'));
}
export default function home(el) {
  const draw = () => {
    const act = activeGame(), all = games(), last = all[0], prof = backend.profile, comp = computerRating();
    const best = prof?.ratings?.filter((r) => r.rated_games > 0).sort((a, b) => b.games - a.games)[0];
    const rating = best ? best.rating : comp.rating, rank = rankFor(rating), n = prof ? Math.max(summarize(all).games, prof.ratings.reduce((a, r) => a + r.games, 0)) : all.length, solved = Object.keys(read('training', {}).solved ?? {}).length;
    set(el, 
      h('section.hero', hero(), h('div.hero-copy', h('p.wordmark', 'ChessNova'), h('h1', t('Dein nächster Zug.')), h('div.hero-cta', btn(t('Online spielen'), () => go('online'), { kind: 'primary xl', ic: 'bolt' }), btn(t('Gegen Computer'), () => go('computer'), { kind: 'glass xl', ic: 'cpu' })))),
      act && h('button.resume', { type: 'button', onclick: () => go('partie') }, h('span.tile-ic', icon('play')), h('span.grow', h('b', t('Partie fortsetzen')), h('small', `${t(act.players.w.name)} – ${t(act.players.b.name)} · ${timeLabel(act.base, act.inc)}`)), icon('next')),
      h('div.play-grid', tile('globe', t('Online spielen'), t('Gegner in deiner Stärke finden'), () => go('online'), 'big a1'), tile('friends', t('Freund herausfordern'), t('Per Link oder Raumcode'), () => go('freund'), 'big a2'), tile('phone', t('Lokales Spiel'), t('Zu zweit an einem Gerät'), () => go('lokal'), 'big a3'), tile('cpu', t('Gegen Computer spielen'), t('Sieben Stufen'), () => go('computer'), 'big a4')),
      h('div.home-cards',
        card({ class: 'rank-card' }, h('div.rank-top', h('img.rank-pc', { src: pieceUrl(settings.pieces, 'w', rank.piece), alt: '' }), h('div.grow', h('small', best ? t(CAT_NAME[best.category]) : t('Übungsrating gegen den Computer')), h('b.rank-num', num(rating)), h('span', t('Rang {r}', { r: t(rank.name) }))), h('button.link', { type: 'button', onclick: () => go('statistik') }, t('Statistik'))), h('div.bar', h('i', { style: { width: `${Math.round(rank.progress * 100)}%` } })), h('div.kv', h('span', t('Gespielte Partien')), h('b', num(n))), h('div.kv', h('span', rank.next ? t('Bis {r}', { r: t(rank.next) }) : t('Höchster Rang erreicht')), h('b', rank.next ? t('{n} Punkte', { n: Math.max(0, rank.to - rating) }) : '★'))),
        card({ class: 'last-card' }, h('div.card-head', h('h2', t('Letzte Partie')), all.length > 0 && h('button.link', { type: 'button', onclick: () => go('verlauf') }, t('Alle ansehen'))), last ? all.slice(0, 2).map(gameRow) : h('p.muted', t('Noch keine Partie gespielt. Starte oben deine erste.')))),
      h('div.tiles', tile('learn', t('Schach lernen'), t('Lektionen und Aufgaben, {n} gelöst', { n: solved }), () => go('lernen')), tile('analyse', t('Partien analysieren'), t('Fehler finden, bessere Züge sehen'), () => go('analyse')), tile('palette', t('Brettdesigns'), t('Vier Bretter, fünf Figurensets'), () => go('designs')), tile('stats', t('Statistiken'), t('Siegquote und Verlauf'), () => go('statistik')), tile('trophy', t('Rangliste'), t('Die Besten je Spielmodus'), () => go('rangliste')), tile('friends', t('Freunde'), t('Suchen, herausfordern, zuschauen'), () => go('freunde')), tile('user', t('Profil'), prof?.username ?? localProfile().name, () => go('profil')), tile('settings', t('Einstellungen'), t('Ton, Animationen, Sprache'), () => go('einstellungen'))));
  };
  draw(); const offs = [backend.on('profile', draw), backend.on('auth', draw)]; return () => offs.forEach((f) => f());
}
