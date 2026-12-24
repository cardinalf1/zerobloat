-- zeroBloat online: accounts, synced progress, private and public modules.
-- The browser only ever holds the publishable key, so every rule that matters is enforced here.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

/* ---------- people ---------- */
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  created_at timestamptz not null default now()
);
create table private.admins (user_id uuid primary key references public.profiles on delete cascade);
create table private.recovery (user_id uuid primary key references public.profiles on delete cascade, code_hash text not null);
create table private.hits (what text not null, ip_hash text not null, at timestamptz not null default now());
create index hits_at on private.hits (what, at);
create index hits_ip on private.hits (what, ip_hash, at);

create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.admins where user_id = (select auth.uid())) $$;

/* ---------- synced progress: one row per answer, session, read mark, card rating, note or test ----------
   Rows are written only through push_items. rev goes up by one per push, so a device asks for "everything after rev N". */
create table private.sync_state (
  user_id uuid primary key references public.profiles on delete cascade,
  rev bigint not null default 0,
  epoch int not null default 0            -- goes up when someone deletes all their progress
);
create table public.items (
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('attempt','session','read','mug','lx','flag','note','test')),
  key text not null check (length(key) between 1 and 300),
  data jsonb,                             -- null = removed (an unticked lesson, a cleared flag)
  ts bigint not null,
  rev bigint not null,
  primary key (user_id, kind, key),
  check (data is null or pg_column_size(data) < 500000)
);
create index items_rev on public.items (user_id, rev);

create function public.push_items(p_epoch int, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state; used bigint; n bigint;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 500 then raise exception 'send up to 500 items at a time' using errcode = '22023'; end if;
  insert into private.sync_state (user_id) values (me) on conflict do nothing;
  select * into st from private.sync_state where user_id = me for update;   -- pushes from two devices queue up here
  if p_epoch <> st.epoch then return jsonb_build_object('stale', true, 'epoch', st.epoch, 'rev', st.rev); end if;
  select count(*), coalesce(sum(pg_column_size(data)), 0) into n, used from public.items where user_id = me;
  if n > 100000 or used > 30000000 then raise exception 'this account is full' using errcode = '54000'; end if;
  update private.sync_state set rev = rev + 1 where user_id = me returning * into st;
  insert into public.items as t (user_id, kind, key, data, ts, rev)
    select distinct on (x.kind, x.key) me, x.kind, x.key, nullif(x.data, 'null'::jsonb), least(x.ts, (extract(epoch from now()) * 1000)::bigint + 86400000), st.rev
    from jsonb_to_recordset(p_items) as x(kind text, key text, data jsonb, ts bigint) order by x.kind, x.key, x.ts desc
  on conflict (user_id, kind, key) do update set data = excluded.data, ts = excluded.ts, rev = excluded.rev
    where excluded.ts >= t.ts and t.data is distinct from excluded.data;
  return jsonb_build_object('epoch', st.epoch, 'rev', st.rev);
end $$;

create function public.pull_items(p_since bigint) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state; upto bigint; rows jsonb;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  select * into st from private.sync_state where user_id = me;
  if not found then return jsonb_build_object('epoch', 0, 'rev', 0, 'items', '[]'::jsonb, 'more', false); end if;
  select max(f.rev) into upto from (select i.rev from public.items i where i.user_id = me and i.rev > p_since order by i.rev limit 1500) f;
  select coalesce(jsonb_agg(jsonb_build_array(i.kind, i.key, i.data, i.ts)), '[]'::jsonb) into rows
    from public.items i where i.user_id = me and i.rev > p_since and i.rev <= upto;
  return jsonb_build_object('epoch', st.epoch, 'rev', coalesce(upto, greatest(st.rev, p_since)), 'items', rows,
    'more', upto is not null and exists (select 1 from public.items i where i.user_id = me and i.rev > upto));
end $$;

create function public.wipe_items() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  insert into private.sync_state (user_id) values (me) on conflict do nothing;
  update private.sync_state set epoch = epoch + 1, rev = rev + 1 where user_id = me returning * into st;
  delete from public.items where user_id = me;
  return jsonb_build_object('epoch', st.epoch, 'rev', st.rev);
end $$;

/* ---------- modules ---------- */
create table public.modules (
  id uuid primary key default gen_random_uuid(),
  owner uuid not null default auth.uid() references public.profiles on delete cascade,
  mid text not null check (mid ~ '^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$'),
  title text not null check (length(title) between 1 and 140),
  subject text not null default '' check (length(subject) <= 80),
  board text not null default '' check (length(board) <= 60),
  class text not null default '' check (length(class) <= 40),
  version text not null default '' check (length(version) <= 60),
  about text not null default '' check (length(about) <= 600),
  chapters int not null default 0 check (chapters between 0 and 1000),
  questions int not null default 0 check (questions between 0 and 100000),
  bytes int not null default 0 check (bytes between 0 and 5242880),
  hash text not null check (length(hash) <= 80),
  file text not null,                     -- path in the "modules" bucket
  visibility text not null default 'private' check (visibility in ('private','public')),
  hidden boolean not null default false,  -- set by reports or an admin
  installs int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz,
  unique (owner, mid),
  check (split_part(file, '/', 1) = owner::text)   -- a listing can only ever point at its owner's own files
);
create index modules_public on public.modules (published_at desc) where visibility = 'public' and not hidden;
create index modules_file on public.modules (file);

create function private.modules_touch() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' and (select count(*) from public.modules where owner = new.owner) >= 100 then raise exception 'an account can hold 100 modules' using errcode = '54000'; end if;
  if tg_op = 'UPDATE' and (new.hash, new.title, new.about, new.visibility) is not distinct from (old.hash, old.title, old.about, old.visibility) then return new; end if;
  new.updated_at := now();
  if new.visibility = 'public' and (tg_op = 'INSERT' or old.visibility <> 'public') then new.published_at := now(); end if;
  return new;
end $$;
create trigger modules_touch before insert or update on public.modules for each row execute function private.modules_touch();

/* modules someone added from the marketplace */
create table public.library (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  module_id uuid not null references public.modules on delete cascade,
  local_id text not null check (length(local_id) <= 120),
  added_at timestamptz not null default now(),
  primary key (user_id, module_id)
);
create index library_module on public.library (module_id);
create function private.library_count() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then update public.modules set installs = installs + 1 where id = new.module_id;
  else update public.modules set installs = greatest(0, installs - 1) where id = old.module_id; end if;
  return null;
end $$;
create trigger library_count after insert or delete on public.library for each row execute function private.library_count();

/* reports: three different people reporting a module hides it until an admin looks */
create table public.reports (
  module_id uuid not null references public.modules on delete cascade,
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  reason text not null check (length(reason) between 1 and 500),
  created_at timestamptz not null default now(),
  primary key (module_id, user_id)
);
create index reports_user on public.reports (user_id);
create function private.reports_check() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.reports where module_id = new.module_id) >= 3 then update public.modules set hidden = true where id = new.module_id; end if;
  return null;
