import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireUser } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { getSkopjeDateString } from "@/lib/calculations/attendance";
import { WorkerAttendanceClient } from "@/features/attendance/worker-attendance-client";

export const instant = false;

export default async function WorkerAttendancePage() {
  await connection();
  const ctx = await requireUser();
  const supabase = await createClient();
  const today = getSkopjeDateString();

  const [activeRes, projectsRes, sitesRes, historyRes, settingsRes] = await Promise.all([
    ctx.employeeId
      ? supabase
          .from("attendance")
          .select("id, clock_in_at, status, break_minutes, projects(name), construction_sites(name)")
          .eq("employee_id", ctx.employeeId)
          .in("status", ["CLOCKED_IN", "ON_BREAK"])
          .order("clock_in_at", { ascending: false })
          .limit(1)
          .maybeSingle()
      : Promise.resolve({ data: null }),
    supabase
      .from("projects")
      .select("id, name")
      .eq("company_id", ctx.companyId)
      .in("status", ["ACTIVE", "PLANNED"])
      .order("name"),
    supabase
      .from("construction_sites")
      .select("id, project_id, name")
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("name"),
    ctx.employeeId
      ? supabase
          .from("attendance")
          .select("id, work_date, clock_in_at, clock_out_at, break_minutes, eligible_minutes, status, approved, projects(name)")
          .eq("employee_id", ctx.employeeId)
          .order("clock_in_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [] }),
    supabase
      .from("company_settings")
      .select("geofence_enabled, geofence_radius_m")
      .eq("company_id", ctx.companyId)
      .maybeSingle(),
  ]);

  const geofenceEnabled = Boolean(settingsRes.data?.geofence_enabled);
  const geofenceRadiusM = settingsRes.data?.geofence_radius_m ?? null;

  const activeData = activeRes.data;
  const activeProj = activeData?.projects
    ? Array.isArray(activeData.projects)
      ? activeData.projects[0]
      : activeData.projects
    : null;
  const activeSite = activeData?.construction_sites
    ? Array.isArray(activeData.construction_sites)
      ? activeData.construction_sites[0]
      : activeData.construction_sites
    : null;

  let activePhotos: Array<{ id: string; url: string; created_at: string }> = [];
  if (activeData?.id) {
    const { data: photoRows } = await supabase
      .from("attendance_photos")
      .select("id, storage_path, created_at")
      .eq("attendance_id", activeData.id)
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(12);

    activePhotos = (
      await Promise.all(
        (photoRows ?? []).map(async (photo) => {
          const { data } = await supabase.storage
            .from("attendance-photos")
            .createSignedUrl(photo.storage_path, 3600);
          return {
            id: photo.id,
            url: data?.signedUrl || "",
            created_at: photo.created_at,
          };
        }),
      )
    ).filter((photo) => Boolean(photo.url));
  }

  const history = (historyRes.data ?? []).map((row) => {
    const p = Array.isArray(row.projects) ? row.projects[0] : row.projects;
    return {
      id: row.id,
      work_date: row.work_date,
      clock_in_at: row.clock_in_at,
      clock_out_at: row.clock_out_at,
      break_minutes: row.break_minutes,
      eligible_minutes: row.eligible_minutes,
      status: row.status,
      approved: row.approved,
      project_name: p?.name ?? null,
    };
  });

  const todayMinutes = history
    .filter((h) => h.work_date === today)
    .reduce((sum, h) => sum + h.eligible_minutes, 0);

  return (
    <AppShell
      title="Присутност"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <WorkerAttendanceClient
        activeSession={
          activeData
            ? {
                id: activeData.id,
                clock_in_at: activeData.clock_in_at ?? "",
                status: activeData.status,
                break_minutes: activeData.break_minutes,
                project_name: activeProj?.name ?? null,
                site_name: activeSite?.name ?? null,
              }
            : null
        }
        projects={projectsRes.data ?? []}
        sites={sitesRes.data ?? []}
        todayMinutes={todayMinutes}
        geofenceEnabled={geofenceEnabled}
        geofenceRadiusM={geofenceRadiusM}
        companyId={ctx.companyId}
        employeeId={ctx.employeeId ?? ""}
        activePhotos={activePhotos}
        history={history}
      />
    </AppShell>
  );
}
