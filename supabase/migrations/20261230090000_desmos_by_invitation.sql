-- Desmos is only for people an admin picks (Raghav, 2026-12-30), and the calculator comes from this account's own private storage.
-- Nobody's browser is given the Desmos key any more, and nothing is fetched from desmos.com. Replaces desmos_for_everyone.
-- One switch per person (private.desmos_access), checked on every request. An admin always has it.
create table private.desmos_access (user_id uuid primary key references public.profiles on delete cascade, given_by uuid, at timestamptz not null default now());
create table private.desmos_copy (id boolean primary key default true check (id), hash text not null check (hash ~ '^[0-9a-f]{40}$'), bytes int not null, updated_at timestamptz not null default now());
alter table private.desmos_access enable row level security;
alter table private.desmos_copy enable row level security;
revoke all on private.desmos_access, private.desmos_copy from public, anon, authenticated;

create function private.has_desmos() returns boolean language sql stable security definer set search_path = '' as $$
  select (select auth.uid()) is not null and not private.is_suspended() and (private.is_admin() or exists (select 1 from private.desmos_access where user_id = (select auth.uid()))) $$;
revoke execute on function private.has_desmos() from public, anon;
grant execute on function private.has_desmos() to authenticated;

/* ---------- the file: desmos/<hash>.gz in the private bucket ---------- */
create policy "zb desmos for people with it" on storage.objects for select to authenticated using (bucket_id = 'modules' and (storage.foldername(name))[1] = 'desmos' and private.has_desmos());
create policy "zb admin adds desmos" on storage.objects for insert to authenticated with check (bucket_id = 'modules' and name ~ '^desmos/[0-9a-f]{40}\.gz$' and private.is_admin() and not private.is_suspended());
create policy "zb admin drops desmos" on storage.objects for delete to authenticated using (bucket_id = 'modules' and (storage.foldername(name))[1] = 'desmos' and private.is_admin() and not private.is_suspended());

/* null: not switched on. hash null: switched on, but no calculator has been put in */
create function public.my_desmos() returns jsonb language sql stable security definer set search_path = '' as $$
  select case when private.has_desmos() then jsonb_build_object('hash', (select hash from private.desmos_copy where id)) end $$;

create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('admin', private.is_admin(), 'suspended', private.is_suspended(), 'full_sat', private.is_admin() or exists (select 1 from private.sat_access where user_id = (select auth.uid())),
    'teacher', exists (select 1 from private.teachers where user_id = (select auth.uid())), 'desmos', private.has_desmos()) $$;

/* ---------- the console ---------- */
drop function public.desmos_key();
drop function public.admin_desmos_set(text);
create or replace function public.admin_desmos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin
  return jsonb_build_object('people', (select coalesce(jsonb_agg(user_id), '[]') from private.desmos_access),
    'copy', (select jsonb_build_object('bytes', bytes, 'at', updated_at) from private.desmos_copy where id));
end $$;
create function public.admin_set_desmos(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); n int;
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if p_on then insert into private.desmos_access (user_id, given_by) values (p_user, me) on conflict do nothing;
  else delete from private.desmos_access where user_id = p_user; end if;
  get diagnostics n = row_count;
  if n > 0 then perform private.log(case when p_on then 'admin.gave_desmos' else 'admin.took_back_desmos' end, me, null, jsonb_build_object('person', who)); end if;
end $$;
create function public.admin_desmos_file(p_hash text) returns text language plpgsql security definer set search_path = '' as $$   -- null takes the calculator out. Returns the old file, to delete
declare me uuid := private.admin_only(); old text := (select 'desmos/' || hash || '.gz' from private.desmos_copy where id); f text := 'desmos/' || p_hash || '.gz'; size int;
begin
  if p_hash is null then delete from private.desmos_copy where id;
  else
    if p_hash !~ '^[0-9a-f]{40}$' then raise exception 'wrong file' using errcode = '22023'; end if;
    select (metadata->>'size')::int into size from storage.objects where bucket_id = 'modules' and name = f;
    if size is null then raise exception 'The file didn''t arrive. Try again.' using errcode = '22023'; end if;
    insert into private.desmos_copy (hash, bytes) values (p_hash, size) on conflict (id) do update set hash = excluded.hash, bytes = excluded.bytes, updated_at = now();
  end if;
  perform private.log(case when p_hash is null then 'admin.removed_desmos_file' else 'admin.put_in_desmos_file' end, me);
  return nullif(old, coalesce(f, ''));
end $$;
revoke execute on function public.my_desmos(), public.admin_desmos(), public.admin_set_desmos(uuid, boolean), public.admin_desmos_file(text) from public, anon, authenticated;
grant execute on function public.my_desmos(), public.admin_desmos(), public.admin_set_desmos(uuid, boolean), public.admin_desmos_file(text) to authenticated;
