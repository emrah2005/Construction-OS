import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString } from "@/lib/calculations/attendance";
import { WorkerReportClient } from "@/features/reports/worker-report-client";

export const instant = false;

export default async function WorkerReportPage() {
  await connection();
  const ctx = await requireUser();
  const supabase = await createClient();
  const today = getSkopjeDateString();

  const [projectsRes, sitesRes, reportRes] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name")
      .eq("company_id", ctx.companyId)
      .in("status", ["ACTIVE", "PLANNED"])
      .order("name"),
    supabase
      .from("construction_sites")
      .select("id, project_id, name")
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("name"),
    ctx.employeeId
      ? supabase
          .from("daily_reports")
          .select("id, report_date, project_id, site_id, work_description, problems, notes, hours_worked, status")
          .eq("company_id", ctx.companyId)
          .eq("employee_id", ctx.employeeId)
          .eq("report_date", today)
          .maybeSingle()
      : Promise.resolve({ data: null }),
  ]);

  const report = reportRes.data;
  const existing = report
    ? {
        id: report.id,
        report_date: report.report_date,
        project_id: report.project_id,
        site_id: report.site_id,
        work_description: report.work_description ?? "",
        problems: report.problems ?? "",
        notes: report.notes ?? "",
        hours_worked: Number(report.hours_worked ?? 0),
        status: report.status,
      }
    : null;

  return (
    <AppShell
      title="Дневен извештај"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      {!ctx.employeeId ? (
        <div className="mx-auto max-w-2xl rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900">
          Нема поврзан вработен профил за поднесување дневен извештај.
        </div>
      ) : (
        <WorkerReportClient
          projects={projectsRes.data ?? []}
          sites={sitesRes.data ?? []}
          today={today}
          existing={existing}
        />
      )}
    </AppShell>
  );
}
