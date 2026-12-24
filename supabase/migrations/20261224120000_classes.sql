-- Teacher mode: classes, homework, tests marked here, results for the teacher.
-- None of these tables can be reached from the browser. Everything goes through the functions below, and each one first asks who is calling.
--   A teacher sees only their own classes, only people who joined, only work from the last 30 days, and only once permission is ticked.
--   Work 31 to 60 days old can be opened by an admin only. After 60 days it is deleted.
--   Practice isn't copied: it is read from the student's own answers, only for modules given to the class, only since they joined.

/* ---------- who is calling ---------- */
create table private.teachers (user_id uuid primary key references public.profiles on delete cascade, given_by uuid, at timestamptz not null default now());

create function private.me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or private.is_suspended() or not exists (select 1 from public.profiles where id = u) then raise exception 'Sign in first.' using errcode = '42501'; end if;
  return u;
end $$;
create function private.teacher_me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.me();
begin
  if not exists (select 1 from private.teachers where user_id = u) then raise exception 'This is for teachers.' using errcode = '42501'; end if;
  return u;
end $$;
create function private.has_full(u uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.sat_access where user_id = u) or exists (select 1 from private.admins where user_id = u) $$;

/* ---------- tables ---------- */
create table private.classes (
  id uuid primary key default gen_random_uuid(),
  teacher uuid not null references public.profiles on delete cascade,
  name text not null check (length(name) between 1 and 60),
  code text not null unique,
  code_on boolean not null default true,
  backup_at timestamptz,
  archived_at timestamptz,
  created_at timestamptz not null default now()
);
create index classes_teacher on private.classes (teacher);
create table private.members (
  class_id uuid not null references private.classes on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  state text not null check (state in ('invited','joined','left','removed')),
  joined_at timestamptz,
  gone_at timestamptz,
  ok boolean not null default false,          -- the teacher has a parent's permission (or the student is an adult)
  extra int not null default 0 check (extra between 0 and 200),   -- extra time in tests, in percent
  primary key (class_id, user_id)
);
create index members_user on private.members (user_id);
create table private.class_modules (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references private.classes on delete cascade,
  lid text not null,                          -- the id it has on students' devices. Made here, so it can never match a module a student already had
  src text not null check (length(src) <= 120),   -- its id on the teacher's side
  title text not null check (length(title) between 1 and 140),
  file text, hash text, bytes int not null default 0,   -- empty for the shared SAT lessons
  at timestamptz not null default now(),
  unique (class_id, src)
);
create index class_modules_file on private.class_modules (file);
create table private.assignments (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references private.classes on delete cascade,
  kind text not null check (kind in ('homework','test')),
  title text not null check (length(title) between 1 and 140),
  note text not null default '' check (length(note) <= 1000),
  items jsonb not null,                       -- the questions with their answers, copied, so editing a module later changes nothing here
  lessons jsonb not null default '[]',
  needs_full boolean not null default false,  -- holds questions from the full SAT bank
  opens_at timestamptz not null default now(),
  due_at timestamptz not null,
  limit_min int check (limit_min between 1 and 600),
  auto_release boolean not null default true,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  check (due_at > opens_at)
);
create index assignments_class on private.assignments (class_id, due_at);
create index assignments_due on private.assignments (due_at);
create table private.exceptions (
  assignment_id uuid not null references private.assignments on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  due_at timestamptz,
  tries int not null default 1 check (tries between 1 and 5),
  primary key (assignment_id, user_id)
);
create table private.work (
  assignment_id uuid not null references private.assignments on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  try int not null default 1,
  started_at timestamptz not null default now(),   -- this server's clock, never the device's
  done_at timestamptz,
  answers jsonb not null default '{}',        -- question number -> {r answer, t ms, f ms to first answer, c sure|unsure|guess, ch changes, h hesitated, s own mark}
  lessons jsonb not null default '{}',        -- lesson number -> when it was read
  marks jsonb not null default '{}',          -- question number -> {m 0..1, n note}, from the teacher
  scores jsonb not null default '{}',         -- question number -> 0..1, worked out here
  got numeric not null default 0, outof numeric not null default 0, pending int not null default 0,
  primary key (assignment_id, user_id, try)
);
create index work_user on private.work (user_id);
create table private.notices (id uuid primary key default gen_random_uuid(), class_id uuid not null references private.classes on delete cascade, body text not null check (length(body) between 1 and 1000), at timestamptz not null default now());
create index notices_class on private.notices (class_id, at);

do $$ declare t text; begin
  foreach t in array array['teachers','classes','members','class_modules','assignments','exceptions','work','notices'] loop
    execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t); end loop; end $$;

/* ---------- marking: the same rules as gridOk and submit in the app ---------- */
create function private.grid_num(s text) returns double precision language plpgsql immutable set search_path = '' as $$
declare m text[]; b double precision;
begin
  s := regexp_replace(replace(replace(coalesce(s, ''), '−', '-'), '–', '-'), '[\s,$%]', '', 'g');
  if length(s) > 40 then return null; end if;
  m := regexp_match(s, '^(-?\d*\.?\d+|-?\d+\.)(?:/(-?\d*\.?\d+))?$'); if m is null then return null; end if;
  if m[2] is null then return m[1]::double precision; end if;
  b := m[2]::double precision; return case when b = 0 then null else m[1]::double precision / b end;
