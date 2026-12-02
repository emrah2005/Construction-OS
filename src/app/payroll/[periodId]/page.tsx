import { notFound } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { PayrollDocument } from "@/features/payroll/payroll-document";
import { PrintButton } from "@/features/payroll/print-button";
import { PayrollPdfButton } from "@/features/payroll/payroll-pdf-button";
import { payrollMonthLabel } from "@/features/payroll/format";
import { normalizePayrollRecord, type PayrollPeriod, type PayrollRecordRow } from "@/features/payroll/types";

export const instant = false;

export default async function PayrollDocumentPage({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  const ctx = await requireManager();
  const { periodId } = await params;
  const supabase = await createClient();

  const { data: period } = await supabase
    .from("payroll_periods")
    .select("id, period_month, status, approved_at, locked_at, notes")
    .eq("id", periodId)
    .eq("company_id", ctx.companyId)
    .maybeSingle();

  if (!period) notFound();

  const { data: recordsRes } = await supabase
    .from("payroll_records")
    .select("*, employees(first_name, last_name, employee_code)")
    .eq("period_id", periodId)
    .eq("company_id", ctx.companyId);

  const records = ((recordsRes ?? []) as PayrollRecordRow[])
    .map(normalizePayrollRecord)
    .sort((a, b) => a.employee_code.localeCompare(b.employee_code));

  return (
    <AppShell
      title={`Плати ${payrollMonthLabel(period.period_month)}`}
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <div className="mb-4 flex justify-end gap-2 print:hidden">
        <PayrollPdfButton
          companyName={ctx.companyName}
          periodMonth={period.period_month.slice(0, 7)}
          records={records}
        />
        <PrintButton />
      </div>
      <PayrollDocument
        companyName={ctx.companyName}
        period={period as PayrollPeriod}
        records={records}
      />
    </AppShell>
  );
}