end $$;
create trigger reports_check after insert on public.reports for each row execute function private.reports_check();

create function public.am_admin() returns boolean language sql stable security invoker set search_path = '' as $$ select private.is_admin() $$;
create function public.moderate(p_module uuid, p_hide boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.modules set hidden = p_hide where id = p_module;
  if not p_hide then delete from public.reports where module_id = p_module; end if;
end $$;

/* ---------- who can see and change what ---------- */
alter table public.profiles enable row level security;
alter table public.items enable row level security;
alter table public.modules enable row level security;
alter table public.library enable row level security;
alter table public.reports enable row level security;
alter table private.admins enable row level security;
alter table private.recovery enable row level security;
alter table private.hits enable row level security;
alter table private.sync_state enable row level security;

create function private.is_listed(m uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.modules where id = m and visibility = 'public' and not hidden) $$;
create function private.has_listing(u uuid) returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.modules where owner = u and visibility = 'public' and not hidden) $$;

create policy "own profile, and authors of public modules" on public.profiles for select to anon, authenticated
  using (id = (select auth.uid()) or private.has_listing(id) or private.is_admin());
create policy "own rows" on public.items for select to authenticated using (user_id = (select auth.uid()));
create policy "own modules and public ones" on public.modules for select to anon, authenticated
  using ((visibility = 'public' and not hidden) or owner = (select auth.uid()) or private.is_admin());
