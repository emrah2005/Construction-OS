-- Construction OS MVP Schema Extensions, Constraints, RPCs, Triggers & Hardened RLS
-- Additive migration built on top of 20261129000000_initial_construction_os.sql

-- ============================================================
-- 1. SCHEMA EXTENSIONS & ADDITIONAL TABLES
-- ============================================================

alter table public.company_settings
  add column if not exists logo_url text,
  add column if not exists default_language text not null default 'mk' check (default_language in ('mk', 'en')),
  add column if not exists overtime_multiplier numeric(5,2) not null default 1.00 check (overtime_multiplier >= 1.00),
  add column if not exists overtime_threshold_hours numeric(5,2) not null default 8.00 check (overtime_threshold_hours > 0),
  add column if not exists geofence_radius_m integer not null default 200 check (geofence_radius_m >= 0),
  add column if not exists auto_flag_missing_clockout_hours integer not null default 14 check (auto_flag_missing_clockout_hours > 0),
  add column if not exists allow_gps_tracking boolean not null default true;

alter table public.employees
  add column if not exists address text,
  add column if not exists avatar_url text;

alter table public.employee_invitations
  add column if not exists role app_role not null default 'WORKER',
  add column if not exists revoked_at timestamptz;

alter table public.attendance
  add column if not exists work_date date,
  add column if not exists approved boolean not null default false,
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz,
  add column if not exists clock_in_accuracy numeric(8,2),
  add column if not exists clock_out_accuracy numeric(8,2),
  add column if not exists gps_permission_granted boolean not null default false,
  add column if not exists missing_clock_out_flagged boolean not null default false,
  add column if not exists manual_entry boolean not null default false,
  add column if not exists notes text;

update public.attendance
set work_date = (clock_in_at at time zone 'Europe/Skopje')::date
where work_date is null and clock_in_at is not null;

alter table public.tasks
  add column if not exists progress integer not null default 0 check (progress between 0 and 100),
  add column if not exists approved_by uuid references public.profiles(id),
  add column if not exists approved_at timestamptz,
  add column if not exists rejection_reason text;

create table if not exists public.task_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  storage_path text not null,
  caption text,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.task_activity (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action text not null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.daily_reports
  add column if not exists completed_tasks jsonb not null default '[]'::jsonb,
  add column if not exists notes text,
  add column if not exists manager_comment text,
  add column if not exists reviewed_by uuid references public.profiles(id),
  add column if not exists reviewed_at timestamptz;

alter table public.payroll_periods
  add column if not exists locked_at timestamptz,
  add column if not exists notes text;

alter table public.payroll_records
  add column if not exists worked_days numeric(6,2) not null default 0 check (worked_days >= 0),
  add column if not exists worked_hours numeric(8,2) not null default 0 check (worked_hours >= 0),
  add column if not exists overtime_hours numeric(8,2) not null default 0 check (overtime_hours >= 0),
  add column if not exists base_amount numeric(14,2) not null default 0 check (base_amount >= 0),
  add column if not exists overtime_amount numeric(14,2) not null default 0 check (overtime_amount >= 0),
  add column if not exists bonuses_amount numeric(14,2) not null default 0 check (bonuses_amount >= 0),
  add column if not exists deductions_amount numeric(14,2) not null default 0 check (deductions_amount >= 0),
  add column if not exists advances_amount numeric(14,2) not null default 0 check (advances_amount >= 0),
  add column if not exists daily_rate_snapshot numeric(14,2);

create table if not exists public.payroll_adjustments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  payroll_record_id uuid not null references public.payroll_records(id) on delete restrict,
  employee_id uuid not null references public.employees(id) on delete restrict,
  amount numeric(14,2) not null,
  reason text not null,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

alter table public.salary_payments
  add column if not exists receipt_storage_path text;

alter table public.salary_advances
  add column if not exists deducted_in_payroll_record_id uuid references public.payroll_records(id) on delete set null;

-- ============================================================
-- 2. INDEXES
-- ============================================================

create index if not exists idx_profiles_company on public.profiles(company_id);
create index if not exists idx_employees_company_status on public.employees(company_id, employment_status);
create index if not exists idx_employees_profile on public.employees(profile_id);
create index if not exists idx_employee_invitations_company on public.employee_invitations(company_id, employee_id);
create index if not exists idx_salary_rates_employee_dates on public.employee_salary_rates(employee_id, effective_from desc);
create index if not exists idx_projects_company_status on public.projects(company_id, status);
create index if not exists idx_project_members_employee on public.project_members(employee_id, project_id);
create index if not exists idx_sites_project on public.construction_sites(project_id);
create index if not exists idx_attendance_company_date on public.attendance(company_id, work_date desc);
create index if not exists idx_attendance_employee_time on public.attendance(employee_id, clock_in_at desc);
create index if not exists idx_attendance_project on public.attendance(project_id);
create index if not exists idx_breaks_attendance on public.breaks(attendance_id);
create unique index if not exists breaks_one_open_per_attendance on public.breaks(attendance_id) where ended_at is null;
create index if not exists idx_tasks_company_status on public.tasks(company_id, status);
create index if not exists idx_tasks_project on public.tasks(project_id);
create index if not exists idx_task_assignments_employee on public.task_assignments(employee_id, task_id);
create index if not exists idx_task_comments_task on public.task_comments(task_id);
create index if not exists idx_task_photos_task on public.task_photos(task_id);
create index if not exists idx_task_activity_task on public.task_activity(task_id, created_at desc);
create index if not exists idx_daily_reports_company_date on public.daily_reports(company_id, report_date desc);
create index if not exists idx_daily_reports_employee on public.daily_reports(employee_id, report_date desc);
create index if not exists idx_payroll_records_period on public.payroll_records(period_id);
create index if not exists idx_payroll_records_employee on public.payroll_records(employee_id);
create index if not exists idx_payroll_adjustments_record on public.payroll_adjustments(payroll_record_id);
create index if not exists idx_salary_payments_employee on public.salary_payments(employee_id, payment_date desc);
create index if not exists idx_salary_advances_employee on public.salary_advances(employee_id, status);
create index if not exists idx_notifications_recipient on public.notifications(recipient_id, read_at, created_at desc);
create index if not exists idx_audit_logs_company_created on public.audit_logs(company_id, created_at desc);

-- ============================================================
-- 3. SECURITY HELPER FUNCTIONS
-- ============================================================

create or replace function public.my_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid() and active = true
$$;

create or replace function public.my_role()
returns app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active = true
$$;

create or replace function public.my_employee_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select id from public.employees
  where profile_id = auth.uid()
    and company_id = public.my_company_id()
  limit 1
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.my_role() = 'OWNER'
$$;

create or replace function public.is_owner_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.my_role() in ('OWNER', 'ADMIN')
$$;

create or replace function public.is_company_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.my_role() in ('OWNER', 'ADMIN')
$$;

create or replace function public.is_worker_assigned_project(p_project_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.project_members pm
    where pm.project_id = p_project_id
      and pm.employee_id = public.my_employee_id()
      and pm.company_id = public.my_company_id()
  )
$$;

create or replace function public.is_worker_assigned_task(p_task_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.task_assignments ta
    where ta.task_id = p_task_id
      and ta.employee_id = public.my_employee_id()
      and ta.company_id = public.my_company_id()
  )
$$;

-- ============================================================
-- 4. INTEGRITY, SECURITY & AUDIT TRIGGERS
-- ============================================================

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'companies','company_settings','profiles','employees','projects',
    'attendance','tasks','daily_reports'
  ]
  loop
    execute format('drop trigger if exists trg_touch_%I on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_touch_%I before update on public.%I for each row execute function public.touch_updated_at()',
      tbl, tbl
    );
  end loop;
