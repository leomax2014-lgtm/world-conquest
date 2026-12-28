-- ═══════════════════════════════════════════════════════════════════════════
-- ChessNova – vollständiges Backend für Supabase (PostgreSQL 15+)
-- Einrichtung: Supabase-Dashboard → SQL Editor → diese Datei einfügen → Run.
-- Das Skript ist wiederholbar: erneutes Ausführen aktualisiert die Funktionen
-- und lässt vorhandene Daten unangetastet.
--
-- Sicherheitsprinzip: Clients dürfen Tabellen nur LESEN (Row Level Security).
-- Jede Änderung läuft über Funktionen, die auf dem Server prüfen: Wer bin ich?
-- Bin ich am Zug? Ist der Zug nach Schachregeln legal? Wie viel Zeit bleibt?
-- ═══════════════════════════════════════════════════════════════════════════

create schema if not exists private;
revoke all on schema private from public;

-- ─────────────────────────────── Tabellen ───────────────────────────────────

create table if not exists public.profiles (
  id             uuid primary key references auth.users(id) on delete cascade,
  username       text not null check (username ~ '^[A-Za-z0-9_]{3,20}$'),
  avatar         text not null default 'n:0'
                 check (length(avatar) <= 24000 and (avatar ~ '^[kqrbnp]:[0-7]$' or avatar ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$')),
  board_skin     text not null default 'royal' check (board_skin ~ '^[a-z]{2,20}$'),
  piece_set      text not null default 'classic' check (piece_set ~ '^[a-z]{2,20}$'),
  show_online    boolean not null default true,
  allow_spectate boolean not null default true,
  allow_requests boolean not null default true,
  created_at     timestamptz not null default now()
);
create unique index if not exists profiles_username_key on public.profiles (lower(username));

create table if not exists public.ratings (
  user_id     uuid not null references public.profiles(id) on delete cascade,
  category    text not null check (category in ('bullet','blitz','rapid','classical','unlimited')),
  rating      int  not null default 1200,
  peak        int  not null default 1200,
  rated_games int  not null default 0,
  games       int  not null default 0,
  wins        int  not null default 0,
  losses      int  not null default 0,
  draws       int  not null default 0,
  primary key (user_id, category)
);
create index if not exists ratings_board_idx on public.ratings (category, rating desc);

create table if not exists public.presence (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  last_seen timestamptz not null default now()
);

create table if not exists public.games (
  id              uuid primary key default gen_random_uuid(),
  white           uuid references public.profiles(id) on delete set null,
  black           uuid references public.profiles(id) on delete set null,
  category        text not null,
  base_ms         int,                      -- null = ohne Zeitlimit
  inc_ms          int not null default 0,
  rated           boolean not null default false,
  status          text not null default 'active' check (status in ('active','finished','aborted')),
  fen             text not null default 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',
  ply             int  not null default 0,
  moves           text[] not null default '{}',   -- UCI, z. B. {e2e4,e7e5}
  move_ms         int[]  not null default '{}',   -- Bedenkzeit je Zug
  white_ms        int,
  black_ms        int,
  turn_started_at timestamptz not null default clock_timestamp(),
  draw_offer      text check (draw_offer in ('w','b')),
  draw_offer_ply  int,
  winner          text check (winner in ('w','b')),  -- null bei Remis
  reason          text,
  white_rating    int,
  black_rating    int,
  white_delta     int,
  black_delta     int,
  rematch_offer   text check (rematch_offer in ('w','b')),
  rematch_id      uuid,
  created_at      timestamptz not null default now(),
  finished_at     timestamptz
);
create index if not exists games_white_idx on public.games (white, created_at desc);
create index if not exists games_black_idx on public.games (black, created_at desc);
create index if not exists games_active_idx on public.games (status) where status = 'active';

create table if not exists public.rating_history (
  id       bigint generated always as identity primary key,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  category text not null,
  rating   int  not null,
  game_id  uuid references public.games(id) on delete cascade,
  at       timestamptz not null default now()
);
create index if not exists rating_history_idx on public.rating_history (user_id, category, at);

create table if not exists public.rooms (
  id          uuid primary key default gen_random_uuid(),
  code        text not null,
  host        uuid not null references public.profiles(id) on delete cascade,
  guest       uuid references public.profiles(id) on delete cascade,
  invited     uuid references public.profiles(id) on delete cascade,
  base_ms     int,
  inc_ms      int not null default 0,
  rated       boolean not null default false,
  host_color  text not null default 'r' check (host_color in ('w','b','r')),
  host_ready  boolean not null default false,
  guest_ready boolean not null default false,
  status      text not null default 'open' check (status in ('open','started','closed','declined')),
  game_id     uuid references public.games(id) on delete set null,
  created_at  timestamptz not null default now()
);
create unique index if not exists rooms_code_open_key on public.rooms (code) where status = 'open';
create index if not exists rooms_invited_idx on public.rooms (invited) where status = 'open';

create table if not exists public.friendships (
  id         uuid primary key default gen_random_uuid(),
  requester  uuid not null references public.profiles(id) on delete cascade,
  addressee  uuid not null references public.profiles(id) on delete cascade,
  status     text not null default 'pending' check (status in ('pending','accepted','removed')),
  created_at timestamptz not null default now(),
  check (requester <> addressee)
);
create unique index if not exists friendships_pair_key
  on public.friendships (least(requester, addressee), greatest(requester, addressee));

-- Einstellungen & Trainingsfortschritt, private Partien (lokal / Computer)
create table if not exists public.user_data (
  user_id    uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  key        text not null check (key in ('settings','training','computer')),
  value      jsonb not null check (pg_column_size(value) < 200000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create table if not exists public.saved_games (
  user_id   uuid not null default auth.uid() references public.profiles(id) on delete cascade,
  id        text not null check (length(id) <= 60),
  data      jsonb not null check (pg_column_size(data) < 60000),
  played_at timestamptz not null default now(),
  primary key (user_id, id)
);

create table if not exists private.queue (
  user_id   uuid primary key references public.profiles(id) on delete cascade,
  base_ms   int,
  inc_ms    int not null,
  rated     boolean not null,
  rating    int not null,
  joined_at timestamptz not null default clock_timestamp(),
  seen_at   timestamptz not null default clock_timestamp(),
  game_id   uuid
);
create table if not exists private.positions (
  game_id uuid not null references public.games(id) on delete cascade,
  key     text not null,
  n       int  not null default 1,
  primary key (game_id, key)
);

-- ───────────────────────── Schachregeln (Server) ────────────────────────────
-- Brett: 64 Zeichen, Index 0 = a1, 7 = h1, 63 = h8, '.' = leer.

create or replace function private.chess_attacked(b text, s int, by_c text)
returns boolean language plpgsql immutable as $$
declare
  f int := s % 8; r int := s / 8; x int; y int; i int; p text; w boolean := by_c = 'w';
  kn int[] := '{1,2,2,1,2,-1,1,-2,-1,-2,-2,-1,-2,1,-1,2}';
  dx int[] := '{1,-1,0,0,1,1,-1,-1}';
  dy int[] := '{0,0,1,-1,1,-1,1,-1}';
  first boolean;
begin
  y := case when w then r - 1 else r + 1 end;
  if y between 0 and 7 then
    p := case when w then 'P' else 'p' end;
    if f > 0 and substr(b, y*8 + f, 1) = p then return true; end if;
    if f < 7 and substr(b, y*8 + f + 2, 1) = p then return true; end if;
  end if;
  p := case when w then 'N' else 'n' end;
  if strpos(b, p) > 0 then
    for i in 0..7 loop
      x := f + kn[i*2 + 1]; y := r + kn[i*2 + 2];
      if x between 0 and 7 and y between 0 and 7 and substr(b, y*8 + x + 1, 1) = p then return true; end if;
    end loop;
  end if;
  for i in 1..8 loop
    x := f + dx[i]; y := r + dy[i]; first := true;
    while x between 0 and 7 and y between 0 and 7 loop
      p := substr(b, y*8 + x + 1, 1);
      if p <> '.' then
        if (p = upper(p)) = w then
          p := lower(p);
          if p = 'q' or (p = 'k' and first) or (p = 'r' and i <= 4) or (p = 'b' and i > 4) then return true; end if;
        end if;
        exit;
      end if;
      first := false; x := x + dx[i]; y := y + dy[i];
    end loop;
  end loop;
  return false;
end $$;

-- Zug ausführen (ohne Prüfung), inkl. en passant, Rochade, Umwandlung
create or replace function private.chess_do(b text, f int, t int, promo text)
returns text language plpgsql immutable as $$
declare p text := substr(b, f + 1, 1); n text := b;
begin
  if lower(p) = 'p' and f % 8 <> t % 8 and substr(b, t + 1, 1) = '.' then
    n := overlay(n placing '.' from (f / 8) * 8 + t % 8 + 1 for 1);
  end if;
  if lower(p) = 'k' and abs(t - f) = 2 then
    if t > f then n := overlay(overlay(n placing '.' from f + 4 for 1) placing substr(b, f + 4, 1) from f + 2 for 1);
    else          n := overlay(overlay(n placing '.' from f - 3 for 1) placing substr(b, f - 3, 1) from f for 1);
    end if;
  end if;
  if promo <> '' then p := case when p = 'P' then upper(promo) else promo end; end if;
  return overlay(overlay(n placing '.' from f + 1 for 1) placing p from t + 1 for 1);
end $$;

create or replace function private.chess_legal(b text, stm text, cast_r text, ep int, f int, t int, promo text)
returns boolean language plpgsql immutable as $$
declare
  p text; tgt text; k text; w boolean := stm = 'w'; opp text := case when stm = 'w' then 'b' else 'w' end;
  dx int; dy int; ax int; ay int; d int; x int; y int; n text;
begin
  if f = t or f not between 0 and 63 or t not between 0 and 63 then return false; end if;
  p := substr(b, f + 1, 1);
  if p = '.' or (p = upper(p)) <> w then return false; end if;
  tgt := substr(b, t + 1, 1);
  if tgt <> '.' and (tgt = upper(tgt)) = w then return false; end if;
  k := lower(p); dx := t % 8 - f % 8; dy := t / 8 - f / 8; ax := abs(dx); ay := abs(dy);
  if k <> 'p' and promo <> '' then return false; end if;
  if k = 'p' then
    d := case when w then 1 else -1 end;
    if (t / 8 in (0, 7)) <> (promo in ('q','r','b','n')) or (promo <> '' and promo not in ('q','r','b','n')) then return false; end if;
    if dx = 0 then
      if tgt <> '.' then return false; end if;
      if dy = 2*d then
        if f / 8 <> (case when w then 1 else 6 end) or substr(b, f + d*8 + 1, 1) <> '.' then return false; end if;
      elsif dy <> d then return false; end if;
    elsif ax = 1 and dy = d then
      if tgt = '.' and t <> ep then return false; end if;
    else return false; end if;
  elsif k = 'n' then
    if not ((ax = 1 and ay = 2) or (ax = 2 and ay = 1)) then return false; end if;
  elsif k = 'k' then
    if ax = 2 and dy = 0 then
      if f <> (case when w then 4 else 60 end) then return false; end if;
      if dx = 2 then
        if strpos(cast_r, case when w then 'K' else 'k' end) = 0 or substr(b, f + 2, 2) <> '..' then return false; end if;
      else
        if strpos(cast_r, case when w then 'Q' else 'q' end) = 0 or substr(b, f - 2, 3) <> '...' then return false; end if;
      end if;
      if private.chess_attacked(b, f, opp) or private.chess_attacked(b, f + sign(dx)::int, opp) then return false; end if;
    elsif ax > 1 or ay > 1 then return false; end if;
  else
    if not ((k in ('r','q') and (dx = 0 or dy = 0)) or (k in ('b','q') and ax = ay)) then return false; end if;
    x := f % 8 + sign(dx)::int; y := f / 8 + sign(dy)::int;
    while y*8 + x <> t loop
      if substr(b, y*8 + x + 1, 1) <> '.' then return false; end if;
      x := x + sign(dx)::int; y := y + sign(dy)::int;
    end loop;
  end if;
  n := private.chess_do(b, f, t, promo);
  return not private.chess_attacked(n, strpos(n, case when w then 'K' else 'k' end) - 1, opp);
end $$;

create or replace function private.chess_has_move(b text, stm text, ep int)
returns boolean language plpgsql immutable as $$
declare f int; t int; p text; w boolean := stm = 'w'; ax int; ay int;
begin
  for f in 0..63 loop
    p := substr(b, f + 1, 1);
    continue when p = '.' or (p = upper(p)) <> w;
    p := lower(p);
    for t in 0..63 loop
      ax := abs(t % 8 - f % 8); ay := abs(t / 8 - f / 8);
      continue when (p = 'k' and (ax > 1 or ay > 1)) or (p = 'n' and ax + ay <> 3) or (p = 'p' and (ax > 1 or ay > 2 or ay = 0))
                 or (p in ('b','r','q') and ax <> 0 and ay <> 0 and ax <> ay);
      if private.chess_legal(b, stm, '', ep, f, t, case when p = 'p' and t / 8 in (0, 7) then 'q' else '' end) then return true; end if;
    end loop;
  end loop;
  return false;
end $$;

create or replace function private.chess_insufficient(b text)
returns boolean language plpgsql immutable as $$
declare m text := lower(replace(b, '.', '')); i int; c int := -1;
begin
  if m ~ '[pqr]' then return false; end if;
  if length(m) <= 3 then return true; end if;
  if m ~ 'n' then return false; end if;
  for i in 0..63 loop
    if lower(substr(b, i + 1, 1)) = 'b' then
      if c >= 0 and c <> (i % 8 + i / 8) % 2 then return false; end if;
      c := (i % 8 + i / 8) % 2;
    end if;
  end loop;
  return true;
end $$;

create or replace function private.chess_board(fen text)
returns text language plpgsql immutable as $$
declare rows text[] := string_to_array(split_part(fen, ' ', 1), '/'); r text; o text := ''; i int; n int;
begin
  for i in reverse 8..1 loop
    r := rows[i];
    for n in 1..8 loop r := replace(r, n::text, repeat('.', n)); end loop;
    o := o || r;
  end loop;
  return o;
end $$;

-- Prüft und spielt einen UCI-Zug. ok = false → illegal.
create or replace function private.chess_move(p_fen text, p_uci text,
  out ok boolean, out fen text, out key text, out in_check boolean, out has_move boolean, out insufficient boolean, out halfmoves int)
language plpgsql immutable as $$
declare
  b text; n text; stm text; opp text; cr text; ep int := -1; e text; f int; t int; promo text; p text; full_n int; i int; r int; run int; row_s text; placement text := ''; c text;
begin
  ok := false;
  if p_uci is null or p_uci !~ '^[a-h][1-8][a-h][1-8][qrbn]?$' then return; end if;
  b := private.chess_board(p_fen); stm := split_part(p_fen, ' ', 2); cr := split_part(p_fen, ' ', 3); e := split_part(p_fen, ' ', 4);
  halfmoves := split_part(p_fen, ' ', 5)::int; full_n := split_part(p_fen, ' ', 6)::int;
  opp := case when stm = 'w' then 'b' else 'w' end;
  if e <> '-' then ep := (ascii(e) - 97) + (substr(e, 2, 1)::int - 1) * 8; end if;
  f := (ascii(p_uci) - 97) + (substr(p_uci, 2, 1)::int - 1) * 8;
  t := (ascii(substr(p_uci, 3, 1)) - 97) + (substr(p_uci, 4, 1)::int - 1) * 8;
  promo := substr(p_uci, 5, 1);
  if not private.chess_legal(b, stm, cr, ep, f, t, promo) then return; end if;

  p := lower(substr(b, f + 1, 1));
  halfmoves := case when p = 'p' or substr(b, t + 1, 1) <> '.' then 0 else halfmoves + 1 end;
  n := private.chess_do(b, f, t, promo);
  if 4 in (f, t)  then cr := replace(replace(cr, 'K', ''), 'Q', ''); end if;
  if 60 in (f, t) then cr := replace(replace(cr, 'k', ''), 'q', ''); end if;
  if 0 in (f, t)  then cr := replace(cr, 'Q', ''); end if;
  if 7 in (f, t)  then cr := replace(cr, 'K', ''); end if;
  if 56 in (f, t) then cr := replace(cr, 'q', ''); end if;
  if 63 in (f, t) then cr := replace(cr, 'k', ''); end if;
  if cr = '' then cr := '-'; end if;

  ep := -1;
  if p = 'p' and abs(t - f) = 16 then
    ep := (f + t) / 2;
    -- nur merken, wenn wirklich legal en passant geschlagen werden kann
    if not ((t % 8 > 0 and lower(substr(n, t, 1)) = 'p' and private.chess_legal(n, opp, '', ep, t - 1, ep, ''))
         or (t % 8 < 7 and lower(substr(n, t + 2, 1)) = 'p' and private.chess_legal(n, opp, '', ep, t + 1, ep, ''))) then ep := -1; end if;
  end if;

  for r in reverse 7..0 loop
    run := 0; row_s := '';
    for i in 0..7 loop
      c := substr(n, r*8 + i + 1, 1);
      if c = '.' then run := run + 1; else row_s := row_s || case when run > 0 then run::text else '' end || c; run := 0; end if;
    end loop;
    placement := placement || row_s || case when run > 0 then run::text else '' end || case when r > 0 then '/' else '' end;
  end loop;
  key := placement || ' ' || opp || ' ' || cr || ' ' || case when ep < 0 then '-' else chr(97 + ep % 8) || (ep / 8 + 1)::text end;
  fen := key || ' ' || halfmoves || ' ' || (full_n + case when stm = 'b' then 1 else 0 end);
  in_check := private.chess_attacked(n, strpos(n, case when opp = 'w' then 'K' else 'k' end) - 1, stm);
  has_move := private.chess_has_move(n, opp, ep);
  insufficient := private.chess_insufficient(n);
  ok := true;
end $$;

-- Kann diese Seite theoretisch noch mattsetzen? (für Zeitüberschreitung)
create or replace function private.can_mate(p_fen text, c text)
returns boolean language sql immutable as $$
  select case when c = 'w' then regexp_replace(split_part(p_fen, ' ', 1), '[^PNBRQ]', '', 'g')
              else upper(regexp_replace(split_part(p_fen, ' ', 1), '[^pnbrq]', '', 'g')) end !~ '^[NB]?$'
$$;

-- ────────────────────────────── Hilfsfunktionen ─────────────────────────────

create or replace function private.me() returns uuid language plpgsql stable as $$
declare u uuid := auth.uid();
begin
  if u is null then raise exception 'not_authenticated'; end if;
  return u;
end $$;

create or replace function private.category(p_base int, p_inc int) returns text language sql immutable as $$
  select case when p_base is null then 'unlimited'
              when p_base + 40 * p_inc < 180000 then 'bullet'
              when p_base + 40 * p_inc < 480000 then 'blitz'
              when p_base + 40 * p_inc < 1500000 then 'rapid'
              else 'classical' end
$$;

create or replace function private.check_time(p_base int, p_inc int) returns void language plpgsql immutable as $$
begin
  if p_inc is null or p_inc not between 0 and 180000 or (p_base is not null and p_base not between 15000 and 10800000) then
    raise exception 'invalid_time_control';
  end if;
end $$;

create or replace function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and least(f.requester, f.addressee) = least(a, b) and greatest(f.requester, f.addressee) = greatest(a, b))
$$;

create or replace function private.can_watch(viewer uuid, w uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id in (w, b) and p.allow_spectate and private.are_friends(viewer, p.id))
$$;

create or replace function private.player_json(p_id uuid, p_cat text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'username', p.username, 'avatar', p.avatar,
    'rating', coalesce((select r.rating from public.ratings r where r.user_id = p.id and r.category = p_cat), 1200),
    'last_seen', (select s.last_seen from public.presence s where s.user_id = p.id))
  from public.profiles p where p.id = p_id
$$;

create or replace function private.game_json(g public.games) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(g) || jsonb_build_object('now', clock_timestamp(),
    'white_player', private.player_json(g.white, g.category), 'black_player', private.player_json(g.black, g.category))
$$;

create or replace function private.start_game(p_white uuid, p_black uuid, p_base int, p_inc int, p_rated boolean)
returns uuid language plpgsql security definer set search_path = '' as $$
declare cat text := private.category(p_base, p_inc); gid uuid;
begin
  insert into public.ratings (user_id, category) values (p_white, cat), (p_black, cat) on conflict do nothing;
  insert into public.games (white, black, category, base_ms, inc_ms, rated, white_ms, black_ms, white_rating, black_rating)
  values (p_white, p_black, cat, p_base, p_inc, p_rated and p_base is not null, p_base, p_base,
    (select rating from public.ratings where user_id = p_white and category = cat),
    (select rating from public.ratings where user_id = p_black and category = cat))
  returning id into gid;
  insert into private.positions values (gid, 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -', 1);
  return gid;
end $$;

-- Partie beenden, Statistik und Elo verbuchen (genau einmal, Zeile ist gesperrt)
create or replace function private.finish(g public.games, p_winner text, p_reason text)
returns public.games language plpgsql security definer set search_path = '' as $$
declare rw public.ratings; rb public.ratings; s numeric; ex numeric; dw int := null; db int := null; kw int; kb int;
begin
  if g.status <> 'active' then return g; end if;
  if g.white is not null and g.black is not null then
    -- feste Sperrreihenfolge verhindert Deadlocks
    perform 1 from public.ratings where user_id in (g.white, g.black) and category = g.category order by user_id for update;
    select * into rw from public.ratings where user_id = g.white and category = g.category;
    select * into rb from public.ratings where user_id = g.black and category = g.category;
    s := case p_winner when 'w' then 1 when 'b' then 0 else 0.5 end;
    if g.rated then
      ex := 1 / (1 + power(10::numeric, (rb.rating - rw.rating) / 400.0));
      kw := case when rw.rated_games < 30 then 40 when rw.rating >= 2400 then 10 else 20 end;
      kb := case when rb.rated_games < 30 then 40 when rb.rating >= 2400 then 10 else 20 end;
      dw := greatest(round(kw * (s - ex))::int, 100 - rw.rating);
      db := greatest(round(kb * (ex - s))::int, 100 - rb.rating);
    end if;
    update public.ratings set rating = rating + coalesce(dw, 0), peak = greatest(peak, rating + coalesce(dw, 0)),
      rated_games = rated_games + g.rated::int, games = games + 1,
      wins = wins + (s = 1)::int, losses = losses + (s = 0)::int, draws = draws + (s = 0.5)::int
      where user_id = g.white and category = g.category;
    update public.ratings set rating = rating + coalesce(db, 0), peak = greatest(peak, rating + coalesce(db, 0)),
      rated_games = rated_games + g.rated::int, games = games + 1,
      wins = wins + (s = 0)::int, losses = losses + (s = 1)::int, draws = draws + (s = 0.5)::int
      where user_id = g.black and category = g.category;
    if g.rated then
      insert into public.rating_history (user_id, category, rating, game_id)
      values (g.white, g.category, rw.rating + dw, g.id), (g.black, g.category, rb.rating + db, g.id);
    end if;
  end if;
  update public.games set status = 'finished', winner = p_winner, reason = p_reason, finished_at = clock_timestamp(),
    draw_offer = null, white_delta = dw, black_delta = db, white_ms = g.white_ms, black_ms = g.black_ms
    where id = g.id returning * into g;
  delete from private.positions where game_id = g.id;
  return g;
end $$;

-- Restzeit des Spielers am Zug (null = ohne Limit). Die Uhr läuft ab dem 3. Halbzug.
create or replace function private.remaining(g public.games) returns numeric language sql volatile as $$
  select case when g.base_ms is null then null else
    (case when g.ply % 2 = 0 then g.white_ms else g.black_ms end)
    - case when g.ply >= 2 then extract(epoch from clock_timestamp() - g.turn_started_at) * 1000 else 0 end end
$$;

-- Überfällige Partien abschließen (Zeit abgelaufen / nie begonnen)
create or replace function private.settle(g public.games) returns public.games
language plpgsql security definer set search_path = '' as $$
declare stm text := case when g.ply % 2 = 0 then 'w' else 'b' end; opp text := case when g.ply % 2 = 0 then 'b' else 'w' end;
begin
  if g.status <> 'active' then return g; end if;
  if g.ply < 2 then
    if g.base_ms is not null and g.turn_started_at < clock_timestamp() - interval '60 seconds' then
      update public.games set status = 'aborted', reason = 'not_started', finished_at = clock_timestamp() where id = g.id returning * into g;
    end if;
    return g;
  end if;
  if private.remaining(g) <= 0 then
    if stm = 'w' then g.white_ms := 0; else g.black_ms := 0; end if;
    if private.can_mate(g.fen, opp) then return private.finish(g, opp, 'timeout');
    else return private.finish(g, null, 'timeout_insufficient'); end if;
  end if;
  return g;
end $$;

create or replace function private.lock_my_game(p_game uuid) returns public.games
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); g public.games;
begin
  select * into g from public.games where id = p_game for update;
  if g.id is null then raise exception 'game_not_found'; end if;
  if not coalesce(u = g.white, false) and not coalesce(u = g.black, false) then raise exception 'not_your_game'; end if;
  return g;
end $$;

-- ───────────────────────────── Konten & Profile ─────────────────────────────

create or replace function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u text := new.raw_user_meta_data ->> 'username'; i int := 0;
begin
  if u is null or u !~ '^[A-Za-z0-9_]{3,20}$' then u := 'Spieler_' || floor(random() * 900000 + 100000)::text; end if;
  while exists (select 1 from public.profiles where lower(username) = lower(u)) loop
    u := left(u, 14) || '_' || floor(random() * 9000 + 1000)::text; i := i + 1; exit when i > 20;
  end loop;
  insert into public.profiles (id, username) values (new.id, u);
  return new;
end $$;
drop trigger if exists chessnova_new_user on auth.users;
create trigger chessnova_new_user after insert on auth.users for each row execute function private.handle_new_user();

create or replace function public.username_available(p_name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select p_name ~ '^[A-Za-z0-9_]{3,20}$' and not exists (select 1 from public.profiles where lower(username) = lower(p_name))
$$;

create or replace function public.get_profile(p_user uuid default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me(); p public.profiles; seen timestamptz;
begin
  select * into p from public.profiles where id = coalesce(p_user, me);
  if p.id is null then raise exception 'player_not_found'; end if;
  select last_seen into seen from public.presence where user_id = p.id;
  return to_jsonb(p) || jsonb_build_object(
    'ratings', coalesce((select jsonb_agg(to_jsonb(r) - 'user_id' order by r.games desc) from public.ratings r where r.user_id = p.id), '[]'::jsonb),
    'online', (p.show_online or p.id = me) and coalesce(seen > clock_timestamp() - interval '50 seconds', false),
    'friendship', (select jsonb_build_object('id', f.id, 'status', f.status, 'incoming', f.addressee = me) from public.friendships f
       where f.status <> 'removed' and least(f.requester, f.addressee) = least(me, p.id) and greatest(f.requester, f.addressee) = greatest(me, p.id)));
end $$;

create or replace function public.update_profile(p_username text default null, p_avatar text default null, p_board text default null, p_pieces text default null,
  p_show_online boolean default null, p_allow_spectate boolean default null, p_allow_requests boolean default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  if p_username is not null and p_username !~ '^[A-Za-z0-9_]{3,20}$' then raise exception 'invalid_username'; end if;
  begin
    update public.profiles set username = coalesce(p_username, username), avatar = coalesce(p_avatar, avatar),
      board_skin = coalesce(p_board, board_skin), piece_set = coalesce(p_pieces, piece_set), show_online = coalesce(p_show_online, show_online),
      allow_spectate = coalesce(p_allow_spectate, allow_spectate), allow_requests = coalesce(p_allow_requests, allow_requests) where id = me;
  exception when unique_violation then raise exception 'username_taken';
            when check_violation then raise exception 'invalid_profile'; end;
  return public.get_profile(me);
end $$;

create or replace function public.delete_account() returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); g public.games;
begin
  for g in select * from public.games where status = 'active' and u in (white, black) for update loop
    perform private.finish(g, case when g.white = u then 'b' else 'w' end, 'resign');
  end loop;
  delete from auth.users where id = u;
end $$;

create or replace function public.heartbeat() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); g public.games; active uuid;
begin
  insert into public.presence values (u, clock_timestamp()) on conflict (user_id) do update set last_seen = excluded.last_seen;
  for g in select * from public.games where status = 'active' and u in (white, black) order by id for update skip locked loop
    g := private.settle(g);
    if g.status = 'active' then active := g.id; end if;
  end loop;
  update public.rooms set status = 'closed' where status = 'open' and host = u and created_at < now() - interval '6 hours';
  return jsonb_build_object('now', clock_timestamp(), 'active_game', active);
end $$;

-- ─────────────────────────────── Freunde ────────────────────────────────────

create or replace function public.search_players(p_query text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me(); q text := replace(replace(replace(trim(p_query), '\', '\\'), '%', '\%'), '_', '\_');
begin
  if length(trim(p_query)) < 2 then return '[]'::jsonb; end if;
  return coalesce((select jsonb_agg(x) from (
    select p.id, p.username, p.avatar, coalesce((select max(r.rating) from public.ratings r where r.user_id = p.id and r.rated_games > 0), 1200) as rating,
      (select f.status from public.friendships f where f.status <> 'removed' and least(f.requester, f.addressee) = least(me, p.id)
        and greatest(f.requester, f.addressee) = greatest(me, p.id)) as friendship
    from public.profiles p where p.id <> me and p.username ilike q || '%' order by length(p.username), p.username limit 20) x), '[]'::jsonb);
end $$;

create or replace function public.send_friend_request(p_user uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); f public.friendships;
begin
  if p_user = me then raise exception 'cannot_add_self'; end if;
  if not exists (select 1 from public.profiles where id = p_user) then raise exception 'player_not_found'; end if;
  select * into f from public.friendships where least(requester, addressee) = least(me, p_user) and greatest(requester, addressee) = greatest(me, p_user) for update;
  if f.status = 'accepted' then return 'accepted'; end if;
  if f.status = 'pending' then
    if f.addressee = me then update public.friendships set status = 'accepted' where id = f.id; return 'accepted'; end if;
    return 'pending';
  end if;
  if not (select allow_requests from public.profiles where id = p_user) then raise exception 'requests_disabled'; end if;
  if (select count(*) from public.friendships where requester = me and status = 'pending') >= 50 then raise exception 'too_many_requests'; end if;
  if f.id is not null then update public.friendships set requester = me, addressee = p_user, status = 'pending', created_at = now() where id = f.id;
  else insert into public.friendships (requester, addressee) values (me, p_user) on conflict do nothing; end if;
  return 'pending';
end $$;

create or replace function public.respond_friend_request(p_id uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.friendships set status = case when p_accept then 'accepted' else 'removed' end
    where id = p_id and addressee = private.me() and status = 'pending';
  if not found then raise exception 'request_not_found'; end if;
end $$;

create or replace function public.remove_friend(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  update public.friendships set status = 'removed'
    where least(requester, addressee) = least(me, p_user) and greatest(requester, addressee) = greatest(me, p_user);
end $$;

create or replace function public.friends_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return coalesce((select jsonb_agg(x order by x.online desc, lower(x.username)) from (
    select f.id as friendship_id, f.status, f.addressee = me as incoming, p.id, p.username, p.avatar,
      coalesce((select max(r.rating) from public.ratings r where r.user_id = p.id and r.rated_games > 0), 1200) as rating,
      f.status = 'accepted' and p.show_online and coalesce((select s.last_seen > clock_timestamp() - interval '50 seconds' from public.presence s where s.user_id = p.id), false) as online,
      case when f.status = 'accepted' and p.allow_spectate then (select g.id from public.games g where g.status = 'active' and p.id in (g.white, g.black)
        order by g.created_at desc limit 1) end as game_id
    from public.friendships f join public.profiles p on p.id = case when f.requester = me then f.addressee else f.requester end
    where f.status <> 'removed' and me in (f.requester, f.addressee)) x), '[]'::jsonb);
end $$;

-- ───────────────────── Räume, Einladungen, Matchmaking ──────────────────────

create or replace function private.room_json(r public.rooms) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(r) || jsonb_build_object('host_player', private.player_json(r.host, private.category(r.base_ms, r.inc_ms)),
    'guest_player', private.player_json(coalesce(r.guest, r.invited), private.category(r.base_ms, r.inc_ms)))
$$;

create or replace function public.create_room(p_base int, p_inc int, p_rated boolean, p_color text default 'r', p_invite uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); r public.rooms; c text; alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; i int; bytes bytea;
begin
  perform private.check_time(p_base, p_inc);
  if p_invite is not null and not private.are_friends(me, p_invite) then raise exception 'not_friends'; end if;
  update public.rooms set status = 'closed' where host = me and status = 'open';
  loop
    bytes := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); c := '';
    foreach i in array array[0,1,2,3,4,5] loop c := c || substr(alphabet, get_byte(bytes, i) % 31 + 1, 1); end loop;
    begin
      insert into public.rooms (code, host, invited, base_ms, inc_ms, rated, host_color)
      values (c, me, p_invite, p_base, p_inc, coalesce(p_rated, false) and p_base is not null, coalesce(p_color, 'r')) returning * into r;
      exit;
    exception when unique_violation then null; end;
  end loop;
  return private.room_json(r);
end $$;

create or replace function public.get_room(p_room uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me(); r public.rooms;
begin
  select * into r from public.rooms where id = p_room and (me in (host, guest) or me = invited);
  if r.id is null then raise exception 'room_not_found'; end if;
  return private.room_json(r);
end $$;

create or replace function public.join_room(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); r public.rooms;
begin
  select * into r from public.rooms where code = upper(trim(p_code)) order by (status = 'open') desc, created_at desc limit 1 for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if me in (r.host, r.guest) and r.status in ('open','started') then return private.room_json(r); end if;
  if r.status <> 'open' then raise exception 'room_closed'; end if;
  if r.guest is not null then raise exception 'room_full'; end if;
  if r.invited is not null and r.invited <> me then raise exception 'room_not_for_you'; end if;
  update public.rooms set guest = me, guest_ready = false where id = r.id returning * into r;
  return private.room_json(r);
end $$;

create or replace function public.set_ready(p_room uuid, p_ready boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); r public.rooms; white_host boolean;
begin
  select * into r from public.rooms where id = p_room and me in (host, guest) for update;
  if r.id is null then raise exception 'room_not_found'; end if;
  if r.status <> 'open' then return private.room_json(r); end if;
  update public.rooms set host_ready = case when me = host then p_ready else host_ready end,
    guest_ready = case when me = guest then p_ready else guest_ready end where id = r.id returning * into r;
  if r.host_ready and r.guest_ready and r.guest is not null then
    white_host := case r.host_color when 'w' then true when 'b' then false else random() < 0.5 end;
    update public.rooms set status = 'started', game_id = private.start_game(case when white_host then r.host else r.guest end,
      case when white_host then r.guest else r.host end, r.base_ms, r.inc_ms, r.rated) where id = r.id returning * into r;
  end if;
  return private.room_json(r);
end $$;

create or replace function public.leave_room(p_room uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  update public.rooms set status = case when me = host then 'closed' when me = invited then 'declined' else status end,
    guest = case when me = guest then null else guest end, guest_ready = false
    where id = p_room and status = 'open' and (me = host or me = guest or me = invited);
end $$;

create or replace function public.my_invites() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.room_json(r) order by r.created_at desc), '[]'::jsonb) from public.rooms r
  where r.invited = private.me() and r.status = 'open' and r.guest is null and r.created_at > now() - interval '30 minutes'
$$;

-- Wird alle ~2 s aufgerufen, solange gesucht wird. Liefert game_id, sobald gepaart.
create or replace function public.find_match(p_base int, p_inc int, p_rated boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); mine private.queue; o private.queue; gid uuid; cat text := private.category(p_base, p_inc); rt int; rated boolean := coalesce(p_rated, false) and p_base is not null;
begin
  perform private.check_time(p_base, p_inc);
  perform pg_advisory_xact_lock(7364501);
  select * into mine from private.queue where user_id = me for update;
  if mine.game_id is not null then
    delete from private.queue where user_id = me;
    if exists (select 1 from public.games where id = mine.game_id and status = 'active') then return jsonb_build_object('game_id', mine.game_id); end if;
    mine := null;
  end if;
  if exists (select 1 from public.games where status = 'active' and base_ms is not null and me in (white, black)) then raise exception 'already_playing'; end if;
  select coalesce((select rating from public.ratings where user_id = me and category = cat), 1200) into rt;
  if mine.user_id is null or mine.base_ms is distinct from p_base or mine.inc_ms <> p_inc or mine.rated <> rated or mine.seen_at < clock_timestamp() - interval '15 seconds' then
    insert into private.queue (user_id, base_ms, inc_ms, rated, rating) values (me, p_base, p_inc, rated, rt)
    on conflict (user_id) do update set base_ms = excluded.base_ms, inc_ms = excluded.inc_ms, rated = excluded.rated, rating = excluded.rating,
      joined_at = clock_timestamp(), seen_at = clock_timestamp(), game_id = null returning * into mine;
  else
    update private.queue set seen_at = clock_timestamp() where user_id = me returning * into mine;
  end if;
  -- Ratingfenster wächst mit der Wartezeit: 150 Punkte + 25 pro Sekunde
  select * into o from private.queue q where q.user_id <> me and q.game_id is null and q.seen_at > clock_timestamp() - interval '8 seconds'
    and q.base_ms is not distinct from p_base and q.inc_ms = p_inc and q.rated = mine.rated
    and abs(q.rating - rt) <= 150 + 25 * extract(epoch from clock_timestamp() - least(q.joined_at, mine.joined_at))
    order by abs(q.rating - rt), q.joined_at limit 1;
  if o.user_id is not null then
    if random() < 0.5 then gid := private.start_game(me, o.user_id, p_base, p_inc, rated);
    else gid := private.start_game(o.user_id, me, p_base, p_inc, rated); end if;
    update private.queue set game_id = gid where user_id = o.user_id;
    delete from private.queue where user_id = me;
    return jsonb_build_object('game_id', gid);
  end if;
  return jsonb_build_object('game_id', null, 'waiting', (select count(*) from private.queue where game_id is null and seen_at > clock_timestamp() - interval '8 seconds'));
end $$;

-- Liefert game_id, falls im selben Moment schon gepaart wurde.
create or replace function public.cancel_match() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare gid uuid;
begin
  delete from private.queue where user_id = private.me() returning game_id into gid;
  return jsonb_build_object('game_id', gid);
end $$;

-- ─────────────────────────────── Partien ────────────────────────────────────

create or replace function public.get_game(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := private.me(); g public.games;
begin
  select * into g from public.games where id = p_game;
  if g.id is null then raise exception 'game_not_found'; end if;
  if not (coalesce(me in (g.white, g.black), false) or g.status = 'finished' or private.can_watch(me, g.white, g.black)) then raise exception 'not_allowed'; end if;
  if g.status = 'active' then
    select * into g from public.games where id = p_game for update;
    g := private.settle(g);
  end if;
  return private.game_json(g);
end $$;

create or replace function public.make_move(p_game uuid, p_ply int, p_uci text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text; m record; rem numeric; spent int; reps int;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  g := private.settle(g);
  if g.status <> 'active' then return private.game_json(g); end if;
  -- Doppelt gesendeter Zug (nach Verbindungsabbruch): einfach Stand zurückgeben
  if p_ply = g.ply - 1 and g.moves[g.ply] = p_uci then return private.game_json(g); end if;
  if p_ply <> g.ply then raise exception 'out_of_sync'; end if;
  if (g.ply % 2 = 0) <> (my = 'w') then raise exception 'not_your_turn'; end if;
  select * into m from private.chess_move(g.fen, p_uci);
  if not m.ok then raise exception 'illegal_move'; end if;

  rem := private.remaining(g);
  spent := least(extract(epoch from clock_timestamp() - g.turn_started_at) * 1000, 2000000000)::int;
  if rem is not null and g.ply >= 2 then
    if my = 'w' then g.white_ms := rem::int + g.inc_ms; else g.black_ms := rem::int + g.inc_ms; end if;
  end if;
  update public.games set fen = m.fen, ply = ply + 1, moves = moves || p_uci, move_ms = move_ms || spent,
    white_ms = g.white_ms, black_ms = g.black_ms, turn_started_at = clock_timestamp(),
    draw_offer = case when draw_offer = my then draw_offer end where id = g.id returning * into g;
  insert into private.positions (game_id, key) values (g.id, m.key) on conflict (game_id, key) do update set n = private.positions.n + 1 returning n into reps;

  if not m.has_move then
    if m.in_check then g := private.finish(g, my, 'checkmate'); else g := private.finish(g, null, 'stalemate'); end if;
  elsif m.insufficient then g := private.finish(g, null, 'insufficient');
  elsif reps >= 3 then g := private.finish(g, null, 'threefold');
  elsif m.halfmoves >= 100 then g := private.finish(g, null, 'fifty');
  end if;
  return private.game_json(g);
end $$;

create or replace function public.resign_game(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  g := private.settle(g);
  if g.status = 'active' then
    if g.ply < 2 then update public.games set status = 'aborted', reason = 'aborted', finished_at = clock_timestamp() where id = g.id returning * into g;
    else g := private.finish(g, case my when 'w' then 'b' else 'w' end, 'resign'); end if;
  end if;
  return private.game_json(g);
end $$;

create or replace function public.offer_draw(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  g := private.settle(g);
  if g.status = 'active' then
    if g.ply < 2 then raise exception 'too_early'; end if;
    if g.draw_offer is not null and g.draw_offer <> my then g := private.finish(g, null, 'agreement');
    elsif g.draw_offer is null then
      if g.draw_offer_ply is not null and g.ply - g.draw_offer_ply < 6 then raise exception 'draw_offer_too_soon'; end if;
      update public.games set draw_offer = my, draw_offer_ply = ply where id = g.id returning * into g;
    end if;
  end if;
  return private.game_json(g);
end $$;

create or replace function public.respond_draw(p_game uuid, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  g := private.settle(g);
  if g.status = 'active' and g.draw_offer is not null and g.draw_offer <> my then
    if p_accept then g := private.finish(g, null, 'agreement');
    else update public.games set draw_offer = null where id = g.id returning * into g; end if;
  end if;
  return private.game_json(g);
end $$;

-- Sieg beanspruchen, wenn der Gegner am Zug ist und seit 90 s keine Verbindung hat
create or replace function public.claim_abandoned(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text; seen timestamptz;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  g := private.settle(g);
  if g.status = 'active' then
    select last_seen into seen from public.presence where user_id = case my when 'w' then g.black else g.white end;
    if greatest(coalesce(seen, g.created_at), g.turn_started_at) > clock_timestamp() - interval '90 seconds' or (g.ply % 2 = 0) = (my = 'w') then raise exception 'opponent_not_gone'; end if;
    if g.ply < 2 then update public.games set status = 'aborted', reason = 'not_started', finished_at = clock_timestamp() where id = g.id returning * into g;
    else g := private.finish(g, my, 'abandoned'); end if;
  end if;
  return private.game_json(g);
end $$;

create or replace function public.offer_rematch(p_game uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.games; my text;
begin
  g := private.lock_my_game(p_game);
  my := case when g.white = auth.uid() then 'w' else 'b' end;
  if g.status = 'active' then raise exception 'game_still_active'; end if;
  if g.white is null or g.black is null then raise exception 'player_not_found'; end if;
  if g.rematch_id is null then
    if g.rematch_offer is not null and g.rematch_offer <> my then
      update public.games set rematch_id = private.start_game(g.black, g.white, g.base_ms, g.inc_ms, g.rated) where id = g.id returning * into g;
    else update public.games set rematch_offer = my where id = g.id returning * into g; end if;
  end if;
  return private.game_json(g);
end $$;

create or replace function public.game_history(p_user uuid default null, p_limit int default 50, p_before timestamptz default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.game_json(g) order by g.created_at desc), '[]'::jsonb) from (
    select * from public.games where status = 'finished' and coalesce(p_user, private.me()) in (white, black) and private.me() is not null
      and (p_before is null or created_at < p_before) order by created_at desc limit least(greatest(p_limit, 1), 100)) g
$$;

create or replace function public.leaderboard(p_category text, p_limit int default 100) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.me();
begin
  return jsonb_build_object(
    'top', coalesce((select jsonb_agg(x) from (select rank() over (order by r.rating desc) as rank, p.id, p.username, p.avatar, r.rating, r.peak, r.games, r.wins, r.losses, r.draws
      from public.ratings r join public.profiles p on p.id = r.user_id where r.category = p_category and r.rated_games > 0
      order by r.rating desc, p.username limit least(greatest(p_limit, 1), 100)) x), '[]'::jsonb),
    'me', (select jsonb_build_object('rating', r.rating, 'games', r.games, 'rank', 1 + (select count(*) from public.ratings o where o.category = p_category and o.rated_games > 0 and o.rating > r.rating))
      from public.ratings r where r.user_id = me and r.category = p_category and r.rated_games > 0),
    'total', (select count(*) from public.ratings where category = p_category and rated_games > 0));
end $$;

-- ───────────────────────── Zugriffsrechte (RLS) ─────────────────────────────

alter table public.profiles       enable row level security;
alter table public.ratings        enable row level security;
alter table public.presence       enable row level security;
alter table public.games          enable row level security;
alter table public.rating_history enable row level security;
alter table public.rooms          enable row level security;
alter table public.friendships    enable row level security;
alter table public.user_data      enable row level security;
alter table public.saved_games    enable row level security;

revoke all on public.profiles, public.ratings, public.presence, public.games, public.rating_history, public.rooms, public.friendships, public.user_data, public.saved_games from anon, authenticated;
grant select on public.profiles, public.ratings, public.games, public.rating_history, public.rooms, public.friendships to authenticated;
grant select, insert, update, delete on public.user_data, public.saved_games to authenticated;

drop policy if exists read_profiles on public.profiles;
create policy read_profiles on public.profiles for select to authenticated using (true);
drop policy if exists read_ratings on public.ratings;
create policy read_ratings on public.ratings for select to authenticated using (true);
drop policy if exists read_rating_history on public.rating_history;
create policy read_rating_history on public.rating_history for select to authenticated using (true);
drop policy if exists read_games on public.games;
create policy read_games on public.games for select to authenticated
  using ((select auth.uid()) = white or (select auth.uid()) = black or status = 'finished' or private.can_watch((select auth.uid()), white, black));
drop policy if exists read_rooms on public.rooms;
create policy read_rooms on public.rooms for select to authenticated
  using ((select auth.uid()) = host or (select auth.uid()) = guest or (select auth.uid()) = invited);
drop policy if exists read_friendships on public.friendships;
create policy read_friendships on public.friendships for select to authenticated
  using ((select auth.uid()) = requester or (select auth.uid()) = addressee);
drop policy if exists own_user_data on public.user_data;
create policy own_user_data on public.user_data for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists own_saved_games on public.saved_games;
create policy own_saved_games on public.saved_games for all to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- can_watch wird aus einer RLS-Regel aufgerufen, daher braucht authenticated Zugriff auf genau diese Funktion.
revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_watch(uuid, uuid, uuid) to authenticated;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig, p.proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in
    ('username_available','get_profile','update_profile','delete_account','heartbeat','search_players','send_friend_request','respond_friend_request','remove_friend','friends_overview',
     'create_room','get_room','join_room','set_ready','leave_room','my_invites','find_match','cancel_match','get_game','make_move','resign_game','offer_draw','respond_draw',
     'claim_abandoned','offer_rematch','game_history','leaderboard') loop
    execute format('revoke all on function %s from public, anon', f.sig);
    execute format('grant execute on function %s to authenticated', f.sig);
    if f.proname = 'username_available' then execute format('grant execute on function %s to anon', f.sig); end if;
  end loop;
end $$;

-- ─────────────────────────────── Echtzeit ───────────────────────────────────
do $$
declare t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then create publication supabase_realtime; end if;
  foreach t in array array['games','rooms','friendships'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';
