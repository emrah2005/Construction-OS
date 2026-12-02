# Construction OS — Antigravity prompts, step by step

## Setup (do this yourself first)

1. Put **`AGENTS.md`** in the root of your project. Antigravity loads it automatically on every task.
2. Create a `docs/` folder and save your original big prompt there as **`docs/SPEC.md`**.
3. Install **Docker Desktop**. The agent will install the Supabase CLI and run the database on your computer.
4. Open the project folder in Antigravity → open the Agent panel → choose **Planning** mode and the strongest model (Gemini 3 Pro or Claude).
5. Paste the **INTRO** message first, then the prompts in order. **One prompt per new conversation.**
6. When the agent shows an implementation plan, read it and click approve. When it finishes, open `localhost:3000` and check the work yourself before moving on.
7. Make your own git commit after each step that works, so you can roll back.

---

## INTRO — paste this first

```
Hi. I'm the owner of this project and I'm bringing you in to finish it.

PROJECT: Construction OS — a web app for a construction company in North Macedonia.
Owners/admins, project managers, site supervisors and workers all use the same app
with role-based permissions. It manages employees, clock in/out with GPS,
projects, construction sites, tasks, daily reports with photos, payroll
(daily/hourly/monthly rates, overtime, bonuses, deductions), advances, payments,
materials and inventory, expenses, equipment, messaging, notifications, safety
incidents and analytics. Default language Macedonian (also English),
currency MKD, timezone Europe/Skopje.

Stack: Next.js App Router + TypeScript + Tailwind + shadcn/ui, Supabase
(Postgres, Auth, Storage, Realtime, Edge Functions), Zod + React Hook Form,
Vitest + Playwright.

The full specification is in docs/SPEC.md. Your working rules are in AGENTS.md.
Read both completely before doing anything.

WHERE WE ARE: another AI tool started this and only built the visual shell.
I recorded the app: there is a sidebar, a top bar and routes, but EVERY page
(Вработени, Присутност, Проекти, Задачи, Дневни извештаи, Платен список,
Плаќања, Материјали, Трошоци, Опрема, Пораки, Инциденти and even Поставки)
shows the same generic placeholder — a search box, "Сите статуси" filter,
a "Нов запис" button that does nothing, and "Нема записи – Податоците ќе се
вчитат од поврзаната база". The dashboard shows "—" in every card and
"Податоците ќе се прикажат по поврзување со Supabase". There is no working
database connection, no forms, no detail pages and no business logic.

WHAT I NEED: every feature in docs/SPEC.md working for real, with real data,
real security (RLS) and real tests. We will do it in phases; I will give you
one phase per conversation. Never fake data, never leave buttons that do
nothing, never claim something works unless you ran it and checked it in the
browser.

DO NOT commit, push to GitHub, deploy or publish anything. I will do that myself.

For this first conversation: just read docs/SPEC.md, AGENTS.md and the whole
codebase, then reply with (1) a short summary of what you understand the
product to be, (2) what actually exists in the code today, and (3) anything in
the spec you think is unclear or risky. Don't change any code yet.
```

---

## PROMPT 0 — Audit and connect the database

```
AGENTS.md is loaded automatically; follow it.

Step 1 — Audit. Inspect the whole repository and create AUDIT.md with a table:
route | file | what it renders today | real data? | working create/edit? | missing.
Include every route from the spec (admin + /worker/*). Identify the shared
placeholder component that shows "Нема записи – Податоците ќе се вчитат од
поврзаната база" and list every page that uses it. List existing migrations,
Supabase client files, env vars and package.json scripts.

Step 2 — Make Supabase actually connect.
- Run `npx supabase init` if there is no supabase/ folder.
- Make sure lib/supabase/server.ts, client.ts, middleware.ts use @supabase/ssr
  correctly, and lib/supabase/admin.ts (service role) is marked `import 'server-only'`.
- Create .env.example with NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY, NEXT_PUBLIC_APP_URL, NEXT_PUBLIC_DEFAULT_LOCALE=mk,
  APP_TIMEZONE=Europe/Skopje, plus optional RESEND_API_KEY and
  NEXT_PUBLIC_GOOGLE_MAPS_API_KEY.
- Add package.json scripts: "db:start": "supabase start", "db:reset":
  "supabase db reset", "db:types": "supabase gen types typescript --local > types/database.ts",
  "typecheck": "tsc --noEmit", "test": "vitest run", "test:e2e": "playwright test".
- Tell me the exact commands to run to start local Supabase and what to copy
  into .env.local from `supabase status`.

Do not build features yet. Do not commit. Report what you found.
```

