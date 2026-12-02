"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, Coffee, LogIn, LogOut, MapPin, Play } from "lucide-react";
import { usePreferences } from "@/i18n/client";
import { createClient } from "@/lib/supabase/client";
import { translateStatus } from "@/i18n";
import {
  formatMinutesAsHours,
  formatSkopjeDateTime,
  formatSkopjeTime,
} from "@/lib/calculations/attendance";
import { AlertBanner, Badge, Button, Card, inputClass, labelClass, statusTone } from "@/components/ui/primitives";
import {
  clockInAction,
  clockOutAction,
  endBreakAction,
  registerAttendancePhotosAction,
  startBreakAction,
} from "./actions";

interface WorkerAttendanceProps {
  activeSession: {
    id: string;
    clock_in_at: string;
    status: string;
    break_minutes: number;
    project_name: string | null;
    site_name: string | null;
  } | null;
  projects: Array<{ id: string; name: string }>;
  sites: Array<{ id: string; project_id: string; name: string }>;
  todayMinutes: number;
  geofenceEnabled: boolean;
  geofenceRadiusM?: number | null;
  companyId: string;
  employeeId: string;
  activePhotos: Array<{ id: string; url: string; created_at: string }>;
  history: Array<{
    id: string;
    work_date: string | null;
    clock_in_at: string | null;
    clock_out_at: string | null;
    break_minutes: number;
    eligible_minutes: number;
    status: string;
    approved: boolean;
    project_name: string | null;
  }>;
}

const GPS_MAX_WAIT_MS = 12000;
const GPS_GOOD_ACCURACY_M = 50;

function captureOptionalGps(): Promise<{
  lat: number | null;
  lng: number | null;
  accuracy: number | null;
  granted: boolean;
}> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve({ lat: null, lng: null, accuracy: null, granted: false });
      return;
    }

    let best: GeolocationPosition | null = null;
    let settled = false;
    let watchId: number | null = null;

    const finish = (position: GeolocationPosition | null) => {
      if (settled) return;
      settled = true;
      if (watchId !== null) navigator.geolocation.clearWatch(watchId);
      if (position) {
        resolve({
          lat: Number(position.coords.latitude.toFixed(6)),
          lng: Number(position.coords.longitude.toFixed(6)),
          accuracy: Number(position.coords.accuracy.toFixed(2)),
          granted: true,
        });
      } else {
        resolve({ lat: null, lng: null, accuracy: null, granted: false });
      }
    };

    watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (!best || pos.coords.accuracy < best.coords.accuracy) {
          best = pos;
        }
        if (pos.coords.accuracy <= GPS_GOOD_ACCURACY_M) {
          finish(pos);
        }
      },
      () => finish(best),
      { enableHighAccuracy: true, timeout: GPS_MAX_WAIT_MS, maximumAge: 0 },
    );

    setTimeout(() => finish(best), GPS_MAX_WAIT_MS + 500);
  });
}