end $$;

-- Prevent users from escalating their own role/company, and prevent ADMIN from modifying OWNER
create or replace function public.guard_profile_changes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_role app_role;
begin
  -- Service role / postgres superuser bypasses when auth.uid() is null
  if auth.uid() is null then
    return new;
  end if;

  select role into v_caller_role from public.profiles where id = auth.uid();

  -- Nobody can change company_id
  if new.company_id <> old.company_id then
    raise exception 'Changing company_id is not allowed';
  end if;

  -- Users cannot change their own role or active status
  if old.id = auth.uid() then
    if new.role <> old.role or new.active <> old.active then
      raise exception 'Users cannot modify their own role or active status';
    end if;
    return new;
  end if;

  -- Only OWNER/ADMIN can update other profiles
  if v_caller_role not in ('OWNER', 'ADMIN') then
    raise exception 'Forbidden';
  end if;

  -- ADMIN cannot touch OWNER or promote anyone to OWNER
  if v_caller_role = 'ADMIN' and (old.role = 'OWNER' or new.role = 'OWNER') then
    raise exception 'Admins cannot modify Owner accounts or assign Owner role';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_profile_changes on public.profiles;
create trigger trg_guard_profile_changes
before update on public.profiles
for each row execute function public.guard_profile_changes();

-- Prevent overlapping attendance sessions & auto-populate Europe/Skopje work_date
create or replace function public.validate_attendance_session()
returns trigger
language plpgsql
as $$
declare
  v_new_start timestamptz;
  v_new_end timestamptz;
begin
  if new.clock_in_at is not null and new.work_date is null then
    new.work_date := (new.clock_in_at at time zone 'Europe/Skopje')::date;
  end if;

  if new.clock_in_at is not null and new.clock_out_at is not null and new.clock_out_at < new.clock_in_at then
    raise exception 'Clock out time cannot be earlier than clock in time';
  end if;

  if new.clock_in_at is not null then
    v_new_start := new.clock_in_at;
    v_new_end := coalesce(new.clock_out_at, 'infinity'::timestamptz);

    if exists (
      select 1
      from public.attendance a
      where a.employee_id = new.employee_id
        and a.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
        and a.clock_in_at is not null
        and a.clock_in_at < v_new_end
        and coalesce(a.clock_out_at, 'infinity'::timestamptz) > v_new_start
    ) then
      raise exception 'Attendance session overlaps with an existing session for this employee';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_validate_attendance_session on public.attendance;
create trigger trg_validate_attendance_session
before insert or update on public.attendance
for each row execute function public.validate_attendance_session();

-- Lock approved payroll periods & records against silent mutation
create or replace function public.guard_locked_payroll_period()
returns trigger
language plpgsql
as $$
begin
  if old.status = 'APPROVED' then
    raise exception 'Approved payroll periods are locked and cannot be modified';
  end if;
  return new;
end;
$$;

drop trigger if exists trg_guard_locked_payroll_period on public.payroll_periods;
create trigger trg_guard_locked_payroll_period
before update or delete on public.payroll_periods
for each row execute function public.guard_locked_payroll_period();

create or replace function public.guard_locked_payroll_record()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and old.status in ('APPROVED', 'PAID') then
    raise exception 'Approved payroll records cannot be deleted';
  end if;

  if tg_op = 'UPDATE' and old.status in ('APPROVED', 'PAID') then
    -- Only paid_amount and status transition APPROVED -> PAID are permitted (from payment recording)
    if new.gross_amount <> old.gross_amount
       or new.net_amount <> old.net_amount
       or new.worked_hours <> old.worked_hours
       or new.overtime_hours <> old.overtime_hours
       or new.base_amount <> old.base_amount
       or new.overtime_amount <> old.overtime_amount
       or new.bonuses_amount <> old.bonuses_amount
       or new.deductions_amount <> old.deductions_amount
       or new.advances_amount <> old.advances_amount
       or new.calculation_snapshot <> old.calculation_snapshot then
      raise exception 'Approved payroll record financial fields are immutable; create a payroll adjustment instead';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_locked_payroll_record on public.payroll_records;
