create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_entity_id uuid;
begin
  if tg_op = 'DELETE' then
    v_entity_id := coalesce(
      (to_jsonb(old)->>'id')::uuid,
      (to_jsonb(old)->>'company_id')::uuid
    );
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, before_values)
    values (old.company_id, auth.uid(), 'DELETE', tg_table_name, v_entity_id, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    v_entity_id := coalesce(
      (to_jsonb(new)->>'id')::uuid,
      (to_jsonb(new)->>'company_id')::uuid
    );
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, before_values, after_values)
    values (new.company_id, auth.uid(), 'UPDATE', tg_table_name, v_entity_id, to_jsonb(old), to_jsonb(new));
    return new;
  else
    v_entity_id := coalesce(
      (to_jsonb(new)->>'id')::uuid,
      (to_jsonb(new)->>'company_id')::uuid
    );
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, after_values)
    values (new.company_id, auth.uid(), 'INSERT', tg_table_name, v_entity_id, to_jsonb(new));
    return new;
  end if;
end $$;
