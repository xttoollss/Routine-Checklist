-- Run on a scratch database after supabase-schema.sql (never on the live one). Rolls everything back.
begin;
insert into public.rc_reminders(id,location_id,name,category,weekday,protected)
  select '00000000-0000-0000-0000-000000000001', id, 'Locked', 'daily', 1, true from public.rc_locations where name = 'Terminal 1';
insert into public.rc_ticks values('00000000-0000-0000-0000-000000000001', public.rc_today() - 1);
set local role authenticated;
select set_config('request.jwt.claims', '{"email":"operator@daily-report.internal"}', true);
do $$
declare n int; t1 uuid := (select id from public.rc_locations where name = 'Terminal 1'); lock uuid := '00000000-0000-0000-0000-000000000001';
begin
  assert (select count(*) from public.rc_locations) = 2, 'two start locations';
  update public.rc_reminders set name = 'x' where id = lock; get diagnostics n = row_count; assert n = 0, 'protected edit';
  delete from public.rc_reminders where id = lock; get diagnostics n = row_count; assert n = 0, 'protected delete';
  delete from public.rc_locations where id = t1; get diagnostics n = row_count; assert n = 0, 'location with protected reminder';
  begin insert into public.rc_reminders(location_id,name,category,weekday,protected) values(t1,'x','daily',1,true); raise 'made a protected reminder';
  exception when insufficient_privilege then null; end;
  insert into public.rc_reminders(location_id,name,category,weekday) values(t1,'Mine','daily',1);
  begin update public.rc_reminders set protected = true where name = 'Mine'; raise 'protected own reminder';
  exception when insufficient_privilege then null; end;
  begin insert into public.rc_reminders(location_id,name,category) values(t1,'x','daily'); raise 'no schedule';
  exception when check_violation then null; end;
  begin insert into public.rc_reminders(location_id,name,category,month_day,weekday) values(t1,'x','monthly',1,1); raise 'two schedules';
  exception when check_violation then null; end;
  begin insert into public.rc_reminders(location_id,name,category,weekday) values(t1,'x','monthly',1); raise 'half schedule';
  exception when check_violation then null; end;
  begin insert into public.rc_ticks values(lock, public.rc_today() - 1); raise 'tick on another day';
  exception when insufficient_privilege then null; end;
  insert into public.rc_ticks values(lock, public.rc_today());
  assert (select count(*) from public.rc_ticks) = 1, 'old ticks are removed';
  update public.rc_locations set name = 'Renamed' where id = t1; get diagnostics n = row_count; assert n = 1, 'rename';
  delete from public.rc_locations where name = 'Terminal 2'; get diagnostics n = row_count; assert n = 1, 'delete';
end $$;
select set_config('request.jwt.claims', '{"email":"stranger@example.com"}', true);
do $$ begin
  assert (select count(*) from public.rc_locations) + (select count(*) from public.rc_reminders) + (select count(*) from public.rc_ticks) = 0, 'stranger reads';
  begin insert into public.rc_locations(name) values('x'); raise 'stranger writes'; exception when insufficient_privilege then null; end;
end $$;
set local role anon;
do $$ begin perform 1 from public.rc_locations; raise 'anon reads'; exception when insufficient_privilege then null; end $$;
rollback;
\echo policies ok