create trigger trg_guard_locked_payroll_record
before update or delete on public.payroll_records
for each row execute function public.guard_locked_payroll_record();

-- Additional audit triggers
drop trigger if exists audit_projects on public.projects;
create trigger audit_projects after insert or update or delete on public.projects
for each row execute function public.write_audit_log();

drop trigger if exists audit_attendance_corrections on public.attendance_corrections;
create trigger audit_attendance_corrections after insert or update on public.attendance_corrections
for each row execute function public.write_audit_log();

drop trigger if exists audit_payroll_periods on public.payroll_periods;
create trigger audit_payroll_periods after insert or update on public.payroll_periods
for each row execute function public.write_audit_log();

drop trigger if exists audit_payroll_adjustments on public.payroll_adjustments;
create trigger audit_payroll_adjustments after insert on public.payroll_adjustments
for each row execute function public.write_audit_log();

drop trigger if exists audit_salary_advances on public.salary_advances;
create trigger audit_salary_advances after insert or update on public.salary_advances
for each row execute function public.write_audit_log();

drop trigger if exists audit_profiles on public.profiles;
create trigger audit_profiles after update on public.profiles
for each row execute function public.write_audit_log();

drop trigger if exists audit_company_settings on public.company_settings;
create trigger audit_company_settings after update on public.company_settings
for each row execute function public.write_audit_log();

-- ============================================================
-- 5. SERVER-SIDE RPC FUNCTIONS (ATTENDANCE & PAYROLL)
-- ============================================================

