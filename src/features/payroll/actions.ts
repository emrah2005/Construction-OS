"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext } from "@/lib/permissions/auth";

export async function createPayrollPeriodAction(month: string) {
  try {
    const ctx = await assertManagerContext();
    if (!/^\d{4}-\d{2}$/.test(month)) {
      return { error: "Invalid month" };
    }

    const supabase = await createClient();
    const periodMonth = `${month}-01`;
    const { data: existing } = await supabase
      .from("payroll_periods")
      .select("id")
      .eq("company_id", ctx.companyId)
      .eq("period_month", periodMonth)
      .maybeSingle();

    if (existing) {
      revalidatePath("/payroll");
      return { success: true, id: existing.id, existing: true };
    }

    const { data, error } = await supabase
      .from("payroll_periods")
      .insert({
        company_id: ctx.companyId,
        period_month: periodMonth,
        status: "DRAFT",
      })
      .select("id")
      .single();

    if (error) return { error: error.message };

    revalidatePath("/payroll");
    return { success: true, id: data.id };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to create payroll period" };
  }
}

export async function generatePayrollAction(periodId: string) {
  try {
    await assertManagerContext();
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("generate_payroll_for_period", {
      p_period_id: periodId,
      p_employee_ids: null,
    });

    if (error) return { error: error.message };

    revalidatePath("/payroll");
    revalidatePath(`/payroll/${periodId}`);
    return { success: true, count: data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to generate payroll" };
  }
}

export async function approvePayrollPeriodAction(periodId: string) {
  try {
    await assertManagerContext();
    const supabase = await createClient();
    const { error } = await supabase.rpc("approve_payroll_period", {
      p_period_id: periodId,
    });

    if (error) return { error: error.message };

    revalidatePath("/payroll");
    revalidatePath(`/payroll/${periodId}`);
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to approve payroll" };
  }
}
