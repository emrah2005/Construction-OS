"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { getCurrentUserContext } from "@/lib/permissions/auth";
import { dailyReportSchema } from "@/lib/validations/schemas";

export async function submitDailyReportAction(input: Record<string, unknown>) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };
    if (!ctx.employeeId) {
      return { error: "Employee profile is required to submit a daily report" };
    }

    const parsed = dailyReportSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid daily report" };
    }

    const v = parsed.data;
    const supabase = await createClient();
    const payload = {
      company_id: ctx.companyId,
      employee_id: ctx.employeeId,
      project_id: v.project_id,
      site_id: v.site_id || null,
      report_date: v.report_date,
      work_description: v.work_description,
      completed_tasks: v.completed_tasks,
      problems: v.problems || null,
      notes: v.notes || null,
      hours_worked: v.hours_worked,
      status: "SUBMITTED",
    };

    const { data: existing } = await supabase
      .from("daily_reports")
      .select("id, status")
      .eq("company_id", ctx.companyId)
      .eq("employee_id", ctx.employeeId)
      .eq("report_date", v.report_date)
      .maybeSingle();

    if (existing?.status === "APPROVED") {
      return { error: "Approved daily report cannot be edited" };
    }

    if (existing) {
      const { error } = await supabase
        .from("daily_reports")
        .update(payload)
        .eq("id", existing.id)
        .eq("company_id", ctx.companyId);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase.from("daily_reports").insert(payload);
      if (error) {
        if (error.code === "23505") {
          return { error: "A daily report already exists for this date" };
        }
        return { error: error.message };
      }
    }

    revalidatePath("/worker/reports/new");
    revalidatePath("/worker/reports");
    revalidatePath("/reports");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save daily report" };
  }
}