-- Worker Clock In (server-generated timestamp, prevents duplicate sessions)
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

  if exists (
    select 1 from public.attendance
    where employee_id = v_employee_id
      and status in ('CLOCKED_IN', 'ON_BREAK')
  ) then
    raise exception 'You already have an active attendance session';
  end if;

  if p_project_id is not null and not public.is_owner_or_admin() then
    if not exists (
      select 1 from public.project_members
      where project_id = p_project_id
        and employee_id = v_employee_id
        and company_id = v_company_id
    ) then
      raise exception 'You are not assigned to this project';
    end if;
  end if;

  if p_site_id is not null then
    if not exists (
      select 1 from public.construction_sites
      where id = p_site_id
        and company_id = v_company_id
        and (p_project_id is null or project_id = p_project_id)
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

-- Start Break
create or replace function public.start_break()
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_employee_id uuid;
  v_att public.attendance;
begin
  v_company_id := public.my_company_id();
  v_employee_id := public.my_employee_id();

  select * into v_att
  from public.attendance
  where employee_id = v_employee_id
    and company_id = v_company_id
    and status = 'CLOCKED_IN'
  for update;

  if not found then
    raise exception 'No active clocked-in session found';
  end if;

  insert into public.breaks (company_id, attendance_id, started_at)
  values (v_company_id, v_att.id, now());

  update public.attendance
  set status = 'ON_BREAK'
  where id = v_att.id
  returning * into v_att;

  return v_att;
end;
$$;

-- End Break
create or replace function public.end_break()
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_employee_id uuid;
  v_att public.attendance;
  v_total_break_minutes integer;
begin
  v_company_id := public.my_company_id();
  v_employee_id := public.my_employee_id();

  select * into v_att
  from public.attendance
  where employee_id = v_employee_id
    and company_id = v_company_id
    and status = 'ON_BREAK'
  for update;

  if not found then
    raise exception 'No active break found';
  end if;

  update public.breaks
  set ended_at = now()
  where attendance_id = v_att.id
    and ended_at is null;

  select coalesce(floor(sum(extract(epoch from (coalesce(ended_at, now()) - started_at)) / 60)), 0)::integer
  into v_total_break_minutes
  from public.breaks
  where attendance_id = v_att.id;

  update public.attendance
  set status = 'CLOCKED_IN',
      break_minutes = greatest(v_total_break_minutes, 0)
  where id = v_att.id
  returning * into v_att;

  return v_att;
end;
$$;

-- Worker Clock Out (server-generated timestamp, handles midnight crossing)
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

  -- Close any open break at clock-out time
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

-- Admin manual attendance entry & audited correction
create or replace function public.admin_upsert_attendance(
  p_attendance_id uuid default null,
  p_employee_id uuid default null,
  p_project_id uuid default null,
  p_site_id uuid default null,
  p_clock_in_at timestamptz default null,
  p_clock_out_at timestamptz default null,
  p_break_minutes integer default 0,
  p_approved boolean default true,
  p_reason text default null,
  p_notes text default null
)
returns public.attendance
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_existing public.attendance;
  v_result public.attendance;
  v_total_minutes integer;
  v_eligible_minutes integer;
  v_status attendance_status;
  v_work_date date;
begin
  if not public.is_owner_or_admin() then
    raise exception 'Only Owner or Admin can manage manual attendance';
  end if;

  v_company_id := public.my_company_id();
  if v_company_id is null then
    raise exception 'Company context not found';
  end if;

  if p_clock_in_at is null then
    raise exception 'Clock in timestamp is required';
  end if;

  if p_clock_out_at is not null and p_clock_out_at < p_clock_in_at then
    raise exception 'Clock out cannot be before clock in';
  end if;

  if p_break_minutes < 0 then
    raise exception 'Break minutes cannot be negative';
  end if;

  v_work_date := (p_clock_in_at at time zone 'Europe/Skopje')::date;

  if p_clock_out_at is not null then
    v_total_minutes := greatest(floor(extract(epoch from (p_clock_out_at - p_clock_in_at)) / 60)::integer, 0);
    v_eligible_minutes := greatest(v_total_minutes - coalesce(p_break_minutes, 0), 0);
    v_status := case when p_attendance_id is not null then 'CORRECTED'::attendance_status else 'CLOCKED_OUT'::attendance_status end;
  else
    v_eligible_minutes := 0;
    v_status := 'CLOCKED_IN'::attendance_status;
  end if;

  if p_attendance_id is not null then
    if nullif(trim(coalesce(p_reason, '')), '') is null then
      raise exception 'A correction reason is mandatory when editing attendance';
    end if;

    select * into v_existing
    from public.attendance
    where id = p_attendance_id
      and company_id = v_company_id
    for update;

    if not found then
      raise exception 'Attendance record not found';
    end if;

    update public.attendance
    set project_id = p_project_id,
        site_id = p_site_id,
        work_date = v_work_date,
        clock_in_at = p_clock_in_at,
        clock_out_at = p_clock_out_at,
        break_minutes = coalesce(p_break_minutes, 0),
        eligible_minutes = v_eligible_minutes,
        status = v_status,
        approved = coalesce(p_approved, v_existing.approved),
        approved_by = case when coalesce(p_approved, v_existing.approved) then auth.uid() else null end,
        approved_at = case when coalesce(p_approved, v_existing.approved) then now() else null end,
        missing_clock_out_flagged = false,
        notes = p_notes
    where id = v_existing.id
    returning * into v_result;

    insert into public.attendance_corrections (
      company_id,
      attendance_id,
      requested_by,
      reviewed_by,
      reason,
      before_values,
      after_values,
      approved_at
    )
    values (
      v_company_id,
      v_existing.id,
      auth.uid(),
      auth.uid(),
      trim(p_reason),
      to_jsonb(v_existing),
      to_jsonb(v_result),
      now()
    );

    return v_result;
  else
    if p_employee_id is null then
      raise exception 'Employee is required';
    end if;

    if not exists (
      select 1 from public.employees
      where id = p_employee_id and company_id = v_company_id
    ) then
      raise exception 'Employee does not belong to your company';
    end if;

    insert into public.attendance (
      company_id,
      employee_id,
      project_id,
      site_id,
      work_date,
      clock_in_at,
      clock_out_at,
      break_minutes,
      eligible_minutes,
      status,
      approved,
      approved_by,
      approved_at,
      manual_entry,
      notes
    )
    values (
      v_company_id,
      p_employee_id,
      p_project_id,
      p_site_id,
      v_work_date,
      p_clock_in_at,
      p_clock_out_at,
      coalesce(p_break_minutes, 0),
      v_eligible_minutes,
      v_status,
      coalesce(p_approved, true),
      case when coalesce(p_approved, true) then auth.uid() else null end,
      case when coalesce(p_approved, true) then now() else null end,
      true,
      p_notes
    )
    returning * into v_result;

    return v_result;
  end if;
end;
$$;

-- Transactional Payroll Generation for a Month Period (exact numeric math, historical rates, approved attendance only)
create or replace function public.generate_payroll_for_period(
  p_period_id uuid,
  p_employee_ids uuid[] default null
)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_period public.payroll_periods;
  v_settings public.company_settings;
  v_period_start date;
  v_period_end date;
  v_emp record;
  v_day record;
  v_rate record;
  v_std_hours numeric(8,2);
  v_ot_threshold numeric(8,2);
  v_ot_mult numeric(8,2);
  v_worked_days numeric(6,2);
  v_total_hours numeric(10,4);
  v_regular_hours numeric(10,4);
  v_overtime_hours numeric(10,4);
  v_day_hours numeric(10,4);
  v_day_regular numeric(10,4);
  v_day_overtime numeric(10,4);
  v_hourly_equiv numeric(14,6);
  v_base_amount numeric(14,2);
  v_overtime_amount numeric(14,2);
  v_bonuses numeric(14,2);
  v_deductions numeric(14,2);
  v_advances numeric(14,2);
  v_gross numeric(14,2);
  v_net numeric(14,2);
  v_last_daily_rate numeric(14,2);
  v_record_id uuid;
  v_existing_rec public.payroll_records;
  v_daily_breakdown jsonb;
  v_count integer := 0;
begin
  if not public.is_owner_or_admin() then
    raise exception 'Only Owner or Admin can generate payroll';
  end if;

  v_company_id := public.my_company_id();

  select * into v_period
  from public.payroll_periods
  where id = p_period_id
    and company_id = v_company_id
  for update;

  if not found then
    raise exception 'Payroll period not found';
  end if;

  if v_period.status = 'APPROVED' then
    raise exception 'Cannot recalculate an approved payroll period';
  end if;

  select * into v_settings
  from public.company_settings
  where company_id = v_company_id;

  v_std_hours := coalesce(v_settings.standard_hours_per_day, 8.00);
  v_ot_threshold := coalesce(v_settings.overtime_threshold_hours, 8.00);
  v_ot_mult := coalesce(v_settings.overtime_multiplier, 1.00);

  v_period_start := date_trunc('month', v_period.period_month)::date;
  v_period_end := (date_trunc('month', v_period.period_month) + interval '1 month - 1 day')::date;

  for v_emp in
    select e.id, e.first_name, e.last_name, e.employee_code
    from public.employees e
    where e.company_id = v_company_id
      and (p_employee_ids is null or e.id = any(p_employee_ids))
      and (e.employment_status = 'ACTIVE' or exists (
        select 1 from public.attendance a
        where a.employee_id = e.id
          and a.approved = true
          and a.work_date between v_period_start and v_period_end
      ))
  loop
    v_worked_days := 0;
    v_total_hours := 0;
    v_regular_hours := 0;
    v_overtime_hours := 0;
    v_base_amount := 0;
    v_overtime_amount := 0;
    v_last_daily_rate := null;
    v_daily_breakdown := '[]'::jsonb;

    for v_day in
      select
        a.work_date,
        sum(a.eligible_minutes) as total_minutes
      from public.attendance a
      where a.company_id = v_company_id
        and a.employee_id = v_emp.id
        and a.approved = true
        and a.status in ('CLOCKED_OUT', 'CORRECTED')
        and a.work_date between v_period_start and v_period_end
      group by a.work_date
      order by a.work_date
    loop
      v_day_hours := round((v_day.total_minutes::numeric / 60.0), 4);
      if v_day_hours <= 0 then
        continue;
      end if;

      v_worked_days := v_worked_days + 1;
      v_total_hours := v_total_hours + v_day_hours;

      if v_day_hours > v_ot_threshold then
        v_day_regular := v_ot_threshold;
        v_day_overtime := v_day_hours - v_ot_threshold;
      else
        v_day_regular := v_day_hours;
        v_day_overtime := 0;
      end if;

      v_regular_hours := v_regular_hours + v_day_regular;
      v_overtime_hours := v_overtime_hours + v_day_overtime;

      -- Find salary rate effective on that exact work date
      select * into v_rate
      from public.employee_salary_rates r
      where r.company_id = v_company_id
        and r.employee_id = v_emp.id
        and r.effective_from <= v_day.work_date
        and (r.effective_to is null or r.effective_to >= v_day.work_date)
      order by r.effective_from desc
      limit 1;

      if found then
        if v_rate.method = 'HOURLY' then
          v_hourly_equiv := coalesce(v_rate.hourly_rate, 0);
          v_last_daily_rate := round(v_hourly_equiv * v_std_hours, 2);
        elsif v_rate.method = 'MONTHLY' then
          v_hourly_equiv := coalesce(v_rate.monthly_rate, 0) / (v_std_hours * 22.0);
          v_last_daily_rate := round(coalesce(v_rate.monthly_rate, 0) / 22.0, 2);
        else
          v_hourly_equiv := coalesce(v_rate.daily_rate, 0) / v_std_hours;
          v_last_daily_rate := coalesce(v_rate.daily_rate, 0);
        end if;

        v_base_amount := v_base_amount + round(v_hourly_equiv * v_day_regular, 2);
        v_overtime_amount := v_overtime_amount + round(v_hourly_equiv * coalesce(v_rate.overtime_multiplier, v_ot_mult) * v_day_overtime, 2);

        v_daily_breakdown := v_daily_breakdown || jsonb_build_array(
          jsonb_build_object(
            'date', v_day.work_date,
            'hours', round(v_day_hours, 2),
            'regular_hours', round(v_day_regular, 2),
            'overtime_hours', round(v_day_overtime, 2),
            'daily_rate', v_last_daily_rate,
            'hourly_equivalent', round(v_hourly_equiv, 2),
            'overtime_multiplier', coalesce(v_rate.overtime_multiplier, v_ot_mult),
            'base_earned', round(v_hourly_equiv * v_day_regular, 2),
            'overtime_earned', round(v_hourly_equiv * coalesce(v_rate.overtime_multiplier, v_ot_mult) * v_day_overtime, 2)
          )
        );
      else
        v_daily_breakdown := v_daily_breakdown || jsonb_build_array(
          jsonb_build_object(
            'date', v_day.work_date,
            'hours', round(v_day_hours, 2),
            'regular_hours', round(v_day_regular, 2),
            'overtime_hours', round(v_day_overtime, 2),
            'daily_rate', 0,
            'hourly_equivalent', 0,
            'warning', 'No effective salary rate found for date'
          )
        );
      end if;
    end loop;

    -- Fallback snapshot rate if employee had no worked days yet
    if v_last_daily_rate is null then
      select daily_rate into v_last_daily_rate
      from public.employee_salary_rates
      where company_id = v_company_id
        and employee_id = v_emp.id
        and effective_from <= v_period_end
      order by effective_from desc
      limit 1;
    end if;

    -- Preserve existing draft bonuses/deductions if recalculating draft
    select * into v_existing_rec
    from public.payroll_records
    where period_id = v_period.id
      and employee_id = v_emp.id;

    if found then
      if v_existing_rec.status in ('APPROVED', 'PAID') then
        continue;
      end if;

      select
        coalesce(sum(case when item_type = 'BONUS' then amount else 0 end), 0),
        coalesce(sum(case when item_type = 'DEDUCTION' then amount else 0 end), 0)
      into v_bonuses, v_deductions
      from public.payroll_items
      where payroll_record_id = v_existing_rec.id;

      v_record_id := v_existing_rec.id;
    else
      v_bonuses := 0;
      v_deductions := 0;
      v_record_id := null;
    end if;

    -- Approved undeducted advances (or already linked to this draft record)
    select coalesce(sum(amount), 0)
    into v_advances
    from public.salary_advances
    where company_id = v_company_id
      and employee_id = v_emp.id
      and status = 'APPROVED'
      and (deducted_in_payroll_record_id is null or deducted_in_payroll_record_id = v_record_id);

    v_gross := round(v_base_amount + v_overtime_amount + v_bonuses, 2);
    v_net := greatest(round(v_gross - v_deductions - v_advances, 2), 0);

    if v_record_id is null then
      insert into public.payroll_records (
        company_id,
        period_id,
        employee_id,
        worked_days,
        worked_hours,
        overtime_hours,
        base_amount,
        overtime_amount,
        bonuses_amount,
        deductions_amount,
        advances_amount,
        daily_rate_snapshot,
        gross_amount,
        net_amount,
        calculation_snapshot,
        status
      )
      values (
        v_company_id,
        v_period.id,
        v_emp.id,
        v_worked_days,
        round(v_total_hours, 2),
        round(v_overtime_hours, 2),
        v_base_amount,
        v_overtime_amount,
        v_bonuses,
        v_deductions,
        v_advances,
        v_last_daily_rate,
        v_gross,
        v_net,
        jsonb_build_object(
          'standard_hours_per_day', v_std_hours,
          'overtime_threshold_hours', v_ot_threshold,
          'default_overtime_multiplier', v_ot_mult,
          'days', v_daily_breakdown
        ),
        'DRAFT'
      )
      returning id into v_record_id;
    else
      update public.payroll_records
      set worked_days = v_worked_days,
          worked_hours = round(v_total_hours, 2),
          overtime_hours = round(v_overtime_hours, 2),
          base_amount = v_base_amount,
          overtime_amount = v_overtime_amount,
          bonuses_amount = v_bonuses,
          deductions_amount = v_deductions,
          advances_amount = v_advances,
          daily_rate_snapshot = v_last_daily_rate,
          gross_amount = v_gross,
          net_amount = v_net,
          calculation_snapshot = jsonb_build_object(
            'standard_hours_per_day', v_std_hours,
            'overtime_threshold_hours', v_ot_threshold,
            'default_overtime_multiplier', v_ot_mult,
            'days', v_daily_breakdown
          )
      where id = v_record_id;
    end if;

    -- Link approved advances to this payroll record
    update public.salary_advances
    set deducted_in_payroll_record_id = v_record_id
    where company_id = v_company_id
      and employee_id = v_emp.id
      and status = 'APPROVED'
      and deducted_in_payroll_record_id is null;

    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$$;

-- Approve & lock a payroll period
create or replace function public.approve_payroll_period(p_period_id uuid)
returns public.payroll_periods
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_period public.payroll_periods;
begin
  if not public.is_owner_or_admin() then
    raise exception 'Only Owner or Admin can approve payroll';
  end if;

  v_company_id := public.my_company_id();

  select * into v_period
  from public.payroll_periods
  where id = p_period_id
    and company_id = v_company_id
  for update;

  if not found then
    raise exception 'Payroll period not found';
  end if;

  if v_period.status = 'APPROVED' then
    raise exception 'Payroll period is already approved';
  end if;

  update public.payroll_records
  set status = 'APPROVED'
  where period_id = v_period.id
    and company_id = v_company_id
    and status = 'DRAFT';

  update public.payroll_periods
  set status = 'APPROVED',
      approved_at = now(),
      approved_by = auth.uid(),
      locked_at = now()
  where id = v_period.id
  returning * into v_period;

  return v_period;
end;
$$;

-- Record Salary Payment (transactional, idempotent, blocks overpayment)
create or replace function public.record_salary_payment(
  p_payroll_record_id uuid,
  p_amount numeric,
  p_payment_method text,
  p_payment_date date,
  p_reference text default null,
  p_notes text default null,
  p_idempotency_key text default null
)
returns public.salary_payments
language plpgsql
security definer
set search_path = public
as $$
declare
  v_company_id uuid;
  v_rec public.payroll_records;
  v_existing_payment public.salary_payments;
  v_adjustments_sum numeric(14,2);
  v_payable numeric(14,2);
  v_new_paid numeric(14,2);
  v_payment public.salary_payments;
begin
  if not public.is_owner_or_admin() then
    raise exception 'Only Owner or Admin can record salary payments';
  end if;

  v_company_id := public.my_company_id();

  if p_amount is null or p_amount <= 0 then
    raise exception 'Payment amount must be greater than zero';
  end if;

  if p_idempotency_key is not null then
    select * into v_existing_payment
    from public.salary_payments
    where company_id = v_company_id
      and external_payment_key = p_idempotency_key;

    if found then
      return v_existing_payment;
    end if;
  end if;

  select * into v_rec
  from public.payroll_records
  where id = p_payroll_record_id
    and company_id = v_company_id
  for update;

  if not found then
    raise exception 'Payroll record not found';
  end if;

  if v_rec.status not in ('APPROVED', 'PAID') then
    raise exception 'Payroll must be approved before recording payments';
  end if;

  select coalesce(sum(amount), 0)
  into v_adjustments_sum
  from public.payroll_adjustments
  where payroll_record_id = v_rec.id;

  v_payable := greatest(v_rec.net_amount + v_adjustments_sum, 0);
  v_new_paid := round(v_rec.paid_amount + p_amount, 2);

  if v_new_paid > v_payable then
    raise exception 'Payment exceeds remaining balance (% MKD remaining)', (v_payable - v_rec.paid_amount);
  end if;

  insert into public.salary_payments (
    company_id,
    employee_id,
    payroll_record_id,
    amount,
    payment_method,
    payment_date,
    reference,
    notes,
    external_payment_key,
    recorded_by
  )
  values (
    v_company_id,
    v_rec.employee_id,
    v_rec.id,
    round(p_amount, 2),
    p_payment_method,
    coalesce(p_payment_date, current_date),
    nullif(trim(coalesce(p_reference, '')), ''),
    nullif(trim(coalesce(p_notes, '')), ''),
    p_idempotency_key,
    auth.uid()
  )
  returning * into v_payment;

  update public.payroll_records
  set paid_amount = v_new_paid,
      status = case when v_new_paid >= v_payable then 'PAID' else status end
  where id = v_rec.id;

  return v_payment;
end;
$$;

grant execute on function public.clock_in(uuid, uuid, numeric, numeric, numeric, boolean) to authenticated;
grant execute on function public.start_break() to authenticated;
grant execute on function public.end_break() to authenticated;
grant execute on function public.clock_out(numeric, numeric, numeric) to authenticated;
grant execute on function public.admin_upsert_attendance(uuid, uuid, uuid, uuid, timestamptz, timestamptz, integer, boolean, text, text) to authenticated;
grant execute on function public.generate_payroll_for_period(uuid, uuid[]) to authenticated;
grant execute on function public.approve_payroll_period(uuid) to authenticated;
grant execute on function public.record_salary_payment(uuid, numeric, text, date, text, text, text) to authenticated;

-- ============================================================
-- 6. HARDENED ROW LEVEL SECURITY POLICIES
-- ============================================================

alter table public.task_photos enable row level security;
alter table public.task_activity enable row level security;
alter table public.payroll_adjustments enable row level security;

-- Drop overly broad policies from migration 1
do $$
declare
  pol record;
begin
  for pol in
    select schemaname, tablename, policyname
    from pg_policies
    where schemaname = 'public'
  loop
    execute format('drop policy if exists %I on %I.%I', pol.policyname, pol.schemaname, pol.tablename);
  end loop;
end $$;

-- companies
create policy "companies_select_member" on public.companies
  for select using (id = public.my_company_id());
create policy "companies_update_owner" on public.companies
  for update using (id = public.my_company_id() and public.is_owner())
  with check (id = public.my_company_id() and public.is_owner());

-- company_settings
create policy "company_settings_select_member" on public.company_settings
  for select using (company_id = public.my_company_id());
create policy "company_settings_manage_owner" on public.company_settings
  for all using (company_id = public.my_company_id() and public.is_owner())
  with check (company_id = public.my_company_id() and public.is_owner());

-- profiles
create policy "profiles_select_self_or_manager" on public.profiles
  for select using (
    id = auth.uid()
    or (company_id = public.my_company_id() and public.is_owner_or_admin())
  );
create policy "profiles_update_self_limited" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and company_id = public.my_company_id());
create policy "profiles_update_manager" on public.profiles
  for update using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- employees
