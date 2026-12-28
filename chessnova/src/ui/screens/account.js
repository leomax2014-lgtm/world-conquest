// Einstellungen, Konto, Serververbindung, Datenschutz
import { h, set, btn, card, icon, field, toggle, segmented, dialog, confirmBox, toast, errorToast, busy, copy, avatar } from '../kit.js';
import { t, LANGS } from '../../i18n/i18n.js';
import { go, render } from '../router.js';
import { topbar } from '../parts.js';
import { settings } from '../../data/settings.js';
import { backend } from '../../online/backend.js';
import { boardGrid, pieceGrid } from './skins.js';
import { play } from '../../audio/sound.js';
import { askNotify, notifySupported } from '../notify.js';
import { games, localProfile } from '../../data/history.js';
import { toPGN } from '../../core/record.js';
import { clearAll } from '../../data/store.js';
import { resumeJoin } from './online.js';
import { editProfile } from './people.js';

const bind = (k, label, note, after) => toggle(label, note, settings[k], (v) => { settings[k] = v; after?.(v); });
const row = (ic, label, sub, onclick) => h('button.menu-row', { type: 'button', onclick }, icon(ic), h('span.grow', h('b', label), sub && h('small', sub)), icon('next'));
export default async function settingsScreen(el) {
  await backend.ready; const p = backend.profile, loc = localProfile(); const vol = h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings.volume), 'aria-label': t('Lautstärke'), onchange: () => { settings.volume = +vol.value; play('move'); } });
  const sect = (title, ...k) => card(null, h('h2', title), ...k); const pick = (label, opts, key, after) => h('div.set-block', h('b', label), segmented(opts, settings[key], (v) => { settings[key] = v; after?.(v); }, label));
  el.append(topbar(t('Einstellungen')), h('div.columns', h('div',
    sect(t('Profil und Konto'), h('button.menu-row', { type: 'button', onclick: () => editProfile(render) }, avatar(p?.avatar ?? loc.avatar, 40), h('span.grow', h('b', p?.username ?? loc.name), h('small', t('Name und Bild ändern'))), icon('next')), row('key', p ? t('Konto verwalten') : t('Anmelden oder registrieren'), p ? backend.user.email : t('Für Online-Partien und Synchronisierung'), () => go('konto')), row('server', t('Online-Server'), backend.configured ? t('Verbunden mit {h}', { h: new URL(backend.config.url).host }) : t('Noch nicht eingerichtet'), () => go('server'))),
    sect(t('Darstellung'), pick(t('Erscheinungsbild'), [['dark', t('Dunkel')], ['light', t('Hell')], ['system', t('System')]], 'theme'), pick(t('Animationen'), [['full', t('Voll')], ['reduced', t('Reduziert')], ['off', t('Aus')]], 'animations'), pick(t('Sprache'), Object.entries(LANGS), 'lang', () => location.reload())),
    sect(t('Ton und Haptik'), bind('sound', t('Soundeffekte')), h('div.set-row', h('span.grow', h('b', t('Lautstärke'))), vol), bind('lowTime', t('Warnton bei wenig Zeit')), 'vibrate' in navigator && bind('haptics', t('Vibration')))), h('div',
    sect(t('Spielbrett'), bind('coords', t('Koordinaten'), t('Buchstaben und Zahlen am Brettrand')), bind('legal', t('Mögliche Züge zeigen')), bind('check', t('Schach hervorheben')), bind('lastMove', t('Letzten Zug hervorheben')), bind('autoQueen', t('Immer in Dame umwandeln')), bind('confirmResign', t('Aufgabe bestätigen')), pick(t('Brett drehen beim lokalen Spiel'), [['auto', t('Nach jedem Zug')], ['table', t('Gegenüber')], ['off', t('Nie')]], 'flip')),
    sect(t('Mitteilungen'), notifySupported() ? toggle(t('Mitteilungen'), t('Einladungen und „Du bist am Zug“, solange ChessNova im Hintergrund geöffnet ist'), settings.notify, async (v) => { if (v && !(await askNotify())) { settings.notify = false; toast(t('Mitteilungen sind in deinem Browser blockiert.')); render(); return; } settings.notify = v; }) : h('p.muted', t('Auf dem iPhone und iPad funktionieren Mitteilungen, wenn du ChessNova zum Home-Bildschirm hinzufügst.'))),
    sect(t('Datenschutz'), p && [['show_online', t('Online-Status zeigen'), t('Freunde sehen, wann du da bist')], ['allow_spectate', t('Zuschauen erlauben'), t('Freunde dürfen deine laufenden Partien ansehen')], ['allow_requests', t('Freundschaftsanfragen erlauben'), '']].map(([k, l, n]) => toggle(l, n, p[k], (v) => backend.updateProfile({ [`p_${k}`]: v }).catch((e) => { errorToast(e); render(); }))), row('copy', t('Alle Partien exportieren'), t('Als PGN in die Zwischenablage'), () => { const l = games(); if (!l.length) { toast(t('Noch keine Partien.')); return; } copy(l.map(toPGN).join('\n\n'), t('{n} Partien kopiert', { n: l.length })); }), row('lock', t('Was wird gespeichert?'), '', privacy), row('trash', t('Daten auf diesem Gerät löschen'), t('Partien, Fortschritt und Einstellungen'), async () => { if (await confirmBox(t('Alles auf diesem Gerät löschen?'), t('Daten in deinem Online-Konto bleiben erhalten.'), t('Löschen'), { danger: true })) { await backend.signOut(); clearAll(); location.hash = ''; location.reload(); } })))),
    card(null, h('h2', t('Brett')), boardGrid()), card(null, h('h2', t('Figuren')), pieceGrid()), h('p.muted.small.center', 'ChessNova 1.0 · chess.js · Supabase · Stockfish (GPLv3)'));
}
function privacy() {
  dialog(t('Was wird gespeichert?'), h('div.prose', h('p', t('Ohne Konto bleibt alles auf diesem Gerät: Partien, Trainingsfortschritt, Einstellungen und dein lokales Profil.')), h('p', t('Mit Konto liegen E-Mail, Benutzername, Avatar, Ratings, Freundschaften, Online-Partien sowie synchronisierte Partien und Einstellungen im Supabase-Projekt des Betreibers.')), h('p', t('Passwörter speichert Supabase Auth nur als bcrypt-Hash. ChessNova bekommt sie nie zu sehen und speichert sie nicht.')), h('p', t('Beendete Online-Partien, Benutzername und Ratings sind für angemeldete Spieler sichtbar. Es gibt keine Werbung und kein Tracking.'))));
}

