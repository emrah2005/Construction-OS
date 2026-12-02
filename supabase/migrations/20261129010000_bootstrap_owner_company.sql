create or replace function public.bootstrap_owner_company(p_company_name text)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user_id uuid;
  v_company_id uuid;
  v_slug text;
begin
  v_user_id := auth.uid();
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if exists (
    select 1
    from public.profiles
    where id = v_user_id
  ) then
    select company_id
    into v_company_id
    from public.profiles
    where id = v_user_id;

    return v_company_id;
  end if;

  v_slug := regexp_replace(
    lower(coalesce(nullif(trim(p_company_name), ''), 'company')),
    '[^a-z0-9]+',
    '-',
    'g'
  );
  if v_slug = '' or v_slug is null then
    v_slug := 'company';
  end if;
  v_slug := substr(v_slug, 1, 40) || '-' || substr(v_user_id::text, 1, 8);

  insert into public.companies (name, slug)
  values (
    coalesce(nullif(trim(p_company_name), ''), 'Мојата компанија'),
    v_slug
  )
  returning id into v_company_id;

  insert into public.company_settings (company_id)
  values (v_company_id);

  insert into public.profiles (id, company_id, role)
  values (v_user_id, v_company_id, 'OWNER');

  return v_company_id;
end;
$$;

revoke all on function public.bootstrap_owner_company(text) from public;
grant execute on function public.bootstrap_owner_company(text) to authenticated;