create policy "employees_select_own_or_manager" on public.employees
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or profile_id = auth.uid())
  );
create policy "employees_manage_owner_admin" on public.employees
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- employee_invitations (OWNER/ADMIN only)
create policy "invitations_owner_admin_only" on public.employee_invitations
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- projects
create policy "projects_select_manager_or_assigned" on public.projects
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_project(id))
  );
create policy "projects_manage_owner_admin" on public.projects
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- project_members
create policy "project_members_select_manager_or_own" on public.project_members
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "project_members_manage_owner_admin" on public.project_members
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- construction_sites
create policy "sites_select_manager_or_assigned_project" on public.construction_sites
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_project(project_id))
  );
create policy "sites_manage_owner_admin" on public.construction_sites
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- attendance
create policy "attendance_select_manager_or_own" on public.attendance
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "attendance_manage_owner_admin" on public.attendance
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- breaks
create policy "breaks_select_manager_or_own" on public.breaks
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or attendance_id in (
        select id from public.attendance where employee_id = public.my_employee_id()
      )
    )
  );
create policy "breaks_manage_owner_admin" on public.breaks
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- attendance_corrections
create policy "attendance_corrections_select_manager_or_own" on public.attendance_corrections
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or attendance_id in (
        select id from public.attendance where employee_id = public.my_employee_id()
      )
    )
  );