end $$;
-- 0 or 1, or null when a person has to mark it
create function private.mark(q jsonb, r jsonb) returns numeric language plpgsql immutable set search_path = '' as $$
declare k text := q->>'kind'; t text := r #>> '{}'; v double precision; d int; a text; x double precision;
begin
  if k = 'mcq' then return case when jsonb_typeof(r) = 'number' and r = q->'answer' then 1 else 0 end; end if;
  if k in ('numerical','numeric') and jsonb_typeof(q->'accepted') = 'array' then
    v := private.grid_num(t); if v is null then return 0; end if;
    d := length(regexp_replace(coalesce(split_part(t, '.', 2), ''), '\D', '', 'g'));
    for a in select jsonb_array_elements_text(q->'accepted') loop
      x := private.grid_num(a);
      if x is not null and (abs(x - v) < 1e-9 or (d >= 4 and strpos(a, '/') > 0 and abs(x - v) < power(10::double precision, -d))) then return 1; end if;
    end loop; return 0;
  end if;
  if k in ('numerical','numeric') and jsonb_typeof(q->'answer') = 'number' then
    v := private.grid_num(split_part(t, '/', 1)); x := (q->>'answer')::double precision;
    if v is null then return 0; end if;
    return case when abs(v - x) <= coalesce(case when jsonb_typeof(q->'tolerance') = 'number' then (q->>'tolerance')::double precision end, greatest(1e-9, abs(x) * 0.005)) then 1 else 0 end;
  end if;
  return null;
