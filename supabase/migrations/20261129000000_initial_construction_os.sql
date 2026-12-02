create extension if not exists "pgcrypto";

do $$ begin
  create type app_role as enum ('OWNER','ADMIN','PROJECT_MANAGER','SITE_SUPERVISOR','WORKER');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type employment_status as enum ('ACTIVE','INACTIVE','SUSPENDED','TERMINATED');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type project_status as enum ('PLANNED','ACTIVE','ON_HOLD','COMPLETED','CANCELLED');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type attendance_status as enum ('CLOCKED_IN','ON_BREAK','CLOCKED_OUT','INCOMPLETE','CORRECTED');
exception when duplicate_object then null;
end $$;

do $$ begin
  create type task_status as enum ('NEW','ACCEPTED','IN_PROGRESS','WAITING','COMPLETED','APPROVED','REJECTED');
exception when duplicate_object then null;
end $$;

create table if not exists public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  slug text unique not null,
  currency text not null default 'MKD',
  timezone text not null default 'Europe/Skopje',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.company_settings (
  company_id uuid primary key references public.companies(id) on delete cascade,
  daily_report_required boolean not null default true,
  daily_report_photos_required integer not null default 0,
  standard_hours_per_day numeric(5,2) not null default 8,
  overtime_requires_approval boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  role app_role not null,
  first_name text,
  last_name text,
  phone text,
  avatar_url text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.employees (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  profile_id uuid references public.profiles(id),
  employee_code text not null,
  first_name text not null,
  last_name text not null,
  email text,
  phone text,
  job_position text,
  employment_type text not null default 'FULL_TIME',
  employment_status employment_status not null default 'ACTIVE',
  employment_start_date date,
  supervisor_id uuid references public.employees(id),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, employee_code)
);

create table if not exists public.employee_invitations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  email text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  code text not null,
  description text,
  client text,
  address text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  budget numeric(14,2),
  progress integer not null default 0 check (progress between 0 and 100),
  status project_status not null default 'PLANNED',
  start_date date,
  expected_end_date date,
  actual_completion_date date,
  manager_id uuid references public.employees(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, code)
);

create table if not exists public.project_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  role text not null default 'MEMBER',
  created_at timestamptz not null default now(),
  unique(project_id, employee_id)
);

create table if not exists public.construction_sites (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid not null references public.projects(id) on delete cascade,
  name text not null,
  address text,
  latitude numeric(9,6),
  longitude numeric(9,6),
  supervisor_id uuid references public.employees(id),
  instructions text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  project_id uuid references public.projects(id),
  site_id uuid references public.construction_sites(id),
  clock_in_at timestamptz,
  clock_out_at timestamptz,
  clock_in_lat numeric(9,6),
  clock_in_lng numeric(9,6),
  clock_out_lat numeric(9,6),
  clock_out_lng numeric(9,6),
  break_minutes integer not null default 0 check (break_minutes >= 0),
  eligible_minutes integer not null default 0 check (eligible_minutes >= 0),
  status attendance_status not null default 'CLOCKED_IN',
  correction_requested boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (clock_out_at is null or clock_in_at is null or clock_out_at >= clock_in_at)
);

create unique index if not exists attendance_one_active_per_employee
  on public.attendance(employee_id)
  where status in ('CLOCKED_IN','ON_BREAK');

create table if not exists public.breaks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  started_at timestamptz not null,
  ended_at timestamptz,
  check (ended_at is null or ended_at >= started_at)
);

create table if not exists public.attendance_corrections (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  requested_by uuid not null references public.profiles(id),
  reviewed_by uuid references public.profiles(id),
  reason text not null,
  before_values jsonb not null,
  after_values jsonb not null,
  approved_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id),
  site_id uuid references public.construction_sites(id),
  title text not null,
  description text,
  priority text not null default 'NORMAL' check (priority in ('LOW','NORMAL','HIGH','URGENT')),
  status task_status not null default 'NEW',
  deadline timestamptz,
  estimated_hours numeric(7,2),
  created_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.task_assignments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique(task_id, employee_id)
);

