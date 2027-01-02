-- Instant results: a test can show each student their score, the answers and how they did the moment they hand in, without waiting for the rest of the class.
-- It's the teacher's choice for each test. Exams still go back only when the teacher sends them.
alter table private.assignments add column instant boolean not null default false check (not instant or (kind = 'test' and paper is null));

-- whether one person may see the answers to one piece of work: it's out for everyone, or it's instant and they have handed in
create function private.is_out(a private.assignments, w private.work) returns boolean language sql stable security definer set search_path = '' as $$
  select w.done_at is not null and (a.instant or private.is_released(a)) $$;
revoke execute on function private.is_out(private.assignments, private.work) from public, anon, authenticated;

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
  insert into private.assignments (class_id, kind, title, note, items, lessons, needs_full, opens_at, due_at, limit_min, auto_release, hold, instant)
    values (c.id, p->>'kind', trim(p->>'title'), coalesce(p->>'note', ''), p->'items', L, full_, coalesce((p->>'opens_at')::timestamptz, now()), (p->>'due_at')::timestamptz,
      case when p->>'kind' = 'test' then (p->>'limit_min')::int end, coalesce((p->>'auto_release')::boolean, true), p->>'kind' = 'homework' and coalesce((p->>'hold')::boolean, false), p->>'kind' = 'test' and coalesce((p->>'instant')::boolean, false)) returning id into i;
  perform private.log('class.set_work', c.teacher, null, jsonb_build_object('class', c.name, 'title', trim(p->>'title'), 'kind', p->>'kind', 'questions', n));
  return i;
end $$;

create or replace function public.class_assignment_edit(p_assignment uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  if coalesce((p->>'delete')::boolean, false) then delete from private.assignments where id = a.id; perform private.log('class.deleted_work', (select auth.uid()), null, jsonb_build_object('title', a.title)); return; end if;
  update private.assignments set title = coalesce(nullif(trim(p->>'title'), ''), title), note = coalesce(p->>'note', note), due_at = coalesce((p->>'due_at')::timestamptz, due_at),
    released_at = case when p ? 'released' then case when (p->>'released')::boolean then now() end else released_at end, auto_release = coalesce((p->>'auto_release')::boolean, auto_release), instant = kind = 'test' and paper is null and coalesce((p->>'instant')::boolean, instant) where id = a.id;
end $$;

create or replace function private.show_work(s private.assignments, w private.work) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare seen boolean := private.is_out(s, w); more boolean; avg_ numeric; n int;
begin
  more := w.done_at is not null and w.try < coalesce((select tries from private.exceptions where assignment_id = s.id and user_id = w.user_id), 1);
  if seen then select avg(x.got / nullif(x.outof, 0)), count(*) into avg_, n from private.work x join private.members m on m.class_id = s.class_id and m.user_id = x.user_id and m.state = 'joined' where x.assignment_id = s.id and x.try = 1 and x.done_at is not null; end if;
  return jsonb_build_object('id', s.id, 'kind', s.kind, 'hold', s.hold, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', private.due_for(s, w.user_id), 'limit_min', s.limit_min, 'paper', s.paper - 'grades', 'read_until', case when s.paper is not null then private.read_until(s, w) end, 'try', w.try, 'started_at', w.started_at, 'stop_at', case when s.kind = 'test' then private.stop_at(s, w) end,
    'now', now(), 'done_at', w.done_at, 'can_retry', more, 'mode', case when seen then 'review' when w.done_at is not null then 'wait' else 'do' end,
    'items', case when seen or s.kind = 'homework' and not s.hold then s.items when w.done_at is null then (select coalesce(jsonb_agg(jsonb_build_object('q', private.asked(e.x->'q'), 'math', e.x->'math', 'sec', e.x->'sec') order by e.i), '[]') from jsonb_array_elements(s.items) with ordinality e(x, i)) else '[]' end,
    'lessons', s.lessons, 'read', w.lessons, 'answers', case when seen or w.done_at is null then w.answers else '{}' end)
    || case when seen then jsonb_build_object('comment', w.comment, 'instant', s.instant, 'closed', private.is_released(s), 'grade', private.grade(s.paper, w.got, w.outof), 'scores', w.scores, 'marks', w.marks, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'class_avg', case when n >= 5 then round(avg_ * 100) end) else '{}' end;
end $$;

create or replace function public.work_open(p_assignment uuid, p_start boolean default false, p_retry boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); s private.assignments := private.for_me(u, p_assignment); w private.work; tries int; due timestamptz := private.due_for(s, u); fresh boolean;
begin
  perform private.close_open(s.class_id);
  select * into w from private.work where assignment_id = s.id and user_id = u order by try desc limit 1;
  tries := coalesce((select e.tries from private.exceptions e where e.assignment_id = s.id and e.user_id = u), 1);
  fresh := w.try is null or (p_retry and w.done_at is not null and w.try < tries);
  if fresh and s.kind = 'test' and not p_start then
    return jsonb_build_object('id', s.id, 'kind', s.kind, 'title', s.title, 'note', s.note, 'class_id', s.class_id, 'due_at', due, 'limit_min', s.limit_min, 'instant', s.instant, 'n', jsonb_array_length(s.items), 'paper', case when s.paper is not null then (s.paper - 'grades') || jsonb_build_object('marks', private.full_marks(s), 'counts', (select jsonb_object_agg(k, c) from (select x->>'sec' k, count(*) c from jsonb_array_elements(s.items) x group by 1) z)) end, 'now', now(), 'mode', case when now() > due then 'missed' else 'ready' end,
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
              'pct', case when private.is_out(a, w) then round(100 * w.got / nullif(w.outof, 0)) end, 'pending', case when private.is_out(a, w) then w.pending end, 'released', private.is_released(a) or coalesce(private.is_out(a, w), false)) order by private.due_for(a, u)), '[]')
            from private.assignments a left join lateral (select * from private.work w where w.assignment_id = a.id and w.user_id = u order by w.try desc limit 1) w on true where a.class_id = c.id and private.due_for(a, u) >= m.joined_at)) end order by c.name), '[]')
      from private.members m join private.classes c on c.id = m.class_id and c.archived_at is null join public.profiles p on p.id = c.teacher where m.user_id = u and m.state in ('joined','invited')));
