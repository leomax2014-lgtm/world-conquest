// Verbindung zu Supabase: Client, Anmeldung, Profil, RPC-Aufrufe, Präsenz.
import { createClient } from '@supabase/supabase-js';
import { Emitter } from '../core/emitter.js';
import { read, write, remove } from '../data/store.js';

const ERRORS = {
  not_authenticated: 'Bitte melde dich an.', not_your_turn: 'Du bist nicht am Zug.', illegal_move: 'Dieser Zug ist nicht erlaubt.', out_of_sync: 'Die Partie wurde neu synchronisiert.',
  game_not_found: 'Diese Partie gibt es nicht.', not_your_game: 'Das ist nicht deine Partie.', not_allowed: 'Diese Partie ist nicht öffentlich.', room_not_found: 'Diesen Raum gibt es nicht. Prüfe den Code.',
  room_full: 'In diesem Raum sind schon zwei Spieler.', room_closed: 'Dieser Raum ist nicht mehr offen.', room_not_for_you: 'Diese Einladung gilt für jemand anderen.', already_playing: 'Du spielst noch eine Partie. Beende sie zuerst.',
  player_not_found: 'Diesen Spieler gibt es nicht.', requests_disabled: 'Dieser Spieler nimmt keine Anfragen an.', too_many_requests: 'Du hast zu viele offene Anfragen.', request_not_found: 'Die Anfrage gibt es nicht mehr.',
  username_taken: 'Dieser Name ist schon vergeben.', invalid_username: 'Namen haben 3 bis 20 Zeichen: Buchstaben, Ziffern und _.', invalid_profile: 'Diese Profildaten sind ungültig.', not_friends: 'Ihr seid noch nicht befreundet.',
  too_early: 'Remis ist erst nach dem ersten Zug beider Seiten möglich.', draw_offer_too_soon: 'Warte ein paar Züge, bevor du erneut Remis anbietest.', opponent_not_gone: 'Dein Gegner ist noch verbunden.', invalid_time_control: 'Diese Zeitkontrolle ist ungültig.', cannot_add_self: 'Du kannst dich nicht selbst hinzufügen.',
  invalid_credentials: 'E-Mail oder Passwort stimmt nicht.', email_not_confirmed: 'Bestätige zuerst deine E-Mail-Adresse. Den Link haben wir dir geschickt.', user_already_exists: 'Für diese E-Mail gibt es schon ein Konto.', email_exists: 'Für diese E-Mail gibt es schon ein Konto.',
  weak_password: 'Das Passwort ist zu schwach. Nimm mindestens 8 Zeichen.', same_password: 'Das neue Passwort muss sich vom alten unterscheiden.', over_email_send_rate_limit: 'Zu viele E-Mails in kurzer Zeit. Versuche es später erneut.', over_request_rate_limit: 'Zu viele Versuche. Warte einen Moment.', signup_disabled: 'Registrierung ist auf diesem Server abgeschaltet.',
  email_address_invalid: 'Diese E-Mail-Adresse ist ungültig.', validation_failed: 'Bitte prüfe deine Eingaben.',
  network: 'Keine Verbindung zum Server. Prüfe dein Internet.', PGRST202: 'Auf dem Server fehlt das ChessNova-Schema. Führe supabase/schema.sql aus.',
};
export class BackendError extends Error {
  constructor(code, raw) { super(ERRORS[code] ?? 'Der Server hat die Anfrage abgelehnt. Versuche es erneut.'); this.code = code; this.raw = raw; }
}
function wrap(e) {
  if (e instanceof BackendError) return e;
  const msg = e?.message ?? '';
  if (/fetch|network|load failed|timeout|aborted/i.test(msg) || e?.name === 'AuthRetryableFetchError' || e?.status === 0 || e?.status >= 502) return new BackendError('network', e);
  if (ERRORS[msg]) return new BackendError(msg, e);
  if (/jwt|not_authenticated/i.test(msg)) return new BackendError('not_authenticated', e);
  return new BackendError(e?.code ?? msg, e);
}

class Backend extends Emitter {
  client = null; user = null; profile = null; ready = Promise.resolve(); offset = 0; connected = true;
  #beat = null;

  get config() {
    const own = read('server', null), c = own ?? globalThis.CHESSNOVA_CONFIG ?? {};
    return { url: (c.supabaseUrl ?? '').trim().replace(/\/+$/, ''), key: (c.supabaseKey ?? '').trim(), own: !!own };
  }
  get configured() { return !!this.client; }
  get signedIn() { return !!this.user; }

