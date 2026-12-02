import { connection } from "next/server";
import Link from "next/link";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString, formatMinutesAsHours } from "@/lib/calculations/attendance";
import { calculatePeriodPayroll, formatMkd, type DailyRateSnapshot } from "@/lib/calculations/payroll";
import { Badge, Card } from "@/components/ui/primitives";

export const instant = false;

function shiftMonth(month: string, delta: number): string {
  const [year, mon] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, mon - 1 + delta, 1));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
}

export default async function MySalaryPage({
  searchParams,
}: {
  searchParams: Promise<{ month?: string }>;
}) {
  await connection();
  const ctx = await requireUser();
  const params = await searchParams;
  const currentMonth = getSkopjeDateString().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(params.month ?? "") ? (params.month as string) : currentMonth;
  const supabase = await createClient();

  if (!ctx.employeeId) {
    return (
      <AppShell title="Моја плата" user={{ fullName: ctx.fullName, email: ctx.email, role: ctx.role, companyName: ctx.companyName }}>
        <Card className="p-6 text-sm text-slate-500">
          {ctx.role === "WORKER"
            ? "Вашата работничка евиденција не е поврзана. Контактирајте го сопственикот."
            : "Платата за вработени се гледа во модулот Платен список."}
        </Card>
      </AppShell>
    );
  }

  const [year, mon] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  const start = `${month}-01`;
  const end = `${month}-${String(lastDay).padStart(2, "0")}`;
  const today = getSkopjeDateString();

  const [settingsRes, ratesRes, attendanceRes] = await Promise.all([
    supabase
      .from("company_settings")
      .select("standard_hours_per_day, overtime_threshold_hours, overtime_multiplier")
      .eq("company_id", ctx.companyId)
      .maybeSingle(),
    supabase
      .from("employee_salary_rates")
      .select("method, daily_rate, hourly_rate, monthly_rate, overtime_multiplier, effective_from, effective_to")
      .eq("company_id", ctx.companyId)
      .eq("employee_id", ctx.employeeId)
      .lte("effective_from", end)
      .or(`effective_to.is.null,effective_to.gte.${start}`)
      .order("effective_from", { ascending: false }),
    supabase
      .from("attendance")
      .select("work_date, eligible_minutes, status, approved")
      .eq("company_id", ctx.companyId)
      .eq("employee_id", ctx.employeeId)
      .eq("status", "CLOCKED_OUT")
      .gte("work_date", start)
      .lte("work_date", end)
      .order("work_date", { ascending: true }),
  ]);

  const settings = settingsRes.data;
  const rates = ratesRes.data ?? [];
  const attendance = attendanceRes.data ?? [];

  const minutesByDate = new Map<string, number>();
  let totalMinutes = 0;
  let todayMinutes = 0;
  for (const row of attendance) {
    const minutes = Math.max(0, Number(row.eligible_minutes || 0));
    if (!row.work_date || minutes <= 0) continue;
    minutesByDate.set(row.work_date, (minutesByDate.get(row.work_date) ?? 0) + minutes);
    totalMinutes += minutes;
    if (row.work_date === today) todayMinutes += minutes;
  }

  const dailyRates = rates.filter((rate) => rate.method === "DAILY" && rate.daily_rate != null);
  const hourlyRates = rates.filter((rate) => rate.method === "HOURLY" && rate.hourly_rate != null);
  const monthlyRates = rates.filter((rate) => rate.method === "MONTHLY" && rate.monthly_rate != null);

  let methodLabel = "";
  let rateLabel = "";
  let estimatedGross: number | null = null;
  let dailyBreakdown: Array<{ workDate: string; workedHours: number; totalDayPayMkd: number; hasMissingRate: boolean }> = [];

  if (dailyRates.length > 0) {
    methodLabel = "Дневница";
    const snapshots: DailyRateSnapshot[] = dailyRates.map((rate) => ({
      dailyRateMkd: Number(rate.daily_rate),
      standardHoursPerDay: Number(settings?.standard_hours_per_day ?? 8),
      overtimeThresholdHours: Number(settings?.overtime_threshold_hours ?? 8),
      overtimeMultiplier: Number(rate.overtime_multiplier ?? settings?.overtime_multiplier ?? 1),
      effectiveFrom: rate.effective_from,
      effectiveTo: rate.effective_to,
    }));
    const payroll = calculatePeriodPayroll({
      days: Array.from(minutesByDate.entries()).map(([workDate, approvedMinutes]) => ({ workDate, approvedMinutes })),
      rates: snapshots,
    });
    estimatedGross = payroll.grossMkd;
    dailyBreakdown = payroll.dailyBreakdown.map((day) => ({
      workDate: day.workDate,
      workedHours: day.workedHours,
      totalDayPayMkd: day.totalDayPayMkd,
      hasMissingRate: day.hasMissingRate,
    }));
    const latest = dailyRates[0];
    rateLabel = formatMkd(Number(latest.daily_rate), "mk");
  } else if (hourlyRates.length > 0) {
    methodLabel = "Часовна стапка";
    const latest = hourlyRates[0];
    rateLabel = `${formatMkd(Number(latest.hourly_rate), "mk")} / час`;
    estimatedGross = Math.round(((totalMinutes / 60) * Number(latest.hourly_rate)) * 100) / 100;
  } else if (monthlyRates.length > 0) {
    methodLabel = "Месечна стапка";
    const latest = monthlyRates[0];
    rateLabel = formatMkd(Number(latest.monthly_rate), "mk");
    estimatedGross = Number(latest.monthly_rate);
  }

  const rows = dailyBreakdown.length
    ? dailyBreakdown.map((day) => ({
        date: day.workDate,
        minutes: Math.round(day.workedHours * 60),
        pay: day.totalDayPayMkd,
        missingRate: day.hasMissingRate,
      }))
    : Array.from(minutesByDate.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([date, minutes]) => ({ date, minutes, pay: null as number | null, missingRate: false }));

  const prevMonth = shiftMonth(month, -1);
  const nextMonth = shiftMonth(month, 1);

  return (
    <AppShell
      title="Моја плата"
      user={{ fullName: ctx.fullName, email: ctx.email, role: ctx.role, companyName: ctx.companyName }}
    >
      <div className="space-y-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">Моја плата</h2>
            <p className="mt-1 text-sm text-slate-500">
              Проценета заработка од часови. Конечната плата ја одобрува менаџерот.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link href={`/my-salary?month=${prevMonth}`} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
              ← {prevMonth}
            </Link>
            <Link href="/my-salary" className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
              Овој месец
            </Link>
            <Link href={`/my-salary?month=${nextMonth}`} className="rounded-lg border border-slate-200 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200">
              {nextMonth} →
            </Link>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-400">Часови овој месец</p>
            <p className="mt-2 text-2xl font-bold text-[#07172B] dark:text-white">{formatMinutesAsHours(totalMinutes)}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-400">Денес</p>
            <p className="mt-2 text-2xl font-bold text-[#07172B] dark:text-white">{formatMinutesAsHours(todayMinutes)}</p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-400">Проценета бруто плата</p>
            <p className="mt-2 text-2xl font-bold text-[#07172B] dark:text-white">
              {estimatedGross == null ? "—" : formatMkd(estimatedGross, "mk")}
            </p>
          </Card>
          <Card className="p-5">
            <p className="text-xs font-semibold uppercase text-slate-400">Стапка</p>
            <p className="mt-2 text-lg font-bold text-[#07172B] dark:text-white">{methodLabel || "—"}</p>
            <p className="text-sm text-slate-500">{rateLabel || "Нема поставена стапка"}</p>
          </Card>
        </div>

        <Card>
          <div className="border-b border-slate-200 px-5 py-4 dark:border-slate-800">
            <h3 className="font-bold text-[#07172B] dark:text-white">Дневна разложба</h3>
          </div>
          {rows.length === 0 ? (
            <p className="p-5 text-sm text-slate-500">Нема одобрени часови за {month}.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {rows.map((row) => (
                <div key={row.date} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div>
                    <p className="font-semibold text-[#07172B] dark:text-white">{row.date}</p>
                    <p className="text-xs text-slate-500">{formatMinutesAsHours(row.minutes)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    {row.missingRate && <Badge tone="warning">Нема стапка</Badge>}
                    <p className="font-bold text-[#07172B] dark:text-white">
                      {row.pay == null ? "—" : formatMkd(row.pay, "mk")}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </AppShell>
  );
}
