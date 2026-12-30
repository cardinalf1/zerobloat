-- One page per person in the console (Raghav, 2026-12-30): what the admin sees about someone, and four new things to do there:
-- send a message, keep a private note, sign out one device, sign out everywhere.
-- Study progress is counted here and only the totals leave: never an answer, the text of a note, or a mark a teacher gave.
create table private.admin_notes (user_id uuid primary key references public.profiles on delete cascade, body text not null check (length(body) between 1 and 2000), at timestamptz not null default now());
create table private.messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  body text not null check (length(body) between 1 and 1000),
  at timestamptz not null default now(),
  seen_at timestamptz
);
create index messages_user on private.messages (user_id, at);
alter table private.admin_notes enable row level security;
alter table private.messages enable row level security;
revoke all on private.admin_notes, private.messages from public, anon, authenticated;

/* ---------- the person's side: unread messages come with what the app already asks when it opens ---------- */
create or replace function public.my_access() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('admin', private.is_admin(), 'suspended', private.is_suspended(), 'full_sat', private.is_admin() or exists (select 1 from private.sat_access where user_id = (select auth.uid())),
    'teacher', exists (select 1 from private.teachers where user_id = (select auth.uid())), 'desmos', private.has_desmos(),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'at', m.at) order by m.at), '[]') from private.messages m where m.user_id = (select auth.uid()) and m.seen_at is null and not private.is_suspended())) $$;
create function public.my_message_seen(p_id uuid) returns void language sql security definer set search_path = '' as $$
  update private.messages set seen_at = now() where id = p_id and user_id = (select auth.uid()) and seen_at is null $$;

/* ---------- the page ---------- */
create function public.admin_person(p_username text, p_off int default 0) returns jsonb language plpgsql stable security definer set search_path = '' as $$   -- p_off: minutes the admin's clock is ahead of UTC, so days start at their midnight
declare me uuid := private.admin_only(); p public.profiles; off_ interval := make_interval(mins => least(greatest(coalesce(p_off, 0), -840), 840)); upto bigint := (extract(epoch from now()) * 1000)::bigint + 86400000;
begin
  select * into p from public.profiles where username = lower(p_username); if p.id is null then return null; end if;
  return jsonb_build_object('id', p.id, 'username', p.username, 'created_at', p.created_at,
    'last_seen', greatest((select max(l.at) from private.logs l where l.user_id = p.id), (select max(coalesce(s.updated_at, s.created_at)) from auth.sessions s where s.user_id = p.id)),
    'admin', exists (select 1 from private.admins where user_id = p.id), 'teacher', exists (select 1 from private.teachers where user_id = p.id),
    'full_sat', exists (select 1 from private.sat_access where user_id = p.id), 'desmos', exists (select 1 from private.desmos_access where user_id = p.id),
    'suspended', (select to_jsonb(s) - 'user_id' from private.suspended s where s.user_id = p.id),
    'data_bytes', (select coalesce(sum(pg_column_size(data)), 0) from public.items where user_id = p.id),
    'file_bytes', (select coalesce(sum((metadata->>'size')::bigint), 0) from storage.objects where bucket_id = 'modules' and name like p.id::text || '/%'),
    'bank_questions', (select coalesce(sum(questions), 0) from public.banks where user_id = p.id),
    'tests', (select count(*) from public.items where user_id = p.id and kind = 'test' and data is not null),
    -- [day, questions answered, lessons read], the last 13 weeks
    'days', (select coalesce(jsonb_agg(jsonb_build_array(d, q, r) order by d), '[]') from (
      select ((to_timestamp(ts / 1000.0) at time zone 'UTC') + off_)::date d, count(*) filter (where kind = 'attempt') q, count(*) filter (where kind = 'read') r
      from public.items where user_id = p.id and kind in ('attempt','read') and data is not null and ts between upto - 92 * 86400000::bigint and upto group by 1) x),
    'progress', (select coalesce(jsonb_agg(to_jsonb(y) order by y.last desc), '[]') from (
      select left(x.mid, 120) mid, coalesce((select m.title from public.modules m where m.owner = p.id and m.mid = x.mid), (select s.title from public.shared_modules s where s.mid = x.mid),
          (select m.title from public.library l join public.modules m on m.id = l.module_id where l.user_id = p.id and l.local_id = x.mid limit 1),
          (select c.title from private.class_modules c join private.members b on b.class_id = c.class_id and b.user_id = p.id where c.lid = x.mid limit 1)) title,
        count(*) filter (where x.kind = 'attempt') answers, sum(x.score) score, coalesce(sum(x.ms), 0) ms, count(*) filter (where x.kind = 'read') lessons, max(x.ts) "last"
      from (select kind, ts, case when kind = 'read' then split_part(key, '/', 1) else coalesce(data->>'mid', '') end mid,
          case when kind = 'attempt' then case when jsonb_typeof(data->'score') = 'number' then least(1, greatest(0, (data->>'score')::numeric)) else 0 end end score,
          case when kind = 'attempt' and jsonb_typeof(data->'timeMs') = 'number' then least(3600000, greatest(0, (data->>'timeMs')::numeric)) end ms   -- a question left open all night counts as an hour
        from public.items where user_id = p.id and kind in ('attempt','read') and data is not null and ts between 0 and upto) x group by x.mid order by max(x.ts) desc limit 200) y),
    'modules', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'title', m.title, 'subject', m.subject, 'questions', m.questions, 'chapters', m.chapters, 'bytes', m.bytes, 'visibility', m.visibility, 'hidden', m.hidden, 'installs', m.installs, 'updated_at', m.updated_at,
        'waiting', exists (select 1 from public.submissions s where s.module_id = m.id and s.state = 'waiting'), 'reports', (select count(*) from public.reports r where r.module_id = m.id)) order by m.updated_at desc), '[]') from public.modules m where m.owner = p.id),
    'added', (select coalesce(jsonb_agg(jsonb_build_object('title', m.title, 'at', l.added_at) order by l.added_at desc), '[]') from public.library l join public.modules m on m.id = l.module_id where l.user_id = p.id),
    -- handed in, never the marks: those stay between the student and the teacher
    'classes', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'teacher', t.username, 'state', b.state, 'joined_at', b.joined_at, 'archived', c.archived_at is not null,
        'set', (select count(*) from private.assignments a where a.class_id = c.id and a.opens_at <= now() and a.due_at > coalesce(b.joined_at, now())),
        'done', (select count(distinct w.assignment_id) from private.work w join private.assignments a on a.id = w.assignment_id where a.class_id = c.id and w.user_id = p.id and w.done_at is not null and a.opens_at <= now() and a.due_at > coalesce(b.joined_at, now()))) order by c.name), '[]')
      from private.members b join private.classes c on c.id = b.class_id join public.profiles t on t.id = c.teacher where b.user_id = p.id and b.state in ('joined','invited')),
    'teaching', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'name', c.name, 'archived', c.archived_at is not null, 'students', (select count(*) from private.members b where b.class_id = c.id and b.state = 'joined'),
        'work', (select count(*) from private.assignments a where a.class_id = c.id)) order by c.name), '[]') from private.classes c where c.teacher = p.id),
    'sessions', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'browser', left(s.user_agent, 200), 'since', s.created_at, 'last', coalesce(s.updated_at, s.created_at)) order by coalesce(s.updated_at, s.created_at) desc), '[]') from auth.sessions s where s.user_id = p.id),
    'note', (select jsonb_build_object('body', body, 'at', at) from private.admin_notes where user_id = p.id),
    'messages', (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'at', m.at, 'seen_at', m.seen_at) order by m.at desc), '[]') from private.messages m where m.user_id = p.id),
    -- their own entries, plus what an admin did to them
    'logs', (select coalesce(jsonb_agg(to_jsonb(l) order by l.id desc), '[]') from (select id, at, who, kind, detail from private.logs
      where at > now() - interval '30 days' and (user_id = p.id or (kind like 'admin.%' and detail->>'person' = p.username)) order by id desc limit 25) l));
