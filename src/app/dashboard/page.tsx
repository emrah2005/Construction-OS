import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString } from "@/lib/calculations/attendance";
import { DashboardClient, type DashboardMetrics } from "@/features/dashboard/dashboard-client";

export const instant = false;

function addDaysToDateString(dateStr: string, days: number): string {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day + days));
  return utc.toISOString().slice(0, 10);
}

export default async function DashboardPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();

  const today = getSkopjeDateString();
  const currentMonthStart = `${today.slice(0, 7)}-01`;
  const fourteenDaysAgo = addDaysToDateString(today, -13);

  const [
    totalEmpRes,
    activeEmpRes,
    activeProjRes,
    todayAttRes,
    clockedInRes,
    pendingTasksRes,
    completedTasksRes,
    monthPeriodRes,
    unpaidRecordsRes,
    recentAttRes,
    auditRes,
  ] = await Promise.all([
    supabase
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId),
    supabase
      .from("employees")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId)
      .eq("employment_status", "ACTIVE"),
    supabase
      .from("projects")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId)
      .eq("status", "ACTIVE"),
    supabase
      .from("attendance")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId)
      .eq("work_date", today),
    supabase
      .from("attendance")
      .select("id, clock_in_at, status, employees(first_name, last_name), projects(name)")
      .eq("company_id", ctx.companyId)
      .in("status", ["CLOCKED_IN", "ON_BREAK"])
      .order("clock_in_at", { ascending: false })
      .limit(10),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId)
      .in("status", ["NEW", "ACCEPTED", "IN_PROGRESS", "WAITING"]),
    supabase
      .from("tasks")
      .select("id", { count: "exact", head: true })
      .eq("company_id", ctx.companyId)
      .in("status", ["COMPLETED", "APPROVED"]),
    supabase
      .from("payroll_periods")
      .select("id")
      .eq("company_id", ctx.companyId)
      .eq("period_month", currentMonthStart)
      .maybeSingle(),
    supabase
      .from("payroll_records")
      .select("net_amount, paid_amount, status")
      .eq("company_id", ctx.companyId)
      .in("status", ["APPROVED", "PAID"]),
    supabase
      .from("attendance")
      .select("work_date, eligible_minutes")
      .eq("company_id", ctx.companyId)
      .gte("work_date", fourteenDaysAgo),
    supabase
      .from("audit_logs")
      .select("id, action, entity_type, created_at, profiles(first_name, last_name)")
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(8),
  ]);

  let monthlyPayrollTotalMkd = 0;
  if (monthPeriodRes.data?.id) {
    const { data: monthRecords } = await supabase
      .from("payroll_records")
      .select("net_amount")
      .eq("company_id", ctx.companyId)
      .eq("period_id", monthPeriodRes.data.id);

    monthlyPayrollTotalMkd = (monthRecords ?? []).reduce(
      (sum, r) => sum + Number(r.net_amount ?? 0),
      0,
    );
  }

  const unpaidSalariesMkd = (unpaidRecordsRes.data ?? []).reduce((sum, r) => {
    const remaining = Math.max(0, Number(r.net_amount ?? 0) - Number(r.paid_amount ?? 0));
    return sum + remaining;
  }, 0);

  // Build 14-day series
  const hoursByDate = new Map<string, number>();
  for (let i = 13; i >= 0; i -= 1) {
    hoursByDate.set(addDaysToDateString(today, -i), 0);
  }
  for (const row of recentAttRes.data ?? []) {
    if (!row.work_date) continue;
    const prev = hoursByDate.get(row.work_date) ?? 0;
    hoursByDate.set(row.work_date, prev + Number(row.eligible_minutes ?? 0) / 60);
  }

  const chartData = Array.from(hoursByDate.entries()).map(([date, hours]) => ({
    date: date.slice(5),
    hours: Math.round(hours * 10) / 10,
  }));

  const clockedInEmployees = (clockedInRes.data ?? []).map((row) => {
    const emp = Array.isArray(row.employees) ? row.employees[0] : row.employees;
    const proj = Array.isArray(row.projects) ? row.projects[0] : row.projects;
    return {
      id: row.id,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}`.trim() : "—",
      projectName: proj?.name ?? "—",
      clockInAt: row.clock_in_at ?? "",
      status: row.status,
    };
  });

  const recentActivity = (auditRes.data ?? []).map((row) => {
    const actor = Array.isArray(row.profiles) ? row.profiles[0] : row.profiles;
    return {
      id: row.id,
      action: row.action,
      entityType: row.entity_type,
      createdAt: row.created_at,
      actorName: actor
        ? `${actor.first_name ?? ""} ${actor.last_name ?? ""}`.trim() || "System"
        : "System",
    };
  });

  const metrics: DashboardMetrics = {
    totalEmployees: totalEmpRes.count ?? 0,
    activeEmployees: activeEmpRes.count ?? 0,
    activeProjects: activeProjRes.count ?? 0,
    todayAttendanceCount: todayAttRes.count ?? 0,
    clockedInNowCount: clockedInEmployees.length,
    pendingTasksCount: pendingTasksRes.count ?? 0,
    completedTasksCount: completedTasksRes.count ?? 0,
    monthlyPayrollTotalMkd: Math.round(monthlyPayrollTotalMkd * 100) / 100,
    unpaidSalariesMkd: Math.round(unpaidSalariesMkd * 100) / 100,
    chartData,
    recentActivity,
    clockedInEmployees,
  };

  return (
    <AppShell
      title="Контролна табла"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <DashboardClient initialMetrics={metrics} companyId={ctx.companyId} />
    </AppShell>
  );
}
