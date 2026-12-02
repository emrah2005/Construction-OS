"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  BriefcaseBusiness,
  CheckCircle2,
  ClipboardList,
  Clock3,
  Radio,
  UserCheck,
  Users,
  WalletCards,
  AlertTriangle,
  CalendarCheck2,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { createClient } from "@/lib/supabase/client";
import { usePreferences } from "@/i18n/client";
import { formatMkd } from "@/lib/calculations/payroll";
import { formatSkopjeDateTime } from "@/lib/calculations/attendance";
import { Card, Badge } from "@/components/ui/primitives";

export interface DashboardMetrics {
  totalEmployees: number;
  activeEmployees: number;
  activeProjects: number;
  todayAttendanceCount: number;
  clockedInNowCount: number;
  pendingTasksCount: number;
  completedTasksCount: number;
  monthlyPayrollTotalMkd: number;
  unpaidSalariesMkd: number;
  chartData: Array<{ date: string; hours: number }>;
  recentActivity: Array<{
    id: string;
    action: string;
    entityType: string;
    createdAt: string;
    actorName: string;
  }>;
  clockedInEmployees: Array<{
    id: string;
    employeeName: string;
    projectName: string;
    clockInAt: string;
    status: string;
  }>;
}

export function DashboardClient({
  initialMetrics,
  companyId,
}: {
  initialMetrics: DashboardMetrics;
  companyId: string;
}) {
  const { locale, t } = usePreferences();
  const [clockedInCount, setClockedInCount] = useState(initialMetrics.clockedInNowCount);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`dashboard-attendance-${companyId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "attendance",
          filter: `company_id=eq.${companyId}`,
        },
        async () => {
          const { count } = await supabase
            .from("attendance")
            .select("id", { count: "exact", head: true })
            .eq("company_id", companyId)
            .in("status", ["CLOCKED_IN", "ON_BREAK"]);
          setClockedInCount(count ?? 0);
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [companyId]);

  const kpiCards = [
    {
      label: t.dashboard.totalEmployees,
      value: String(initialMetrics.totalEmployees),
      sub: `${t.dashboard.activeEmployees}: ${initialMetrics.activeEmployees}`,
      icon: Users,
      accent: "bg-sky-50 text-sky-600 dark:bg-sky-950/60 dark:text-sky-400",
      href: "/employees",
    },
    {
      label: t.dashboard.activeProjects,
      value: String(initialMetrics.activeProjects),
      sub: locale === "mk" ? "Активни градилишта" : "Active construction sites",
      icon: BriefcaseBusiness,
      accent: "bg-violet-50 text-violet-600 dark:bg-violet-950/60 dark:text-violet-400",
      href: "/projects",
    },
    {
      label: t.dashboard.clockedInNow,
      value: String(clockedInCount),
      sub: `${t.dashboard.todayAttendance}: ${initialMetrics.todayAttendanceCount}`,
      icon: Radio,
      accent: "bg-emerald-50 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400",
      href: "/attendance",
    },
    {
      label: t.dashboard.pendingTasks,
      value: String(initialMetrics.pendingTasksCount),
      sub: `${t.dashboard.completedTasks}: ${initialMetrics.completedTasksCount}`,
      icon: ClipboardList,
      accent: "bg-amber-50 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400",
      href: "/tasks",
    },
    {
      label: t.dashboard.monthlyPayroll,
      value: formatMkd(initialMetrics.monthlyPayrollTotalMkd, locale),
      sub: locale === "mk" ? "Тековен месец" : "Current month",
      icon: WalletCards,
      accent: "bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-400",
      href: "/payroll",
    },
    {
      label: t.dashboard.unpaidSalaries,
      value: formatMkd(initialMetrics.unpaidSalariesMkd, locale),
      sub: locale === "mk" ? "Преостанат долг" : "Outstanding balance",
      icon: AlertTriangle,
      accent: "bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400",
      href: "/payroll",
    },
  ];

  const hasChartData = initialMetrics.chartData.some((d) => d.hours > 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{t.dashboard.title}</h2>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t.dashboard.subtitle}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Badge tone="success">
            <UserCheck size={13} />
            {t.dashboard.activeEmployees}: {initialMetrics.activeEmployees}
          </Badge>
          <Badge tone="info">
            <CalendarCheck2 size={13} />
            {t.dashboard.todayAttendance}: {initialMetrics.todayAttendanceCount}
          </Badge>
          <Badge tone="purple">
            <CheckCircle2 size={13} />
            {t.dashboard.completedTasks}: {initialMetrics.completedTasksCount}
          </Badge>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {kpiCards.map((card) => {
          const Icon = card.icon;
          return (
            <Link key={card.label} href={card.href} className="group block">
              <Card className="p-5 transition hover:border-[#28C5F5]">
                <div className="flex items-center justify-between">
                  <span className={`grid size-11 place-items-center rounded-xl ${card.accent}`}>
                    <Icon size={21} />
                  </span>
                  <span className="text-xs font-medium text-slate-400 group-hover:text-[#0B91B6]">
                    {t.common.view} →
                  </span>
                </div>
                <p className="mt-4 text-sm font-medium text-slate-500 dark:text-slate-400">{card.label}</p>
                <p className="mt-1 text-2xl font-bold tracking-tight text-[#07172B] dark:text-white">
                  {card.value}
                </p>
                <p className="mt-1 text-xs text-slate-400">{card.sub}</p>
              </Card>
            </Link>
          );
        })}
      </div>

      {/* Charts + Active Workers + Recent Activity */}
      <div className="grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-[#07172B] dark:text-white">{t.dashboard.attendanceChart}</h3>
            <Clock3 size={18} className="text-slate-400" />
          </div>
          {hasChartData ? (
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={initialMetrics.chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="h" />
                  <Tooltip
                    formatter={(val) => [`${val} h`, locale === "mk" ? "Часови" : "Hours"]}
                  />
                  <Bar dataKey="hours" fill="#28C5F5" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="grid min-h-64 place-items-center rounded-lg border border-dashed border-slate-200 px-6 text-center text-sm text-slate-400 dark:border-slate-800">
              {t.dashboard.noChartData}
            </div>
          )}
        </Card>

        <Card className="p-5">
          <h3 className="mb-4 font-bold text-[#07172B] dark:text-white">{t.dashboard.clockedInNow}</h3>
          {initialMetrics.clockedInEmployees.length > 0 ? (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {initialMetrics.clockedInEmployees.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-[#07172B] dark:text-white">
                      {item.employeeName}
                    </p>
                    <p className="truncate text-xs text-slate-500">{item.projectName}</p>
                  </div>
                  <div className="text-right">
                    <Badge tone={item.status === "ON_BREAK" ? "warning" : "success"}>
                      {item.status === "ON_BREAK"
                        ? t.status.ON_BREAK
                        : t.status.CLOCKED_IN}
                    </Badge>
                    <p className="mt-1 text-[11px] text-slate-400">
                      {formatSkopjeDateTime(item.clockInAt, locale)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid min-h-40 place-items-center rounded-lg border border-dashed border-slate-200 px-4 text-center text-sm text-slate-400 dark:border-slate-800">
              {locale === "mk"
                ? "Моментално нема пријавени работници."
                : "No employees are currently clocked in."}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Activity */}
      <Card className="p-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-bold text-[#07172B] dark:text-white">{t.dashboard.recentActivity}</h3>
          <Link href="/analytics" className="text-xs font-semibold text-[#0B91B6] hover:underline">
            {t.nav.reports} →
          </Link>
        </div>
        {initialMetrics.recentActivity.length > 0 ? (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {initialMetrics.recentActivity.map((act) => (
              <div
                key={act.id}
                className="flex flex-col gap-1 py-3 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-2.5">
                  <Badge tone="info">{act.action}</Badge>
                  <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {act.entityType}
                  </span>
                  <span className="text-xs text-slate-400">· {act.actorName}</span>
                </div>
                <span className="text-xs text-slate-400">
                  {formatSkopjeDateTime(act.createdAt, locale)}
                </span>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid min-h-32 place-items-center rounded-lg border border-dashed border-slate-200 text-sm text-slate-400 dark:border-slate-800">
            {t.dashboard.noActivity}
          </div>
        )}
      </Card>
    </div>
  );
}
