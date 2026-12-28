// Integrationstest gegen echte Supabase-Dienste (Auth, PostgREST, Realtime, Postgres)
import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@supabase/supabase-js';
import pg from 'pg';
process.env.PORT ||= '54331';
const { startGateway, ANON, URL_ } = await import('./gateway.mjs');
const db = new pg.Client('postgresql://supabase_admin:testpw@localhost:55432/postgres'); let up = true; try { await db.connect(); } catch { up = false; }
const opt = { skip: up ? false : 'Docker-Stack läuft nicht' }; const srv = up ? await startGateway() : null; const tag = Date.now().toString(36).slice(-6);
async function user(n) { const c = createClient(URL_, ANON, { auth: { persistSession: false } }); const { data, error } = await c.auth.signUp({ email: `${n}_${tag}@example.com`, password: 'geheim-1234', options: { data: { username: `${n}_${tag}` } } }); if (error) throw error; const rpc = async (f, a) => { const r = await c.rpc(f, a); if (r.error) throw new Error(r.error.message); return r.data; }; await rpc('heartbeat'); return { c, id: data.user.id, rpc, name: `${n}_${tag}` }; }
let A, B, C; const rej = (p, m) => assert.rejects(p, (e) => { assert.match(e.message, m); return true; });
async function newGame(base = 300000, rated = true) { const r = await A.rpc('create_room', { p_base: base, p_inc: 0, p_rated: rated, p_color: 'w' }); const j = await B.rpc('join_room', { p_code: r.code }); assert.equal(j.id, r.id); assert.equal((await B.rpc('set_ready', { p_room: r.id, p_ready: true })).status, 'open'); const s = await A.rpc('set_ready', { p_room: r.id, p_ready: true }); assert.equal(s.status, 'started'); return s.game_id; }
const play = async (id, moves) => { let g; for (let i = 0; i < moves.length; i++) g = await (i % 2 ? B : A).rpc('make_move', { p_game: id, p_ply: i, p_uci: moves[i] }); return g; };

