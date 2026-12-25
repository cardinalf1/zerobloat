-- Graded homework: students answer, the AI checks the written answers against the key, the teacher looks them over and sends the grades back.
-- "hold" on homework means answers and marks stay hidden until then. Homework without it works as before: the answer shows after each question.
-- Also: one press takes the AI's clear suggestions, and each student gets a page about how they're doing.
alter table private.assignments add column hold boolean not null default false check (not hold or kind = 'homework');
update private.ai_settings set teacher_day = 1000 where id and teacher_day = 300;          -- 300 answers is one class's homework. The Lite models take about ten answers in one request
alter table private.ai_settings alter column teacher_day set default 1000;
alter table private.ai_marks add column say text not null default '';                      -- feedback written for the student. They get it only as the note on a mark the teacher gave


create or replace function private.is_released(a private.assignments) returns boolean language sql stable security definer set search_path = '' as $$
  select a.kind = 'homework' and not a.hold or a.released_at is not null or (a.kind = 'test' and a.auto_release and now() > private.ends(a) + interval '1 minute') $$;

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
    if not private.ok_key(it->'key', (q->>'marks')::numeric) then raise exception 'The marking points for one of the questions don''t add up to its marks.' using errcode = '22023'; end if;
    if coalesce(it->>'full', '') = 'true' or it->>'mid' = 'sat-digital' or q->>'id' like 'cb-%' or coalesce(q->>'full', '') not in ('', 'false', '0') then full_ := true; end if;
  end loop;
  if L @> '[{"mid":"sat-digital"}]' then full_ := true; end if;
  if full_ and not private.has_full(c.teacher) then raise exception 'That''s from the SAT, which your account doesn''t have.' using errcode = '42501'; end if;
  insert into private.assignments (class_id, kind, title, note, items, lessons, needs_full, opens_at, due_at, limit_min, auto_release, hold)
    values (c.id, p->>'kind', trim(p->>'title'), coalesce(p->>'note', ''), p->'items', L, full_, coalesce((p->>'opens_at')::timestamptz, now()), (p->>'due_at')::timestamptz,
      case when p->>'kind' = 'test' then (p->>'limit_min')::int end, coalesce((p->>'auto_release')::boolean, true), p->>'kind' = 'homework' and coalesce((p->>'hold')::boolean, false)) returning id into i;
  perform private.log('class.set_work', c.teacher, null, jsonb_build_object('class', c.name, 'title', trim(p->>'title'), 'kind', p->>'kind', 'questions', n));
  return i;
end $$;

