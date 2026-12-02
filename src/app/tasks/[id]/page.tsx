import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { isManagerRole, requireUser } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { TaskDetailClient } from "@/features/tasks/task-detail-client";

export const instant = false;

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const ctx = await requireUser();
  const { id } = await params;
  const supabase = await createClient();

  const { data: task } = await supabase
    .from("tasks")
    .select("*, projects(name), construction_sites(name)")
    .eq("id", id)
    .eq("company_id", ctx.companyId)
    .maybeSingle();

  if (!task) notFound();

  const [assignRes, commentsRes, photosRes, actRes] = await Promise.all([
    supabase
      .from("task_assignments")
      .select("employees(first_name, last_name)")
      .eq("task_id", id)
      .eq("company_id", ctx.companyId),
    supabase
      .from("task_comments")
      .select("id, body, created_at, profiles(first_name, last_name)")
      .eq("task_id", id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: true }),
    supabase
      .from("task_photos")
      .select("id, storage_path, caption, created_at")
      .eq("task_id", id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("task_activity")
      .select("id, action, created_at, profiles(first_name, last_name)")
      .eq("task_id", id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(30),
  ]);

  const photosWithUrls = await Promise.all(
    (photosRes.data ?? []).map(async (p) => {
      const { data } = await supabase.storage
        .from("task-photos")
        .createSignedUrl(p.storage_path, 3600);
      return {
        id: p.id,
        url: data?.signedUrl || "",
        caption: p.caption,
        created_at: p.created_at,
      };
    }),
  );

  const proj = Array.isArray(task.projects) ? task.projects[0] : task.projects;
  const site = Array.isArray(task.construction_sites)
    ? task.construction_sites[0]
    : task.construction_sites;

  return (
    <AppShell
      title={task.title}
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <TaskDetailClient
        task={{
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          deadline: task.deadline,
          rejection_reason: task.rejection_reason,
          project_name: proj?.name ?? null,
          site_name: site?.name ?? null,
          supervisor_name: task.supervisor_name,
          supervisor_phone: task.supervisor_phone,
          assignees: (assignRes.data ?? [])
            .map((a) => {
              const e = Array.isArray(a.employees) ? a.employees[0] : a.employees;
              return e ? `${e.first_name} ${e.last_name}`.trim() : "";
            })
            .filter(Boolean),
          comments: (commentsRes.data ?? []).map((c) => {
            const p = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
            return {
              id: c.id,
              body: c.body,
              authorName: p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : "User",
              created_at: c.created_at,
            };
          }),
          photos: photosWithUrls.filter((p) => Boolean(p.url)),
          activity: (actRes.data ?? []).map((a) => {
            const p = Array.isArray(a.profiles) ? a.profiles[0] : a.profiles;
            return {
              id: a.id,
              action: a.action,
              actorName: p ? `${p.first_name ?? ""} ${p.last_name ?? ""}`.trim() : "User",
              created_at: a.created_at,
            };
          }),
        }}
        companyId={ctx.companyId}
        employeeId={ctx.employeeId}
        isManager={isManagerRole(ctx.role)}
      />
    </AppShell>
  );
}
