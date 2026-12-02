-- SaaS multi-business upgrades: company profile fields, GPS geofence enforcement,
-- task supervisor contact, and expense site/supplier/receipt support.

alter table public.companies
  add column if not exists legal_name text,
  add column if not exists tax_id text,
  add column if not exists address text,
  add column if not exists phone text,
  add column if not exists email text,
  add column if not exists website text;

alter table public.company_settings
  add column if not exists geofence_radius_m integer not null default 200 check (geofence_radius_m >= 0),
  add column if not exists geofence_enabled boolean not null default false,
  add column if not exists geofence_latitude numeric(9,6),
  add column if not exists geofence_longitude numeric(9,6);

alter table public.tasks
  add column if not exists supervisor_name text,
  add column if not exists supervisor_phone text;

alter table public.expenses
  add column if not exists site_id uuid references public.construction_sites(id) on delete set null,
  add column if not exists supplier_id uuid references public.suppliers(id) on delete set null,
  add column if not exists receipt_path text,
  add column if not exists updated_at timestamptz not null default now();

create index if not exists idx_expenses_company_date on public.expenses(company_id, expense_date desc);
create index if not exists idx_expenses_project on public.expenses(project_id);
create index if not exists idx_expenses_site on public.expenses(site_id);

create or replace function public.haversine_meters(
  p_lat1 numeric,
  p_lng1 numeric,
  p_lat2 numeric,
  p_lng2 numeric
)
returns numeric
language sql
immutable
as $$
  select 6371000::numeric * 2 * asin(sqrt(
    power(sin(radians((p_lat2 - p_lat1)::float8) / 2), 2) +
    cos(radians(p_lat1::float8)) * cos(radians(p_lat2::float8)) *
    power(sin(radians((p_lng2 - p_lng1)::float8) / 2), 2)
  ))
$$;

create or replace function public.geofence_check(
  p_project_id uuid,
  p_site_id uuid,
  p_lat numeric,
  p_lng numeric,
  p_accuracy numeric
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_enabled boolean;
  v_lat numeric;
  v_lng numeric;
  v_radius integer;
  v_site_lat numeric;
  v_site_lng numeric;
  v_project_lat numeric;
  v_project_lng numeric;
  v_distance numeric;
begin
  v_company_id := public.my_company_id();
  if v_company_id is null then
    return;
  end if;

  select geofence_enabled, geofence_latitude, geofence_longitude, geofence_radius_m
    into v_enabled, v_lat, v_lng, v_radius
  from public.company_settings
  where company_id = v_company_id;

  if not coalesce(v_enabled, false) then
    return;
  end if;

  if p_lat is null or p_lng is null then
    raise exception 'GPS location is required for clock in/out';
  end if;

  if p_accuracy is not null and p_accuracy > greatest(coalesce(v_radius, 200), 100) then
    raise exception 'GPS accuracy is too low';
  end if;

  if p_site_id is not null then
    select latitude, longitude into v_site_lat, v_site_lng
    from public.construction_sites
    where id = p_site_id and company_id = v_company_id;

    if v_site_lat is not null and v_site_lng is not null then
      v_lat := v_site_lat;
      v_lng := v_site_lng;
    end if;
  end if;

  if (v_lat is null or v_lng is null) and p_project_id is not null then
    select latitude, longitude into v_project_lat, v_project_lng
    from public.projects
    where id = p_project_id and company_id = v_company_id;

    if v_project_lat is not null and v_project_lng is not null then
      v_lat := v_project_lat;
      v_lng := v_project_lng;
    end if;
  end if;

  if v_lat is null or v_lng is null then
    raise exception 'Geofence location is not configured';
  end if;

  v_distance := public.haversine_meters(p_lat, p_lng, v_lat, v_lng);
  if v_distance > coalesce(v_radius, 200) then
    raise exception 'You are outside the allowed work location';
  end if;
end;
$$;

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

  perform public.geofence_check(p_project_id, p_site_id, p_lat, p_lng, p_accuracy);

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

create or replace function public.clock_out(
  p_lat numeric default null,
  p_lng numeric default null,
  p_accuracy numeric default null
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
  v_att public.attendance;
  v_total_minutes integer;
  v_break_minutes integer;
  v_eligible_minutes integer;
begin
  v_company_id := public.my_company_id();
  v_employee_id := public.my_employee_id();

  select * into v_att
  from public.attendance
  where employee_id = v_employee_id
    and company_id = v_company_id
    and status in ('CLOCKED_IN', 'ON_BREAK')
  for update;

  if not found then
    raise exception 'No active attendance session to clock out from';
  end if;

  perform public.geofence_check(v_att.project_id, v_att.site_id, p_lat, p_lng, p_accuracy);

  if not exists (
    select 1 from public.attendance_photos
    where attendance_id = v_att.id
      and company_id = v_company_id
  ) then
    raise exception 'Attach at least one work photo before clock out';
  end if;

  update public.breaks
  set ended_at = v_now
  where attendance_id = v_att.id
    and ended_at is null;

  select coalesce(floor(sum(extract(epoch from (coalesce(ended_at, v_now) - started_at)) / 60)), 0)::integer
  into v_break_minutes
  from public.breaks
  where attendance_id = v_att.id;

  v_total_minutes := greatest(floor(extract(epoch from (v_now - v_att.clock_in_at)) / 60)::integer, 0);
  v_eligible_minutes := greatest(v_total_minutes - v_break_minutes, 0);

  update public.attendance
  set clock_out_at = v_now,
      clock_out_lat = p_lat,
      clock_out_lng = p_lng,
      clock_out_accuracy = p_accuracy,
      break_minutes = v_break_minutes,
      eligible_minutes = v_eligible_minutes,
      status = 'CLOCKED_OUT',
      missing_clock_out_flagged = false
  where id = v_att.id
  returning * into v_att;

  return v_att;
end;
$$;
