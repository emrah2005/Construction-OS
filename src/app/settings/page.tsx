import { connection } from "next/server";
import { AppShell } from "@/components/layout/app-shell";
import { requireManager } from "@/lib/permissions/auth";
import { createClient } from "@/lib/supabase/server";
import { SettingsClient } from "@/features/settings/settings-client";

export const instant = false;

export default async function SettingsPage() {
  await connection();
  const ctx = await requireManager();
  const supabase = await createClient();

  const [companyRes, settingsRes] = await Promise.all([
    supabase
      .from("companies")
      .select("id, name, legal_name, tax_id, address, phone, email, website")
      .eq("id", ctx.companyId)
      .maybeSingle(),
    supabase
      .from("company_settings")
      .select("geofence_enabled, geofence_latitude, geofence_longitude, geofence_radius_m")
      .eq("company_id", ctx.companyId)
      .maybeSingle(),
  ]);

  return (
    <AppShell
      title="Поставки"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <SettingsClient
        company={companyRes.data ?? { id: ctx.companyId, name: ctx.companyName }}
        settings={settingsRes.data ?? {}}
      />
    </AppShell>
  );
}
