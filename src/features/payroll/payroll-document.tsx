import { Badge } from "@/components/ui/primitives";
import { formatMoney, payrollMonthLabel } from "./format";
import type { PayrollPeriod, PayrollRecord } from "./types";

export function PayrollDocument({
  companyName,
  period,
  records,
}: {
  companyName: string;
  period: PayrollPeriod;
  records: PayrollRecord[];
}) {
  const totals = records.reduce(
    (acc, r) => ({
      days: acc.days + r.worked_days,
      hours: acc.hours + r.worked_hours,
      overtime: acc.overtime + r.overtime_hours,
      gross: acc.gross + r.gross_amount,
      net: acc.net + r.net_amount,
      paid: acc.paid + r.paid_amount,
    }),
    { days: 0, hours: 0, overtime: 0, gross: 0, net: 0, paid: 0 },
  );

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-slate-200 bg-white p-6 print:border-black print:shadow-none dark:border-slate-800 dark:bg-slate-900">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">{companyName}</p>
            <h1 className="mt-1 text-2xl font-bold text-[#07172B] dark:text-white">Платен список</h1>
            <p className="mt-1 text-sm text-slate-500">
              Период: {payrollMonthLabel(period.period_month)} · Статус: {period.status}
            </p>
          </div>
          <Badge tone={period.status === "APPROVED" ? "success" : "warning"}>{period.status}</Badge>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Дена", totals.days.toFixed(0)],
            ["Часови", totals.hours.toFixed(2)],
            ["ОТ часови", totals.overtime.toFixed(2)],
            ["Бруто", formatMoney(totals.gross)],
            ["Нето", formatMoney(totals.net)],
            ["Исплатено", formatMoney(totals.paid)],
          ].map(([label, value]) => (
            <div key={label} className="rounded-lg bg-slate-50 p-3 dark:bg-slate-800/60">
              <p className="text-[11px] uppercase tracking-wide text-slate-400">{label}</p>
              <p className="mt-1 text-sm font-bold text-[#07172B] dark:text-white">{value}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white print:border-black dark:border-slate-800 dark:bg-slate-900">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1000px] text-xs">
            <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800/60 dark:text-slate-300">
              <tr>
                <th className="px-3 py-2 font-semibold">Вработен</th>
                <th className="px-3 py-2 font-semibold">Дена</th>
                <th className="px-3 py-2 font-semibold">Часови</th>
                <th className="px-3 py-2 font-semibold">ОТ</th>
                <th className="px-3 py-2 font-semibold">Дневница</th>
                <th className="px-3 py-2 font-semibold">Основна</th>
                <th className="px-3 py-2 font-semibold">ОТ износ</th>
                <th className="px-3 py-2 font-semibold">Бонуси</th>
                <th className="px-3 py-2 font-semibold">Одбијања</th>
                <th className="px-3 py-2 font-semibold">Аванси</th>
                <th className="px-3 py-2 font-semibold">Бруто</th>
                <th className="px-3 py-2 font-semibold">Нето</th>
                <th className="px-3 py-2 font-semibold">Исплатено</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {records.map((r) => (
                <tr key={r.id}>
                  <td className="px-3 py-2">
                    <p className="font-semibold text-[#07172B] dark:text-white">{r.employee_name}</p>
                    <p className="text-[11px] text-slate-400">{r.employee_code}</p>
                  </td>
                  <td className="px-3 py-2">{r.worked_days}</td>
                  <td className="px-3 py-2">{r.worked_hours.toFixed(2)}</td>
                  <td className="px-3 py-2">{r.overtime_hours.toFixed(2)}</td>
                  <td className="px-3 py-2">{formatMoney(r.daily_rate_snapshot ?? 0)}</td>
                  <td className="px-3 py-2">{formatMoney(r.base_amount)}</td>
                  <td className="px-3 py-2">{formatMoney(r.overtime_amount)}</td>
                  <td className="px-3 py-2">{formatMoney(r.bonuses_amount)}</td>
                  <td className="px-3 py-2">{formatMoney(r.deductions_amount)}</td>
                  <td className="px-3 py-2">{formatMoney(r.advances_amount)}</td>
                  <td className="px-3 py-2 font-semibold">{formatMoney(r.gross_amount)}</td>
                  <td className="px-3 py-2 font-semibold">{formatMoney(r.net_amount)}</td>
                  <td className="px-3 py-2">{formatMoney(r.paid_amount)}</td>
                </tr>
              ))}
              {records.length === 0 && (
                <tr>
                  <td colSpan={13} className="px-3 py-8 text-center text-slate-400">
                    Нема податоци за овој период.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {records.some((r) => (r.calculation_snapshot?.days?.length ?? 0) > 0) && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-[#07172B] dark:text-white">Дневен пресек по вработен</h2>
          {records.map((r) => {
            const days = r.calculation_snapshot?.days ?? [];
            if (days.length === 0) return null;
            return (
              <div key={r.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white print:border-black dark:border-slate-800 dark:bg-slate-900">
                <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                  <p className="font-semibold text-[#07172B] dark:text-white">{r.employee_name}</p>
                  <p className="text-xs text-slate-400">{r.employee_code}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-xs">
                    <thead className="bg-slate-50 text-left text-slate-500 dark:bg-slate-800/60 dark:text-slate-300">
                      <tr>
                        <th className="px-3 py-2 font-semibold">Датум</th>
                        <th className="px-3 py-2 font-semibold">Часови</th>
                        <th className="px-3 py-2 font-semibold">Редовни</th>
                        <th className="px-3 py-2 font-semibold">ОТ</th>
                        <th className="px-3 py-2 font-semibold">Дневница</th>
                        <th className="px-3 py-2 font-semibold">Основна</th>
                        <th className="px-3 py-2 font-semibold">ОТ износ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {days.map((day, idx) => (
                        <tr key={`${r.id}-${day.date ?? idx}`}>
                          <td className="px-3 py-2">{day.date ?? "—"}</td>
                          <td className="px-3 py-2">{Number(day.hours ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-2">{Number(day.regular_hours ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-2">{Number(day.overtime_hours ?? 0).toFixed(2)}</td>
                          <td className="px-3 py-2">{formatMoney(Number(day.daily_rate ?? 0))}</td>
                          <td className="px-3 py-2">{formatMoney(Number(day.base_earned ?? 0))}</td>
                          <td className="px-3 py-2">{formatMoney(Number(day.overtime_earned ?? 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
