-- Exams, and AI help for teachers and admins.
-- An exam is a test with a "paper": sections, how many to answer in each, reading time, grades, and marking points for each question.
-- AI only ever suggests. It is off until an admin turns it on, it is reached only through ai_start, and ai_start refuses everyone who isn't
-- a teacher (for their own class) or an admin. Suggestions sit in their own table, which no student function reads.

alter table private.assignments add column paper jsonb;                      -- {sections: [{t, note, choose}], read: minutes, full: bool, grades: [{g, min}]}, or null for an ordinary test
alter table private.work add column away jsonb not null default '[]', add column comment text not null default '';   -- times the student left the exam page: [{at, s seconds}]
alter table private.classes add column adult_at timestamptz;                 -- when the teacher said everyone in it is 18 or older, which Google asks for before Gemini reads their work
alter table private.exceptions add column more_min int not null default 0 check (more_min between 0 and 1440);

create function private.read_until(a private.assignments, w private.work) returns timestamptz language sql stable set search_path = '' as $$
  select w.started_at + make_interval(mins => coalesce((a.paper->>'read')::int, 0)) $$;
create or replace function private.stop_at(a private.assignments, w private.work) returns timestamptz language sql stable security definer set search_path = '' as $$
  select least(private.due_for(a, w.user_id), w.started_at + make_interval(secs => 60 * (coalesce((a.paper->>'read')::int, 0) + a.limit_min * (1 + coalesce((select m.extra from private.members m where m.class_id = a.class_id and m.user_id = w.user_id), 0) / 100.0)
    + coalesce((select e.more_min from private.exceptions e where e.assignment_id = a.id and e.user_id = w.user_id), 0)))) $$;
create function private.grade(p jsonb, got numeric, outof numeric) returns text language sql immutable set search_path = '' as $$
  select x->>'g' from jsonb_array_elements(case when jsonb_typeof(p->'grades') = 'array' then p->'grades' else '[]' end) x where outof > 0 and round(100 * got / outof) >= (x->>'min')::numeric order by (x->>'min')::numeric desc limit 1 $$;
-- what the paper is out of: in a section with a choice, only as many questions as have to be answered
create function private.full_marks(a private.assignments) returns numeric language sql stable set search_path = '' as $$
  select sum(case when (a.paper->'sections'->k->>'choose') is null then m else m / n * (a.paper->'sections'->k->>'choose')::int end)
  from (select coalesce((x->>'sec')::int, 0) k, sum((x->'q'->>'marks')::numeric) m, count(*) n from jsonb_array_elements(a.items) x group by 1) z $$;

-- the same as before, and in a section with a choice only the best answers count, up to the number asked for. The rest have no score at all
create or replace function private.rescore(a uuid, u uuid, n int) returns void language plpgsql security definer set search_path = '' as $$
declare s private.assignments; w private.work; i int := 0; it jsonb; ans jsonb; m numeric; mk numeric; sc jsonb := '{}'; done_ jsonb := '{}'; g numeric := 0; o numeric := 0; p int := 0; k int; c int; blank boolean;
begin
  select * into s from private.assignments where id = a; select * into w from private.work where assignment_id = a and user_id = u and try = n;
  for it in select * from jsonb_array_elements(s.items) loop
    ans := w.answers->(i::text); m := (w.marks->(i::text)->>'m')::numeric; blank := ans is null or coalesce(ans->>'r', '') = '' and ans->'s' is null;
    if m is null then
      if blank then m := 0;
      else m := private.mark(it->'q', ans->'r');
        if m is null then p := p + 1; if s.kind = 'homework' then m := (ans->>'s')::numeric; end if; end if; end if;
    end if;
    if not blank or m > 0 then done_ := done_ || jsonb_build_object(i::text, true); end if;
    if m is not null then sc := sc || jsonb_build_object(i::text, m); end if;
    i := i + 1;
  end loop;
  for k, c in select (z.i - 1)::int, (z.x->>'choose')::int from jsonb_array_elements(case when s.paper is null then '[]' else s.paper->'sections' end) with ordinality z(x, i) where z.x->>'choose' is not null loop
    sc := sc - coalesce((select array_agg(q.i) from (select (e.i - 1)::text i, row_number() over (order by done_ ? (e.i - 1)::text desc, (sc->>((e.i - 1)::text))::numeric desc nulls first, e.i) r
      from jsonb_array_elements(s.items) with ordinality e(x, i) where coalesce((e.x->>'sec')::int, 0) = k) q where q.r > c), '{}');
  end loop;
  select coalesce(sum((e.value)::text::numeric * (s.items->e.key::int->'q'->>'marks')::numeric), 0), coalesce(sum((s.items->e.key::int->'q'->>'marks')::numeric), 0) into g, o from jsonb_each(sc) e;
  update private.work set scores = sc, got = round(g, 2), outof = o, pending = p where assignment_id = a and user_id = u and try = n;
