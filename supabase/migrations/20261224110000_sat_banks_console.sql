-- Everything needs an account now; the SAT lessons are kept once for everybody; question banks are saved privately;
-- an admin can give people the full SAT bank, and runs the site from a console.

/* ---------- nothing without signing in ---------- */
revoke select on public.profiles, public.modules from anon;

/* ---------- lessons everyone gets ---------- */
create table public.shared_modules (
  mid text primary key,
  title text not null,
  version text not null,
  hash text not null,
  file text not null check (file like 'shared/%'),
  bytes int not null,
  updated_at timestamptz not null default now()
);
alter table public.shared_modules enable row level security;
revoke all on public.shared_modules from anon, authenticated;
grant select on public.shared_modules to authenticated;
grant select, insert, update, delete on public.shared_modules to service_role;
create policy "signed in" on public.shared_modules for select to authenticated using (true);

/* ---------- question banks ----------
   Files are <owner>/bank/<module>/<hash>-<part>.gz. Only the owner can open them, with one exception:
   an admin's SAT bank can be opened by the people that admin gave full SAT access. It is checked here, on every request. */
create table private.sat_access (user_id uuid primary key references public.profiles on delete cascade, given_by uuid, at timestamptz not null default now());
alter table private.sat_access enable row level security;
create function private.full_sat_from(p_owner text) returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_suspended()
     and (private.is_admin() or exists (select 1 from private.sat_access where user_id = (select auth.uid())))
     and exists (select 1 from private.admins where user_id::text = p_owner) $$;

create table public.banks (
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  mid text not null check (mid ~ '^[A-Za-z0-9][A-Za-z0-9._~-]{0,99}$'),
  hash text not null check (hash ~ '^[0-9a-f]{40}$'),
  parts int not null check (parts between 1 and 6),
  bytes int not null check (bytes between 1 and 20000000),
  questions int not null check (questions between 1 and 100000),
  updated_at timestamptz not null default now(),
  primary key (user_id, mid)
);
alter table public.banks enable row level security;
revoke all on public.banks from anon, authenticated;
grant select, delete, insert (mid, hash, parts, bytes, questions), update (mid, hash, parts, bytes, questions) on public.banks to authenticated;
create policy "own bank, or the full SAT" on public.banks for select to authenticated using (user_id = (select auth.uid()) or (mid = 'sat-digital' and private.full_sat_from(user_id::text)));
create policy "add own" on public.banks for insert to authenticated with check (user_id = (select auth.uid()));
create policy "change own" on public.banks for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "remove own" on public.banks for delete to authenticated using (user_id = (select auth.uid()));
create function private.log_bank() returns trigger language plpgsql security definer set search_path = '' as $$
declare b public.banks := case when tg_op = 'DELETE' then old else new end;
begin
  if tg_op = 'UPDATE' and new.hash = old.hash then return null; end if;
  if exists (select 1 from public.profiles where id = b.user_id) then
    perform private.log(case when tg_op = 'DELETE' then 'market.bank_deleted' else 'market.bank_saved' end, b.user_id, null, jsonb_build_object('module', b.mid, 'questions', b.questions, 'bytes', b.bytes)); end if;
  return null;
exception when others then return null;
end $$;
create trigger log_bank after insert or update or delete on public.banks for each row execute function private.log_bank();
create function private.banks_touch() returns trigger language plpgsql set search_path = '' as $$ begin new.updated_at := now(); return new; end $$;
create trigger banks_touch before update on public.banks for each row execute function private.banks_touch();

/* ---------- the marketplace is checked: nothing is public until an admin approves it ----------
   A private module is <owner>/<hash>.gz and nobody else can open it, admins included. Sending it to be checked puts a copy at
   <owner>/review/<hash>.gz. Approving points the listing at that copy, and an update waits the same way while the approved copy stays up.
   A copy that is waiting or listed can't be deleted by its owner, so it can't be swapped after someone looked at it. */
