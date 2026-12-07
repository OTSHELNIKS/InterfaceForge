-- Ручная проверка не публикует оригинал. Назначение модераторов выполняется
-- только доверенным администратором БД, никогда клиентским приложением.
create table public.hikari_moderators (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.hikari_moderators enable row level security;
revoke all on public.hikari_moderators from public, anon, authenticated;

create function public.hikari_is_moderator() returns boolean
language sql stable security definer set search_path = '' as $$
  select auth.uid() is not null and exists (
    select 1 from public.hikari_moderators where user_id = auth.uid()
  );
$$;
revoke all on function public.hikari_is_moderator() from public, anon;
grant execute on function public.hikari_is_moderator() to authenticated;

alter table public.hikari_wallpaper_submissions
  drop constraint hikari_wallpaper_submissions_status_check;
alter table public.hikari_wallpaper_submissions
  add constraint hikari_wallpaper_submissions_status_check
    check (status in ('draft', 'pending', 'cancelled', 'approved_private', 'rejected')),
  add column moderation_note text not null default '' check (char_length(moderation_note) <= 500),
  add column reviewed_at timestamptz;

create table public.hikari_moderation_audit (
  id bigint generated always as identity primary key,
  submission_id uuid not null references public.hikari_wallpaper_submissions(id),
  moderator_id uuid not null references auth.users(id),
  decision text not null check (decision in ('approved_private', 'rejected')),
  note text not null check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
alter table public.hikari_moderation_audit enable row level security;
revoke all on public.hikari_moderation_audit from public, anon, authenticated;

-- Модератор видит только ожидающие заявки, кроме собственных.
create policy hikari_wallpaper_moderator_select on public.hikari_wallpaper_submissions
  for select to authenticated using (
    status = 'pending' and author_id <> (select auth.uid())
    and (select public.hikari_is_moderator())
  );
create policy hikari_wallpaper_file_moderator_read on storage.objects
  for select to authenticated using (
    bucket_id = 'hikari-wallpaper-drafts' and (select public.hikari_is_moderator())
    and exists (select 1 from public.hikari_wallpaper_submissions s
      where s.status = 'pending' and s.author_id <> (select auth.uid())
      and name = s.author_id::text || '/' || s.id::text || '/original.jpg')
  );

-- Заблокировать строку черновика на время транзакции вставки объекта: отмена
-- или отправка не должна обогнать проверку политики конкурентной загрузки.
create function public.hikari_can_upload_wallpaper(p_name text) returns boolean
language plpgsql volatile security definer set search_path = '' as $$
declare found_id uuid;
begin
  if auth.uid() is null then return false; end if;
  select s.id into found_id from public.hikari_wallpaper_submissions s
    where s.author_id = auth.uid() and s.status = 'draft'
      and p_name = s.author_id::text || '/' || s.id::text || '/original.jpg'
    for share;
  return found_id is not null;
end $$;
revoke all on function public.hikari_can_upload_wallpaper(text) from public, anon;
grant execute on function public.hikari_can_upload_wallpaper(text) to authenticated;
drop policy hikari_wallpaper_file_insert_draft on storage.objects;
create policy hikari_wallpaper_file_insert_draft on storage.objects
  for insert to authenticated with check (
    bucket_id = 'hikari-wallpaper-drafts' and public.hikari_can_upload_wallpaper(name)
  );

drop policy hikari_wallpaper_file_delete_cancelled on storage.objects;
create policy hikari_wallpaper_file_delete_closed on storage.objects
  for delete to authenticated using (
    bucket_id = 'hikari-wallpaper-drafts' and exists (
      select 1 from public.hikari_wallpaper_submissions s
      where s.author_id = (select auth.uid()) and s.status in ('cancelled', 'rejected')
        and name = s.author_id::text || '/' || s.id::text || '/original.jpg'
    )
  );

create function public.hikari_review_wallpaper(p_id uuid, p_decision text, p_note text)
returns void language plpgsql security definer set search_path = '' as $$
declare s public.hikari_wallpaper_submissions%rowtype;
        v_note text := pg_catalog.btrim(coalesce(p_note, ''));
begin
  if not public.hikari_is_moderator() then
    raise exception 'moderator_required' using errcode = 'P0001';
  end if;
  if p_decision is null or p_decision not in ('approved_private', 'rejected')
     or char_length(v_note) > 500 or (p_decision = 'rejected' and char_length(v_note) = 0) then
    raise exception 'invalid_decision' using errcode = 'P0001';
  end if;
  select * into s from public.hikari_wallpaper_submissions where id = p_id for update;
  if not found or s.status <> 'pending' or s.author_id = auth.uid() then
    raise exception 'review_not_allowed' using errcode = 'P0001';
  end if;
  update public.hikari_wallpaper_submissions
    set status = p_decision, moderation_note = v_note, reviewed_at = now()
    where id = p_id;
  insert into public.hikari_moderation_audit(submission_id, moderator_id, decision, note)
    values (p_id, auth.uid(), p_decision, v_note);
end $$;
revoke all on function public.hikari_review_wallpaper(uuid, text, text) from public, anon;
grant execute on function public.hikari_review_wallpaper(uuid, text, text) to authenticated;
