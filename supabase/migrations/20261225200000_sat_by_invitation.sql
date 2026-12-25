-- The SAT is only for people an admin picks: the lessons and their 222 questions as well as the full bank.
-- One switch per person (private.sat_access). Everything below is checked on every request.

create function private.my_sat() returns boolean language sql stable security definer set search_path = '' as $$
  select not private.is_suspended() and private.has_full((select auth.uid())) $$;
revoke execute on function private.my_sat() from public, anon;
grant execute on function private.my_sat() to authenticated;

drop policy "signed in" on public.shared_modules;
create policy "people with the SAT" on public.shared_modules for select to authenticated using (private.my_sat());
drop policy "zb read" on storage.objects;
create policy "zb read" on storage.objects for select to authenticated using (bucket_id = 'modules' and not private.is_suspended() and (
     (storage.foldername(name))[1] = (select auth.uid())::text
  or ((storage.foldername(name))[1] = 'shared' and private.my_sat())
  or private.can_read_file(name)
  or ((storage.foldername(name))[2] = 'bank' and (storage.foldername(name))[3] = 'sat-digital' and private.full_sat_from((storage.foldername(name))[1]))
  or private.admin_can_open(name)));

/* ---------- the lessons no longer come from the public repository: an admin puts a new version in from the console ---------- */
do $$ begin perform cron.unschedule('zerobloat-shared-lessons'); end $$;
create policy "zb admin adds lessons" on storage.objects for insert to authenticated with check (bucket_id = 'modules' and name ~ '^shared/sat-digital-[0-9a-f]{40}\.gz$' and private.is_admin() and not private.is_suspended());
create policy "zb admin drops old lessons" on storage.objects for delete to authenticated using (bucket_id = 'modules' and (storage.foldername(name))[1] = 'shared' and private.is_admin() and not private.is_suspended() and not exists (select 1 from public.shared_modules s where s.file = name));
create function public.admin_set_lessons(p_title text, p_version text, p_hash text) returns text language plpgsql security definer set search_path = '' as $$   -- returns the old file, to delete
declare me uuid := private.admin_only(); f text := 'shared/sat-digital-' || p_hash || '.gz'; old text; size int;
begin
  if p_hash !~ '^[0-9a-f]{40}$' then raise exception 'wrong file' using errcode = '22023'; end if;
  select (metadata->>'size')::int into size from storage.objects where bucket_id = 'modules' and name = f;
  if size is null then raise exception 'The file didn''t arrive. Try again.' using errcode = '22023'; end if;
  select file into old from public.shared_modules where mid = 'sat-digital';
  insert into public.shared_modules (mid, title, version, hash, file, bytes) values ('sat-digital', left(p_title, 140), left(p_version, 60), p_hash, f, size)
    on conflict (mid) do update set title = excluded.title, version = excluded.version, hash = excluded.hash, file = excluded.file, bytes = excluded.bytes, updated_at = now();
  perform private.log('admin.replaced_sat_lessons', me, null, jsonb_build_object('title', left(p_title, 140), 'version', left(p_version, 60)));
  return nullif(old, f);
end $$;
revoke execute on function public.admin_set_lessons(text, text, text) from public, anon, authenticated;
grant execute on function public.admin_set_lessons(text, text, text) to authenticated;

/* ---------- classes: SAT lessons and questions can be set, but only people with the SAT can open them ---------- */
create or replace function public.class_module_add(p_class uuid, p_src text, p_title text, p_file text default null, p_hash text default null) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class); size int; shared boolean := p_file is null;
begin
  if shared then
    if not exists (select 1 from public.shared_modules where mid = p_src) then raise exception 'That module has no file.' using errcode = '22023'; end if;
    if not private.has_full(c.teacher) then raise exception 'Your account doesn''t have the SAT.' using errcode = '42501'; end if;
  else
    if exists (select 1 from public.shared_modules where mid = p_src) then raise exception 'The SAT can''t be copied into a class.' using errcode = '22023'; end if;
    if p_file !~ ('^' || c.teacher || '/class/[0-9a-f]{40}\.gz$') then raise exception 'wrong file' using errcode = '22023'; end if;
    select (metadata->>'size')::int into size from storage.objects where bucket_id = 'modules' and name = p_file;
    if size is null then raise exception 'The file didn''t arrive. Try again.' using errcode = '22023'; end if;
  end if;
  if (select count(*) from private.class_modules where class_id = c.id) >= 20 then raise exception 'A class can hold 20 modules.' using errcode = '54000'; end if;
  insert into private.class_modules as m (class_id, lid, src, title, file, hash, bytes)
    values (c.id, case when shared then p_src else 'class-' || left(replace(gen_random_uuid()::text, '-', ''), 12) end, p_src, p_title, p_file, p_hash, coalesce(size, 0))
    on conflict (class_id, src) do update set title = excluded.title, file = excluded.file, hash = excluded.hash, bytes = excluded.bytes;
  perform private.log('class.gave_module', c.teacher, null, jsonb_build_object('class', c.name, 'title', p_title));