alter table public.modules add constraint modules_file_shape check (file ~ '^[0-9a-f-]{36}/(review/)?[0-9a-f]+\.gz$');
create table public.submissions (
  module_id uuid primary key references public.modules on delete cascade,
  id uuid not null default gen_random_uuid(),   -- new every time, so an admin approves exactly what they looked at
  owner uuid not null references public.profiles on delete cascade,
  title text not null check (length(title) between 1 and 140),
  subject text not null default '' check (length(subject) <= 80),
  board text not null default '' check (length(board) <= 60),
  class text not null default '' check (length(class) <= 40),
  version text not null default '' check (length(version) <= 60),
  about text not null default '' check (length(about) <= 600),
  chapters int not null default 0 check (chapters between 0 and 1000),
  questions int not null default 0 check (questions between 0 and 100000),
  bytes int not null default 0,
  hash text not null check (length(hash) <= 80),
  file text not null check (file ~ '^[0-9a-f-]{36}/review/[0-9a-f]+\.gz$' and split_part(file, '/', 1) = owner::text),
  state text not null default 'waiting' check (state in ('waiting','rejected')),
  reason text not null default '' check (length(reason) <= 500),
  at timestamptz not null default now()
);
create index submissions_owner on public.submissions (owner);
create index submissions_file on public.submissions (file);
alter table public.submissions enable row level security;
revoke all on public.submissions from anon, authenticated;
grant select on public.submissions to authenticated;
create policy "own, or all for admins" on public.submissions for select to authenticated using (owner = (select auth.uid()) or private.is_admin());

update public.modules set visibility = 'private' where visibility = 'public';   -- anything already public has to be sent in like the rest

-- the owner can take a module down, but can't put one up or change one that is up. Runs as the caller, so approving (as the database owner) passes.
create function private.modules_guard() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated') and new.visibility = 'public' then raise exception 'modules are checked before they go public' using errcode = '42501'; end if;
  return new;
end $$;
create trigger a_modules_guard before insert or update on public.modules for each row execute function private.modules_guard();
create function private.modules_down() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from public.submissions where module_id = new.id; return null; end $$;
create trigger modules_down after update on public.modules for each row when (old.visibility = 'public' and new.visibility = 'private') execute function private.modules_down();

create function public.submit_module(p_module uuid, p_file text, p_hash text, p_about text, p_facts jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); size int;
begin
  if me is null or private.is_suspended() or not exists (select 1 from public.modules where id = p_module and owner = me) then raise exception 'that module isn''t yours' using errcode = '42501'; end if;
  select (metadata->>'size')::int into size from storage.objects where bucket_id = 'modules' and name = p_file and split_part(name, '/', 1) = me::text;
  if size is null then raise exception 'the file didn''t arrive' using errcode = '22023'; end if;
  if (select count(*) from private.logs where user_id = me and kind = 'market.submitted' and at > now() - interval '1 day') >= 30 then raise exception 'that''s a lot for one day. Try again tomorrow.' using errcode = '54000'; end if;
  insert into public.submissions as s (module_id, owner, title, subject, board, class, version, about, chapters, questions, bytes, hash, file)
    values (p_module, me, p_facts->>'title', coalesce(p_facts->>'subject', ''), coalesce(p_facts->>'board', ''), coalesce(p_facts->>'class', ''), coalesce(p_facts->>'version', ''), coalesce(p_about, ''),
      coalesce((p_facts->>'chapters')::int, 0), coalesce((p_facts->>'questions')::int, 0), size, p_hash, p_file)
  on conflict (module_id) do update set id = gen_random_uuid(), title = excluded.title, subject = excluded.subject, board = excluded.board, class = excluded.class, version = excluded.version, about = excluded.about,
    chapters = excluded.chapters, questions = excluded.questions, bytes = excluded.bytes, hash = excluded.hash, file = excluded.file, state = 'waiting', reason = '', at = now();
  perform private.log('market.submitted', me, null, jsonb_build_object('module', p_module, 'title', p_facts->>'title', 'version', p_facts->>'version'));
end $$;
create function public.withdraw_module(p_module uuid) returns void language plpgsql security definer set search_path = '' as $$
declare t text;
begin
  delete from public.submissions where module_id = p_module and owner = (select auth.uid()) returning title into t;
  if t is not null then perform private.log('market.withdrawn', (select auth.uid()), null, jsonb_build_object('module', p_module, 'title', t)); end if;