end $$;

/* ---------- what a student gets: the same functions, now with the paper's sections, reading time, grade and comment ---------- */
create or replace function private.show_work(s private.assignments, w private.work) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare seen boolean := w.done_at is not null and private.is_released(s); more boolean; avg_ numeric; n int;
begin
  more := w.done_at is not null and w.try < coalesce((select tries from private.exceptions where assignment_id = s.id and user_id = w.user_id), 1);
  if seen then select avg(x.got / nullif(x.outof, 0)), count(*) into avg_, n from private.work x join private.members m on m.class_id = s.class_id and m.user_id = x.user_id and m.state = 'joined' where x.assignment_id = s.id and x.try = 1 and x.done_at is not null; end if;
  return jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', private.due_for(s, w.user_id), 'limit_min', s.limit_min, 'paper', s.paper - 'grades', 'read_until', case when s.paper is not null then private.read_until(s, w) end, 'try', w.try, 'started_at', w.started_at, 'stop_at', case when s.kind = 'test' then private.stop_at(s, w) end,
    'now', now(), 'done_at', w.done_at, 'can_retry', more, 'mode', case when seen then 'review' when w.done_at is not null then 'wait' else 'do' end,
    'items', case when seen or s.kind = 'homework' then s.items when w.done_at is null then (select coalesce(jsonb_agg(jsonb_build_object('q', private.asked(e.x->'q'), 'math', e.x->'math', 'sec', e.x->'sec') order by e.i), '[]') from jsonb_array_elements(s.items) with ordinality e(x, i)) else '[]' end,
    'lessons', s.lessons, 'read', w.lessons, 'answers', case when seen or w.done_at is null then w.answers else '{}' end)
    || case when seen then jsonb_build_object('comment', w.comment, 'grade', private.grade(s.paper, w.got, w.outof), 'scores', w.scores, 'marks', w.marks, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'class_avg', case when n >= 5 then round(avg_ * 100) end) else '{}' end;
end $$;
create or replace function public.work_open(p_assignment uuid, p_start boolean default false, p_retry boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment); w private.work; tries int; due timestamptz := private.due_for(s, u); fresh boolean;
begin
  perform private.close_open(s.class_id);
  select * into w from private.work where assignment_id = s.id and user_id = u order by try desc limit 1;
  tries := coalesce((select e.tries from private.exceptions e where e.assignment_id = s.id and e.user_id = u), 1);
  fresh := w.try is null or (p_retry and w.done_at is not null and w.try < tries);
  if fresh and s.kind = 'test' and not p_start then
    return jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', due, 'limit_min', s.limit_min, 'n', jsonb_array_length(s.items), 'paper', case when s.paper is not null then (s.paper - 'grades') || jsonb_build_object('marks', private.full_marks(s), 'counts', (select jsonb_object_agg(k, c) from (select x->>'sec' k, count(*) c from jsonb_array_elements(s.items) x group by 1) z)) end, 'now', now(), 'mode', case when now() > due then 'missed' else 'ready' end,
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
create or replace function public.work_save(p_assignment uuid, p_try int, p_answers jsonb default '{}', p_lessons jsonb default '{}', p_done boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment); w private.work; k text; v jsonb; n int := jsonb_array_length(s.items); ok jsonb := '{}'; late boolean;
begin
  if jsonb_typeof(p_answers) <> 'object' or jsonb_typeof(p_lessons) <> 'object' or length(p_answers::text) > 600000 then raise exception 'That''s too much to save.' using errcode = '22023'; end if;
  if s.kind = 'homework' and p_try = 1 then insert into private.work (assignment_id, user_id) values (s.id, u) on conflict do nothing; end if;   -- homework done offline starts when it first arrives
  select * into w from private.work where assignment_id = s.id and user_id = u and try = p_try for update;
  if w.try is null then raise exception 'Start it first.' using errcode = '22023'; end if;
  if w.done_at is null then
    late := s.kind = 'test' and now() > private.stop_at(s, w) + interval '30 seconds';
    if not late and (s.paper is null or now() >= private.read_until(s, w) - interval '2 seconds') then   -- nothing can be written during reading time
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
create or replace function public.my_classes() returns jsonb language plpgsql security definer set search_path = '' as $$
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
        'work', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'exam', a.paper is not null, 'n', jsonb_array_length(a.items), 'lessons', jsonb_array_length(a.lessons), 'opens_at', a.opens_at, 'due_at', private.due_for(a, u), 'limit_min', a.limit_min,
              'locked', a.needs_full and not private.has_full(u), 'try', w.try, 'started', w.try is not null, 'done_at', w.done_at, 'answered', (select count(*) from jsonb_object_keys(w.answers)),
              'can_retry', w.done_at is not null and w.try < coalesce((select e.tries from private.exceptions e where e.assignment_id = a.id and e.user_id = u), 1),
              'pct', case when w.done_at is not null and private.is_released(a) then round(100 * w.got / nullif(w.outof, 0)) end, 'pending', case when private.is_released(a) then w.pending end, 'released', private.is_released(a)) order by private.due_for(a, u)), '[]')
            from private.assignments a left join lateral (select * from private.work w where w.assignment_id = a.id and w.user_id = u order by w.try desc limit 1) w on true where a.class_id = c.id and private.due_for(a, u) >= m.joined_at)) end order by c.name), '[]')
      from private.members m join private.classes c on c.id = m.class_id and c.archived_at is null join public.profiles p on p.id = c.teacher where m.user_id = u and m.state in ('joined','invited')));
