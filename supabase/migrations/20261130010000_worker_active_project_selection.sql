create or replace function public.clock_in(
  p_project_id uuid default null,
  p_site_id uuid default null,
  p_lat numeric default null,
  p_lng numeric default null,
  p_accuracy numeric default null,
  p_gps_granted boolean default false
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_employee_id uuid;
  v_now timestamptz := now();
  v_row public.attendance;
begin
  v_company_id := public.my_company_id();
  v_employee_id := public.my_employee_id();

  if v_company_id is null or v_employee_id is null then
    raise exception 'Employee profile not found for current user';
  end if;

  if p_project_id is null then
    raise exception 'Project selection is required';
  end if;

  if exists (
    select 1 from public.attendance
    where employee_id = v_employee_id
      and status in ('CLOCKED_IN', 'ON_BREAK')
  ) then
    raise exception 'You already have an active attendance session';
  end if;

  if not exists (
    select 1 from public.projects
    where id = p_project_id
      and company_id = v_company_id
      and status::text in ('ACTIVE', 'PLANNED')
  ) then
    raise exception 'Invalid or inactive project';
  end if;

  if p_site_id is not null then
    if not exists (
      select 1 from public.construction_sites
      where id = p_site_id
        and company_id = v_company_id
        and project_id = p_project_id
    ) then
      raise exception 'Invalid construction site for selected project';
    end if;
  end if;

  insert into public.attendance (
    company_id,
    employee_id,
    project_id,
    site_id,
    work_date,
    clock_in_at,
    clock_in_lat,
    clock_in_lng,
    clock_in_accuracy,
    gps_permission_granted,
    status,
    approved,
    manual_entry
  )
  values (
    v_company_id,
    v_employee_id,
    p_project_id,
    p_site_id,
    (v_now at time zone 'Europe/Skopje')::date,
    v_now,
    p_lat,
    p_lng,
    p_accuracy,
    coalesce(p_gps_granted, false),
    'CLOCKED_IN',
    false,
    false
  )
  returning * into v_row;

  return v_row;
end;
$$;

drop policy if exists "projects_select_manager_or_assigned" on public.projects;
create policy "projects_select_manager_or_assigned" on public.projects
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or status::text in ('ACTIVE', 'PLANNED')
    )
  );

drop policy if exists "sites_select_manager_or_assigned_project" on public.construction_sites;
create policy "sites_select_manager_or_assigned_project" on public.construction_sites
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or exists (
        select 1 from public.projects p
        where p.id = project_id
          and p.company_id = public.my_company_id()
          and p.status::text in ('ACTIVE', 'PLANNED')
      )
    )
  );
