"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, Camera, CheckCircle2, Phone, Play, Send, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePreferences } from "@/i18n/client";
import { translateStatus } from "@/i18n";
import { formatSkopjeDateTime } from "@/lib/calculations/attendance";
import {
  AlertBanner,
  Badge,
  Button,
  Card,
  inputClass,
  statusTone,
} from "@/components/ui/primitives";
import {
  addTaskCommentAction,
  registerTaskPhotoAction,
  updateTaskStatusAction,
} from "./actions";

export interface TaskDetailData {
  id: string;
  title: string;
  description: string | null;
  status: string;
  priority: string;
  deadline: string | null;
  rejection_reason: string | null;
  project_name: string | null;
  site_name: string | null;
  supervisor_name: string | null;
  supervisor_phone: string | null;
  assignees: string[];
  comments: Array<{
    id: string;
    body: string;
    authorName: string;
    created_at: string;
  }>;
  photos: Array<{
    id: string;
    url: string;
    caption: string | null;
    created_at: string;
  }>;
  activity: Array<{
    id: string;
    action: string;
    actorName: string;
    created_at: string;
  }>;
}

export function TaskDetailClient({
  task,
  companyId,
  employeeId,
  isManager,
}: {
  task: TaskDetailData;
  companyId: string;
  employeeId: string | null;
  isManager: boolean;
}) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [comment, setComment] = useState("");
  const [rejectReason, setRejectReason] = useState("");
  const [showRejectBox, setShowRejectBox] = useState(false);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function handleStatus(nextStatus: string) {
    setBusy(true);
    setError("");
    const res = await updateTaskStatusAction(
      task.id,
      nextStatus,
      nextStatus === "REJECTED" ? rejectReason : undefined,
    );
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setShowRejectBox(false);
    setRejectReason("");
    setSuccess(locale === "mk" ? "Статусот е ажуриран." : "Status updated.");
    router.refresh();
  }

  async function handleComment(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!comment.trim()) return;
    setBusy(true);
    setError("");
    const res = await addTaskCommentAction(task.id, comment);
    setBusy(false);
    if (res.error) setError(res.error);
    else {
      setComment("");
      router.refresh();
    }
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      setError(locale === "mk" ? "Максимум 10 MB по датотека." : "Max 10 MB per file.");
      return;
    }

    setUploading(true);
    setError("");
    try {
      const supabase = createClient();
      const folderOwner = employeeId || "manager";
      const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
      const path = `${companyId}/${folderOwner}/${task.id}/${safeName}`;

      const { error: uploadError } = await supabase.storage
        .from("task-photos")
        .upload(path, file, { upsert: false });

      if (uploadError) {
        setError(uploadError.message);
        setUploading(false);
        return;
      }

      const regRes = await registerTaskPhotoAction(task.id, path, file.name);
      if (regRes.error) setError(regRes.error);
      else {
        setSuccess(locale === "mk" ? "Фотографијата е прикачена." : "Photo uploaded.");
        router.refresh();
      }
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  return (
    <div className="space-y-6">
      <Link
        href={isManager ? "/tasks" : "/my-tasks"}
        className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B91B6] hover:underline"
      >
        <ArrowLeft size={16} /> {locale === "mk" ? "Назад кон задачи" : "Back to Tasks"}
      </Link>

      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {success && <AlertBanner type="success" message={success} onClose={() => setSuccess("")} />}

      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-2xl font-bold text-[#07172B] dark:text-white">{task.title}</h2>
              <Badge tone={statusTone(task.status)}>{translateStatus(task.status, locale)}</Badge>
              <Badge tone={task.priority === "URGENT" || task.priority === "HIGH" ? "danger" : "neutral"}>
                {task.priority}
              </Badge>
            </div>
            <p className="mt-1 text-sm text-slate-500">
              {task.project_name || "—"} {task.site_name ? `· ${task.site_name}` : ""} ·{" "}
              {task.assignees.join(", ") || "—"}
            </p>
            {(task.supervisor_name || task.supervisor_phone) && (
              <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-sky-200 bg-sky-50 p-3 text-sm text-sky-900 dark:border-sky-900/60 dark:bg-sky-950/40 dark:text-sky-200">
                <Phone size={16} className="shrink-0" />
                <div>
                  <p className="font-semibold">{locale === "mk" ? "Надлежен" : "Supervisor"}</p>
                  <p>
                    {task.supervisor_name || "—"}
                    {task.supervisor_phone && (
                      <>
                        {" · "}
                        <a href={`tel:${task.supervisor_phone}`} className="font-semibold underline">
                          {task.supervisor_phone}
                        </a>
                      </>
                    )}
                  </p>
                </div>
              </div>
            )}
            {task.description && (
              <p className="mt-4 whitespace-pre-wrap text-sm text-slate-700 dark:text-slate-200">
                {task.description}
              </p>
            )}
            {task.rejection_reason && (
              <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                <strong>{locale === "mk" ? "Причина за одбивање:" : "Rejection reason:"}</strong>{" "}
                {task.rejection_reason}
              </div>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            {task.status === "NEW" || task.status === "REJECTED" ? (
              <Button variant="cyan" disabled={busy} onClick={() => handleStatus("IN_PROGRESS")}>
                <Play size={16} />
                {locale === "mk" ? "Започни" : "Start"}
              </Button>
            ) : null}
            {task.status === "IN_PROGRESS" ? (
              <Button disabled={busy} onClick={() => handleStatus("COMPLETED")}>
                <CheckCircle2 size={16} />
                {locale === "mk" ? "Означи завршена" : "Mark Completed"}
              </Button>
            ) : null}
            {isManager && task.status === "COMPLETED" && (
              <>
                <Button variant="cyan" disabled={busy} onClick={() => handleStatus("APPROVED")}>
                  <CheckCircle2 size={16} />
                  {t.common.approve}
                </Button>
                <Button
                  variant="danger"
                  disabled={busy}
                  onClick={() => setShowRejectBox((v) => !v)}
                >
                  <XCircle size={16} />
                  {t.common.reject}
                </Button>
              </>
            )}
          </div>
        </div>

        {showRejectBox && (
          <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-4 sm:flex-row dark:border-slate-800">
            <input
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder={
                locale === "mk" ? "Внесете причина за одбивање…" : "Enter rejection reason…"
              }
              className={inputClass}
            />
            <Button variant="danger" disabled={busy} onClick={() => handleStatus("REJECTED")}>
              {t.common.confirm}
            </Button>
          </div>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Photos */}
        <Card className="p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-bold text-[#07172B] dark:text-white">
              {locale === "mk" ? "Фотографии и прилози" : "Photos & Attachments"}
            </h3>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-[#07172B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#102A46]">
              <Camera size={14} />
              {uploading
                ? t.common.loading
                : locale === "mk"
                  ? "Прикачи фото"
                  : "Upload Photo"}
              <input
                type="file"
                accept="image/*,application/pdf"
                capture="environment"
                className="hidden"
                disabled={uploading}
                onChange={handlePhotoUpload}
              />
            </label>
          </div>

          {task.photos.length === 0 ? (
            <p className="text-sm text-slate-400">{t.common.noRecords}</p>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {task.photos.map((photo) => (
                <a
                  key={photo.id}
                  href={photo.url}
                  target="_blank"
                  rel="noreferrer"
                  className="group overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={photo.url}
                    alt={photo.caption || "Task attachment"}
                    className="h-28 w-full object-cover transition group-hover:scale-105"
                  />
                </a>
              ))}
            </div>
          )}
        </Card>

        {/* Comments */}
        <Card className="p-5">
          <h3 className="mb-4 font-bold text-[#07172B] dark:text-white">
            {locale === "mk" ? "Коментари" : "Comments"}
          </h3>
          <div className="max-h-64 space-y-3 overflow-y-auto">
            {task.comments.length === 0 ? (
              <p className="text-sm text-slate-400">{t.common.noRecords}</p>
            ) : (
              task.comments.map((c) => (
                <div key={c.id} className="rounded-lg bg-slate-50 p-3 text-sm dark:bg-slate-800/60">
                  <div className="flex justify-between text-xs text-slate-400">
                    <span className="font-semibold text-slate-700 dark:text-slate-200">
                      {c.authorName}
                    </span>
                    <span>{formatSkopjeDateTime(c.created_at, locale)}</span>
                  </div>
                  <p className="mt-1 text-slate-700 dark:text-slate-200">{c.body}</p>
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleComment} className="mt-4 flex gap-2">
            <input
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder={locale === "mk" ? "Напишете коментар…" : "Write a comment…"}
              className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-[#28C5F5] dark:border-slate-700 dark:bg-slate-800"
            />
            <Button type="submit" size="sm" disabled={busy || !comment.trim()}>
              <Send size={14} />
            </Button>
          </form>
        </Card>
      </div>

      {/* Activity Timeline */}
      <Card className="p-5">
        <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">
          {locale === "mk" ? "Историја на задачата" : "Task History"}
        </h3>
        {task.activity.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noRecords}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {task.activity.map((act) => (
              <div key={act.id} className="flex items-center justify-between py-2.5">
                <div className="flex items-center gap-2">
                  <Badge tone="info">{act.action}</Badge>
                  <span className="text-slate-600 dark:text-slate-300">{act.actorName}</span>
                </div>
                <span className="text-xs text-slate-400">
                  {formatSkopjeDateTime(act.created_at, locale)}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