end $$;
create or replace function private.results(c uuid, t0 timestamptz, t1 timestamptz) returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select s.*, private.ends(s) e from private.assignments s where s.class_id = c and s.due_at >= t0 - interval '90 days'), s as (select * from a where e >= t0 and (e < t1 or t1 >= now())),
       m as (select * from private.members where class_id = c and state = 'joined' and ok)
  select jsonb_build_object(
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'kind', s.kind, 'exam', s.paper is not null, 'note', s.note, 'opens_at', s.opens_at, 'due_at', s.due_at, 'limit_min', s.limit_min, 'auto', s.auto_release, 'released', case when s.kind = 'homework' then true else s.released_at is not null or (s.auto_release and now() > s.e + interval '1 minute') end,
        'full', s.needs_full, 'lessons', s.lessons, 'q', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'q'->'id', 'k', x->'q'->'kind', 'm', x->'q'->'marks', 'a', case when x->'q' ? 'accepted' then x->'q'->'accepted'->0 else x->'q'->'answer' end, 'topic', x->'topic', 'mid', x->'mid', 'cid', x->'cid', 'ct', x->'ct',
          's', left(regexp_replace(x->'q'->>'stem', '<[^>]+>', ' ', 'g'), 160)) order by i), '[]') from jsonb_array_elements(s.items) with ordinality z(x, i))) order by s.due_at desc), '[]') from s),
    'work', (select coalesce(jsonb_agg(jsonb_build_object('a', w.assignment_id, 'u', w.user_id, 'try', w.try, 'start', w.started_at, 'done', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'scores', w.scores, 'marks', w.marks, 'read', w.lessons,
        'ans', (select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value->'r') = 'string' and length(e.value->>'r') > 40 then e.value || jsonb_build_object('r', left(e.value->>'r', 40) || '…') else e.value end), '{}') from jsonb_each(w.answers) e))), '[]') from private.work w join s on s.id = w.assignment_id join m on m.user_id = w.user_id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from private.exceptions e join s on s.id = e.assignment_id),
    'practice', (select coalesce(jsonb_agg(jsonb_build_array(p.u, p.lid, p.cid, p.qid, p.at, p.d->'score', p.d->'timeMs', p.d->'conf', case when jsonb_typeof(p.d->'resp') = 'number' or length(p.d->>'resp') <= 40 then p.d->'resp' end, p.d->'hesitant')), '[]') from (select * from private.practice(c, t0, t1) order by at desc limit 20000) p),
    'read', (select coalesce(jsonb_agg(jsonb_build_array(i.user_id, i.key, i.ts)), '[]') from m join private.class_modules cm on cm.class_id = c join public.items i on i.user_id = m.user_id and i.kind = 'read' and i.key like replace(replace(cm.lid, '_', '\_'), '%', '\%') || '/%' and i.data is not null
        where to_timestamp(i.ts / 1000.0) >= greatest(m.joined_at, cm.at, t0) and to_timestamp(i.ts / 1000.0) < t1)) $$;
