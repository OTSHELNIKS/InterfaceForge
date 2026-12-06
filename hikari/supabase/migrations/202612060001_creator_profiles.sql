-- Изолированная основа профилей Hikari. Существующие таблицы не изменяются.
-- Публикаций, загрузок и модерации эта миграция не добавляет.
create table public.hikari_creator_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  handle text not null unique
    check (handle ~ '^[a-z0-9_]{3,24}$'),
  display_name text not null
    check (char_length(btrim(display_name)) between 1 and 80),
  bio text not null default ''
    check (char_length(bio) <= 500),
  created_at timestamptz not null default now()
);

alter table public.hikari_creator_profiles enable row level security;

-- Никаких ролей или полей с персональными данными здесь нет: профиль публичный.
revoke all on table public.hikari_creator_profiles from public, anon, authenticated;
grant select on table public.hikari_creator_profiles to anon, authenticated;
grant insert (user_id, handle, display_name, bio)
  on table public.hikari_creator_profiles to authenticated;
grant update (handle, display_name, bio)
  on table public.hikari_creator_profiles to authenticated;

create policy hikari_profiles_read on public.hikari_creator_profiles
  for select to anon, authenticated using (true);
create policy hikari_profiles_insert_own on public.hikari_creator_profiles
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy hikari_profiles_update_own on public.hikari_creator_profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

comment on table public.hikari_creator_profiles is
  'Публичные профили авторов Hikari; email и полномочия здесь не хранятся.';
