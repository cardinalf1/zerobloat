-- Activity log: what happened on the site and the server, kept for 30 days, readable by admins only.
-- Logging must never break the thing being logged, so private.log swallows its own errors.
-- Passwords, recovery codes, sign-in tokens, IP addresses, answers and notes are never written here.

/* ---------- suspended people ---------- */
create table private.suspended (user_id uuid primary key references public.profiles on delete cascade, reason text not null default '', at timestamptz not null default now());
alter table private.suspended enable row level security;
create function private.is_suspended() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from private.suspended where user_id = (select auth.uid())) $$;

create table private.logs (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  user_id uuid,                    -- no foreign key: "account deleted" has to outlive the account
  who text,                        -- the username at the time
  kind text not null,              -- group.event, for example account.signed_in
  detail jsonb not null default '{}'
);
create index logs_at on private.logs (at);
create index logs_user on private.logs (user_id, at);
create index logs_kind on private.logs (kind text_pattern_ops, id);
alter table private.logs enable row level security;
revoke all on private.logs from public, anon, authenticated;

-- takes out anything shaped like a token, a recovery code, an email address or a key in a link
create function private.scrub(t text) returns text language sql immutable set search_path = '' as $$
  select left(regexp_replace(regexp_replace(regexp_replace(regexp_replace(left(coalesce(t, ''), 2000),
    '[^\s@"''<>]+@[^\s@"''<>]+', '[email]', 'g'),
    '((code|token|key|secret|password|passwd|authorization)["'']?\s*[=:]\s*["'']?(bearer\s+)?|bearer\s+)[^\s&"'']+', '\1[removed]', 'gi'),
    '\m[0-9A-Za-z]{5}([- ][0-9A-Za-z]{5}){3}\M', '[removed]', 'g'),
    '[A-Za-z0-9_\-.]{20,}', '[removed]', 'g'), 300) $$;

