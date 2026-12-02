import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { ProjectDetailClient } from "@/features/projects/project-detail-client";

export const instant = false;

export default async function ProjectDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireManager();
  const { id } = await params;
  const supabase = await createClient();

  const { data: project } = await supabase
    .from("projects")
    .select("*")
    .eq("id", id)
    .eq("company_id", ctx.companyId)
    .maybeSingle();

  if (!project) notFound();

  const [sitesRes, membersRes, allEmpRes, attRes, tasksRes, reportsRes] = await Promise.all([
    supabase
      .from("construction_sites")
      .select("id, name, address, latitude, longitude, instructions")
      .eq("project_id", id)
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("created_at", { ascending: false }),
    supabase
      .from("project_members")
      .select("employee_id, employees(id, employee_code, first_name, last_name, job_position)")
      .eq("project_id", id)
      .eq("company_id", ctx.companyId),
    supabase
      .from("employees")
      .select("id, employee_code, first_name, last_name")
      .eq("company_id", ctx.companyId)
      .eq("employment_status", "ACTIVE")
      .order("first_name"),
    supabase
      .from("attendance")
      .select("id, work_date, clock_in_at, clock_out_at, eligible_minutes, status, employees(first_name, last_name)")
      .eq("project_id", id)
      .eq("company_id", ctx.companyId)
      .order("clock_in_at", { ascending: false })
      .limit(30),
    supabase
      .from("tasks")
      .select("id, title, status, priority, deadline")
      .eq("project_id", id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("daily_reports")
      .select("id, report_date, work_description, hours_worked, status, employees(first_name, last_name)")
      .eq("project_id", id)
      .eq("company_id", ctx.companyId)
      .order("report_date", { ascending: false })
      .limit(30),
  ]);

  const assignedEmployees = (membersRes.data ?? [])
    .map((m) => (Array.isArray(m.employees) ? m.employees[0] : m.employees))
    .filter((e): e is NonNullable<typeof e> => Boolean(e));

  const assignedIds = new Set(assignedEmployees.map((e) => e.id));
  const availableEmployees = (allEmpRes.data ?? []).filter((e) => !assignedIds.has(e.id));

  const attendance = (attRes.data ?? []).map((a) => {
    const emp = Array.isArray(a.employees) ? a.employees[0] : a.employees;
    return {
      id: a.id,
      work_date: a.work_date,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}`.trim() : "—",
      clock_in_at: a.clock_in_at,
      clock_out_at: a.clock_out_at,
      eligible_minutes: a.eligible_minutes,
      status: a.status,
    };
  });

  const reports = (reportsRes.data ?? []).map((r) => {
    const emp = Array.isArray(r.employees) ? r.employees[0] : r.employees;
    return {
      id: r.id,
      report_date: r.report_date,
      employeeName: emp ? `${emp.first_name} ${emp.last_name}`.trim() : "—",
      work_description: r.work_description,
      hours_worked: Number(r.hours_worked ?? 0),
      status: r.status,
    };
  });

  return (
    <AppShell
      title={project.name}
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <ProjectDetailClient
        project={{
          ...project,
          budget: project.budget != null ? Number(project.budget) : null,
        }}
        sites={(sitesRes.data ?? []).map((s) => ({
          ...s,
          latitude: s.latitude != null ? Number(s.latitude) : null,
          longitude: s.longitude != null ? Number(s.longitude) : null,
        }))}
        assignedEmployees={assignedEmployees}
        availableEmployees={availableEmployees}
        attendance={attendance}
        tasks={tasksRes.data ?? []}
        reports={reports}
      />
    </AppShell>
  );
}