create table if not exists public.task_comments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  task_id uuid not null references public.tasks(id) on delete cascade,
  author_id uuid not null references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.daily_reports (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  project_id uuid references public.projects(id),
  site_id uuid references public.construction_sites(id),
  report_date date not null,
  work_description text,
  problems text,
  hours_worked numeric(5,2) not null default 0,
  status text not null default 'SUBMITTED',
  approved_by uuid references public.profiles(id),
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique(company_id, employee_id, report_date)
);

create table if not exists public.report_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  report_id uuid not null references public.daily_reports(id) on delete cascade,
  storage_path text not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.employee_salary_rates (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  method text not null check (method in ('DAILY','HOURLY','MONTHLY')),
  daily_rate numeric(14,2),
  hourly_rate numeric(14,2),
  monthly_rate numeric(14,2),
  overtime_multiplier numeric(5,2) not null default 1.5,
  effective_from date not null,
  effective_to date,
  created_at timestamptz not null default now(),
  check (effective_to is null or effective_to >= effective_from)
);

create table if not exists public.payroll_periods (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  period_month date not null,
  status text not null default 'DRAFT',
  approved_at timestamptz,
  approved_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(company_id, period_month)
);

create table if not exists public.payroll_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  period_id uuid not null references public.payroll_periods(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  gross_amount numeric(14,2) not null default 0,
  net_amount numeric(14,2) not null default 0,
  paid_amount numeric(14,2) not null default 0,
  calculation_snapshot jsonb not null default '{}'::jsonb,
  status text not null default 'DRAFT',
  created_at timestamptz not null default now(),
  unique(period_id, employee_id)
);

create table if not exists public.payroll_items (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  payroll_record_id uuid not null references public.payroll_records(id) on delete cascade,
  item_type text not null,
  description text,
  amount numeric(14,2) not null,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.salary_payments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  payroll_record_id uuid references public.payroll_records(id),
  amount numeric(14,2) not null check (amount > 0),
  payment_method text not null,
  payment_date date not null,
  reference text,
  notes text,
  external_payment_key text,
  recorded_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  unique(company_id, external_payment_key)
);

create table if not exists public.salary_advances (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  amount numeric(14,2) not null check (amount > 0),
  status text not null default 'PENDING',
  reason text,
  requested_at timestamptz not null default now(),
  reviewed_by uuid references public.profiles(id),
  reviewed_at timestamptz
);

create table if not exists public.salary_disputes (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  employee_id uuid not null references public.employees(id),
  payroll_record_id uuid references public.payroll_records(id),
  message text not null,
  status text not null default 'OPEN',
  created_at timestamptz not null default now()
);

create table if not exists public.materials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  sku text,
  category text,
  unit text not null,
  unit_cost numeric(14,2),
  stock_quantity numeric(14,3) not null default 0 check (stock_quantity >= 0),
  reorder_level numeric(14,3) not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id, sku)
);

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  address text,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.inventory_transactions (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  material_id uuid not null references public.materials(id),
  project_id uuid references public.projects(id),
  quantity numeric(14,3) not null,
  transaction_type text not null check (transaction_type in ('RECEIVE','ISSUE','ADJUST','RETURN','WASTE')),
  reference text,
  performed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.material_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id),
  requested_by uuid not null references public.profiles(id),
  material_id uuid not null references public.materials(id),
  quantity numeric(14,3) not null check (quantity > 0),
  status text not null default 'PENDING',
  reviewed_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.expenses (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id),
  submitted_by uuid not null references public.profiles(id),
  approved_by uuid references public.profiles(id),
  amount numeric(14,2) not null check (amount >= 0),
  currency text not null default 'MKD',
  category text not null,
  expense_date date not null,
  description text,
  status text not null default 'PENDING',
  created_at timestamptz not null default now()
);

