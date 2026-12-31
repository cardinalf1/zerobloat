-- zeroBloat makes modules itself (Raghav, 2026-12-31). The "maker" edge function writes them with whichever AI companies the admin has added a key for,
-- one key for each company, in Admin > AI. Everyone who is signed in can use it. It carries on when the page is closed, and waits when the keys are used up.
-- Anyone can also add a key of their own, one for each company. It is used only for that person's own modules: when zeroBloat's limit for them runs out,
-- or first if they choose. A module is written with zeroBloat's keys or with its owner's, never with both at once, and two keys of one company are never added up.
-- Keys are kept in Supabase Vault, which encrypts them. This schema only holds a reference and the last four characters, and only that function
-- (service role) can get a key back. No key is ever sent to a browser, an admin included.
-- Some companies don't allow under-18s. Everyone starts with all of them, and the admin ticks "Under 18" for a person or a class: then those companies' keys
-- are never used for them, and they get the ones that do allow it, or the copy option.
-- Money: a key that pays has a limit for each month. The most a request could cost is set aside before it is sent, so the limit can't be passed.
create table private.maker_settings (id boolean primary key default true check (id), on_ boolean not null default false,
  person_day int not null default 3 check (person_day between 0 and 50), all_day int not null default 12 check (all_day between 0 and 1000),   -- chapters a day: one person, everyone together. An Explorer chapter counts as two
  new_day int not null default 1 check (new_day between 0 and 50),                           -- the same for an account's first seven days, since anyone can sign up
  share int not null default 80 check (share between 1 and 100),                            -- how much of each model's daily limit on a free key modules may use, in per cent. The rest is left for marking and the admin's assistant
  pick jsonb not null default '{}',                                                         -- the admin's own choice of model for a kind of work
  studio text not null default '' check (studio = '' or studio ~ '^https://(ai\.studio|aistudio\.google\.com)/[a-zA-Z0-9._/?=&%-]*$'),   -- the link to the Module Maker app in Google AI Studio. Empty: that choice is hidden
  tick uuid not null default gen_random_uuid());                                            -- what the clock shows the edge function to be let in
insert into private.maker_settings (studio) values ('https://ai.studio/apps/aeac669d-77c3-4528-b243-2d6fe54f54db');
create table private.maker_minors (user_id uuid primary key references public.profiles on delete cascade, by_ uuid, at timestamptz not null default now());
-- owner: null for zeroBloat's own keys. month: US dollars a month, null for a free key. minors: may it be used for under-18s. rest: what's known about its models, learned from the answers
create table private.maker_keys (owner uuid references public.profiles on delete cascade, provider text not null check (provider in ('google','anthropic','openai','groq','other')), secret uuid not null, tail text not null check (length(tail) <= 4), base text, model text, price_in numeric not null default 0, price_out numeric not null default 0,
  minors boolean not null, month numeric check (month between 0 and 10000), problem text, rest jsonb not null default '[]', added_at timestamptz not null default now(),
  unique nulls not distinct (owner, provider), check (provider <> 'other' or (base ~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[a-zA-Z0-9._/-]*)?$' and model ~ '^[a-zA-Z0-9._:/@-]{1,100}$')));
create table private.maker_use (owner uuid references public.profiles on delete cascade, provider text not null, day date not null, requests int not null default 0, usd numeric not null default 0, held numeric not null default 0, unique nulls not distinct (owner, provider, day));
create table private.maker_days (user_id uuid primary key references public.profiles on delete cascade, day int not null check (day between 0 and 50));   -- people with a daily limit of their own
create table private.maker_models (provider text not null, model text not null, day date not null, requests int not null default 0, primary key (provider, model, day));   -- requests to each model on zeroBloat's free keys
create table private.maker_first (user_id uuid primary key references public.profiles on delete cascade);   -- they want their own key used first
create table private.maker_runs (id uuid primary key default gen_random_uuid(), owner uuid not null references public.profiles on delete cascade, title text not null, chapters int not null check (chapters between 1 and 10), cost int not null,   -- cost: how many chapters of the day's limit it takes
  state text not null default 'waiting' check (state in ('waiting','done','failed','stopped')), note text not null default '', until timestamptz not null default now(),
  own boolean not null default false, counts boolean not null default true,   -- own: with its owner's keys. counts: towards the day's limit, so begun on zeroBloat's keys
  p jsonb not null, files jsonb not null default '[]', out text, live jsonb not null default '{}', lease uuid, lease_until timestamptz, slices int not null default 0, requests int not null default 0, usd numeric not null default 0,
  at timestamptz not null default now(), done_at timestamptz);
create index maker_runs_owner on private.maker_runs (owner, at); create index maker_runs_next on private.maker_runs (until) where state = 'waiting';
do $$ declare t text; begin foreach t in array array['maker_settings','maker_minors','maker_keys','maker_use','maker_first','maker_runs','maker_days','maker_models'] loop execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t); end loop; end $$;

-- a removed key is gone from the vault too
create function private.maker_key_gone() returns trigger language plpgsql security definer set search_path = '' as $$
begin delete from vault.secrets where id = old.secret; return null; end $$;
create trigger maker_key_gone after delete on private.maker_keys for each row execute function private.maker_key_gone();

-- Google counts a day from midnight in California
create function private.maker_day() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'America/Los_Angeles')::date $$;
create function private.maker_reset() returns timestamptz language sql stable set search_path = '' as $$ select ((private.maker_day() + 1)::timestamp at time zone 'America/Los_Angeles') + interval '2 minutes' $$;
create function private.maker_me() returns uuid language plpgsql stable security definer set search_path = '' as $$
declare u uuid := (select auth.uid());
begin
  if u is null or private.is_suspended() or not exists (select 1 from public.profiles where id = u) then raise exception 'sign in first' using errcode = '42501'; end if;
  return u;
