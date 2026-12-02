import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager, isOwnerRole } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { EmployeesClient, type EmployeeListItem } from "@/features/employees/employees-client";

export const instant = false;

export default async function EmployeesPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();

  const [empRes, rateRes, projRes, memberRes, invRes] = await Promise.all([
    supabase
      .from("employees")
      .select(
        "id, profile_id, employee_code, first_name, last_name, email, phone, address, job_position, employment_status, employment_start_date",
      )
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("employee_salary_rates")
      .select("employee_id, daily_rate, overtime_multiplier, effective_from, effective_to")
      .eq("company_id", ctx.companyId)
      .is("effective_to", null)
      .order("effective_from", { ascending: false }),
    supabase
      .from("projects")
      .select("id, name")
      .eq("company_id", ctx.companyId)
      .order("name"),
    supabase
      .from("project_members")
      .select("employee_id, projects(name)")
      .eq("company_id", ctx.companyId),
    supabase
      .from("employee_invitations")
      .select("employee_id, expires_at")
      .eq("company_id", ctx.companyId)
      .is("used_at", null)
      .is("revoked_at", null),
  ]);

  const rateMap = new Map<
    string,
    { daily_rate: number | null; overtime_multiplier: number | null; effective_from: string }
  >();
  for (const r of rateRes.data ?? []) {
    if (!rateMap.has(r.employee_id)) {
      rateMap.set(r.employee_id, {
        daily_rate: r.daily_rate != null ? Number(r.daily_rate) : null,
        overtime_multiplier: r.overtime_multiplier != null ? Number(r.overtime_multiplier) : null,
        effective_from: r.effective_from,
      });
    }
  }

  const projectMap = new Map<string, string[]>();
  for (const m of memberRes.data ?? []) {
    const p = Array.isArray(m.projects) ? m.projects[0] : m.projects;
    if (!p?.name) continue;
    const list = projectMap.get(m.employee_id) ?? [];
    list.push(p.name);
    projectMap.set(m.employee_id, list);
  }

  const nowMs = new Date().getTime();
  const pendingInvites = new Set<string>();
  for (const inv of invRes.data ?? []) {
    if (new Date(inv.expires_at).getTime() > nowMs) {
      pendingInvites.add(inv.employee_id);
    }
  }

  const employees: EmployeeListItem[] = (empRes.data ?? []).map((e) => {
    const rate = rateMap.get(e.id);
    return {
      ...e,
      daily_rate: rate?.daily_rate ?? null,
      overtime_multiplier: rate?.overtime_multiplier ?? null,
      rate_effective_from: rate?.effective_from ?? null,
      project_names: projectMap.get(e.id) ?? [],
      has_pending_invite: pendingInvites.has(e.id),
    };
  });

  return (
    <AppShell
      title="Вработени"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <EmployeesClient
        employees={employees}
        projects={projRes.data ?? []}
        isOwner={isOwnerRole(ctx.role)}
      />
    </AppShell>
  );
}