end $$;
-- a test question as a student may see it: only fields on this list, so an answer can't slip out in a field nobody thought of
create function private.asked(q jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_strip_nulls(jsonb_build_object('id', q->'id', 'kind', q->'kind', 'marks', q->'marks', 'stem', q->'stem', 'options', q->'options', 'passage', q->'passage', 'fmt', q->'fmt', 'unit', q->'unit', 'level', q->'level',
    'grid', case when jsonb_typeof(q->'accepted') = 'array' then true end, 'number', case when jsonb_typeof(q->'answer') = 'number' and q->>'kind' <> 'mcq' then true end,
    'blocks', (select jsonb_agg(b) from jsonb_array_elements(case when jsonb_typeof(q->'blocks') = 'array' then q->'blocks' else '[]' end) b where b->>'type' in ('md','text','table','plot','image','svg')))) $$;

create function private.rescore(a uuid, u uuid, n int) returns void language plpgsql security definer set search_path = '' as $$
declare s private.assignments; w private.work; i int := 0; it jsonb; ans jsonb; m numeric; mk numeric; sc jsonb := '{}'; g numeric := 0; o numeric := 0; p int := 0;
begin
  select * into s from private.assignments where id = a; select * into w from private.work where assignment_id = a and user_id = u and try = n;
  for it in select * from jsonb_array_elements(s.items) loop
    ans := w.answers->(i::text); mk := (it->'q'->>'marks')::numeric;
    m := (w.marks->(i::text)->>'m')::numeric;
    if m is null then
      if ans is null or coalesce(ans->>'r', '') = '' and ans->'s' is null then m := 0;
      else m := private.mark(it->'q', ans->'r');
        if m is null then p := p + 1; if s.kind = 'homework' then m := (ans->>'s')::numeric; end if; end if; end if;
    end if;
    if m is not null then sc := sc || jsonb_build_object(i::text, m); g := g + m * mk; o := o + mk; end if;
    i := i + 1;
  end loop;
  update private.work set scores = sc, got = g, outof = o, pending = p where assignment_id = a and user_id = u and try = n;
end $$;

/* ---------- time ---------- */
create function private.due_for(a private.assignments, u uuid) returns timestamptz language sql stable security definer set search_path = '' as $$
  select greatest(a.due_at, (select e.due_at from private.exceptions e where e.assignment_id = a.id and e.user_id = u)) $$;
create function private.ends(a private.assignments) returns timestamptz language sql stable security definer set search_path = '' as $$   -- when the last person has to be finished
  select greatest(a.due_at, (select max(e.due_at) from private.exceptions e where e.assignment_id = a.id)) $$;
create function private.is_released(a private.assignments) returns boolean language sql stable security definer set search_path = '' as $$
  select a.kind = 'homework' or a.released_at is not null or (a.auto_release and now() > private.ends(a) + interval '1 minute') $$;
create function private.stop_at(a private.assignments, w private.work) returns timestamptz language sql stable security definer set search_path = '' as $$
  select least(private.due_for(a, w.user_id), w.started_at + make_interval(secs => a.limit_min * 60 * (1 + coalesce((select m.extra from private.members m where m.class_id = a.class_id and m.user_id = w.user_id), 0) / 100.0))) $$;
-- a test left open is handed in with whatever was saved
create function private.close_open(c uuid) returns void language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select w.assignment_id a, w.user_id u, w.try n, private.stop_at(s, w) t from private.work w join private.assignments s on s.id = w.assignment_id
      where w.done_at is null and s.kind = 'test' and (c is null or s.class_id = c) and now() > private.stop_at(s, w) + interval '30 seconds' loop
    update private.work set done_at = r.t where assignment_id = r.a and user_id = r.u and try = r.n; perform private.rescore(r.a, r.u, r.n);
  end loop;
end $$;
create function private.tidy_classes() returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.close_open(null);
  delete from private.assignments a where a.due_at < now() - interval '60 days' and private.ends(a) < now() - interval '60 days';
  delete from private.notices where at < now() - interval '60 days';
end $$;

/* ---------- classes ---------- */
create function private.new_code() returns text language plpgsql volatile set search_path = '' as $$
declare b bytea := decode(replace(gen_random_uuid()::text, '-', ''), 'hex'); c text := ''; i int;
begin foreach i in array array[0,1,2,3,4,5,10] loop c := c || substr('ABCDEFGHJKMNPQRSTUVWXYZ23456789', get_byte(b, i) % 31 + 1, 1); end loop; return c; end $$;
create function private.my_class(c uuid) returns private.classes language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.teacher_me(); r private.classes;
begin
  select * into r from private.classes where id = c and teacher = u;
  if r.id is null then raise exception 'That class isn''t yours.' using errcode = '42501'; end if;
  return r;
end $$;
create function private.my_assignment(a uuid) returns private.assignments language plpgsql stable security definer set search_path = '' as $$
declare r private.assignments;
begin
  select * into r from private.assignments where id = a;
  if r.id is null or private.ends(r) < now() - interval '30 days' then raise exception 'That assignment is gone.' using errcode = 'P0002'; end if;
  perform private.my_class(r.class_id); return r;
end $$;

create function public.class_create(p_name text) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := private.teacher_me(); i uuid;
begin
  if (select count(*) from private.classes where teacher = u) >= 30 then raise exception 'That''s 30 classes. Delete an old one first.' using errcode = '54000'; end if;
  insert into private.classes (teacher, name, code) values (u, trim(p_name), private.new_code()) returning id into i;
  perform private.log('class.created', u, null, jsonb_build_object('class', trim(p_name))); return i;
end $$;
create function public.class_update(p_class uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin
  if coalesce((p->>'delete')::boolean, false) then delete from private.classes where id = c.id; perform private.log('class.deleted', c.teacher, null, jsonb_build_object('class', c.name)); return; end if;
  update private.classes set name = coalesce(nullif(trim(p->>'name'), ''), name), code_on = coalesce((p->>'code_on')::boolean, code_on), code = case when (p->>'new_code')::boolean then private.new_code() else code end,
    archived_at = case when p ? 'archived' then case when (p->>'archived')::boolean then now() end else archived_at end, backup_at = case when (p->>'backed_up')::boolean then now() else backup_at end where id = c.id;
end $$;
create function public.class_member(p_class uuid, p_user uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin
  if coalesce((p->>'remove')::boolean, false) then
    update private.members set state = 'removed', gone_at = now(), ok = false where class_id = c.id and user_id = p_user and state in ('joined','invited');
    perform private.log('class.removed_student', c.teacher, null, jsonb_build_object('class', c.name, 'person', (select username from public.profiles where id = p_user))); return; end if;
  update private.members set ok = coalesce((p->>'ok')::boolean, ok), extra = coalesce((p->>'extra')::int, extra) where class_id = c.id and user_id = p_user and state = 'joined';
end $$;

/* what someone sees before they join, and joining */
create function private.find_class(u uuid, p_code text, p_class uuid) returns private.classes language plpgsql security definer set search_path = '' as $$
declare r private.classes;
begin
  if p_class is not null then
    select c.* into r from private.classes c join private.members m on m.class_id = c.id and m.user_id = u and m.state = 'invited' where c.id = p_class and c.archived_at is null;
  else
    if (select count(*) from private.hits where what = 'class_code' and ip_hash = u::text and at > now() - interval '1 hour') >= 20 then raise exception 'Too many tries. Wait an hour.' using errcode = '54000'; end if;
    select * into r from private.classes where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) and code_on and archived_at is null;
    if r.id is null then insert into private.hits (what, ip_hash) values ('class_code', u::text); end if;
  end if;
  return r;
end $$;
create function public.class_peek(p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); r private.classes := private.find_class(u, p_code, null);
begin
  if r.id is null then return null; end if;   -- returned, not raised, so the wrong guess stays counted
  return jsonb_build_object('name', r.name, 'teacher', (select username from public.profiles where id = r.teacher), 'mine', r.teacher = u, 'in', exists (select 1 from private.members where class_id = r.id and user_id = u and state = 'joined'));
end $$;
create function public.class_join(p_code text default null, p_class uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); r private.classes := private.find_class(u, p_code, p_class);
begin
  if r.id is null then return null; end if;
  if r.teacher = u then raise exception 'You teach this class.' using errcode = '22023'; end if;
  if (select count(*) from private.members where class_id = r.id and state = 'joined') >= 200 then raise exception 'This class is full.' using errcode = '54000'; end if;
  insert into private.members as m (class_id, user_id, state, joined_at) values (r.id, u, 'joined', now())
    on conflict (class_id, user_id) do update set state = 'joined', joined_at = now(), gone_at = null, ok = false where m.state <> 'joined';
  if found then perform private.log('class.joined', u, null, jsonb_build_object('class', r.name)); end if;
  return r.id;
end $$;
create function public.class_leave(p_class uuid) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me();
begin
  delete from private.members where class_id = p_class and user_id = u and state = 'invited';
  update private.members set state = 'left', gone_at = now(), ok = false where class_id = p_class and user_id = u and state = 'joined';
  if found then perform private.log('class.left', u, null, jsonb_build_object('class', (select name from private.classes where id = p_class))); end if;
end $$;

/* ---------- modules for a class. The file sits in the teacher's folder; people in the class can open it ---------- */
create function public.class_module_add(p_class uuid, p_src text, p_title text, p_file text default null, p_hash text default null) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class); size int; shared boolean := p_file is null;
begin
  if shared then
    if not exists (select 1 from public.shared_modules where mid = p_src) then raise exception 'That module has no file.' using errcode = '22023'; end if;
  else
    if exists (select 1 from public.shared_modules where mid = p_src) then raise exception 'Everyone already has that one.' using errcode = '22023'; end if;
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
create function public.class_module_remove(p_class uuid, p_id uuid) returns text language plpgsql security definer set search_path = '' as $$   -- returns the file to delete, when nobody else uses it
declare c private.classes := private.my_class(p_class); f text;
begin
  delete from private.class_modules where id = p_id and class_id = c.id returning file into f;
  return case when f is not null and not exists (select 1 from private.class_modules where file = f) then f end;
end $$;
-- the two storage rules that already ask these questions now know about class files
create or replace function private.can_read_file(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.modules where file = f and visibility = 'public' and not hidden)
      or exists (select 1 from private.class_modules cm join private.classes c on c.id = cm.class_id and c.archived_at is null join private.members m on m.class_id = cm.class_id and m.user_id = (select auth.uid()) and m.state = 'joined' where cm.file = f) $$;
create or replace function private.file_in_use(f text) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.submissions where file = f and state = 'waiting') or exists (select 1 from public.modules where file = f and visibility = 'public')
      or exists (select 1 from private.class_modules where file = f) $$;