  init() {
    const { url, key } = this.config;
    if (!/^https?:\/\/[^/]+/.test(url) || key.length < 20) return;
    try { this.client = createClient(url, key, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, storageKey: 'chessnova.auth' } }); } catch { this.client = null; return; }
    this.ready = this.client.auth.getSession().then(({ data }) => this.#setUser(data.session?.user ?? null)).catch(() => {});
    this.client.auth.onAuthStateChange((ev, session) => {
      // Supabase-Aufrufe nicht direkt im Callback ausführen (Deadlock-Gefahr laut Doku)
      setTimeout(() => { if (ev === 'PASSWORD_RECOVERY') this.emit('recovery'); if (ev !== 'INITIAL_SESSION') this.#setUser(session?.user ?? null); }, 0);
    });
    addEventListener('online', () => { this.emit('net', true); this.beat(); }); addEventListener('offline', () => this.#net(false));
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.beat(); });
  }
  async setConfig(url, key) {
    if (url === null) remove('server');
    else {
      const u = url.trim().replace(/\/+$/, '');
      if (!/^https?:\/\/[^/\s]+$/.test(u) || key.trim().length < 20) throw new BackendError('validation_failed');
      if (/service_role|^sb_secret_/.test(key) || jwtRole(key) === 'service_role') throw Object.assign(new Error('Das ist der geheime Server-Schlüssel. Verwende den öffentlichen „anon“- oder „publishable“-Schlüssel.'), { code: 'secret_key' });
      const c = createClient(u, key.trim(), { auth: { persistSession: false, storageKey: 'chessnova.probe' } });
      const { error } = await c.rpc('username_available', { p_name: 'Test_Spieler' }).then((r) => r, (e) => ({ error: e }));
      if (error) throw wrap(error);
      write('server', { supabaseUrl: u, supabaseKey: key.trim() });
    }
  }
  #net(ok) { if (this.connected !== ok) { this.connected = ok; this.emit('net', ok); } }

  async #setUser(user) {
    const same = this.user?.id === user?.id; this.user = user;
    clearInterval(this.#beat);
    if (!user) { this.profile = null; if (!same) this.emit('auth'); return; }
    this.#beat = setInterval(() => this.beat(), 20000);
    if (!same || !this.profile) { this.beat(); await this.loadProfile().catch(() => {}); this.emit('auth'); }
  }
  async beat() {
    if (!this.user || document.hidden) return;
    try { const r = await this.rpc('heartbeat'); this.emit('beat', r); } catch { /* wird über net angezeigt */ }
  }
  async rpc(name, args = {}) {
    if (!this.client) throw new BackendError('network');
    const t0 = Date.now(); let res;
    try { res = await this.client.rpc(name, args).abortSignal(AbortSignal.timeout(12000)); } catch (e) { res = { error: e }; }
    if (res.error) { const e = wrap(res.error); if (e.code === 'network') this.#net(false); else this.#net(true); throw e; }
    this.#net(true);
    if (res.data?.now) this.offset = Date.parse(res.data.now) - (t0 + Date.now()) / 2;
    return res.data;
  }
  serverNow() { return Date.now() + this.offset; }

  // ── Konto ──
  async signUp(email, password, username) {
    if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) throw new BackendError('invalid_username');
    if (!(await this.rpc('username_available', { p_name: username }))) throw new BackendError('username_taken');
    const { data, error } = await this.client.auth.signUp({ email, password, options: { data: { username }, emailRedirectTo: location.origin + location.pathname } }).catch((e) => ({ error: e }));
    if (error) throw wrap(error);
    if (data.user && !data.session && data.user.identities?.length === 0) throw new BackendError('user_already_exists');
    if (data.session) await this.#setUser(data.user);
    return { needsConfirm: !data.session };
  }
  async signIn(email, password) {
    const { data, error } = await this.client.auth.signInWithPassword({ email, password }).catch((e) => ({ error: e }));
    if (error) throw wrap(error);
    await this.#setUser(data.user);
  }
  async signOut() { await this.client.auth.signOut({ scope: 'local' }).catch(() => {}); await this.#setUser(null); }
  async resetPassword(email) { const { error } = await this.client.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).catch((e) => ({ error: e })); if (error) throw wrap(error); }
  async setPassword(password) { const { error } = await this.client.auth.updateUser({ password }).catch((e) => ({ error: e })); if (error) throw wrap(error); }
  async deleteAccount() { await this.rpc('delete_account'); await this.signOut(); }

  async loadProfile() { this.profile = await this.rpc('get_profile'); this.emit('profile'); return this.profile; }
  async updateProfile(p) { this.profile = await this.rpc('update_profile', p); this.emit('profile'); return this.profile; }
  ratingFor(cat) { return this.profile?.ratings?.find((r) => r.category === cat)?.rating ?? 1200; }

  // Tabellen-Änderungen abonnieren; onStatus(true/false) meldet den Kanalzustand
  subscribe(name, filters, onChange, onStatus, presenceKey) {
    const ch = this.client.channel(name, presenceKey ? { config: { presence: { key: presenceKey } } } : undefined);
    for (const f of filters) ch.on('postgres_changes', { event: '*', schema: 'public', ...f }, (p) => onChange(p.new, p.table));
    const presence = presenceKey ? (fn) => { ch.on('presence', { event: 'sync' }, () => fn(Object.keys(ch.presenceState()))); } : null;
    return { channel: ch, presence, open: () => ch.subscribe((s) => { onStatus?.(s === 'SUBSCRIBED'); if (s === 'SUBSCRIBED' && presenceKey) ch.track({ at: Date.now() }); }), close: () => this.client.removeChannel(ch).catch(() => {}) };
  }
}
function jwtRole(k) { try { return JSON.parse(atob(k.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).role; } catch { return null; } }
export const backend = new Backend();