end $$;
-- may this company's keys be used for under-18s? What the admin chose, also for people's own keys
create function private.maker_young(p text) returns boolean language sql stable security definer set search_path = '' as $$ select coalesce((select minors from private.maker_keys where owner is null and provider = p), p = 'anthropic') $$;
-- the keys that may be used for this person: zeroBloat's, or their own
create function private.maker_for(u uuid, p_own boolean) returns setof private.maker_keys language sql stable security definer set search_path = '' as $$
  select * from private.maker_keys k where k.owner is not distinct from (case when p_own then u end) and k.problem is null and (not exists (select 1 from private.maker_minors where user_id = u) or private.maker_young(k.provider)) $$;
create function private.maker_today() returns table (who uuid, chapters int, requests int) language sql stable security definer set search_path = '' as $$   -- anything that sent a request counts, also when it failed or was stopped
  select r.owner, r.cost, r.requests from private.maker_runs r where r.counts and r.at >= (private.maker_day()::timestamp at time zone 'America/Los_Angeles') and (r.state in ('waiting','done') or r.requests > 0) $$;
create function private.maker_limit(u uuid) returns int language sql stable security definer set search_path = '' as $$   -- chapters a day for this person
  select coalesce((select day from private.maker_days where user_id = u), (select case when p.created_at > now() - interval '7 days' then least(s.new_day, s.person_day) else s.person_day end from public.profiles p, private.maker_settings s where p.id = u)) $$;
create function private.maker_left(u uuid) returns int language sql stable security definer set search_path = '' as $$
  select greatest(0, least(private.maker_limit(u) - (select coalesce(sum(chapters), 0) from private.maker_today() where who = u), s.all_day - (select coalesce(sum(chapters), 0) from private.maker_today())))::int from private.maker_settings s $$;
-- whose keys write the next n chapters: true their own, false zeroBloat's, null nobody's
create function private.maker_pick(u uuid, n int) returns boolean language sql stable security definer set search_path = '' as $$
  select case when h.own and (h.first or not h.house) then true when h.house then false end from (select exists (select 1 from private.maker_for(u, true)) own, exists (select 1 from private.maker_for(u, false)) and n <= private.maker_left(u) house, exists (select 1 from private.maker_first where user_id = u) first) h $$;
create function private.maker_month(u uuid, p text) returns numeric language sql stable security definer set search_path = '' as $$   -- spent this month, with what is set aside for requests on their way
  select coalesce(sum(usd + case when day >= private.maker_day() - 1 then held else 0 end), 0) from private.maker_use where owner is not distinct from u and provider = p and day >= date_trunc('month', private.maker_day())::date $$;
-- one module at a time for a person and three in all, in the order they were started
create function private.maker_ahead(x private.maker_runs) returns boolean language sql stable security definer set search_path = '' as $$
  select count(*) filter (where y.owner = x.owner) >= 1 or count(distinct y.owner) >= 3 from private.maker_runs y where y.state = 'waiting' and y.id <> x.id and (y.lease_until > now() or (y.at < x.at and y.until <= now())) $$;

