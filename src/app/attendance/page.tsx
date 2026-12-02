import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import {
  AdminAttendanceClient,
  type AdminAttendanceRow,
  type CorrectionLogItem,
} from "@/features/attendance/admin-attendance-client";

export const instant = false;

export default async function AttendancePage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();

  const [attRes, corrRes, empRes, projRes, siteRes] = await Promise.all([
    supabase
      .from("attendance")
      .select(
        "id, employee_id, project_id, site_id, work_date, clock_in_at, clock_out_at, break_minutes, eligible_minutes, status, approved, manual_entry, notes, employees(first_name, last_name, employee_code), projects(name)",
      )
      .eq("company_id", ctx.companyId)
      .order("clock_in_at", { ascending: false })
      .limit(120),
    supabase
      .from("attendance_corrections")
      .select("id, attendance_id, reason, created_at, profiles!attendance_corrections_reviewed_by_fkey(first_name, last_name)")
      .eq("company_id", ctx.companyId)
      .order("created_at", { ascending: false })
      .limit(40),
    supabase
      .from("employees")
      .select("id, first_name, last_name, employee_code")
      .eq("company_id", ctx.companyId)
      .order("first_name"),
    supabase
      .from("projects")
      .select("id, name")
      .eq("company_id", ctx.companyId)
      .order("name"),
    supabase
      .from("construction_sites")
      .select("id, project_id, name")
      .eq("company_id", ctx.companyId)
      .eq("active", true)
      .order("name"),
  ]);

  const attendanceIds = (attRes.data ?? []).map((r) => r.id);
  const photosByAttendance = new Map<string, Array<{ id: string; url: string; created_at: string }>>();
  if (attendanceIds.length > 0) {
    const { data: photoRows } = await supabase
      .from("attendance_photos")
      .select("id, attendance_id, storage_path, created_at")
      .eq("company_id", ctx.companyId)
      .in("attendance_id", attendanceIds)
      .order("created_at", { ascending: false })
      .limit(300);

    const photosWithUrls = await Promise.all(
      (photoRows ?? []).map(async (photo) => {
        const { data } = await supabase.storage
          .from("attendance-photos")
          .createSignedUrl(photo.storage_path, 3600);
        return {
          attendance_id: photo.attendance_id,
          id: photo.id,
          url: data?.signedUrl || "",
          created_at: photo.created_at,
        };
      }),
    );

    for (const photo of photosWithUrls) {
      if (!photo.url) continue;
      const list = photosByAttendance.get(photo.attendance_id) ?? [];
      list.push({ id: photo.id, url: photo.url, created_at: photo.created_at });
      photosByAttendance.set(photo.attendance_id, list);
    }
  }

  const records: AdminAttendanceRow[] = (attRes.data ?? []).map((r) => {
    const emp = Array.isArray(r.employees) ? r.employees[0] : r.employees;
    const proj = Array.isArray(r.projects) ? r.projects[0] : r.projects;
    return {
      id: r.id,
      employee_id: r.employee_id,
      employee_name: emp ? `${emp.first_name} ${emp.last_name}`.trim() : "—",
      employee_code: emp?.employee_code ?? "",
      project_id: r.project_id,
      project_name: proj?.name ?? null,
      site_id: r.site_id,
      work_date: r.work_date,
      clock_in_at: r.clock_in_at,
      clock_out_at: r.clock_out_at,
      break_minutes: r.break_minutes,
      eligible_minutes: r.eligible_minutes,
      status: r.status,
      approved: r.approved,
      manual_entry: r.manual_entry,
      notes: r.notes,
      photos: photosByAttendance.get(r.id) ?? [],
    };
  });

  const corrections: CorrectionLogItem[] = (corrRes.data ?? []).map((c) => {
    const reviewer = Array.isArray(c.profiles) ? c.profiles[0] : c.profiles;
    return {
      id: c.id,
      attendance_id: c.attendance_id,
      reason: c.reason,
      created_at: c.created_at,
      reviewer_name: reviewer
        ? `${reviewer.first_name ?? ""} ${reviewer.last_name ?? ""}`.trim() || "Admin"
        : "Admin",
    };
  });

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
      <AdminAttendanceClient
        records={records}
        corrections={corrections}
        employees={empRes.data ?? []}
        projects={projRes.data ?? []}
        sites={siteRes.data ?? []}
      />
    </AppShell>
  );
}
