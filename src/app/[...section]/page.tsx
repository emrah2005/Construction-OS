import { AppShell } from "@/components/layout/app-shell";
import { ModuleManager } from "@/components/module-manager";
import { requireManager } from "@/lib/permissions/auth";

export const instant = false;

const titles: Record<string, string> = {
  employees: "Вработени",
  attendance: "Присутност",
  projects: "Проекти",
  tasks: "Задачи",
  reports: "Дневни извештаи",
  payroll: "Платен списoк",
  payments: "Плаќања",
  advances: "Аванси",
  materials: "Материјали",
  inventory: "Инвентар",
  "material-requests": "Барања за материјали",
  expenses: "Трошоци",
  equipment: "Опрема",
  messages: "Пораки",
  notifications: "Известувања",
  incidents: "Безбедносни инциденти",
  analytics: "Аналитика",
  settings: "Поставки",
  "audit-logs": "Дневник на активности",
};

export default async function ModulePage({
  params,
}: {
  params: Promise<{ section: string[] }>;
}) {
  const ctx = await requireManager();
  const { section } = await params;
  const key = section[0];
  const title = titles[key] || "Модул";

  return (
    <AppShell
      title={title}
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      {key === "employees" || key === "projects" || key === "tasks" ? (
        <ModuleManager moduleKey={key} title={title} />
      ) : (
        <>
          <div className="mb-5">
            <h2 className="text-2xl font-bold text-[#07172B]">{title}</h2>
            <p className="mt-1 text-sm text-slate-500">Управувајте со записите и активностите.</p>
          </div>
          <section className="rounded-xl border border-slate-200 bg-white">
            <div className="grid min-h-80 place-items-center px-6 text-center">
              <div>
                <p className="font-semibold text-slate-700">Нема записи</p>
                <p className="mt-1 text-sm text-slate-400">Податоците ќе се вчитат од поврзаната база.</p>
              </div>
            </div>
          </section>
        </>
      )}
    </AppShell>
  );
}