export function WorkerAttendanceClient({
  activeSession,
  projects,
  sites,
  todayMinutes,
  geofenceEnabled,
  geofenceRadiusM,
  companyId,
  employeeId,
  activePhotos,
  history,
}: WorkerAttendanceProps) {
  const router = useRouter();
  const { locale, t } = usePreferences();

  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [selectedSiteId, setSelectedSiteId] = useState("");
  const [elapsedText, setElapsedText] = useState("00:00:00");
  const [busy, setBusy] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photosAttachedSessionId, setPhotosAttachedSessionId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");

  const filteredSites = sites.filter(
    (s) => !selectedProjectId || s.project_id === selectedProjectId,
  );
  const hasWorkPhotos =
    activePhotos.length > 0 || photosAttachedSessionId === activeSession?.id;

  useEffect(() => {
    if (!activeSession?.clock_in_at) return;
    const startMs = new Date(activeSession.clock_in_at).getTime();
    const tick = () => {
      const diffSec = Math.max(0, Math.floor((Date.now() - startMs) / 1000));
      const h = Math.floor(diffSec / 3600);
      const m = Math.floor((diffSec % 3600) / 60);
      const s = diffSec % 60;
      setElapsedText(
        `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`,
      );
    };
    const timeout = window.setTimeout(tick, 0);
    const timer = window.setInterval(tick, 1000);
    return () => {
      window.clearTimeout(timeout);
      window.clearInterval(timer);
    };
  }, [activeSession?.clock_in_at]);

  async function handleClockIn() {
    if (!selectedProjectId) {
      setError(
        locale === "mk"
          ? "Изберете проект пред пријава."
          : "Select a project before clocking in.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setInfo("");
    const gps = await captureOptionalGps();
    if (geofenceEnabled && (!gps.granted || gps.lat === null || gps.lng === null)) {
      setBusy(false);
      setError(
        locale === "mk"
          ? "GPS локацијата е задолжителна за пријава. Овозможете ја локацијата и обидете се повторно."
          : "GPS location is required to clock in. Enable location and try again.",
      );
      return;
    }
    const res = await clockInAction({
      project_id: selectedProjectId || null,
      site_id: selectedSiteId || null,
      lat: gps.lat,
      lng: gps.lng,
      accuracy: gps.accuracy,
      gps_granted: gps.granted,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setInfo(
      gps.granted
        ? locale === "mk"
          ? "Успешна пријава (GPS зачуван)."
          : "Clocked in successfully (GPS recorded)."
        : locale === "mk"
          ? "Успешна пријава (без GPS локација)."
          : "Clocked in successfully (without GPS).",
    );
    router.refresh();
  }

  async function handleStartBreak() {
    setBusy(true);
    setError("");
    const res = await startBreakAction();
    setBusy(false);
    if (res.error) setError(res.error);
    else router.refresh();
  }

  async function handleEndBreak() {
    setBusy(true);
    setError("");
    const res = await endBreakAction();
    setBusy(false);
    if (res.error) setError(res.error);
    else router.refresh();
  }

  async function handleClockOut() {
    if (!hasWorkPhotos) {
      setError(
        locale === "mk"
          ? "Прикачете барем една фотографија од завршената работа пред одјава."
          : "Attach at least one work photo before clocking out.",
      );
      return;
    }
    setBusy(true);
    setError("");
    setInfo("");
    const gps = await captureOptionalGps();
    if (geofenceEnabled && (!gps.granted || gps.lat === null || gps.lng === null)) {
      setBusy(false);
      setError(
        locale === "mk"
          ? "GPS локацијата е задолжителна за одјава. Овозможете ја локацијата и обидете се повторно."
          : "GPS location is required to clock out. Enable location and try again.",
      );
      return;
    }
    const res = await clockOutAction({
      lat: gps.lat,
      lng: gps.lng,
      accuracy: gps.accuracy,
    });
    setBusy(false);
    if (res.error) {
      setError(res.error);
      return;
    }
    setInfo(locale === "mk" ? "Успешна одјава од работа." : "Clocked out successfully.");
    router.refresh();
  }

  async function handlePhotoUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";
    if (!activeSession?.id || !companyId || !employeeId || files.length === 0) return;

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];
    const validFiles = files.filter(
      (file) => allowedTypes.includes(file.type) && file.size <= 10 * 1024 * 1024,
    );
    if (validFiles.length !== files.length) {
      setError(
        locale === "mk"
          ? "Дозволени се само JPG/PNG/WebP фотографии до 10MB."
          : "Only JPG/PNG/WebP images up to 10MB are allowed.",
      );
      return;
    }

    const supabase = createClient();
    setUploadingPhotos(true);
    setError("");
    setInfo("");
    try {
      const paths: string[] = [];
      for (let i = 0; i < validFiles.length; i += 1) {
        const file = validFiles[i];
        const safeName = `${Date.now()}-${i}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
        const path = `${companyId}/${employeeId}/${activeSession.id}/${safeName}`;
        const { error: uploadError } = await supabase.storage
          .from("attendance-photos")
          .upload(path, file, { upsert: false });
        if (uploadError) {
          setError(uploadError.message);
          return;
        }
        paths.push(path);
      }

      const res = await registerAttendancePhotosAction(activeSession.id, paths);
      if (res.error) {
        setError(res.error);
        return;
      }
      setPhotosAttachedSessionId(activeSession.id);
      setInfo(
        locale === "mk"
          ? "Фотографиите се прикачени."
          : "Photos attached.",
      );
      router.refresh();
    } finally {
      setUploadingPhotos(false);
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {error && <AlertBanner type="error" message={error} onClose={() => setError("")} />}
      {info && <AlertBanner type="success" message={info} onClose={() => setInfo("")} />}

      {/* Main Clock In / Out Card */}
      <Card className="p-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              {locale === "mk" ? "Тековен статус" : "Current Status"}
            </p>
            <div className="mt-1 flex items-center gap-2">
              <Badge
                tone={
                  activeSession
                    ? activeSession.status === "ON_BREAK"
                      ? "warning"
                      : "success"
                    : "neutral"
                }
              >
                {activeSession
                  ? translateStatus(activeSession.status, locale)
                  : locale === "mk"
                    ? "Не сте пријавени"
                    : "Not Clocked In"}
              </Badge>
            </div>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">
              {locale === "mk" ? "Денес работено" : "Worked Today"}
            </p>
            <p className="text-lg font-bold text-[#07172B] dark:text-white">
              {formatMinutesAsHours(todayMinutes)}
            </p>
          </div>
        </div>

        {activeSession ? (
          <div className="mt-6 space-y-5">
            <div className="rounded-xl bg-[#07172B] p-6 text-center text-white">
              <p className="text-xs uppercase tracking-widest text-[#28C5F5]">
                {activeSession.project_name || (locale === "mk" ? "Активна смена" : "Active Shift")}
                {activeSession.site_name ? ` · ${activeSession.site_name}` : ""}
              </p>
              <p className="mt-2 font-mono text-4xl font-bold tracking-wider">{elapsedText}</p>
              <p className="mt-2 text-xs text-slate-300">
                {locale === "mk" ? "Пријава во:" : "Started at:"}{" "}
                {formatSkopjeTime(activeSession.clock_in_at, locale)} (Europe/Skopje)
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 p-4 dark:border-slate-800">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-[#07172B] dark:text-white">
                    {locale === "mk" ? "Фотографии од денешната работа" : "Today's Work Photos"}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {locale === "mk"
                      ? "Задолжително прикачете барем една фотографија пред одјава."
                      : "At least one photo is required before clock-out."}
                  </p>
                </div>
                <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[#07172B] px-3 py-2 text-xs font-semibold text-white hover:bg-[#102A46] dark:bg-[#28C5F5] dark:text-[#07172B]">
                  <Camera size={14} />
                  {uploadingPhotos
                    ? locale === "mk"
                      ? "Прикачување…"
                      : "Uploading…"
                    : locale === "mk"
                      ? "Прикачи фото"
                      : "Attach Photo"}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    capture="environment"
                    multiple
                    className="hidden"
                    disabled={uploadingPhotos}
                    onChange={handlePhotoUpload}
                  />
                </label>
              </div>
              {activePhotos.length > 0 && (
                <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {activePhotos.map((photo) => (
                    <a
                      key={photo.id}
                      href={photo.url}
                      target="_blank"
                      rel="noreferrer"
                      className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={photo.url}
                        alt="Attendance photo"
                        className="h-20 w-full object-cover"
                      />
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              {activeSession.status === "ON_BREAK" ? (
                <Button size="lg" variant="cyan" onClick={handleEndBreak} disabled={busy}>
                  <Play size={19} />
                  {locale === "mk" ? "Заврши пауза" : "End Break"}
                </Button>
              ) : (
                <Button size="lg" variant="secondary" onClick={handleStartBreak} disabled={busy}>
                  <Coffee size={19} />
                  {locale === "mk" ? "Започни пауза" : "Start Break"}
                </Button>
              )}
              <Button size="lg" variant="danger" onClick={handleClockOut} disabled={busy || !hasWorkPhotos}>
                <LogOut size={19} />
                {locale === "mk" ? "Одјава (Clock Out)" : "Clock Out"}
              </Button>
            </div>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className={labelClass}>
                {t.common.project}
                <select
                  value={selectedProjectId}
                  onChange={(e) => {
                    setSelectedProjectId(e.target.value);
                    setSelectedSiteId("");
                  }}
                  className={inputClass}
                >
                  <option value="">
                    {locale === "mk" ? "Изберете проект" : "Select project"}
                  </option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className={labelClass}>
                {t.common.site}
                <select
                  value={selectedSiteId}
                  onChange={(e) => setSelectedSiteId(e.target.value)}
                  className={inputClass}
                >
                  <option value="">
                    {locale === "mk" ? "Изберете градилиште (опц.)" : "Select site (opt.)"}
                  </option>
                  {filteredSites.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <Button
              size="lg"
              variant="cyan"
              className="w-full py-4 text-base font-bold"
              onClick={handleClockIn}
              disabled={busy || !selectedProjectId}
            >
              <LogIn size={20} />
              {busy
                ? t.common.loading
                : locale === "mk"
                  ? "Пријава на работа (Clock In)"
                  : "Clock In"}
            </Button>

            <p className="flex items-center justify-center gap-1.5 text-xs text-slate-400">
              <MapPin size={13} />
              {geofenceEnabled
                ? locale === "mk"
                  ? `GPS локацијата е задолжителна. Дозволен радиус: ${geofenceRadiusM ?? 200} м.`
                  : `GPS location is required. Allowed radius: ${geofenceRadiusM ?? 200} m.`
                : locale === "mk"
                  ? "Времето се бележи од серверот. GPS локацијата е опционална."
                  : "Timestamps are server-verified. GPS location is optional."}
            </p>
          </div>
        )}
      </Card>

      {/* Personal Attendance History */}
      <Card className="p-5">
        <h3 className="mb-3 font-bold text-[#07172B] dark:text-white">
          {locale === "mk" ? "Моја историја на присутност" : "My Attendance History"}
        </h3>
        {history.length === 0 ? (
          <p className="text-sm text-slate-400">{t.common.noRecords}</p>
        ) : (
          <div className="divide-y divide-slate-100 text-sm dark:divide-slate-800">
            {history.map((item) => (
              <div key={item.id} className="flex items-center justify-between gap-3 py-3">
                <div>
                  <p className="font-semibold text-[#07172B] dark:text-white">
                    {item.work_date || "—"} · {item.project_name || "—"}
                  </p>
                  <p className="text-xs text-slate-500">
                    {formatSkopjeDateTime(item.clock_in_at, locale)} →{" "}
                    {item.clock_out_at ? formatSkopjeTime(item.clock_out_at, locale) : "…"}
                    {item.break_minutes > 0 ? ` (пауза ${item.break_minutes}m)` : ""}
                  </p>
                </div>
                <div className="text-right">
                  <p className="font-semibold">{formatMinutesAsHours(item.eligible_minutes)}</p>
                  <Badge tone={item.approved ? "success" : statusTone(item.status)}>
                    {item.approved
                      ? locale === "mk"
                        ? "Одобрено"
                        : "Approved"
                      : translateStatus(item.status, locale)}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
