-- Изолированные черновики: публикация и обработка файлов на этом этапе отключены.
create table public.hikari_wallpaper_submissions (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.hikari_creator_profiles(user_id),
  title text not null check (char_length(btrim(title)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 1000),
  status text not null default 'draft' check (status in ('draft', 'pending', 'cancelled')),
  rights_confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  submitted_at timestamptz
);
create unique index hikari_one_wallpaper_draft on public.hikari_wallpaper_submissions(author_id) where status = 'draft';
create index hikari_wallpapers_author_date on public.hikari_wallpaper_submissions(author_id, created_at desc);
alter table public.hikari_wallpaper_submissions enable row level security;
revoke all on table public.hikari_wallpaper_submissions from public, anon, authenticated;
grant select on table public.hikari_wallpaper_submissions to authenticated;
grant insert (author_id, title, description) on table public.hikari_wallpaper_submissions to authenticated;
grant update (title, description) on table public.hikari_wallpaper_submissions to authenticated;
create policy hikari_wallpaper_select_own on public.hikari_wallpaper_submissions
  for select to authenticated using (author_id = (select auth.uid()));
create policy hikari_wallpaper_insert_own on public.hikari_wallpaper_submissions
  for insert to authenticated with check (author_id = (select auth.uid()) and status = 'draft');
create policy hikari_wallpaper_update_draft on public.hikari_wallpaper_submissions
  for update to authenticated using (author_id = (select auth.uid()) and status = 'draft')
  with check (author_id = (select auth.uid()) and status = 'draft');

-- Не публичный bucket. MIME и размер ограничиваются Storage, но эти проверки
-- не подтверждают содержимое файла; серверная обработка понадобится до публикации.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('hikari-wallpaper-drafts', 'hikari-wallpaper-drafts', false, 10485760, array['image/jpeg']);
create policy hikari_wallpaper_file_read_own on storage.objects
  for select to authenticated using (
    bucket_id = 'hikari-wallpaper-drafts' and exists (
      select 1 from public.hikari_wallpaper_submissions s
      where s.author_id = (select auth.uid())
        and name = s.author_id::text || '/' || s.id::text || '/original.jpg'
    )
  );
create policy hikari_wallpaper_file_insert_draft on storage.objects
  for insert to authenticated with check (
    bucket_id = 'hikari-wallpaper-drafts' and exists (
      select 1 from public.hikari_wallpaper_submissions s
      where s.author_id = (select auth.uid()) and s.status = 'draft'
        and name = s.author_id::text || '/' || s.id::text || '/original.jpg'
    )
  );
-- Удаление только после отмены черновика; отправленный файл неизменяем.
create policy hikari_wallpaper_file_delete_cancelled on storage.objects
  for delete to authenticated using (
    bucket_id = 'hikari-wallpaper-drafts' and exists (
      select 1 from public.hikari_wallpaper_submissions s
      where s.author_id = (select auth.uid()) and s.status = 'cancelled'
        and name = s.author_id::text || '/' || s.id::text || '/original.jpg'
    )
  );

create function public.hikari_submit_wallpaper(p_id uuid, p_rights boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  submission public.hikari_wallpaper_submissions%rowtype;
  meta jsonb;
begin
  if owner_id is null or p_rights is distinct from true then
    raise exception 'rights_confirmation_required' using errcode = 'P0001';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(owner_id::text, 0));
  select * into submission from public.hikari_wallpaper_submissions
    where id = p_id and author_id = owner_id and status = 'draft' for update;
  if not found then raise exception 'draft_not_found' using errcode = 'P0001'; end if;
  if (select count(*) from public.hikari_wallpaper_submissions where author_id = owner_id and status = 'pending') >= 5 then
    raise exception 'pending_limit' using errcode = 'P0001';
  end if;
  select metadata into meta from storage.objects
    where bucket_id = 'hikari-wallpaper-drafts'
      and name = owner_id::text || '/' || p_id::text || '/original.jpg';
  if meta is null or meta->>'mimetype' is distinct from 'image/jpeg'
     or coalesce((meta->>'size')::bigint, 0) <= 0
     or coalesce((meta->>'size')::bigint, 0) > 10485760 then
    raise exception 'file_required' using errcode = 'P0001';
  end if;
  update public.hikari_wallpaper_submissions
    set status = 'pending', rights_confirmed_at = now(), submitted_at = now()
    where id = p_id and author_id = owner_id and status = 'draft';
end $$;
revoke all on function public.hikari_submit_wallpaper(uuid, boolean) from public, anon;
grant execute on function public.hikari_submit_wallpaper(uuid, boolean) to authenticated;

create function public.hikari_cancel_wallpaper_draft(p_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.hikari_wallpaper_submissions set status = 'cancelled'
    where id = p_id and author_id = auth.uid() and status = 'draft';
  if not found then raise exception 'draft_not_found' using errcode = 'P0001'; end if;
end $$;
revoke all on function public.hikari_cancel_wallpaper_draft(uuid) from public, anon;
grant execute on function public.hikari_cancel_wallpaper_draft(uuid) to authenticated;
