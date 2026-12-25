-- A teacher sees a student's results from the moment they join. There is no permission tick any more (Raghav's decision, 2026-12-25).
-- The student still reads what the teacher will see and presses Join, and leaving still ends it. The column stays, always true for people in a class, so the functions that ask for it don't change.
alter table private.members alter column ok set default true;
update private.members set ok = true where state in ('joined','invited');
comment on column private.members.ok is 'Always true for people in the class. Kept so older functions still work.';

create or replace function public.class_join(p_code text default null, p_class uuid default null) returns uuid language plpgsql security definer set search_path = '' as $$
declare u uuid := private.me(); r private.classes := private.find_class(u, p_code, p_class);
begin
  if r.id is null then return null; end if;
  if r.teacher = u then raise exception 'You teach this class.' using errcode = '22023'; end if;
  if (select count(*) from private.members where class_id = r.id and state = 'joined') >= 200 then raise exception 'This class is full.' using errcode = '54000'; end if;
  insert into private.members as m (class_id, user_id, state, joined_at) values (r.id, u, 'joined', now())
    on conflict (class_id, user_id) do update set state = 'joined', joined_at = now(), gone_at = null, ok = true where m.state <> 'joined';
  if found then perform private.log('class.joined', u, null, jsonb_build_object('class', r.name)); end if;
  return r.id;
end $$;
-- a page still open on 2.2.0 can send ok: it is ignored
create or replace function public.class_member(p_class uuid, p_user uuid, p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare c private.classes := private.my_class(p_class);
begin
  if coalesce((p->>'remove')::boolean, false) then
    update private.members set state = 'removed', gone_at = now(), ok = false where class_id = c.id and user_id = p_user and state in ('joined','invited');
    perform private.log('class.removed_student', c.teacher, null, jsonb_build_object('class', c.name, 'person', (select username from public.profiles where id = p_user))); return; end if;
  update private.members set extra = coalesce((p->>'extra')::int, extra) where class_id = c.id and user_id = p_user and state = 'joined';
end $$;
