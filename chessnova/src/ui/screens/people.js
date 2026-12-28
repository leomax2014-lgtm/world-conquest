// Profil, Statistik, Verlauf, Rangliste, Freunde
import { h, set, btn, card, icon, iconBtn, avatar, AVATARS, dialog, field, segmented, toast, errorToast, busy, spinner, empty, confirmBox, lineChart } from '../kit.js';
import { t, num, date, duration } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { topbar, gameRow, CAT_NAME } from '../parts.js';
import { games, summarize, localProfile, saveLocalProfile, computerRating, rankFor, mergeGames } from '../../data/history.js';
import { backend } from '../../online/backend.js';
import { fromServer, outcomeFor, recCategory } from '../../core/record.js';
import { CATEGORIES } from '../../core/rules.js';
import { boardOf } from '../../skins/boards.js';
import { PIECE_SETS, pieceUrl } from '../../skins/pieces.js';
import { settings } from '../../data/settings.js';
import { needOnline } from './online.js';
import { progress } from '../../data/training.js';

const stat = (v, l, cls = '') => h('div.stat', { class: cls }, h('b', v), h('span', l));
const ratio = (w, d, l) => { const n = w + d + l || 1; return h('div.ratio', { role: 'img', 'aria-label': `${w} / ${d} / ${l}` }, h('i.w', { style: { width: `${w / n * 100}%` } }), h('i.d', { style: { width: `${d / n * 100}%` } }), h('i.l', { style: { width: `${l / n * 100}%` } })); };
const pct = (v) => (v === null ? '–' : `${v} %`);
const RATED = CATEGORIES.filter((c) => c !== 'unlimited');
const skinCard = (b, p) => card(null, h('h2', t('Design')), h('div.kv', h('span', t('Brett')), h('b', boardOf(b).name)), h('div.kv', h('span', t('Figuren')), h('b', t((PIECE_SETS[p] ?? PIECE_SETS.classic).name))), h('div.pset-row.big', ['wk', 'wq', 'bn', 'bp'].map((x) => h('img', { src: pieceUrl(PIECE_SETS[p] ? p : 'classic', x[0], x[1]), alt: '' }))));

async function shrink(file) { const url = URL.createObjectURL(file); try { const i = new Image(); i.src = url; await i.decode(); const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const k = Math.max(S / i.width, S / i.height); c.getContext('2d').drawImage(i, (S - i.width * k) / 2, (S - i.height * k) / 2, i.width * k, i.height * k); return c.toDataURL('image/jpeg', 0.8); } finally { URL.revokeObjectURL(url); } }
export function editProfile(done) {
  const p = backend.profile, cur = p ? { name: p.username, avatar: p.avatar } : localProfile(); let av = cur.avatar; const pv = h('div.av-preview', avatar(av, 92)); const setA = (a) => { av = a; set(pv, avatar(a, 92)); };
  const name = h('input', { id: 'profile-name', value: cur.name, maxlength: '20', autocomplete: 'off' }), file = h('input.sr', { type: 'file', accept: 'image/*', id: 'avatar-file', onchange: async () => { if (!file.files[0]) return; try { setA(await shrink(file.files[0])); } catch { toast(t('Dieses Bild lässt sich nicht öffnen.'), { kind: 'bad', ic: 'close' }); } } });
  dialog(t('Profil bearbeiten'), (close) => [pv, field(t('Benutzername'), name, p && t('3 bis 20 Zeichen: Buchstaben, Ziffern und _')), h('div.av-grid', AVATARS.map((a) => h('button', { type: 'button', 'aria-label': t('Avatar'), onclick: () => setA(a) }, avatar(a, 48)))), file, btn(t('Eigenes Foto'), () => file.click(), { ic: 'camera', kind: 'wide' }), btn(t('Speichern'), (e) => busy(e.currentTarget, async () => { const n = name.value.trim(); if (!n) return; try { if (p) await backend.updateProfile({ p_username: n, p_avatar: av }); else saveLocalProfile({ name: n, avatar: av }); close(); done?.(); } catch (x) { errorToast(x); } }), { kind: 'primary xl wide' })]);
}