/* ---------- setting work ---------- */
create function public.class_assign(p_class uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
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
    if coalesce(it->>'full', '') = 'true' or q->>'id' like 'cb-%' or coalesce(q->>'full', '') not in ('', 'false', '0') then full_ := true; end if;
  end loop;
  if full_ and not private.has_full(c.teacher) then raise exception 'Those questions are from the full SAT, which your account doesn''t have.' using errcode = '42501'; end if;
  insert into private.assignments (class_id, kind, title, note, items, lessons, needs_full, opens_at, due_at, limit_min, auto_release)
    values (c.id, p->>'kind', trim(p->>'title'), coalesce(p->>'note', ''), p->'items', L, full_, coalesce((p->>'opens_at')::timestamptz, now()), (p->>'due_at')::timestamptz,
      case when p->>'kind' = 'test' then (p->>'limit_min')::int end, coalesce((p->>'auto_release')::boolean, true)) returning id into i;
  perform private.log('class.set_work', c.teacher, null, jsonb_build_object('class', c.name, 'title', trim(p->>'title'), 'kind', p->>'kind', 'questions', n));
  return i;
end $$;
create function public.class_assignment_edit(p_assignment uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  if coalesce((p->>'delete')::boolean, false) then delete from private.assignments where id = a.id; perform private.log('class.deleted_work', (select auth.uid()), null, jsonb_build_object('title', a.title)); return; end if;
  update private.assignments set title = coalesce(nullif(trim(p->>'title'), ''), title), note = coalesce(p->>'note', note), due_at = coalesce((p->>'due_at')::timestamptz, due_at),
    released_at = case when p ? 'released' then case when (p->>'released')::boolean then now() end else released_at end, auto_release = coalesce((p->>'auto_release')::boolean, auto_release) where id = a.id;
end $$;
-- more time or another try, for one person
create function public.class_except(p_assignment uuid, p_user uuid, p_due timestamptz default null, p_retry boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); n int;
begin
  if not exists (select 1 from private.members where class_id = a.class_id and user_id = p_user and state = 'joined') then raise exception 'They aren''t in this class.' using errcode = '22023'; end if;
  select coalesce(max(try), 0) into n from private.work where assignment_id = a.id and user_id = p_user and done_at is not null;
  insert into private.exceptions as e (assignment_id, user_id, due_at, tries) values (a.id, p_user, p_due, case when p_retry then least(n + 1, 5) else 1 end)
    on conflict (assignment_id, user_id) do update set due_at = coalesce(excluded.due_at, e.due_at), tries = greatest(e.tries, excluded.tries);
end $$;
create function public.class_mark(p_assignment uuid, p_user uuid, p_try int, p_q int, p_mark numeric, p_note text default '') returns jsonb language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); w private.work;
begin
  if p_mark is not null and p_mark not between 0 and 1 or p_q not between 0 and jsonb_array_length(a.items) - 1 then raise exception 'That mark isn''t possible.' using errcode = '22023'; end if;
  update private.work x set marks = case when p_mark is null then x.marks - p_q::text else x.marks || jsonb_build_object(p_q::text, jsonb_build_object('m', p_mark, 'n', left(coalesce(p_note, ''), 1000))) end
    where assignment_id = a.id and user_id = p_user and try = p_try and done_at is not null and exists (select 1 from private.members m where m.class_id = a.class_id and m.user_id = p_user and m.state = 'joined' and m.ok);
  if not found then raise exception 'That work isn''t there.' using errcode = 'P0002'; end if;
  perform private.rescore(a.id, p_user, p_try);
  select * into w from private.work where assignment_id = a.id and user_id = p_user and try = p_try;
  return jsonb_build_object('got', w.got, 'outof', w.outof, 'pending', w.pending, 'scores', w.scores);
end $$;
create function public.class_notice(p_class uuid, p_body text default null, p_delete uuid default null) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin
  if p_delete is not null then delete from private.notices where id = p_delete and class_id = c.id; return; end if;
  if (select count(*) from private.notices where class_id = c.id) >= 60 then raise exception 'That''s a lot of notices. Delete some first.' using errcode = '54000'; end if;
  insert into private.notices (class_id, body) values (c.id, trim(p_body));
end $$;

/* ---------- doing the work ---------- */
create function private.for_me(u uuid, a uuid) returns private.assignments language plpgsql stable security definer set search_path = '' as $$
declare r private.assignments;
begin
  select s.* into r from private.assignments s join private.classes c on c.id = s.class_id join private.members m on m.class_id = s.class_id and m.user_id = u and m.state = 'joined' where s.id = a;
  if r.id is null then raise exception 'That work isn''t here any more.' using errcode = 'P0002'; end if;
  if r.opens_at > now() then raise exception 'It isn''t open yet.' using errcode = '42501'; end if;
  if r.needs_full and not private.has_full(u) then raise exception 'This one uses the full SAT, which your account doesn''t have. Tell your teacher.' using errcode = '42501'; end if;
  return r;
end $$;
-- what one try looks like to the person who did it. Answers are in it only when they may be seen
create function private.show_work(s private.assignments, w private.work) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare seen boolean := w.done_at is not null and private.is_released(s); more boolean; avg_ numeric; n int;
begin
  more := w.done_at is not null and w.try < coalesce((select tries from private.exceptions where assignment_id = s.id and user_id = w.user_id), 1);
  if seen then select avg(x.got / nullif(x.outof, 0)), count(*) into avg_, n from private.work x join private.members m on m.class_id = s.class_id and m.user_id = x.user_id and m.state = 'joined' where x.assignment_id = s.id and x.try = 1 and x.done_at is not null; end if;
  return jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', private.due_for(s, w.user_id), 'limit_min', s.limit_min, 'try', w.try, 'started_at', w.started_at, 'stop_at', case when s.kind = 'test' then private.stop_at(s, w) end,
    'now', now(), 'done_at', w.done_at, 'can_retry', more, 'mode', case when seen then 'review' when w.done_at is not null then 'wait' else 'do' end,
    'items', case when seen or s.kind = 'homework' then s.items when w.done_at is null then (select coalesce(jsonb_agg(jsonb_build_object('q', private.asked(e.x->'q'), 'math', e.x->'math') order by e.i), '[]') from jsonb_array_elements(s.items) with ordinality e(x, i)) else '[]' end,
    'lessons', s.lessons, 'read', w.lessons, 'answers', case when seen or w.done_at is null then w.answers else '{}' end)
    || case when seen then jsonb_build_object('scores', w.scores, 'marks', w.marks, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'class_avg', case when n >= 5 then round(avg_ * 100) end) else '{}' end;
