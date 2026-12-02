"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { assertManagerContext } from "@/lib/permissions/auth";
import { companyProfileSchema, geofenceSchema } from "@/lib/validations/schemas";

export async function saveCompanyProfileAction(formData: {
  name: string;
  legal_name?: string;
  tax_id?: string;
  address?: string;
  phone?: string;
  email?: string;
  website?: string;
}) {
  try {
    const ctx = await assertManagerContext();
    const parsed = companyProfileSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid company data" };
    }

    const supabase = await createClient();
    const v = parsed.data;
    const { error } = await supabase
      .from("companies")
      .update({
        name: v.name,
        legal_name: v.legal_name || null,
        tax_id: v.tax_id || null,
        address: v.address || null,
        phone: v.phone || null,
        email: v.email || null,
        website: v.website || null,
      })
      .eq("id", ctx.companyId);

    if (error) return { error: error.message };

    revalidatePath("/settings");
    revalidatePath("/dashboard");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save company profile" };
  }
}

export async function saveGeofenceAction(formData: {
  geofence_enabled: boolean;
  geofence_latitude?: number;
  geofence_longitude?: number;
  geofence_radius_m: number;
}) {
  try {
    const ctx = await assertManagerContext();
    const parsed = geofenceSchema.safeParse(formData);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Invalid geofence data" };
    }

    const v = parsed.data;
    if (v.geofence_enabled && (v.geofence_latitude == null || v.geofence_longitude == null)) {
      return { error: "Set latitude and longitude or disable geofence" };
    }

    const supabase = await createClient();
    const { error } = await supabase
      .from("company_settings")
      .update({
        geofence_enabled: v.geofence_enabled,
        geofence_latitude: v.geofence_latitude ?? null,
        geofence_longitude: v.geofence_longitude ?? null,
        geofence_radius_m: v.geofence_radius_m,
      })
      .eq("company_id", ctx.companyId);

    if (error) return { error: error.message };

    revalidatePath("/settings");
    revalidatePath("/worker/attendance");
    return { success: true };
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Failed to save geofence settings" };
  }
}
