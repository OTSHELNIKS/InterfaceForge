-- Run as administrator after applying the publication migration in a test DB.
-- All test users, objects, and records are rolled back.
begin;
do $$
declare
  original_role text := current_user;
  author uuid := gen_random_uuid(); mod_id uuid := gen_random_uuid(); outsider uuid := gen_random_uuid();
  work uuid := gen_random_uuid(); nonce uuid := gen_random_uuid(); denied boolean;
  path text := work::text || '/' || nonce::text || '/';
begin
  insert into auth.users(id) values (author), (mod_id), (outsider);
  insert into public.hikari_creator_profiles(user_id, handle, display_name) values
    (author, 'a_' || left(replace(author::text, '-', ''), 16), 'Author'),
    (mod_id, 'm_' || left(replace(mod_id::text, '-', ''), 16), 'Moderator');
  insert into public.hikari_moderators(user_id) values (mod_id);
  insert into public.hikari_wallpaper_submissions(id, author_id, title, status) values (work, author, 'Test', 'approved_private');
  insert into storage.objects(bucket_id, name, metadata) values
    ('hikari-wallpaper-published', path || 'preview.jpg', '{"size":123,"mimetype":"image/jpeg"}'),
    ('hikari-wallpaper-published', path || 'wallpaper.jpg', '{"size":123,"mimetype":"image/jpeg"}');

  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', outsider::text, true);
  denied := false;
  begin perform * from public.hikari_publication_queue();
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'non-moderator can read queue'; end if;
  perform set_config('request.jwt.claim.sub', mod_id::text, true);
  if (select count(*) from public.hikari_publication_queue() where id = work) <> 1 then raise exception 'approved work missing from queue'; end if;
  perform set_config('role', 'anon', true);
  if (select count(*) from public.hikari_wallpaper_publications where id = work) <> 0 then raise exception 'unpublished metadata visible'; end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-published') <> 0 then raise exception 'processed private files exposed'; end if;
  denied := false;
  begin perform public.hikari_commit_wallpaper_publication(work, mod_id, nonce, 100, 100);
    exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'anonymous publication allowed'; end if;

  perform set_config('role', 'service_role', true);
  denied := false;
  begin perform public.hikari_commit_wallpaper_publication(work, outsider, nonce, 100, 100);
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'non-moderator accepted'; end if;
  denied := false;
  begin perform public.hikari_commit_wallpaper_publication(work, mod_id, gen_random_uuid(), 100, 100);
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'missing processed files accepted'; end if;
  perform public.hikari_commit_wallpaper_publication(work, mod_id, nonce, 100, 100);
  denied := false;
  begin perform public.hikari_commit_wallpaper_publication(work, mod_id, nonce, 100, 100);
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'duplicate publication accepted'; end if;

  perform set_config('role', 'anon', true);
  if (select count(*) from public.hikari_wallpaper_publications where id = work) <> 1 then raise exception 'published metadata unavailable'; end if;
  denied := false;
  begin perform preview_path from public.hikari_wallpaper_publications where id = work;
    exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'internal paths exposed'; end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-published') <> 0 then raise exception 'private file exposed'; end if;
  perform set_config('role', original_role, true);
  if (select published_by from public.hikari_wallpaper_publications where id = work) <> mod_id then raise exception 'publisher audit missing'; end if;
  if (select status from public.hikari_wallpaper_submissions where id = work) <> 'published' then raise exception 'status not updated'; end if;
end $$;
rollback;
