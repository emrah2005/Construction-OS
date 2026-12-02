import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { TasksClient, type TaskListItem } from "@/features/tasks/tasks-client";

export const instant = false;

export default async function TasksPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>;
}) {
  await connection();
  const ctx = await requireManager();
  const params = await searchParams;
  const initialSearch = params.search ?? "";
  const supabase = await createClient();

  const [tasksRes, assignRes, projRes, siteRes, empRes] = await Promise.all([
    supabase
      .from("tasks")
      .select("id, title, description, project_id, site_id, priority, status, deadline, supervisor_name, supervisor_phone, projects(name)")
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_assignments")
      .select("task_id, employee_id, employees(first_name, last_name)")
      .eq("company_id", ctx.companyId),
    supabase.from("projects").select("id, name").eq("company_id", ctx.companyId).order("name"),
    supabase
      .from("construction_sites")
      .select("id, project_id, name")
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("name"),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_code")
      .eq("company_id", ctx.companyId)
      .eq("employment_status", "ACTIVE")
      .order("first_name"),
  ]);

  const assigneesByTask = new Map<string, { ids: string[]; names: string[] }>();
  for (const row of assignRes.data ?? []) {
    const emp = Array.isArray(row.employees) ? row.employees[0] : row.employees;
    const entry = assigneesByTask.get(row.task_id) ?? { ids: [], names: [] };
    entry.ids.push(row.employee_id);
    if (emp) entry.names.push(`${emp.first_name} ${emp.last_name}`.trim());
    assigneesByTask.set(row.task_id, entry);
  }

  const tasks: TaskListItem[] = (tasksRes.data ?? []).map((t) => {
    const proj = Array.isArray(t.projects) ? t.projects[0] : t.projects;
    const assigned = assigneesByTask.get(t.id);
    return {
      id: t.id,
      title: t.title,
      description: t.description,
      project_id: t.project_id,
      project_name: proj?.name ?? null,
      site_id: t.site_id,
      priority: t.priority,
      status: t.status,
      deadline: t.deadline,
      supervisor_name: t.supervisor_name,
      supervisor_phone: t.supervisor_phone,
      assignee_ids: assigned?.ids ?? [],
      assignee_names: assigned?.names ?? [],
    };
  });

  return (
    <AppShell
      title="Задачи"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <TasksClient
        tasks={tasks}
        projects={projRes.data ?? []}
        sites={siteRes.data ?? []}
        employees={empRes.data ?? []}
        isManager
        initialSearch={initialSearch}
      />
    </AppShell>
  );
}
