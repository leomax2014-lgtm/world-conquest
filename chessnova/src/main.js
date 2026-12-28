import { h, icon, toast } from './ui/kit.js';
import { t } from './i18n/i18n.js';
import { route, start, go, current } from './ui/router.js';
import { applySettings, onSettings } from './data/settings.js';
import { backend } from './online/backend.js';
import { initSync } from './online/sync.js';
import { unlockAudio, play } from './audio/sound.js';
import { notifyUser } from './ui/notify.js';
import home from './ui/screens/home.js';
import { playMenu, computerSetup, localSetup } from './ui/screens/play.js';
import { localGame, onlineGame } from './ui/screens/game.js';
import { matchmaking, friendSetup, joinRoom, room } from './ui/screens/online.js';
import { learnMenu, lesson, training } from './ui/screens/learn.js';
import { analyzeMenu, analyzeGame } from './ui/screens/analyze.js';
import { profile, player, historyList, stats, leaderboard, friends } from './ui/screens/people.js';
import skins from './ui/screens/skins.js';
import settingsScreen, { account, server, newPassword } from './ui/screens/account.js';

applySettings();
onSettings(applySettings);
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', applySettings);

route('start', home, { tab: 'start' });
route('spielen', playMenu, { tab: 'spielen' }); route('computer', computerSetup, { tab: 'spielen' }); route('lokal', localSetup, { tab: 'spielen' }); route('partie', localGame, { tab: 'spielen' });
route('online', matchmaking, { tab: 'spielen' }); route('live', onlineGame, { tab: 'spielen', arg: true }); route('freund', friendSetup, { tab: 'spielen', arg: true }); route('raum', room, { tab: 'spielen', arg: true }); route('join', joinRoom, { tab: 'spielen', arg: true });
route('lernen', learnMenu, { tab: 'lernen' }); route('lektion', lesson, { tab: 'lernen', arg: true }); route('training', training, { tab: 'lernen', arg: true });
route('analyse', (el, a) => (a ? analyzeGame(el, a) : analyzeMenu(el)), { tab: 'analyse', arg: true }); route('verlauf', historyList, { tab: 'analyse' });
route('profil', profile, { tab: 'profil' }); route('spieler', player, { tab: 'profil', arg: true }); route('statistik', stats, { tab: 'profil' }); route('rangliste', leaderboard, { tab: 'profil', arg: true }); route('freunde', friends, { tab: 'profil' });
route('designs', skins, { tab: 'profil' }); route('einstellungen', settingsScreen, { tab: 'profil' }); route('konto', account, { tab: 'profil' }); route('server', server, { tab: 'profil' });

const TABS = [['start', 'home', 'Start'], ['spielen', 'play', 'Spielen'], ['lernen', 'learn', 'Lernen'], ['analyse', 'analyse', 'Analyse'], ['profil', 'user', 'Profil']];
const MORE = [['freunde', 'friends', 'Freunde'], ['rangliste', 'trophy', 'Rangliste'], ['statistik', 'stats', 'Statistiken'], ['designs', 'palette', 'Brettdesigns'], ['einstellungen', 'settings', 'Einstellungen']];
const link = ([r, ic, l], cls) => h('a', { href: `#${r}`, class: cls, data: { r } }, icon(ic), h('span', t(l)));
const nav = h('nav.tabs', { 'aria-label': t('Navigation') }, h('span.nav-logo', { 'aria-hidden': 'true' }, 'ChessNova'), TABS.map((x) => link(x, 'tab')), h('span.nav-sep'), MORE.map((x) => link(x, 'tab more')));
const view = h('main', { id: 'view' }); document.getElementById('app').replaceChildren(h('div.sky', { 'aria-hidden': 'true' }), nav, view);
const mark = (r) => nav.querySelectorAll('a').forEach((a) => { const m = a.classList.contains('more'), on = a.dataset.r === r.name || (!m && a.dataset.r === r.tab && !(MORE.some((x) => x[0] === r.name) && matchMedia('(min-width:900px)').matches)); a.classList.toggle('on', on); if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });

backend.init(); initSync(); unlockAudio();
if (/(^|[#&])error(_code|_description)?=/.test(location.hash)) { const q = new URLSearchParams(location.hash.slice(1)); setTimeout(() => toast(q.get('error_description') ?? t('Der Link ist ungültig oder abgelaufen.'), { kind: 'bad', ic: 'close', ms: 8000 }), 400); history.replaceState(null, '', location.pathname); }

// Einladungen und Freundschaftsanfragen in Echtzeit (Anfragen warten, bis das Brett verlassen ist)
let sub = null, seen = new Set(), reqs = null, held = false; const quiet = () => ['live', 'partie'].includes(current().r.name);
async function checkInvites() {
  if (!backend.signedIn) return; let list; try { list = await backend.rpc('my_invites'); } catch { return; }
  for (const r of list) if (!seen.has(r.id)) { seen.add(r.id); play('notify'); const msg = t('{n} fordert dich heraus', { n: r.host_player.username }); notifyUser('ChessNova', msg); toast(msg, { ic: 'bolt', ms: 25000, action: [{ label: t('Ablehnen'), run: () => backend.rpc('leave_room', { p_room: r.id }).catch(() => {}) }, { label: t('Annehmen'), run: () => go(`join-${r.code}`) }] }); }
}
async function checkFriends() { backend.emit('friends'); if (!backend.signedIn) return; try { const l = await backend.rpc('friends_overview'), inc = l.filter((f) => f.status === 'pending' && f.incoming); known = reqs ?? new Set(inc.map((f) => f.friendship_id)); held = false; for (const f of inc) if (!known.has(f.friendship_id)) { if (quiet()) { held = true; continue; } known.add(f.friendship_id); toast(t('{n} möchte mit dir befreundet sein', { n: f.username }), { ic: 'friends', action: { label: t('Ansehen'), run: () => go('freunde') } }); } reqs = known; nav.querySelector('[data-r=freunde]')?.classList.toggle('badge', inc.length > 0); } catch { /* später erneut */ } }
function onAuth() {
  sub?.close(); sub = null; seen = new Set(); reqs = null; if (!backend.signedIn) return; const me = backend.user.id;
  sub = backend.subscribe(`user:${me}`, [{ table: 'rooms', filter: `invited=eq.${me}` }, { table: 'friendships', filter: `addressee=eq.${me}` }, { table: 'friendships', filter: `requester=eq.${me}` }], (_, table) => (table === 'rooms' ? checkInvites() : checkFriends())); sub.open(); checkInvites(); checkFriends();
}
start(view, (r) => { mark(r); if (held) setTimeout(checkFriends, 300); });
backend.on('auth', onAuth); backend.on('recovery', newPassword); backend.on('beat', checkInvites);

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
addEventListener('unhandledrejection', (e) => { if (e.reason?.code) { e.preventDefault(); toast(t(e.reason.message), { kind: 'bad', ic: 'close' }); } });