end $$;
create function public.work_open(p_assignment uuid, p_start boolean default false, p_retry boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment); w private.work; tries int; due timestamptz := private.due_for(s, u); fresh boolean;
begin
  perform private.close_open(s.class_id);
  select * into w from private.work where assignment_id = s.id and user_id = u order by try desc limit 1;
  tries := coalesce((select e.tries from private.exceptions e where e.assignment_id = s.id and e.user_id = u), 1);
  fresh := w.try is null or (p_retry and w.done_at is not null and w.try < tries);
  if fresh and s.kind = 'test' and not p_start then
    return jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', due, 'limit_min', s.limit_min, 'n', jsonb_array_length(s.items), 'now', now(), 'mode', case when now() > due then 'missed' else 'ready' end,
      'extra', (select extra from private.members where class_id = s.class_id and user_id = u));
  end if;
  if fresh and s.kind = 'homework' and w.try is null then   -- looking isn't starting: the row is made when the first answer arrives
    w.assignment_id := s.id; w.user_id := u; w.try := 1; w.answers := '{}'; w.lessons := '{}'; w.marks := '{}'; w.scores := '{}'; return private.show_work(s, w); end if;
  if fresh then
    if s.kind = 'test' and now() > due then raise exception 'This test has closed.' using errcode = '42501'; end if;
    if s.kind = 'test' and s.released_at is not null and not exists (select 1 from private.exceptions where assignment_id = s.id and user_id = u) then raise exception 'The answers are already out, so this test can''t be started.' using errcode = '42501'; end if;
    insert into private.work (assignment_id, user_id, try) values (s.id, u, coalesce(w.try, 0) + 1) on conflict do nothing;
    select * into w from private.work where assignment_id = s.id and user_id = u order by try desc limit 1;
  end if;
  return private.show_work(s, w);