---

## PROMPT 1 — Database schema, RLS and auth

```
Follow AGENTS.md. Read AUDIT.md.

Create the full database in numbered SQL migrations under supabase/migrations/.

Tables (UUID PKs, company_id on every company-owned table, created_at/updated_at
with a trigger, FKs, indexes on every FK and on (company_id, status) / (company_id, date)):
companies, company_settings, profiles, company_members (user_id, company_id, role),
employees, employee_invitations, employee_salary_rates (effective_from, effective_to),
projects, project_members, construction_sites, site_members,
attendance, breaks, attendance_corrections,
tasks, task_assignments, task_comments, task_attachments, task_activity,
daily_reports, report_photos, report_comments,
payroll_periods, payroll_records, payroll_items, salary_payments, salary_advances,
salary_adjustments, salary_disputes,
materials, material_categories, suppliers, inventory_transactions, material_requests,
expenses, expense_attachments, expense_approvals,
equipment, equipment_assignments, maintenance_records,
conversations, conversation_members, messages, message_attachments,
notifications, incidents, audit_logs.

Use Postgres enums for: role, employment_status, project_status
(PLANNED, ACTIVE, ON_HOLD, COMPLETED, CANCELLED), task_priority
(LOW, NORMAL, HIGH, URGENT), task_status (NEW, ACCEPTED, IN_PROGRESS, WAITING,
COMPLETED, APPROVED, REJECTED), report_status, payroll_status, payment_method,
expense_category, incident_type, incident_severity.

Constraints that matter:
- partial unique index: one open attendance per employee (clock_out_at IS NULL)
- one open break per attendance
- unique (employee_id, payroll_period_id) on payroll_records
- unique idempotency_key on salary_payments and inventory_transactions
- CHECK amounts >= 0, clock_out_at > clock_in_at
- materials.current_stock >= 0 unless company_settings.allow_negative_stock

Helper SQL functions (SECURITY DEFINER, stable, search_path set):
current_company_ids(), current_role(company_id), current_employee_id(),
is_manager_of_project(project_id), is_supervisor_of_site(site_id).

RLS: enable on EVERY table. Write explicit select/insert/update policies per role:
OWNER/ADMIN = whole company; PROJECT_MANAGER = assigned projects and their
members; SITE_SUPERVISOR = assigned sites; WORKER = own employee row, own
attendance, own salary/payroll/payments/advances, assigned tasks/projects only.
Workers can never update salary rates, roles, approved attendance, approved
reports or audit_logs. audit_logs: insert only via trigger, no update/delete for anyone.

Audit triggers on: employees, employee_salary_rates, attendance_corrections,
payroll_periods (status change), salary_payments, expenses (approval),
projects, company_members (role), profiles (suspension). Store actor, action,
entity, before/after jsonb, company_id.

Storage buckets (private): avatars, report-photos, task-attachments,
expense-receipts, incident-photos, message-attachments, documents.
Storage policies: path starts with company_id/; only members of that company
with the right role can read/write. Max 10 MB, image/* and application/pdf only.

Auth:
- Disable public sign-up in supabase/config.toml (enable_signup = false).
- Build /login, /forgot-password, /reset-password, /activate/[token], logout.
- middleware.ts protects all routes and redirects by role.
- lib/auth/permissions.ts: getSession(), getCurrentMember(), requireRole(...roles).
- Owner bootstrap: scripts/create-owner.ts (run with tsx, uses service role from
  env, creates company + auth user + owner membership; refuses if an owner exists).
- Development seed (supabase/seed.sql): 1 company, owner, admin, PM, supervisor,
  3 workers, 2 projects, 2 sites, a few tasks, attendance for last 2 weeks,
  salary rates. Clearly commented as DEV SEED. Also a second company with one
  worker for tenant-isolation tests.

Then run: npm run db:reset, npm run db:types, npm run typecheck, npm run build.
Write tests/rls/*.test.ts (Vitest, using anon client signed in as each seed user)
proving: worker cannot read another worker's salary, cannot read company 2,
cannot insert into employees, cannot update own role. Run them. Report real output.
Do not commit.
```

