"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext } from "@/lib/permissions/auth";
import { expenseSchema } from "@/lib/validations/schemas";

export async function saveExpenseAction(
  formData: {
    project_id?: string;
    site_id?: string;
    supplier_id?: string;
    category: "MATERIALS" | "FUEL" | "MACHINE_SERVICE" | "OTHER";
    amount: number;
    expense_date: string;
    description?: string;
    receipt_path?: string;
  },
  expenseId?: string,
) {
  try {
    const ctx = await assertManagerContext();
    const parsed = expenseSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid expense data" };
    }

    const v = parsed.data;
    const supabase = await createClient();

    if (v.site_id && v.project_id) {
      const { data: site } = await supabase
        .from("construction_sites")
        .select("id")
        .eq("id", v.site_id)
        .eq("project_id", v.project_id)
        .eq("company_id", ctx.companyId)
        .maybeSingle();
      if (!site) return { error: "Selected site does not belong to the project" };
    }

    const payload = {
      project_id: v.project_id || null,
      site_id: v.site_id || null,
      supplier_id: v.supplier_id || null,
      category: v.category,
      amount: v.amount,
      expense_date: v.expense_date,
      description: v.description || null,
      receipt_path: v.receipt_path || null,
      updated_at: new Date().toISOString(),
    };

    if (expenseId) {
      const { error } = await supabase
        .from("expenses")
        .update(payload)
        .eq("id", expenseId)
        .eq("company_id", ctx.companyId);
      if (error) return { error: error.message };
    } else {
      const { error } = await supabase.from("expenses").insert({
        company_id: ctx.companyId,
        submitted_by: ctx.userId,
        approved_by: ctx.userId,
        status: "APPROVED",
        ...payload,
      });
      if (error) return { error: error.message };
    }

    revalidatePath("/expenses");
    revalidatePath("/analytics");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save expense" };
  }
}

export async function deleteExpenseAction(expenseId: string) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();
    const { error } = await supabase
      .from("expenses")
      .delete()
      .eq("id", expenseId)
      .eq("company_id", ctx.companyId);
    if (error) return { error: error.message };

    revalidatePath("/expenses");
    revalidatePath("/analytics");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to delete expense" };
  }
}
