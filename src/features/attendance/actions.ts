"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext, getCurrentUserContext } from "@/lib/permissions/auth";
import { manualAttendanceSchema } from "@/lib/validations/schemas";

export async function clockInAction(input: {
  project_id?: string | null;
  site_id?: string | null;
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
  gps_granted?: boolean;
}) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };
    if (!input.project_id) {
      return { error: "Select a project before clocking in" };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("clock_in", {
      p_project_id: input.project_id || null,
      p_site_id: input.site_id || null,
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
      p_accuracy: input.accuracy ?? null,
      p_gps_granted: Boolean(input.gps_granted),
    });

    if (error) return { error: error.message };

    revalidatePath("/worker/attendance");
    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return { success: true, record: data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to clock in" };
  }
}

export async function startBreakAction() {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };

    const supabase = await createClient();
    const { error } = await supabase.rpc("start_break");
    if (error) return { error: error.message };

    revalidatePath("/worker/attendance");
    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to start break" };
  }
}

export async function endBreakAction() {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };

    const supabase = await createClient();
    const { error } = await supabase.rpc("end_break");
    if (error) return { error: error.message };

    revalidatePath("/worker/attendance");
    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to end break" };
  }
}

export async function clockOutAction(input: {
  lat?: number | null;
  lng?: number | null;
  accuracy?: number | null;
}) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };
    if (!ctx.employeeId) return { error: "Employee profile is required" };

    const supabase = await createClient();
    const { data: active } = await supabase
      .from("attendance")
      .select("id")
      .eq("company_id", ctx.companyId)
      .eq("employee_id", ctx.employeeId)
      .in("status", ["CLOCKED_IN", "ON_BREAK"])
      .maybeSingle();

    if (!active) return { error: "No active attendance session" };

    const { count } = await supabase
      .from("attendance_photos")
      .select("id", { count: "exact", head: true })
      .eq("attendance_id", active.id)
      .eq("company_id", ctx.companyId);

    if (!count) {
      return { error: "Attach at least one work photo before clock out" };
    }

    const { data, error } = await supabase.rpc("clock_out", {
      p_lat: input.lat ?? null,
      p_lng: input.lng ?? null,
      p_accuracy: input.accuracy ?? null,
    });

    if (error) return { error: error.message };

    revalidatePath("/worker/attendance");
    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return { success: true, record: data };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to clock out" };
  }
}

export async function registerAttendancePhotosAction(
  attendanceId: string,
  storagePaths: string[],
) {
  try {
    const ctx = await getCurrentUserContext();
    if (!ctx) return { error: "Unauthorized" };
    if (!ctx.employeeId) {
      return { error: "Employee profile is required" };
    }
    if (!attendanceId || !Array.isArray(storagePaths) || storagePaths.length === 0) {
      return { error: "No photos selected" };
    }
    if (storagePaths.length > 20) {
      return { error: "Too many photos" };
    }

    const cleanPaths = storagePaths.map((path) => String(path).trim()).filter(Boolean);
    if (cleanPaths.length === 0) return { error: "No photos selected" };

    const supabase = await createClient();
    const { data: attendance, error: attendanceError } = await supabase
      .from("attendance")
      .select("id")
      .eq("id", attendanceId)
      .eq("company_id", ctx.companyId)
      .eq("employee_id", ctx.employeeId)
      .in("status", ["CLOCKED_IN", "ON_BREAK"])
      .maybeSingle();

    if (attendanceError) return { error: attendanceError.message };
    if (!attendance) return { error: "No active attendance session" };

    const { error } = await supabase.from("attendance_photos").insert(
      cleanPaths.map((storage_path) => ({
        company_id: ctx.companyId,
        attendance_id: attendanceId,
        employee_id: ctx.employeeId,
        storage_path,
        uploaded_by: ctx.userId,
      })),
    );

    if (error) return { error: error.message };

    revalidatePath("/worker/attendance");
    revalidatePath("/attendance");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to register photos" };
  }
}

export async function adminUpsertAttendanceAction(formData: Record<string, unknown>) {
  try {
    await assertManagerContext();
    const parsed = manualAttendanceSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid attendance input" };
    }

    const v = parsed.data;
    const clockInIso = new Date(v.clock_in_at).toISOString();
    const clockOutIso = v.clock_out_at ? new Date(v.clock_out_at).toISOString() : null;

    const supabase = await createClient();
    const { error } = await supabase.rpc("admin_upsert_attendance", {
      p_attendance_id: v.attendance_id || null,
      p_employee_id: v.employee_id,
      p_project_id: v.project_id || null,
      p_site_id: v.site_id || null,
      p_clock_in_at: clockInIso,
      p_clock_out_at: clockOutIso,
      p_break_minutes: v.break_minutes,
      p_approved: v.approved,
      p_reason: v.reason || null,
      p_notes: v.notes || null,
    });

    if (error) return { error: error.message };

    revalidatePath("/attendance");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save attendance" };
  }
}

export async function approveAttendanceAction(attendanceId: string, approved: boolean) {
  try {
    const ctx = await assertManagerContext();
    const supabase = await createClient();

    const { error } = await supabase
      .from("attendance")
      .update({
        approved,
        approved_by: approved ? ctx.userId : null,
        approved_at: approved ? new Date().toISOString() : null,
      })
      .eq("id", attendanceId)
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };

    revalidatePath("/attendance");
    revalidatePath("/payroll");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to approve attendance" };
  }
}