/* ---------- what the app asks ---------- */
create function public.maker_who() returns uuid language sql stable security definer set search_path = '' as $$ select private.maker_me() $$;
create function public.maker_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare u uuid := private.maker_me(); begin
  return jsonb_build_object('on', (select on_ from private.maker_settings), 'left', private.maker_left(u), 'day', private.maker_limit(u), 'studio', (select case when not exists (select 1 from private.maker_minors where user_id = u) or private.maker_young('google') then studio else '' end from private.maker_settings), 'reset', private.maker_reset(),
    'ai', (select coalesce(jsonb_agg(provider order by provider), '[]') from private.maker_for(u, false)), 'own', exists (select 1 from private.maker_for(u, true)), 'first', exists (select 1 from private.maker_first where user_id = u),
    'can', (select jsonb_agg(p) from unnest(array['google','anthropic','openai','groq','other']) p where not exists (select 1 from private.maker_minors where user_id = u) or private.maker_young(p)),   -- companies whose keys they may add
    'mine', (select coalesce(jsonb_agg(jsonb_build_object('provider', k.provider, 'tail', k.tail, 'model', k.model, 'month', k.month, 'problem', k.problem, 'spent', round((select coalesce(sum(usd), 0) from private.maker_use x where x.owner = u and x.provider = k.provider and x.day >= date_trunc('month', private.maker_day())::date), 4)) order by k.added_at), '[]') from private.maker_keys k where k.owner = u),
    'runs', (select coalesce(jsonb_agg(z.j order by z.at desc), '[]') from (select r.at, jsonb_build_object('id', r.id, 'title', r.title, 'state', r.state, 'note', r.note, 'until', r.until, 'at', r.at,
        'all', (select count(*) from jsonb_array_elements(r.p->'jobs')), 'done', (select count(*) from jsonb_array_elements(r.p->'jobs') j where j->>'state' = 'done')) j
      from private.maker_runs r where r.owner = u and r.state <> 'stopped' order by r.at desc limit 20) z));
end $$;
create function private.maker_may(u uuid) returns void language plpgsql stable security definer set search_path = '' as $$
begin
  if not (select on_ from private.maker_settings) then raise exception 'Making modules here is switched off right now.' using errcode = '42501'; end if;
  if not exists (select 1 from private.maker_for(u, true)) and not exists (select 1 from private.maker_for(u, false)) then raise exception 'Making modules here isn''t available for you right now. Add your own key, or copy it to an outside AI.' using errcode = '42501'; end if;
  if (select count(*) from private.maker_runs where owner = u and state = 'waiting') >= 5 then raise exception 'That''s 5 in line. Wait for one to finish, or stop one.' using errcode = '54000'; end if;
end $$;
create function public.maker_start(p_brief jsonb, p_files jsonb default '[]') returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := private.maker_me(); b jsonb; r uuid; f jsonb; n int; z int; w boolean;
begin
  perform pg_advisory_xact_lock(hashtext('maker-start')); perform private.maker_may(u);
  b := jsonb_build_object('board', left(trim(coalesce(p_brief->>'board', '')), 60), 'cls', left(trim(coalesce(p_brief->>'cls', '')), 40), 'subject', left(trim(coalesce(p_brief->>'subject', '')), 80), 'title', left(trim(coalesce(p_brief->>'title', '')), 120), 'scope', left(trim(coalesce(p_brief->>'scope', '')), 3000),
    'syllabus', left(coalesce(p_brief->>'syllabus', ''), 30000), 'own', coalesce(p_brief->>'own', '') = 'true', 'extra', left(trim(coalesce(p_brief->>'extra', '')), 1500), 'lang', left(trim(coalesce(p_brief->>'lang', '')), 40), 'weak', left(coalesce(p_brief->>'weak', ''), 500), 'style', left(coalesce(p_brief->>'style', ''), 20), 'ownStyle', left(trim(coalesce(p_brief->>'ownStyle', '')), 600), 'perChapter', case when p_brief->>'perChapter' in ('40','60') then (p_brief->>'perChapter')::int else 20 end);
  if b->>'subject' = '' then raise exception 'Say which subject or exam it is.' using errcode = '22023'; end if;
  select count(*) into n from regexp_split_to_table(b->>'scope', '\n') x where trim(x) <> ''; if n not between 1 and 10 then raise exception 'List 1 to 10 chapters, one on each line.' using errcode = '22023'; end if;
  z := n * case when b->>'style' = 'explorer' then 2 else 1 end;
  w := private.maker_pick(u, z); if w is null then raise exception '%', case when private.maker_left(u) > 0 then case when z > n then 'In Explorer mode a chapter counts as two. ' else '' end || 'You can make ' || private.maker_left(u) || ' more today. List fewer chapters.' else 'That''s all for today. Try again tomorrow, add your own key, or copy it to an outside AI.' end using errcode = '54000'; end if;
  if jsonb_typeof(p_files) is distinct from 'array' or jsonb_array_length(p_files) > 15 or octet_length(p_files::text) > 12500000 then raise exception 'Those files are too big together. Add only the pages you need.' using errcode = '22023'; end if;
  for f in select * from jsonb_array_elements(p_files) loop
    if coalesce(f->>'kind', '') not in ('syllabus','paper','notes') or coalesce(f->>'mime', '') not in ('application/pdf','image/png','image/jpeg','text/plain') or coalesce(f->>'data', '') !~ '^[A-Za-z0-9+/]+=*$' then raise exception 'One of those files can''t be read.' using errcode = '22023'; end if; end loop;
  if trim(b->>'syllabus') = '' and not exists (select 1 from jsonb_array_elements(p_files) x where x->>'kind' = 'syllabus') then raise exception 'Add the official syllabus first, as a file or pasted text.' using errcode = '22023'; end if;
  insert into private.maker_runs (owner, title, chapters, cost, own, counts, p, files) values (u, coalesce(nullif(b->>'title', ''), b->>'subject'), n, z, w, not w,
    jsonb_build_object('id', '', 'brief', b, 'plan', null, 'approved', true, 'jobs', '[]'::jsonb, 'pausedUntil', 0, 'sources', (select coalesce(jsonb_agg(jsonb_build_object('id', o::text, 'name', left(coalesce(x->>'name', 'file'), 80), 'kind', x->>'kind', 'mime', x->>'mime', 'data', '') order by o), '[]') from jsonb_array_elements(p_files) with ordinality z(x, o))),
    (select coalesce(jsonb_agg(x->>'data' order by o), '[]') from jsonb_array_elements(p_files) with ordinality z(x, o))) returning id into r;
  perform private.log('maker.started', u, null, jsonb_build_object('module', coalesce(nullif(b->>'title', ''), b->>'subject'), 'chapters', n));
  return r;