-- the exam page tells the teacher when a student went somewhere else. It says how often and how long, never where
create function public.exam_away(p_assignment uuid, p_try int, p_seconds numeric) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment);
begin
  update private.work set away = away || jsonb_build_object('at', now(), 's', round(least(greatest(coalesce(p_seconds, 0), 0), 86400))) where assignment_id = s.id and user_id = u and try = p_try and done_at is null and s.paper is not null and jsonb_array_length(away) < 200;
end $$;

/* ---------- setting an exam ---------- */
create function private.ok_key(k jsonb, marks numeric) returns boolean language plpgsql immutable set search_path = '' as $$   -- marking points: [{p what earns it, m marks}], adding up to the question's marks
begin
  if k is null or k = '[]' or k = 'null' then return true; end if;
  if jsonb_typeof(k) <> 'array' or jsonb_array_length(k) > 30 then return false; end if;
  if exists (select 1 from jsonb_array_elements(k) x where jsonb_typeof(x->'p') is distinct from 'string' or length(x->>'p') not between 1 and 600 or jsonb_typeof(x->'m') is distinct from 'number' or (x->>'m')::numeric not between 0 and 100) then return false; end if;
  return abs((select sum((x->>'m')::numeric) from jsonb_array_elements(k) x) - marks) < 0.01;
end $$;
create function public.exam_set(p_class uuid, p jsonb) returns uuid language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class); a jsonb := p->'paper'; x jsonb; sec jsonb := '[]'; gr jsonb; n int; k int := 0; ch int; prev int := 0; i uuid;
begin
  if jsonb_typeof(a->'sections') is distinct from 'array' or jsonb_array_length(a->'sections') not between 1 and 12 or jsonb_typeof(p->'items') is distinct from 'array' then raise exception 'An exam needs between 1 and 12 sections.' using errcode = '22023'; end if;
  if jsonb_typeof(p->'limit_min') is distinct from 'number' or (p->>'limit_min')::numeric not between 5 and 600 then raise exception 'Give the exam between 5 and 600 minutes.' using errcode = '22023'; end if;
  if coalesce((a->>'read')::int, 0) not between 0 and 60 then raise exception 'Reading time can be up to 60 minutes.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(p->'items') loop
    k := k + 1;
    if jsonb_typeof(x->'sec') is distinct from 'number' or (x->>'sec')::int not between prev and jsonb_array_length(a->'sections') - 1 then raise exception 'The questions aren''t in the order of their sections.' using errcode = '22023'; end if;
    if not private.ok_key(x->'key', (x->'q'->>'marks')::numeric) then raise exception 'The marking points for question % don''t add up to its marks.', k using errcode = '22023'; end if;
    prev := (x->>'sec')::int;
  end loop;
  k := 0;
  for x in select * from jsonb_array_elements(a->'sections') loop
    select count(*) into n from jsonb_array_elements(p->'items') q where (q->>'sec')::int = k;
    if length(trim(coalesce(x->>'t', ''))) not between 1 and 80 or length(coalesce(x->>'note', '')) > 600 then raise exception 'Every section needs a name.' using errcode = '22023'; end if;
    if n = 0 then raise exception '% has no questions in it.', x->>'t' using errcode = '22023'; end if;
    ch := (x->>'choose')::int; if ch >= n then ch := null; end if;
    if ch < 1 or ch is not null and (select count(distinct (q->'q'->>'marks')::numeric) from jsonb_array_elements(p->'items') q where (q->>'sec')::int = k) > 1 then raise exception 'In %, students pick which questions to answer, so they all need the same marks.', x->>'t' using errcode = '22023'; end if;
    sec := sec || jsonb_strip_nulls(jsonb_build_object('t', trim(x->>'t'), 'note', nullif(trim(x->>'note'), ''), 'choose', ch)); k := k + 1;
  end loop;
  select coalesce(jsonb_agg(jsonb_build_object('g', left(trim(g->>'g'), 12), 'min', (g->>'min')::numeric) order by (g->>'min')::numeric desc), '[]') into gr from jsonb_array_elements(case when jsonb_typeof(a->'grades') = 'array' then a->'grades' else '[]' end) g where trim(coalesce(g->>'g', '')) <> '' and (g->>'min')::numeric between 0 and 100;
  if jsonb_array_length(gr) > 15 then raise exception 'That''s too many grades.' using errcode = '22023'; end if;
  i := public.class_assign(c.id, (p - 'paper' - 'lessons') || '{"kind": "test", "auto_release": false}');
  update private.assignments set paper = jsonb_build_object('sections', sec, 'read', coalesce((a->>'read')::int, 0), 'full', coalesce((a->>'full')::boolean, false), 'grades', gr) where id = i;
  return i;