create or replace function private.show_work(s private.assignments, w private.work) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare seen boolean := w.done_at is not null and private.is_released(s); more boolean; avg_ numeric; n int;
begin
  more := w.done_at is not null and w.try < coalesce((select tries from private.exceptions where assignment_id = s.id and user_id = w.user_id), 1);
  if seen then select avg(x.got / nullif(x.outof, 0)), count(*) into avg_, n from private.work x join private.members m on m.class_id = s.class_id and m.user_id = x.user_id and m.state = 'joined' where x.assignment_id = s.id and x.try = 1 and x.done_at is not null; end if;
  return jsonb_build_object('id', s.id, 'kind', s.kind, 'hold', s.hold, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', private.due_for(s, w.user_id), 'limit_min', s.limit_min, 'paper', s.paper - 'grades', 'read_until', case when s.paper is not null then private.read_until(s, w) end, 'try', w.try, 'started_at', w.started_at, 'stop_at', case when s.kind = 'test' then private.stop_at(s, w) end,
    'now', now(), 'done_at', w.done_at, 'can_retry', more, 'mode', case when seen then 'review' when w.done_at is not null then 'wait' else 'do' end,
    'items', case when seen or s.kind = 'homework' and not s.hold then s.items when w.done_at is null then (select coalesce(jsonb_agg(jsonb_build_object('q', private.asked(e.x->'q'), 'math', e.x->'math', 'sec', e.x->'sec') order by e.i), '[]') from jsonb_array_elements(s.items) with ordinality e(x, i)) else '[]' end,
    'lessons', s.lessons, 'read', w.lessons, 'answers', case when seen or w.done_at is null then w.answers else '{}' end)
    || case when seen then jsonb_build_object('comment', w.comment, 'grade', private.grade(s.paper, w.got, w.outof), 'scores', w.scores, 'marks', w.marks, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'class_avg', case when n >= 5 then round(avg_ * 100) end) else '{}' end;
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
          's', case when s.kind = 'homework' and not s.hold and v->>'s' in ('0','0.5','1') then v->'s' end)));
      end loop;
    end if;
    update private.work set answers = case when s.kind = 'homework' and not s.hold then ok || answers else answers || ok end,   -- when the answer shows straight away, the first one stands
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
        'work', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'title', a.title, 'kind', a.kind, 'hold', a.hold, 'released_at', a.released_at, 'exam', a.paper is not null, 'n', jsonb_array_length(a.items), 'lessons', jsonb_array_length(a.lessons), 'opens_at', a.opens_at, 'due_at', private.due_for(a, u), 'limit_min', a.limit_min,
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
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'kind', s.kind, 'hold', s.hold, 'exam', s.paper is not null, 'note', s.note, 'opens_at', s.opens_at, 'due_at', s.due_at, 'limit_min', s.limit_min, 'auto', s.auto_release, 'released', case when s.kind = 'homework' then not s.hold or s.released_at is not null else s.released_at is not null or (s.auto_release and now() > s.e + interval '1 minute') end,
        'full', s.needs_full, 'lessons', s.lessons, 'q', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'q'->'id', 'k', x->'q'->'kind', 'm', x->'q'->'marks', 'a', case when x->'q' ? 'accepted' then x->'q'->'accepted'->0 else x->'q'->'answer' end, 'topic', x->'topic', 'mid', x->'mid', 'cid', x->'cid', 'ct', x->'ct',
          's', left(regexp_replace(x->'q'->>'stem', '<[^>]+>', ' ', 'g'), 160)) order by i), '[]') from jsonb_array_elements(s.items) with ordinality z(x, i))) order by s.due_at desc), '[]') from s),
    'work', (select coalesce(jsonb_agg(jsonb_build_object('a', w.assignment_id, 'u', w.user_id, 'try', w.try, 'start', w.started_at, 'done', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'scores', w.scores, 'marks', w.marks, 'read', w.lessons,
        'ans', (select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value->'r') = 'string' and length(e.value->>'r') > 40 then e.value || jsonb_build_object('r', left(e.value->>'r', 40) || '…') else e.value end), '{}') from jsonb_each(w.answers) e))), '[]') from private.work w join s on s.id = w.assignment_id join m on m.user_id = w.user_id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from private.exceptions e join s on s.id = e.assignment_id),
    'practice', (select coalesce(jsonb_agg(jsonb_build_array(p.u, p.lid, p.cid, p.qid, p.at, p.d->'score', p.d->'timeMs', p.d->'conf', case when jsonb_typeof(p.d->'resp') = 'number' or length(p.d->>'resp') <= 40 then p.d->'resp' end, p.d->'hesitant')), '[]') from (select * from private.practice(c, t0, t1) order by at desc limit 20000) p),
    'read', (select coalesce(jsonb_agg(jsonb_build_array(i.user_id, i.key, i.ts)), '[]') from m join private.class_modules cm on cm.class_id = c join public.items i on i.user_id = m.user_id and i.kind = 'read' and i.key like replace(replace(cm.lid, '_', '\_'), '%', '\%') || '/%' and i.data is not null
        where to_timestamp(i.ts / 1000.0) >= greatest(m.joined_at, cm.at, t0) and to_timestamp(i.ts / 1000.0) < t1)) $$;

