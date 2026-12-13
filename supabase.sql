-- Run this in Supabase Dashboard > SQL Editor.
create table if not exists public.doodle_rooms (
  id text primary key,
  created_at timestamptz not null default now(),
  status text not null default 'waiting' check (status in ('waiting', 'active')),
  is_random boolean not null default false
);

create table if not exists public.doodle_members (
  id uuid primary key,
  room_id text not null references public.doodle_rooms(id) on delete cascade,
  nickname text not null,
  joined_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create index if not exists doodle_members_room_id_idx on public.doodle_members(room_id);
create index if not exists doodle_rooms_waiting_idx on public.doodle_rooms(is_random, status, created_at);

alter table public.doodle_rooms enable row level security;
alter table public.doodle_members enable row level security;

-- This starter app uses anonymous room access. For a public production launch,
-- add Supabase Auth, rate limits, moderation/reporting, and stricter policies.
drop policy if exists "Public can read rooms" on public.doodle_rooms;
create policy "Public can read rooms" on public.doodle_rooms for select using (true);
drop policy if exists "Public can create rooms" on public.doodle_rooms;
create policy "Public can create rooms" on public.doodle_rooms for insert with check (true);
drop policy if exists "Public can update rooms" on public.doodle_rooms;
create policy "Public can update rooms" on public.doodle_rooms for update using (true) with check (true);
drop policy if exists "Public can delete rooms" on public.doodle_rooms;
create policy "Public can delete rooms" on public.doodle_rooms for delete using (true);

drop policy if exists "Public can read members" on public.doodle_members;
create policy "Public can read members" on public.doodle_members for select using (true);
drop policy if exists "Public can join as member" on public.doodle_members;
create policy "Public can join as member" on public.doodle_members for insert with check (true);
drop policy if exists "Public can update members" on public.doodle_members;
create policy "Public can update members" on public.doodle_members for update using (true) with check (true);
drop policy if exists "Public can leave members" on public.doodle_members;
create policy "Public can leave members" on public.doodle_members for delete using (true);

-- Enable Realtime for these tables in Database > Publications if not already enabled.
alter publication supabase_realtime add table public.doodle_rooms;
alter publication supabase_realtime add table public.doodle_members;
