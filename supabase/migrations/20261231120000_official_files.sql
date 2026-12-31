-- Finding the official syllabus and sample papers. For each exam: the board's own pages, and for boards that allow it a list of the files on them,
-- read once a week by the "maker" function (supabase/functions/maker/boards.ts). Only names, years and links are kept, never the files.
create table private.board_sites (id text primary key check (id ~ '^[a-z0-9-]{2,30}$'), name text not null check (length(name) between 1 and 60),
  words text[] not null check (cardinality(words) between 1 and 12), links jsonb not null default '[]', listed boolean not null default false, note text not null default '' check (length(note) <= 300));
create table private.board_pages (site text references private.board_sites on delete cascade, url text, cls text, year int, kind text, deep int not null default 0, status int, read_at timestamptz, taken_at timestamptz, primary key (site, url));
create table private.board_files (site text references private.board_sites on delete cascade, url text, name text not null, kind text not null, cls text, year int, key boolean not null default false, page text, seen_at timestamptz not null default now(), primary key (site, url));
create table private.board_oks (user_id uuid references public.profiles on delete cascade, url text, at timestamptz not null default now(), primary key (user_id, url));   -- "I checked it, this is the right syllabus"
do $$ declare t text; begin foreach t in array array['board_sites','board_pages','board_files','board_oks'] loop execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t); end loop; end $$;

insert into private.board_sites (id, name, words, links, listed, note) values
 ('isc', 'ISC', '{isc}', '[{"t":"All ISC syllabuses","u":"https://cisce.org/regulations-and-syllabuses-isc/"},{"t":"All ISC specimen papers","u":"https://cisce.org/isc-specimen-question-papers/"}]', true, ''),
 ('icse', 'ICSE', '{icse}', '[{"t":"All ICSE syllabuses","u":"https://cisce.org/regulations-and-syllabuses-icse-2/"},{"t":"All ICSE specimen papers","u":"https://cisce.org/icse-specimen-question-papers/"}]', true, ''),
 ('cbse', 'CBSE', '{cbse}', '[{"t":"CBSE Academic: curriculum and sample papers","u":"https://cbseacademic.nic.in/"},{"t":"Class XII sample papers 2026-27","u":"https://cbseacademic.nic.in/SQP_CLASSXII_2026-27.html"}]', false, 'CBSE''s website only opens in your own browser. On its front page, look for Curriculum and for Sample Question Papers.'),
 ('ap', 'AP', '{ap,"advanced placement"}', '[{"t":"AP past exam questions, by subject","u":"https://apcentral.collegeboard.org/courses/past-exam-questions"}]', false, 'The syllabus is called the "Course and Exam Description", on the page of each course.'),
 ('sat', 'SAT', '{sat}', '[{"t":"Official SAT practice tests","u":"https://satsuite.collegeboard.org/practice/practice-tests/paper"}]', false, ''),
 ('cambridge', 'Cambridge', '{igcse,cambridge,caie,cie,"a level","as level","a-level"}', '[{"t":"Cambridge: syllabuses and past papers by subject","u":"https://www.cambridgeinternational.org/programmes-and-qualifications/"}]', false, 'Pick your subject there. Its page has the syllabus for each exam year, and Past papers has papers with mark schemes.');

/* ---------- for everyone signed in ---------- */
create function private.board_match(p_words text[], p_text text) returns boolean language sql immutable set search_path = '' as $$
  select exists (select 1 from unnest(p_words) w where position(' ' || regexp_replace(lower(w), '[^a-z0-9]+', ' ', 'g') || ' ' in ' ' || regexp_replace(lower(p_text), '[^a-z0-9]+', ' ', 'g') || ' ') > 0) $$;
create function public.board_find(p_text text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.maker_who();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'links', s.links, 'listed', s.listed, 'note', s.note, 'read_at', (select max(read_at) from private.board_pages g where g.site = s.id and g.status = 200),
    'files', case when s.listed then (select coalesce(jsonb_agg(jsonb_build_object('u', f.url, 'n', f.name, 'k', f.kind, 'c', f.cls, 'y', f.year, 'a', f.key, 'ok', (select count(*) from private.board_oks o where o.url = f.url)) order by f.year desc nulls last, f.name), '[]') from (select * from private.board_files where site = s.id order by year desc nulls last limit 3000) f) else '[]'::jsonb end) order by s.name), '[]')
    from private.board_sites s where private.board_match(s.words, left(p_text, 300)));