create or replace function public.svc_ai_done(p_job uuid, p_ok boolean, p_in int default 0, p_out int default 0, p_error text default null, p_marks jsonb default '[]') returns void language plpgsql security definer set search_path = '' as $$
declare j private.ai_jobs;
begin
  update private.ai_jobs set state = case when p_ok then 'ok' else 'failed' end, tokens_in = coalesce(p_in, 0), tokens_out = coalesce(p_out, 0), error = left(p_error, 300) where id = p_job and state = 'open' returning * into j;
  if j.id is null then raise exception 'no such job'; end if;
  if j.task = 'mark' and p_ok then
    insert into private.ai_marks as m (assignment_id, user_id, try, q, got, points, why, sure, flag, say)
      select w.assignment_id, w.user_id, w.try, (x->>'q')::int, least(greatest((x->>'got')::numeric, 0), (a.items->(x->>'q')::int->'q'->>'marks')::numeric), x->'points', left(x->>'why', 1000), case when x->>'sure' in ('high','medium') then x->>'sure' else 'low' end, left(coalesce(x->>'flag', ''), 300), left(coalesce(x->>'say', ''), 1000)
      from jsonb_array_elements(p_marks) x join private.work w on w.assignment_id = j.assignment_id and w.user_id = (x->>'u')::uuid and w.try = (x->>'try')::int and w.done_at is not null join private.assignments a on a.id = w.assignment_id
      where (x->>'q')::int between 0 and jsonb_array_length(a.items) - 1
      on conflict (assignment_id, user_id, try, q) do update set got = excluded.got, points = excluded.points, why = excluded.why, sure = excluded.sure, flag = excluded.flag, say = excluded.say, at = now();
  end if;
end $$;

-- written answers that nobody has given a mark yet, and what the AI made of them
create function private.open_marks(a private.assignments, w private.work) returns table (q int, has boolean, clear boolean) language sql stable security definer set search_path = '' as $$
  select (e.i - 1)::int, m.q is not null, coalesce(m.flag = '' and m.sure in ('high','medium'), false) from jsonb_array_elements(a.items) with ordinality e(x, i)
    left join private.ai_marks m on m.assignment_id = w.assignment_id and m.user_id = w.user_id and m.try = w.try and m.q = e.i - 1
  where w.done_at is not null and not w.marks ? ((e.i - 1)::text) and coalesce(w.answers->((e.i - 1)::text)->>'r', '') <> '' and private.mark(e.x->'q', w.answers->((e.i - 1)::text)->'r') is null $$;

create or replace function public.exam_desk(p_assignment uuid, p_live boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  perform private.close_open(a.class_id);
  return jsonb_build_object('now', now(), 'id', a.id, 'title', a.title, 'kind', a.kind, 'hold', a.hold, 'paper', a.paper, 'marks', private.full_marks(a), 'n', jsonb_array_length(a.items), 'opens_at', a.opens_at, 'due_at', a.due_at, 'limit_min', a.limit_min, 'released', private.is_released(a), 'class_id', a.class_id, 'ai', (select jsonb_build_object('on', s.on_) from private.ai_settings s),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('u', s.u, 'name', s.name, 'extra', s.extra, 'due_at', private.due_for(a, s.u), 'more', coalesce(e.more_min, 0), 'work', (select coalesce(jsonb_agg(
        jsonb_build_object('try', w.try, 'started_at', w.started_at, 'stop_at', case when a.kind = 'test' then private.stop_at(a, w) end, 'done_at', w.done_at, 'away', w.away, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'grade', private.grade(a.paper, w.got, w.outof),
          'answered', (select count(*) from jsonb_each(w.answers) z where coalesce(z.value->>'r', '') <> ''))
        || (select jsonb_build_object('ask', coalesce(jsonb_agg(o.q) filter (where not o.has), '[]'), 'clear', count(*) filter (where o.clear), 'look', count(*) filter (where o.has and not o.clear)) from private.open_marks(a, w) o)   -- written answers with no mark yet: not asked about, with a clear suggestion, and with one to look at
        || case when p_live or w.done_at is null then '{}' else jsonb_build_object('answers', w.answers, 'marks', w.marks, 'scores', w.scores, 'comment', w.comment,
          'ai', (select coalesce(jsonb_object_agg(x.q::text, jsonb_build_object('got', x.got, 'points', x.points, 'why', x.why, 'say', x.say, 'sure', x.sure, 'flag', x.flag)), '{}') from private.ai_marks x where x.assignment_id = a.id and x.user_id = w.user_id and x.try = w.try)) end order by w.try), '[]')
        from private.work w where w.assignment_id = a.id and w.user_id = s.u)) order by s.name), '[]') from private.sees(a) s left join private.exceptions e on e.assignment_id = a.id and e.user_id = s.u))
    || case when p_live then '{}' else jsonb_build_object('items', a.items) end;
