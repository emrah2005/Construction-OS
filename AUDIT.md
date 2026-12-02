# Construction OS — Repository Audit (`AUDIT.md`)

Audit performed against the existing repository state before building any new features (Prompt 0).

> **Note:** `docs/SPEC.md` is referenced in `antigravity-prompts.md` but does not currently exist in the repository. Route coverage below is audited against the routes and modules specified in `antigravity-prompts.md` and the existing codebase.

---

## 1. Route Audit Table

| Route | File | What it renders today | Real data? | Working create/edit? | Missing |
| --- | --- | --- | --- | --- | --- |
| `/` | `src/app/page.tsx` | Server `redirect("/dashboard")` | N/A | N/A | Role-based redirect (e.g., workers → `/worker/attendance`) |
| `/login` | `src/app/login/page.tsx` | Email/password login form using `supabase.auth.signInWithPassword` → redirects to `/dashboard` | Yes (Supabase Auth) | N/A | `next` query param handling, role-based post-login redirect, i18n, Zod/RHF |
| `/forgot-password` | `src/app/forgot-password/page.tsx` | Email input calling `supabase.auth.resetPasswordForEmail` with `/reset-password` redirect | Yes (Supabase Auth) | N/A | i18n, loading state, validation |
| `/reset-password` | `src/app/reset-password/page.tsx` | New password + confirm form calling `supabase.auth.updateUser({ password })` | Yes (Supabase Auth) | N/A | Session/recovery-token verification, loading state, i18n |
| `/activate/[token]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Generic placeholder ("Модул" / "Нема записи – Податоците ќе се вчитат од поврзаната база.") | No | No | Token validation, password setup, linking auth user to `employees`, marking invitation used |
| `/dashboard` | `src/app/dashboard/page.tsx` | 4 static KPI cards showing `"—"`, attendance box showing `"Податоците ќе се прикажат по поврзување со Supabase"`, recent activity showing `"Нема зачувани активности"` | No | N/A | Real Supabase KPI queries (`lib/services/dashboard.ts`), 14-day Recharts attendance chart, Realtime "working now", audit/task activity feed |
| `/employees` | `src/app/[...section]/page.tsx` → `src/components/module-manager.tsx` | Client-side list of employees + current `DAILY` salary rate, search input, status dropdown, modal create/edit | Partial (client-side Supabase queries) | Partial (Create invokes remote Edge Function `create-employee`; Edit updates `employees`, `profiles`, and mutates/closes `employee_salary_rates`) | Dedicated page, server pagination/filtering, photo upload, HOURLY/MONTHLY/overtime/weekend/holiday rates, supervisor/project assignment, invitations UI, suspend/reactivate, non-app employees, Zod/RHF; edit overwrites rate row when `effective_from` matches |
| `/employees/new` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Renders the same `/employees` `ModuleManager` list (catch-all only inspects `section[0]`) | Partial | Partial | Dedicated create employee form page |
| `/employees/[id]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Renders the same `/employees` `ModuleManager` list (catch-all ignores `section[1]`) | No | No | Employee detail page with tabs: Overview, Attendance, Tasks, Daily Reports, Salary history, Payments, Documents, Activity |
| `/attendance` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Присутност" / "Нема записи – Податоците ќе се вчитат од поврзаната база.") | No | No | Realtime attendance board, filterable history table, GPS map / coordinate links, correction approval workflow |
| `/projects` | `src/app/[...section]/page.tsx` → `src/components/module-manager.tsx` | Client-side list of projects, search, status filter, modal create/edit | Partial (client-side Supabase queries) | Partial (Basic CRUD on `projects`) | Dedicated page, server pagination, PM/progress/budget-vs-spent columns, validated status transitions, Zod/RHF |
| `/projects/new` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Renders the same `/projects` `ModuleManager` list | Partial | Partial | Dedicated new project page |
| `/projects/[id]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Renders the same `/projects` `ModuleManager` list | No | No | Project detail page with tabs: Overview, Employees, Tasks, Attendance, Daily Reports, Materials, Expenses, Documents, Activity |
| `/sites` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` (not even in `titles` map) | No | No | Sites list, map/coordinate picker, supervisor/employee assignments, instructions |
| `/tasks` | `src/app/[...section]/page.tsx` → `src/components/module-manager.tsx` | Client-side list of tasks with project and assigned employees, search, status filter, modal create/edit | Partial (client-side Supabase queries) | Partial (Basic CRUD on `tasks` + `task_assignments`) | Dedicated page, Kanban drag-and-drop + list toggle, filters (project/site/assignee/priority/deadline), attachments, role-enforced state machine, activity log & notifications |
| `/tasks/[id]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Renders the same `/tasks` `ModuleManager` list | No | No | Task detail view with comments, attachments/photos, state transitions, activity timeline |
| `/reports` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Дневни извештаи" / "Нема записи – Податоците ќе се вчитат од поврзаната база.") | No | No | Manager reports list, filters, status badges, missing-report tracking |
| `/reports/[id]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder ("Дневни извештаи") | No | No | Report detail, signed-URL photo lightbox, approve/reject/request correction with comment, lock after approval |
| `/payroll` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Платен списoк" / "Нема записи...") | No | No | Payroll periods list, create monthly period, KPI stats |
| `/payroll/[period]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder ("Платен списoк") | No | No | Transactional `generate_payroll` RPC, bonuses/deductions, breakdown review, approval lock, PDF payslips, Excel export |
| `/payments` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Плаќања" / "Нема записи...") | No | No | Payment history, record full/partial payment with idempotency key, overpayment prevention, receipt upload |
| `/advances` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Аванси" / "Нема записи...") | No | No | Advance requests list, approve/reject workflow, automatic deduction link to payroll |
| `/materials` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Материјали" / "Нема записи...") | No | No | Materials catalog, categories, units, suppliers, stock vs min-stock indicators |
| `/inventory` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Инвентар" / "Нема записи...") | No | No | Stock movements (IN/OUT/ADJUST/TRANSFER) via transactional idempotent RPC, low-stock alerts |
| `/material-requests` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Барања за материјали" / "Нема записи...") | No | No | Request list, approve/reject workflow creating OUT inventory movements |
| `/expenses` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Трошоци" / "Нема записи...") | No | No | Expense form (MKD, category, project, receipt upload), approval workflow & history, filters & totals |
| `/equipment` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Опрема" / "Нема записи...") | No | No | Equipment catalog/form, project/employee assignment history, maintenance records & reminders |
| `/messages` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Пораки" / "Нема записи...") | No | No | Direct & project group conversations, unread counts, attachments, read receipts, Supabase Realtime |
| `/notifications` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Известувања" / "Нема записи...") | No | No | Notification list, read/unread toggle, mark all read, deep links, Realtime updates |
| `/incidents` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Безбедносни инциденти" / "Нема записи...") | No | No | Incident report form with photos/severity, assignee, status flow, resolution notes, HIGH/CRITICAL alerts |
| `/analytics` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Аналитика" / "Нема записи...") | No | No | Owner/project/employee SQL-backed views, Recharts dashboards, PDF & Excel exports |
| `/settings` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Поставки" / "Нема записи...") — rendered as an empty list instead of settings | No | No | Real company settings form (timezone, geofence radius, min report photos, auto-flag hours, negative stock, statutory rules notice, language/theme) |
| `/audit-logs` | `src/app/[...section]/page.tsx` | Inline generic placeholder ("Дневник на активности" / "Нема записи...") | No | No | Filterable OWNER/ADMIN audit log viewer with before/after JSON diff |
| `/worker/attendance` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker mobile Clock In / Break / Clock Out UI, site picker, GPS, live timer, IndexedDB offline queue |
| `/worker/tasks` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker assigned tasks list |
| `/worker/tasks/[id]` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker task detail: accept, start, progress %, comment, upload photo, report problem, submit |
| `/worker/reports/new` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker daily report submission with camera/compressed photos, prefilled attendance hours, min-photo enforcement |
| `/worker/salary` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker current/past salary breakdown, PDF payslip download, approved attendance used, salary disputes |
| `/worker/payments` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker personal payment history |
| `/worker/advances` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker advance request form and request status history |
| `/worker/messages` | *(missing — caught by `src/app/[...section]/page.tsx`)* | Inline generic placeholder with fallback title `"Модул"` | No | No | Worker realtime direct & project group messaging |

---

## 2. Shared Placeholder Component & Pages Using It

There is **no dedicated placeholder component file** — the placeholder UI is rendered **inline inside the catch-all page [`src/app/[...section]/page.tsx`](src/app/%5B...section%5D/page.tsx) (lines 42–55)**:

```tsx
<section className="rounded-xl border border-slate-200 bg-white">
  <div className="grid min-h-80 place-items-center px-6 text-center">
    <div>
      <p className="font-semibold text-slate-700">Нема записи</p>
      <p className="mt-1 text-sm text-slate-400">Податоците ќе се вчитат од поврзаната база.</p>
    </div>
  </div>