end $$;
create function public.board_ok(p_url text) returns void language plpgsql security definer set search_path = '' as $$   -- only for files on the list, so nobody can point others to a link of their own
declare me uuid := public.maker_who();
begin insert into private.board_oks (user_id, url) select me, f.url from private.board_files f where f.url = p_url and f.kind = 'syllabus' limit 1 on conflict do nothing; end $$;

/* ---------- reading the websites ---------- */
create function private.board_start(p_site text) returns void language sql security definer set search_path = '' as $$   -- the pages the admin gave are where it begins
  insert into private.board_pages (site, url) select s.id, l->>'u' from private.board_sites s, jsonb_array_elements(s.links) l where s.id = p_site and s.listed on conflict do nothing $$;
select private.board_start(id) from private.board_sites;
create function private.board_due() returns setof private.board_pages language sql stable security definer set search_path = '' as $$
  select g.* from private.board_pages g join private.board_sites s on s.id = g.site where s.listed and (g.read_at is null or g.read_at < now() - interval '7 days') and coalesce(g.taken_at, '-infinity') < now() - interval '4 minutes' order by g.read_at nulls first, g.deep, g.year desc nulls last $$;
create function public.svc_board_take(p_tick text) returns jsonb language plpgsql security definer set search_path = '' as $$   -- 25 pages at a time, never the same page to two workers
declare out jsonb;
begin
  if p_tick is distinct from (select tick::text from private.maker_settings) then raise exception 'no' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('board_take')); 
  if exists (select 1 from private.board_pages where taken_at > now() - interval '2 minutes') then return '[]'; end if;   -- one worker, so a website never gets two visitors from us at once
  with d as (select site, url from private.board_due() limit 25), t as (update private.board_pages g set taken_at = now() from d where g.site = d.site and g.url = d.url returning g.*)
  select coalesce(jsonb_agg(jsonb_build_object('site', z.site, 'pages', z.p, 'skip', (select coalesce(jsonb_agg(w), '[]') from private.board_sites o, unnest(o.words) w where o.id <> z.site and o.listed and not w = any((select words from private.board_sites where id = z.site)::text[])))), '[]') into out
    from (select site, jsonb_agg(jsonb_build_object('url', url, 'cls', cls, 'year', year, 'kind', kind, 'deep', deep) order by deep, year desc nulls last) p from t group by site) z;
  return out;
end $$;
create function public.svc_board_save(p_site text, p_url text, p_status int, p_files jsonb, p_pages jsonb) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from private.board_sites where id = p_site and listed) then return; end if;
  update private.board_pages set status = p_status, read_at = now(), taken_at = null where site = p_site and url = p_url; if not found then return; end if;
  if p_status in (404, 410, 999) then delete from private.board_files where site = p_site and page = p_url; end if;   -- gone, or the site asks us not to list it
  if p_status <> 200 then return; end if;
  if jsonb_array_length(p_files) > 0 then delete from private.board_files f where f.site = p_site and f.page = p_url and not exists (select 1 from jsonb_array_elements(p_files) x where x->>'url' = f.url); end if;
  insert into private.board_files (site, url, name, kind, cls, year, key, page) select p_site, x->>'url', left(x->>'name', 120), x->>'kind', x->>'cls', (x->>'year')::int, coalesce((x->>'key')::boolean, false), p_url from jsonb_array_elements(p_files) x
    where (select count(*) from private.board_files where site = p_site) < 3000 and x->>'url' ~ '^https?://' and x->>'kind' in ('syllabus','sample','paper','scheme')
    on conflict (site, url) do update set name = excluded.name, kind = excluded.kind, cls = coalesce(excluded.cls, private.board_files.cls), year = greatest(excluded.year, private.board_files.year), key = excluded.key, page = excluded.page, seen_at = now();
  insert into private.board_pages (site, url, cls, year, kind, deep) select p_site, x->>'url', x->>'cls', (x->>'year')::int, x->>'kind', (x->>'deep')::int from jsonb_array_elements(p_pages) x where (select count(*) from private.board_pages where site = p_site) < 150 on conflict do nothing;