create table if not exists public.expense_attachments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  expense_id uuid not null references public.expenses(id) on delete cascade,
  storage_path text not null,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create table if not exists public.equipment (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  equipment_code text not null,
  name text not null,
  category text,
  condition text not null default 'GOOD',
  assigned_project_id uuid references public.projects(id),
  assigned_employee_id uuid references public.employees(id),
  next_maintenance date,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique(company_id, equipment_code)
);

create table if not exists public.maintenance_records (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  equipment_id uuid not null references public.equipment(id) on delete cascade,
  performed_at date not null,
  cost numeric(14,2) not null default 0,
  description text,
  created_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  title text,
  project_id uuid references public.projects(id),
  created_at timestamptz not null default now()
);

create table if not exists public.conversation_members (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  profile_id uuid not null references public.profiles(id),
  joined_at timestamptz not null default now(),
  unique(conversation_id, profile_id)
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id),
  body text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id),
  type text not null,
  title text not null,
  body text,
  href text,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.incidents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  project_id uuid references public.projects(id),
  reported_by uuid not null references public.profiles(id),
  incident_type text not null,
  severity text not null default 'MEDIUM',
  description text not null,
  location text,
  status text not null default 'OPEN',
  resolution_notes text,
  created_at timestamptz not null default now()
);

create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  actor_id uuid references public.profiles(id),
  action text not null,
  entity_type text not null,
  entity_id uuid,
  before_values jsonb,
  after_values jsonb,
  created_at timestamptz not null default now()
);

create or replace function public.my_company_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select company_id from public.profiles where id = auth.uid()
$$;

create or replace function public.my_role()
returns app_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid()
$$;

create or replace function public.is_company_manager()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select my_role() in ('OWNER','ADMIN','PROJECT_MANAGER','SITE_SUPERVISOR')
$$;

alter table public.companies enable row level security;
alter table public.company_settings enable row level security;
alter table public.profiles enable row level security;
alter table public.employees enable row level security;
alter table public.employee_invitations enable row level security;
alter table public.projects enable row level security;
alter table public.project_members enable row level security;
alter table public.construction_sites enable row level security;
alter table public.attendance enable row level security;
alter table public.breaks enable row level security;
alter table public.attendance_corrections enable row level security;
alter table public.tasks enable row level security;
alter table public.task_assignments enable row level security;
alter table public.task_comments enable row level security;
alter table public.daily_reports enable row level security;
alter table public.report_photos enable row level security;
alter table public.employee_salary_rates enable row level security;
alter table public.payroll_periods enable row level security;
alter table public.payroll_records enable row level security;
alter table public.payroll_items enable row level security;
alter table public.salary_payments enable row level security;
alter table public.salary_advances enable row level security;
alter table public.salary_disputes enable row level security;
alter table public.materials enable row level security;
alter table public.suppliers enable row level security;
alter table public.inventory_transactions enable row level security;
alter table public.material_requests enable row level security;
alter table public.expenses enable row level security;
alter table public.expense_attachments enable row level security;
alter table public.equipment enable row level security;
alter table public.maintenance_records enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.notifications enable row level security;
alter table public.incidents enable row level security;
alter table public.audit_logs enable row level security;

create policy "company data isolation" on public.profiles
  for all using (id = auth.uid() or company_id = public.my_company_id())
  with check (company_id = public.my_company_id());

create policy "company records read" on public.employees
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or profile_id = auth.uid()
    )
  );

create policy "manager manages employees" on public.employees
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'company_settings','employee_invitations','projects','project_members','construction_sites',
    'attendance','breaks','attendance_corrections','tasks','task_assignments','task_comments',
    'daily_reports','report_photos','materials','suppliers',
    'inventory_transactions','material_requests','expenses','expense_attachments','equipment',
    'maintenance_records','conversations','conversation_members','messages','notifications',
    'incidents','audit_logs'
  ]
  loop
    execute format(
      'create policy "tenant isolation read" on public.%I for select using (company_id = public.my_company_id())',
      table_name
    );
    if table_name <> 'audit_logs' then
      execute format(
        'create policy "tenant isolation write" on public.%I for all using (company_id = public.my_company_id() and public.is_company_manager()) with check (company_id = public.my_company_id() and public.is_company_manager())',
        table_name
      );
    end if;
  end loop;