end $$;

/* ---------- running it and marking it. These work for every kind of work, not only exams ---------- */
create function private.sees(a private.assignments) returns table (u uuid, name text, extra int) language sql stable security definer set search_path = '' as $$
  select m.user_id, p.username, m.extra from private.members m join public.profiles p on p.id = m.user_id where m.class_id = a.class_id and m.state = 'joined' $$;
create function public.exam_desk(p_assignment uuid, p_live boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  perform private.close_open(a.class_id);
  return jsonb_build_object('now', now(), 'id', a.id, 'title', a.title, 'kind', a.kind, 'paper', a.paper, 'marks', private.full_marks(a), 'n', jsonb_array_length(a.items), 'opens_at', a.opens_at, 'due_at', a.due_at, 'limit_min', a.limit_min, 'released', private.is_released(a), 'class_id', a.class_id, 'ai', (select jsonb_build_object('on', s.on_, 'ask_age', s.provider = 'gemini' and not exists (select 1 from private.classes c where c.id = a.class_id and c.adult_at is not null)) from private.ai_settings s),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('u', s.u, 'name', s.name, 'extra', s.extra, 'due_at', private.due_for(a, s.u), 'more', coalesce(e.more_min, 0), 'work', (select coalesce(jsonb_agg(
        jsonb_build_object('try', w.try, 'started_at', w.started_at, 'stop_at', case when a.kind = 'test' then private.stop_at(a, w) end, 'done_at', w.done_at, 'away', w.away, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'grade', private.grade(a.paper, w.got, w.outof),
          'answered', (select count(*) from jsonb_each(w.answers) z where coalesce(z.value->>'r', '') <> ''))
        || case when p_live or w.done_at is null then '{}' else jsonb_build_object('answers', w.answers, 'marks', w.marks, 'scores', w.scores, 'comment', w.comment,
          'ai', (select coalesce(jsonb_object_agg(x.q::text, jsonb_build_object('got', x.got, 'points', x.points, 'why', x.why, 'sure', x.sure, 'flag', x.flag)), '{}') from private.ai_marks x where x.assignment_id = a.id and x.user_id = w.user_id and x.try = w.try)) end order by w.try), '[]')
        from private.work w where w.assignment_id = a.id and w.user_id = s.u)) order by s.name), '[]') from private.sees(a) s left join private.exceptions e on e.assignment_id = a.id and e.user_id = s.u))
    || case when p_live then '{}' else jsonb_build_object('items', a.items) end;
end $$;
-- minutes for one person, or for everyone still writing. With p_back, someone whose exam closed gets back in where they were
create function public.exam_more(p_assignment uuid, p_minutes int, p_user uuid default null, p_back boolean default false) returns int language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); r private.work; n int := 0; stop timestamptz; add_ int;
begin
  if p_minutes not between 1 and 180 or p_back and p_user is null then raise exception 'Give between 1 and 180 minutes.' using errcode = '22023'; end if;
  if p_back and private.is_released(a) then raise exception 'The answers are already out, so nobody can go back in.' using errcode = '42501'; end if;
  perform private.close_open(a.class_id);
  for r in select w.* from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id and (p_user is null or w.user_id = p_user) and (w.done_at is null) <> p_back and w.try = (select max(try) from private.work z where z.assignment_id = a.id and z.user_id = w.user_id) for update of w loop
    stop := private.stop_at(a, r); add_ := p_minutes; if p_back then add_ := p_minutes + greatest(0, ceil(extract(epoch from now() - stop) / 60))::int; end if;
    insert into private.exceptions as e (assignment_id, user_id, due_at, tries, more_min) values (a.id, r.user_id, greatest(private.due_for(a, r.user_id), stop + make_interval(mins => add_)), greatest(1, r.try), least(add_, 1440))
      on conflict (assignment_id, user_id) do update set due_at = greatest(private.due_for(a, r.user_id), excluded.due_at), more_min = least(1440, e.more_min + add_);
    if p_back then
      update private.work set done_at = null, marks = '{}', scores = '{}', got = 0, outof = 0, pending = 0 where assignment_id = a.id and user_id = r.user_id and try = r.try;
      delete from private.ai_marks where assignment_id = a.id and user_id = r.user_id and try = r.try;
    end if;
    n := n + 1;
  end loop;
  if n = 0 then raise exception '%', case when p_back then 'They have nothing to go back to.' when p_user is null then 'Nobody is writing it right now.' else 'They aren''t writing it right now.' end using errcode = 'P0002'; end if;
  perform private.log('class.gave_time', (select auth.uid()), null, jsonb_build_object('title', a.title, 'minutes', p_minutes, 'people', n)); return n;
