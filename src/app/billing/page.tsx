import { connection } from "next/server";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getCurrentUserContext, isManagerRole } from "@/lib/permissions/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { BillingClient } from "@/features/billing/billing-client";

export const instant = false;

export default async function BillingPage() {
  await connection();
  // NOTE: uses getCurrentUserContext (not requireManager) because requireManager
  // redirects inactive subscriptions here — that would loop.
  const ctx = await getCurrentUserContext();
  if (!ctx) redirect("/login");
  if (!isManagerRole(ctx.role)) redirect("/worker/attendance");
  const admin = createAdminClient();

  const { data: company } = await admin
    .from("companies")
    .select(
      "id, name, subscription_plan, subscription_status, trial_ends_at, current_period_end, stripe_customer_id",
    )
    .eq("id", ctx.companyId)
    .maybeSingle();

  return (
    <AppShell
      title="Претплата и наплата"
      user={{
        fullName: ctx.fullName,
        email: ctx.email,
        role: ctx.role,
        companyName: ctx.companyName,
      }}
    >
      <BillingClient
        company={company ?? { id: ctx.companyId, name: ctx.companyName }}
      />
    </AppShell>
  );
}
