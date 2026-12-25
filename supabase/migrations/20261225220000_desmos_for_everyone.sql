-- Desmos for everyone on the website (Raghav, 2026-12-25): the admin saves one Desmos key, and every signed-in,
-- unsuspended person's browser uses it to fetch the calculator from desmos.com. The key lives here, not in the public repo.
-- Raghav knows that anyone signed in can read it: a Desmos key is sent with every calculator request in any case.
create table private.app_keys (id boolean primary key default true check (id), desmos text, updated_at timestamptz);
insert into private.app_keys default values;
alter table private.app_keys enable row level security;
revoke all on private.app_keys from public, anon, authenticated;

create function public.desmos_key() returns text language sql stable security definer set search_path = '' as $$
  select case when (select auth.uid()) is not null and not private.is_suspended() then (select desmos from private.app_keys where id) end $$;

create function public.admin_desmos() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := private.admin_only(); k text;
begin
  select desmos into k from private.app_keys where id;
  return jsonb_build_object('set', k is not null, 'ends', case when k is null then null else right(k, 4) end,
    'at', (select updated_at from private.app_keys where id));
end $$;

create function public.admin_desmos_set(p_key text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); k text := nullif(trim(coalesce(p_key, '')), '');
begin
  if k is not null and k !~ '^[A-Za-z0-9]{12,64}$' then raise exception 'That does not look like a Desmos key.'; end if;
  update private.app_keys set desmos = k, updated_at = now() where id;
  perform private.log(case when k is null then 'admin.removed_desmos_key' else 'admin.set_desmos_key' end, me);
end $$;

revoke execute on function public.desmos_key(), public.admin_desmos(), public.admin_desmos_set(text) from public, anon, authenticated;
grant execute on function public.desmos_key(), public.admin_desmos(), public.admin_desmos_set(text) to authenticated;
