// Matchmaking, private Räume, Einladungen
import { h, set, btn, card, segmented, icon, avatar, spinner, errorToast, busy, copy, toast, empty, field } from '../kit.js';
import { t, num } from '../../i18n/i18n.js';
import { go } from '../router.js';
import { topbar, timePicker, sidePicker, CAT_NAME } from '../parts.js';
import { settings } from '../../data/settings.js';
import { backend } from '../../online/backend.js';
import { category, timeLabel } from '../../core/rules.js';
import { read, write } from '../../data/store.js';

// Gemeinsamer Riegel: ohne Server oder Anmeldung wird klar gesagt, was fehlt
export async function needOnline(el, title, { account = true } = {}) {
  await backend.ready;
  if (!backend.configured) { el.append(topbar(title), empty('server', t('Online-Server noch nicht eingerichtet'), t('Für Online-Partien, Freunde und Ranglisten braucht ChessNova ein kostenloses Supabase-Projekt. Alles andere funktioniert ohne.'), btn(t('Server verbinden'), () => go('server'), { kind: 'primary', ic: 'server' }))); return false; }
  if (account && !backend.signedIn) { el.append(topbar(title), empty('user', t('Melde dich an'), t('Mit einem Konto spielst du gewertete Partien, findest Freunde und behältst deinen Verlauf auf allen Geräten.'), btn(t('Anmelden oder registrieren'), () => go('konto'), { kind: 'primary', ic: 'user' }))); return false; }
  return true;
}
const ms = (v) => ({ p_base: v.base === null ? null : Math.round(v.base * 1000), p_inc: v.inc * 1000 });

export async function matchmaking(el) {
  if (!(await needOnline(el, t('Online spielen')))) return null;
  let time = settings.lastTime.base === null ? { base: 600, inc: 0 } : settings.lastTime, rated = read('rated', true), timer, tick, searching = false, stopped = false; const box = h('div.setup');
  const setup = () => {
    searching = false; clearTimeout(timer); clearInterval(tick); const cat = () => category(time.base, time.inc); const r = h('p.muted'); const show = () => { r.textContent = time.base === null ? t('Ohne Zeitlimit wird nicht gewertet.') : t('Dein {c}-Rating: {n}', { c: t(CAT_NAME[cat()]), n: num(backend.ratingFor(cat())) }); }; show();
    const resume = h('div'); backend.rpc('heartbeat').then((b) => { if (b.active_game && !stopped) set(resume, h('button.resume', { type: 'button', onclick: () => go(`live-${b.active_game}`) }, h('span.tile-ic', icon('play')), h('span.grow', h('b', t('Laufende Online-Partie')), h('small', t('Zurück ans Brett'))), icon('next'))); }).catch(() => {});
    set(box, resume, card(null, h('h2', t('Zeitkontrolle')), timePicker(time, (v) => { time = v; show(); }), r), card(null, h('h2', t('Wertung')), segmented([[true, t('Gewertet')], [false, t('Ungewertet')]], rated, (v) => { rated = v; write('rated', v); }, t('Wertung'))), h('div.sticky-cta', btn(t('Gegner suchen'), search, { kind: 'primary xl wide', ic: 'bolt' }), btn(t('Freund per Link einladen'), () => go('freund'), { kind: 'wide', ic: 'share' })));
  };
  const search = () => {
    searching = true; const t0 = Date.now(), clock = h('b.big-time', '0:00'), info = h('p.muted', t('Suche läuft …')); tick = setInterval(() => { const s = Math.floor((Date.now() - t0) / 1000); clock.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }, 500);
    set(box, card({ class: 'searching' }, h('div.radar', avatar(backend.profile?.avatar, 72)), h('h2', t('Suche Gegner')), clock, h('p', `${t(CAT_NAME[category(time.base, time.inc)])} ${timeLabel(time.base, time.inc)} · ${rated && time.base !== null ? t('Gewertet') : t('Ungewertet')}`), info, btn(t('Suche abbrechen'), cancel, { kind: 'wide' }), btn(t('Solange gegen den Computer spielen'), () => go('computer'), { kind: 'plain' })));
    const poll = async () => {
      if (!searching || stopped) return;
      try { const r = await backend.rpc('find_match', { ...ms(time), p_rated: rated }); if (stopped) return; if (r.game_id) { searching = false; go(`live-${r.game_id}`, true); return; } if (searching) info.textContent = r.waiting > 1 ? t('{n} Spieler suchen gerade', { n: r.waiting }) : t('Im Moment sucht niemand sonst. Wir warten mit dir.'); } catch (e) { if (e.code !== 'network') { errorToast(e); setup(); return; } info.textContent = t('Keine Verbindung. Neuer Versuch …'); }
      if (searching) timer = setTimeout(poll, 2000);
    }; poll();
  };
  const cancel = async () => { searching = false; clearTimeout(timer); clearInterval(tick); const r = await backend.rpc('cancel_match').catch(() => null); if (stopped) return; if (r?.game_id) go(`live-${r.game_id}`, true); else setup(); };
  el.append(topbar(t('Online spielen')), box); setup();
  return () => { stopped = true; clearTimeout(timer); clearInterval(tick); if (searching) backend.rpc('cancel_match').catch(() => {}); };
}

