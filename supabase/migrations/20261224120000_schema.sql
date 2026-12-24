-- Postmarked schema.
-- Rule of thumb: the browser may read its own rows and edit its own display name.
-- Everything about playing goes through the "game" Edge Function, which uses service_role.

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null,
  created_at timestamptz not null default now(),
  -- No "@" allowed, so nobody publishes an email address by accident.
  constraint display_name_shape check (
    char_length(display_name) between 2 and 20
    and display_name ~ '^[[:alnum:]]([[:alnum:]._'' -]*[[:alnum:]])?$'
    and display_name !~ '\s\s'
  )
);
create unique index profiles_display_name_key on public.profiles (lower(display_name));

create table public.locations (
  id bigint generated always as identity primary key,
  image_id text not null unique,
  lat double precision not null check (lat between -90 and 90),
  lng double precision not null check (lng between -180 and 180),
  country_code text not null,
  country text not null,
  continent text not null,
  captured_at timestamptz,
  broken_at timestamptz,
  created_at timestamptz not null default now()
);
create index locations_usable on public.locations (country_code) where broken_at is null;

create table public.sets (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('daily', 'practice')),
  day date unique,
  slug text unique,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((kind = 'daily') = (day is not null))
);

create table public.set_slots (
  set_id uuid not null references public.sets (id) on delete cascade,
  position smallint not null check (position between 1 and 5),
  location_id bigint not null references public.locations (id),
  primary key (set_id, position)
);
create index set_slots_location on public.set_slots (location_id);

create table public.games (
  id uuid primary key default gen_random_uuid(),
  set_id uuid not null references public.sets (id) on delete cascade,
  mode text not null check (mode in ('daily', 'practice', 'chain')),
  user_id uuid references public.profiles (id) on delete cascade,
  guest_hash text,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  total integer,
  check (num_nonnulls(user_id, guest_hash) = 1),
  check (mode = 'practice' or user_id is not null),
  -- One attempt per account at any set, which covers Daily Post and Chain Letter.
  constraint one_attempt_per_account unique (user_id, set_id)
);
create index games_set on public.games (set_id) where finished_at is not null;

create table public.rounds (
  game_id uuid not null references public.games (id) on delete cascade,
  position smallint not null check (position between 1 and 5),
  clues smallint not null default 0 check (clues between 0 and 2),
  location_id bigint references public.locations (id),
  guess_lat double precision check (guess_lat between -90 and 90),
  guess_lng double precision check (guess_lng between -180 and 180),
  distance_km double precision check (distance_km >= 0),
  score integer check (score between 0 and 1000),
  guessed_at timestamptz,
  primary key (game_id, position),
  check (num_nulls(location_id, guess_lat, guess_lng, distance_km, score, guessed_at) in (0, 6))
);

-- Row level security ---------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.locations enable row level security;
alter table public.sets enable row level security;
alter table public.set_slots enable row level security;
alter table public.games enable row level security;
alter table public.rounds enable row level security;

revoke all on all tables in schema public from anon, authenticated;
grant select, insert, update, delete on all tables in schema public to service_role;

grant select on public.profiles, public.games, public.rounds to authenticated;
grant insert (id, display_name), update (display_name) on public.profiles to authenticated;

create policy "read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "create own profile" on public.profiles
  for insert to authenticated with check (id = (select auth.uid()));
create policy "rename own profile" on public.profiles
  for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "read own games" on public.games
  for select to authenticated using (user_id = (select auth.uid()));
create policy "read own rounds" on public.rounds
  for select to authenticated using (
    exists (select 1 from public.games g where g.id = game_id and g.user_id = (select auth.uid()))
  );
-- locations, sets and set_slots have no policies: only service_role gets in.

-- Functions, all for service_role only --------------------------------------

-- Random usable locations, from different countries for as long as that is possible.
create function public.pick_locations(p_count integer, p_exclude bigint[], p_countries text[])
returns setof bigint language sql volatile set search_path = '' as $$
  select id from (
    select id, r,
      row_number() over (partition by country_code order by r)
        + case when country_code = any (p_countries) then 1000 else 0 end as turn
    from (select id, country_code, random() as r from public.locations
          where broken_at is null and not (id = any (p_exclude))) l
  ) ranked
  order by turn, r
  limit p_count
$$;

create function public.create_set(p_kind text, p_day date, p_user uuid)
returns uuid language plpgsql set search_path = '' as $$
declare
  v_set uuid;
  v_recent bigint[];
  v_picked bigint[];
