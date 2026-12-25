-- Supabase refuses an UPDATE without a WHERE when it comes through the API, which stopped the AI settings from saving.
create or replace function public.admin_ai_set(p jsonb) returns void language plpgsql security definer set search_path = '' as $$
declare me uuid := private.admin_only();
begin
  update private.ai_settings set on_ = coalesce((p->>'on')::boolean, on_), provider = coalesce(p->>'provider', provider), model = coalesce(trim(p->>'model'), model), teacher_day = coalesce((p->>'teacher_day')::int, teacher_day), admin_day = coalesce((p->>'admin_day')::int, admin_day) where id;
  perform private.log('admin.changed_ai', me, null, p - 'model');
end $$;