test('Konten: Registrierung legt Profil an, Passwort liegt nur als Hash vor', opt, async () => {
  [A, B, C] = await Promise.all(['anna', 'ben', 'cleo'].map(user)); assert.equal((await A.rpc('get_profile')).username, A.name);
  const { rows } = await db.query('select encrypted_password p from auth.users where id=$1', [A.id]); assert.match(rows[0].p, /^\$2[aby]\$/);
  assert.equal(await A.rpc('username_available', { p_name: B.name.toUpperCase() }), false); await rej(A.rpc('update_profile', { p_username: B.name }), /username_taken/); await rej(A.rpc('update_profile', { p_avatar: 'x" onerror=1' }), /invalid_profile/);
});
test('Direkte Schreibzugriffe und Zugriff ohne Anmeldung sind gesperrt', opt, async () => {
  const id = await newGame(); const w = await A.c.from('games').update({ winner: 'w', status: 'finished' }).eq('id', id); assert.ok(w.error); assert.ok((await A.c.from('ratings').update({ rating: 3000 }).eq('user_id', A.id)).error);
  const anon = createClient(URL_, ANON, { auth: { persistSession: false } }); assert.ok((await anon.from('profiles').select()).error); assert.ok((await anon.rpc('get_game', { p_game: id })).error); assert.ok((await A.c.schema('private').rpc('finish', {})).error);
  assert.equal((await C.c.from('games').select().eq('id', id)).data.length, 0); await rej(C.rpc('get_game', { p_game: id }), /not_allowed/); await rej(C.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'e2e4' }), /not_your_game/);
  await A.rpc('resign_game', { p_game: id }); assert.equal((await A.rpc('get_game', { p_game: id })).status, 'aborted');
});
test('Illegale Züge, falsche Reihenfolge und Doppelsendungen', opt, async () => {
  const id = await newGame(); await rej(B.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'e7e5' }), /not_your_turn/); for (const u of ['e2e5', 'e1g1', 'a1a4', 'e2e4q', 'zz', 'e7e5']) await rej(A.rpc('make_move', { p_game: id, p_ply: 0, p_uci: u }), /illegal_move/);
  await A.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'e2e4' }); const again = await A.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'e2e4' }); assert.equal(again.ply, 1); await rej(A.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'd2d4' }), /out_of_sync/); await A.rpc('resign_game', { p_game: id });
});
test('Matt beendet die Partie, Elo und Statistik werden gebucht', opt, async () => {
  const id = await newGame(); const g = await play(id, ['f2f3', 'e7e5', 'g2g4', 'd8h4']); assert.deepEqual([g.status, g.winner, g.reason, g.white_delta, g.black_delta], ['finished', 'b', 'checkmate', -20, 20]);
  const p = (await B.rpc('get_profile')).ratings.find((r) => r.category === 'blitz'); assert.equal(p.rating, 1220); assert.equal(p.wins, 1); const l = await A.rpc('leaderboard', { p_category: 'blitz' }); assert.ok(l.top.findIndex((x) => x.id === B.id) < l.top.findIndex((x) => x.id === A.id)); assert.equal(l.me.rating, 1180); assert.equal((await A.rpc('game_history')).length, 1);
  await A.rpc('offer_rematch', { p_game: id }); const r = await B.rpc('offer_rematch', { p_game: id }); const n = await A.rpc('get_game', { p_game: r.rematch_id }); assert.equal(n.white, B.id); await A.rpc('resign_game', { p_game: n.id });
});
test('Remis: Angebot, dreifache Wiederholung; Aufgabe', opt, async () => {
  let id = await newGame(); await play(id, ['e2e4', 'e7e5']); await A.rpc('offer_draw', { p_game: id }); assert.equal((await B.rpc('respond_draw', { p_game: id, p_accept: false })).draw_offer, null); await rej(A.rpc('offer_draw', { p_game: id }), /draw_offer_too_soon/); const g = await B.rpc('resign_game', { p_game: id }); assert.deepEqual([g.winner, g.reason], ['w', 'resign']);
  id = await newGame(null, true); const r = await play(id, ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1', 'f6g8']); assert.deepEqual([r.reason, r.winner, r.rated], ['threefold', null, false]);
});
test('Zeitüberschreitung wertet der Server', opt, async () => {
  const id = await newGame(); await play(id, ['e2e4', 'e7e5']); await db.query("update games set turn_started_at = clock_timestamp() - interval '301 seconds' where id=$1", [id]); const g = await A.rpc('make_move', { p_game: id, p_ply: 2, p_uci: 'g1f3' }); assert.deepEqual([g.status, g.winner, g.reason, g.ply, g.white_ms], ['finished', 'b', 'timeout', 2, 0]);
  const i2 = await newGame(); await play(i2, ['e2e4', 'e7e5', 'g1f3']); await rej(A.rpc('claim_abandoned', { p_game: i2 }), /opponent_not_gone/); await db.query("update games set turn_started_at = clock_timestamp() - interval '100 seconds' where id=$1", [i2]); await db.query("update presence set last_seen = now() - interval '100 seconds' where user_id=$1", [B.id]); const c = await A.rpc('claim_abandoned', { p_game: i2 }); assert.deepEqual([c.winner, c.reason], ['w', 'abandoned']);
});
test('Matchmaking paart nur passende Suchende, genau einmal', opt, async () => {
  const q = { p_base: 180000, p_inc: 2000, p_rated: true }; assert.equal((await A.rpc('find_match', q)).game_id, null); assert.equal((await C.rpc('find_match', { ...q, p_inc: 0 })).game_id, null); const b = await B.rpc('find_match', q); assert.ok(b.game_id); assert.equal((await A.rpc('find_match', q)).game_id, b.game_id); await rej(A.rpc('find_match', q), /already_playing/); await A.rpc('resign_game', { p_game: b.game_id }); assert.equal((await C.rpc('cancel_match')).game_id, null);
});
test('Freunde: Anfrage, Annahme, Direkteinladung, Zuschauen', opt, async () => {
  assert.equal((await A.rpc('search_players', { p_query: C.name }))[0].id, C.id); assert.ok((await A.rpc('search_players', { p_query: C.name.slice(0, -1) })).some((x) => x.id === C.id)); await rej(A.rpc('create_room', { p_base: null, p_inc: 0, p_rated: false, p_invite: C.id }), /not_friends/); await A.rpc('send_friend_request', { p_user: C.id }); const [inc] = await C.rpc('friends_overview'); assert.ok(inc.incoming); await C.rpc('respond_friend_request', { p_id: inc.friendship_id, p_accept: true });
  const id = await newGame(); const [f] = await C.rpc('friends_overview'); assert.equal(f.game_id, id); assert.equal((await C.rpc('get_game', { p_game: id })).id, id); await A.rpc('resign_game', { p_game: id });
  const r = await A.rpc('create_room', { p_base: 600000, p_inc: 0, p_rated: false, p_invite: C.id }); assert.equal((await C.rpc('my_invites'))[0].id, r.id); await rej(B.rpc('join_room', { p_code: r.code }), /room_not_for_you/); await C.rpc('leave_room', { p_room: r.id }); assert.equal((await A.rpc('get_room', { p_room: r.id })).status, 'declined');
});
test('Echtzeit: Gegner erhält den Zug per Realtime, Fremde nicht', opt, async () => {
  const id = await newGame(); let extra = 0; const wait = (u, fn) => new Promise((ok) => u.c.channel(`t${Math.random()}`).on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'games', filter: `id=eq.${id}` }, fn).subscribe((s) => s === 'SUBSCRIBED' && ok()));
  const D = await user('dora'); const got = new Promise((ok, no) => { wait(B, (p) => ok(p.new)); setTimeout(() => no(new Error('kein Ereignis')), 15000); }); await wait(D, () => { extra++; }); await new Promise((r) => setTimeout(r, 3000)); await A.rpc('make_move', { p_game: id, p_ply: 0, p_uci: 'e2e4' }); const row = await got; assert.deepEqual(row.moves, ['e2e4']); await new Promise((r) => setTimeout(r, 800)); assert.equal(extra, 0); await A.rpc('resign_game', { p_game: id }); await D.c.removeAllChannels(); await D.rpc('delete_account'); assert.equal((await db.query('select count(*)::int n from profiles where id=$1', [D.id])).rows[0].n, 0);
});
test.after(async () => { for (const u of [A, B, C]) await u?.c.removeAllChannels(); if (up) { await db.end(); srv.close(); srv.closeAllConnections(); setTimeout(() => process.exit(), 300).unref(); } });
