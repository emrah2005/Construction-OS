import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { formatMkd } from "@/lib/calculations/payroll";
import { formatMinutesAsHours, formatSkopjeDateTime } from "@/lib/calculations/attendance";
import { Badge, Card, statusTone } from "@/components/ui/primitives";

export const instant = false;

export default async function EmployeeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const ctx = await requireManager();
  const { id } = await params;
  const supabase = await createClient();

  const { data: employee } = await supabase
    .from("employees")
    .select("*")
    .eq("id", id)
    .eq("company_id", ctx.companyId)
    .maybeSingle();

  if (!employee) notFound();

  const [ratesRes, attRes, taskRes, payrollRes, payRes] = await Promise.all([
    supabase
      .from("employee_salary_rates")
      .select("*")
      .eq("employee_id", id)
      .eq("company_id", ctx.companyId)
      .order("effective_from", { ascending: false }),
    supabase
      .from("attendance")
      .select("id, work_date, clock_in_at, clock_out_at, eligible_minutes, status, approved, projects(name)")
      .eq("employee_id", id)
      .eq("company_id", ctx.companyId)
      .order("clock_in_at", { ascending: false })
      .limit(20),
    supabase
      .from("task_assignments")
      .select("tasks(id, title, status, priority, deadline)")
      .eq("employee_id", id)
      .eq("company_id", ctx.companyId)
      .limit(20),
    supabase
      .from("payroll_records")
      .select("id, worked_days, worked_hours, overtime_hours, net_amount, paid_amount, status, payroll_periods(period_month)")
      .eq("employee_id", id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(12),
    supabase
      .from("salary_payments")
      .select("id, amount, payment_method, payment_date, reference")
      .eq("employee_id", id)
      .eq("company_id", ctx.companyId)
      .order("payment_date", { ascending: false })
      .limit(12),
  ]);

  return (
    <AppShell
      title={`${employee.first_name} ${employee.last_name}`}
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <div className="space-y-6">
        <Link
          href="/employees"
          className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B91B6] hover:underline"
        >
          <ArrowLeft size={16} /> Назад кон вработени
        </Link>

        <Card className="p-6">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-3">
                <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">
                  {employee.first_name} {employee.last_name}
                </h2>
                <Badge tone={statusTone(employee.employment_status)}>
                  {employee.employment_status}
                </Badge>
              </div>
              <p className="mt-1 text-sm text-slate-500">
                {employee.employee_code} · {employee.job_position || "Без позиција"}
              </p>
            </div>
            <Badge tone={employee.profile_id ? "success" : "neutral"}>
              {employee.profile_id ? "Активна најавна сметка" : "Без најавна сметка"}
            </Badge>
          </div>
          <dl className="mt-6 grid gap-4 border-t border-slate-100 pt-5 text-sm sm:grid-cols-2 lg:grid-cols-4 dark:border-slate-800">
            <div>
              <dt className="text-xs text-slate-400">Телефон</dt>
              <dd className="mt-0.5 font-medium">{employee.phone || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Е-пошта</dt>
              <dd className="mt-0.5 font-medium">{employee.email || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Адреса</dt>
              <dd className="mt-0.5 font-medium">{employee.address || "—"}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-400">Датум на вработување</dt>
              <dd className="mt-0.5 font-medium">{employee.employment_start_date || "—"}</dd>
            </div>
          </dl>
        </Card>

        <div className="grid gap-6 lg:grid-cols-2">
          {/* Salary Rate History */}
          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">Историја на дневници</h3>
            {(ratesRes.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-400">Нема поставена дневница.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {(ratesRes.data ?? []).map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold">{formatMkd(Number(r.daily_rate ?? 0))}</p>
                      <p className="text-xs text-slate-400">
                        Прекувремена x{Number(r.overtime_multiplier ?? 1)}
                      </p>
                    </div>
                    <div className="text-right text-xs text-slate-500">
                      <p>Од: {r.effective_from}</p>
                      <p>{r.effective_to ? `До: ${r.effective_to}` : "Тековна"}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          {/* Assigned Tasks */}
          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">Доделени задачи</h3>
            {(taskRes.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-400">Нема доделени задачи.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {(taskRes.data ?? []).map((row, idx) => {
                  const task = Array.isArray(row.tasks) ? row.tasks[0] : row.tasks;
                  if (!task) return null;
                  return (
                    <Link
                      key={task.id ?? idx}
                      href={`/tasks/${task.id}`}
                      className="flex items-center justify-between py-2.5 hover:text-[#0B91B6]"
                    >
                      <span className="font-medium">{task.title}</span>
                      <Badge tone={statusTone(task.status)}>{task.status}</Badge>
                    </Link>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* Attendance History */}
        <Card className="p-5">
          <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">Историја на присутност</h3>
          {(attRes.data ?? []).length === 0 ? (
            <p className="text-sm text-slate-400">Нема записи за присутност.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">Датум</th>
                    <th className="py-2">Проект</th>
                    <th className="py-2">Влез</th>
                    <th className="py-2">Излез</th>
                    <th className="py-2">Работено</th>
                    <th className="py-2">Статус</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {(attRes.data ?? []).map((a) => {
                    const proj = Array.isArray(a.projects) ? a.projects[0] : a.projects;
                    return (
                      <tr key={a.id}>
                        <td className="py-2.5">{a.work_date || "—"}</td>
                        <td className="py-2.5">{proj?.name || "—"}</td>
                        <td className="py-2.5 text-xs">{formatSkopjeDateTime(a.clock_in_at)}</td>
                        <td className="py-2.5 text-xs">{formatSkopjeDateTime(a.clock_out_at)}</td>
                        <td className="py-2.5 font-medium">{formatMinutesAsHours(a.eligible_minutes)}</td>
                        <td className="py-2.5">
                          <Badge tone={a.approved ? "success" : statusTone(a.status)}>
                            {a.approved ? "Одобрено" : a.status}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        {/* Payroll & Payments */}
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">Историја на плати</h3>
            {(payrollRes.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-400">Нема пресметани плати.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {(payrollRes.data ?? []).map((pr) => {
                  const per = Array.isArray(pr.payroll_periods)
                    ? pr.payroll_periods[0]
                    : pr.payroll_periods;
                  return (
                    <div key={pr.id} className="flex items-center justify-between py-2.5">
                      <div>
                        <p className="font-semibold">{per?.period_month?.slice(0, 7) ?? "—"}</p>
                        <p className="text-xs text-slate-500">
                          {pr.worked_days} дена · {pr.worked_hours}ч (прекувр. {pr.overtime_hours}ч)
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-semibold">{formatMkd(Number(pr.net_amount))}</p>
                        <p className="text-xs text-emerald-600">
                          Исплатено: {formatMkd(Number(pr.paid_amount))}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">Историја на исплати</h3>
            {(payRes.data ?? []).length === 0 ? (
              <p className="text-sm text-slate-400">Нема евидентирани исплати.</p>
            ) : (
              <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
                {(payRes.data ?? []).map((p) => (
                  <div key={p.id} className="flex items-center justify-between py-2.5">
                    <div>
                      <p className="font-semibold">{formatMkd(Number(p.amount))}</p>
                      <p className="text-xs text-slate-500">
                        {p.payment_method} {p.reference ? `· ${p.reference}` : ""}
                      </p>
                    </div>
                    <span className="text-xs text-slate-400">{p.payment_date}</span>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </AppShell>
  );
}
