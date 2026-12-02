import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser, isManagerRole } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { Badge, Card } from "@/components/ui/primitives";

export const instant = false;

export default async function WorkerProfilePage() {
  await connection();
  const ctx = await requireUser();
  if (isManagerRole(ctx.role)) redirect("/dashboard");
  const supabase = await createClient();

  const { data: employee } = ctx.employeeId
    ? await supabase
        .from("employees")
        .select("employee_code, first_name, last_name, job_position, phone, email, employment_status")
        .eq("id", ctx.employeeId)
        .maybeSingle()
    : { data: null };

  return (
    <AppShell
      title="Профил"
      user={{ fullName: ctx.fullName, email: ctx.email, role: ctx.role, companyName: ctx.companyName }}
    >
      <div className="mx-auto max-w-2xl space-y-5">
        <Card className="p-6">
          <div className="flex items-center gap-4">
            <span className="grid size-14 place-items-center rounded-2xl bg-[#07172B] text-xl font-bold text-[#28C5F5]">
              {(ctx.fullName || "?").split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("")}
            </span>
            <div>
              <h2 className="text-xl font-bold text-[#07172B] dark:text-white">{ctx.fullName}</h2>
              <p className="text-sm text-slate-500">{ctx.email}</p>
              {employee?.employment_status && (
                <Badge tone={employee.employment_status === "ACTIVE" ? "success" : "neutral"} className="mt-2">
                  {employee.employment_status}
                </Badge>
              )}
            </div>
          </div>
        </Card>

        <Card className="p-6">
          <h3 className="mb-4 font-bold text-[#07172B] dark:text-white">Работнички податоци</h3>
          <dl className="grid gap-4 sm:grid-cols-2">
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-400">Код</dt>
              <dd className="mt-1 font-semibold">{employee?.employee_code ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-400">Позиција</dt>
              <dd className="mt-1 font-semibold">{employee?.job_position ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-400">Телефон</dt>
              <dd className="mt-1 font-semibold">{employee?.phone ?? "—"}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase text-slate-400">Е-пошта</dt>
              <dd className="mt-1 font-semibold">{employee?.email ?? ctx.email}</dd>
            </div>
          </dl>
          <p className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300">
            За промена на податоци контактирајте го сопственикот или администраторот.
          </p>
        </Card>
      </div>
    </AppShell>
  );
}