end $$;

create policy "own notifications" on public.notifications
  for select using (company_id = public.my_company_id() and recipient_id = auth.uid());

create policy "company read" on public.companies
  for select using (id = public.my_company_id());

create policy "managers read payroll periods" on public.payroll_periods
  for select using (company_id = public.my_company_id() and public.is_company_manager());
create policy "managers manage payroll periods" on public.payroll_periods
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

create policy "salary rates restricted" on public.employee_salary_rates
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (
        select id from public.employees
        where profile_id = auth.uid() and company_id = public.my_company_id()
      )
    )
  );
create policy "managers manage salary rates" on public.employee_salary_rates
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

create policy "payroll records restricted" on public.payroll_records
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  );
create policy "managers manage payroll records" on public.payroll_records
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

create policy "payroll items restricted" on public.payroll_items
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or payroll_record_id in (
        select pr.id from public.payroll_records pr
        join public.employees e on e.id = pr.employee_id
        where e.profile_id = auth.uid()
      )
    )
  );
create policy "managers manage payroll items" on public.payroll_items
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

create policy "salary payments restricted" on public.salary_payments
  for select using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  );
create policy "managers manage salary payments" on public.salary_payments
  for all using (company_id = public.my_company_id() and public.is_company_manager())
  with check (company_id = public.my_company_id() and public.is_company_manager());

create policy "own or managed advances" on public.salary_advances
  for all using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  )
  with check (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  );

create policy "own or managed salary disputes" on public.salary_disputes
  for all using (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  )
  with check (
    company_id = public.my_company_id()
    and (
      public.is_company_manager()
      or employee_id in (select id from public.employees where profile_id = auth.uid())
    )
  );

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('daily-report-photos','daily-report-photos',false,10485760,array['image/jpeg','image/png','image/webp']),
  ('expense-receipts','expense-receipts',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf']),
  ('employee-documents','employee-documents',false,20971520,array['image/jpeg','image/png','application/pdf']),
  ('message-attachments','message-attachments',false,10485760,array['image/jpeg','image/png','image/webp','application/pdf'])
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.write_audit_log()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, before_values)
    values (old.company_id, auth.uid(), 'DELETE', tg_table_name, old.id, to_jsonb(old));
    return old;
  elsif tg_op = 'UPDATE' then
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, before_values, after_values)
    values (new.company_id, auth.uid(), 'UPDATE', tg_table_name, new.id, to_jsonb(old), to_jsonb(new));
    return new;
  else
    insert into public.audit_logs(company_id, actor_id, action, entity_type, entity_id, after_values)
    values (new.company_id, auth.uid(), 'INSERT', tg_table_name, new.id, to_jsonb(new));
    return new;
  end if;
end $$;

drop trigger if exists audit_employees on public.employees;
create trigger audit_employees after insert or update or delete on public.employees
for each row execute function public.write_audit_log();

drop trigger if exists audit_salary_rates on public.employee_salary_rates;
create trigger audit_salary_rates after insert or update or delete on public.employee_salary_rates
for each row execute function public.write_audit_log();

drop trigger if exists audit_attendance on public.attendance;
create trigger audit_attendance after insert or update or delete on public.attendance
for each row execute function public.write_audit_log();

drop trigger if exists audit_payroll_records on public.payroll_records;
create trigger audit_payroll_records after insert or update or delete on public.payroll_records
for each row execute function public.write_audit_log();

drop trigger if exists audit_payments on public.salary_payments;
create trigger audit_payments after insert or update or delete on public.salary_payments
for each row execute function public.write_audit_log();