end $$;
create function public.work_save(p_assignment uuid, p_try int, p_answers jsonb default '{}', p_lessons jsonb default '{}', p_done boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment); w private.work; k text; v jsonb; n int := jsonb_array_length(s.items); ok jsonb := '{}'; late boolean;
begin
  if jsonb_typeof(p_answers) <> 'object' or jsonb_typeof(p_lessons) <> 'object' or length(p_answers::text) > 600000 then raise exception 'That''s too much to save.' using errcode = '22023'; end if;
  if s.kind = 'homework' and p_try = 1 then insert into private.work (assignment_id, user_id) values (s.id, u) on conflict do nothing; end if;   -- homework done offline starts when it first arrives
  select * into w from private.work where assignment_id = s.id and user_id = u and try = p_try for update;
  if w.try is null then raise exception 'Start it first.' using errcode = '22023'; end if;
  if w.done_at is null then
    late := s.kind = 'test' and now() > private.stop_at(s, w) + interval '30 seconds';
    if not late then
      for k, v in select * from jsonb_each(p_answers) loop
        if k !~ '^\d{1,3}$' or k::int >= n or jsonb_typeof(v) <> 'object' or length(v::text) > 12000 then continue; end if;
        ok := ok || jsonb_build_object(k, jsonb_strip_nulls(jsonb_build_object('r', case when jsonb_typeof(v->'r') in ('number','string') then v->'r' end, 't', case when jsonb_typeof(v->'t') = 'number' then least(greatest((v->>'t')::numeric, 0), 86400000)::bigint end,
          'c', case when v->>'c' in ('sure','unsure','guess','test') then v->'c' end, 'ch', case when jsonb_typeof(v->'ch') = 'number' then least(greatest((v->>'ch')::numeric, 0), 999)::int end, 'h', case when jsonb_typeof(v->'h') = 'boolean' then v->'h' end,
          's', case when s.kind = 'homework' and v->>'s' in ('0','0.5','1') then v->'s' end)));
      end loop;
    end if;
    update private.work set answers = case when s.kind = 'homework' then ok || answers else answers || ok end,   -- homework shows the answer straight away, so the first one stands
        lessons = (select coalesce(jsonb_object_agg(e.key, now()), '{}') from jsonb_each(p_lessons) e where e.key ~ '^\d{1,2}$' and e.key::int < jsonb_array_length(s.lessons)) || lessons,
        done_at = case when late then private.stop_at(s, w) when p_done then now() end where assignment_id = s.id and user_id = u and try = p_try returning * into w;
    if w.done_at is not null then perform private.rescore(s.id, u, p_try); select * into w from private.work where assignment_id = s.id and user_id = u and try = p_try; end if;
  end if;
  if w.done_at is not null then return private.show_work(s, w) || jsonb_build_object('late', coalesce(late, false)); end if;
  return jsonb_build_object('mode', 'do', 'now', now(), 'stop_at', case when s.kind = 'test' then private.stop_at(s, w) end);
end $$;

/* ---------- the list both sides open with ---------- */
create function public.my_classes() returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); t boolean := exists (select 1 from private.teachers where user_id = u); k uuid;
begin
  for k in select class_id from private.members where user_id = u and state = 'joined' loop perform private.close_open(k); end loop;
  return jsonb_build_object('now', now(), 'teacher', t,
    'teaching', case when t then (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code, 'code_on', c.code_on, 'archived', c.archived_at is not null, 'backup_at', c.backup_at,
        'students', (select count(*) from private.members m where m.class_id = c.id and m.state = 'joined'),
        'no_ok', (select count(*) from private.members m where m.class_id = c.id and m.state = 'joined' and not m.ok),
        'open', (select count(*) from private.assignments a where a.class_id = c.id and a.due_at > now()),
        'to_mark', (select coalesce(sum(w.pending), 0) from private.work w join private.assignments a on a.id = w.assignment_id join private.members m on m.class_id = c.id and m.user_id = w.user_id and m.state = 'joined' and m.ok where a.class_id = c.id and w.done_at is not null and a.due_at > now() - interval '30 days'),
        'avg', (select round(100 * avg(w.got / nullif(w.outof, 0))) from private.work w join private.assignments a on a.id = w.assignment_id join private.members m on m.class_id = c.id and m.user_id = w.user_id and m.state = 'joined' and m.ok where a.class_id = c.id and w.try = 1 and w.done_at is not null and a.due_at > now() - interval '30 days'),
        'leaving', private.leaving(c)) order by c.archived_at is not null, c.name), '[]') from private.classes c where c.teacher = u) else '[]' end,
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'teacher', p.username, 'state', m.state, 'joined_at', m.joined_at) || case when m.state <> 'joined' then '{}' else jsonb_build_object(
        'modules', (select coalesce(jsonb_agg(jsonb_build_object('lid', x.lid, 'src', x.src, 'title', x.title, 'file', x.file, 'hash', x.hash) order by x.at), '[]') from private.class_modules x where x.class_id = c.id),
        'notices', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'body', x.body, 'at', x.at) order by x.at desc), '[]') from private.notices x where x.class_id = c.id and x.at > now() - interval '30 days'),
        'work', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'n', jsonb_array_length(a.items), 'lessons', jsonb_array_length(a.lessons), 'opens_at', a.opens_at, 'due_at', private.due_for(a, u), 'limit_min', a.limit_min,
              'locked', a.needs_full and not private.has_full(u), 'try', w.try, 'started', w.try is not null, 'done_at', w.done_at, 'answered', (select count(*) from jsonb_object_keys(w.answers)),
              'can_retry', w.done_at is not null and w.try < coalesce((select e.tries from private.exceptions e where e.assignment_id = a.id and e.user_id = u), 1),
              'pct', case when w.done_at is not null and private.is_released(a) then round(100 * w.got / nullif(w.outof, 0)) end, 'pending', case when private.is_released(a) then w.pending end, 'released', private.is_released(a)) order by private.due_for(a, u)), '[]')
            from private.assignments a left join lateral (select * from private.work w where w.assignment_id = a.id and w.user_id = u order by w.try desc limit 1) w on true where a.class_id = c.id and private.due_for(a, u) >= m.joined_at)) end order by c.name), '[]')
      from private.members m join private.classes c on c.id = m.class_id and c.archived_at is null join public.profiles p on p.id = c.teacher where m.user_id = u and m.state in ('joined','invited')));