create policy "add own" on public.modules for insert to authenticated with check (owner = (select auth.uid()));
create policy "change own" on public.modules for update to authenticated using (owner = (select auth.uid())) with check (owner = (select auth.uid()));
create policy "remove own" on public.modules for delete to authenticated using (owner = (select auth.uid()));
create policy "own library" on public.library for select to authenticated using (user_id = (select auth.uid()));
create policy "add listed" on public.library for insert to authenticated with check (user_id = (select auth.uid()) and private.is_listed(module_id));
create policy "remove from library" on public.library for delete to authenticated using (user_id = (select auth.uid()));
create policy "report listed" on public.reports for insert to authenticated with check (user_id = (select auth.uid()) and private.is_listed(module_id));
create policy "own reports, or all for admins" on public.reports for select to authenticated using (user_id = (select auth.uid()) or private.is_admin());

-- new tables start with every privilege for the browser roles, so take it all away and hand back only what is used
revoke all on public.profiles, public.items, public.modules, public.library, public.reports from anon, authenticated;
grant select on public.profiles, public.modules to anon, authenticated;
grant select on public.items to authenticated;
grant insert (mid, title, subject, board, class, version, about, chapters, questions, bytes, hash, file, visibility),
      update (title, subject, board, class, version, about, chapters, questions, bytes, hash, file, visibility), delete on public.modules to authenticated;
grant select, delete, insert (module_id, local_id) on public.library to authenticated;
grant select, insert (module_id, reason) on public.reports to authenticated;

/* ---------- module files (gzipped JSON) ---------- */
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values ('modules', 'modules', false, 5242880, '{application/gzip}');
create function private.can_upload() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid()))
     and (select coalesce(sum((metadata->>'size')::bigint), 0) < 40000000 and count(*) < 300
          from storage.objects where bucket_id = 'modules' and name like (select auth.uid())::text || '/%') $$;
create function private.can_read_file(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.modules where file = f and visibility = 'public' and not hidden) $$;
create policy "zb upload own" on storage.objects for insert to authenticated
  with check (bucket_id = 'modules' and (storage.foldername(name))[1] = (select auth.uid())::text and private.can_upload());
create policy "zb read own or public" on storage.objects for select to anon, authenticated
  using (bucket_id = 'modules' and ((storage.foldername(name))[1] = (select auth.uid())::text or private.can_read_file(name) or private.is_admin()));
create policy "zb delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'modules' and (storage.foldername(name))[1] = (select auth.uid())::text);

/* ---------- used only by the "account" edge function (service role) ---------- */
create function public.svc_rate(p_what text, p_ip text, p_ip_max int, p_all_max int) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  delete from private.hits where at < now() - interval '1 day';
  if (select count(*) from private.hits where what = p_what and ip_hash = p_ip and at > now() - interval '1 hour') >= p_ip_max
     or (select count(*) from private.hits where what = p_what) >= p_all_max then return false; end if;
  insert into private.hits (what, ip_hash) values (p_what, p_ip); return true;
end $$;
-- someone could sign up through the plain auth API with the address a username maps to; such a user never has a profile, so clear it
create function public.svc_free_name(p_username text, p_email text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.profiles where username = p_username) then return false; end if;
  delete from auth.users u where u.email = p_email and u.created_at < now() - interval '1 minute' and not exists (select 1 from public.profiles p where p.id = u.id);
  return true;
end $$;
create function public.svc_new_profile(p_id uuid, p_username text, p_code_hash text) returns void language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username) values (p_id, p_username);
  insert into private.recovery (user_id, code_hash) values (p_id, p_code_hash);
end $$;
create function public.svc_set_code(p_id uuid, p_code_hash text) returns void language sql security definer set search_path = '' as
$$ insert into private.recovery (user_id, code_hash) values (p_id, p_code_hash) on conflict (user_id) do update set code_hash = excluded.code_hash $$;
-- a right code signs every device out and is used up straight away
create function public.svc_use_code(p_username text, p_code_hash text, p_new_hash text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  update private.recovery r set code_hash = p_new_hash from public.profiles p where p.id = r.user_id and p.username = p_username and r.code_hash = p_code_hash returning r.user_id into u;
  if u is not null then delete from auth.sessions where user_id = u; end if;
  return u;
end $$;

revoke execute on all functions in schema public from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function public.push_items(int, jsonb), public.pull_items(bigint), public.wipe_items(), public.am_admin(), public.moderate(uuid, boolean) to authenticated;
grant execute on function private.is_admin(), private.is_listed(uuid), private.has_listing(uuid), private.can_read_file(text) to anon, authenticated;
grant execute on function private.can_upload() to authenticated;
