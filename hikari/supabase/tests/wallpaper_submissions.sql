-- Тест политик выполняется в транзакции и не оставляет пользователей или объектов.
begin;
do $$
declare
  original_role text := current_user;
  alice uuid := gen_random_uuid(); bob uuid := gen_random_uuid(); work uuid;
  file_path text; cancelled_work uuid; cancelled_path text; denied boolean;
begin
  insert into auth.users (id) values (alice), (bob);
  insert into public.hikari_creator_profiles (user_id, handle, display_name) values
    (alice, 't_' || left(replace(alice::text, '-', ''), 16), 'Test Alice'),
    (bob, 't_' || left(replace(bob::text, '-', ''), 16), 'Test Bob');
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', alice::text, true);
  insert into public.hikari_wallpaper_submissions (author_id, title) values (alice, 'Test') returning id into work;
  file_path := alice::text || '/' || work::text || '/original.jpg';
  denied := false;
  begin perform public.hikari_submit_wallpaper(work, false);
  exception when raise_exception then denied := true; end;
  if not denied then raise exception 'rights not required'; end if;
  denied := false;
  begin perform public.hikari_submit_wallpaper(work, true);
  exception when raise_exception then denied := true; end;
  if not denied then raise exception 'file not required'; end if;
  insert into storage.objects (bucket_id, name, metadata)
    values ('hikari-wallpaper-drafts', file_path, '{"size":123,"mimetype":"image/jpeg"}'::jsonb);
  perform public.hikari_submit_wallpaper(work, true);
  if (select status from public.hikari_wallpaper_submissions where id = work) <> 'pending' then
    raise exception 'submission not pending';
  end if;
  denied := false;
  begin update public.hikari_wallpaper_submissions set status = 'draft' where id = work;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'author can alter moderation state'; end if;
  denied := false;
  begin perform public.hikari_cancel_wallpaper_draft(work);
  exception when raise_exception then denied := true; end;
  if not denied then raise exception 'pending submission can be cancelled'; end if;
  -- Storage требует удалять объекты через API; прямой DELETE блокируется.
  insert into public.hikari_wallpaper_submissions (author_id, title) values (alice, 'Cancelled') returning id into cancelled_work;
  cancelled_path := alice::text || '/' || cancelled_work::text || '/original.jpg';
  insert into storage.objects (bucket_id, name, metadata)
    values ('hikari-wallpaper-drafts', cancelled_path, '{"size":123,"mimetype":"image/jpeg"}'::jsonb);
  perform public.hikari_cancel_wallpaper_draft(cancelled_work);
  if (select status from public.hikari_wallpaper_submissions where id = cancelled_work) <> 'cancelled' then
    raise exception 'draft cancellation failed';
  end if;
  perform set_config('request.jwt.claim.sub', bob::text, true);
  if (select count(*) from public.hikari_wallpaper_submissions where id = work) <> 0 then
    raise exception 'another author can read a submission';
  end if;
  if (select count(*) from storage.objects where bucket_id = 'hikari-wallpaper-drafts' and name = file_path) <> 0 then
    raise exception 'another author can read a file';
  end if;
  perform set_config('role', 'anon', true);
  denied := false;
  begin perform 1 from public.hikari_wallpaper_submissions;
  exception when insufficient_privilege then denied := true; end;
  if not denied then raise exception 'anonymous submission access allowed'; end if;
  perform set_config('role', original_role, true);
end $$;
rollback;