create function private.log(p_kind text, p_user uuid, p_who text default null, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare n bigint;
begin
  -- nobody can fill the database, or push other people's entries out, by repeating something
  if p_user is null then
    select count(*) into n from private.logs where user_id is null and kind = p_kind and at > now() - interval '1 hour';
    if n >= 300 then return; end if;
  else
    select count(*) into n from private.logs where user_id = p_user and at > now() - interval '1 day';
    if n >= (case when p_kind ~ '^(sync|error)\.' then 3000 else 10000 end) then return; end if;
  end if;
  insert into private.logs (user_id, who, kind, detail)
    values (p_user, coalesce(p_who, (select username from public.profiles where id = p_user)), p_kind, jsonb_strip_nulls(coalesce(p_detail, '{}')));
exception when others then raise warning 'log %: %', p_kind, sqlerrm;
end $$;

/* ---------- accounts ---------- */
create function private.log_session() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log('account.signed_in', new.user_id, null, jsonb_build_object('browser', left(new.user_agent, 200)));
  elsif exists (select 1 from auth.users where id = old.user_id) then   -- otherwise the whole account is going, which has its own entry
    perform private.log('account.signed_out', old.user_id, null, jsonb_build_object('browser', left(old.user_agent, 200)));
  end if;
  return null;
exception when others then return null;
end $$;
create trigger zb_log_session after insert or delete on auth.sessions for each row execute function private.log_session();

create function private.log_password() returns trigger language plpgsql security definer set search_path = '' as $$
begin perform private.log('account.password_changed', new.id); return null; exception when others then return null; end $$;
create trigger zb_log_password after update of encrypted_password on auth.users for each row
  when (old.encrypted_password is distinct from new.encrypted_password) execute function private.log_password();

create function private.log_profile() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then perform private.log('account.created', new.id, new.username); return new; end if;
  perform private.log('account.deleted', old.id, old.username, jsonb_build_object(
    'items', (select count(*) from public.items where user_id = old.id), 'modules', (select count(*) from public.modules where owner = old.id)));
  return old;
exception when others then return coalesce(new, old);
end $$;
create trigger log_profile_new after insert on public.profiles for each row execute function private.log_profile();
create trigger log_profile_gone before delete on public.profiles for each row execute function private.log_profile();

create function private.log_admin() returns trigger language plpgsql security definer set search_path = '' as $$
declare u uuid := coalesce(new.user_id, old.user_id);
begin
  if exists (select 1 from public.profiles where id = u) then perform private.log(case tg_op when 'INSERT' then 'admin.made_admin' else 'admin.no_longer_admin' end, u); end if;
  return null;
exception when others then return null;
end $$;
create trigger log_admin after insert or delete on private.admins for each row execute function private.log_admin();

/* ---------- modules, marketplace and reports ---------- */
create function private.log_module() returns trigger language plpgsql security definer set search_path = '' as $$
declare m public.modules := case when tg_op = 'DELETE' then old else new end; k text;
begin
  if (select auth.uid()) <> m.owner then return null; end if;   -- an admin did it, and that has its own entry
  if tg_op = 'DELETE' then
    if not exists (select 1 from public.profiles where id = old.owner) then return null; end if;   -- went with the account
    k := 'market.module_deleted';
  elsif tg_op = 'INSERT' then k := case when new.visibility = 'public' then 'market.published' else 'market.module_saved' end;
  elsif new.visibility <> old.visibility then k := case when new.visibility = 'public' then 'market.published' else 'market.made_private' end;
  elsif (new.hash, new.title, new.about) is distinct from (old.hash, old.title, old.about) then k := case when new.visibility = 'public' then 'market.public_module_updated' else 'market.module_updated' end;
  else return null; end if;
  perform private.log(k, m.owner, null, jsonb_build_object('module', m.id, 'title', m.title, 'version', m.version, 'bytes', m.bytes));
  return null;
exception when others then return null;
end $$;
create trigger log_module after insert or update or delete on public.modules for each row execute function private.log_module();

create function private.log_library() returns trigger language plpgsql security definer set search_path = '' as $$
declare l public.library := case when tg_op = 'DELETE' then old else new end; t text;
begin
  select title into t from public.modules where id = l.module_id;
  if t is null or not exists (select 1 from public.profiles where id = l.user_id) then return null; end if;
  perform private.log(case tg_op when 'INSERT' then 'market.added' else 'market.removed' end, l.user_id, null, jsonb_build_object('module', l.module_id, 'title', t));
  return null;
exception when others then return null;
end $$;
create trigger log_library after insert or delete on public.library for each row execute function private.log_library();

create or replace function private.reports_check() returns trigger language plpgsql security definer set search_path = '' as $$
declare t text; was boolean;
begin
  select title, hidden into t, was from public.modules where id = new.module_id;
  perform private.log('report.sent', new.user_id, null, jsonb_build_object('module', new.module_id, 'title', t, 'reason', new.reason));
  if (select count(*) from public.reports where module_id = new.module_id) >= 3 then
    update public.modules set hidden = true where id = new.module_id;
    if not was then perform private.log('report.hidden_after_3', null, null, jsonb_build_object('module', new.module_id, 'title', t)); end if;
  end if;
  return null;
end $$;

create or replace function public.moderate(p_module uuid, p_hide boolean) returns void language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  update public.modules set hidden = p_hide where id = p_module returning title into t;
  if t is null then return; end if;
  if not p_hide then delete from public.reports where module_id = p_module; end if;
  perform private.log(case when p_hide then 'admin.hid_module' else 'admin.cleared_reports' end, (select auth.uid()), null, jsonb_build_object('module', p_module, 'title', t));
end $$;

-- 'set' = one setting: the theme, a custom theme, or a preference
alter table public.items drop constraint items_kind_check, add constraint items_kind_check check (kind in ('attempt','session','read','mug','lx','flag','note','test','set'));

/* ---------- syncing: the same functions as before, with one entry per push, and per pull that brought something ---------- */
create or replace function public.push_items(p_epoch int, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state; used bigint; n bigint;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if private.is_suspended() then raise exception 'This account is suspended.' using errcode = '42501'; end if;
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
  perform private.log('sync.sent', me, null, (select jsonb_object_agg(c.kind, c.n) from (select x.kind, count(*) n from jsonb_to_recordset(p_items) as x(kind text) group by x.kind) c));
  return jsonb_build_object('epoch', st.epoch, 'rev', st.rev);
end $$;

create or replace function public.pull_items(p_since bigint) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state; upto bigint; rows jsonb;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if private.is_suspended() then raise exception 'This account is suspended.' using errcode = '42501'; end if;
  select * into st from private.sync_state where user_id = me for share;   -- a push that is half done finishes first
  if not found then return jsonb_build_object('epoch', 0, 'rev', 0, 'items', '[]'::jsonb, 'more', false); end if;
  select max(f.rev) into upto from (select i.rev from public.items i where i.user_id = me and i.rev > p_since order by i.rev limit 1500) f;
  select coalesce(jsonb_agg(jsonb_build_array(i.kind, i.key, i.data, i.ts)), '[]'::jsonb) into rows
    from public.items i where i.user_id = me and i.rev > p_since and i.rev <= upto;
  if upto is not null then perform private.log('sync.received', me, null, jsonb_build_object('items', jsonb_array_length(rows))); end if;
  return jsonb_build_object('epoch', st.epoch, 'rev', coalesce(upto, greatest(st.rev, p_since)), 'items', rows,
    'more', upto is not null and exists (select 1 from public.items i where i.user_id = me and i.rev > upto));
end $$;

create or replace function public.wipe_items() returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); st private.sync_state; n bigint;
begin
  if me is null then raise exception 'sign in first' using errcode = '42501'; end if;
  if private.is_suspended() then raise exception 'This account is suspended.' using errcode = '42501'; end if;
  insert into private.sync_state (user_id) values (me) on conflict do nothing;
  update private.sync_state set epoch = epoch + 1, rev = rev + 1 where user_id = me returning * into st;
  delete from public.items where user_id = me and kind <> 'set';   -- themes and settings aren't progress
  get diagnostics n = row_count;
  perform private.log('sync.deleted_all_progress', me, null, jsonb_build_object('items', n));
  return jsonb_build_object('epoch', st.epoch, 'rev', st.rev);
end $$;

/* ---------- from the "account" edge function ----------
   A typed username is only kept when it is a real one: people sometimes type a password in that box. */
create function public.svc_log(p_kind text, p_user uuid default null, p_username text default null, p_detail jsonb default '{}') returns void
language plpgsql security definer set search_path = '' as $$
declare d jsonb := coalesce(p_detail, '{}');
begin
  if d ? 'message' then d := jsonb_set(d, '{message}', to_jsonb(private.scrub(d->>'message'))); end if;
  perform private.log(p_kind, p_user, (select username from public.profiles where username = lower(p_username)), d);
end $$;

/* ---------- from the app: errors people run into, and sign-ins that failed (Supabase doesn't pass those on to the database).
   Anyone can call this, so it only takes two kinds, cleans the text and marks where it came from. */
create function public.log_client(p_items jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); x jsonb;
begin
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) > 20 then raise exception 'too many' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(p_items) loop
    if x->>'k' = 'signin_failed' then
      perform private.log('account.signin_failed', null, coalesce((select username from public.profiles where username = lower(x->>'who')), '(no such username)'), jsonb_build_object('from', 'app'));
    elsif x->>'k' = 'error' then
      perform private.log('error.app', me, null, jsonb_build_object('from', 'app', 'message', private.scrub(x->>'m'), 'page', left(private.scrub(x->>'page'), 120), 'app', left(private.scrub(x->>'v'), 20)));
    end if;
  end loop;