end $$;
create function private.board_tick() returns void language plpgsql security definer set search_path = '' as $$
begin if exists (select 1 from private.board_due()) then perform net.http_post(url := 'https://rtohgtwswxurjtdwarqy.supabase.co/functions/v1/maker', body := jsonb_build_object('do', 'boards', 'tick', (select tick from private.maker_settings))); end if; end $$;
select cron.schedule('zerobloat-boards', '*/2 * * * *', 'select private.board_tick()');   -- asks for nothing unless a page hasn't been read for a week

/* ---------- the console ---------- */
create function public.admin_boards() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.admin_only();
  return (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'words', s.words, 'links', s.links, 'listed', s.listed, 'note', s.note, 'files', (select count(*) from private.board_files f where f.site = s.id),
    'pages', (select count(*) from private.board_pages g where g.site = s.id and g.status = 200), 'left', (select count(*) from private.board_due() g where g.site = s.id), 'refused', (select count(*) from private.board_pages g where g.site = s.id and g.status = 999), 'broken', (select count(*) from private.board_pages g where g.site = s.id and g.status not in (200, 999)), 'read_at', (select max(read_at) from private.board_pages g where g.site = s.id)) order by s.name), '[]') from private.board_sites s);
end $$;
create function public.admin_board_set(p_id text, p_name text, p_words jsonb, p_links jsonb, p_listed boolean, p_note text default '') returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); ws text[];
begin
  if jsonb_typeof(p_words) is distinct from 'array' then raise exception 'bad'; end if; ws := array(select jsonb_array_elements_text(p_words));
  if cardinality(ws) not between 1 and 12 then raise exception 'Give 1 to 12 words.' using errcode = '22023'; end if;
  if jsonb_typeof(p_links) is distinct from 'array' or jsonb_array_length(p_links) not between 1 and 20 or exists (select 1 from jsonb_array_elements(p_links) l where coalesce(l->>'u', '') !~ '^https://([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}(/[^\s<>"]*)?$' or length(l->>'u') > 400 or length(coalesce(l->>'t', '')) not between 1 and 100) then raise exception 'Every link needs a name and an address that starts with https://.' using errcode = '22023'; end if;
  if exists (select 1 from unnest(ws) w where w !~ '^[a-zA-Z0-9][a-zA-Z0-9 -]{1,30}$') then raise exception 'The words can only have letters, numbers and spaces.' using errcode = '22023'; end if;
  insert into private.board_sites values (p_id, trim(p_name), ws, p_links, p_listed, trim(p_note)) on conflict (id) do update set name = excluded.name, words = excluded.words, links = excluded.links, listed = excluded.listed, note = excluded.note;
  if not p_listed then delete from private.board_files where site = p_id; delete from private.board_pages where site = p_id; end if;
  perform private.board_start(p_id); perform private.log('admin.changed_board', me, null, jsonb_build_object('name', trim(p_name), 'listed', p_listed));
end $$;
create function public.admin_board_forget(p_id text) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin delete from private.board_sites where id = p_id; perform private.log('admin.removed_board', me, null, jsonb_build_object('name', p_id)); end $$;
create function public.admin_board_read(p_id text) returns void language plpgsql security definer set search_path = '' as $$   -- read this one again now
begin
  perform private.admin_only();
  if exists (select 1 from private.board_pages where site = p_id and read_at > now() - interval '1 hour') and not exists (select 1 from private.board_due() where site = p_id) then raise exception 'It was read less than an hour ago.' using errcode = '22023'; end if;
  update private.board_pages set read_at = null where site = p_id and not exists (select 1 from private.board_due() where site = p_id); perform private.board_tick();
end $$;

/* ---------- finding files anywhere on the web (supabase/functions/maker/find.ts). Only how often it's used is kept, never what was found ---------- */
create table private.find_key (id boolean primary key default true check (id), secret uuid not null, tail text not null, person_day int not null default 5 check (person_day between 0 and 100), all_day int not null default 30 check (all_day between 0 and 10000));
create table private.find_use (day date, user_id uuid references public.profiles on delete cascade, finds int not null default 0, files int not null default 0, primary key (day, user_id));
do $$ declare t text; begin foreach t in array array['find_key','find_use'] loop execute format('alter table private.%I enable row level security', t); execute format('revoke all on private.%I from public, anon, authenticated', t); end loop; end $$;
create function public.find_state() returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare me uuid := public.maker_who(); k private.find_key; begin
  select * into k from private.find_key; if not found then return '{"on":false,"left":0}'; end if;
  return jsonb_build_object('on', true, 'left', greatest(0, least(k.person_day - coalesce((select finds from private.find_use where day = private.maker_day() and user_id = me), 0), k.all_day - (select coalesce(sum(finds), 0) from private.find_use where day = private.maker_day()))));