end $$;
create function public.exam_collect(p_assignment uuid, p_user uuid default null) returns int language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); r record; n int := 0;
begin
  if a.kind <> 'test' then raise exception 'Only a test or an exam can be collected.' using errcode = '22023'; end if;
  for r in select w.user_id, w.try from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id and w.done_at is null and (p_user is null or w.user_id = p_user) for update of w loop
    update private.work set done_at = least(now(), private.stop_at(a, private.work.*)) where assignment_id = a.id and user_id = r.user_id and try = r.try; perform private.rescore(a.id, r.user_id, r.try); n := n + 1;
  end loop;
  perform private.log('class.collected', (select auth.uid()), null, jsonb_build_object('title', a.title, 'people', n)); return n;
end $$;
create function public.exam_comment(p_assignment uuid, p_user uuid, p_try int, p_text text) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  update private.work set comment = left(coalesce(p_text, ''), 2000) where assignment_id = a.id and user_id = p_user and try = p_try and done_at is not null and exists (select 1 from private.sees(a) s where s.u = p_user);
  if not found then raise exception 'That work isn''t there.' using errcode = 'P0002'; end if;
end $$;
-- a wrong answer key happens. Changing it marks everyone again; marks the teacher gave by hand stay
create function public.exam_fix(p_assignment uuid, p_q int, p jsonb) returns int language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); it jsonb := a.items->p_q; q jsonb := it->'q'; r record; n int := 0;
begin
  if q is null then raise exception 'That question isn''t there.' using errcode = '22023'; end if;
  if p ? 'key' then if not private.ok_key(p->'key', (q->>'marks')::numeric) then raise exception 'The marking points don''t add up to %.', (q->>'marks')::numeric using errcode = '22023'; end if; it := jsonb_set(it, '{key}', p->'key'); end if;
  if p ? 'answer' then
    if q->>'kind' <> 'mcq' or jsonb_typeof(p->'answer') <> 'number' or (p->>'answer')::numeric not in (select generate_series(0, jsonb_array_length(q->'options') - 1)) then raise exception 'That isn''t one of the options.' using errcode = '22023'; end if;
    q := jsonb_set(q, '{answer}', p->'answer'); end if;
  if p ? 'accepted' then
    if q->>'kind' not in ('numerical','numeric') or jsonb_typeof(p->'accepted') <> 'array' or jsonb_array_length(p->'accepted') not between 1 and 10 or exists (select 1 from jsonb_array_elements_text(p->'accepted') x where private.grid_num(x) is null) then raise exception 'The right answer has to be a number or a fraction, like 7/2.' using errcode = '22023'; end if;
    q := jsonb_set(q, '{accepted}', p->'accepted'); end if;
  if p ? 'solution' then q := jsonb_set(q, '{solution}', to_jsonb(left(p->>'solution', 20000))); end if;
  update private.assignments set items = jsonb_set(items, array[p_q::text], jsonb_set(it, '{q}', q)) where id = a.id;
  delete from private.ai_marks where assignment_id = a.id and private.ai_marks.q = p_q;
  for r in select user_id, try from private.work where assignment_id = a.id and done_at is not null loop perform private.rescore(a.id, r.user_id, r.try); n := n + 1; end loop;
  perform private.log('class.fixed_key', (select auth.uid()), null, jsonb_build_object('title', a.title, 'question', p_q + 1)); return n;
end $$;
-- results go out only when nobody is writing and a person has settled every written answer
create function public.exam_release(p_assignment uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); n int;
begin
  perform private.close_open(a.class_id);
  select count(*) into n from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id and w.done_at is null;
  if n > 0 then raise exception '% still writing. Collect the papers first.', case when n = 1 then 'Someone is' else n || ' people are' end using errcode = '22023'; end if;
  select coalesce(sum(w.pending), 0) into n from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id;
  if n > 0 then raise exception '% to mark before results can go out.', case when n = 1 then 'There''s 1 written answer' else 'There are ' || n || ' written answers' end using errcode = '22023'; end if;
  update private.assignments set released_at = now() where id = a.id; perform private.log('class.released', (select auth.uid()), null, jsonb_build_object('title', a.title));
end $$;

/* ---------- AI ---------- */
create table private.ai_settings (id boolean primary key default true check (id), on_ boolean not null default false, provider text not null default 'gemini' check (provider in ('gemini','openai')), model text not null default '' check (length(model) <= 100),
  teacher_day int not null default 300 check (teacher_day between 0 and 100000), admin_day int not null default 100 check (admin_day between 0 and 10000));