end $$;
create or replace function public.class_assign(p_class uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class); it jsonb; q jsonb; n int; full_ boolean := false; i uuid; L jsonb := coalesce(p->'lessons', '[]');
begin
  if jsonb_typeof(p->'items') <> 'array' or jsonb_typeof(L) <> 'array' then raise exception 'no questions' using errcode = '22023'; end if;
  n := jsonb_array_length(p->'items');
  if n > 100 or jsonb_array_length(L) > 30 or n + jsonb_array_length(L) = 0 then raise exception 'Pick between 1 and 100 questions.' using errcode = '22023'; end if;
  if p->>'kind' = 'test' and (n = 0 or jsonb_array_length(L) > 0) then raise exception 'A test is made of questions.' using errcode = '22023'; end if;
  if pg_column_size(p) > 4000000 or length(p::text) > 8000000 then raise exception 'Those questions are too big together. Split them in two.' using errcode = '54000'; end if;
  if (select count(*) from private.assignments where class_id = c.id) >= 200 then raise exception 'That''s a lot for one class. Delete some first.' using errcode = '54000'; end if;
  for it in select * from jsonb_array_elements(p->'items') loop
    q := it->'q';
    if jsonb_typeof(q) is distinct from 'object' or coalesce(q->>'kind', '') not in ('mcq','numerical','numeric','short','long') or coalesce(q->>'stem', '') = '' or jsonb_typeof(q->'marks') is distinct from 'number' or (q->>'marks')::numeric not between 0.25 and 100
       or length(coalesce(it->>'topic', '')) > 140 then raise exception 'One of the questions isn''t complete.' using errcode = '22023'; end if;
    if q->>'kind' = 'mcq' and (jsonb_typeof(q->'options') is distinct from 'array' or jsonb_array_length(q->'options') not between 2 and 8 or jsonb_typeof(q->'answer') is distinct from 'number' or (q->>'answer')::numeric not between 0 and jsonb_array_length(q->'options') - 1) then
      raise exception 'A multiple-choice question has no right answer set.' using errcode = '22023'; end if;
    if coalesce(it->>'full', '') = 'true' or it->>'mid' = 'sat-digital' or q->>'id' like 'cb-%' or coalesce(q->>'full', '') not in ('', 'false', '0') then full_ := true; end if;
  end loop;
  if L @> '[{"mid":"sat-digital"}]' then full_ := true; end if;
  if full_ and not private.has_full(c.teacher) then raise exception 'That''s from the SAT, which your account doesn''t have.' using errcode = '42501'; end if;
  insert into private.assignments (class_id, kind, title, note, items, lessons, needs_full, opens_at, due_at, limit_min, auto_release)
    values (c.id, p->>'kind', trim(p->>'title'), coalesce(p->>'note', ''), p->'items', L, full_, coalesce((p->>'opens_at')::timestamptz, now()), (p->>'due_at')::timestamptz,
      case when p->>'kind' = 'test' then (p->>'limit_min')::int end, coalesce((p->>'auto_release')::boolean, true)) returning id into i;
  perform private.log('class.set_work', c.teacher, null, jsonb_build_object('class', c.name, 'title', trim(p->>'title'), 'kind', p->>'kind', 'questions', n));
  return i;
end $$;
update private.assignments set needs_full = true where not needs_full and (items @> '[{"mid":"sat-digital"}]' or lessons @> '[{"mid":"sat-digital"}]');