end $$;

/* ---------- reading it: admins only ---------- */
create function public.admin_logs(p_before bigint default null, p_group text default '', p_find text default '', p_limit int default 200) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); r jsonb; s jsonb; f text := lower(coalesce(p_find, ''));
begin
  if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if;
  if not exists (select 1 from private.logs where user_id = me and kind = 'admin.opened_logs' and at > now() - interval '10 minutes') then perform private.log('admin.opened_logs', me); end if;
  select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc), '[]') into r from (
    select id, at, who, kind, detail from private.logs
    where at > now() - interval '30 days' and (p_before is null or id < p_before)
      and (coalesce(p_group, '') = '' or kind like regexp_replace(p_group, '[^a-z]', '', 'g') || '.%')
      and (f = '' or strpos(lower(coalesce(who, '')), f) > 0 or strpos(replace(kind, '_', ' '), f) > 0 or strpos(lower(detail::text), f) > 0)
    order by id desc limit least(greatest(coalesce(p_limit, 200), 1), 1000)) l;
  if p_before is null then
    select jsonb_build_object('total', count(*), 'oldest', min(at), 'people_today', count(distinct user_id) filter (where at > now() - interval '1 day'),
      'errors_today', count(*) filter (where kind like 'error.%' and at > now() - interval '1 day'),
      'log_bytes', pg_total_relation_size('private.logs'), 'db_bytes', pg_database_size(current_database())) into s from private.logs;
  end if;
  return jsonb_build_object('rows', r, 'stats', s);
end $$;

/* ---------- 30 days, then gone ----------
   The free plan's database is 500 MB, so there is also a ceiling: past 400,000 entries the oldest sync entries go first, then the oldest of everything. */
create function private.tidy_logs(p_max bigint default 400000) returns void language plpgsql security definer set search_path = '' as $$
declare extra bigint; n bigint;
begin
  delete from private.logs where at < now() - interval '30 days';
  select count(*) - p_max into extra from private.logs;
  if extra > 0 then
    delete from private.logs where id in (select id from private.logs where kind like 'sync.%' order by id limit extra);
    get diagnostics n = row_count;
    delete from private.logs where id in (select id from private.logs order by id limit greatest(extra - n, 0));
  end if;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_suspended(), private.is_listed(uuid), private.has_listing(uuid), private.can_read_file(text) to anon, authenticated;
grant execute on function private.can_upload() to authenticated;
revoke execute on function public.svc_log(text, uuid, text, jsonb), public.log_client(jsonb), public.admin_logs(bigint, text, text, int) from public, anon, authenticated;
grant execute on function public.svc_log(text, uuid, text, jsonb) to service_role;
grant execute on function public.log_client(jsonb) to anon, authenticated;
grant execute on function public.admin_logs(bigint, text, text, int) to authenticated;

create extension if not exists pg_cron;
select cron.schedule('zerobloat-tidy-logs', '17 * * * *', $$select private.tidy_logs(); delete from cron.job_run_details where end_time < now() - interval '30 days'$$);
