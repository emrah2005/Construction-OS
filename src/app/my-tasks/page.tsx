import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { TasksClient, type TaskListItem } from "@/features/tasks/tasks-client";

export const instant = false;

export default async function MyTasksPage() {
  await connection();
  const ctx = await requireUser();
  const supabase = await createClient();

  const assignmentRes = ctx.employeeId
    ? await supabase
        .from("task_assignments")
        .select("task_id")
        .eq("company_id", ctx.companyId)
        .eq("employee_id", ctx.employeeId)
    : { data: [] as Array<{ task_id: string }> };

  const taskIds = (assignmentRes.data ?? []).map((a) => a.task_id);

  const tasksRes =
    taskIds.length > 0
      ? await supabase
          .from("tasks")
          .select("id, title, description, project_id, site_id, priority, status, deadline, supervisor_name, supervisor_phone, projects(name)")
          .in("id", taskIds)
          .eq("company_id", ctx.companyId)
          .order("created_at", { ascending: false })
      : null;

  const tasks: TaskListItem[] = (tasksRes?.data ?? []).map((t) => {
    const proj = Array.isArray(t.projects) ? t.projects[0] : t.projects;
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
      assignee_ids: ctx.employeeId ? [ctx.employeeId] : [],
      assignee_names: [ctx.fullName],
    };
  });

  return (
    <AppShell
      title="Мои задачи"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <TasksClient
        tasks={tasks}
        projects={[]}
        sites={[]}
        employees={[]}
        isManager={false}
      />
    </AppShell>
  );
}
