-- How long a module takes, shown on its marketplace card. The app adds up the lessons; empty means not known yet.
alter table public.modules add column minutes int check (minutes between 0 and 100000);
alter table public.submissions add column minutes int check (minutes between 0 and 100000);
grant insert (minutes), update (minutes) on public.modules to authenticated;

create or replace function public.submit_module(p_module uuid, p_file text, p_hash text, p_about text, p_facts jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := (select auth.uid()); size int;
begin
  if me is null or private.is_suspended() or not exists (select 1 from public.modules where id = p_module and owner = me) then raise exception 'that module isn''t yours' using errcode = '42501'; end if;
  select (metadata->>'size')::int into size from storage.objects where bucket_id = 'modules' and name = p_file and split_part(name, '/', 1) = me::text;
  if size is null then raise exception 'the file didn''t arrive' using errcode = '22023'; end if;
  if (select count(*) from private.logs where user_id = me and kind = 'market.submitted' and at > now() - interval '1 day') >= 30 then raise exception 'that''s a lot for one day. Try again tomorrow.' using errcode = '54000'; end if;
  insert into public.submissions as s (module_id, owner, title, subject, board, class, version, about, chapters, questions, minutes, bytes, hash, file)
    values (p_module, me, p_facts->>'title', coalesce(p_facts->>'subject', ''), coalesce(p_facts->>'board', ''), coalesce(p_facts->>'class', ''), coalesce(p_facts->>'version', ''), coalesce(p_about, ''),
      coalesce((p_facts->>'chapters')::int, 0), coalesce((p_facts->>'questions')::int, 0), (p_facts->>'minutes')::int, size, p_hash, p_file)
  on conflict (module_id) do update set id = gen_random_uuid(), title = excluded.title, subject = excluded.subject, board = excluded.board, class = excluded.class, version = excluded.version, about = excluded.about,
    chapters = excluded.chapters, questions = excluded.questions, minutes = excluded.minutes, bytes = excluded.bytes, hash = excluded.hash, file = excluded.file, state = 'waiting', reason = '', at = now();
  perform private.log('market.submitted', me, null, jsonb_build_object('module', p_module, 'title', p_facts->>'title', 'version', p_facts->>'version'));
end $$;

create or replace function public.admin_decide(p_submission uuid, p_approve boolean, p_reason text default '', p_title text default null, p_about text default null) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); s public.submissions;
begin
  select * into s from public.submissions where id = p_submission and state = 'waiting' for update;
  if not found then raise exception 'That one changed or was taken back. Look at the list again.' using errcode = 'P0002'; end if;
  if p_approve then
    update public.modules set title = coalesce(nullif(p_title, ''), s.title), about = coalesce(p_about, s.about), subject = s.subject, board = s.board, class = s.class, version = s.version, chapters = s.chapters, questions = s.questions,
      minutes = s.minutes, bytes = s.bytes, hash = s.hash, file = s.file, visibility = 'public', hidden = false where id = s.module_id;
    delete from public.submissions where module_id = s.module_id;
  else
    update public.submissions set state = 'rejected', reason = left(coalesce(p_reason, ''), 500) where module_id = s.module_id;
  end if;
  perform private.log(case when p_approve then 'admin.approved_module' else 'admin.rejected_module' end, me, null,
    jsonb_build_object('module', s.module_id, 'title', s.title, 'person', (select username from public.profiles where id = s.owner), 'reason', case when p_approve then null else nullif(p_reason, '') end));
end $$;

-- modules that were listed before this have no time. Their owner's app fills it in once; it can't be used to change one that is there
create function public.set_module_minutes(p_module uuid, p_minutes int) returns void language sql security definer set search_path = '' as $$
  update public.modules set minutes = p_minutes where id = p_module and owner = (select auth.uid()) and minutes is null and not private.is_suspended() $$;
revoke all on function public.set_module_minutes(uuid, int) from public, anon;
grant execute on function public.set_module_minutes(uuid, int) to authenticated;