create policy "attendance_corrections_manage_owner_admin" on public.attendance_corrections
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- tasks
create policy "tasks_select_manager_or_assigned" on public.tasks
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(id))
  );
create policy "tasks_manage_owner_admin" on public.tasks
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());
create policy "tasks_worker_update_progress_status" on public.tasks
  for update using (
    company_id = public.my_company_id()
    and public.is_worker_assigned_task(id)
    and status in ('NEW', 'ACCEPTED', 'IN_PROGRESS', 'WAITING', 'REJECTED')
  )
  with check (
    company_id = public.my_company_id()
    and public.is_worker_assigned_task(id)
    and status in ('ACCEPTED', 'IN_PROGRESS', 'WAITING', 'COMPLETED')
  );

-- task_assignments
create policy "task_assignments_select_manager_or_own" on public.task_assignments
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "task_assignments_manage_owner_admin" on public.task_assignments
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- task_comments
create policy "task_comments_select_authorized" on public.task_comments
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );
create policy "task_comments_insert_authorized" on public.task_comments
  for insert with check (
    company_id = public.my_company_id()
    and author_id = auth.uid()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );

-- task_photos
create policy "task_photos_select_authorized" on public.task_photos
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );
create policy "task_photos_insert_authorized" on public.task_photos
  for insert with check (
    company_id = public.my_company_id()
    and uploaded_by = auth.uid()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );
create policy "task_photos_delete_manager" on public.task_photos
  for delete using (company_id = public.my_company_id() and public.is_owner_or_admin());

-- task_activity
create policy "task_activity_select_authorized" on public.task_activity
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );
create policy "task_activity_insert_authorized" on public.task_activity
  for insert with check (
    company_id = public.my_company_id()
    and actor_id = auth.uid()
    and (public.is_owner_or_admin() or public.is_worker_assigned_task(task_id))
  );

-- daily_reports
create policy "daily_reports_select_manager_or_own" on public.daily_reports
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "daily_reports_worker_insert_own" on public.daily_reports
  for insert with check (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and status = 'SUBMITTED'
  );
create policy "daily_reports_worker_update_unapproved" on public.daily_reports
  for update using (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and status <> 'APPROVED'
  )
  with check (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and status = 'SUBMITTED'
  );
create policy "daily_reports_manage_owner_admin" on public.daily_reports
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- report_photos
create policy "report_photos_select_manager_or_own" on public.report_photos
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or report_id in (
        select id from public.daily_reports where employee_id = public.my_employee_id()
      )
    )
  );
create policy "report_photos_insert_manager_or_own" on public.report_photos
  for insert with check (
    company_id = public.my_company_id()
    and uploaded_by = auth.uid()
    and (
      public.is_owner_or_admin()
      or report_id in (
        select id from public.daily_reports where employee_id = public.my_employee_id()
      )
    )
  );

