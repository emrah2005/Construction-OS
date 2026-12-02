"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "@/i18n/client";
import { AlertBanner, Badge, Button, Card, inputClass, labelClass, statusTone } from "@/components/ui/primitives";
import { approvePayrollPeriodAction, createPayrollPeriodAction, generatePayrollAction } from "./actions";
import { formatMoney, payrollMonthLabel } from "./format";
import type { PayrollPeriod, PayrollRecord } from "./types";

export function PayrollClient({
  periods,
  records,
  defaultMonth,
}: {
  periods: PayrollPeriod[];
  records: PayrollRecord[];
  defaultMonth: string;
}) {
  const router = useRouter();
  const { locale } = usePreferences();
  const [month, setMonth] = useState(defaultMonth);
  const [selectedPeriodId, setSelectedPeriodId] = useState(periods[0]?.id ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const activePeriodId = periods.some((p) => p.id === selectedPeriodId)
    ? selectedPeriodId
    : periods[0]?.id ?? "";
  const activePeriod = periods.find((p) => p.id === activePeriodId) ?? null;
  const periodRecords = records.filter((r) => r.period_id === activePeriodId);

  async function run(action: () => Promise<{ error?: string; success?: boolean; id?: string; count?: number }>) {
    setBusy(true);
    setError("");
    setSuccess("");
    const res = await action();
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return null;
    }
    router.refresh();
    return res;
  }

  async function handleCreatePeriod() {
    const res = await run(() => createPayrollPeriodAction(month));
    if (res?.id) setSelectedPeriodId(res.id);
    if (res) {
      setSuccess(locale === "mk" ? "Периодот е подготвен." : "Period ready.");
    }
  }

  async function handleGenerate() {
    if (!activePeriodId) return;
    const res = await run(() => generatePayrollAction(activePeriodId));
    if (res) {
      setSuccess(
        locale === "mk"
          ? `Платата е пресметана (${res.count ?? 0} вработени).`
          : `Payroll calculated (${res.count ?? 0} employees).`,
      );
    }
  }

  async function handleApprove() {
    if (!activePeriodId) return;
    const res = await run(() => approvePayrollPeriodAction(activePeriodId));
    if (res) {
      setSuccess(locale === "mk" ? "Платниот период е одобрен и заклучен." : "Payroll period approved.");
    }
  }

  const totals = periodRecords.reduce(
    (acc, r) => ({
      days: acc.days + Number(r.worked_days || 0),
      hours: acc.hours + Number(r.worked_hours || 0),
      overtime: acc.overtime + Number(r.overtime_hours || 0),
      gross: acc.gross + Number(r.gross_amount || 0),
      net: acc.net + Number(r.net_amount || 0),
      paid: acc.paid + Number(r.paid_amount || 0),
    }),
    { days: 0, hours: 0, overtime: 0, gross: 0, net: 0, paid: 0 },
  );

  return (
    <div className="space-y-5">
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card className="p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="grid flex-1 gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Период" : "Period"}
              <select
                value={activePeriodId}
                onChange={(e) => setSelectedPeriodId(e.target.value)}
                className={inputClass}
              >
                {periods.length === 0 && <option value="">{locale === "mk" ? "Нема периоди" : "No periods"}</option>}
                {periods.map((p) => (
                  <option key={p.id} value={p.id}>
                    {payrollMonthLabel(p.period_month)} · {p.status}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Нов месец" : "New month"}
              <input
                type="month"
                value={month}
                onChange={(e) => setMonth(e.target.value)}
                className={inputClass}
              />
            </label>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" onClick={handleCreatePeriod} disabled={busy || !month}>
              {locale === "mk" ? "Креирај период" : "Create Period"}
            </Button>
            <Button variant="cyan" onClick={handleGenerate} disabled={busy || !activePeriod || activePeriod.status === "APPROVED"}>
              {locale === "mk" ? "Пресметај плата" : "Calculate Payroll"}
            </Button>
            <Button onClick={handleApprove} disabled={busy || !activePeriod || activePeriod.status !== "DRAFT" || periodRecords.length === 0}>
              {locale === "mk" ? "Одобри и заклучи" : "Approve & Lock"}
            </Button>
            <Button
              variant="secondary"
              onClick={() => activePeriodId && router.push(`/payroll/${activePeriodId}`)}
              disabled={!activePeriodId}
            >
              {locale === "mk" ? "Документ" : "Document"}
            </Button>
          </div>
        </div>

        {activePeriod && (
          <div className="mt-4 flex items-center gap-3 text-sm text-slate-500">
            <Badge tone={statusTone(activePeriod.status)}>{activePeriod.status}</Badge>
            <span>
              {locale === "mk" ? "Месец" : "Month"}: {payrollMonthLabel(activePeriod.period_month)}
            </span>
            {activePeriod.approved_at && (
              <span>
                {locale === "mk" ? "Одобрено" : "Approved"}: {activePeriod.approved_at.slice(0, 10)}
              </span>
            )}
          </div>
        )}
      </Card>

      <Card className="overflow-hidden">
        {periodRecords.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-400">
            {locale === "mk"
              ? "Нема пресметани плати за избраниот период. Креирајте период и пресметајте ја платата."
              : "No payroll records for the selected period. Create a period and calculate payroll."}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1100px] text-xs">
              <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800/60 dark:text-slate-300">
                <tr>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Вработен" : "Employee"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Дена" : "Days"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Часови" : "Hours"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "ОТ" : "OT"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Дневница" : "Daily rate"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Основна" : "Base"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "ОТ износ" : "OT pay"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Бонуси" : "Bonuses"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Одбијања" : "Deductions"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Аванси" : "Advances"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Бруто" : "Gross"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Нето" : "Net"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Исплатено" : "Paid"}</th>
                  <th className="px-3 py-2 font-semibold">{locale === "mk" ? "Статус" : "Status"}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {periodRecords.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40">
                    <td className="px-3 py-2">
                      <p className="font-semibold text-[#07172B] dark:text-white">{r.employee_name}</p>
                      <p className="text-[11px] text-slate-400">{r.employee_code}</p>
                    </td>
                    <td className="px-3 py-2">{Number(r.worked_days || 0)}</td>
                    <td className="px-3 py-2">{Number(r.worked_hours || 0).toFixed(2)}</td>
                    <td className="px-3 py-2">{Number(r.overtime_hours || 0).toFixed(2)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.daily_rate_snapshot || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.base_amount || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.overtime_amount || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.bonuses_amount || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.deductions_amount || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.advances_amount || 0), locale)}</td>
                    <td className="px-3 py-2 font-semibold">{formatMoney(Number(r.gross_amount || 0), locale)}</td>
                    <td className="px-3 py-2 font-semibold">{formatMoney(Number(r.net_amount || 0), locale)}</td>
                    <td className="px-3 py-2">{formatMoney(Number(r.paid_amount || 0), locale)}</td>
                    <td className="px-3 py-2"><Badge tone={statusTone(r.status)}>{r.status}</Badge></td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold dark:bg-slate-800/60">
                  <td className="px-3 py-2">{locale === "mk" ? "Вкупно" : "Total"}</td>
                  <td className="px-3 py-2">{totals.days}</td>
                  <td className="px-3 py-2">{totals.hours.toFixed(2)}</td>
                  <td className="px-3 py-2">{totals.overtime.toFixed(2)}</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">—</td>
                  <td className="px-3 py-2">{formatMoney(totals.gross, locale)}</td>
                  <td className="px-3 py-2">{formatMoney(totals.net, locale)}</td>
                  <td className="px-3 py-2">{formatMoney(totals.paid, locale)}</td>
                  <td className="px-3 py-2">—</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
