"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, MapPin, Pencil, Plus, Search, Users } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import { formatMkd } from "@/lib/calculations/payroll";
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
import { saveProjectAction } from "./actions";

export interface ProjectListItem {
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
  sites_count: number;
  members_count: number;
}

export function ProjectsClient({ projects }: { projects: ProjectListItem[] }) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<ProjectListItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter && p.status !== statusFilter) return false;
      if (!q) return true;
      return `${p.name} ${p.code} ${p.client ?? ""} ${p.address ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [projects, search, statusFilter]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const fd = new FormData(event.currentTarget);

    const payload: Record<string, unknown> = {
      name: String(fd.get("name") || "").trim(),
      code: String(fd.get("code") || "").trim(),
      description: String(fd.get("description") || "").trim(),
      client: String(fd.get("client") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      status: String(fd.get("status") || "PLANNED"),
      start_date: String(fd.get("start_date") || "").trim(),
      expected_end_date: String(fd.get("expected_end_date") || "").trim(),
      progress: Number(fd.get("progress") || 0),
    };
    const rawBudget = String(fd.get("budget") || "").trim();
    if (rawBudget !== "") payload.budget = Number(rawBudget);

    const res = await saveProjectAction(payload, editing?.id);
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }

    setOpen(false);
    setEditing(null);
    setSuccess(
      editing
        ? locale === "mk"
          ? "Проектот е ажуриран."
          : "Project updated."
        : locale === "mk"
          ? "Проектот е креиран."
          : "Project created.",
    );
    router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{t.nav.projects}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "mk"
              ? "Проекти, градилишта, доделени работници и напредок."
              : "Projects, construction sites, assigned workers, and progress."}
          </p>
        </div>
        <Button
          onClick={() => {
            setEditing(null);
            setError("");
            setOpen(true);
          }}
        >
          <Plus size={17} />
          {locale === "mk" ? "Нов проект" : "New Project"}
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800">
          <div className="relative w-full sm:max-w-sm">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.common.search}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">{t.common.allStatuses}</option>
            <option value="PLANNED">{t.status.PLANNED}</option>
            <option value="ACTIVE">{t.status.ACTIVE}</option>
            <option value="ON_HOLD">{t.status.ON_HOLD}</option>
            <option value="COMPLETED">{t.status.COMPLETED}</option>
            <option value="CANCELLED">{t.status.CANCELLED}</option>
          </select>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            title={t.common.noRecords}
            description={
              locale === "mk"
                ? "Креирајте проект за да додадете градилишта, задачи и работници."
                : "Create a project to add sites, tasks, and workers."
            }
          />
        ) : (
          <div className="grid gap-4 p-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((project) => (
              <div
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 p-5 transition hover:border-[#28C5F5] dark:border-slate-800"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-slate-400">{project.code}</span>
                      <Link
                        href={`/projects/${project.id}`}
                        className="mt-0.5 block text-base font-bold text-[#07172B] hover:text-[#0B91B6] dark:text-white"
                      >
                        {project.name}
                      </Link>
                    </div>
                    <Badge tone={statusTone(project.status)}>
                      {translateStatus(project.status, locale)}
                    </Badge>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {project.client || (locale === "mk" ? "Без клиент" : "No client")} ·{" "}
                    {project.address || "—"}
                  </p>
                  {project.budget != null && (
                    <p className="mt-2 text-xs font-semibold text-slate-700 dark:text-slate-300">
                      {locale === "mk" ? "Буџет:" : "Budget:"} {formatMkd(project.budget, locale)}
                    </p>
                  )}
                  <div className="mt-4">
                    <div className="flex justify-between text-xs text-slate-500">
                      <span>{locale === "mk" ? "Напредок" : "Progress"}</span>
                      <span className="font-semibold text-[#07172B] dark:text-white">
                        {project.progress}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#28C5F5]"
                        style={{ width: `${Math.min(100, Math.max(0, project.progress))}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3 text-xs text-slate-500 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <MapPin size={13} /> {project.sites_count}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users size={13} /> {project.members_count}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                    >
                      <Eye size={13} /> {t.common.view}
                    </Link>
                    <button
                      type="button"
                      onClick={() => {
                        setEditing(project);
                        setError("");
                        setOpen(true);
                      }}
                      className="rounded-md border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                      title={t.common.edit}
                    >
                      <Pencil size={13} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={open}
        onClose={() => {
          setOpen(false);
          setEditing(null);
        }}
        title={
          editing
            ? locale === "mk"
              ? "Уреди проект"
              : "Edit Project"
            : locale === "mk"
              ? "Нов проект"
              : "New Project"
        }
      >
        <form key={editing?.id ?? "new"} onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Име на проект *" : "Project Name *"}
              <input name="name" required defaultValue={editing?.name ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Шифра *" : "Code *"}
              <input name="code" required defaultValue={editing?.code ?? ""} placeholder="PRJ-003" className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Клиент" : "Client"}
              <input name="client" defaultValue={editing?.client ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Адреса" : "Address"}
              <input name="address" defaultValue={editing?.address ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {t.common.status}
              <select name="status" defaultValue={editing?.status ?? "PLANNED"} className={inputClass}>
                <option value="PLANNED">{t.status.PLANNED}</option>
                <option value="ACTIVE">{t.status.ACTIVE}</option>
                <option value="ON_HOLD">{t.status.ON_HOLD}</option>
                <option value="COMPLETED">{t.status.COMPLETED}</option>
                <option value="CANCELLED">{t.status.CANCELLED}</option>
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Напредок (%)" : "Progress (%)"}
              <input
                name="progress"
                type="number"
                min={0}
                max={100}
                defaultValue={editing?.progress ?? 0}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Почетен датум" : "Start Date"}
              <input name="start_date" type="date" defaultValue={editing?.start_date ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Очекуван крај" : "Expected End Date"}
              <input name="expected_end_date" type="date" defaultValue={editing?.expected_end_date ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Буџет (МКД, опц.)" : "Budget (MKD, opt.)"}
              <input name="budget" type="number" min={0} step="0.01" defaultValue={editing?.budget ?? ""} className={inputClass} />
            </label>
            <label className={`sm:col-span-2 ${labelClass}`}>
              {locale === "mk" ? "Опис" : "Description"}
              <textarea name="description" rows={3} defaultValue={editing?.description ?? ""} className={inputClass} />
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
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
