import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { ProjectsClient, type ProjectListItem } from "@/features/projects/projects-client";

export const instant = false;

export default async function ProjectsPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();

  const [projRes, siteRes, memRes] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, code, description, client, address, status, start_date, expected_end_date, budget, progress")
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false }),
    supabase
      .from("construction_sites")
      .select("project_id")
      .eq("company_id", ctx.companyId)
      .eq("active", true),
    supabase
      .from("project_members")
      .select("project_id")
      .eq("company_id", ctx.companyId),
  ]);

  const siteCounts = new Map<string, number>();
  for (const s of siteRes.data ?? []) {
    siteCounts.set(s.project_id, (siteCounts.get(s.project_id) ?? 0) + 1);
  }
  const memberCounts = new Map<string, number>();
  for (const m of memRes.data ?? []) {
    memberCounts.set(m.project_id, (memberCounts.get(m.project_id) ?? 0) + 1);
  }

  const projects: ProjectListItem[] = (projRes.data ?? []).map((p) => ({
    ...p,
    budget: p.budget != null ? Number(p.budget) : null,
    sites_count: siteCounts.get(p.id) ?? 0,
    members_count: memberCounts.get(p.id) ?? 0,
  }));

  return (
    <AppShell
      title="Проекти"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <ProjectsClient projects={projects} />
    </AppShell>
  );
}