end $$;

create or replace function public.exam_release(p_assignment uuid) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); n int;
begin
  perform private.close_open(a.class_id);
  select count(*) into n from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id and w.done_at is null and a.kind = 'test';   -- homework can go back while someone is still late
  if n > 0 then raise exception '% still writing. Collect the papers first.', case when n = 1 then 'Someone is' else n || ' people are' end using errcode = '22023'; end if;
  select coalesce(sum(w.pending), 0) into n from private.work w join private.sees(a) s on s.u = w.user_id where w.assignment_id = a.id;
  if n > 0 then raise exception '% to mark before results can go out.', case when n = 1 then 'There''s 1 written answer' else 'There are ' || n || ' written answers' end using errcode = '22023'; end if;
  update private.assignments set released_at = now() where id = a.id; perform private.log('class.released', (select auth.uid()), null, jsonb_build_object('title', a.title));
end $$;

-- the teacher takes every clear suggestion at once. Flagged ones and ones the AI isn't sure of are left for them, and so is anything they already marked
create function public.work_accept(p_assignment uuid) returns int language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); w private.work; add_ jsonb; n int := 0;
begin
  for w in select k.* from private.work k join private.sees(a) s on s.u = k.user_id where k.assignment_id = a.id and k.done_at is not null for update of k loop
    select jsonb_object_agg(o.q::text, jsonb_build_object('m', round(least(1, m.got / (a.items->o.q->'q'->>'marks')::numeric), 8), 'n', m.say)) into add_
      from private.open_marks(a, w) o join private.ai_marks m on m.assignment_id = a.id and m.user_id = w.user_id and m.try = w.try and m.q = o.q where o.clear;
    if add_ is null then continue; end if;
    update private.work set marks = marks || add_ where assignment_id = a.id and user_id = w.user_id and try = w.try;
    perform private.rescore(a.id, w.user_id, w.try); n := n + (select count(*) from jsonb_object_keys(add_));
  end loop;
  perform private.log('class.took_suggestions', (select auth.uid()), null, jsonb_build_object('title', a.title, 'answers', n)); return n;
end $$;
-- a student's own page: only their own work, and only what has been given back. The class average shows once five are in, as on the result page
create function public.my_progress() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'class_id', a.class_id, 'title', a.title, 'kind', a.kind, 'exam', a.paper is not null, 'due_at', private.due_for(a, u), 'done_at', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'comment', w.comment, 'grade', private.grade(a.paper, w.got, w.outof),
      'avg', (select case when count(*) >= 5 then round(100 * avg(x.got / nullif(x.outof, 0))) end from private.work x join private.members z on z.class_id = a.class_id and z.user_id = x.user_id and z.state = 'joined' where x.assignment_id = a.id and x.try = 1 and x.done_at is not null),
      'q', (select coalesce(jsonb_agg(jsonb_build_array(coalesce(e.x->>'topic', ''), e.x->'mid', e.x->'cid', w.scores->((e.i - 1)::text), w.answers->((e.i - 1)::text)->'t', w.answers->((e.i - 1)::text)->'c') order by e.i), '[]') from jsonb_array_elements(a.items) with ordinality e(x, i) where w.scores ? ((e.i - 1)::text))) order by private.due_for(a, u), a.id), '[]')
    from private.work w join private.assignments a on a.id = w.assignment_id join private.classes c on c.id = a.class_id and c.archived_at is null join private.members m on m.class_id = a.class_id and m.user_id = u and m.state = 'joined'
    where w.user_id = u and w.try = 1 and w.done_at is not null and private.is_released(a));
end $$;

revoke execute on function private.open_marks(private.assignments, private.work), public.work_accept(uuid), public.my_progress() from public, anon, authenticated;
grant execute on function public.work_accept(uuid), public.my_progress() to authenticated;