---

## PROMPT 2 — Remove placeholders, real dashboard, app shell

```
Follow AGENTS.md.

1. Build shared building blocks (do NOT make them a single "generic page"):
   components/data-table/ (server-paginated table with sorting, column config,
   row actions, empty state with CTA), components/page-header.tsx,
   components/filters/ (search with debounce in URL params, status select,
   date range, project select), components/stat-card.tsx, components/form/
   (RHF + Zod field wrappers), toasts via sonner, confirm dialog.
   Lists read filters/page from searchParams and query Supabase on the server
   with .range() and count: 'exact'.

2. Dashboard (/dashboard): replace every "—" with real queries in
   lib/services/dashboard.ts: active employees, working now (open attendance),
   active projects, pending payroll / outstanding balance, attendance chart for
   last 14 days (recharts), recent activity from audit_logs/task_activity.
   Show a real empty state only when the query returns zero rows. Subscribe to
   attendance changes with Supabase Realtime to refresh "working now".

3. Layout: company selector (only if user has >1 company, stored in cookie and
   validated server-side), notification bell with real unread count, user menu
   with language switch (mk/en) and theme switch (light/dark), breadcrumbs,
   mobile drawer + bottom nav for workers. Fix the Settings route so it is a real
   settings page, not a list.

4. i18n: move every string to lib/i18n/mk.json and en.json.

Run typecheck, lint, build. Report output. Do not commit.
```

---

## PROMPT 3 — Employees and invitations

```
Follow AGENTS.md.

Build the Employees module completely:
- /employees: table with photo, name, phone, position, employment type,
  status, project, supervisor; filters (status, position, project), search,
  pagination; row actions (view, edit, deactivate/reactivate).
- /employees/new and edit dialog: Zod schema in lib/validation/employee.ts;
  fields: first/last name, phone, email (optional), position, employment type,
  start date, status, supervisor, projects (multi), photo upload to avatars
  bucket, salary configuration (type DAILY/HOURLY/MONTHLY, rate, standard daily
  hours, overtime multiplier, weekend rate, holiday rate, effective_from).
- /employees/[id]: tabs Overview, Attendance, Tasks, Daily Reports, Salary
  (rate history with effective dates), Payments, Documents, Activity — each tab
  with real queries.
- Invitations: Server Action `inviteEmployee` (OWNER/ADMIN only) that creates a
  hashed single-use token (expires 7 days) in employee_invitations and, using
  the service-role admin client on the server, calls auth.admin.inviteUserByEmail
  when email exists; otherwise shows a copyable activation link. /activate/[token]
  lets the employee set a password, links auth user to employees.user_id,
  marks the invitation used. Resend and revoke invitation actions.
- Suspend / reactivate account (bans the auth user, keeps history).
- Changing salary creates a NEW employee_salary_rates row; never updates old rows.
- Employees without app access remain fully manageable.

Unit-test the Zod schemas and the invitation token logic. Add Playwright test:
owner logs in → creates employee → sees them in the list → generates invite.
Run all tests and build. Report output. Do not commit.
```

---

## PROMPT 4 — Attendance (Clock In / Out)

```
Follow AGENTS.md.

Postgres RPC functions (SECURITY DEFINER, check auth.uid() maps to the employee):
clock_in(project_id, site_id, lat, lng, accuracy, device jsonb, idempotency_key),
start_break(), end_break(), clock_out(lat, lng, idempotency_key).
They use now() (never client time), enforce valid sequences, raise clear errors,
and on clock_out compute total_minutes, break_minutes, worked_minutes.
A scheduled function (pg_cron or edge function) flags missing clock-outs after
company_settings.auto_flag_after_hours and creates notifications.
GPS: compute distance to the site coordinates; flag if outside
company_settings.geofence_radius_m.

Worker page /worker/attendance: huge Clock In / Break / Clock Out buttons,
site picker (only assigned sites), live timer, today's summary, history list.
Ask for geolocation permission; work without it but mark the record.
Offline: queue actions in IndexedDB with an idempotency key, show them as
"Чека потврда" until the server confirms; sync on reconnect.

Admin page /attendance: realtime board (working now, on break, finished,
not started, absent, late, missing clock-out, total hours today) + filterable
history table (employee, project, site, date range, status) + map of clock-in
points if a maps key exists (otherwise a coordinates link).
Correction requests: supervisor/worker requests, OWNER/ADMIN/PM approves,
approval writes audit log and keeps the original values.

Unit tests (lib/attendance/calc.ts): break calculation, overnight shifts,
DST change days in Europe/Skopje, invalid sequences. Playwright: worker clocks
in, starts and ends break, clocks out, sees hours. Run tests + build. Report.
Do not commit.
```

