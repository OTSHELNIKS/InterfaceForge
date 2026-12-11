-- Processed files stay private. Only the trusted image gateway can read them;
-- the database exposes metadata only after a successful moderated publication.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hikari-wallpaper-published', 'hikari-wallpaper-published', false, 10485760, array['image/jpeg']);

alter table public.hikari_wallpaper_submissions drop constraint hikari_wallpaper_submissions_status_check;
alter table public.hikari_wallpaper_submissions add constraint hikari_wallpaper_submissions_status_check
  check (status in ('draft', 'pending', 'cancelled', 'approved_private', 'rejected', 'published'));

create table public.hikari_wallpaper_publications (
  id uuid primary key references public.hikari_wallpaper_submissions(id),
  author_id uuid not null references public.hikari_creator_profiles(user_id),
  title text not null,
  description text not null,
  width integer not null check (width > 0 and width <= 4000),
  height integer not null check (height > 0 and height <= 4000),
  published_by uuid not null references auth.users(id),
  preview_path text not null,
  image_path text not null,
  published_at timestamptz not null default now(),
  unique (preview_path), unique (image_path)
);
alter table public.hikari_wallpaper_publications enable row level security;
revoke all on public.hikari_wallpaper_publications from public, anon, authenticated;
grant select (id, author_id, title, description, width, height, published_at)
  on public.hikari_wallpaper_publications to anon, authenticated;
create policy hikari_publications_read on public.hikari_wallpaper_publications
  for select to anon, authenticated using (true);

-- The caller is trusted backend code only. Recheck the role and the work under
-- a row lock: concurrent attempts can publish at most one pair of objects.
create function public.hikari_commit_wallpaper_publication(
  p_id uuid, p_moderator uuid, p_nonce uuid, p_width integer, p_height integer
) returns void language plpgsql security definer set search_path = '' as $$
declare s public.hikari_wallpaper_submissions%rowtype;
  v_prefix text := p_id::text || '/' || p_nonce::text || '/';
begin
  if not exists (select 1 from public.hikari_moderators where user_id = p_moderator) then
    raise exception 'moderator_required' using errcode = 'P0001';
  end if;
  select * into s from public.hikari_wallpaper_submissions where id = p_id for update;
  if not found or s.status <> 'approved_private' or s.author_id = p_moderator
     or p_width is null or p_height is null or p_width not between 1 and 4000 or p_height not between 1 and 4000 then
    raise exception 'publication_not_allowed' using errcode = 'P0001';
  end if;
  if (select count(*) from storage.objects o where o.bucket_id = 'hikari-wallpaper-published'
      and o.name in (v_prefix || 'preview.jpg', v_prefix || 'wallpaper.jpg')
      and o.metadata->>'mimetype' = 'image/jpeg'
      and coalesce((o.metadata->>'size')::bigint, 0) between 1 and 10485760) <> 2 then
    raise exception 'processed_files_required' using errcode = 'P0001';
  end if;
  insert into public.hikari_wallpaper_publications
    (id, author_id, title, description, width, height, published_by, preview_path, image_path)
    values (s.id, s.author_id, s.title, s.description, p_width, p_height, p_moderator,
      v_prefix || 'preview.jpg', v_prefix || 'wallpaper.jpg');
  update public.hikari_wallpaper_submissions set status = 'published' where id = p_id;
end $$;
revoke all on function public.hikari_commit_wallpaper_publication(uuid, uuid, uuid, integer, integer) from public, anon, authenticated;
grant execute on function public.hikari_commit_wallpaper_publication(uuid, uuid, uuid, integer, integer) to service_role;

-- Approved originals remain inaccessible to moderators via Storage after review.
-- A small metadata-only queue lets a moderator trigger trusted processing.
create function public.hikari_publication_queue()
returns table(id uuid, author_id uuid, title text, description text, handle text, display_name text, submitted_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.hikari_is_moderator() then raise exception 'moderator_required' using errcode = 'P0001'; end if;
  return query select s.id, s.author_id, s.title, s.description, p.handle, p.display_name, s.submitted_at
    from public.hikari_wallpaper_submissions s
    join public.hikari_creator_profiles p on p.user_id = s.author_id
    where s.status = 'approved_private' and s.author_id <> auth.uid()
    order by s.reviewed_at, s.id limit 50;
end $$;
revoke all on function public.hikari_publication_queue() from public, anon;
grant execute on function public.hikari_publication_queue() to authenticated;