-- employee_salary_rates (workers read own only, ZERO worker writes)
create policy "salary_rates_select_manager_or_own" on public.employee_salary_rates
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "salary_rates_manage_owner_admin" on public.employee_salary_rates
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- payroll_periods
create policy "payroll_periods_select_manager_or_participant" on public.payroll_periods
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or exists (
        select 1 from public.payroll_records pr
        where pr.period_id = payroll_periods.id
          and pr.employee_id = public.my_employee_id()
      )
    )
  );
create policy "payroll_periods_manage_owner_admin" on public.payroll_periods
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- payroll_records
create policy "payroll_records_select_manager_or_own" on public.payroll_records
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "payroll_records_manage_owner_admin" on public.payroll_records
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- payroll_items
create policy "payroll_items_select_manager_or_own" on public.payroll_items
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_owner_or_admin()
      or payroll_record_id in (
        select id from public.payroll_records where employee_id = public.my_employee_id()
      )
    )
  );
create policy "payroll_items_manage_owner_admin" on public.payroll_items
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- payroll_adjustments
create policy "payroll_adjustments_select_manager_or_own" on public.payroll_adjustments
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "payroll_adjustments_insert_owner_admin" on public.payroll_adjustments
  for insert with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- salary_payments
create policy "salary_payments_select_manager_or_own" on public.salary_payments
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "salary_payments_manage_owner_admin" on public.salary_payments
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- salary_advances (workers read own + insert PENDING request; cannot self-approve)
create policy "salary_advances_select_manager_or_own" on public.salary_advances
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "salary_advances_worker_request" on public.salary_advances
  for insert with check (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and status = 'PENDING'
    and reviewed_by is null
  );
create policy "salary_advances_manage_owner_admin" on public.salary_advances
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- salary_disputes
create policy "salary_disputes_select_manager_or_own" on public.salary_disputes
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );
create policy "salary_disputes_worker_insert" on public.salary_disputes
  for insert with check (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and status = 'OPEN'
  );
create policy "salary_disputes_manage_owner_admin" on public.salary_disputes
  for all using (company_id = public.my_company_id() and public.is_owner_or_admin())
  with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- notifications (own only)
create policy "notifications_select_own" on public.notifications
  for select using (company_id = public.my_company_id() and recipient_id = auth.uid());
create policy "notifications_update_own" on public.notifications
  for update using (company_id = public.my_company_id() and recipient_id = auth.uid())
  with check (company_id = public.my_company_id() and recipient_id = auth.uid());
create policy "notifications_insert_manager" on public.notifications
  for insert with check (company_id = public.my_company_id() and public.is_owner_or_admin());

-- audit_logs (read OWNER/ADMIN only; no direct client writes)
create policy "audit_logs_select_owner_admin" on public.audit_logs
  for select using (company_id = public.my_company_id() and public.is_owner_or_admin());

-- Remaining company tables locked down to OWNER/ADMIN (tenant-isolated)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'materials','suppliers','inventory_transactions','material_requests',
    'expenses','expense_attachments','equipment','maintenance_records',
    'conversations','conversation_members','messages','incidents'
  ]
  loop
    execute format(
      'create policy %I on public.%I for all using (company_id = public.my_company_id() and public.is_owner_or_admin()) with check (company_id = public.my_company_id() and public.is_owner_or_admin())',
      tbl || '_owner_admin', tbl
    );
  end loop;
end $$;

-- ============================================================
-- 7. STORAGE BUCKETS & TENANT-SCOPED POLICIES
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('avatars','avatars',false,5242880,array['image/jpeg','image/png','image/webp']),
  ('company-logos','company-logos',false,5242880,array['image/jpeg','image/png','image/webp','image/svg+xml']),
  ('task-photos','task-photos',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']),
  ('daily-report-photos','daily-report-photos',false,10485760,array['image/jpeg','image/png','image/webp']),
  ('payment-receipts','payment-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_company_read" on storage.objects;
drop policy if exists "storage_company_insert" on storage.objects;
drop policy if exists "storage_company_delete" on storage.objects;

-- Path convention: {company_id}/{entity_type_or_id}/{filename}
-- Managers can read/write within their company folder; workers can upload to task-photos and daily-report-photos inside their company/{user_id_or_task} folder
create policy "storage_company_read" on storage.objects
  for select to authenticated
  using (
    (storage.foldername(name))[1] = public.my_company_id()::text
    and (
      public.is_owner_or_admin()
      or bucket_id = 'company-logos'
      or (bucket_id = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text)
      or (bucket_id = 'daily-report-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
      or (bucket_id = 'task-photos' and exists (
        select 1 from public.task_photos tp
        where tp.storage_path = name
          and tp.company_id = public.my_company_id()
          and public.is_worker_assigned_task(tp.task_id)
      ))
    )
  );

create policy "storage_company_insert" on storage.objects
  for insert to authenticated
  with check (
    (storage.foldername(name))[1] = public.my_company_id()::text
    and (
      public.is_owner_or_admin()
      or (bucket_id = 'daily-report-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
      or (bucket_id = 'task-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
      or (bucket_id = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text)
    )
  );

create policy "storage_company_delete" on storage.objects
  for delete to authenticated
  using (
    (storage.foldername(name))[1] = public.my_company_id()::text
    and public.is_owner_or_admin()
  );
