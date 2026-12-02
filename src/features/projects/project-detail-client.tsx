"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, MapPin, Plus, Trash2, UserPlus } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import { formatMkd } from "@/lib/calculations/payroll";
import { formatMinutesAsHours, formatSkopjeDateTime } from "@/lib/calculations/attendance";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  Modal,
  inputClass,
  labelClass,
  statusTone,
} from "@/components/ui/primitives";
import {
  assignProjectWorkerAction,
  removeProjectWorkerAction,
  saveSiteAction,
} from "./actions";

interface ProjectDetailProps {
  project: {
    id: string;
    name: string;
    code: string;
    description: string | null;
    client: string | null;
    address: string | null;
    status: string;
    start_date: string | null;
    expected_end_date: string | null;
    budget: number | null;
    progress: number;
  };
  sites: Array<{
    id: string;
    name: string;
    address: string | null;
    latitude: number | null;
    longitude: number | null;
    instructions: string | null;
  }>;
  assignedEmployees: Array<{
    id: string;
    employee_code: string;
    first_name: string;
    last_name: string;
    job_position: string | null;
  }>;
  availableEmployees: Array<{
    id: string;
    employee_code: string;
    first_name: string;
    last_name: string;
  }>;
  attendance: Array<{
    id: string;
    work_date: string | null;
    employeeName: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
    eligible_minutes: number;
    status: string;
  }>;
  tasks: Array<{
    id: string;
    title: string;
    status: string;
    priority: string;
    deadline: string | null;
  }>;
  reports: Array<{
    id: string;
    report_date: string;
    employeeName: string;
    work_description: string | null;
    hours_worked: number;
    status: string;
  }>;
}