export async function account(el) {
  await backend.ready;
  if (!backend.configured) { go('server', true); return; }
  if (backend.signedIn) {
    const u = backend.user; el.append(topbar(t('Konto')), h('div.setup', card(null, h('div.kv', h('span', t('Angemeldet als')), h('b', backend.profile?.username ?? '…')), h('div.kv', h('span', t('E-Mail')), h('b', u.email))), card(null, h('button.menu-row', { type: 'button', onclick: () => newPassword() }, icon('key'), h('span.grow', h('b', t('Passwort ändern'))), icon('next')), h('button.menu-row', { type: 'button', onclick: async () => { await backend.signOut(); go('start', true); } }, icon('logout'), h('span.grow', h('b', t('Abmelden'))), icon('next')), h('button.menu-row.bad', { type: 'button', onclick: async () => { if (!(await confirmBox(t('Konto endgültig löschen?'), t('Profil, Ratings, Freunde und gespeicherte Partien werden vom Server gelöscht. Das lässt sich nicht rückgängig machen.'), t('Konto löschen'), { danger: true }))) return; try { await backend.deleteAccount(); toast(t('Konto gelöscht'), { ic: 'check' }); go('start', true); } catch (e) { errorToast(e); } } }, icon('trash'), h('span.grow', h('b', t('Konto löschen'))), icon('next'))))); return;
  }
  let mode = 'in'; const form = h('form.card', { onsubmit: submit }); const inp = (id, type, auto, extra = {}) => h('input', { id, type, name: id, autocomplete: auto, required: true, ...extra });
  const email = inp('email', 'email', 'email', { inputmode: 'email' }), pass = inp('password', 'password', 'current-password', { minlength: '8' }), user = inp('username', 'text', 'username', { minlength: '3', maxlength: '20', pattern: '[A-Za-z0-9_]{3,20}', autocapitalize: 'off' }), sub = h('button.btn.primary.xl.wide', { type: 'submit' }), msg = h('p.form-msg', { role: 'alert' });
  const draw = () => { msg.textContent = ''; pass.autocomplete = mode === 'up' ? 'new-password' : 'current-password'; sub.textContent = mode === 'up' ? t('Konto anlegen') : t('Anmelden'); set(form, segmented([['in', t('Anmelden')], ['up', t('Registrieren')]], mode, (v) => { mode = v; draw(); }, t('Konto')), ...[mode === 'up' && field(t('Benutzername'), user, t('3 bis 20 Zeichen: Buchstaben, Ziffern und _')), field(t('E-Mail'), email), field(t('Passwort'), pass, mode === 'up' && t('Mindestens 8 Zeichen')), msg, sub, mode === 'in' && btn(t('Passwort vergessen?'), forgot, { kind: 'plain' })].filter(Boolean)); };
  async function submit(e) {
    e.preventDefault(); msg.textContent = ''; await busy(sub, async () => { try { if (mode === 'up') { const r = await backend.signUp(email.value.trim(), pass.value, user.value.trim()); if (r.needsConfirm) { set(form, icon('check', 'big'), h('h2.center', t('Fast geschafft')), h('p.center', t('Wir haben dir eine E-Mail geschickt. Öffne den Link darin und melde dich dann an.')), btn(t('Zur Anmeldung'), () => { mode = 'in'; draw(); }, { kind: 'primary wide' })); return; } } else await backend.signIn(email.value.trim(), pass.value); toast(t('Willkommen, {n}!', { n: backend.profile?.username ?? '' }), { ic: 'check' }); if (!resumeJoin()) go('start', true); } catch (x) { msg.textContent = t(x.message); if (!x.code) console.error(x); } });
  }
  async function forgot() { if (!email.reportValidity()) return; try { await backend.resetPassword(email.value.trim()); toast(t('Falls es das Konto gibt, ist eine E-Mail unterwegs.'), { ic: 'check' }); } catch (e) { errorToast(e); } }
  draw(); el.append(topbar(t('Konto')), h('div.setup.narrow', form));
}
export function newPassword() {
  const p = h('input', { type: 'password', id: 'new-password', autocomplete: 'new-password', minlength: '8', required: true });
  dialog(t('Neues Passwort'), (close) => h('form', { onsubmit: async (e) => { e.preventDefault(); try { await backend.setPassword(p.value); toast(t('Passwort geändert'), { ic: 'check' }); close(); } catch (x) { errorToast(x); } } }, field(t('Neues Passwort'), p, t('Mindestens 8 Zeichen')), h('button.btn.primary.wide', { type: 'submit' }, t('Speichern'))));
}