begin
  insert into public.sets (kind, day, created_by) values (p_kind, p_day, p_user)
    on conflict (day) do nothing returning id into v_set;
  if v_set is null then
    -- Someone else opened today's post first. The conflict waited for them to commit.
    select id into v_set from public.sets where day = p_day;
    return v_set;
  end if;

  if p_kind = 'daily' then
    -- Do not repeat a location that was in Daily Post during the last 120 days.
    select coalesce(array_agg(sl.location_id), '{}') into v_recent
      from public.set_slots sl join public.sets s on s.id = sl.set_id
      where s.kind = 'daily' and s.day > p_day - 120;
  else
    -- Keep today's Daily Post out of practice.
    select coalesce(array_agg(sl.location_id), '{}') into v_recent
      from public.set_slots sl join public.sets s on s.id = sl.set_id
      where s.day = (now() at time zone 'utc')::date;
  end if;

  select array_agg(x) into v_picked from public.pick_locations(5, v_recent, '{}') x;
  if coalesce(cardinality(v_picked), 0) < 5 then
    select array_agg(x) into v_picked from public.pick_locations(5, '{}', '{}') x;
  end if;
  if coalesce(cardinality(v_picked), 0) < 5 then
    raise exception 'pool_empty';
  end if;

  insert into public.set_slots (set_id, position, location_id)
    select v_set, ord, loc from unnest(v_picked) with ordinality as t (loc, ord);
  return v_set;
end $$;

create function public.start_game(p_set uuid, p_mode text, p_user uuid, p_guest_hash text)
returns uuid language plpgsql set search_path = '' as $$
declare v_game uuid;
begin
  insert into public.games (set_id, mode, user_id, guest_hash)
    values (p_set, p_mode, p_user, p_guest_hash) returning id into v_game;
  insert into public.rounds (game_id, position) select v_game, generate_series(1, 5);
  return v_game;
end $$;

-- Stores a guess exactly once. Returns false when it was too late, out of order, or
-- when the clues or the location changed since the score was worked out.
create function public.record_guess(
  p_game uuid, p_position integer, p_location bigint, p_clues integer,
  p_lat double precision, p_lng double precision, p_distance double precision, p_score integer
) returns boolean language plpgsql set search_path = '' as $$
begin
  perform 1 from public.games where id = p_game for update;
  update public.rounds r set
      location_id = p_location, guess_lat = p_lat, guess_lng = p_lng,
      distance_km = p_distance, score = p_score, guessed_at = now()
    where r.game_id = p_game and r.position = p_position
      and r.guessed_at is null and r.clues = p_clues
      and not exists (select 1 from public.rounds e
        where e.game_id = p_game and e.position < p_position and e.guessed_at is null)
      and exists (select 1 from public.games g join public.set_slots s on s.set_id = g.set_id
        where g.id = p_game and s.position = p_position and s.location_id = p_location);
  if not found then return false; end if;

  update public.games g set finished_at = now(),
      total = (select sum(score) from public.rounds where game_id = p_game)
    where g.id = p_game
      and not exists (select 1 from public.rounds where game_id = p_game and guessed_at is null);
  return true;
end $$;

-- Replaces a location in a set, once, for everybody who has not guessed it yet.
create function public.swap_slot(p_set uuid, p_position integer, p_old bigint, p_mark_broken boolean)
returns boolean language plpgsql set search_path = '' as $$
declare v_new bigint; v_used bigint[]; v_countries text[];
begin
  perform 1 from public.sets where id = p_set for update;
  if p_mark_broken then
    update public.locations set broken_at = now() where id = p_old and broken_at is null;
  end if;
  if not exists (select 1 from public.set_slots
      where set_id = p_set and position = p_position and location_id = p_old) then
    return true; -- already replaced by an earlier report
  end if;
  select array_agg(s.location_id), array_agg(l.country_code) into v_used, v_countries
    from public.set_slots s join public.locations l on l.id = s.location_id where s.set_id = p_set;
  select x into v_new from public.pick_locations(1, v_used, v_countries) x;
  if v_new is null then return false; end if;
  update public.set_slots set location_id = v_new where set_id = p_set and position = p_position;
  update public.rounds r set clues = 0 from public.games g
    where g.id = r.game_id and g.set_id = p_set and r.position = p_position and r.guessed_at is null;
  return true;
end $$;

-- Guest games are throwaway. Removing them keeps the free database small.
create function public.sweep_guest_games() returns void language sql set search_path = '' as $$
  delete from public.games where user_id is null and started_at < now() - interval '7 days';
  delete from public.sets s where s.kind = 'practice' and s.slug is null
    and s.created_at < now() - interval '7 days'
    and not exists (select 1 from public.games g where g.set_id = s.id);
$$;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke execute on functions from public;
