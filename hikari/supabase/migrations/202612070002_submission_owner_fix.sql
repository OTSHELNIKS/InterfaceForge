-- Убираем неоднозначность с колонкой storage.objects.owner_id.
create or replace function public.hikari_submit_wallpaper(p_id uuid, p_rights boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_owner_id uuid := auth.uid();
  submission public.hikari_wallpaper_submissions%rowtype;
  meta jsonb;
begin
  if v_owner_id is null or p_rights is distinct from true then
    raise exception 'rights_confirmation_required' using errcode = 'P0001';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner_id::text, 0));
  select * into submission from public.hikari_wallpaper_submissions
    where id = p_id and author_id = v_owner_id and status = 'draft' for update;
  if not found then raise exception 'draft_not_found' using errcode = 'P0001'; end if;
  if (select count(*) from public.hikari_wallpaper_submissions where author_id = v_owner_id and status = 'pending') >= 5 then
    raise exception 'pending_limit' using errcode = 'P0001';
  end if;
  select o.metadata into meta from storage.objects o
    where o.bucket_id = 'hikari-wallpaper-drafts'
      and o.name = v_owner_id::text || '/' || p_id::text || '/original.jpg';
  if meta is null or meta->>'mimetype' is distinct from 'image/jpeg'
     or coalesce((meta->>'size')::bigint, 0) <= 0
     or coalesce((meta->>'size')::bigint, 0) > 10485760 then
    raise exception 'file_required' using errcode = 'P0001';
  end if;
  update public.hikari_wallpaper_submissions
    set status = 'pending', rights_confirmed_at = now(), submitted_at = now()
    where id = p_id and author_id = v_owner_id and status = 'draft';
end $$;