end $$;
create function private.file_in_use(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.submissions where file = f and state = 'waiting') or exists (select 1 from public.modules where file = f and visibility = 'public') $$;
create function private.admin_can_open(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select private.is_admin() and (exists (select 1 from public.submissions where file = f) or exists (select 1 from public.modules where file = f and visibility = 'public')) $$;
drop policy "zb delete own" on storage.objects;
create policy "zb delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'modules' and (storage.foldername(name))[1] = (select auth.uid())::text and not private.file_in_use(name));
drop policy "own modules and public ones" on public.modules;
create policy "own modules and public ones" on public.modules for select to authenticated
  using ((visibility = 'public' and (not hidden or private.is_admin())) or owner = (select auth.uid()));

/* ---------- files: 40 MB for each account, and the site stops taking files at 900 MB of the free 1 GB ---------- */
create or replace function private.can_upload() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = (select auth.uid())) and not private.is_suspended()
     and (select coalesce(sum((metadata->>'size')::bigint), 0) < 40000000 and count(*) < 300
          from storage.objects where bucket_id = 'modules' and name like (select auth.uid())::text || '/%')
     and (select coalesce(sum((metadata->>'size')::bigint), 0) < 900000000 from storage.objects) $$;
drop policy "zb read own or public" on storage.objects;
create policy "zb read" on storage.objects for select to authenticated using (bucket_id = 'modules' and not private.is_suspended() and (
     (storage.foldername(name))[1] = (select auth.uid())::text
  or (storage.foldername(name))[1] = 'shared'
  or private.can_read_file(name)
  or ((storage.foldername(name))[2] = 'bank' and (storage.foldername(name))[3] = 'sat-digital' and private.full_sat_from((storage.foldername(name))[1]))
  or private.admin_can_open(name)));   -- what was sent in or is listed, never a private module or a bank
create policy "zb admin removes modules" on storage.objects for delete to authenticated
  using (bucket_id = 'modules' and private.admin_can_open(name));

/* ---------- a suspended person can't read or change anything, even with a sign-in that hasn't run out yet ---------- */
create policy "not suspended" on public.items as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.modules as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.library as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.reports as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.submissions as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.banks as restrictive for all to authenticated using (not private.is_suspended());
create policy "not suspended" on public.shared_modules as restrictive for all to authenticated using (not private.is_suspended());

/* ---------- what the app asks when it opens ---------- */
create function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('admin', private.is_admin(), 'suspended', private.is_suspended(),
    'full_sat', private.is_admin() or exists (select 1 from private.sat_access where user_id = (select auth.uid()))) $$;

/* ---------- the console ---------- */
create function private.admin_only() returns uuid language plpgsql stable security definer set search_path = '' as $$
begin if not private.is_admin() then raise exception 'admins only' using errcode = '42501'; end if; return (select auth.uid()); end $$;

create function public.admin_people() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select jsonb_build_object(
    'files_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects),
    'db_bytes', pg_database_size(current_database()), 'log_bytes', pg_total_relation_size('private.logs'),
    'people', (select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc), '[]') from (
      select p.id, p.username, p.created_at,
        greatest((select max(l.at) from private.logs l where l.user_id = p.id), (select max(coalesce(s.updated_at, s.created_at)) from auth.sessions s where s.user_id = p.id)) last_seen,
        coalesce(i.n, 0) items, coalesce(i.b, 0) data_bytes, coalesce(f.b, 0) file_bytes,
        (select count(*) from public.modules m where m.owner = p.id) modules,
        (select count(*) from public.modules m where m.owner = p.id and m.visibility = 'public') public_modules,
        (select coalesce(sum(b.questions), 0) from public.banks b where b.user_id = p.id) bank_questions,
        exists (select 1 from private.sat_access a where a.user_id = p.id) full_sat,
        exists (select 1 from private.admins a where a.user_id = p.id) admin,
        (select to_jsonb(s) - 'user_id' from private.suspended s where s.user_id = p.id) suspended
      from public.profiles p
      left join (select user_id, count(*) n, sum(pg_column_size(data)) b from public.items group by user_id) i on i.user_id = p.id
      left join (select split_part(name, '/', 1) o, sum((metadata->>'size')::bigint) b from storage.objects where bucket_id = 'modules' group by 1) f on f.o = p.id::text) x)));