export function server(el) {
  const c = backend.config, url = h('input', { id: 'sb-url', type: 'url', required: true, placeholder: 'https://abcd.supabase.co', value: c.url, autocomplete: 'off' }), key = h('input', { id: 'sb-key', required: true, placeholder: 'sb_publishable_… / eyJ…', value: c.key, autocomplete: 'off', spellcheck: 'false' }), msg = h('p.form-msg', { role: 'alert' }), sub = h('button.btn.primary.xl.wide', { type: 'submit' }, t('Verbinden'));
  el.append(topbar(t('Online-Server')), h('div.setup.narrow', card(null, h('div.kv', h('span', t('Status')), h('b', { class: backend.configured ? 'ok' : '' }, backend.configured ? t('Verbunden') : t('Nicht eingerichtet'))), h('p.muted', t('Online-Partien, Konten, Freunde und Ranglisten laufen über ein eigenes Supabase-Projekt. Die Einrichtung dauert nur wenige Schritte:')), h('ol.steps', h('li', t('Kostenloses Projekt auf supabase.com anlegen.')), h('li', t('Im SQL Editor die Datei supabase/schema.sql ausführen.')), h('li', t('Unter Authentication → URL Configuration die Adresse dieser App als Site URL eintragen.')), h('li', t('Projekt-URL und öffentlichen Schlüssel hier eintragen, oder dauerhaft für alle in config.js.')))),
    h('form.card', { onsubmit: (e) => { e.preventDefault(); msg.textContent = ''; busy(sub, async () => { try { await backend.setConfig(url.value, key.value); location.hash = 'konto'; location.reload(); } catch (x) { msg.textContent = t(x.message); } }); } }, field(t('Projekt-URL'), url), field(t('Öffentlicher Schlüssel (anon / publishable)'), key, t('Niemals den service_role- oder secret-Schlüssel verwenden.')), msg, sub, c.own && btn(t('Eigene Verbindung entfernen'), async () => { await backend.setConfig(null); location.reload(); }, { kind: 'plain' }))));
}
