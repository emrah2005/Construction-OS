"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  CheckCircle2,
  History,
  Pencil,
  Plus,
} from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import {
  formatMinutesAsHours,
  formatSkopjeDateTime,
  isMissingClockOut,
} from "@/lib/calculations/attendance";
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
import { adminUpsertAttendanceAction, approveAttendanceAction } from "./actions";

export interface AdminAttendanceRow {
  id: string;
  employee_id: string;
  employee_name: string;
  employee_code: string;
  project_id: string | null;
  project_name: string | null;
  site_id: string | null;
  work_date: string | null;
  clock_in_at: string | null;
  clock_out_at: string | null;
  break_minutes: number;
  eligible_minutes: number;
  status: string;
  approved: boolean;
  manual_entry: boolean;
  notes: string | null;
  photos: Array<{ id: string; url: string; created_at: string }>;
}

export interface CorrectionLogItem {
  id: string;
  attendance_id: string;
  reason: string;
  created_at: string;
  reviewer_name: string;
}

function toDateTimeLocal(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  d.setMinutes(d.getMinutes() - d.getTimezoneOffset());
  return d.toISOString().slice(0, 16);
}

export function AdminAttendanceClient({
  records,
  corrections,
  employees,
  projects,
  sites,
}: {
  records: AdminAttendanceRow[];
  corrections: CorrectionLogItem[];
  employees: Array<{ id: string; first_name: string; last_name: string; employee_code: string }>;
  projects: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; project_id: string; name: string }>;
}) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [employeeFilter, setEmployeeFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<AdminAttendanceRow | null>(null);
  const [historyOpen, setHistoryOpen] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filtered = useMemo(() => {
    return records.filter((r) => {
      if (employeeFilter && r.employee_id !== employeeFilter) return false;
      if (projectFilter && r.project_id !== projectFilter) return false;
      if (dateFilter && r.work_date !== dateFilter) return false;
      return true;
    });
  }, [records, employeeFilter, projectFilter, dateFilter]);

  const activeNow = records.filter(
    (r) => r.status === "CLOCKED_IN" || r.status === "ON_BREAK",
  );
  const missingClockOuts = records.filter(
    (r) => r.clock_in_at && isMissingClockOut(r.clock_in_at, r.clock_out_at),
  );

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const fd = new FormData(event.currentTarget);

    const payload = {
      attendance_id: editing?.id ?? "",
      employee_id: editing ? editing.employee_id : String(fd.get("employee_id") || ""),
      project_id: String(fd.get("project_id") || ""),
      site_id: String(fd.get("site_id") || ""),
      clock_in_at: String(fd.get("clock_in_at") || ""),
      clock_out_at: String(fd.get("clock_out_at") || ""),
      break_minutes: Number(fd.get("break_minutes") || 0),
      approved: fd.get("approved") === "on",
      reason: String(fd.get("reason") || "").trim(),
      notes: String(fd.get("notes") || "").trim(),
    };

    const res = await adminUpsertAttendanceAction(payload);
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
          ? "Корекцијата е зачувана со запис во историја."
          : "Attendance corrected and logged to audit history."
        : locale === "mk"
          ? "Рачната присутност е евидентирана."
          : "Manual attendance recorded.",
    );
    router.refresh();
  }

  async function handleToggleApprove(row: AdminAttendanceRow) {
    setError("");
    const res = await approveAttendanceAction(row.id, !row.approved);
    if (res.error) setError(res.error);
    else router.refresh();
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{t.nav.attendance}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "mk"
              ? "Преглед во живо, рачна евиденција, корекции со задолжителна причина и одобрување за плата."
              : "Live overview, manual entries, audited corrections, and payroll approval."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => setHistoryOpen(true)}>
            <History size={16} />
            {locale === "mk" ? `Корекции (${corrections.length})` : `Corrections (${corrections.length})`}
          </Button>
          <Button
            onClick={() => {
              setEditing(null);
              setError("");
              setModalOpen(true);
            }}
          >
            <Plus size={17} />
            {locale === "mk" ? "Рачна присутност" : "Add Manual Entry"}
          </Button>
        </div>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      {/* Summary Strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">
            {locale === "mk" ? "Моментално на работа" : "Clocked In Now"}
          </p>
          <p className="mt-1 text-2xl font-bold text-emerald-600">{activeNow.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">
            {locale === "mk" ? "Заборавена одјава (>14ч)" : "Missing Clock Out (>14h)"}
          </p>
          <p className="mt-1 text-2xl font-bold text-amber-600">{missingClockOuts.length}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">
            {locale === "mk" ? "Одобрени записи" : "Approved for Payroll"}
          </p>
          <p className="mt-1 text-2xl font-bold text-[#07172B] dark:text-white">
            {filtered.filter((r) => r.approved).length} / {filtered.length}
          </p>
        </Card>
      </div>

      {/* Filters & Table */}
      <Card>
        <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-3 dark:border-slate-800">
          <select
            value={employeeFilter}
            onChange={(e) => setEmployeeFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          >
            <option value="">{t.common.allEmployees}</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>
                {e.first_name} {e.last_name} ({e.employee_code})
              </option>
            ))}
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
          <input
            type="date"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState title={t.common.noRecords} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">{t.common.date}</th>
                  <th className="px-4 py-3">{t.common.employee}</th>
                  <th className="px-4 py-3">{t.common.project}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Влез / Излез" : "In / Out"}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Работено" : "Worked"}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Фотографии" : "Photos"}</th>
                  <th className="px-4 py-3">{t.common.status}</th>
                  <th className="px-4 py-3 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((row) => {
                  const missing = Boolean(
                    row.clock_in_at && isMissingClockOut(row.clock_in_at, row.clock_out_at),
                  );
                  const overtime = row.eligible_minutes > 480;
                  return (
                    <tr key={row.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/40">
                      <td className="px-4 py-3 font-medium">{row.work_date || "—"}</td>
                      <td className="px-4 py-3">
                        <p className="font-semibold text-[#07172B] dark:text-white">
                          {row.employee_name}
                        </p>
                        <p className="text-xs text-slate-400">
                          {row.employee_code} {row.manual_entry ? "· Manual" : ""}
                        </p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
                        {row.project_name || "—"}
                      </td>
                      <td className="px-4 py-3 text-xs">
                        <p>{formatSkopjeDateTime(row.clock_in_at, locale)}</p>
                        <p className="text-slate-400">
                          {row.clock_out_at ? formatSkopjeDateTime(row.clock_out_at, locale) : "—"}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-semibold">{formatMinutesAsHours(row.eligible_minutes)}</p>
                        {overtime && (
                          <Badge tone="warning">
                            OT +{formatMinutesAsHours(row.eligible_minutes - 480)}
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {row.photos.length === 0 ? (
                          <span className="text-slate-400">—</span>
                        ) : (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {row.photos.slice(0, 4).map((photo) => (
                              <a
                                key={photo.id}
                                href={photo.url}
                                target="_blank"
                                rel="noreferrer"
                                className="block h-10 w-10 overflow-hidden rounded-lg border border-slate-200 dark:border-slate-700"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={photo.url} alt="Work photo" className="h-full w-full object-cover" />
                              </a>
                            ))}
                            {row.photos.length > 4 && (
                              <span className="text-xs text-slate-400">+{row.photos.length - 4}</span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1">
                          <Badge tone={statusTone(row.status)}>
                            {translateStatus(row.status, locale)}
                          </Badge>
                          {missing && (
                            <Badge tone="danger">
                              <AlertTriangle size={11} />
                              {locale === "mk" ? "Недостасува одјава" : "Missing clock-out"}
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1.5">
                          {row.clock_out_at && (
                            <button
                              type="button"
                              onClick={() => handleToggleApprove(row)}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
                                row.approved
                                  ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                                  : "border-slate-200 text-slate-600 hover:bg-slate-50"
                              }`}
                            >
                              <CheckCircle2 size={13} />
                              {row.approved
                                ? locale === "mk"
                                  ? "Одобрено"
                                  : "Approved"
                                : t.common.approve}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setEditing(row);
                              setError("");
                              setModalOpen(true);
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                            title={t.common.edit}
                          >
                            <Pencil size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {/* Manual / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={
          editing
            ? locale === "mk"
              ? "Корекција на присутност"
              : "Correct Attendance Record"
            : locale === "mk"
              ? "Рачна евиденција на присутност"
              : "Add Manual Attendance"
        }
      >
        <form key={editing?.id ?? "new"} onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {!editing && (
              <label className={`sm:col-span-2 ${labelClass}`}>
                {t.common.employee} *
                <select name="employee_id" required className={inputClass}>
                  <option value="">—</option>
                  {employees.map((e) => (
                    <option key={e.id} value={e.id}>
                      {e.first_name} {e.last_name} ({e.employee_code})
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className={labelClass}>
              {t.common.project}
              <select name="project_id" defaultValue={editing?.project_id ?? ""} className={inputClass}>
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
              {locale === "mk" ? "Време на влез *" : "Clock In *"}
              <input
                name="clock_in_at"
                type="datetime-local"
                required
                defaultValue={toDateTimeLocal(editing?.clock_in_at ?? null)}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Време на излез" : "Clock Out"}
              <input
                name="clock_out_at"
                type="datetime-local"
                defaultValue={toDateTimeLocal(editing?.clock_out_at ?? null)}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Пауза (минути)" : "Break (minutes)"}
              <input
                name="break_minutes"
                type="number"
                min={0}
                defaultValue={editing?.break_minutes ?? 30}
                className={inputClass}
              />
            </label>
            <label className="flex items-center gap-2 pt-6 text-sm font-semibold">
              <input
                type="checkbox"
                name="approved"
                defaultChecked={editing ? editing.approved : true}
                className="size-4 accent-[#28C5F5]"
              />
              {locale === "mk" ? "Одобрено за плата" : "Approved for Payroll"}
            </label>
          </div>

          {editing && (
            <label className={labelClass}>
              {locale === "mk" ? "Причина за корекција (задолжително) *" : "Correction Reason (mandatory) *"}
              <textarea
                name="reason"
                required
                minLength={3}
                rows={2}
                placeholder={
                  locale === "mk"
                    ? "Пр. Работникот заборави да се одјави на крајот од смената"
                    : "e.g., Worker forgot to clock out at end of shift"
                }
                className={inputClass}
              />
            </label>
          )}

          <label className={labelClass}>
            {t.common.notes}
            <input name="notes" defaultValue={editing?.notes ?? ""} className={inputClass} />
          </label>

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

      {/* Correction Audit History Modal */}
      <Modal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        title={locale === "mk" ? "Историја на корекции" : "Attendance Correction Audit History"}
      >
        {corrections.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noRecords}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {corrections.map((c) => (
              <div key={c.id} className="py-3">
                <p className="font-semibold text-[#07172B] dark:text-white">{c.reason}</p>
                <p className="mt-1 text-xs text-slate-400">
                  {c.reviewer_name} · {formatSkopjeDateTime(c.created_at, locale)}
                </p>
              </div>
            ))}
          </div>
        )}
      </Modal>
    </div>
  );
}