end $$;

create or replace function public.my_progress() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.me();
begin
  return (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'class_id', a.class_id, 'title', a.title, 'kind', a.kind, 'exam', a.paper is not null, 'due_at', private.due_for(a, u), 'done_at', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'comment', w.comment, 'grade', private.grade(a.paper, w.got, w.outof),
      'avg', (select case when count(*) >= 5 then round(100 * avg(x.got / nullif(x.outof, 0))) end from private.work x join private.members z on z.class_id = a.class_id and z.user_id = x.user_id and z.state = 'joined' where x.assignment_id = a.id and x.try = 1 and x.done_at is not null),
      'q', (select coalesce(jsonb_agg(jsonb_build_array(coalesce(e.x->>'topic', ''), e.x->'mid', e.x->'cid', w.scores->((e.i - 1)::text), w.answers->((e.i - 1)::text)->'t', w.answers->((e.i - 1)::text)->'c') order by e.i), '[]') from jsonb_array_elements(a.items) with ordinality e(x, i) where w.scores ? ((e.i - 1)::text))) order by private.due_for(a, u), a.id), '[]')
    from private.work w join private.assignments a on a.id = w.assignment_id join private.classes c on c.id = a.class_id and c.archived_at is null join private.members m on m.class_id = a.class_id and m.user_id = u and m.state = 'joined'
    where w.user_id = u and w.try = 1 and private.is_out(a, w));
end $$;