---

## PROMPT 5 — Projects, sites, tasks

```
Follow AGENTS.md.

Projects: /projects list (status, PM, progress, budget vs spent), /projects/new,
/projects/[id] with tabs Overview (real stats: hours, expenses, tasks done,
budget used), Employees (assign/unassign), Tasks, Attendance, Daily Reports,
Materials, Expenses, Documents, Activity. Status transitions validated.

Sites: /sites list + form (name, address, coordinates with map picker or manual
input, project, supervisor, assigned employees, status, instructions).

Tasks: /tasks with Kanban (drag between columns, persisted) and list view;
filters (project, site, assignee, priority, status, deadline). Task form with
all spec fields and attachments to task-attachments bucket. /tasks/[id] with
comments, photos, activity timeline. State machine in lib/tasks/state.ts with
role rules (worker: NEW→ACCEPTED→IN_PROGRESS→WAITING/COMPLETED; manager:
COMPLETED→APPROVED/REJECTED with required reason, reopen). Enforced again in
a Postgres function so the API can't skip it. Workers cannot approve their own
tasks. Every change writes task_activity and a notification.

Worker: /worker/tasks and /worker/tasks/[id] (accept, start, progress %, comment,
upload photo, report problem, submit).

Unit-test the task state machine. Playwright: owner creates project, assigns
worker, creates task; worker accepts it. Run tests + build. Report. Do not commit.
```

---

## PROMPT 6 — Daily reports and photos

```
Follow AGENTS.md.

/worker/reports/new: date (defaults to today Skopje), project, site, tasks
performed (multi-select from assigned tasks), description, hours (prefilled
from attendance), work completed, problems, notes, photos (camera on mobile,
client-side compression, upload to report-photos/{company_id}/{report_id}/...,
metadata row in report_photos). Enforce company_settings.min_report_photos.
Show signed URLs only (private bucket).

/reports and /reports/[id] for managers: filter, view photos in a lightbox,
approve, reject, request correction with comment. Approved reports are locked;
edits create a correction record and history. Notifications both ways.
Daily-report reminder notification for workers who clocked in but didn't report.

Playwright: worker submits report with 2 photos → manager approves → worker sees
approved status. RLS test: another worker cannot read those photos.
Run tests + build. Report. Do not commit.
```

---

## PROMPT 7 — Payroll, advances, payments (most important)

```
Follow AGENTS.md.

Pure functions in lib/payroll/ with 100% unit-test coverage:
- dailyRatePay(rate, standardHours, eligibleHours)
- hourlyPay(rate, eligibleHours)
- monthlyPay(salary, policy, workingDaysInMonth, daysWorked)
- overtimePay(approvedOvertimeHours, baseHourly, multiplier | fixedRate)
- weekend/holiday pay using configured rates and a holidays table for North Macedonia
- totals: gross, deductions, advances, net, paid, remaining
Use integer denars (or numeric in Postgres) — never JS float math for money.
Overtime is only what was explicitly approved; never auto-classify hours > 8.
Use the salary rate effective on each worked date.
Do NOT implement tax/contributions; add a clearly labelled, disabled
"statutory rules" config section that says it needs verification.

Postgres RPC generate_payroll(period_id, employee_ids[]) runs in one transaction:
loads APPROVED attendance only, snapshots the applied rates into payroll_items
(so later rate changes never alter history), creates payroll_records.
Approved periods are immutable (trigger blocks updates).

UI: /payroll (periods list, create period by month), /payroll/[period]
(select employees, calculate, add bonuses/deductions, review per-employee
breakdown with each component visible, approve, generate PDF payslips with
@react-pdf/renderer, export Excel with exceljs). Stats: gross, deductions, net,
paid, remaining, advances, overtime cost.
/advances: request (worker), approve/reject (admin), deducted in next payroll.
/payments: record full/partial payment with method, date, reference, note,
receipt upload; idempotency key prevents duplicates; overpayment blocked.
Worker: /worker/salary (current month breakdown, previous months, PDF download,
approved attendance used), /worker/payments, /worker/advances, salary disputes.

Tests: unit tests for every calc; integration test that changing a salary rate
after approval leaves the old payroll identical; RLS test that worker cannot
read another worker's payroll; Playwright: generate payroll → record partial
payment → worker sees remaining balance. Run tests + build. Report. Do not commit.
```

