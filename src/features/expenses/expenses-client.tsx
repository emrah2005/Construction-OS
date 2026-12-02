"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Paperclip, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePreferences } from "@/i18n/client";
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
} from "@/components/ui/primitives";
import { deleteExpenseAction, saveExpenseAction } from "./actions";

export interface ExpenseItem {
  id: string;
  expense_date: string;
  category: string;
  amount: number;
  description: string | null;
  project_id: string | null;
  site_id: string | null;
  supplier_id: string | null;
  receipt_path: string | null;
  receipt_url: string | null;
  project_name: string | null;
  site_name: string | null;
  supplier_name: string | null;
}

const CATEGORIES = ["MATERIALS", "FUEL", "MACHINE_SERVICE", "OTHER"] as const;

function categoryLabel(category: string, locale: "mk" | "en") {
  const map: Record<string, { mk: string; en: string }> = {
    MATERIALS: { mk: "Материјали", en: "Materials" },
    FUEL: { mk: "Гориво", en: "Fuel" },
    MACHINE_SERVICE: { mk: "Сервис на машини", en: "Machine service" },
    OTHER: { mk: "Друго", en: "Other" },
  };
  return map[category]?.[locale === "mk" ? "mk" : "en"] ?? category;
}

export function ExpensesClient({
  expenses,
  projects,
  sites,
  suppliers,
  companyId,
  defaultMonth,
}: {
  expenses: ExpenseItem[];
  projects: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; project_id: string; name: string }>;
  suppliers: Array<{ id: string; name: string }>;
  companyId: string;
  defaultMonth: string;
}) {
  const router = useRouter();
  const { locale } = usePreferences();
  const [month, setMonth] = useState(defaultMonth);
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseItem | null>(null);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [formProjectId, setFormProjectId] = useState("");
  const [formSiteId, setFormSiteId] = useState("");
  const [receiptPath, setReceiptPath] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptFileName, setReceiptFileName] = useState("");

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((expense) => {
      if (month && !expense.expense_date.startsWith(month)) return false;
      if (!q) return true;
      return `${expense.description ?? ""} ${expense.project_name ?? ""} ${expense.site_name ?? ""} ${expense.supplier_name ?? ""} ${categoryLabel(expense.category, locale)}`
        .toLowerCase()
        .includes(q);
    });
  }, [expenses, month, search, locale]);

  const totals = useMemo(() => {
    const byCategory: Record<string, number> = {};
    let total = 0;
    for (const expense of filtered) {
      const amount = Number(expense.amount || 0);
      total += amount;
      byCategory[expense.category] = (byCategory[expense.category] ?? 0) + amount;
    }
    return { total, byCategory };
  }, [filtered]);

  const filteredSites = sites.filter((site) => !formProjectId || site.project_id === formProjectId);

  function openModal(expense?: ExpenseItem) {
    setEditing(expense ?? null);
    setFormProjectId(expense?.project_id ?? "");
    setFormSiteId(expense?.site_id ?? "");
    setReceiptPath(expense?.receipt_path ?? "");
    setReceiptFile(null);
    setReceiptFileName("");
    setError("");
    setModalOpen(true);
  }

  async function handleSave(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    const form = new FormData(event.currentTarget);
    let path = receiptPath;

    if (receiptFile) {
      const supabase = createClient();
      const safeName = `${Date.now()}-${receiptFile.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      path = `${companyId}/expenses/${safeName}`;
      const { error: uploadError } = await supabase.storage
        .from("expense-receipts")
        .upload(path, receiptFile, { upsert: false });
      if (uploadError) {
        setSaving(false);
        setError(uploadError.message);
        return;
      }
    }

    const res = await saveExpenseAction(
      {
        project_id: String(form.get("project_id") || ""),
        site_id: String(form.get("site_id") || ""),
        supplier_id: String(form.get("supplier_id") || ""),
        category: String(form.get("category") || "OTHER") as (typeof CATEGORIES)[number],
        amount: Number(form.get("amount") || 0),
        expense_date: String(form.get("expense_date") || ""),
        description: String(form.get("description") || "").trim(),
        receipt_path: path,
      },
      editing?.id,
    );
    setSaving(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setModalOpen(false);
    setEditing(null);
    setSuccess(locale === "mk" ? "Трошокот е зачуван." : "Expense saved.");
    router.refresh();
  }

  async function handleDelete(id: string) {
    if (!window.confirm(locale === "mk" ? "Да се избрише трошокот?" : "Delete this expense?")) return;
    setDeletingId(id);
    setError("");
    const res = await deleteExpenseAction(id);
    setDeletingId(null);
    if (res.error) setError(res.error);
    else {
      setSuccess(locale === "mk" ? "Трошокот е избришан." : "Expense deleted.");
      router.refresh();
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">
            {locale === "mk" ? "Трошоци" : "Expenses"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {locale === "mk"
              ? "Материјали, гориво, сервис на машини и други трошоци по месец."
              : "Materials, fuel, machine service and other monthly expenses."}
          </p>
        </div>
        <Button onClick={() => openModal()}>
          <Plus size={17} />
          {locale === "mk" ? "Нов трошок" : "New Expense"}
        </Button>
      </div>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs font-semibold uppercase text-slate-400">{locale === "mk" ? "Месец" : "Month"}</p>
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className={`${inputClass} mt-2`} />
        </Card>
        <Card className="p-4 sm:col-span-2 lg:col-span-4">
          <p className="text-xs font-semibold uppercase text-slate-400">{locale === "mk" ? "Вкупно" : "Total"}</p>
          <p className="mt-2 text-2xl font-bold text-[#07172B] dark:text-white">{formatMkd(totals.total, locale)}</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {CATEGORIES.map((category) => (
              <Badge key={category} tone="info">
                {categoryLabel(category, locale)}: {formatMkd(totals.byCategory[category] ?? 0, locale)}
              </Badge>
            ))}
          </div>
        </Card>
      </div>

      <Card>
        <div className="border-b border-slate-200 p-4 dark:border-slate-800">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={locale === "mk" ? "Пребарај трошоци…" : "Search expenses…"}
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </div>
        {filtered.length === 0 ? (
          <EmptyState title={locale === "mk" ? "Нема трошоци" : "No expenses"} />
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((expense) => (
              <div key={expense.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-[#07172B] dark:text-white">{expense.description || categoryLabel(expense.category, locale)}</p>
                    <Badge tone="neutral">{categoryLabel(expense.category, locale)}</Badge>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    {expense.expense_date}
                    {expense.project_name ? ` · ${expense.project_name}` : ""}
                    {expense.site_name ? ` · ${expense.site_name}` : ""}
                    {expense.supplier_name ? ` · ${expense.supplier_name}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <p className="font-bold text-[#07172B] dark:text-white">{formatMkd(Number(expense.amount), locale)}</p>
                  {expense.receipt_url && (
                    <a href={expense.receipt_url} target="_blank" rel="noreferrer" className="text-slate-500 hover:text-[#0B91B6]" title={locale === "mk" ? "Приказ на сметка" : "View receipt"}>
                      <Paperclip size={16} />
                    </a>
                  )}
                  <button type="button" onClick={() => openModal(expense)} className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300" title={locale === "mk" ? "Уреди" : "Edit"}>
                    <Pencil size={14} />
                  </button>
                  <button type="button" onClick={() => handleDelete(expense.id)} disabled={deletingId === expense.id} className="rounded-lg border border-slate-200 p-1.5 text-red-600 hover:bg-red-50 dark:border-slate-700 dark:text-red-400" title={locale === "mk" ? "Избриши" : "Delete"}>
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditing(null);
        }}
        title={editing ? (locale === "mk" ? "Уреди трошок" : "Edit Expense") : locale === "mk" ? "Нов трошок" : "New Expense"}
      >
        <form key={editing?.id ?? "new"} onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Датум *" : "Date *"}
              <input name="expense_date" type="date" required defaultValue={editing?.expense_date ?? new Date().toISOString().slice(0, 10)} className={inputClass} />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Категорија *" : "Category *"}
              <select name="category" required defaultValue={editing?.category ?? "OTHER"} className={inputClass}>
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>{categoryLabel(category, locale)}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Проект" : "Project"}
              <select name="project_id" value={formProjectId} onChange={(e) => { setFormProjectId(e.target.value); setFormSiteId(""); }} className={inputClass}>
                <option value="">—</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>{project.name}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Градилиште" : "Site"}
              <select name="site_id" value={formSiteId} onChange={(e) => setFormSiteId(e.target.value)} className={inputClass}>
                <option value="">—</option>
                {filteredSites.map((site) => (
                  <option key={site.id} value={site.id}>{site.name}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Добавувач" : "Supplier"}
              <select name="supplier_id" defaultValue={editing?.supplier_id ?? ""} className={inputClass}>
                <option value="">—</option>
                {suppliers.map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>{supplier.name}</option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Износ (МКД) *" : "Amount (MKD) *"}
              <input name="amount" type="number" min="0.01" step="0.01" required defaultValue={editing?.amount ?? ""} className={inputClass} />
            </label>
          </div>
          <label className={labelClass}>
            {locale === "mk" ? "Опис" : "Description"}
            <textarea name="description" rows={3} defaultValue={editing?.description ?? ""} className={inputClass} />
          </label>
          <label className={labelClass}>
            {locale === "mk" ? "Сметка / прилог" : "Receipt / attachment"}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              onChange={(e) => {
                const file = e.target.files?.[0] ?? null;
                setReceiptFile(file);
                setReceiptFileName(file?.name ?? "");
              }}
              className={inputClass}
            />
            {(receiptFileName || receiptPath) && (
              <span className="mt-1 block text-xs text-slate-500">
                {receiptFileName || (locale === "mk" ? "Прикачена сметка" : "Receipt attached")}
              </span>
            )}
          </label>
          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>{locale === "mk" ? "Откажи" : "Cancel"}</Button>
            <Button type="submit" disabled={saving}>{saving ? (locale === "mk" ? "Се зачувува…" : "Saving…") : locale === "mk" ? "Зачувај" : "Save"}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
