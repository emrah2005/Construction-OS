-- Loosen the absolute accuracy cap. Devices indoors commonly report 400-600m
-- accuracy while still returning coordinates at the actual site. The
-- distance-minus-accuracy check already prevents far-away clock-ins, so the
-- standalone cap only needs to reject truly unusable fixes.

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

  if p_accuracy is not null and p_accuracy > greatest(coalesce(v_radius, 200) * 4, 500) then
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

  -- Reject only when the closest possible real position is still outside the fence.
  if v_distance - coalesce(p_accuracy, 0) > coalesce(v_radius, 200) then
    raise exception 'You are outside the allowed work location';
  end if;
end;
$$;
