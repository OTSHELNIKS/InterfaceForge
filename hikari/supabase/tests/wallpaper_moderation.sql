-- Запуск администратором: все временные данные откатываются.
begin;
do $$
declare
  original_role text := current_user;
  alice uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); mod_id uuid := gen_random_uuid();
  own_work uuid; work uuid; file_path text; denied boolean;
begin
  insert into auth.users(id) values (alice), (bob), (mod_id);
  insert into public.hikari_moderators(user_id) values (mod_id);
  insert into public.hikari_creator_profiles(user_id, handle, display_name) values
    (alice, 'a_' || left(replace(alice::text, '-', ''), 16), 'A'),
    (bob, 'b_' || left(replace(bob::text, '-', ''), 16), 'B'),
    (mod_id, 'm_' || left(replace(mod_id::text, '-', ''), 16), 'M');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', alice::text, true);
  insert into public.hikari_wallpaper_submissions(author_id, title) values (alice, 'Test') returning id into work;
  file_path := alice::text || '/' || work::text || '/original.jpg';
  if not public.hikari_can_upload_wallpaper(file_path) then raise exception 'owner upload denied'; end if;
  insert into storage.objects(bucket_id, name, metadata) values
    ('hikari-wallpaper-drafts', file_path, '{"size":123,"mimetype":"image/jpeg"}'::jsonb);
  perform public.hikari_submit_wallpaper(work, true);
  if public.hikari_can_upload_wallpaper(file_path) then raise exception 'pending upload allowed'; end if;
  denied := false;
  begin perform public.hikari_review_wallpaper(work, 'approved_private', '');
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'non-moderator can review'; end if;
  perform set_config('request.jwt.claim.sub', bob::text, true);
  if (select count(*) from public.hikari_wallpaper_submissions where id = work) <> 0 then raise exception 'other author reads pending'; end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-drafts' and name = file_path) <> 0 then raise exception 'other author reads file'; end if;
  denied := false;
  begin insert into public.hikari_moderators(user_id) values (bob);
    exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'role escalation allowed'; end if;
  perform set_config('request.jwt.claim.sub', mod_id::text, true);
  if not public.hikari_is_moderator() then raise exception 'moderator not detected'; end if;
  if (select count(*) from public.hikari_wallpaper_submissions where id = work) <> 1 then raise exception 'moderator cannot see pending'; end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-drafts' and name = file_path) <> 1 then raise exception 'moderator cannot read pending file'; end if;
  denied := false;
  begin perform public.hikari_review_wallpaper(work, 'rejected', '  ');
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'empty rejection reason accepted'; end if;
  insert into public.hikari_wallpaper_submissions(author_id, title) values (mod_id, 'Own') returning id into own_work;
  insert into storage.objects(bucket_id, name, metadata) values
    ('hikari-wallpaper-drafts', mod_id::text || '/' || own_work::text || '/original.jpg', '{"size":123,"mimetype":"image/jpeg"}'::jsonb);
  perform public.hikari_submit_wallpaper(own_work, true);
  denied := false;
  begin perform public.hikari_review_wallpaper(own_work, 'approved_private', '');
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'self review allowed'; end if;
  perform public.hikari_review_wallpaper(work, 'rejected', 'Needs changes');
  if (select count(*) from public.hikari_wallpaper_submissions where id = work) <> 0 then raise exception 'moderator sees reviewed submission'; end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-drafts' and name = file_path) <> 0 then raise exception 'moderator sees reviewed file'; end if;
  denied := false;
  begin perform public.hikari_review_wallpaper(work, 'approved_private', '');
    exception when raise_exception then denied := true; end;
  if not denied then raise exception 'second review allowed'; end if;
  perform set_config('request.jwt.claim.sub', alice::text, true);
  if (select moderation_note from public.hikari_wallpaper_submissions where id = work) <> 'Needs changes' then raise exception 'author cannot see reason'; end if;
  perform set_config('role', original_role, true);
  if (select count(*) from public.hikari_moderation_audit where submission_id = work and moderator_id = mod_id and decision = 'rejected') <> 1 then raise exception 'audit missing'; end if;
end $$;
rollback;