end $$;
create function public.maker_stop(p_run uuid) returns void language sql security definer set search_path = '' as $$
  update private.maker_runs set state = 'stopped', files = '[]', out = null where id = p_run and owner = private.maker_me() $$;
create function public.maker_again(p_run uuid) returns void language plpgsql security definer set search_path = '' as $$   -- carries on from what's finished
declare u uuid := private.maker_me(); r private.maker_runs; w boolean;
begin
  perform pg_advisory_xact_lock(hashtext('maker-start')); select * into r from private.maker_runs where id = p_run and owner = u and state = 'failed'; if r.id is null then return; end if; perform private.maker_may(u);
  if r.requests >= 60 + r.cost * 50 then raise exception 'This one has used all the requests it may. Start a new one with fewer chapters.' using errcode = '54000'; end if;
  -- counted already today: it goes on. Otherwise it counts for today
  w := case when r.counts and r.requests > 0 and r.at >= (private.maker_day()::timestamp at time zone 'America/Los_Angeles') then private.maker_pick(u, 0) else private.maker_pick(u, r.cost) end; if w is null then raise exception 'That''s all for today. Try again tomorrow, or add your own key.' using errcode = '54000'; end if;
  update private.maker_runs set state = 'waiting', own = w, counts = not w, note = '', until = now(), at = now(), slices = 0,
    p = jsonb_set(p, '{jobs}', (select coalesce(jsonb_agg(case when j->>'state' = 'failed' then (j || '{"state":"todo","tries":0,"problems":[]}'::jsonb) - 'draft' - 'slow' else j end order by o), '[]') from jsonb_array_elements(p->'jobs') with ordinality z(j, o))) where id = p_run;
end $$;
-- the module as zeroBloat text. While it's being made: the lessons that are finished, so they can be opened already
create function public.maker_text(p_run uuid) returns text language sql stable security definer set search_path = '' as $$
  select out from private.maker_runs where id = p_run and owner = private.maker_me() and state <> 'stopped' $$;
-- the page that shows it being written
create function public.maker_watch(p_run uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', r.id, 'title', r.title, 'state', r.state, 'note', r.note, 'until', r.until, 'busy', coalesce(r.lease_until > now(), false), 'ready', r.until <= now(), 'line', r.state = 'waiting' and private.maker_ahead(r), 'brief', (r.p->'brief') - 'syllabus', 'plan', r.p->'plan', 'live', r.live,
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j->>'id', 'kind', j->>'kind', 'label', j->>'label', 'c', (j->>'c')::int, 'n', (j->>'n')::int, 'state', j->>'state', 'model', j->>'model', 'problems', case when j->>'kind' = 'check' or j->>'state' = 'failed' then j->'problems' end, 'said', case when j->>'kind' = 'check' then j->>'text' end) order by o), '[]') from jsonb_array_elements(r.p->'jobs') with ordinality z(j, o)))
  from private.maker_runs r where r.id = p_run and r.owner = private.maker_me() and r.state <> 'stopped' $$;

