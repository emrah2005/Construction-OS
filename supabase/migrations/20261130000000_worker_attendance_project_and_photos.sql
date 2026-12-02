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

  if not public.is_owner_or_admin() then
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

create table if not exists public.attendance_photos (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  attendance_id uuid not null references public.attendance(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  storage_path text not null,
  caption text,
  uploaded_by uuid references public.profiles(id),
  created_at timestamptz not null default now()
);

create index if not exists idx_attendance_photos_attendance on public.attendance_photos(attendance_id);
create index if not exists idx_attendance_photos_employee on public.attendance_photos(employee_id, created_at desc);

alter table public.attendance_photos enable row level security;

create policy "attendance_photos_select_manager_or_own" on public.attendance_photos
  for select using (
    company_id = public.my_company_id()
    and (public.is_owner_or_admin() or employee_id = public.my_employee_id())
  );

create policy "attendance_photos_insert_own" on public.attendance_photos
  for insert with check (
    company_id = public.my_company_id()
    and employee_id = public.my_employee_id()
    and uploaded_by = auth.uid()
    and exists (
      select 1 from public.attendance a
      where a.id = attendance_id
        and a.company_id = public.my_company_id()
        and a.employee_id = public.my_employee_id()
    )
  );

create policy "attendance_photos_delete_manager" on public.attendance_photos
  for delete using (company_id = public.my_company_id() and public.is_owner_or_admin());

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'attendance-photos',
  'attendance-photos',
  false,
  10485760,
  array['image/jpeg','image/png','image/webp']
)
on conflict (id) do update set
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "storage_company_read" on storage.objects;
drop policy if exists "storage_company_insert" on storage.objects;
drop policy if exists "storage_company_delete" on storage.objects;

create policy "storage_company_read" on storage.objects
  for select to authenticated
  using (
    (storage.foldername(name))[1] = public.my_company_id()::text
    and (
      public.is_owner_or_admin()
      or bucket_id = 'company-logos'
      or (bucket_id = 'avatars' and (storage.foldername(name))[2] = auth.uid()::text)
      or (bucket_id = 'daily-report-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
      or (bucket_id = 'attendance-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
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
      or (bucket_id = 'attendance-photos' and (storage.foldername(name))[2] = public.my_employee_id()::text)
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