export function ProjectDetailClient({
  project,
  sites,
  assignedEmployees,
  availableEmployees,
  attendance,
  tasks,
  reports,
}: ProjectDetailProps) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [tab, setTab] = useState<"sites" | "team" | "attendance" | "tasks" | "reports">("sites");
  const [siteModalOpen, setSiteModalOpen] = useState(false);
  const [selectedEmpId, setSelectedEmpId] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleSaveSite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      project_id: project.id,
      name: String(fd.get("name") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      instructions: String(fd.get("instructions") || "").trim(),
    };
    const lat = String(fd.get("latitude") || "").trim();
    const lng = String(fd.get("longitude") || "").trim();
    if (lat) payload.latitude = Number(lat);
    if (lng) payload.longitude = Number(lng);

    const res = await saveSiteAction(payload);
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setSiteModalOpen(false);
    setSuccess(locale === "mk" ? "Градилиштето е додадено." : "Site added.");
    router.refresh();
  }

  async function handleAssignWorker() {
    if (!selectedEmpId) return;
    setSaving(true);
    setError("");
    const res = await assignProjectWorkerAction(project.id, selectedEmpId);
    setSaving(false);
    if (res.error) setError(res.error);
    else {
      setSelectedEmpId("");
      setSuccess(locale === "mk" ? "Работникот е доделен." : "Worker assigned.");
      router.refresh();
    }
  }

  async function handleRemoveWorker(employeeId: string) {
    setSaving(true);
    setError("");
    const res = await removeProjectWorkerAction(project.id, employeeId);
    setSaving(false);
    if (res.error) setError(res.error);
    else {
      setSuccess(locale === "mk" ? "Работникот е отстранет од проектот." : "Worker removed.");
      router.refresh();
    }
  }

  const tabs = [
    { key: "sites" as const, label: locale === "mk" ? `Градилишта (${sites.length})` : `Sites (${sites.length})` },
    { key: "team" as const, label: locale === "mk" ? `Работници (${assignedEmployees.length})` : `Team (${assignedEmployees.length})` },
    { key: "attendance" as const, label: `${t.nav.attendance} (${attendance.length})` },
    { key: "tasks" as const, label: `${t.nav.tasks} (${tasks.length})` },
    { key: "reports" as const, label: `${t.nav.dailyReports} (${reports.length})` },
  ];

  return (
    <div className="space-y-6">
      <Link
        href="/projects"
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B91B6] hover:underline"
      >
        <ArrowLeft size={16} /> {locale === "mk" ? "Назад кон проекти" : "Back to Projects"}
      </Link>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex items-center gap-3">
              <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{project.name}</h2>
              <Badge tone={statusTone(project.status)}>{translateStatus(project.status, locale)}</Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {project.code} · {project.client || "—"} · {project.address || "—"}
            </p>
            {project.description && (
              <p className="mt-3 max-w-3xl text-sm text-slate-600 dark:text-slate-300">
                {project.description}
              </p>
            )}
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">{locale === "mk" ? "Напредок" : "Progress"}</p>
            <p className="text-2xl font-bold text-[#07172B] dark:text-white">{project.progress}%</p>
            {project.budget != null && (
              <p className="mt-1 text-xs font-semibold text-slate-500">
                {formatMkd(project.budget, locale)}
              </p>
            )}
          </div>
        </div>
      </Card>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2 dark:border-slate-800">
        {tabs.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${
              tab === item.key
                ? "bg-[#07172B] text-white dark:bg-[#28C5F5] dark:text-[#07172B]"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "sites" && (
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-[#07172B] dark:text-white">
              {locale === "mk" ? "Градилишта" : "Construction Sites"}
            </h3>
            <Button size="sm" onClick={() => setSiteModalOpen(true)}>
              <Plus size={15} /> {locale === "mk" ? "Додади градилиште" : "Add Site"}
            </Button>
          </div>
          {sites.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {sites.map((s) => (
                <div key={s.id} className="rounded-lg border border-slate-200 p-4 dark:border-slate-800">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-semibold text-[#07172B] dark:text-white">{s.name}</p>
                    {s.latitude != null && s.longitude != null && (
                      <a
                        href={`https://maps.google.com/?q=${s.latitude},${s.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B91B6] hover:underline"
                      >
                        <MapPin size={13} /> GPS
                      </a>
                    )}
                  </div>
                  <p className="mt-1 text-xs text-slate-500">{s.address || "—"}</p>
                  {s.instructions && <p className="mt-2 text-xs text-slate-600 dark:text-slate-300">{s.instructions}</p>}
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "team" && (
        <Card className="p-5">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h3 className="font-bold text-[#07172B] dark:text-white">
              {locale === "mk" ? "Доделени вработени" : "Assigned Employees"}
            </h3>
            <div className="flex gap-2">
              <select
                value={selectedEmpId}
                onChange={(e) => setSelectedEmpId(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">
                  {locale === "mk" ? "Изберете вработен…" : "Select employee…"}
                </option>
                {availableEmployees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.first_name} {emp.last_name} ({emp.employee_code})
                  </option>
                ))}
              </select>
              <Button size="sm" onClick={handleAssignWorker} disabled={!selectedEmpId || saving}>
                <UserPlus size={15} /> {t.common.add}
              </Button>
            </div>
          </div>

          {assignedEmployees.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {assignedEmployees.map((emp) => (
                <div key={emp.id} className="flex items-center justify-between py-3">
                  <div>
                    <Link
                      href={`/employees/${emp.id}`}
                      className="font-semibold text-[#07172B] hover:text-[#0B91B6] dark:text-white"
                    >
                      {emp.first_name} {emp.last_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {emp.employee_code} · {emp.job_position || "—"}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={saving}
                    onClick={() => handleRemoveWorker(emp.id)}
                  >
                    <Trash2 size={15} className="text-red-500" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "attendance" && (
        <Card className="p-5">
          {attendance.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500 dark:border-slate-800">
                  <tr>
                    <th className="py-2">{t.common.date}</th>
                    <th className="py-2">{t.common.employee}</th>
                    <th className="py-2">{locale === "mk" ? "Влез" : "In"}</th>
                    <th className="py-2">{locale === "mk" ? "Излез" : "Out"}</th>
                    <th className="py-2">{locale === "mk" ? "Часови" : "Worked"}</th>
                    <th className="py-2">{t.common.status}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {attendance.map((a) => (
                    <tr key={a.id}>
                      <td className="py-2.5">{a.work_date || "—"}</td>
                      <td className="py-2.5 font-medium">{a.employeeName}</td>
                      <td className="py-2.5 text-xs">{formatSkopjeDateTime(a.clock_in_at, locale)}</td>
                      <td className="py-2.5 text-xs">{formatSkopjeDateTime(a.clock_out_at, locale)}</td>
                      <td className="py-2.5">{formatMinutesAsHours(a.eligible_minutes)}</td>
                      <td className="py-2.5">
                        <Badge tone={statusTone(a.status)}>{translateStatus(a.status, locale)}</Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {tab === "tasks" && (
        <Card className="p-5">
          {tasks.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tasks.map((task) => (
                <Link
                  key={task.id}
                  href={`/tasks/${task.id}`}
                  className="flex items-center justify-between py-3 hover:text-[#0B91B6]"
                >
                  <div>
                    <p className="font-semibold">{task.title}</p>
                    <p className="text-xs text-slate-400">
                      {task.priority} · {task.deadline ? formatSkopjeDateTime(task.deadline, locale) : "—"}
                    </p>
                  </div>
                  <Badge tone={statusTone(task.status)}>{translateStatus(task.status, locale)}</Badge>
                </Link>
              ))}
            </div>
          )}
        </Card>
      )}

      {tab === "reports" && (
        <Card className="p-5">
          {reports.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {reports.map((r) => (
                <div key={r.id} className="flex items-start justify-between gap-4 py-3">
                  <div>
                    <p className="font-semibold">
                      {r.report_date} · {r.employeeName} ({r.hours_worked}h)
                    </p>
                    <p className="mt-1 text-xs text-slate-500">{r.work_description || "—"}</p>
                  </div>
                  <Badge tone={statusTone(r.status)}>{translateStatus(r.status, locale)}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}

      <Modal
        open={siteModalOpen}
        onClose={() => setSiteModalOpen(false)}
        title={locale === "mk" ? "Додади градилиште" : "Add Construction Site"}
      >
        <form onSubmit={handleSaveSite} className="space-y-4">
          <label className={labelClass}>
            {locale === "mk" ? "Име на градилиште *" : "Site Name *"}
            <input name="name" required className={inputClass} />
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Адреса" : "Address"}
            <input name="address" className={inputClass} />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              Latitude (опц.)
              <input name="latitude" type="number" step="0.000001" placeholder="41.9981" className={inputClass} />
            </label>
            <label className={labelClass}>
              Longitude (опц.)
              <input name="longitude" type="number" step="0.000001" placeholder="21.4254" className={inputClass} />
            </label>
          </div>
          <label className={labelClass}>
            {locale === "mk" ? "Упатства за терен" : "Site Instructions"}
            <textarea name="instructions" rows={3} className={inputClass} />
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setSiteModalOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t.common.saving : t.common.save}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
