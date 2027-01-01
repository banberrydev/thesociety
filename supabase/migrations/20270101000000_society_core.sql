create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references auth.users (id) on delete cascade,
  theme text not null default 'muse' check (theme in ('muse', 'heiress')),
  notifications jsonb not null default '{"email":false,"product":true}'::jsonb,
  privacy jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.workspace_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  tool text not null,
  prompt text not null,
  response text not null,
  created_at timestamptz not null default now()
);
create index if not exists ai_generations_user_created_idx
  on public.ai_generations (user_id, created_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.create_society_user_records()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'display_name', ''))
  on conflict (id) do nothing;
  insert into public.user_preferences (user_id) values (new.id)
  on conflict (user_id) do nothing;
  insert into public.workspace_state (user_id) values (new.id)
  on conflict (user_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_society_user_created on auth.users;
create trigger on_society_user_created
  after insert on auth.users
  for each row execute function public.create_society_user_records();

insert into public.profiles (id, display_name)
select id, coalesce(raw_user_meta_data ->> 'display_name', '')
from auth.users on conflict (id) do nothing;
insert into public.user_preferences (user_id)
select id from auth.users on conflict (user_id) do nothing;
insert into public.workspace_state (user_id)
select id from auth.users on conflict (user_id) do nothing;

drop trigger if exists profiles_touch_updated_at on public.profiles;
create trigger profiles_touch_updated_at before update on public.profiles
  for each row execute function public.touch_updated_at();
drop trigger if exists preferences_touch_updated_at on public.user_preferences;
create trigger preferences_touch_updated_at before update on public.user_preferences
  for each row execute function public.touch_updated_at();
drop trigger if exists workspace_touch_updated_at on public.workspace_state;
create trigger workspace_touch_updated_at before update on public.workspace_state
  for each row execute function public.touch_updated_at();

alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.workspace_state enable row level security;
alter table public.ai_generations enable row level security;

create policy "Users read own profile" on public.profiles for select to authenticated
  using (id = (select auth.uid()));
create policy "Users update own profile" on public.profiles for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Users read own preferences" on public.user_preferences for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users update own preferences" on public.user_preferences for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users read own workspace" on public.workspace_state for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users insert own workspace" on public.workspace_state for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "Users update own workspace" on public.workspace_state for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "Users read own AI history" on public.ai_generations for select to authenticated
  using (user_id = (select auth.uid()));
create policy "Users insert own AI history" on public.ai_generations for insert to authenticated
  with check (user_id = (select auth.uid()));

grant select, update on public.profiles to authenticated;
grant select, update on public.user_preferences to authenticated;
grant select, insert, update on public.workspace_state to authenticated;
grant select, insert on public.ai_generations to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('society-avatars', 'society-avatars', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;
create policy "Users manage own avatar files" on storage.objects for all to authenticated
  using (bucket_id = 'society-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'society-avatars' and (storage.foldername(name))[1] = (select auth.uid())::text);