export async function profile(el) {
  await backend.ready;
  const draw = () => {
    const p = backend.profile, loc = localProfile(), list = games(), s = summarize(list), online = p?.ratings ?? [], sum = (k) => online.reduce((a, r) => a + r[k], 0); const off = summarize(list.filter((g) => g.mode === 'computer')), w = p ? sum('wins') + off.wins : s.wins, d = p ? sum('draws') + off.draws : s.draws, l = p ? sum('losses') + off.losses : s.losses, n = w + d + l; const top = online.filter((r) => r.rated_games).sort((a, b) => b.games - a.games)[0], rating = top?.rating ?? computerRating().rating, fav = s.favorite;
    set(el, topbar(t('Profil'), { right: iconBtn('settings', t('Einstellungen'), () => go('einstellungen')) }), h('div.columns', h('div',
      card({ class: 'prof-card' }, avatar(p?.avatar ?? loc.avatar, 96), h('h2', p?.username ?? loc.name), h('p.muted', p ? t('Dabei seit {d}', { d: date(Date.parse(p.created_at)) }) : t('Lokales Profil auf diesem Gerät')), h('div.row.center', btn(t('Bearbeiten'), () => editProfile(draw), { ic: 'user' }), !p && btn(t('Konto anlegen'), () => go(backend.configured ? 'konto' : 'server'), { kind: 'primary' }))),
      card(null, h('div.stats-row', stat(num(rating), top ? t(CAT_NAME[top.category]) : t('Übungsrating')), stat(t(rankFor(rating).name), t('Rang')), stat(num(n), t('Partien')), stat(pct(n ? Math.round((w + d / 2) / n * 100) : null), t('Siegquote'))), ratio(w, d, l), h('div.legend', h('span.w', `${num(w)} ${t('Siege')}`), h('span.d', `${num(d)} ${t('Remis')}`), h('span.l', `${num(l)} ${t('Niederlagen')}`)), h('div.kv', h('span', t('Lieblingsmodus')), h('b', fav ? t(CAT_NAME[fav]) : '–'))),
      p && card(null, h('h2', t('Ratings')), RATED.map((c) => { const r = online.find((x) => x.category === c); return h('div.kv', h('span', t(CAT_NAME[c])), h('b', r?.rated_games ? num(r.rating) : '–')); }))), h('div', skinCard(settings.board, settings.pieces), card(null, h('div.card-head', h('h2', t('Spielverlauf')), h('button.link', { type: 'button', onclick: () => go('verlauf') }, t('Alle ansehen'))), list.length ? list.slice(0, 5).map(gameRow) : h('p.muted', t('Noch keine Partien.'))))));
  };
  draw(); const off = backend.on('profile', draw); return off;
}

