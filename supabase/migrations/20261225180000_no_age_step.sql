-- Teachers are no longer asked to confirm once per class that everyone is 18 or older before Gemini marks. The rule is shown to the admin, next to the switch that turns AI on.
-- These two are the same as in exams_and_ai, without that check.
create or replace function public.ai_start(p_task text, p_n int default 1, p_assignment uuid default null, p_list jsonb default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare u uuid; s private.ai_settings; used int; cap int; a private.assignments; x jsonb := '{}'; n int := greatest(1, least(coalesce(p_n, 1), 100)); j uuid;
begin
  if p_task = 'admin' or p_task = 'try' then u := private.admin_only(); elsif p_task in ('mark','key') then u := private.teacher_me(); else raise exception 'Unknown request.' using errcode = '22023'; end if;
  select * into s from private.ai_settings;
  if not s.on_ and p_task <> 'try' then raise exception 'AI is off. An admin can turn it on in the console.' using errcode = '42501'; end if;
  if p_task = 'mark' then
    a := private.my_assignment(p_assignment);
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

create or replace function public.exam_desk(p_assignment uuid, p_live boolean default false) returns jsonb language plpgsql security definer set search_path = '' as $$
declare a private.assignments := private.my_assignment(p_assignment);
begin
  perform private.close_open(a.class_id);
  return jsonb_build_object('now', now(), 'id', a.id, 'title', a.title, 'kind', a.kind, 'paper', a.paper, 'marks', private.full_marks(a), 'n', jsonb_array_length(a.items), 'opens_at', a.opens_at, 'due_at', a.due_at, 'limit_min', a.limit_min, 'released', private.is_released(a), 'class_id', a.class_id, 'ai', (select jsonb_build_object('on', s.on_) from private.ai_settings s),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('u', s.u, 'name', s.name, 'extra', s.extra, 'due_at', private.due_for(a, s.u), 'more', coalesce(e.more_min, 0), 'work', (select coalesce(jsonb_agg(
        jsonb_build_object('try', w.try, 'started_at', w.started_at, 'stop_at', case when a.kind = 'test' then private.stop_at(a, w) end, 'done_at', w.done_at, 'away', w.away, 'got', w.got, 'outof', w.outof, 'pending', w.pending, 'grade', private.grade(a.paper, w.got, w.outof),
          'answered', (select count(*) from jsonb_each(w.answers) z where coalesce(z.value->>'r', '') <> ''))
        || case when p_live or w.done_at is null then '{}' else jsonb_build_object('answers', w.answers, 'marks', w.marks, 'scores', w.scores, 'comment', w.comment,
          'ai', (select coalesce(jsonb_object_agg(x.q::text, jsonb_build_object('got', x.got, 'points', x.points, 'why', x.why, 'sure', x.sure, 'flag', x.flag)), '{}') from private.ai_marks x where x.assignment_id = a.id and x.user_id = w.user_id and x.try = w.try)) end order by w.try), '[]')
        from private.work w where w.assignment_id = a.id and w.user_id = s.u)) order by s.name), '[]') from private.sees(a) s left join private.exceptions e on e.assignment_id = a.id and e.user_id = s.u))
    || case when p_live then '{}' else jsonb_build_object('items', a.items) end;
end $$;

drop function public.ai_adults(uuid, boolean);
alter table private.classes drop column adult_at;