---

## PROMPT 8 — Messaging and notifications

```
Follow AGENTS.md.

Messaging (/messages, /worker/messages): conversation list with unread counts,
direct and project group conversations (auto-created per project), text +
image attachments, read receipts (last_read_at per member), realtime via
Supabase Realtime channel per conversation, infinite scroll history.
RLS: only conversation_members can read/write.

Notifications: lib/services/notifications.ts `notify(userIds, type, payload, link)`
used by all modules for every type in the spec. Bell dropdown + /notifications
page with read/unread, mark all read, deep links, realtime updates.
Email via Resend only if RESEND_API_KEY is set; otherwise store
delivery_status = 'not_configured' and never claim it was sent.
Web push only if VAPID keys exist.

Tests + build. Report. Do not commit.
```

---

## PROMPT 9 — Materials, inventory, expenses, equipment

```
Follow AGENTS.md.

Materials: catalog (/materials) with categories, units, suppliers, current
stock, min stock. /inventory: stock movements (IN, OUT, ADJUST, TRANSFER to
project) through RPC record_inventory_movement — transactional, idempotent,
blocks negative stock unless allowed. Low-stock notifications.
/material-requests: workers/supervisors request, managers approve/reject;
approval creates the OUT movement.

Expenses (/expenses): form with amount, MKD, date, category (spec list),
project, description, receipt upload; approval workflow with history in
expense_approvals; filters and totals.

Equipment (/equipment): list + form (ID, name, category, condition, project,
employee, service date, next maintenance, costs), assignment history,
maintenance records, reminder notifications before next maintenance.

Unit-test inventory math. Tests + build. Report. Do not commit.
```

---

## PROMPT 10 — Incidents, analytics, exports, search

```
Follow AGENTS.md.

Incidents (/incidents): report form (type, description, date, location,
project, photos, severity), assign responsible, status flow, resolution notes.
HIGH/CRITICAL immediately notifies owner, admins and project manager.

Analytics (/analytics): owner, project and employee views; date/project/employee
filters; charts from real SQL (create SQL views or RPCs for aggregates):
hours, attendance, payroll cost, expenses, overtime, task completion,
material consumption, outstanding payments, planned vs actual hours.
PDF and Excel export for each report.

Global search in the top bar: one RPC searching employees, projects, tasks,
reports, expenses, materials, equipment (respecting RLS), keyboard shortcut ⌘K.

Audit log page (/audit-logs, OWNER/ADMIN): filterable, shows before/after diff.

PWA: manifest, icons, service worker (next-pwa or serwist), offline page.

Tests + build. Report. Do not commit.
```

---

## PROMPT 11 — Full verification

```
Follow AGENTS.md.

1. Search the codebase for: TODO, FIXME, mock, fake, placeholder, "Нема записи"
   used outside real empty states, hardcoded numbers in dashboards, buttons
   without onClick/action, `any`. Fix every hit.
2. Make sure the old generic placeholder component is deleted.
3. Write/complete all 15 Playwright scenarios from the spec in tests/e2e/
   (including the 4 that MUST be rejected: other worker's salary, creating an
   employee as worker, other company's data, admin route as worker).
4. Run: npm run db:reset, npm run typecheck, npm run lint, npm run test,
   npm run test:e2e, npm run build. Fix everything until all pass.
5. Update README.md: Supabase setup (local + cloud), env vars, migrations,
   storage buckets, disabling sign-up, creating the first owner, running dev,
   unit/RLS/e2e tests, production build, deployment notes.
6. Write DELIVERY.md with three lists: fully implemented and tested;
   implemented but needs external config (with which env var); not implemented.
   Paste the real test and build output.

Do not commit, push or deploy.
```
