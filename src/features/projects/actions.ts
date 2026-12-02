"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext } from "@/lib/permissions/auth";
import { projectSchema, siteSchema } from "@/lib/validations/schemas";

export async function saveProjectAction(
  formData: Record<string, unknown>,
  projectId?: string,
) {
  try {
    const ctx = await assertManagerContext();
    const parsed = projectSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid project data" };
    }

    const v = parsed.data;
    const supabase = await createClient();
    const payload = {
      name: v.name,
      code: v.code,
      description: v.description || null,
      client: v.client || null,
      address: v.address || null,
      status: v.status,
      start_date: v.start_date || null,
      expected_end_date: v.expected_end_date || null,
      budget: v.budget ?? null,
      progress: v.progress ?? 0,
    };

    if (projectId) {
      const { error } = await supabase
        .from("projects")
        .update(payload)
        .eq("id", projectId)
        .eq("company_id", ctx.companyId);
      if (error) return { error: error.message };
      revalidatePath(`/projects/${projectId}`);
    } else {
      const { error } = await supabase
        .from("projects")
        .insert({ ...payload, company_id: ctx.companyId });
      if (error) return { error: error.message };
    }

    revalidatePath("/projects");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save project" };
  }
}

export async function saveSiteAction(
  formData: Record<string, unknown>,
  siteId?: string,
) {
  try {
    const ctx = await assertManagerContext();
    const parsed = siteSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid site data" };
    }

    const v = parsed.data;
    const supabase = await createClient();

    const payload = {
      project_id: v.project_id,
      name: v.name,
      address: v.address || null,
      latitude: v.latitude ?? null,
      longitude: v.longitude ?? null,
      instructions: v.instructions || null,
    };

    if (siteId) {
      const { error } = await supabase
        .from("construction_sites")
        .update(payload)
        .eq("id", siteId)
        .eq("company_id", ctx.companyId);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase
        .from("construction_sites")
        .insert({ ...payload, company_id: ctx.companyId, active: true });
      if (error) return { error: error.message };
    }

    revalidatePath(`/projects/${v.project_id}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save site" };
  }
}

export async function assignProjectWorkerAction(projectId: string, employeeId: string) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();

    const { error } = await supabase.from("project_members").upsert(
      {
        company_id: ctx.companyId,
        project_id: projectId,
        employee_id: employeeId,
        role: "MEMBER",
      },
      { onConflict: "project_id,employee_id" },
    );

    if (error) return { error: error.message };
    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/employees");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to assign worker" };
  }
}

export async function removeProjectWorkerAction(projectId: string, employeeId: string) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("project_members")
      .delete()
      .eq("project_id", projectId)
      .eq("employee_id", employeeId)
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };
    revalidatePath(`/projects/${projectId}`);
    revalidatePath("/employees");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to remove worker" };
  }
}