create function public.maker_first(p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
declare u uuid := private.maker_me(); begin
  if p_on then insert into private.maker_first values (u) on conflict do nothing; else delete from private.maker_first where user_id = u; end if; end $$;
create function public.maker_forget(p_provider text) returns void language plpgsql security definer set search_path = '' as $$   -- the key itself goes from the vault too, by the trigger above
declare u uuid := private.maker_me(); begin
  delete from private.maker_keys where owner = u and provider = p_provider; if found then perform private.log('maker.removed_key', u, null, jsonb_build_object('company', p_provider)); end if; end $$;

/* ---------- only for the edge function ---------- */
-- asked before a key is tried with its company, so this can't be used to test piles of keys
create function public.svc_maker_try(p_by uuid, p_provider text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from private.logs where user_id = p_by and kind = 'maker.tried_key' and at > now() - interval '1 hour') >= 10 then raise exception 'That''s a lot of keys. Try again in an hour.' using errcode = '54000'; end if;
  if exists (select 1 from private.maker_minors where user_id = p_by) and not private.maker_young(p_provider) then raise exception 'That company doesn''t allow its keys to be used for this account. Try another one.' using errcode = '42501'; end if;
  perform private.log('maker.tried_key', p_by, null, jsonb_build_object('company', p_provider));
end $$;
-- p_by: who asked. p_own: for their own modules, else zeroBloat's key, which only an admin can add. The edge function has checked the key with the company
create function public.svc_maker_key(p_by uuid, p_provider text, p_key text, p_base text default null, p_model text default null, p_in numeric default 0, p_out numeric default 0, p_month numeric default null, p_rest jsonb default '[]', p_own boolean default false) returns void language plpgsql security definer set search_path = '' as $$
declare old uuid; o uuid := case when p_own then p_by end; begin
  if not p_own and not exists (select 1 from private.admins where user_id = p_by) then raise exception 'admins only' using errcode = '42501'; end if;
  if p_own then update private.maker_runs set until = now(), own = true, note = '' where owner = p_by and state = 'waiting' and note in ('day','nokey');   -- what was stuck goes on with it
  else update private.maker_runs set until = now(), note = '' where state = 'waiting' and not own; end if;
  select secret into old from private.maker_keys where owner is not distinct from o and provider = p_provider for update;
  if old is null then insert into private.maker_keys (owner, provider, secret, tail, base, model, price_in, price_out, month, rest, minors) values (o, p_provider, vault.create_secret(p_key), right(p_key, 4), p_base, p_model, p_in, p_out, p_month, p_rest, p_provider = 'anthropic');
  else perform vault.update_secret(old, p_key); update private.maker_keys set tail = right(p_key, 4), base = p_base, model = p_model, price_in = p_in, price_out = p_out, month = p_month, problem = null, rest = p_rest, added_at = now() where owner is not distinct from o and provider = p_provider; end if;
  perform private.log(case when p_own then 'maker.added_key' else 'admin.added_ai_key' end, p_by, null, jsonb_build_object('company', p_provider));
end $$;
-- hands out the next module that can be worked on, with the keys that may be used for its owner, for two and a half minutes. p_tick: the clock's password. p_run: the one its owner just started or continued
create function public.svc_maker_take(p_tick text default null, p_run uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r private.maker_runs; s private.maker_settings; l uuid := gen_random_uuid(); k jsonb; w boolean;
begin
  select * into s from private.maker_settings; if not s.on_ then return null; end if;
  if p_run is null and p_tick is distinct from s.tick::text then raise exception 'no' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('maker-take'));
  for r in select * from private.maker_runs x where x.state = 'waiting' and x.until <= now() and coalesce(x.lease_until, '-infinity') < now() and (p_run is null or x.id = p_run) and not private.maker_ahead(x)
      and not exists (select 1 from private.suspended z where z.user_id = x.owner) order by x.until limit 30 loop
    if r.slices >= 300 then update private.maker_runs set state = 'failed', note = 'It took too long, so it was stopped.' where id = r.id; continue; end if;
    if not exists (select 1 from private.maker_for(r.owner, r.own)) then   -- its keys are gone: go on with the other kind, if that's allowed
      w := private.maker_pick(r.owner, case when r.counts then 0 else r.cost end); if w <> r.own then r.own := w; update private.maker_runs set own = w, counts = counts or not w where id = r.id; end if; end if;
    select jsonb_agg(jsonb_build_object('provider', q.provider, 'key', (select decrypted_secret from vault.decrypted_secrets where id = q.secret), 'base', q.base, 'model', q.model, 'price', jsonb_build_array(q.price_in, q.price_out), 'free', q.month is null, 'rest', q.rest)) into k from private.maker_for(r.owner, r.own) q;
    if k is null then update private.maker_runs set until = now() + interval '10 minutes', note = 'nokey' where id = r.id; continue; end if;
    update private.maker_runs set lease = l, lease_until = now() + interval '150 seconds', slices = slices + 1, note = '' where id = r.id;
    return jsonb_build_object('run', r.id, 'lease', l, 'chapters', r.chapters, 'p', r.p, 'keys', k, 'pick', s.pick, 'busy', (select count(*) from private.maker_runs where state = 'waiting' and lease_until > now()),
      'files', case when jsonb_typeof(r.p->'plan') = 'object' and not exists (select 1 from jsonb_array_elements(r.p->'jobs') j where j->>'kind' = 'read' and j->>'state' <> 'done') and jsonb_array_length(r.p->'jobs') > 0 then '[]'::jsonb else r.files end);
  end loop;
  return null;
end $$;
-- asked before every single request, so Stop, a removed key, "Under 18" or the admin's switch works from the next request on. p_hold: the most it can cost, set aside until svc_maker_paid. p_cap: the model's requests a day, as far as known
create function public.svc_maker_spend(p_run uuid, p_lease uuid, p_provider text, p_hold numeric default 0, p_model text default '', p_cap int default 0) returns text language plpgsql security definer set search_path = '' as $$
declare r private.maker_runs; k private.maker_keys;
begin
  select * into r from private.maker_runs where id = p_run and lease = p_lease and state = 'waiting' and lease_until > now() for update;   -- every function locks the module first and the key after it, so they never wait for each other
  if r.id is null or not (select on_ from private.maker_settings) or exists (select 1 from private.suspended where user_id = r.owner) then return 'stop'; end if;
  if r.requests >= 60 + r.cost * 50 then return 'much'; end if;
  perform 1 from private.maker_keys where owner is not distinct from (case when r.own then r.owner end) and provider = p_provider for update; select * into k from private.maker_for(r.owner, r.own) q where q.provider = p_provider; if k.provider is null then return 'gone'; end if;
  if k.month is not null and private.maker_month(k.owner, p_provider) + p_hold > k.month then return 'money'; end if;
  if k.owner is null and k.month is null then   -- the key is locked, so requests at the same moment can't go over
    if p_cap > 0 and coalesce((select requests from private.maker_models where provider = p_provider and model = p_model and day = private.maker_day()), 0) >= greatest(1, floor(p_cap * (select share from private.maker_settings) / 100.0)) then return 'share'; end if;
    insert into private.maker_models as m (provider, model, day, requests) values (p_provider, p_model, private.maker_day(), 1) on conflict (provider, model, day) do update set requests = m.requests + 1;
  end if;
  update private.maker_runs set requests = requests + 1 where id = r.id;
  insert into private.maker_use as m (owner, provider, day, requests, held) values (k.owner, p_provider, private.maker_day(), 1, p_hold) on conflict (owner, provider, day) do update set requests = m.requests + 1, held = m.held + excluded.held;
  return 'ok';
end $$;
create function public.svc_maker_paid(p_run uuid, p_provider text, p_hold numeric, p_usd numeric) returns void language plpgsql security definer set search_path = '' as $$
begin
  update private.maker_runs set usd = usd + p_usd where id = p_run;
  insert into private.maker_use as m (owner, provider, day, usd) select case when own then owner end, p_provider, private.maker_day(), p_usd from private.maker_runs where id = p_run on conflict (owner, provider, day) do update set usd = m.usd + excluded.usd, held = greatest(0, m.held - p_hold);
end $$;
create function public.svc_maker_live(p_run uuid, p_lease uuid, p_live jsonb) returns void language sql security definer set search_path = '' as $$
  update private.maker_runs set live = p_live where id = p_run and lease = p_lease and state = 'waiting' $$;
-- how: null while it's still working, else later (carry on at p_until), day (used up), key (nothing left to ask), failed, done. p_rest and p_problems: by company
create function public.svc_maker_save(p_run uuid, p_lease uuid, p_p jsonb, p_how text default null, p_until timestamptz default null, p_note text default '', p_rest jsonb default '{}', p_problems jsonb default '{}', p_out text default null) returns boolean language plpgsql security definer set search_path = '' as $$
declare r private.maker_runs;
begin
  select * into r from private.maker_runs where id = p_run and lease = p_lease and state = 'waiting' for update; if r.id is null then return false; end if;
  update private.maker_runs set p = p_p, out = coalesce(p_out, out) where id = r.id;
  if p_how is null then return true; end if;
  update private.maker_keys set rest = coalesce(p_rest->provider, rest), problem = coalesce(left(p_problems->>provider, 200), problem) where owner is not distinct from (case when r.own then r.owner end) and p_rest ? provider;
  if p_how in ('day','key') and not r.own and exists (select 1 from private.maker_for(r.owner, true)) then update private.maker_runs set own = true where id = r.id; p_how := 'later'; p_until := now(); p_note := ''; end if;   -- zeroBloat's keys are used up: go on with their own
  update private.maker_runs set lease = null, lease_until = null, live = '{}', note = case when p_how in ('failed','later') then left(p_note, 400) when p_how = 'day' then 'day' when p_how = 'key' then 'nokey' else '' end,
    until = case p_how when 'day' then coalesce(p_until, private.maker_reset()) when 'later' then coalesce(p_until, now()) when 'key' then now() + interval '10 minutes' else now() end,
    state = case when p_how in ('done','failed') then p_how else 'waiting' end,
    -- files that have been read aren't kept
    files = case when p_how = 'done' or (jsonb_typeof(p_p->'plan') = 'object' and jsonb_array_length(p_p->'jobs') > 0 and not exists (select 1 from jsonb_array_elements(p_p->'jobs') j where j->>'kind' = 'read' and j->>'state' <> 'done')) then '[]'::jsonb else files end, done_at = case when p_how = 'done' then now() end where id = r.id;
  if p_how = 'done' then perform private.log('maker.finished', r.owner, null, jsonb_build_object('module', r.title, 'requests', r.requests));
  elsif p_how = 'failed' then perform private.log('maker.failed', r.owner, null, jsonb_build_object('module', r.title, 'why', left(p_note, 200))); end if;
  return true;
end $$;

/* ---------- the clock: once a minute, one call for each module that can go on, up to ten. Nothing to do, nothing sent ---------- */
create function private.maker_tick() returns void language plpgsql security definer set search_path = '' as $$
declare n int; s private.maker_settings;
begin
  select * into s from private.maker_settings; if not s.on_ then return; end if;
  select least(10, count(*)) into n from private.maker_runs where state = 'waiting' and until <= now() and coalesce(lease_until, '-infinity') < now();
  for i in 1..n loop perform net.http_post(url := 'https://rtohgtwswxurjtdwarqy.supabase.co/functions/v1/maker', body := jsonb_build_object('do', 'tick', 'tick', s.tick)); end loop;
end $$;
create function private.tidy_maker() returns void language sql security definer set search_path = '' as $$
  delete from private.maker_runs where coalesce(done_at, at) < now() - interval '30 days';
  update private.maker_runs set p = '{"jobs":[]}', files = '[]' where state = 'stopped' and lease_until is not null and lease_until < now();
  delete from private.maker_use where day < private.maker_day() - 40; delete from private.maker_models where day < private.maker_day() - 7; $$;
select cron.schedule('zerobloat-maker', '* * * * *', 'select private.maker_tick()');
select cron.schedule('zerobloat-tidy-maker', '27 * * * *', 'select private.tidy_maker()');

/* ---------- the console ---------- */
create function public.admin_maker() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select jsonb_build_object('on', s.on_, 'person_day', s.person_day, 'all_day', s.all_day, 'new_day', s.new_day, 'share', s.share, 'days', (select coalesce(jsonb_object_agg(user_id, day), '{}') from private.maker_days),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('who', z.username, 'chapters', z.c, 'requests', z.q, 'limit', private.maker_limit(z.id)) order by z.c desc, z.q desc), '[]') from (select p.id, p.username, sum(t.chapters) c, sum(t.requests) q from private.maker_today() t join public.profiles p on p.id = t.who group by p.id, p.username order by 3 desc limit 50) z),
    'pick', s.pick, 'studio', s.studio, 'minors', (select coalesce(jsonb_agg(user_id), '[]') from private.maker_minors),
    'keys', (select coalesce(jsonb_agg(jsonb_build_object('provider', k.provider, 'tail', k.tail, 'base', k.base, 'model', k.model, 'minors', k.minors, 'month', k.month, 'problem', k.problem, 'rest', k.rest, 'spent', round((select coalesce(sum(usd), 0) from private.maker_use u where u.owner is null and u.provider = k.provider and u.day >= date_trunc('month', private.maker_day())::date), 4),
        'models', (select coalesce(jsonb_object_agg(x.model, x.requests), '{}') from private.maker_models x where x.provider = k.provider and x.day = private.maker_day()),
        'requests', coalesce((select requests from private.maker_use u where u.owner is null and u.provider = k.provider and u.day = private.maker_day()), 0)) order by k.added_at), '[]') from private.maker_keys k where k.owner is null),
    'owners', (select count(distinct owner) from private.maker_keys), 'today', (select coalesce(sum(chapters), 0) from private.maker_today()), 'made', (select count(*) from private.maker_runs where state = 'done' and at > now() - interval '30 days'),
    'runs', (select coalesce(jsonb_agg(z.j), '[]') from (select jsonb_build_object('who', p.username, 'title', r.title, 'chapters', r.chapters, 'state', r.state, 'note', r.note, 'own', r.own, 'requests', r.requests, 'usd', round(r.usd, 4), 'at', r.at, 'done_at', r.done_at, 'stat', r.p->'stat',
        'failed', (select count(*) from jsonb_array_elements(r.p->'jobs') j where j->>'state' = 'failed'), 'all', jsonb_array_length(r.p->'jobs')) j from private.maker_runs r join public.profiles p on p.id = r.owner order by r.at desc limit 30) z)) from private.maker_settings s);