end $$;

/* ---------- the teacher's results ---------- */
-- one answer from a student's own practice: only in modules given to the class, only since both were there
create function private.practice(c uuid, t0 timestamptz, t1 timestamptz) returns table (u uuid, lid text, cid text, qid text, at timestamptz, d jsonb) language sql stable security definer set search_path = '' as $$
  select i.user_id, cm.lid, i.data->>'cid', i.data->>'qid', to_timestamp(i.ts / 1000.0), i.data
  from private.members m join private.class_modules cm on cm.class_id = m.class_id join public.items i on i.user_id = m.user_id and i.kind = 'attempt' and i.data->>'mid' = cm.lid and not i.data ? 'work'   -- homework is counted from the work itself
  where m.class_id = c and m.state = 'joined' and m.ok and to_timestamp(i.ts / 1000.0) >= greatest(m.joined_at, cm.at, t0) and to_timestamp(i.ts / 1000.0) < t1 and jsonb_typeof(i.data->'score') = 'number' $$;
-- the oldest results a teacher is about to lose and hasn't backed up: when they go, or null
create function private.leaving(c private.classes) returns timestamptz language sql stable security definer set search_path = '' as $$
  select min(x) + interval '30 days' from (
    select private.ends(a) x from private.assignments a where a.class_id = c.id and exists (select 1 from private.work w where w.assignment_id = a.id)
    union all select p.at from private.practice(c.id, now() - interval '30 days', now() - interval '23 days') p) z
  where x between now() - interval '30 days' and now() - interval '23 days' and x > coalesce(c.backup_at, '-infinity') $$;

create function private.results(c uuid, t0 timestamptz, t1 timestamptz) returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select s.*, private.ends(s) e from private.assignments s where s.class_id = c and s.due_at >= t0 - interval '90 days'), s as (select * from a where e >= t0 and (e < t1 or t1 >= now())),
       m as (select * from private.members where class_id = c and state = 'joined' and ok)
  select jsonb_build_object(
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'kind', s.kind, 'note', s.note, 'opens_at', s.opens_at, 'due_at', s.due_at, 'limit_min', s.limit_min, 'auto', s.auto_release, 'released', case when s.kind = 'homework' then true else s.released_at is not null or (s.auto_release and now() > s.e + interval '1 minute') end,
        'full', s.needs_full, 'lessons', s.lessons, 'q', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'q'->'id', 'k', x->'q'->'kind', 'm', x->'q'->'marks', 'a', case when x->'q' ? 'accepted' then x->'q'->'accepted'->0 else x->'q'->'answer' end, 'topic', x->'topic', 'mid', x->'mid', 'cid', x->'cid', 'ct', x->'ct',
          's', left(regexp_replace(x->'q'->>'stem', '<[^>]+>', ' ', 'g'), 160)) order by i), '[]') from jsonb_array_elements(s.items) with ordinality z(x, i))) order by s.due_at desc), '[]') from s),
    'work', (select coalesce(jsonb_agg(jsonb_build_object('a', w.assignment_id, 'u', w.user_id, 'try', w.try, 'start', w.started_at, 'done', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'scores', w.scores, 'marks', w.marks, 'read', w.lessons,
        'ans', (select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value->'r') = 'string' and length(e.value->>'r') > 40 then e.value || jsonb_build_object('r', left(e.value->>'r', 40) || '…') else e.value end), '{}') from jsonb_each(w.answers) e))), '[]') from private.work w join s on s.id = w.assignment_id join m on m.user_id = w.user_id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from private.exceptions e join s on s.id = e.assignment_id),
    'practice', (select coalesce(jsonb_agg(jsonb_build_array(p.u, p.lid, p.cid, p.qid, p.at, p.d->'score', p.d->'timeMs', p.d->'conf', case when jsonb_typeof(p.d->'resp') = 'number' or length(p.d->>'resp') <= 40 then p.d->'resp' end, p.d->'hesitant')), '[]') from (select * from private.practice(c, t0, t1) order by at desc limit 20000) p),
    'read', (select coalesce(jsonb_agg(jsonb_build_array(i.user_id, i.key, i.ts)), '[]') from m join private.class_modules cm on cm.class_id = c join public.items i on i.user_id = m.user_id and i.kind = 'read' and i.key like replace(replace(cm.lid, '_', '\_'), '%', '\%') || '/%' and i.data is not null
        where to_timestamp(i.ts / 1000.0) >= greatest(m.joined_at, cm.at, t0) and to_timestamp(i.ts / 1000.0) < t1)) $$;

create function public.class_open(p_class uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin
  perform private.close_open(c.id);
  return private.results(c.id, now() - interval '30 days', now()) || jsonb_build_object('now', now(), 'class', jsonb_build_object('id', c.id, 'name', c.name, 'code', c.code, 'code_on', c.code_on, 'archived', c.archived_at is not null, 'backup_at', c.backup_at, 'leaving', private.leaving(c)),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', p.username, 'state', m.state, 'ok', m.ok, 'extra', m.extra, 'joined_at', m.joined_at, 'gone_at', m.gone_at, 'full', private.has_full(m.user_id)) order by p.username), '[]') from private.members m join public.profiles p on p.id = m.user_id
        where m.class_id = c.id and (m.state in ('joined','invited') or m.gone_at > now() - interval '30 days')),
    'modules', (select coalesce(jsonb_agg(to_jsonb(x) - 'class_id' order by x.at), '[]') from private.class_modules x where x.class_id = c.id),
    'notices', (select coalesce(jsonb_agg(to_jsonb(x) - 'class_id' order by x.at desc), '[]') from private.notices x where x.class_id = c.id and x.at > now() - interval '30 days'));