export async function player(el, id) {
  if (!(await needOnline(el, t('Spieler')))) return null; if (id === backend.user.id) { go('profil', true); return null; } el.append(topbar(t('Spieler'), { fallback: 'freunde' }), spinner());
  const load = async () => {
    let p, hist; try { [p, hist] = await Promise.all([backend.rpc('get_profile', { p_user: id }), backend.rpc('game_history', { p_user: id, p_limit: 15 })]); } catch (e) { set(el, topbar(t('Spieler'), { fallback: 'freunde' }), empty('user', t(e.message))); return; }
    const sum = (k) => p.ratings.reduce((a, r) => a + r[k], 0), n = sum('games'), f = p.friendship; const act = async (name, args, msg) => { try { await backend.rpc(name, args); if (msg) toast(msg, { ic: 'check' }); load(); } catch (e) { errorToast(e); } };
    const mine = backend.profile?.ratings ?? []; const cmp = RATED.map((c) => [c, p.ratings.find((r) => r.category === c && r.rated_games)?.rating, mine.find((r) => r.category === c && r.rated_games)?.rating]);
    set(el, topbar(p.username, { fallback: 'freunde' }), h('div.columns', h('div', card({ class: 'prof-card' }, avatar(p.avatar, 96, p.online), h('h2', p.username), h('p.muted', p.online ? t('Online') : t('Offline')), h('div.row.center', f?.status === 'accepted' && btn(t('Herausfordern'), () => go(`freund-${id}`), { kind: 'primary', ic: 'bolt' }), !f && btn(t('Freund hinzufügen'), () => act('send_friend_request', { p_user: id }, t('Anfrage gesendet')), { kind: 'primary', ic: 'plus' }), f?.status === 'pending' && (f.incoming ? btn(t('Anfrage annehmen'), () => act('respond_friend_request', { p_id: f.id, p_accept: true }), { kind: 'primary' }) : h('span.muted', t('Anfrage gesendet'))), f?.status === 'accepted' && btn(t('Entfernen'), async () => { if (await confirmBox(t('Freund entfernen?'), p.username, t('Entfernen'), { danger: true })) act('remove_friend', { p_user: id }); }))),
      card(null, h('div.stats-row', stat(num(n), t('Partien')), stat(num(sum('wins')), t('Siege')), stat(num(sum('losses')), t('Niederlagen')), stat(num(sum('draws')), t('Remis'))), n > 0 && ratio(sum('wins'), sum('draws'), sum('losses'))), card(null, h('h2', t('Rangvergleich')), h('div.cmp', h('span'), h('b', p.username), h('b', t('Du')), cmp.map(([c, a, b]) => [h('span', t(CAT_NAME[c])), h('span', { class: a > (b ?? 0) ? 'hi' : '' }, a ? num(a) : '–'), h('span', { class: b > (a ?? 0) ? 'hi' : '' }, b ? num(b) : '–')])))), h('div', skinCard(p.board_skin, p.piece_set), card(null, h('h2', t('Letzte Partien')), hist.length ? hist.map((g) => gameRow(fromServer(g, id))) : h('p.muted', t('Noch keine Partien.'))))));
  }; await load(); return null;
}

export function historyList(el) {
  let mode = 'all', out = 'all'; const box = h('div'); let shown = 30;
  const draw = () => { const list = games().filter((g) => (mode === 'all' || g.mode === mode) && (out === 'all' || outcomeFor(g) === out)); set(box, list.length ? card(null, list.slice(0, shown).map(gameRow), list.length > shown && btn(t('Mehr laden'), () => { shown += 30; draw(); }, { kind: 'plain wide' })) : empty('history', t('Keine Partien'), t('Passe die Filter an oder spiele eine neue Partie.'), btn(t('Spielen'), () => go('spielen'), { kind: 'primary', ic: 'play' }))); };
  el.append(topbar(t('Spielverlauf')), h('div.filters', segmented([['all', t('Alle')], ['online', t('Online')], ['computer', t('Computer')], ['local', t('Lokal')]], mode, (v) => { mode = v; shown = 30; draw(); }, t('Spielart')), segmented([['all', t('Alle')], ['win', t('Siege')], ['draw', t('Remis')], ['loss', t('Niederlagen')]], out, (v) => { out = v; shown = 30; draw(); }, t('Ergebnis'))), box); draw();
  let dead = false; if (backend.signedIn) backend.rpc('game_history', { p_limit: 100 }).then((l) => { if (mergeGames(l.map((g) => fromServer(g, backend.user.id))) && !dead) draw(); }).catch(() => {}); return () => { dead = true; };
}