end $$;

create function public.admin_set_full_sat(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); n int;
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if p_on then insert into private.sat_access (user_id, given_by) values (p_user, me) on conflict do nothing;
  else delete from private.sat_access where user_id = p_user; end if;
  get diagnostics n = row_count;
  if n > 0 then perform private.log(case when p_on then 'admin.gave_full_sat' else 'admin.took_back_full_sat' end, me, null, jsonb_build_object('person', who)); end if;
end $$;

create function public.admin_set_suspended(p_user uuid, p_on boolean, p_reason text default '') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user);
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if exists (select 1 from private.admins where user_id = p_user) then raise exception 'an admin can''t be suspended' using errcode = '42501'; end if;
  if p_on then
    insert into private.suspended (user_id, reason) values (p_user, left(coalesce(p_reason, ''), 300)) on conflict (user_id) do update set reason = excluded.reason;
    update auth.users set banned_until = now() + interval '100 years' where id = p_user;   -- no new sign-ins
    delete from auth.sessions where user_id = p_user;
  else
    delete from private.suspended where user_id = p_user;
    update auth.users set banned_until = null where id = p_user;
  end if;
  perform private.log(case when p_on then 'admin.suspended' else 'admin.unsuspended' end, me, null, jsonb_build_object('person', who, 'reason', nullif(left(p_reason, 300), '')));
end $$;

create function public.admin_modules() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.updated_at desc), '[]') from (
    select m.id, m.title, m.subject, m.about, m.version, m.visibility, m.hidden, m.installs, m.bytes, m.hash, m.file, m.chapters, m.questions, m.updated_at, p.username,
      (select coalesce(jsonb_agg(r.reason order by r.created_at desc), '[]') from public.reports r where r.module_id = m.id) reports
    from public.modules m join public.profiles p on p.id = m.owner where m.visibility = 'public' order by m.updated_at desc limit 2000) x);
end $$;
create function public.admin_queue() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select coalesce(jsonb_agg(to_jsonb(x) order by x.at), '[]') from (
    select s.*, p.username, m.visibility = 'public' as is_update, m.title as listed_title, m.about as listed_about
    from public.submissions s join public.profiles p on p.id = s.owner join public.modules m on m.id = s.module_id where s.state = 'waiting') x);
end $$;
create function public.admin_decide(p_submission uuid, p_approve boolean, p_reason text default '', p_title text default null, p_about text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); s public.submissions;
begin
  select * into s from public.submissions where id = p_submission and state = 'waiting' for update;
  if not found then raise exception 'That one changed or was taken back. Look at the list again.' using errcode = 'P0002'; end if;
  if p_approve then
    update public.modules set title = coalesce(nullif(p_title, ''), s.title), about = coalesce(p_about, s.about), subject = s.subject, board = s.board, class = s.class, version = s.version, chapters = s.chapters, questions = s.questions,
      bytes = s.bytes, hash = s.hash, file = s.file, visibility = 'public', hidden = false where id = s.module_id;
    delete from public.submissions where module_id = s.module_id;
  else
    update public.submissions set state = 'rejected', reason = left(coalesce(p_reason, ''), 500) where module_id = s.module_id;
  end if;
  perform private.log(case when p_approve then 'admin.approved_module' else 'admin.rejected_module' end, me, null,
    jsonb_build_object('module', s.module_id, 'title', s.title, 'person', (select username from public.profiles where id = s.owner), 'reason', case when p_approve then null else nullif(p_reason, '') end));
end $$;

create function public.admin_edit_module(p_module uuid, p_title text, p_about text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); old public.modules;
begin
  select * into old from public.modules where id = p_module; if not found then raise exception 'that module is gone' using errcode = 'P0002'; end if;
  if old.visibility <> 'public' then raise exception 'that module is private' using errcode = '42501'; end if;
  update public.modules set title = p_title, about = p_about where id = p_module;
  perform private.log('admin.edited_module', me, null, jsonb_build_object('module', p_module, 'title', p_title, 'was', old.title));