insert into private.ai_settings default values;
create table private.ai_jobs (id uuid primary key default gen_random_uuid(), user_id uuid not null references public.profiles on delete cascade, task text not null, assignment_id uuid references private.assignments on delete cascade, n int not null default 1,
  state text not null default 'open' check (state in ('open','ok','failed')), tokens_in int not null default 0, tokens_out int not null default 0, error text, at timestamptz not null default now());
create index ai_jobs_user on private.ai_jobs (user_id, at); create index ai_jobs_assignment on private.ai_jobs (assignment_id);
create table private.ai_marks (assignment_id uuid not null, user_id uuid not null, try int not null, q int not null, got numeric not null, points jsonb not null default '[]', why text not null default '', sure text not null default 'low', flag text not null default '', at timestamptz not null default now(),
  primary key (assignment_id, user_id, try, q), foreign key (assignment_id, user_id, try) references private.work on delete cascade);
do $$ declare t text; begin foreach t in array array['ai_settings','ai_jobs','ai_marks'] loop execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t); end loop; end $$;

-- the only way in. It decides who may ask, counts it, and hands over what the model needs: for marking, that is the question, the key and the answers, with no names
create function public.ai_start(p_task text, p_n int default 1, p_assignment uuid default null, p_list jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid; s private.ai_settings; used int; cap int; a private.assignments; x jsonb := '{}'; n int := greatest(1, least(coalesce(p_n, 1), 100)); j uuid;
begin
  if p_task = 'admin' or p_task = 'try' then u := private.admin_only(); elsif p_task in ('mark','key') then u := private.teacher_me(); else raise exception 'Unknown request.' using errcode = '22023'; end if;
  select * into s from private.ai_settings;
  if not s.on_ and p_task <> 'try' then raise exception 'AI is off. An admin can turn it on in the console.' using errcode = '42501'; end if;
  if p_task = 'mark' then
    a := private.my_assignment(p_assignment);
    if s.provider = 'gemini' and not exists (select 1 from private.classes c where c.id = a.class_id and c.adult_at is not null) then raise exception 'Say first that everyone in this class is 18 or older.' using errcode = 'P0018'; end if;
    if jsonb_typeof(p_list) is distinct from 'array' or jsonb_array_length(p_list) not between 1 and 10 then raise exception 'Ask for 1 to 10 answers at a time.' using errcode = '22023'; end if;
    select jsonb_build_object('answers', coalesce(jsonb_agg(jsonb_build_object('u', w.user_id, 'try', w.try, 'q', l.q, 'answer', left(w.answers->(l.q::text)->>'r', 8000))), '[]'), 'questions', coalesce(jsonb_object_agg(l.q::text, jsonb_build_object('q', (a.items->l.q->'q') - 'feedback' - 'desmos', 'key', a.items->l.q->'key')), '{}')), count(*) into x, n
      from (select distinct (z->>'u')::uuid u, (z->>'try')::int try, (z->>'q')::int q from jsonb_array_elements(p_list) z) l join private.work w on w.assignment_id = a.id and w.user_id = l.u and w.try = l.try and w.done_at is not null join private.sees(a) p on p.u = w.user_id
      where coalesce(w.answers->(l.q::text)->>'r', '') <> '' and private.mark(a.items->l.q->'q', w.answers->(l.q::text)->'r') is null;
    if n = 0 then raise exception 'There''s nothing there to mark.' using errcode = 'P0002'; end if;
  end if;
  cap := case when p_task in ('admin','try') then s.admin_day else s.teacher_day end;
  perform pg_advisory_xact_lock(hashtext('ai' || u::text));
  select coalesce(sum(k.n), 0) into used from private.ai_jobs k where k.user_id = u and k.at > now() - interval '1 day' and k.state <> 'failed' and (k.task in ('admin','try')) = (p_task in ('admin','try'));
  if used + n > cap then raise exception 'That''s today''s limit for AI (%). It frees up over the next day.', cap using errcode = '54000'; end if;
  insert into private.ai_jobs (user_id, task, assignment_id, n) values (u, p_task, a.id, n) returning id into j;
  return x || jsonb_build_object('job', j, 'provider', s.provider, 'model', s.model);
end $$;
create function public.ai_adults(p_class uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin update private.classes set adult_at = case when p_on then now() end where id = c.id; perform private.log(case when p_on then 'class.said_all_adults' else 'class.not_all_adults' end, c.teacher, null, jsonb_build_object('class', c.name)); end $$;
create function public.svc_ai_done(p_job uuid, p_ok boolean, p_in int default 0, p_out int default 0, p_error text default null, p_marks jsonb default '[]') returns void language plpgsql security definer set search_path = '' as $$
declare j private.ai_jobs;
begin
  update private.ai_jobs set state = case when p_ok then 'ok' else 'failed' end, tokens_in = coalesce(p_in, 0), tokens_out = coalesce(p_out, 0), error = left(p_error, 300) where id = p_job and state = 'open' returning * into j;
  if j.id is null then raise exception 'no such job'; end if;
  if j.task = 'mark' and p_ok then
    insert into private.ai_marks as m (assignment_id, user_id, try, q, got, points, why, sure, flag)
      select w.assignment_id, w.user_id, w.try, (x->>'q')::int, least(greatest((x->>'got')::numeric, 0), (a.items->(x->>'q')::int->'q'->>'marks')::numeric), x->'points', left(x->>'why', 1000), case when x->>'sure' in ('high','medium') then x->>'sure' else 'low' end, left(coalesce(x->>'flag', ''), 300)
      from jsonb_array_elements(p_marks) x join private.work w on w.assignment_id = j.assignment_id and w.user_id = (x->>'u')::uuid and w.try = (x->>'try')::int and w.done_at is not null join private.assignments a on a.id = w.assignment_id
      where (x->>'q')::int between 0 and jsonb_array_length(a.items) - 1
      on conflict (assignment_id, user_id, try, q) do update set got = excluded.got, points = excluded.points, why = excluded.why, sure = excluded.sure, flag = excluded.flag, at = now();
  end if;
end $$;
create function public.ai_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$   -- for a teacher: is it on, and how much is left today
declare u uuid := private.teacher_me();
begin return (select jsonb_build_object('on', s.on_, 'left', greatest(0, s.teacher_day - (select coalesce(sum(k.n), 0) from private.ai_jobs k where k.user_id = u and k.at > now() - interval '1 day' and k.state <> 'failed' and k.task in ('mark','key')))) from private.ai_settings s); end $$;
create function public.admin_ai() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select jsonb_build_object('on', s.on_, 'provider', s.provider, 'model', s.model, 'teacher_day', s.teacher_day, 'admin_day', s.admin_day,
    'use', (select coalesce(jsonb_agg(to_jsonb(z) order by z.n desc), '[]') from (select p.username, sum(k.n) filter (where k.state = 'ok') n, count(*) filter (where k.state = 'failed') failed, sum(k.tokens_in + k.tokens_out) tokens from private.ai_jobs k join public.profiles p on p.id = k.user_id where k.at > now() - interval '30 days' group by 1) z),
    'errors', (select coalesce(jsonb_agg(jsonb_build_object('at', z.at, 'task', z.task, 'error', z.error)), '[]') from (select * from private.ai_jobs where state = 'failed' order by at desc limit 8) z)) from private.ai_settings s);
end $$;
create function public.admin_ai_set(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin
  update private.ai_settings set on_ = coalesce((p->>'on')::boolean, on_), provider = coalesce(p->>'provider', provider), model = coalesce(trim(p->>'model'), model), teacher_day = coalesce((p->>'teacher_day')::int, teacher_day), admin_day = coalesce((p->>'admin_day')::int, admin_day);
  perform private.log('admin.changed_ai', me, null, p - 'model');
end $$;
create function private.tidy_ai() returns void language sql security definer set search_path = '' as $$ delete from private.ai_jobs where at < now() - interval '60 days'; update private.ai_jobs set state = 'failed', error = 'no answer came back' where state = 'open' and at < now() - interval '10 minutes'; $$;
select cron.schedule('zerobloat-tidy-ai', '47 * * * *', 'select private.tidy_ai()');

/* ---------- who may call what ---------- */
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.is_admin(), private.is_suspended(), private.is_listed(uuid), private.has_listing(uuid), private.can_read_file(text), private.can_upload(), private.full_sat_from(text), private.file_in_use(text), private.admin_can_open(text) to authenticated;
do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname from pg_catalog.pg_proc p join pg_catalog.pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and (p.proname ~ '^exam_' or p.proname in ('ai_start','ai_state','ai_adults','admin_ai','admin_ai_set','svc_ai_done')) loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s); execute format('grant execute on function %s to %s', f.s, case when f.proname = 'svc_ai_done' then 'service_role' else 'authenticated' end); end loop; end $$;