</section>
```

### Every route that currently renders this placeholder:
1. `/attendance`
2. `/reports` (and `/reports/[id]`)
3. `/payroll` (and `/payroll/[period]`)
4. `/payments`
5. `/advances`
6. `/materials`
7. `/inventory`
8. `/material-requests`
9. `/expenses`
10. `/equipment`
11. `/messages`
12. `/notifications`
13. `/incidents`
14. `/analytics`
15. `/settings`
16. `/audit-logs`
17. `/sites` *(unmapped key — displays title `"Модул"`)*
18. `/activate/[token]` *(unmapped key — displays title `"Модул"`)*
19. All `/worker/*` routes (`/worker/attendance`, `/worker/tasks`, `/worker/tasks/[id]`, `/worker/reports/new`, `/worker/salary`, `/worker/payments`, `/worker/advances`, `/worker/messages`) *(unmapped key `"worker"` — displays title `"Модул"`)*

### Other placeholder/incomplete UI files:
- **`src/app/dashboard/page.tsx`**: Hardcoded `"—"` in all 4 KPI cards and static placeholder text `"Податоците ќе се прикажат по поврзување со Supabase"` / `"Нема зачувани активности"`.
- **`src/components/app-shell.tsx`**: Top bar search button (`Пребарај…`) and user avatar button (`АД`) have no `onClick` handlers; notification red dot is hardcoded; sidebar lacks links for `/sites`, `/advances`, `/inventory`, `/material-requests`, `/analytics`, `/audit-logs`, and has no worker bottom navigation.
- **`src/components/module-manager.tsx`**: Used only by `employees`, `projects`, and `tasks` inside `[...section]/page.tsx`. Performs client-side queries only, lacks pagination/Zod/RHF/detail views, hardcodes a remote Supabase project ref (`kqdrnnpowiwexcxrzvsc`) in an error message, and mutates existing `employee_salary_rates` rows when `effective_from` equals the current rate date.

---

## 3. Existing Database Migrations & Edge Functions

### `supabase/` directory contents (before Step 2)
- `supabase/config.toml` — **MISSING** (needed for local `supabase start` / `supabase db reset`).
- `supabase/.temp/cli-latest` and `supabase/.temp/linked-project.json` — local CLI link metadata from prior remote setup.

### Existing SQL Migrations (`supabase/migrations/`)
1. **`supabase/migrations/20261129000000_initial_construction_os.sql`** (759 lines)
   - Creates 5 enums (`app_role`, `employment_status`, `project_status`, `attendance_status`, `task_status`) and 37 tables.
   - Enables RLS on all 37 tables, adds 3 helper functions (`my_company_id`, `my_role`, `is_company_manager`), 4 storage buckets (`daily-report-photos`, `expense-receipts`, `employee-documents`, `message-attachments`), and 5 audit triggers (`employees`, `employee_salary_rates`, `attendance`, `payroll_records`, `salary_payments`).
   - **Notable gaps to address in Prompt 1:**
     - Missing tables required by spec: `company_members`, `site_members`, `task_attachments`, `task_activity`, `report_comments`, `salary_adjustments`, `material_categories`, `expense_approvals`, `equipment_assignments`, `message_attachments`.
     - Missing enums (`task_priority`, `report_status`, `payroll_status`, `payment_method`, `expense_category`, `incident_type`, `incident_severity`), `updated_at` triggers, FK/composite indexes, idempotency key on `inventory_transactions`, and storage RLS policies.
     - Overly permissive generic `"tenant isolation read"` policy lets **any** user in the company (including `WORKER`) read `attendance`, `daily_reports`, `report_photos`, `messages`, `notifications`, `audit_logs`, `employee_invitations`, `expenses`, etc.; and `"company data isolation"` on `profiles` uses `for all` allowing any company user to modify profiles in their company.
2. **`supabase/migrations/20261129010000_bootstrap_owner_company.sql`** (59 lines)
   - Creates `public.bootstrap_owner_company(p_company_name text)` (`SECURITY DEFINER`, granted to `authenticated`) which auto-creates a company and `OWNER` profile for any authenticated user without a profile. (Prompt 1 replaces owner bootstrap with `scripts/create-owner.ts` using service role and refuses if an owner exists.)

### Existing Edge Functions (`supabase/functions/`)
1. **`supabase/functions/create-employee/index.ts`** — Creates auth user + `profiles` (`WORKER`) + `employees` + optional `DAILY` rate row using `SUPABASE_SERVICE_ROLE_KEY`.
2. **`supabase/functions/invite-employee/index.ts`** — Calls `admin.auth.admin.inviteUserByEmail`, upserts `profiles`, updates `employees.profile_id`, writes `audit_logs`.

---

## 4. Supabase Client Files & Request Proxy

| File | Status before Step 2 | Issues found |
| --- | --- | --- |
| `src/lib/supabase/client.ts` | Exists | Uses `createBrowserClient` from `@supabase/ssr` with non-null assertions; lacks explicit env validation. |
| `src/lib/supabase/server.ts` | Exists | Uses `createServerClient` from `@supabase/ssr` with `await cookies()`; lacks explicit env validation. |
| `src/lib/supabase/middleware.ts` | **Missing** | Requested by Prompt 0 to hold the `@supabase/ssr` session-refresh helper (`updateSession`). |
| `src/lib/supabase/admin.ts` | **Missing** | Service-role client guarded with `import "server-only"` was not created; `server-only` package was not installed. |
| `src/proxy.ts` | Exists (Next.js 16 convention; replaces deprecated `middleware.ts`) | `setAll` only wrote cookies to `response` without syncing `request.cookies` and recreating `NextResponse.next({ request })` (required by `@supabase/ssr` so Server Components see refreshed tokens). Also `config.matcher` omitted `/login`, `/forgot-password`, `/reset-password`, `/activate/:path*`, `/sites/:path*`, `/inventory/:path*`, `/material-requests/:path*`. |

---

## 5. Environment Variables

### `.env.example` (before Step 2)
Contained only:
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`

Missing required keys from Prompt 0:
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_DEFAULT_LOCALE=mk`
- `APP_TIMEZONE=Europe/Skopje`
- `RESEND_API_KEY`

### `.env.local` (keys currently present; values redacted)
- `NEXT_PUBLIC_SUPABASE_URL` *(set)*
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` *(set)*
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` *(set)*
- Missing: `SUPABASE_SERVICE_ROLE_KEY`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_DEFAULT_LOCALE`, `APP_TIMEZONE`, and optional `RESEND_API_KEY` / `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY`.

---

## 6. `package.json` Scripts & Existing Tests / Utilities

### Scripts (before Step 2)
- `dev`: `next dev`
- `build`: `next build`
- `start`: `next start`
- `lint`: `eslint`
- `test`: `vitest run`
- `test:e2e`: `playwright test`

Missing scripts requested in Prompt 0:
- `db:start`: `supabase start`
- `db:reset`: `supabase db reset`
- `db:types`: `supabase gen types typescript --local > types/database.ts`
- `typecheck`: `tsc --noEmit`

### Existing Utility & Test Files
- `src/lib/utils.ts` — `cn()` helper (`clsx` + `tailwind-merge`).
- `src/lib/payroll.ts` — Basic `calculateEligiblePay`, `roundMkd`, `formatMkd` (uses JS floating-point math; to be replaced with integer denar / numeric logic in Prompt 7).
- `src/lib/payroll.test.ts` — 3 Vitest unit tests for `calculateEligiblePay` and `roundMkd`.
- No Playwright config or `tests/` directory exists yet.
