-- Запускать только владельцем БД на тестовом проекте. Всё отменяется ROLLBACK.
begin;
do $$
declare
  original_role text := current_user;
  alice uuid := gen_random_uuid();
  bob uuid := gen_random_uuid();
  rows_changed integer;
  denied boolean;
begin
  insert into auth.users (id) values (alice), (bob);
  perform set_config('role', 'authenticated', true);
  perform set_config('request.jwt.claim.sub', alice::text, true);
  insert into public.hikari_creator_profiles (user_id, handle, display_name)
    values (alice, 't_' || left(replace(alice::text, '-', ''), 16), 'Test Alice');
  update public.hikari_creator_profiles set bio = 'My bio' where user_id = alice;
  get diagnostics rows_changed = row_count;
  if rows_changed <> 1 then raise exception 'owner cannot edit profile'; end if;

  denied := false;
  begin
    insert into public.hikari_creator_profiles (user_id, handle, display_name)
      values (bob, 't_' || left(replace(bob::text, '-', ''), 16), 'Test Bob');
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'profile impersonation allowed'; end if;

  perform set_config('role', original_role, true);
  insert into public.hikari_creator_profiles (user_id, handle, display_name)
    values (bob, 't_' || left(replace(bob::text, '-', ''), 16), 'Test Bob');
  perform set_config('role', 'authenticated', true);
  update public.hikari_creator_profiles set bio = 'wrong' where user_id = bob;
  get diagnostics rows_changed = row_count;
  if rows_changed <> 0 then raise exception 'editing another profile allowed'; end if;
  denied := false;
  begin
    update public.hikari_creator_profiles set user_id = bob where user_id = alice;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'changing profile owner allowed'; end if;

  perform set_config('role', 'anon', true);
  if (select count(*) from public.hikari_creator_profiles where user_id in (alice, bob)) <> 2 then
    raise exception 'public profiles not readable';
  end if;
  denied := false;
  begin
    update public.hikari_creator_profiles set bio = 'wrong' where user_id = alice;
  exception when insufficient_privilege then denied := true;
  end;
  if not denied then raise exception 'anonymous editing allowed'; end if;
  perform set_config('role', original_role, true);
end $$;
rollback;
