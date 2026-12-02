import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString } from "@/lib/calculations/attendance";
import { PayrollClient } from "@/features/payroll/payroll-client";
import { normalizePayrollRecord, type PayrollPeriod, type PayrollRecordRow } from "@/features/payroll/types";

export const instant = false;

export default async function PayrollPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();
  const defaultMonth = getSkopjeDateString().slice(0, 7);

  const [periodsRes, recordsRes] = await Promise.all([
    supabase
      .from("payroll_periods")
      .select("id, period_month, status, approved_at, locked_at, notes")
      .eq("company_id", ctx.companyId)
      .order("period_month", { ascending: false })
      .limit(24),
    supabase
      .from("payroll_records")
      .select("*, employees(first_name, last_name, employee_code)")
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  const periods = (periodsRes.data ?? []) as PayrollPeriod[];
  const records = ((recordsRes.data ?? []) as PayrollRecordRow[]).map(normalizePayrollRecord);

  return (
    <AppShell
      title="Платен список"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <PayrollClient periods={periods} records={records} defaultMonth={defaultMonth} />
    </AppShell>
  );
}