export async function stats(el) {
  await backend.ready; let cat = 'all'; const box = h('div'); let my = 0;
  const draw = async () => {
    const token = ++my, all = games().filter((g) => g.me && (cat === 'all' || recCategory(g) === cat)), s = summarize(all), tr = progress(); const chart = h('div');
    set(box, h('div.columns', h('div', card(null, h('h2', t('Rating-Verlauf')), chart), card(null, h('h2', t('Bilanz')), h('div.stats-row', stat(num(s.games), t('Partien')), stat(pct(s.rate), t('Siegquote')), stat(num(s.streak), t('Siege in Folge')), stat(num(s.best), t('Längste Serie'))), ratio(s.wins, s.draws, s.losses), h('div.legend', h('span.w', `${s.wins} ${t('Siege')}`), h('span.d', `${s.draws} ${t('Remis')}`), h('span.l', `${s.losses} ${t('Niederlagen')}`)))),
      h('div', card(null, h('h2', t('Nach Farbe')), [['white', t('Als Weiß')], ['black', t('Als Schwarz')]].map(([k, l]) => { const v = s[k][1] ? Math.round(s[k][0] / s[k][1] * 100) : null; return h('div.meter', h('span', l), h('b', v === null ? '–' : t('{p} % gewonnen', { p: v })), h('div.bar', h('i', { style: { width: `${v ?? 0}%` } }))); })), card(null, h('h2', t('Nach Spielmodus')), CATEGORIES.map((c) => { const n = s.byCategory[c] ?? 0; return h('div.meter', h('span', t(CAT_NAME[c])), h('b', num(n)), h('div.bar', h('i', { style: { width: `${s.games ? n / s.games * 100 : 0}%` } }))); })), card(null, h('h2', t('Insgesamt')), h('div.kv', h('span', t('Gespielte Züge')), h('b', num(s.moves))), h('div.kv', h('span', t('Zeit am Brett')), h('b', duration(s.time))), h('div.kv', h('span', t('Aufgaben gelöst')), h('b', num(Object.keys(tr.solved).length)))))));
    const comp = computerRating(); let pts = null, title = t('Übungsrating gegen den Computer');
    if (backend.signedIn) { const c = cat === 'all' ? backend.profile?.ratings?.find((r) => r.rated_games)?.category : cat; if (c) { const { data } = await backend.client.from('rating_history').select('rating,at').eq('user_id', backend.user.id).eq('category', c).order('at', { ascending: false }).limit(200); if (token !== my) return; if (data?.length) { pts = [{ y: 1200, label: t('Start') }, ...data.reverse().map((x) => ({ y: x.rating, label: date(Date.parse(x.at)) }))]; title = t(CAT_NAME[c]); } } }
    pts ??= comp.history.length ? [{ y: 800, label: t('Start') }, ...comp.history.map((x) => ({ y: x.rating, label: date(x.at) }))] : []; set(chart, h('p.muted.small', title), lineChart(pts, { label: title }));
  };
  el.append(topbar(t('Statistiken'), { right: iconBtn('trophy', t('Rangliste'), () => go('rangliste')) }), h('div.filters', segmented([['all', t('Alle')], ...CATEGORIES.slice(0, 4).map((c) => [c, t(CAT_NAME[c])])], cat, (v) => { cat = v; draw(); }, t('Spielmodus'))), box); await draw(); const off = backend.on('profile', draw); return () => { my = -1; off(); };
}

export async function leaderboard(el, arg) {
  if (!(await needOnline(el, t('Rangliste')))) return null; let cat = RATED.includes(arg) ? arg : 'blitz', token = 0; const box = h('div');
  const draw = async () => {
    const k = ++token; set(box, spinner()); let r; try { r = await backend.rpc('leaderboard', { p_category: cat }); } catch (e) { if (k === token) set(box, empty('wifi', t(e.message), '', btn(t('Erneut versuchen'), draw, { kind: 'primary' }))); return; } if (k !== token) return;
    const me = backend.user.id; set(box, card({ class: 'my-rank' }, r.me ? [h('b.rank-num', `#${r.me.rank}`), h('div.grow', h('b', t('Dein Platz')), h('small', t('von {n} Spielern', { n: num(r.total) }))), h('b', num(r.me.rating))] : h('span.muted', t('Spiele eine gewertete {c}-Partie, um in die Liste zu kommen.', { c: t(CAT_NAME[cat]) }))), r.top.length ? card(null, h('ol.board-list', r.top.map((p) => h('li', h('button', { type: 'button', class: p.id === me ? 'me' : '', onclick: () => go(`spieler-${p.id}`) }, h('span', { class: `place p${p.rank}` }, p.rank), avatar(p.avatar, 40), h('span.grow', h('b', p.username), h('small', t('{g} Partien · {w} Siege', { g: num(p.games), w: num(p.wins) }))), h('b.rt', num(p.rating))))))) : empty('trophy', t('Noch keine gewerteten Partien'), t('Sei die erste Person auf dieser Liste.'), btn(t('Online spielen'), () => go('online'), { kind: 'primary' })));
  };
  el.append(topbar(t('Rangliste')), h('div.filters', segmented(RATED.map((c) => [c, t(CAT_NAME[c])]), cat, (v) => { cat = v; draw(); }, t('Spielmodus'))), box); await draw(); return () => { token = -1; };
}