end $$;
create function public.admin_maker_set(p_on boolean, p_person int, p_all int, p_pick jsonb, p_studio text default '', p_new int default 1, p_share int default 80) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin
  if trim(p_studio) !~ '^(https://(ai\.studio|aistudio\.google\.com)/[a-zA-Z0-9._/?=&%-]*)?$' then raise exception 'The AI Studio link has to start with https://ai.studio/ or https://aistudio.google.com/.' using errcode = '22023'; end if;
  if jsonb_typeof(p_pick) is distinct from 'object' or length(p_pick::text) > 2000 then raise exception 'bad'; end if;
  update private.maker_settings set on_ = p_on, person_day = p_person, all_day = p_all, pick = p_pick, studio = trim(p_studio), new_day = p_new, share = p_share where id;
  update private.maker_runs set until = now() where state = 'waiting' and note = 'day';
  perform private.log('admin.changed_maker', me, null, jsonb_build_object('on', p_on, 'a_person', p_person, 'everyone', p_all, 'new', p_new, 'share', p_share));
end $$;
create function public.admin_maker_day(p_user uuid, p_day int default null) returns void language plpgsql security definer set search_path = '' as $$   -- a daily limit for one person. null: the usual one
declare me uuid := private.admin_only();
begin
  if p_day is null then delete from private.maker_days where user_id = p_user; else insert into private.maker_days values (p_user, p_day) on conflict (user_id) do update set day = excluded.day; end if;
  perform private.log('admin.changed_maker_day', me, null, jsonb_build_object('person', (select username from public.profiles where id = p_user), 'chapters', p_day));
