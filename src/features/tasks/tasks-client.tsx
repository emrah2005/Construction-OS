"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, Pencil, Plus, Search } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import { formatSkopjeDateTime } from "@/lib/calculations/attendance";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  EmptyState,
  Modal,
  inputClass,
  labelClass,
  statusTone,
} from "@/components/ui/primitives";
import { saveTaskAction } from "./actions";

export interface TaskListItem {
  id: string;
  title: string;
  description: string | null;
  project_id: string | null;
  project_name: string | null;
  site_id: string | null;
  priority: string;
  status: string;
  deadline: string | null;
  supervisor_name: string | null;
  supervisor_phone: string | null;
  assignee_ids: string[];
  assignee_names: string[];
}

export function TasksClient({
  tasks,
  projects,
  sites,
  employees,
  isManager,
  initialSearch = "",
}: {
  tasks: TaskListItem[];
  projects: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; project_id: string; name: string }>;
  employees: Array<{ id: string; first_name: string; last_name: string; employee_code: string }>;
  isManager: boolean;
  initialSearch?: string;
}) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TaskListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return tasks.filter((task) => {
      if (statusFilter && task.status !== statusFilter) return false;
      if (projectFilter && task.project_id !== projectFilter) return false;
      if (!q) return true;
      return `${task.title} ${task.description ?? ""} ${task.project_name ?? ""} ${task.assignee_names.join(" ")}`
        .toLowerCase()
        .includes(q);
    });
  }, [tasks, search, statusFilter, projectFilter]);

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const fd = new FormData(event.currentTarget);
    const payload = {
      title: String(fd.get("title") || "").trim(),
      description: String(fd.get("description") || "").trim(),
      project_id: String(fd.get("project_id") || ""),
      site_id: String(fd.get("site_id") || ""),
      priority: String(fd.get("priority") || "NORMAL"),
      status: String(fd.get("status") || "NEW"),
      deadline: String(fd.get("deadline") || ""),
      supervisor_name: String(fd.get("supervisor_name") || "").trim(),
      supervisor_phone: String(fd.get("supervisor_phone") || "").trim(),
      employee_ids: fd.getAll("employee_ids").map(String),
    };

    const res = await saveTaskAction(payload, editing?.id);
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setModalOpen(false);
    setEditing(null);
    setSuccess(
      editing
        ? locale === "mk"
          ? "Задачата е ажурирана."
          : "Task updated."
        : locale === "mk"
          ? "Задачата е креирана."
          : "Task created.",
    );
    router.refresh();
  }

  const basePath = isManager ? "/tasks" : "/my-tasks";

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">
            {isManager ? t.nav.tasks : t.nav.myTasks}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {isManager
              ? locale === "mk"
                ? "Доделувајте задачи, следете статус, фотографии и одобрувања."
                : "Assign tasks, track progress, photos, and completion approvals."
              : locale === "mk"
                ? "Вашите доделени задачи на терен."
                : "Your assigned field tasks."}
          </p>
        </div>
        {isManager && (
          <Button
            onClick={() => {
              setEditing(null);
              setError("");
              setModalOpen(true);
            }}
          >
            <Plus size={17} />
            {locale === "mk" ? "Нова задача" : "New Task"}
          </Button>
        )}
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card>
        <div
          className={`grid gap-3 border-b border-slate-200 p-4 dark:border-slate-800 ${
            isManager ? "sm:grid-cols-3" : "sm:grid-cols-1"
          }`}
        >
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          {isManager && (
            <>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">{t.common.allStatuses}</option>
                <option value="NEW">{t.status.NEW}</option>
                <option value="IN_PROGRESS">{t.status.IN_PROGRESS}</option>
                <option value="COMPLETED">{t.status.COMPLETED}</option>
                <option value="APPROVED">{t.status.APPROVED}</option>
                <option value="REJECTED">{t.status.REJECTED}</option>
              </select>
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="">{t.common.allProjects}</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </>
          )}
        </div>

        {filtered.length === 0 ? (
          <EmptyState title={t.common.noRecords} />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((task) => (
              <div
                key={task.id}
                className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`${basePath}/${task.id}`}
                      className="font-semibold text-[#07172B] hover:text-[#0B91B6] dark:text-white"
                    >
                      {task.title}
                    </Link>
                    <Badge
                      tone={
                        task.priority === "URGENT" || task.priority === "HIGH"
                          ? "danger"
                          : "neutral"
                      }
                    >
                      {task.priority}
                    </Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {task.project_name || "—"} ·{" "}
                    {task.assignee_names.length > 0 ? task.assignee_names.join(", ") : "—"}
                    {task.deadline ? ` · Рок: ${formatSkopjeDateTime(task.deadline, locale)}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={statusTone(task.status)}>
                    {translateStatus(task.status, locale)}
                  </Badge>
                  <Link
                    href={`${basePath}/${task.id}`}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                  >
                    <Eye size={14} /> {t.common.view}
                  </Link>
                  {isManager && (
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(task);
                        setError("");
                        setModalOpen(true);
                      }}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                      title={t.common.edit}
                    >
                      <Pencil size={14} />
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {isManager && (
        <Modal
          open={modalOpen}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
          title={
            editing
              ? locale === "mk"
                ? "Уреди задача"
                : "Edit Task"
              : locale === "mk"
                ? "Нова задача"
                : "New Task"
          }
        >
          <form key={editing?.id ?? "new"} onSubmit={handleSave} className="space-y-4">
            <label className={labelClass}>
              {locale === "mk" ? "Наслов *" : "Title *"}
              <input name="title" required defaultValue={editing?.title ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Опис" : "Description"}
              <textarea name="description" rows={3} defaultValue={editing?.description ?? ""} className={inputClass} />
            </label>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t.common.project} *
                <select name="project_id" required defaultValue={editing?.project_id ?? ""} className={inputClass}>
                  <option value="">—</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                {t.common.site}
                <select name="site_id" defaultValue={editing?.site_id ?? ""} className={inputClass}>
                  <option value="">—</option>
                  {sites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelClass}>
                {locale === "mk" ? "Приоритет" : "Priority"}
                <select name="priority" defaultValue={editing?.priority ?? "NORMAL"} className={inputClass}>
                  <option value="LOW">LOW</option>
                  <option value="NORMAL">NORMAL</option>
                  <option value="HIGH">HIGH</option>
                  <option value="URGENT">URGENT</option>
                </select>
              </label>
              <label className={labelClass}>
                {t.common.status}
                <select name="status" defaultValue={editing?.status ?? "NEW"} className={inputClass}>
                  <option value="NEW">{t.status.NEW}</option>
                  <option value="IN_PROGRESS">{t.status.IN_PROGRESS}</option>
                  <option value="COMPLETED">{t.status.COMPLETED}</option>
                  <option value="APPROVED">{t.status.APPROVED}</option>
                  <option value="REJECTED">{t.status.REJECTED}</option>
                </select>
              </label>
              <label className={`sm:col-span-2 ${labelClass}`}>
                {locale === "mk" ? "Рок" : "Deadline"}
                <input
                  name="deadline"
                  type="datetime-local"
                  defaultValue={editing?.deadline ? editing.deadline.slice(0, 16) : ""}
                  className={inputClass}
                />
              </label>
              <label className={labelClass}>
                {locale === "mk" ? "Надлежен (име)" : "Supervisor (name)"}
                <input name="supervisor_name" defaultValue={editing?.supervisor_name ?? ""} className={inputClass} />
              </label>
              <label className={labelClass}>
                {locale === "mk" ? "Телефон на надлежен" : "Supervisor phone"}
                <input name="supervisor_phone" type="tel" defaultValue={editing?.supervisor_phone ?? ""} className={inputClass} />
              </label>
            </div>

            <fieldset>
              <legend className={labelClass}>
                {locale === "mk" ? "Додели на вработени *" : "Assign Workers *"}
              </legend>
              <div className="mt-2 max-h-40 space-y-2 overflow-y-auto rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700">
                {employees.map((emp) => (
                  <label key={emp.id} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      name="employee_ids"
                      value={emp.id}
                      defaultChecked={editing?.assignee_ids.includes(emp.id)}
                      className="size-4 accent-[#28C5F5]"
                    />
                    <span>
                      {emp.first_name} {emp.last_name} ({emp.employee_code})
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div className="flex justify-end gap-3 pt-2">
              <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
                {t.common.cancel}
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? t.common.saving : t.common.save}
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