end $$;

create function public.admin_note(p_user uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); b text := trim(coalesce(p_body, ''));
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if length(b) > 2000 then raise exception 'Keep it under 2,000 letters.' using errcode = '22023'; end if;
  if b = '' then delete from private.admin_notes where user_id = p_user;
  else insert into private.admin_notes (user_id, body) values (p_user, b) on conflict (user_id) do update set body = excluded.body, at = now(); end if;
  perform private.log('admin.changed_note', me, null, jsonb_build_object('person', who));
end $$;

create function public.admin_message(p_user uuid, p_body text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); b text := trim(coalesce(p_body, ''));
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if length(b) not between 1 and 1000 then raise exception 'Write between 1 and 1,000 letters.' using errcode = '22023'; end if;
  insert into private.messages (user_id, body) values (p_user, b);
  delete from private.messages where user_id = p_user and id not in (select id from private.messages where user_id = p_user order by at desc limit 20);
  perform private.log('admin.sent_message', me, null, jsonb_build_object('person', who));
end $$;
create function public.admin_unsend(p_id uuid) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); u uuid;
begin
  delete from private.messages where id = p_id returning user_id into u;
  if u is not null then perform private.log('admin.deleted_message', me, null, jsonb_build_object('person', (select username from public.profiles where id = u))); end if;
end $$;

-- p_session null: every device. The device can't renew its sign-in after this, so it's out within the hour a sign-in lasts
create function public.admin_sign_out(p_user uuid, p_session uuid default null) returns int language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); who text := (select username from public.profiles where id = p_user); n int;
begin
  if who is null then raise exception 'no such person' using errcode = 'P0002'; end if;
  if exists (select 1 from private.admins where user_id = p_user) then raise exception 'an admin can''t be signed out from here' using errcode = '42501'; end if;
  delete from auth.sessions where user_id = p_user and (p_session is null or id = p_session);
  get diagnostics n = row_count;
  if n > 0 then perform private.log('admin.signed_out', me, null, jsonb_build_object('person', who, 'devices', n)); end if;
  return n;
end $$;

revoke execute on function public.my_message_seen(uuid), public.admin_person(text, int), public.admin_note(uuid, text), public.admin_message(uuid, text), public.admin_unsend(uuid), public.admin_sign_out(uuid, uuid) from public, anon, authenticated;
grant execute on function public.my_message_seen(uuid), public.admin_person(text, int), public.admin_note(uuid, text), public.admin_message(uuid, text), public.admin_unsend(uuid), public.admin_sign_out(uuid, uuid) to authenticated;