end $$;
create function public.admin_maker_key(p_provider text, p_minors boolean, p_month numeric) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin
  update private.maker_runs set until = now() where state = 'waiting' and note in ('day','nokey'); update private.maker_keys set minors = p_minors, month = p_month where owner is null and provider = p_provider;
  perform private.log('admin.changed_ai_key', me, null, jsonb_build_object('company', p_provider, 'under_18', p_minors, 'a_month', p_month));
end $$;
create function public.admin_maker_forget(p_provider text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin delete from private.maker_keys where owner is null and provider = p_provider; perform private.log('admin.removed_ai_key', me, null, jsonb_build_object('company', p_provider)); end $$;
-- one person, or everyone in a class. Gives back how many
create function public.admin_maker_minor(p_user uuid, p_on boolean, p_class uuid default null) returns int language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); L uuid[]; n int;
begin
  L := case when p_class is null then array(select id from public.profiles where id = p_user) else array(select user_id from private.members where class_id = p_class and state in ('invited','joined')) end;
  if p_on then insert into private.maker_minors (user_id, by_) select x, me from unnest(L) x on conflict do nothing; else delete from private.maker_minors where user_id = any(L); end if;
  n := coalesce(array_length(L, 1), 0);
  perform private.log(case when p_on then 'admin.marked_under_18' else 'admin.unmarked_under_18' end, me, null, case when p_class is null then jsonb_build_object('person', (select username from public.profiles where id = p_user)) else jsonb_build_object('class', (select name from private.classes where id = p_class), 'people', n) end);
  return n;
end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and p.proname ~ '^(svc_|admin_)?maker') or (n.nspname = 'private' and p.proname ~ 'maker') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to %s', f.s, case when f.proname like 'svc\_%' then 'service_role' else 'authenticated' end); end if;
    if f.proname like 'svc\_%' then null; elsif f.nspname = 'public' then execute format('revoke execute on function %s from service_role', f.s); end if;
  end loop; end $$;