export async function friendSetup(el, invite) {
  if (!(await needOnline(el, t('Freund herausfordern')))) return null;
  let time = settings.lastTime, rated = false, side = 'r'; const friend = h('div'), friends = invite ? await backend.rpc('friends_overview').catch(() => []) : [], f = friends.find((x) => x.id === invite);
  if (f) friend.append(h('div.vs', avatar(f.avatar, 48, f.online), h('div.grow', h('b', f.username), h('small', f.online ? t('Online') : t('Gerade nicht online')))));
  const code = h('input.code-in', { id: 'room-code', maxlength: '6', placeholder: 'ABC234', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-label': t('Raumcode'), oninput: () => { code.value = code.value.toUpperCase().replace(/[^A-Z0-9]/g, ''); } });
  const join = (e) => { e.preventDefault(); if (code.value.length !== 6) { toast(t('Ein Raumcode hat 6 Zeichen.')); return; } go(`join-${code.value}`); };
  el.append(topbar(t('Freund herausfordern')), h('div.setup', !f && card(null, h('h2', t('Raum beitreten')), h('form.code-form', { onsubmit: join }, code, h('button.btn.primary', { type: 'submit' }, t('Beitreten')))), card(null, h('h2', f ? t('Einladung an {n}', { n: f.username }) : t('Raum erstellen')), friend, h('h3', t('Zeitkontrolle')), timePicker(time, (v) => { time = v; }), h('h3', t('Deine Farbe')), sidePicker(side, (v) => { side = v; }), h('h3', t('Wertung')), segmented([[false, t('Freundschaftsspiel')], [true, t('Gewertet')]], rated, (v) => { rated = v; }, t('Wertung'))),
    h('div.sticky-cta', btn(f ? t('Einladung senden') : t('Raum erstellen'), (e) => busy(e.currentTarget, async () => { try { const r = await backend.rpc('create_room', { ...ms(time), p_rated: rated, p_color: side, p_invite: f?.id ?? null }); go(`raum-${r.id}`); } catch (x) { errorToast(x); } }), { kind: 'primary xl wide', ic: 'plus' }))));
  return null;
}

export async function joinRoom(el, code) {
  if (!backend.signedIn) write('joinAfterLogin', { code, at: Date.now() });
  if (!(await needOnline(el, t('Einladung annehmen')))) return null;
  remove(); el.append(topbar(t('Einladung annehmen')), spinner());
  try { const r = await backend.rpc('join_room', { p_code: code ?? '' }); go(r.game_id ? `live-${r.game_id}` : `raum-${r.id}`, true); } catch (e) { set(el, topbar(t('Einladung annehmen')), empty('close', t(e.message), t('Bitte deinen Freund um einen neuen Link oder Code.'), btn(t('Code eingeben'), () => go('freund'), { kind: 'primary' }))); }
  return null;
}
const remove = () => write('joinAfterLogin', null);
export function resumeJoin() { const j = read('joinAfterLogin', null); if (j && Date.now() - j.at < 36e5) { remove(); go(`join-${j.code}`); return true; } return false; }

export async function room(el, id) {
  if (!(await needOnline(el, t('Spielraum')))) return null;
  let r, left = false, poll, link = 'connecting'; const box = h('div.setup.room'); el.append(topbar(t('Spielraum'), { fallback: 'freund' }), box); box.append(spinner());
  const load = async () => { try { apply(await backend.rpc('get_room', { p_room: id })); } catch (e) { if (e.code === 'network') return; if (!r) { set(box, empty('close', t(e.message), '', btn(t('Neuer Raum'), () => go('freund', true), { kind: 'primary' }))); left = true; } } };
  const url = () => `${location.origin}${location.pathname}#join-${r.code}`;
  const apply = (x) => { if (left) return; r = x; if (r.game_id) { left = true; go(`live-${r.game_id}`, true); return; } if (r.status !== 'open') { left = true; set(box, empty('close', r.status === 'declined' ? t('Einladung abgelehnt') : t('Der Raum wurde geschlossen'), '', btn(t('Neuer Raum'), () => go('freund', true), { kind: 'primary' }))); return; } draw(); };
  const draw = () => {
    const host = r.host === backend.user.id, mine = host ? r.host_ready : r.guest_ready; const seat = (p, ready, here) => h('div.seat', { class: ready ? 'ready' : '' }, avatar(p?.avatar ?? 'p:4', 68), h('b', p?.username ?? t('Wartet …')), h('small', p && here ? `${p.rating} · ${ready ? t('Bereit') : t('Noch nicht bereit')}` : p ? t('Eingeladen') : t('Freier Platz')));
    const share = async () => { const d = { title: 'ChessNova', text: t('Spiel mit mir Schach auf ChessNova. Raumcode: {c}', { c: r.code }), url: url() }; if (navigator.share) { try { await navigator.share(d); return; } catch (e) { if (e.name === 'AbortError') return; } } copy(url(), t('Link kopiert')); };
    set(box, card(null, h('div.seats', seat(r.host_player, r.host_ready, true), h('span.vs-txt', `${timeLabel(r.base_ms === null ? null : r.base_ms / 1000, r.inc_ms / 1000)}`), seat(r.guest_player, r.guest_ready, !!r.guest)), h('p.muted.center', `${t(CAT_NAME[category(r.base_ms === null ? null : r.base_ms / 1000, r.inc_ms / 1000)])} · ${r.rated ? t('Gewertet') : t('Freundschaftsspiel')} · ${t({ w: '{n} spielt Weiß', b: '{n} spielt Schwarz', r: 'Farben werden gelost' }[r.host_color], { n: r.host_player.username })}`)),
      host && !r.guest && card({ class: 'invite' }, h('h2', r.invited ? t('Einladung ist raus') : t('Freund einladen')), h('p.muted', t('Schicke den Link oder nenne den Code.')), h('div.code', r.code), h('div.row', btn(t('Link teilen'), share, { kind: 'primary', ic: 'share' }), btn(t('Code kopieren'), () => copy(r.code), { ic: 'copy' }))),
      h('div.sticky-cta', btn(mine ? t('Doch nicht bereit') : t('Ich bin bereit'), (e) => busy(e.currentTarget, async () => { try { apply(await backend.rpc('set_ready', { p_room: id, p_ready: !mine })); } catch (x) { errorToast(x); load(); } }), { kind: mine ? 'wide' : 'primary xl wide', ic: mine ? 'close' : 'check' }), h('p.muted.small.center', t('Die Partie startet automatisch, sobald beide bereit sind.')), link !== 'online' && h('p.muted.small.center', t('Verbinde …')), btn(host ? t('Raum schließen') : t('Raum verlassen'), async () => { left = true; await backend.rpc('leave_room', { p_room: id }).catch(() => {}); go('freund', true); }, { kind: 'plain' })));
  };
  await load(); if (left) return null;
  const sub = backend.subscribe(`room:${id}`, [{ table: 'rooms', filter: `id=eq.${id}` }], load, (ok) => { link = ok ? 'online' : 'connecting'; if (!left) load(); }); sub.open(); poll = setInterval(load, 5000);
  return () => { left = true; clearInterval(poll); sub.close(); };
}
