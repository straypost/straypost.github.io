-- Who can see and change what. Runs as the same roles the browser gets.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

insert into auth.users (id, email) values
  ('00000000-0000-0000-0000-00000000000a', 'ann@example.com'),
  ('00000000-0000-0000-0000-00000000000b', 'bob@example.com');
insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-00000000000b', 'Bob');
create temp table t as select public.create_set('practice', null, null) as set_id;
grant select on t to anon, authenticated;
select public.start_game((select set_id from t), 'practice', '00000000-0000-0000-0000-00000000000b', null);

select is((select count(*)::int from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity), 0, 'every table has row level security');
select is((select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where n.nspname = 'public' and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))),
  0, 'players cannot call any database function');

set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000a", "role": "authenticated"}';
select lives_ok($$insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-00000000000a', 'Ann')$$, 'can create own profile');
select throws_ok($$insert into public.profiles (id, display_name) values ('00000000-0000-0000-0000-00000000000c', 'Cat')$$, '42501', null, 'cannot create a profile for someone else');
select throws_ok($$update public.profiles set display_name = 'bOB'$$, '23505', null, 'names are unique whatever the capitals');
select throws_ok($$update public.profiles set display_name = 'ann@example.com'$$, '23514', null, 'an email address is not a valid name');
select throws_ok($$update public.profiles set id = '00000000-0000-0000-0000-00000000000b'$$, '42501', null, 'cannot change a profile id');
select results_eq('select display_name from public.profiles', array['Ann'], 'sees only the own profile');
update public.profiles set display_name = 'Hacked' where id = '00000000-0000-0000-0000-00000000000b';
select is_empty('select 1 from public.games', 'cannot see another player''s games');
select is_empty('select 1 from public.rounds', 'cannot see another player''s rounds');
select throws_ok('select 1 from public.locations', '42501', null, 'cannot read locations');
select throws_ok('select 1 from public.sets', '42501', null, 'cannot read sets');
select throws_ok('select 1 from public.set_slots', '42501', null, 'cannot read set slots');
select throws_ok($$insert into public.games (set_id, mode, user_id) select set_id, 'practice', auth.uid() from t$$, '42501', null, 'cannot create games directly');
select throws_ok('update public.games set total = 5000', '42501', null, 'cannot write a total');
select throws_ok('update public.rounds set score = 1000', '42501', null, 'cannot write a score');
select throws_ok('delete from public.games', '42501', null, 'cannot delete games');
select throws_ok('delete from public.profiles', '42501', null, 'cannot delete profiles');

set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000000b", "role": "authenticated"}';
select results_eq('select display_name from public.profiles', array['Bob'], 'Bob was not renamed by Ann');
select is((select count(*)::int from public.games), 1, 'Bob sees his own game');
select is((select count(*)::int from public.rounds), 5, 'Bob sees his own rounds');
select throws_ok('update public.rounds set score = 1000', '42501', null, 'Bob cannot write his own score');

set local role anon;
set local request.jwt.claims = '{"role": "anon"}';
select throws_ok('select 1 from public.profiles', '42501', null, 'guests cannot read profiles');
select throws_ok('select 1 from public.games', '42501', null, 'guests cannot read games');
select throws_ok('select 1 from public.locations', '42501', null, 'guests cannot read locations');

reset role;
delete from auth.users where id = '00000000-0000-0000-0000-00000000000b';
select is_empty($$select 1 from public.profiles where display_name = 'Bob'$$, 'deleting the account removes the profile');
select is_empty($$select 1 from public.games where user_id = '00000000-0000-0000-0000-00000000000b'$$, 'and the games');
select * from finish();
rollback;
