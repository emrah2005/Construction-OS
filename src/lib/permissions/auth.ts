import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export type AppRole = "OWNER" | "ADMIN" | "WORKER";

export interface UserContext {
  userId: string;
  email: string;
  companyId: string;
  companyName: string;
  currency: string;
  timezone: string;
  role: AppRole;
  firstName: string;
  lastName: string;
  fullName: string;
  employeeId: string | null;
  active: boolean;
  subscriptionStatus: string;
  subscriptionPlan: string | null;
  trialEndsAt: string | null;
  currentPeriodEnd: string | null;
}

export function normalizeRole(rawRole: string | null | undefined): AppRole {
  if (rawRole === "OWNER") return "OWNER";
  if (rawRole === "ADMIN") return "ADMIN";
  return "WORKER";
}

export function isManagerRole(role: string | null | undefined): boolean {
  return role === "OWNER" || role === "ADMIN";
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return role === "OWNER";
}

const getCurrentUserContextCached = cache(async (): Promise<UserContext | null> => {
  const supabase = await createClient();
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) return null;

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "id, company_id, role, first_name, last_name, active, companies(name, currency, timezone, subscription_status, subscription_plan, trial_ends_at, current_period_end), employees(id)",
    )
    .eq("id", user.id)
    .maybeSingle();

  if (!profile || !profile.active) return null;

  const company = Array.isArray(profile.companies)
    ? profile.companies[0]
    : profile.companies;
  const employee = Array.isArray(profile.employees)
    ? profile.employees[0]
    : profile.employees;

  const firstName = profile.first_name?.trim() || "";
  const lastName = profile.last_name?.trim() || "";
  const fullName = `${firstName} ${lastName}`.trim() || user.email || "User";

  return {
    userId: user.id,
    email: user.email || "",
    companyId: profile.company_id,
    companyName: company?.name || "Construction OS",
    currency: company?.currency || "MKD",
    timezone: company?.timezone || "Europe/Skopje",
    role: normalizeRole(profile.role),
    firstName,
    lastName,
    fullName,
    employeeId: employee?.id ?? null,
    active: profile.active,
    subscriptionStatus: company?.subscription_status ?? "trialing",
    subscriptionPlan: company?.subscription_plan ?? null,
    trialEndsAt: company?.trial_ends_at ?? null,
    currentPeriodEnd: company?.current_period_end ?? null,
  };
});

export function getCurrentUserContext(): Promise<UserContext | null> {
  return getCurrentUserContextCached();
}

export async function requireUser(): Promise<UserContext> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    redirect("/login");
  }
  return ctx;
}

export function isSubscriptionActive(ctx: UserContext): boolean {
  if (ctx.subscriptionStatus === "active" || ctx.subscriptionStatus === "past_due") {
    return true;
  }
  if (ctx.subscriptionStatus === "trialing") {
    if (!ctx.trialEndsAt) return true;
    return new Date(ctx.trialEndsAt).getTime() > Date.now();
  }
  return false;
}

export async function requireManager(): Promise<UserContext> {
  const ctx = await requireUser();
  if (!isManagerRole(ctx.role)) {
    redirect("/worker/attendance");
  }
  if (!isSubscriptionActive(ctx)) {
    redirect("/billing");
  }
  return ctx;
}

export async function requireOwner(): Promise<UserContext> {
  const ctx = await requireUser();
  if (!isOwnerRole(ctx.role)) {
    redirect(isManagerRole(ctx.role) ? "/dashboard" : "/worker/attendance");
  }
  return ctx;
}

export async function assertManagerContext(): Promise<UserContext> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    throw new Error("Unauthorized");
  }
  if (!isManagerRole(ctx.role)) {
    throw new Error("Forbidden: Owner or Admin role required");
  }
  return ctx;
}

export async function assertOwnerContext(): Promise<UserContext> {
  const ctx = await getCurrentUserContext();
  if (!ctx) {
    throw new Error("Unauthorized");
  }
  if (!isOwnerRole(ctx.role)) {
    throw new Error("Forbidden: Owner role required");
  }
  return ctx;
}