end $$;

create function public.admin_remove_module(p_module uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); old public.modules;
begin
  -- off the marketplace and back to private: the owner keeps their own copy, and sending it in again goes through the queue
  update public.modules set visibility = 'private', hidden = false where id = p_module and visibility = 'public' returning * into old; if old.id is null then return; end if;
  delete from public.reports where module_id = p_module;
  perform private.log('admin.removed_module', me, null, jsonb_build_object('module', p_module, 'title', old.title, 'person', (select username from public.profiles where id = old.owner)));
end $$;

/* ---------- a lost login: the admin makes a one-use code that lasts a day, and the person sets their own new password with it.
   Only a hash is kept. Nobody, admins included, can see anyone's password or recovery code. ---------- */
create table private.reset_codes (user_id uuid primary key references public.profiles on delete cascade, code_hash text not null, expires timestamptz not null);
alter table private.reset_codes enable row level security;
create function public.svc_admin_target(p_admin uuid, p_user uuid) returns text language sql stable security definer set search_path = '' as $$   -- the person's name, if this admin may act on them
  select username from public.profiles where id = p_user and exists (select 1 from private.admins where user_id = p_admin)
    and not exists (select 1 from private.suspended where user_id = p_admin) and not exists (select 1 from private.admins where user_id = p_user) $$;
create function public.svc_reset_code(p_user uuid, p_code_hash text) returns void language sql security definer set search_path = '' as $$
  insert into private.reset_codes values (p_user, p_code_hash, now() + interval '1 day') on conflict (user_id) do update set code_hash = excluded.code_hash, expires = excluded.expires $$;
create or replace function public.svc_use_code(p_username text, p_code_hash text, p_new_hash text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid;
begin
  update private.recovery r set code_hash = p_new_hash from public.profiles p where p.id = r.user_id and p.username = p_username and (r.code_hash = p_code_hash
    or exists (select 1 from private.reset_codes c where c.user_id = r.user_id and c.code_hash = p_code_hash and c.expires > now())) returning r.user_id into u;
  if u is not null then delete from private.reset_codes where user_id = u; delete from auth.sessions where user_id = u; end if;
  return u;
end $$;

revoke all on private.sat_access, private.suspended, private.reset_codes from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_suspended(), private.is_listed(uuid), private.has_listing(uuid), private.can_read_file(text), private.can_upload(), private.full_sat_from(text), private.file_in_use(text), private.admin_can_open(text) to authenticated;
revoke execute on function public.my_access(), public.admin_people(), public.admin_set_full_sat(uuid, boolean), public.admin_set_suspended(uuid, boolean, text), public.admin_modules(), public.admin_queue(), public.admin_decide(uuid, boolean, text, text, text), public.submit_module(uuid, text, text, text, jsonb), public.withdraw_module(uuid), public.admin_edit_module(uuid, text, text),
  public.admin_remove_module(uuid), public.svc_admin_target(uuid, uuid), public.svc_reset_code(uuid, text), public.svc_use_code(text, text, text) from public, anon, authenticated;
grant execute on function public.my_access(), public.admin_people(), public.admin_set_full_sat(uuid, boolean), public.admin_set_suspended(uuid, boolean, text), public.admin_modules(), public.admin_queue(), public.admin_decide(uuid, boolean, text, text, text), public.submit_module(uuid, text, text, text, jsonb), public.withdraw_module(uuid), public.admin_edit_module(uuid, text, text), public.admin_remove_module(uuid) to authenticated;
grant execute on function public.svc_admin_target(uuid, uuid), public.svc_reset_code(uuid, text), public.svc_use_code(text, text, text) to service_role;

-- the shared SAT lessons come from this public repository; the "account" function fetches them when they change
create extension if not exists pg_net;
select cron.schedule('zerobloat-shared-lessons', '7 */6 * * *', $$select net.http_post(url := 'https://rtohgtwswxurjtdwarqy.supabase.co/functions/v1/account', body := '{"do":"seed"}'::jsonb)$$);
