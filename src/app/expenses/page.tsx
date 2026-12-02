import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString } from "@/lib/calculations/attendance";
import { ExpensesClient, type ExpenseItem } from "@/features/expenses/expenses-client";

export const instant = false;

export default async function ExpensesPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();
  const defaultMonth = getSkopjeDateString().slice(0, 7);

  const [expensesRes, projectsRes, sitesRes, suppliersRes] = await Promise.all([
    supabase
      .from("expenses")
      .select("*, projects(name), construction_sites(name), suppliers(name)")
      .eq("company_id", ctx.companyId)
      .order("expense_date", { ascending: false })
      .limit(500),
    supabase.from("projects").select("id, name").eq("company_id", ctx.companyId).order("name"),
    supabase
      .from("construction_sites")
      .select("id, project_id, name")
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("name"),
    supabase.from("suppliers").select("id, name").eq("company_id", ctx.companyId).order("name"),
  ]);

  const expenses: ExpenseItem[] = await Promise.all(
    (expensesRes.data ?? []).map(async (row) => {
      const project = Array.isArray(row.projects) ? row.projects[0] : row.projects;
      const site = Array.isArray(row.construction_sites) ? row.construction_sites[0] : row.construction_sites;
      const supplier = Array.isArray(row.suppliers) ? row.suppliers[0] : row.suppliers;
      let receiptUrl: string | null = null;
      if (row.receipt_path) {
        const { data } = await supabase.storage
          .from("expense-receipts")
          .createSignedUrl(row.receipt_path, 3600);
        receiptUrl = data?.signedUrl ?? null;
      }
      return {
        id: row.id,
        expense_date: row.expense_date,
        category: row.category,
        amount: Number(row.amount || 0),
        description: row.description,
        project_id: row.project_id,
        site_id: row.site_id,
        supplier_id: row.supplier_id,
        receipt_path: row.receipt_path,
        receipt_url: receiptUrl,
        project_name: project?.name ?? null,
        site_name: site?.name ?? null,
        supplier_name: supplier?.name ?? null,
      };
    }),
  );

  return (
    <AppShell
      title="Трошоци"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <ExpensesClient
        expenses={expenses}
        projects={projectsRes.data ?? []}
        sites={sitesRes.data ?? []}
        suppliers={suppliersRes.data ?? []}
        companyId={ctx.companyId}
        defaultMonth={defaultMonth}
      />
    </AppShell>
  );
}
