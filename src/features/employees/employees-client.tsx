"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  MailPlus,
  Pencil,
  Plus,
  Search,
  UserCheck,
  UserX,
} from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import { formatMkd } from "@/lib/calculations/payroll";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Modal,
  inputClass,
  labelClass,
  statusTone,
} from "@/components/ui/primitives";
import {
  createEmployeeAction,
  createEmployeeLoginAction,
  toggleEmployeeStatusAction,
  updateEmployeeAction,
} from "./actions";

export interface EmployeeListItem {
  id: string;
  profile_id: string | null;
  employee_code: string;
  first_name: string;
  last_name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  job_position: string | null;
  employment_status: string;
  employment_start_date: string | null;
  daily_rate: number | null;
  overtime_multiplier: number | null;
  rate_effective_from: string | null;
  project_names: string[];
  has_pending_invite: boolean;
}

export interface ProjectOption {
  id: string;
  name: string;
}

const PAGE_SIZE = 15;

export function EmployeesClient({
  employees,
  projects,
  isOwner,
}: {
  employees: EmployeeListItem[];
  projects: ProjectOption[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [page, setPage] = useState(1);

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<EmployeeListItem | null>(null);
  const [inviteTarget, setInviteTarget] = useState<EmployeeListItem | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<EmployeeListItem | null>(null);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [todayStr, setTodayStr] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return employees.filter((emp) => {
      if (statusFilter && emp.employment_status !== statusFilter) return false;
      if (!q) return true;
      return `${emp.employee_code} ${emp.first_name} ${emp.last_name} ${emp.phone ?? ""} ${emp.email ?? ""} ${emp.job_position ?? ""}`
        .toLowerCase()
        .includes(q);
    });
  }, [employees, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  function openEmployeeForm(emp: EmployeeListItem | null) {
    setEditing(emp);
    setError("");
    setTodayStr(new Date().toISOString().slice(0, 10));
    setFormOpen(true);
  }

  async function handleSaveEmployee(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setSuccess("");

    const fd = new FormData(event.currentTarget);
    const payload: Record<string, unknown> = {
      employee_code: String(fd.get("employee_code") || "").trim(),
      first_name: String(fd.get("first_name") || "").trim(),
      last_name: String(fd.get("last_name") || "").trim(),
      phone: String(fd.get("phone") || "").trim(),
      email: String(fd.get("email") || "").trim(),
      address: String(fd.get("address") || "").trim(),
      job_position: String(fd.get("job_position") || "").trim(),
      employment_start_date: String(fd.get("employment_start_date") || "").trim(),
      employment_status: String(fd.get("employment_status") || "ACTIVE"),
      project_id: String(fd.get("project_id") || "").trim(),
      overtime_multiplier: Number(fd.get("overtime_multiplier") || 1),
      effective_from: String(fd.get("effective_from") || "").trim(),
    };

    const rawRate = String(fd.get("daily_rate") || "").trim();
    if (rawRate !== "") {
      payload.daily_rate = Number(rawRate);
    }

    const res = editing
      ? await updateEmployeeAction(editing.id, payload)
      : await createEmployeeAction(payload);

    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }

    setFormOpen(false);
    setEditing(null);
    setSuccess(
      editing
        ? locale === "mk"
          ? "Вработениот е ажуриран."
          : "Employee updated."
        : locale === "mk"
          ? "Вработениот е креиран."
          : "Employee created.",
    );
    router.refresh();
  }

  async function handleCreateAccount(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!inviteTarget) return;
    setSaving(true);
    setError("");
    setSuccess("");
    const fd = new FormData(event.currentTarget);
    const email = String(fd.get("email") || "").trim();
    const role = (String(fd.get("role") || "WORKER") === "ADMIN" ? "ADMIN" : "WORKER") as
      | "ADMIN"
      | "WORKER";
    const password = String(fd.get("password") || "");
    const confirmPassword = String(fd.get("confirm_password") || "");

    if (password.length < 8) {
      setError(
        locale === "mk"
          ? "Лозинката мора да содржи најмалку 8 знаци."
          : "Password must be at least 8 characters.",
      );
      setSaving(false);
      return;
    }
    if (password !== confirmPassword) {
      setError(locale === "mk" ? "Лозинките не се совпаѓаат." : "Passwords do not match.");
      setSaving(false);
      return;
    }

    const res = await createEmployeeLoginAction({
      employee_id: inviteTarget.id,
      email,
      role,
      password,
    });
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setInviteTarget(null);
    setSuccess(
      locale === "mk"
        ? "Најавата е креирана. Вработениот може да се најави со е-пошта и лозинка."
        : "Login created. The employee can sign in with email and password.",
    );
    router.refresh();
  }

  async function handleToggleStatus() {
    if (!deactivateTarget) return;
    setSaving(true);
    const nextStatus =
      deactivateTarget.employment_status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    const res = await toggleEmployeeStatusAction(deactivateTarget.id, nextStatus);
    setSaving(false);
    if (res.error) {
      setError(res.error);
    } else {
      setSuccess(
        nextStatus === "INACTIVE"
          ? locale === "mk"
            ? "Вработениот е деактивиран (историјата е зачувана)."
            : "Employee deactivated (history preserved)."
          : locale === "mk"
            ? "Вработениот е повторно активиран."
            : "Employee reactivated.",
      );
      router.refresh();
    }
    setDeactivateTarget(null);
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{t.nav.employees}</h2>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "mk"
              ? "Управувајте со вработени, дневници и најави со лозинка."
              : "Manage employees, daily rates, and password logins."}
          </p>
        </div>
        <Button
          onClick={() => openEmployeeForm(null)}
        >
          <Plus size={17} />
          {locale === "mk" ? "Нов вработен" : "New Employee"}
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
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder={t.common.search}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
          >
            <option value="">{t.common.allStatuses}</option>
            <option value="ACTIVE">{t.status.ACTIVE}</option>
            <option value="INACTIVE">{t.status.INACTIVE}</option>
            <option value="SUSPENDED">{t.status.SUSPENDED}</option>
            <option value="TERMINATED">{t.status.TERMINATED}</option>
          </select>
        </div>

        {paginated.length === 0 ? (
          <EmptyState
            title={t.common.noRecords}
            description={
              locale === "mk"
                ? "Додадете го првиот вработен (со или без најавна сметка)."
                : "Add your first employee (with or without a login account)."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-800/50">
                <tr>
                  <th className="px-4 py-3">{t.common.employee}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Контакт" : "Contact"}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Дневница (8ч)" : "Daily Rate (8h)"}</th>
                  <th className="px-4 py-3">{t.common.project}</th>
                  <th className="px-4 py-3">{locale === "mk" ? "Пристап" : "Account"}</th>
                  <th className="px-4 py-3">{t.common.status}</th>
                  <th className="px-4 py-3 text-right">{t.common.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {paginated.map((emp) => (
                  <tr key={emp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="px-4 py-3.5">
                      <Link
                        href={`/employees/${emp.id}`}
                        className="font-semibold text-[#07172B] hover:text-[#0B91B6] dark:text-white"
                      >
                        {emp.first_name} {emp.last_name}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {emp.employee_code} · {emp.job_position || "—"}
                      </p>
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      <p>{emp.phone || "—"}</p>
                      <p className="text-slate-400">{emp.email || (locale === "mk" ? "Без е-пошта" : "No email")}</p>
                    </td>
                    <td className="px-4 py-3.5 font-medium text-[#07172B] dark:text-slate-100">
                      {emp.daily_rate != null ? formatMkd(emp.daily_rate, locale) : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                      {emp.project_names.length > 0 ? emp.project_names.join(", ") : "—"}
                    </td>
                    <td className="px-4 py-3.5">
                      {emp.profile_id ? (
                        <Badge tone="success">{locale === "mk" ? "Активна најава" : "Active login"}</Badge>
                      ) : emp.has_pending_invite ? (
                        <Badge tone="warning">{locale === "mk" ? "Поканет" : "Invited"}</Badge>
                      ) : (
                        <Badge tone="neutral">{locale === "mk" ? "Без најава" : "No account"}</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3.5">
                      <Badge tone={statusTone(emp.employment_status)}>
                        {translateStatus(emp.employment_status, locale)}
                      </Badge>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center justify-end gap-1.5">
                        <Link
                          href={`/employees/${emp.id}`}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          title={t.common.view}
                        >
                          <Eye size={15} />
                        </Link>
                        <button
                          type="button"
                          onClick={() => openEmployeeForm(emp)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          title={t.common.edit}
                        >
                          <Pencil size={15} />
                        </button>
                        {!emp.profile_id && (
                          <button
                            type="button"
                            onClick={() => {
                              setInviteTarget(emp);
                              setError("");
                              setSuccess("");
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 text-[#0B91B6] hover:bg-sky-50 dark:border-slate-700"
                            title={locale === "mk" ? "Креирај најава" : "Create login"}
                          >
                            <MailPlus size={15} />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeactivateTarget(emp)}
                          className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300"
                          title={
                            emp.employment_status === "ACTIVE"
                              ? t.common.deactivate
                              : t.common.activate
                          }
                        >
                          {emp.employment_status === "ACTIVE" ? (
                            <UserX size={15} className="text-red-500" />
                          ) : (
                            <UserCheck size={15} className="text-emerald-600" />
                          )}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500 dark:border-slate-800">
            <span>
              {t.common.page} {currentPage} {t.common.of} {totalPages} ({filtered.length})
            </span>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPage <= 1}
                onClick={() => setPage((p) => p - 1)}
              >
                {t.common.previous}
              </Button>
              <Button
                size="sm"
                variant="secondary"
                disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => p + 1)}
              >
                {t.common.next}
              </Button>
            </div>
          </div>
        )}
      </Card>

      {/* Create / Edit Modal */}
      <Modal
        open={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditing(null);
        }}
        title={
          editing
            ? locale === "mk"
              ? "Уреди вработен"
              : "Edit Employee"
            : locale === "mk"
              ? "Нов вработен"
              : "New Employee"
        }
        subtitle={
          locale === "mk"
            ? "Е-поштата е опционална за вработени без најава. Промена на дневница додава нов историски запис."
            : "Email is optional for employees without login accounts. Changing daily rate appends a new historical rate."
        }
      >
        <form
          key={editing?.id ?? "new"}
          onSubmit={handleSaveEmployee}
          className="space-y-4"
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Шифра *" : "Employee Code *"}
              <input
                name="employee_code"
                required
                defaultValue={editing?.employee_code ?? ""}
                placeholder="EMP-010"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Работно место" : "Position"}
              <input
                name="job_position"
                defaultValue={editing?.job_position ?? ""}
                placeholder={locale === "mk" ? "Ѕидар / Армирач" : "Mason / Steelworker"}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Име *" : "First Name *"}
              <input name="first_name" required defaultValue={editing?.first_name ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Презиме *" : "Last Name *"}
              <input name="last_name" required defaultValue={editing?.last_name ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Телефон" : "Phone"}
              <input name="phone" defaultValue={editing?.phone ?? ""} placeholder="+389 70 ..." className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Е-пошта (опционално)" : "Email (optional)"}
              <input name="email" type="email" defaultValue={editing?.email ?? ""} className={inputClass} />
            </label>
            <label className={`sm:col-span-2 ${labelClass}`}>
              {locale === "mk" ? "Адреса" : "Address"}
              <input name="address" defaultValue={editing?.address ?? ""} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Датум на вработување" : "Start Date"}
              <input
                name="employment_start_date"
                type="date"
                defaultValue={editing?.employment_start_date ?? todayStr}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {t.common.status}
              <select
                name="employment_status"
                defaultValue={editing?.employment_status ?? "ACTIVE"}
                className={inputClass}
              >
                <option value="ACTIVE">{t.status.ACTIVE}</option>
                <option value="INACTIVE">{t.status.INACTIVE}</option>
                <option value="SUSPENDED">{t.status.SUSPENDED}</option>
                <option value="TERMINATED">{t.status.TERMINATED}</option>
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Дневница за 8ч (МКД)" : "Daily Rate for 8h (MKD)"}
              <input
                name="daily_rate"
                type="number"
                min={0}
                step="0.01"
                defaultValue={editing?.daily_rate ?? ""}
                placeholder="2000"
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Дневницата важи од" : "Rate Effective From"}
              <input
                name="effective_from"
                type="date"
                defaultValue={todayStr}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Коефициент прекувремена (опц.)" : "Overtime Multiplier (opt.)"}
              <input
                name="overtime_multiplier"
                type="number"
                min={1}
                max={5}
                step="0.05"
                defaultValue={editing?.overtime_multiplier ?? 1}
                className={inputClass}
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Додели на проект" : "Assign Project"}
              <select name="project_id" defaultValue="" className={inputClass}>
                <option value="">—</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setFormOpen(false)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t.common.saving : t.common.save}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Login Modal */}
      <Modal
        open={Boolean(inviteTarget)}
        onClose={() => setInviteTarget(null)}
        title={locale === "mk" ? "Креирај најава со лозинка" : "Create Login with Password"}
        subtitle={
          inviteTarget
            ? `${inviteTarget.first_name} ${inviteTarget.last_name} (${inviteTarget.employee_code})`
            : ""
        }
        maxWidth="max-w-md"
      >
        <form onSubmit={handleCreateAccount} className="space-y-4">
          <label className={labelClass}>
            {locale === "mk" ? "Е-пошта *" : "Email *"}
            <input
              name="email"
              type="email"
              required
              defaultValue={inviteTarget?.email ?? ""}
              className={inputClass}
            />
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Улога" : "Role"}
            <select name="role" defaultValue="WORKER" className={inputClass}>
              <option value="WORKER">{t.roles.WORKER}</option>
              {isOwner && <option value="ADMIN">{t.roles.ADMIN}</option>}
            </select>
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Лозинка (мин. 8 знаци) *" : "Password (min. 8 chars) *"}
            <input name="password" type="password" required minLength={8} className={inputClass} />
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Потврди лозинка *" : "Confirm password *"}
            <input name="confirm_password" type="password" required minLength={8} className={inputClass} />
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setInviteTarget(null)}>
              {t.common.cancel}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving
                ? t.common.saving
                : locale === "mk"
                  ? "Креирај најава"
                  : "Create Login"}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleToggleStatus}
        loading={saving}
        danger={deactivateTarget?.employment_status === "ACTIVE"}
        title={
          deactivateTarget?.employment_status === "ACTIVE"
            ? locale === "mk"
              ? "Деактивирај вработен?"
              : "Deactivate employee?"
            : locale === "mk"
              ? "Активирај вработен?"
              : "Activate employee?"
        }
        description={
          deactivateTarget?.employment_status === "ACTIVE"
            ? locale === "mk"
              ? "Вработениот нема да може да се најавува, но сите негови историски записи за присутност и плати остануваат зачувани."
              : "The employee will be deactivated while preserving all attendance and payroll history."
            : locale === "mk"
              ? "Вработениот повторно ќе стане активен."
              : "The employee will be restored to active status."
        }
        confirmLabel={t.common.confirm}
        cancelLabel={t.common.cancel}
      />
    </div>
  );
}
