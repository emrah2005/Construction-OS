"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { usePreferences } from "@/i18n/client";
import { AlertBanner, Button, Card, inputClass, labelClass } from "@/components/ui/primitives";
import { submitDailyReportAction } from "./actions";

interface ExistingReport {
  id: string;
  report_date: string;
  project_id: string | null;
  site_id: string | null;
  work_description: string;
  problems: string;
  notes: string;
  hours_worked: number;
  status: string;
}

export function WorkerReportClient({
  projects,
  sites,
  today,
  existing,
}: {
  projects: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; project_id: string; name: string }>;
  today: string;
  existing: ExistingReport | null;
}) {
  const router = useRouter();
  const { locale } = usePreferences();

  const [reportDate, setReportDate] = useState(existing?.report_date ?? today);
  const [projectId, setProjectId] = useState(existing?.project_id ?? projects[0]?.id ?? "");
  const [siteId, setSiteId] = useState(existing?.site_id ?? "");
  const [hours, setHours] = useState(existing ? String(existing.hours_worked) : "8");
  const [workDescription, setWorkDescription] = useState(existing?.work_description ?? "");
  const [problems, setProblems] = useState(existing?.problems ?? "");
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const filteredSites = sites.filter((s) => !projectId || s.project_id === projectId);
  const locked = existing?.status === "APPROVED";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const hoursNumber = Number(hours);
    if (!Number.isFinite(hoursNumber) || hoursNumber < 0 || hoursNumber > 24) {
      setError(locale === "mk" ? "Внесете валидни часови (0-24)." : "Enter valid hours (0-24).");
      return;
    }

    setBusy(true);
    setError("");
    setSuccess("");
    const res = await submitDailyReportAction({
      report_date: reportDate,
      project_id: projectId,
      site_id: siteId || "",
      work_description: workDescription,
      problems,
      notes,
      hours_worked: hoursNumber,
      completed_tasks: [],
    });
    setBusy(false);

    if (res.error) {
      setError(res.error);
      return;
    }

    setSuccess(
      locale === "mk"
        ? "Дневниот извештај е зачуван."
        : "Daily report saved.",
    );
    router.refresh();
  }

  if (locked) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <AlertBanner
          type="info"
          message={
            locale === "mk"
              ? "Денешниот извештај е одобрен и не може да се менува."
              : "Today's report is approved and cannot be edited."
          }
        />
      </div>
    );
  }

  if (projects.length === 0) {
    return (
      <div className="mx-auto max-w-2xl">
        <Card className="p-6 text-sm text-slate-500">
          {locale === "mk"
            ? "Нема активни проекти за дневен извештај."
            : "No active projects available for a daily report."}
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card className="p-6">
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Датум" : "Date"}
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className={inputClass}
                required
              />
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Часови" : "Hours"}
              <input
                type="number"
                min={0}
                max={24}
                step="0.25"
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className={inputClass}
                required
              />
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className={labelClass}>
              {locale === "mk" ? "Проект" : "Project"}
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setSiteId("");
                }}
                className={inputClass}
                required
              >
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
            <label className={labelClass}>
              {locale === "mk" ? "Градилиште" : "Site"}
              <select
                value={siteId}
                onChange={(e) => setSiteId(e.target.value)}
                className={inputClass}
              >
                <option value="">{locale === "mk" ? "Без градилиште" : "No site"}</option>
                {filteredSites.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <label className={labelClass}>
            {locale === "mk" ? "Опишете ја завршената работа" : "Work performed"}
            <textarea
              value={workDescription}
              onChange={(e) => setWorkDescription(e.target.value)}
              className={inputClass}
              rows={5}
              required
            />
          </label>

          <label className={labelClass}>
            {locale === "mk" ? "Проблеми" : "Problems"}
            <textarea
              value={problems}
              onChange={(e) => setProblems(e.target.value)}
              className={inputClass}
              rows={3}
            />
          </label>

          <label className={labelClass}>
            {locale === "mk" ? "Белешки" : "Notes"}
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className={inputClass}
              rows={3}
            />
          </label>

          <div className="flex justify-end">
            <Button type="submit" disabled={busy || !projectId}>
              {busy
                ? locale === "mk"
                  ? "Зачувување…"
                  : "Saving…"
                : locale === "mk"
                  ? "Поднеси извештај"
                  : "Submit Report"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
