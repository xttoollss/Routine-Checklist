-- Routine Checklist. Run in the Supabase SQL editor of the TermX project. Safe to run again.
-- Only adds tables that start with rc_. Uses public.is_member() from the Daily Report.

create table if not exists public.rc_locations(
  id uuid primary key default gen_random_uuid(),
  name text not null check(name = btrim(name) and length(name) between 1 and 40),
  created_at timestamptz not null default clock_timestamp());
create unique index if not exists rc_locations_name on public.rc_locations(lower(name));

-- weekday: 1 = Monday to 7 = Sunday. month_week: 1 to 4, or -1 = last.
create table if not exists public.rc_reminders(
  id uuid primary key default gen_random_uuid(),
  location_id uuid not null references public.rc_locations on delete cascade,
  name text not null check(name = btrim(name) and length(name) between 1 and 120),
  category text not null check(category in('daily','weekly','monthly')),
  weekday smallint check(weekday between 1 and 7),
  month_day smallint check(month_day between 1 and 31),
  month_week smallint check(month_week in(1,2,3,4,-1)),
  active boolean not null default true,
  protected boolean not null default false,
  created_at timestamptz not null default clock_timestamp(),
  constraint rc_one_schedule check(case when category = 'monthly' and month_day is not null
    then weekday is null and month_week is null
    when category = 'monthly' then weekday is not null and month_week is not null
    else weekday is not null and month_day is null and month_week is null end));
-- category is the schedule type (daily, weekly, monthly). kind is the category shown in the form.
alter table public.rc_reminders add column if not exists kind text not null default 'operation' check(kind in('operation','maintenance','compliance'));
alter table public.rc_reminders add column if not exists task_time time;
create index if not exists rc_reminders_location on public.rc_reminders(location_id);

-- The ticks of today only
create table if not exists public.rc_ticks(
  reminder_id uuid references public.rc_reminders on delete cascade,
  day date,
  primary key(reminder_id, day));

-- The checklist day starts at 07:00 Malaysia time
create or replace function public.rc_today() returns date language sql stable set search_path = ''
as $$ select ((now() at time zone 'Asia/Kuala_Lumpur') - interval '7 hours')::date $$;

-- No history: a tick on a new day removes the ticks of earlier days
create or replace function public.rc_clean() returns trigger language plpgsql security definer set search_path = ''
as $$ begin delete from public.rc_ticks where day < public.rc_today(); return null; end $$;
drop trigger if exists rc_clean on public.rc_ticks;
create trigger rc_clean after insert on public.rc_ticks for each statement execute function public.rc_clean();

-- Deleting a location also deletes its reminders, so it is refused when one of them is protected
create or replace function public.rc_has_protected(loc uuid) returns boolean language sql stable security definer set search_path = ''
as $$ select exists(select 1 from public.rc_reminders where location_id = loc and protected) $$;

alter table public.rc_locations enable row level security;
alter table public.rc_reminders enable row level security;
alter table public.rc_ticks enable row level security;
revoke all on public.rc_locations, public.rc_reminders, public.rc_ticks from anon, authenticated;
grant select, insert, update, delete on public.rc_locations, public.rc_reminders to authenticated;
grant select, insert, delete on public.rc_ticks to authenticated;

drop policy if exists rc_read on public.rc_locations;
drop policy if exists rc_add on public.rc_locations;
drop policy if exists rc_edit on public.rc_locations;
drop policy if exists rc_delete on public.rc_locations;
create policy rc_read on public.rc_locations for select to authenticated using((select public.is_member()));
create policy rc_add on public.rc_locations for insert to authenticated with check((select public.is_member()));
create policy rc_edit on public.rc_locations for update to authenticated using((select public.is_member())) with check((select public.is_member()));
create policy rc_delete on public.rc_locations for delete to authenticated using((select public.is_member()) and not public.rc_has_protected(id));

drop policy if exists rc_read on public.rc_reminders;
drop policy if exists rc_add on public.rc_reminders;
drop policy if exists rc_edit on public.rc_reminders;
drop policy if exists rc_delete on public.rc_reminders;
create policy rc_read on public.rc_reminders for select to authenticated using((select public.is_member()));
create policy rc_add on public.rc_reminders for insert to authenticated with check((select public.is_member()) and not protected);
create policy rc_edit on public.rc_reminders for update to authenticated using((select public.is_member()) and not protected) with check(not protected);
create policy rc_delete on public.rc_reminders for delete to authenticated using((select public.is_member()) and not protected);

drop policy if exists rc_read on public.rc_ticks;
drop policy if exists rc_add on public.rc_ticks;
drop policy if exists rc_delete on public.rc_ticks;
create policy rc_read on public.rc_ticks for select to authenticated using((select public.is_member()));
create policy rc_add on public.rc_ticks for insert to authenticated with check((select public.is_member()) and day = (select public.rc_today()));
create policy rc_delete on public.rc_ticks for delete to authenticated using((select public.is_member()));

-- Two empty locations to start with
insert into public.rc_locations(name) select v from unnest(array['Terminal 1','Terminal 2']) v
where not exists(select 1 from public.rc_locations);
notify pgrst, 'reload schema';