create or replace function private.results(c uuid, t0 timestamptz, t1 timestamptz) returns jsonb language sql stable security definer set search_path = '' as $$
  with a as (select s.*, private.ends(s) e from private.assignments s where s.class_id = c and s.due_at >= t0 - interval '90 days'), s as (select * from a where e >= t0 and (e < t1 or t1 >= now())),
       m as (select * from private.members where class_id = c and state = 'joined' and ok)
  select jsonb_build_object(
    'assignments', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'title', s.title, 'kind', s.kind, 'hold', s.hold, 'exam', s.paper is not null, 'note', s.note, 'opens_at', s.opens_at, 'due_at', s.due_at, 'limit_min', s.limit_min, 'auto', s.auto_release, 'instant', s.instant, 'released', case when s.kind = 'homework' then not s.hold or s.released_at is not null else s.released_at is not null or (s.auto_release and now() > s.e + interval '1 minute') end,
        'full', s.needs_full, 'lessons', s.lessons, 'q', (select coalesce(jsonb_agg(jsonb_build_object('id', x->'q'->'id', 'k', x->'q'->'kind', 'm', x->'q'->'marks', 'a', case when x->'q' ? 'accepted' then x->'q'->'accepted'->0 else x->'q'->'answer' end, 'topic', x->'topic', 'mid', x->'mid', 'cid', x->'cid', 'ct', x->'ct',
          's', left(regexp_replace(x->'q'->>'stem', '<[^>]+>', ' ', 'g'), 160)) order by i), '[]') from jsonb_array_elements(s.items) with ordinality z(x, i))) order by s.due_at desc), '[]') from s),
    'work', (select coalesce(jsonb_agg(jsonb_build_object('a', w.assignment_id, 'u', w.user_id, 'try', w.try, 'start', w.started_at, 'done', w.done_at, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'scores', w.scores, 'marks', w.marks, 'read', w.lessons,
        'ans', (select coalesce(jsonb_object_agg(e.key, case when jsonb_typeof(e.value->'r') = 'string' and length(e.value->>'r') > 40 then e.value || jsonb_build_object('r', left(e.value->>'r', 40) || '…') else e.value end), '{}') from jsonb_each(w.answers) e))), '[]') from private.work w join s on s.id = w.assignment_id join m on m.user_id = w.user_id),
    'exceptions', (select coalesce(jsonb_agg(to_jsonb(e)), '[]') from private.exceptions e join s on s.id = e.assignment_id),
    'practice', (select coalesce(jsonb_agg(jsonb_build_array(p.u, p.lid, p.cid, p.qid, p.at, p.d->'score', p.d->'timeMs', p.d->'conf', case when jsonb_typeof(p.d->'resp') = 'number' or length(p.d->>'resp') <= 40 then p.d->'resp' end, p.d->'hesitant')), '[]') from (select * from private.practice(c, t0, t1) order by at desc limit 20000) p),
    'read', (select coalesce(jsonb_agg(jsonb_build_array(i.user_id, i.key, i.ts)), '[]') from m join private.class_modules cm on cm.class_id = c join public.items i on i.user_id = m.user_id and i.kind = 'read' and i.key like replace(replace(cm.lid, '_', '\_'), '%', '\%') || '/%' and i.data is not null
        where to_timestamp(i.ts / 1000.0) >= greatest(m.joined_at, cm.at, t0) and to_timestamp(i.ts / 1000.0) < t1)) $$;

create or replace function public.exam_desk(p_assignment uuid, p_live boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  perform private.close_open(a.class_id);
  return jsonb_build_object('now', now(), 'id', a.id, 'title', a.title, 'kind', a.kind, 'hold', a.hold, 'paper', a.paper, 'marks', private.full_marks(a), 'n', jsonb_array_length(a.items), 'opens_at', a.opens_at, 'due_at', a.due_at, 'limit_min', a.limit_min, 'released', private.is_released(a), 'instant', a.instant, 'class_id', a.class_id, 'ai', (select jsonb_build_object('on', s.on_) from private.ai_settings s),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('u', s.u, 'name', s.name, 'extra', s.extra, 'due_at', private.due_for(a, s.u), 'more', coalesce(e.more_min, 0), 'work', (select coalesce(jsonb_agg(
        jsonb_build_object('try', w.try, 'started_at', w.started_at, 'stop_at', case when a.kind = 'test' then private.stop_at(a, w) end, 'done_at', w.done_at, 'away', w.away, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'grade', private.grade(a.paper, w.got, w.outof),
          'answered', (select count(*) from jsonb_each(w.answers) z where coalesce(z.value->>'r', '') <> ''))
        || (select jsonb_build_object('ask', coalesce(jsonb_agg(o.q) filter (where not o.has), '[]'), 'clear', count(*) filter (where o.clear), 'look', count(*) filter (where o.has and not o.clear)) from private.open_marks(a, w) o)   -- written answers with no mark yet: not asked about, with a clear suggestion, and with one to look at
        || case when p_live or w.done_at is null then '{}' else jsonb_build_object('answers', w.answers, 'marks', w.marks, 'scores', w.scores, 'comment', w.comment,
          'ai', (select coalesce(jsonb_object_agg(x.q::text, jsonb_build_object('got', x.got, 'points', x.points, 'why', x.why, 'say', x.say, 'sure', x.sure, 'flag', x.flag)), '{}') from private.ai_marks x where x.assignment_id = a.id and x.user_id = w.user_id and x.try = w.try)) end order by w.try), '[]')
        from private.work w where w.assignment_id = a.id and w.user_id = s.u)) order by s.name), '[]') from private.sees(a) s left join private.exceptions e on e.assignment_id = a.id and e.user_id = s.u))
    || case when p_live then '{}' else jsonb_build_object('items', a.items) end;
end $$;

create or replace function public.exam_more(p_assignment uuid, p_minutes int, p_user uuid default null, p_back boolean default false) returns int language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment); r private.work; n int := 0; stop timestamptz; add_ int;
begin
  if p_minutes not between 1 and 180 or p_back and p_user is null then raise exception 'Give between 1 and 180 minutes.' using errcode = '22023'; end if;
  if p_back and (a.instant or private.is_released(a)) then raise exception 'The answers are already out, so nobody can go back in.' using errcode = '42501'; end if;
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
