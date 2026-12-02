-- =============================================================================
-- DEVELOPMENT / TEST SEED ONLY — NEVER RUN IN PRODUCTION
-- Creates:
--   Company 1 ("Градба Скопје ДООЕЛ"):
--     - Owner:    owner@gradba.mk    / Password123!
--     - Admin:    admin@gradba.mk    / Password123!
--     - Worker A: marko@gradba.mk    / Password123!
--     - Worker B: petar@gradba.mk    / Password123!
--     - Employee without login account: Стојан Илиевски
--   Company 2 ("Друга Компанија ДОО") for tenant-isolation RLS testing:
--     - Owner 2:  owner@druga.mk     / Password123!
--     - Worker C: worker@druga.mk    / Password123!
-- =============================================================================

do $$
declare
  c1_id uuid := '11111111-1111-4111-8111-111111111111';
  c2_id uuid := '22222222-2222-4222-8222-222222222222';

  u_owner1 uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1';
  u_admin1 uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2';
  u_worker_a uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3';
  u_worker_b uuid := 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa4';
  u_owner2 uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1';
  u_worker_c uuid := 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2';

  e_owner1 uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1';
  e_admin1 uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2';
  e_worker_a uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee3';
  e_worker_b uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee4';
  e_no_login uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee5';
  e_worker_c uuid := 'eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee6';

  p1_id uuid := '33333333-3333-4333-8333-333333333331';
  p2_id uuid := '33333333-3333-4333-8333-333333333332';
  s1_id uuid := '44444444-4444-4444-8444-444444444441';
  s2_id uuid := '44444444-4444-4444-8444-444444444442';
  t1_id uuid := '55555555-5555-4555-8555-555555555551';
  t2_id uuid := '55555555-5555-4555-8555-555555555552';

  pw_hash text := crypt('Password123!', gen_salt('bf'));