export async function friends(el) {
  if (!(await needOnline(el, t('Freunde')))) return null; const list = h('div'), found = h('div'); let timer, dead = false, seq = 0;
  const act = async (name, args, msg) => { try { await backend.rpc(name, args); if (msg) toast(msg, { ic: 'check' }); await load(); } catch (e) { errorToast(e); } };
  const q = h('input', { id: 'friend-search', type: 'search', placeholder: t('Spieler suchen'), autocomplete: 'off', 'aria-label': t('Spieler suchen'), oninput: () => { clearTimeout(timer); timer = setTimeout(search, 300); } });
  const search = async () => { const v = q.value.trim(), k = ++seq; if (v.length < 2) { set(found); return; } let r; try { r = await backend.rpc('search_players', { p_query: v }); } catch (e) { errorToast(e); return; } if (k !== seq || dead) return; set(found, card(null, r.length ? r.map((p) => h('div.friend', h('button.who', { type: 'button', onclick: () => go(`spieler-${p.id}`) }, avatar(p.avatar, 42), h('span.grow', h('b', p.username), h('small', num(p.rating)))), p.friendship === 'accepted' ? h('small.muted', t('Befreundet')) : p.friendship === 'pending' ? h('small.muted', t('Angefragt')) : btn(t('Hinzufügen'), async () => { await act('send_friend_request', { p_user: p.id }, t('Anfrage gesendet')); search(); }, { kind: 'small primary' }))) : h('p.muted', t('Niemand gefunden. Der Name muss mit deiner Eingabe beginnen.')))); };
  const load = async () => {
    let r; try { r = await backend.rpc('friends_overview'); } catch (e) { if (!list.childElementCount) set(list, empty('wifi', t(e.message))); return; } if (dead) return; const inc = r.filter((f) => f.status === 'pending' && f.incoming), outg = r.filter((f) => f.status === 'pending' && !f.incoming), fr = r.filter((f) => f.status === 'accepted'); const who = (f, sub) => h('button.who', { type: 'button', onclick: () => go(`spieler-${f.id}`) }, avatar(f.avatar, 46, f.status === 'accepted' ? f.online : undefined), h('span.grow', h('b', f.username), h('small', sub)));
    set(list, ...[inc.length && card(null, h('h2', t('Anfragen')), inc.map((f) => h('div.friend', who(f, t('möchte mit dir befreundet sein')), btn(t('Ablehnen'), () => act('respond_friend_request', { p_id: f.friendship_id, p_accept: false }), { kind: 'small' }), btn(t('Annehmen'), () => act('respond_friend_request', { p_id: f.friendship_id, p_accept: true }), { kind: 'small primary' })))),
      fr.length ? card(null, h('h2', t('Freunde')), fr.map((f) => h('div.friend', who(f, f.game_id ? t('Spielt gerade') : f.online ? t('Online') : t('Offline')), f.game_id && btn(t('Zuschauen'), () => go(`live-${f.game_id}`), { kind: 'small', ic: 'eye' }), btn(t('Herausfordern'), () => go(`freund-${f.id}`), { kind: `small ${f.online ? 'primary' : ''}`, ic: 'bolt' })))) : !inc.length && empty('friends', t('Noch keine Freunde'), t('Suche oben nach einem Benutzernamen und schicke eine Anfrage.')), outg.length && card(null, h('h2', t('Gesendet')), outg.map((f) => h('div.friend', who(f, t('Wartet auf Antwort')), btn(t('Zurückziehen'), () => act('remove_friend', { p_user: f.id }), { kind: 'small' }))))].filter(Boolean));
  };
  el.append(topbar(t('Freunde')), h('div.search', icon('search'), q), found, list); list.append(spinner()); await load(); const iv = setInterval(load, 15000), off = backend.on('friends', load); return () => { dead = true; clearInterval(iv); clearTimeout(timer); off(); };
}