end $$;
-- one assignment in full, for marking and for seeing which wrong option people picked
create function public.class_assignment(p_assignment uuid) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  return jsonb_build_object('items', a.items, 'answers', (select coalesce(jsonb_agg(jsonb_build_object('u', w.user_id, 'try', w.try, 'answers', w.answers, 'marks', w.marks, 'scores', w.scores)), '[]')
    from private.work w join private.members m on m.class_id = a.class_id and m.user_id = w.user_id and m.state = 'joined' and m.ok where w.assignment_id = a.id and w.done_at is not null));
end $$;

/* ---------- admins ---------- */
create function public.admin_classes() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return jsonb_build_object('teachers', (select coalesce(jsonb_agg(user_id), '[]') from private.teachers),
    'bytes', (select sum(pg_total_relation_size(c.oid)) from pg_catalog.pg_class c join pg_catalog.pg_namespace n on n.oid = c.relnamespace where n.nspname = 'private' and c.relkind = 'r' and c.relname in ('classes','members','class_modules','assignments','exceptions','work','notices')),
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'teacher', p.username, 'archived', c.archived_at is not null, 'backup_at', c.backup_at,
      'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', q.username, 'state', m.state) order by q.username), '[]') from private.members m join public.profiles q on q.id = m.user_id where m.class_id = c.id and m.state in ('joined','invited')),
      'old', (select count(*) from private.assignments a where a.class_id = c.id and private.ends(a) < now() - interval '30 days')) order by p.username, c.name), '[]') from private.classes c join public.profiles p on p.id = c.teacher));
end $$;
create function public.admin_set_teacher(p_user uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); n int;
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if p_on then insert into private.teachers (user_id, given_by) values (p_user, me) on conflict do nothing; else delete from private.teachers where user_id = p_user; end if;
  get diagnostics n = row_count;
  if n > 0 then perform private.log(case when p_on then 'admin.made_teacher' else 'admin.no_longer_teacher' end, me, null, jsonb_build_object('person', who)); end if;
end $$;
-- adding someone only invites them: nothing is shared until they press Join
create function public.admin_class_member(p_class uuid, p_username text, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); c private.classes; who uuid := (select id from public.profiles where username = lower(trim(p_username)));
begin
  select * into c from private.classes where id = p_class;
  if c.id is null then raise exception 'That class is gone.' using errcode = 'P0002'; end if;
  if who is null then raise exception 'There''s nobody called %.', left(p_username, 30) using errcode = 'P0002'; end if;
  if who = c.teacher then raise exception 'They teach this class.' using errcode = '22023'; end if;
  if p_on then insert into private.members as m (class_id, user_id, state) values (c.id, who, 'invited') on conflict (class_id, user_id) do update set state = 'invited', gone_at = null, ok = false where m.state in ('left','removed');
  else update private.members set state = 'removed', gone_at = now(), ok = false where class_id = c.id and user_id = who and state in ('joined','invited'); end if;
  perform private.log(case when p_on then 'admin.added_to_class' else 'admin.took_out_of_class' end, me, null, jsonb_build_object('class', c.name, 'person', lower(trim(p_username))));
end $$;
-- results 31 to 60 days old, in case a teacher missed the backup
create function public.admin_class_old(p_class uuid) returns jsonb language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); c private.classes;
begin
  select * into c from private.classes where id = p_class; if c.id is null then raise exception 'That class is gone.' using errcode = 'P0002'; end if;
  perform private.log('admin.opened_old_results', me, null, jsonb_build_object('class', c.name));
  return private.results(c.id, now() - interval '60 days', now() - interval '30 days') || jsonb_build_object('class', jsonb_build_object('id', c.id, 'name', c.name),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('id', m.user_id, 'name', p.username, 'state', m.state, 'ok', m.ok, 'joined_at', m.joined_at)), '[]') from private.members m join public.profiles p on p.id = m.user_id where m.class_id = c.id and m.state = 'joined'),
    'modules', (select coalesce(jsonb_agg(to_jsonb(x) - 'class_id'), '[]') from private.class_modules x where x.class_id = c.id));
end $$;

create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('admin', private.is_admin(), 'suspended', private.is_suspended(), 'full_sat', private.is_admin() or exists (select 1 from private.sat_access where user_id = (select auth.uid())),
    'teacher', exists (select 1 from private.teachers where user_id = (select auth.uid()))) $$;

/* ---------- who may call what ---------- */
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_suspended(), private.is_listed(uuid), private.has_listing(uuid), private.can_read_file(text), private.can_upload(), private.full_sat_from(text), private.file_in_use(text), private.admin_can_open(text) to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure s from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
      and (p.proname ~ '^(class_|work_)' or p.proname in ('my_classes','admin_classes','admin_set_teacher','admin_class_member','admin_class_old')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s); execute format('grant execute on function %s to authenticated', f.s); end loop; end $$;
select cron.schedule('zerobloat-tidy-classes', '37 * * * *', 'select private.tidy_classes()');