end $$;
create function public.svc_find_take(p_by uuid, p_file boolean) returns text language plpgsql security definer set search_path = '' as $$   -- counts it, then lets it through. A search gets the key, a file gets 'ok'
declare k private.find_key; u private.find_use;
begin
  perform pg_advisory_xact_lock(hashtext('find_take')); select * into k from private.find_key; if not found and not p_file then raise exception 'Nobody has set up the search yet.' using errcode = '22023'; end if;
  insert into private.find_use (day, user_id) values (private.maker_day(), p_by) on conflict do nothing; select * into u from private.find_use where day = private.maker_day() and user_id = p_by;
  if p_file then
    if u.files >= 80 then raise exception 'That was the most files for one day.' using errcode = '22023'; end if; update private.find_use set files = files + 1 where day = u.day and user_id = p_by; return 'ok';
  end if;
  if u.finds >= k.person_day or (select sum(finds) from private.find_use where day = u.day) >= k.all_day then raise exception 'That was the last search for today.' using errcode = '22023'; end if;
  update private.find_use set finds = finds + 1 where day = u.day and user_id = p_by; return (select decrypted_secret from vault.decrypted_secrets where id = k.secret);
end $$;
create function public.svc_find_key(p_by uuid, p_key text) returns void language plpgsql security definer set search_path = '' as $$   -- the edge function has checked that p_by is an admin and that the key works
declare old uuid := (select secret from private.find_key);
begin
  if old is null then insert into private.find_key (secret, tail) values (vault.create_secret(p_key), right(p_key, 4)); else perform vault.update_secret(old, p_key); update private.find_key set tail = right(p_key, 4); end if;
  perform private.log('admin.added_search_key', p_by, null, '{}');
end $$;
create function public.admin_find() returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin perform private.admin_only(); return (select jsonb_build_object('tail', (select tail from private.find_key), 'person', coalesce((select person_day from private.find_key), 5), 'all', coalesce((select all_day from private.find_key), 30), 'today', coalesce(sum(finds) filter (where day = private.maker_day()), 0), 'month', coalesce(sum(finds) filter (where day >= date_trunc('month', private.maker_day())::date), 0)) from private.find_use); end $$;
create function public.admin_find_set(p_person int, p_all int) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); begin update private.find_key set person_day = p_person, all_day = p_all where id; perform private.log('admin.changed_search', me, null, jsonb_build_object('a_person', p_person, 'everyone', p_all)); end $$;
create function public.admin_find_forget() returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only(); begin delete from vault.secrets where id = (select secret from private.find_key); delete from private.find_key where id; perform private.log('admin.removed_search_key', me, null, '{}'); end $$;
select cron.schedule('zerobloat-tidy-find', '41 3 * * *', $$delete from private.find_use where day < private.maker_day() - 40$$);

-- more papers in one module: 30 files instead of 15. The size of all of them together stays the same
do $$ declare d text := pg_get_functiondef('public.maker_start(jsonb,jsonb)'::regprocedure); begin if position('jsonb_array_length(p_files) > 15' in d) = 0 then raise exception 'maker_start changed'; end if; execute replace(d, 'jsonb_array_length(p_files) > 15', 'jsonb_array_length(p_files) > 30'); end $$;

do $$ declare f record; begin
  for f in select p.oid::regprocedure s, p.proname, n.nspname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where (n.nspname = 'public' and p.proname ~ '^(svc_|admin_)?(boards?|find)(_|$)') or (n.nspname = 'private' and p.proname ~ '^board_') loop
    execute format('revoke execute on function %s from public, anon, authenticated', f.s);
    if f.nspname = 'public' then execute format('grant execute on function %s to %s', f.s, case when f.proname like 'svc\_%' then 'service_role' else 'authenticated' end); execute case when f.proname like 'svc\_%' then 'select 1' else format('revoke execute on function %s from service_role', f.s) end; end if;
  end loop; end $$;
