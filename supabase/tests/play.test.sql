-- One guess per round, one attempt per set, and swapping broken photos.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ann@example.com'), ('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.profiles (id, display_name) values
  ('00000000-0000-0000-0000-00000000000a', 'Ann'), ('00000000-0000-0000-0000-00000000000b', 'Bob');

create temp table s as select public.create_set('daily', '2000-01-01', null) as id;
select is(public.create_set('daily', '2000-01-01', null), (select id from s), 'everyone gets the same Daily Post');
select is((select count(*)::int from public.set_slots where set_id = (select id from s)), 5, 'it has five cards');
select is((select count(distinct l.country_code)::int from public.set_slots x join public.locations l on l.id = x.location_id
  where x.set_id = (select id from s)), 5, 'from five countries');
select is((select count(*)::int from public.set_slots a join public.set_slots b using (location_id)
  where a.set_id = (select id from s) and b.set_id = public.create_set('daily', '2000-01-02', null)), 0, 'the next day repeats none of them');

create temp table g as select public.start_game((select id from s), 'daily', '00000000-0000-0000-0000-00000000000a', null) as ann,
  public.start_game((select id from s), 'daily', '00000000-0000-0000-0000-00000000000b', null) as bob;
select throws_ok($$select public.start_game((select id from s), 'daily', '00000000-0000-0000-0000-00000000000a', null)$$,
  '23505', null, 'a second daily attempt is refused');
select throws_ok($$select public.start_game((select id from s), 'daily', null, 'hash')$$, '23514', null, 'Daily Post needs an account');

create function pg_temp.loc(p int) returns bigint language sql as $$
  select location_id from public.set_slots where set_id = (select id from s) and position = p $$;
create function pg_temp.guess(p_game uuid, p int, p_clues int, p_score int) returns boolean language sql as $$
  select public.record_guess(p_game, p, pg_temp.loc(p), p_clues, 1, 2, 300, p_score) $$;

select ok(not pg_temp.guess((select ann from g), 2, 0, 900), 'cannot skip ahead');
select ok(pg_temp.guess((select ann from g), 1, 0, 700), 'the first guess counts');
select ok(not pg_temp.guess((select ann from g), 1, 0, 1000), 'a second guess on the same card does not');
select is((select score from public.rounds where game_id = (select ann from g) and position = 1), 700, 'and the score stays');
update public.rounds set clues = 1 where game_id = (select ann from g) and position = 2;
select ok(not pg_temp.guess((select ann from g), 2, 0, 900), 'a score worked out before a clue was taken is refused');
select ok(not public.record_guess((select ann from g), 2, pg_temp.loc(3), 1, 1, 2, 300, 900), 'so is one for another location');

-- Card 2 breaks: Ann (one clue spent) and Bob both get the same replacement.
create temp table old as select pg_temp.loc(1) as one, pg_temp.loc(2) as two;
select ok(public.swap_slot((select id from s), 2, (select two from old), true), 'a broken photo is swapped');
create temp table new as select pg_temp.loc(2) as two;
select isnt((select two from new), (select two from old), 'for a different one');
select ok(public.swap_slot((select id from s), 2, (select two from old), true), 'a second report of the same photo succeeds');
select is(pg_temp.loc(2), (select two from new), 'without swapping again, so everyone sees the same photo');
select is((select clues::int from public.rounds where game_id = (select ann from g) and position = 2), 0, 'spent clues are given back');
select isnt((select broken_at from public.locations where id = (select two from old)), null, 'the photo is marked as broken');
select ok(not exists (select 1 from public.pick_locations(1000, '{}', '{}') x where x = (select two from old)), 'and never picked again');
select is((select location_id from public.rounds where game_id = (select ann from g) and position = 1), (select one from old), 'stamped cards keep their location');

select pg_temp.guess((select ann from g), p, 0, 100) from generate_series(2, 5) p;
select is((select total from public.games where id = (select ann from g)), 1100, 'the total adds up when all five are stamped');
select isnt((select finished_at from public.games where id = (select ann from g)), null, 'and the game is finished');
select is((select finished_at from public.games where id = (select bob from g)), null, 'Bob is still playing');

insert into public.games (set_id, mode, guest_hash, started_at) select id, 'practice', 'x', now() - interval '8 days' from s;
select public.sweep_guest_games();
select is_empty($$select 1 from public.games where guest_hash = 'x'$$, 'old guest games are swept away');
select * from finish();
rollback;
