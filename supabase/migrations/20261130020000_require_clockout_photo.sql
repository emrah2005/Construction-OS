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

  if not exists (
    select 1 from public.attendance_photos
    where attendance_id = v_att.id
      and company_id = v_company_id
  ) then
    raise exception 'Attach at least one work photo before clock out';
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