begin
  -- Auth users
  insert into auth.users (
    id, instance_id, aud, role, email, encrypted_password,
    email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at
  ) values
    (u_owner1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@gradba.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Александар","last_name":"Петровски"}', now(), now()),
    (u_admin1, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'admin@gradba.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Елена","last_name":"Стојанова"}', now(), now()),
    (u_worker_a, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'marko@gradba.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Марко","last_name":"Николовски"}', now(), now()),
    (u_worker_b, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'petar@gradba.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Петар","last_name":"Трајковски"}', now(), now()),
    (u_owner2, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'owner@druga.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Игор","last_name":"Јованов"}', now(), now()),
    (u_worker_c, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'worker@druga.mk', pw_hash, now(), '{"provider":"email","providers":["email"]}', '{"first_name":"Дејан","last_name":"Митев"}', now(), now())
  on conflict (id) do nothing;

  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values
    (u_owner1, u_owner1, jsonb_build_object('sub', u_owner1::text, 'email', 'owner@gradba.mk'), 'email', u_owner1::text, now(), now(), now()),
    (u_admin1, u_admin1, jsonb_build_object('sub', u_admin1::text, 'email', 'admin@gradba.mk'), 'email', u_admin1::text, now(), now(), now()),
    (u_worker_a, u_worker_a, jsonb_build_object('sub', u_worker_a::text, 'email', 'marko@gradba.mk'), 'email', u_worker_a::text, now(), now(), now()),
    (u_worker_b, u_worker_b, jsonb_build_object('sub', u_worker_b::text, 'email', 'petar@gradba.mk'), 'email', u_worker_b::text, now(), now(), now()),
    (u_owner2, u_owner2, jsonb_build_object('sub', u_owner2::text, 'email', 'owner@druga.mk'), 'email', u_owner2::text, now(), now(), now()),
    (u_worker_c, u_worker_c, jsonb_build_object('sub', u_worker_c::text, 'email', 'worker@druga.mk'), 'email', u_worker_c::text, now(), now(), now())
  on conflict (id) do nothing;

  -- Companies & Settings
  insert into public.companies (id, name, slug, currency, timezone) values
    (c1_id, 'Градба Скопје ДООЕЛ', 'gradba-skopje', 'MKD', 'Europe/Skopje'),
    (c2_id, 'Друга Компанија ДОО', 'druga-kompanija', 'MKD', 'Europe/Skopje')
  on conflict (id) do nothing;

  insert into public.company_settings (company_id, standard_hours_per_day, overtime_multiplier, overtime_threshold_hours, default_language) values
    (c1_id, 8.00, 1.00, 8.00, 'mk'),
    (c2_id, 8.00, 1.00, 8.00, 'mk')
  on conflict (company_id) do nothing;

  -- Profiles
  insert into public.profiles (id, company_id, role, first_name, last_name, phone, active) values
    (u_owner1, c1_id, 'OWNER', 'Александар', 'Петровски', '+389 70 100 001', true),
    (u_admin1, c1_id, 'ADMIN', 'Елена', 'Стојанова', '+389 70 100 002', true),
    (u_worker_a, c1_id, 'WORKER', 'Марко', 'Николовски', '+389 70 100 003', true),
    (u_worker_b, c1_id, 'WORKER', 'Петар', 'Трајковски', '+389 70 100 004', true),
    (u_owner2, c2_id, 'OWNER', 'Игор', 'Јованов', '+389 70 200 001', true),
    (u_worker_c, c2_id, 'WORKER', 'Дејан', 'Митев', '+389 70 200 002', true)
  on conflict (id) do nothing;

  -- Employees (including one without login account)
  insert into public.employees (id, company_id, profile_id, employee_code, first_name, last_name, email, phone, address, job_position, employment_type, employment_status, employment_start_date) values
    (e_owner1, c1_id, u_owner1, 'EMP-001', 'Александар', 'Петровски', 'owner@gradba.mk', '+389 70 100 001', 'Бул. Партизански Одреди 12, Скопје', 'Директор', 'FULL_TIME', 'ACTIVE', '2024-01-01'),
    (e_admin1, c1_id, u_admin1, 'EMP-002', 'Елена', 'Стојанова', 'admin@gradba.mk', '+389 70 100 002', 'Ул. Орце Николов 44, Скопје', 'Администратор', 'FULL_TIME', 'ACTIVE', '2024-02-01'),
    (e_worker_a, c1_id, u_worker_a, 'EMP-003', 'Марко', 'Николовски', 'marko@gradba.mk', '+389 70 100 003', 'Ул. Илинденска 88, Скопје', 'Ѕидар', 'FULL_TIME', 'ACTIVE', '2025-03-01'),
    (e_worker_b, c1_id, u_worker_b, 'EMP-004', 'Петар', 'Трајковски', 'petar@gradba.mk', '+389 70 100 004', 'Ул. Водњанска 19, Скопје', 'Армирач', 'FULL_TIME', 'ACTIVE', '2025-04-01'),
    (e_no_login, c1_id, null, 'EMP-005', 'Стојан', 'Илиевски', null, '+389 70 100 005', 'Ул. Првомајска 7, Скопје', 'Помошен работник', 'FULL_TIME', 'ACTIVE', '2025-05-01'),
    (e_worker_c, c2_id, u_worker_c, 'DRG-001', 'Дејан', 'Митев', 'worker@druga.mk', '+389 70 200 002', 'Битола', 'Електричар', 'FULL_TIME', 'ACTIVE', '2025-01-15')
  on conflict (id) do nothing;

  -- Salary rates
  insert into public.employee_salary_rates (company_id, employee_id, method, daily_rate, overtime_multiplier, effective_from) values
    (c1_id, e_worker_a, 'DAILY', 2000, 1.00, '2025-03-01'),
    (c1_id, e_worker_b, 'DAILY', 2400, 1.00, '2025-04-01'),
    (c1_id, e_no_login, 'DAILY', 1800, 1.00, '2025-05-01'),
    (c2_id, e_worker_c, 'DAILY', 2200, 1.00, '2025-01-15')
  on conflict do nothing;

  -- Projects & Sites
  insert into public.projects (id, company_id, name, code, description, client, address, budget, progress, status, start_date, expected_end_date) values
    (p1_id, c1_id, 'Станбен комплекс Карпош 4', 'PRJ-001', 'Изградба на 6-катна станбена зграда со подземен паркинг', 'Инвест Груп Скопје', 'Бул. Партизански Одреди, Карпош 4', 45000000, 42, 'ACTIVE', '2026-03-01', '2027-06-30'),
    (p2_id, c1_id, 'Деловен објект Аеродром', 'PRJ-002', 'Реконструкција и фасадна изолација на деловна зграда', 'Аеро Бизнис ДОО', 'Бул. Јане Сандански 55, Скопје', 18500000, 18, 'ACTIVE', '2026-06-15', '2027-02-28')
  on conflict (id) do nothing;

  insert into public.construction_sites (id, company_id, project_id, name, address, latitude, longitude, active) values
    (s1_id, c1_id, p1_id, 'Ламела А — Карпош 4', 'Карпош 4, Скопје', 42.004120, 21.389510, true),
    (s2_id, c1_id, p2_id, 'Главен објект — Аеродром', 'Аеродром, Скопје', 41.986210, 21.464820, true)
  on conflict (id) do nothing;

  -- Project assignments
  insert into public.project_members (company_id, project_id, employee_id, role) values
    (c1_id, p1_id, e_worker_a, 'MEMBER'),
    (c1_id, p1_id, e_no_login, 'MEMBER'),
    (c1_id, p2_id, e_worker_b, 'MEMBER')
  on conflict (project_id, employee_id) do nothing;

  -- Tasks
  insert into public.tasks (id, company_id, project_id, site_id, title, description, priority, status, progress, deadline, created_by) values
    (t1_id, c1_id, p1_id, s1_id, 'Ѕидање на преградни ѕидови — кат 3', 'Завршување на сите внатрешни преградни ѕидови со гитер блок', 'HIGH', 'IN_PROGRESS', 60, now() + interval '4 days', u_admin1),
    (t2_id, c1_id, p2_id, s2_id, 'Монтажа на арматурна мрежа', 'Поставување и врзување на арматура за плоча на втор кат', 'NORMAL', 'NEW', 0, now() + interval '6 days', u_admin1)
  on conflict (id) do nothing;

  insert into public.task_assignments (company_id, task_id, employee_id) values
    (c1_id, t1_id, e_worker_a),
    (c1_id, t2_id, e_worker_b)
  on conflict (task_id, employee_id) do nothing;

  -- Approved attendance for current month (sample 3 days for Worker A & Worker B)
  insert into public.attendance (company_id, employee_id, project_id, site_id, work_date, clock_in_at, clock_out_at, break_minutes, eligible_minutes, status, approved, approved_by, approved_at)
  values
    (c1_id, e_worker_a, p1_id, s1_id, (current_date - 3), ((current_date - 3)::timestamp + time '07:00') at time zone 'Europe/Skopje', ((current_date - 3)::timestamp + time '15:30') at time zone 'Europe/Skopje', 30, 480, 'CLOCKED_OUT', true, u_admin1, now()),
    (c1_id, e_worker_a, p1_id, s1_id, (current_date - 2), ((current_date - 2)::timestamp + time '07:00') at time zone 'Europe/Skopje', ((current_date - 2)::timestamp + time '17:30') at time zone 'Europe/Skopje', 30, 600, 'CLOCKED_OUT', true, u_admin1, now()),
    (c1_id, e_worker_b, p2_id, s2_id, (current_date - 2), ((current_date - 2)::timestamp + time '07:00') at time zone 'Europe/Skopje', ((current_date - 2)::timestamp + time '15:30') at time zone 'Europe/Skopje', 30, 480, 'CLOCKED_OUT', true, u_admin1, now()),
    (c1_id, e_no_login, p1_id, s1_id, (current_date - 2), ((current_date - 2)::timestamp + time '07:00') at time zone 'Europe/Skopje', ((current_date - 2)::timestamp + time '13:30') at time zone 'Europe/Skopje', 30, 360, 'CLOCKED_OUT', true, u_admin1, now())
  on conflict do nothing;
end $$;
